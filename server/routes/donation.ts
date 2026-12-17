import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2';
import { getDbPool } from '../db/pool.js';
import { requireSuperadmin, type AuthedRequest } from '../middleware/auth.js';

const router = Router();
router.use(requireSuperadmin);

const vehicleSchema = z.object({
  name: z.string().trim().min(2, 'Vehicle name must be at least 2 characters').max(120),
  spawnCode: z.string().trim().min(2, 'Spawn code is required').max(64),
  category: z.enum(['super', 'sports', 'jdm', 'suv', 'sedan', 'motorcycle', 'exclusive']),
  priceIdr: z.coerce.number().int().min(0).max(500000000),
  stock: z.union([z.coerce.number().int().min(0).max(10000), z.null()]).optional().default(null),
  imageUrl: z.string().trim().max(512).optional().nullable(),
  description: z.string().trim().max(2000).optional().default(''),
  specs: z.record(z.string(), z.string()).optional().default({}),
  isFeatured: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
});

router.get('/vehicles', async (_req, res) => {
  try {
    const db = getDbPool();
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT id, name, spawn_code, category, price_idr, stock, image_url, description, specs_json, is_featured, is_active, created_at, updated_at
       FROM lumora_donation_vehicles
       ORDER BY is_featured DESC, id DESC`
    );

    res.json({
      ok: true,
      vehicles: rows.map((v) => ({
        id: Number(v.id),
        name: String(v.name),
        spawnCode: String(v.spawn_code),
        category: String(v.category),
        priceIdr: Number(v.price_idr),
        stock: v.stock === null ? null : Number(v.stock),
        imageUrl: v.image_url ? String(v.image_url) : '',
        description: v.description ? String(v.description) : '',
        specs: v.specs_json ? safeParseSpecs(String(v.specs_json)) : {},
        isFeatured: Boolean(v.is_featured),
        isActive: Boolean(v.is_active),
        createdAt: new Date(v.created_at).toISOString(),
      })),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.post('/vehicles', async (req, res) => {
  try {
    const parsed = vehicleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid vehicle payload.' });
      return;
    }

    const d = parsed.data;
    const db = getDbPool();
    const [result] = await db.query(
      `INSERT INTO lumora_donation_vehicles
        (name, spawn_code, category, price_idr, stock, image_url, description, specs_json, is_featured, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        d.name,
        d.spawnCode,
        d.category,
        d.priceIdr,
        d.stock,
        d.imageUrl || null,
        d.description,
        JSON.stringify(d.specs || {}),
        d.isFeatured ? 1 : 0,
        d.isActive ? 1 : 0,
      ]
    );

    res.status(201).json({ ok: true, id: Number((result as { insertId?: number }).insertId || 0) });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.put('/vehicles/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = vehicleSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ ok: false, error: parsed.success ? 'Invalid ID' : parsed.error.issues[0]?.message });
      return;
    }

    const d = parsed.data;
    const db = getDbPool();
    await db.query(
      `UPDATE lumora_donation_vehicles
       SET name = ?, spawn_code = ?, category = ?, price_idr = ?, stock = ?,
           image_url = ?, description = ?, specs_json = ?, is_featured = ?, is_active = ?
       WHERE id = ?`,
      [
        d.name,
        d.spawnCode,
        d.category,
        d.priceIdr,
        d.stock,
        d.imageUrl || null,
        d.description,
        JSON.stringify(d.specs || {}),
        d.isFeatured ? 1 : 0,
        d.isActive ? 1 : 0,
        id,
      ]
    );

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.delete('/vehicles/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid vehicle ID.' });
      return;
    }

    const db = getDbPool();
    const [orderRows] = await db.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM lumora_donation_orders WHERE vehicle_id = ?',
      [id]
    );

    if (Number(orderRows[0]?.cnt || 0) > 0) {
      // Soft-archive if orders reference this vehicle so historical orders remain intact
      await db.query('UPDATE lumora_donation_vehicles SET is_active = 0 WHERE id = ?', [id]);
      res.json({ ok: true, archived: true });
      return;
    }

    await db.query('DELETE FROM lumora_donation_vehicles WHERE id = ?', [id]);
    res.json({ ok: true, deleted: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.get('/orders', async (req, res) => {
  try {
    const status = String(req.query.status || 'all');
    const db = getDbPool();
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT id, order_code, vehicle_id, vehicle_name, spawn_code, buyer_name, buyer_discord, citizenid,
              amount_idr, payment_method, proof_url, buyer_note, status, admin_note, reviewed_by, created_at, updated_at
       FROM lumora_donation_orders
       ORDER BY created_at DESC
       LIMIT 200`
    );

    const orders = rows
      .map((r) => ({
        id: Number(r.id),
        orderCode: String(r.order_code),
        vehicleId: Number(r.vehicle_id),
        vehicleName: String(r.vehicle_name),
        spawnCode: String(r.spawn_code),
        buyerName: String(r.buyer_name),
        buyerDiscord: String(r.buyer_discord),
        citizenid: String(r.citizenid),
        amountIdr: Number(r.amount_idr),
        paymentMethod: String(r.payment_method),
        proofUrl: r.proof_url ? String(r.proof_url) : null,
        buyerNote: r.buyer_note ? String(r.buyer_note) : null,
        status: String(r.status) as 'pending' | 'verified' | 'delivered' | 'rejected',
        adminNote: r.admin_note ? String(r.admin_note) : null,
        reviewedBy: r.reviewed_by ? String(r.reviewed_by) : null,
        createdAt: new Date(r.created_at).toISOString(),
        updatedAt: new Date(r.updated_at).toISOString(),
      }))
      .filter((o) => status === 'all' || o.status === status);

    const summary = {
      pendingCount: rows.filter((r) => r.status === 'pending').length,
      verifiedCount: rows.filter((r) => r.status === 'verified').length,
      deliveredCount: rows.filter((r) => r.status === 'delivered').length,
      totalConfirmedRevenueIdr: rows
        .filter((r) => r.status === 'verified' || r.status === 'delivered')
        .reduce((acc, r) => acc + Number(r.amount_idr || 0), 0),
    };

    res.json({ ok: true, summary, orders });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

const updateOrderSchema = z.object({
  status: z.enum(['pending', 'verified', 'delivered', 'rejected']),
  adminNote: z.string().trim().max(500).optional(),
});

router.patch('/orders/:id', async (req: AuthedRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = updateOrderSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid order status.' });
      return;
    }

    const db = getDbPool();
    const [existingRows] = await db.query<RowDataPacket[]>(
      'SELECT id, vehicle_id, status FROM lumora_donation_orders WHERE id = ? LIMIT 1',
      [id]
    );
    const existing = existingRows[0];
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Order not found.' });
      return;
    }

    // Decrement limited stock once when transitioning from pending -> verified/delivered
    const wasPending = existing.status === 'pending';
    const isNowConfirmed = parsed.data.status === 'verified' || parsed.data.status === 'delivered';
    if (wasPending && isNowConfirmed) {
      await db.query(
        'UPDATE lumora_donation_vehicles SET stock = GREATEST(0, stock - 1) WHERE id = ? AND stock IS NOT NULL',
        [existing.vehicle_id]
      );
    }

    await db.query(
      `UPDATE lumora_donation_orders
       SET status = ?, admin_note = ?, reviewed_by = ?
       WHERE id = ?`,
      [
        parsed.data.status,
        parsed.data.adminNote ?? null,
        req.user!.globalName || req.user!.username,
        id,
      ]
    );

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

function safeParseSpecs(raw: string): Record<string, string> {
  try {
    const obj = JSON.parse(raw);
    return typeof obj === 'object' && obj !== null ? obj : {};
  } catch {
    return {};
  }
}

export default router;
