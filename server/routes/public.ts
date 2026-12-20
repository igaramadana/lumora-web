import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2';
import { getDbPool } from '../db/pool.js';
import { DEFAULT_LANDING_CMS, type LandingCmsData } from '../db/migrate.js';
import { fivemBridge } from '../services/fivemBridge.js';
import { getPublicLeaderboards } from '../services/leaderboards.js';
import { buildDiscordJumpUrl, mapPatchNoteRow } from '../services/discordPatchNotes.js';
import { queryPlayerIdeas } from './ideas.js';
import { env } from '../config/env.js';

const router = Router();

const uploadsDir = path.resolve(process.cwd(), 'uploads', 'proofs');
fs.mkdirSync(uploadsDir, { recursive: true });

const proofUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      const safeExt = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext) ? ext : '.png';
      cb(null, `proof-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (['image/png', 'image/jpeg', 'image/webp'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Payment receipt must be PNG, JPG, or WEBP (max 5MB).'));
    }
  },
});

let cachedLandingCms: { value: LandingCmsData; expiresAt: number } | null = null;

export function invalidateLandingCmsCache(): void {
  cachedLandingCms = null;
}

export async function getLandingCms(): Promise<LandingCmsData> {
  if (cachedLandingCms && cachedLandingCms.expiresAt > Date.now()) {
    return cachedLandingCms.value;
  }
  const db = getDbPool();
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT value_json FROM lumora_cms_settings WHERE setting_key = ? LIMIT 1',
    ['landing']
  );
  let resolved = DEFAULT_LANDING_CMS;
  if (rows[0]?.value_json) {
    try {
      resolved = {
        ...DEFAULT_LANDING_CMS,
        ...(JSON.parse(String(rows[0].value_json)) as Partial<LandingCmsData>),
      };
    } catch {
      resolved = DEFAULT_LANDING_CMS;
    }
  }
  cachedLandingCms = { value: resolved, expiresAt: Date.now() + 30_000 };
  return resolved;
}

router.get('/landing', async (_req, res) => {
  try {
    const cms = await getLandingCms();
    const db = getDbPool();
    const [featuredVehicles] = await db.query<RowDataPacket[]>(
      `SELECT id, name, category, price_idr, stock, image_url, description, specs_json, is_featured
       FROM lumora_donation_vehicles
       WHERE is_active = 1
       ORDER BY is_featured DESC, id DESC
       LIMIT 6`
    );

    const status = fivemBridge.getStatus();
    const allIdeas = await queryPlayerIdeas(null).catch(() => []);
    const activeIdeas = allIdeas.filter((idea) => idea.status !== 'declined');

    res.json({
      ok: true,
      cms,
      server: {
        bridgeConnected: status.connected,
        playerCount: status.playerCount,
        onlineStaffCount: status.onlineStaffCount,
        maxSlots: cms.hero.maxSlots,
        lastHeartbeatAt: status.lastHeartbeatAt,
      },
      topIdeas: activeIdeas.slice(0, 3),
      totalIdeasCount: allIdeas.length,
      featuredVehicles: featuredVehicles.map((v) => ({
        id: Number(v.id),
        name: String(v.name),
        category: String(v.category),
        priceIdr: Number(v.price_idr),
        stock: v.stock === null ? null : Number(v.stock),
        imageUrl: v.image_url ? String(v.image_url) : null,
        description: v.description ? String(v.description) : '',
        specs: v.specs_json ? safeParseJson(String(v.specs_json)) : {},
        isFeatured: Boolean(v.is_featured),
      })),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.get('/leaderboards', async (req, res) => {
  try {
    const limit = Number(req.query.limit || 25);
    const data = await getPublicLeaderboards(limit);
    res.json({ ok: true, ...data });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.get('/patch-notes', async (req, res) => {
  try {
    const category = String(req.query.category || 'all').toLowerCase();
    const search = String(req.query.q || '').trim().toLowerCase();
    const db = getDbPool();

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT id, version, title, slug, summary, category, banner_url, sections_json,
              status, author_name, author_avatar, discord_channel_id, discord_message_id,
              discord_synced_at, published_at, created_at, updated_at
       FROM lumora_patch_notes
       WHERE status = 'published'
       ORDER BY COALESCE(published_at, created_at) DESC, id DESC`
    );

    const allPublished = rows.map((row) => {
      const note = mapPatchNoteRow(row);
      return {
        ...note,
        discordJumpUrl:
          note.discordChannelId && note.discordMessageId
            ? buildDiscordJumpUrl(note.discordChannelId, note.discordMessageId)
            : null,
      };
    });

    const categoryCounts: Record<string, number> = {
      all: allPublished.length,
      major: 0,
      feature: 0,
      fix: 0,
      balance: 0,
      maintenance: 0,
    };

    for (const note of allPublished) {
      categoryCounts[note.category] = (categoryCounts[note.category] || 0) + 1;
    }

    const notes = allPublished.filter((note) => {
      if (category !== 'all' && note.category !== category) return false;
      if (search) {
        const haystack = [
          note.version,
          note.title,
          note.summary,
          note.authorName,
          ...note.sections.added,
          ...note.sections.improved,
          ...note.sections.fixed,
          ...note.sections.removed,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    res.json({
      ok: true,
      notes,
      totalPublished: allPublished.length,
      latestVersion: allPublished[0]?.version || null,
      latestPublishedAt: allPublished[0]?.publishedAt || allPublished[0]?.createdAt || null,
      categoryCounts,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.get('/vehicles', async (req, res) => {
  try {
    const category = String(req.query.category || 'all');
    const search = String(req.query.q || '').trim().toLowerCase();
    const db = getDbPool();

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT id, name, category, price_idr, stock, image_url, description, specs_json, is_featured, is_active, created_at
       FROM lumora_donation_vehicles
       WHERE is_active = 1
       ORDER BY is_featured DESC, price_idr ASC`
    );

    const vehicles = rows
      .map((v) => ({
        id: Number(v.id),
        name: String(v.name),
        category: String(v.category),
        priceIdr: Number(v.price_idr),
        stock: v.stock === null ? null : Number(v.stock),
        imageUrl: v.image_url ? String(v.image_url) : null,
        description: v.description ? String(v.description) : '',
        specs: v.specs_json ? safeParseJson(String(v.specs_json)) : {},
        isFeatured: Boolean(v.is_featured),
      }))
      .filter((v) => {
        if (category !== 'all' && v.category !== category) return false;
        if (search && !`${v.name} ${v.description}`.toLowerCase().includes(search)) {
          return false;
        }
        return true;
      });

    const cms = await getLandingCms();
    res.json({ ok: true, vehicles, paymentInfo: cms.donationPayment });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

const orderSchema = z.object({
  vehicleId: z.coerce.number().int().positive(),
  buyerName: z.string().trim().min(2, 'Character name must be at least 2 characters').max(80),
  buyerDiscord: z.string().trim().min(2, 'Discord username or ID is required').max(80),
  citizenid: z.string().trim().min(2, 'Character CitizenID is required').max(60),
  paymentMethod: z.string().trim().min(2).max(64).default('Manual Transfer'),
  buyerNote: z.string().trim().max(500).optional(),
});

router.post('/orders', proofUpload.single('proof'), async (req, res) => {
  try {
    const parsed = orderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid order data.' });
      return;
    }

    const db = getDbPool();
    const [vehRows] = await db.query<RowDataPacket[]>(
      'SELECT id, name, spawn_code, price_idr, stock, is_active FROM lumora_donation_vehicles WHERE id = ? LIMIT 1',
      [parsed.data.vehicleId]
    );

    const vehicle = vehRows[0];
    if (!vehicle || !vehicle.is_active) {
      res.status(404).json({ ok: false, error: 'Donation vehicle is unavailable.' });
      return;
    }

    if (vehicle.stock !== null && Number(vehicle.stock) <= 0) {
      res.status(409).json({ ok: false, error: 'This vehicle is currently out of stock.' });
      return;
    }

    const orderCode = `LMR-${Date.now().toString(36).toUpperCase().slice(-5)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const proofUrl = req.file ? `/uploads/proofs/${req.file.filename}` : null;

    await db.query(
      `INSERT INTO lumora_donation_orders
        (order_code, vehicle_id, vehicle_name, spawn_code, buyer_name, buyer_discord, citizenid, amount_idr, payment_method, proof_url, buyer_note, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        orderCode,
        Number(vehicle.id),
        String(vehicle.name),
        String(vehicle.spawn_code),
        parsed.data.buyerName,
        parsed.data.buyerDiscord,
        parsed.data.citizenid,
        Number(vehicle.price_idr),
        parsed.data.paymentMethod,
        proofUrl,
        parsed.data.buyerNote || null,
      ]
    );

    // Optional Discord webhook alert for Superadmin
    if (env.donationWebhookUrl) {
      void fetch(env.donationWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'Lumora Donation',
          embeds: [
            {
              title: `Order Donasi Baru: ${orderCode}`,
              color: 0x8b5cf6,
              fields: [
                { name: 'Kendaraan', value: `${vehicle.name} (\`${vehicle.spawn_code}\`)`, inline: true },
                { name: 'Nominal', value: `Rp ${Number(vehicle.price_idr).toLocaleString('id-ID')}`, inline: true },
                { name: 'CitizenID / Karakter', value: `${parsed.data.citizenid} (${parsed.data.buyerName})`, inline: false },
                { name: 'Discord Pembeli', value: parsed.data.buyerDiscord, inline: true },
                { name: 'Metode', value: parsed.data.paymentMethod, inline: true },
              ],
              timestamp: new Date().toISOString(),
            },
          ],
        }),
      }).catch(() => {});
    }

    res.status(201).json({
      ok: true,
      order: {
        orderCode,
        vehicleName: String(vehicle.name),
        amountIdr: Number(vehicle.price_idr),
        status: 'pending',
        proofUrl,
      },
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.get('/orders/track/:orderCode', async (req, res) => {
  try {
    const code = String(req.params.orderCode || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ ok: false, error: 'Please enter an order code.' });
      return;
    }

    const db = getDbPool();
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT order_code, vehicle_name, buyer_name, citizenid, amount_idr, payment_method, status, admin_note, created_at, updated_at
       FROM lumora_donation_orders
       WHERE order_code = ? LIMIT 1`,
      [code]
    );

    const row = rows[0];
    if (!row) {
      res.status(404).json({ ok: false, error: 'Order code not found.' });
      return;
    }

    res.json({
      ok: true,
      order: {
        orderCode: String(row.order_code),
        vehicleName: String(row.vehicle_name),
        buyerName: String(row.buyer_name),
        citizenid: String(row.citizenid),
        amountIdr: Number(row.amount_idr),
        paymentMethod: String(row.payment_method),
        status: String(row.status),
        adminNote: row.admin_note ? String(row.admin_note) : null,
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString(),
      },
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

function safeParseJson(raw: string): Record<string, string> {
  try {
    const obj = JSON.parse(raw);
    return typeof obj === 'object' && obj !== null ? obj : {};
  } catch {
    return {};
  }
}

export default router;
