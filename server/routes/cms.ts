import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { Router } from 'express';
import { z } from 'zod';
import { getDbPool } from '../db/pool.js';
import { DEFAULT_LANDING_CMS } from '../db/migrate.js';
import { requireCmsAccess, type AuthedRequest } from '../middleware/auth.js';
import { getLandingCms, invalidateLandingCmsCache } from './public.js';

const router = Router();
router.use(requireCmsAccess);

const cmsUploadsDir = path.resolve(process.cwd(), 'uploads', 'media');
fs.mkdirSync(cmsUploadsDir, { recursive: true });

const mediaUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, cmsUploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      const safeExt = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext) ? ext : '.png';
      cb(null, `media-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Image format must be PNG, JPG, WEBP, or GIF (max 8MB).'));
    }
  },
});

const landingCmsSchema = z.object({
  announcement: z.object({
    enabled: z.boolean(),
    text: z.string().max(240),
    linkLabel: z.string().max(60),
    linkUrl: z.string().max(300),
  }),
  hero: z.object({
    badge: z.string().max(100),
    headlineAccent: z.string().max(120),
    headlineRest: z.string().max(180),
    subtitle: z.string().max(400),
    primaryCtaLabel: z.string().max(60),
    primaryCtaUrl: z.string().max(300),
    secondaryCtaLabel: z.string().max(60),
    secondaryCtaUrl: z.string().max(300),
    connectUrl: z.string().max(300),
    discordUrl: z.string().max(300),
    maxSlots: z.coerce.number().int().min(1).max(2048),
  }),
  ecosystemItems: z.array(
    z.object({
      label: z.string().min(1).max(60),
      category: z.string().min(1).max(40),
    })
  ),
  featuresSection: z.object({
    title: z.string().max(180),
    subtitle: z.string().max(400),
    cards: z.array(
      z.object({
        id: z.string().min(1).max(64),
        title: z.string().min(1).max(120),
        description: z.string().min(1).max(400),
        tag: z.string().max(40),
        size: z.enum(['large', 'standard']),
      })
    ),
  }),
  workflowSection: z.object({
    title: z.string().max(180),
    subtitle: z.string().max(400),
    steps: z.array(
      z.object({
        number: z.string().max(4),
        title: z.string().min(1).max(120),
        description: z.string().min(1).max(320),
      })
    ),
  }),
  donationPayment: z.object({
    bankName: z.string().max(120),
    accountNumber: z.string().max(120),
    accountHolder: z.string().max(120),
    qrisNote: z.string().max(400),
    qrisImageUrl: z.string().max(512),
    deliveryNote: z.string().max(400),
  }),
  bottomCta: z.object({
    title: z.string().max(180),
    subtitle: z.string().max(400),
    buttonLabel: z.string().max(60),
    buttonUrl: z.string().max(300),
  }),
  footer: z.object({
    tagline: z.string().max(200),
    discordUrl: z.string().max(300),
    instagramUrl: z.string().max(300),
    tiktokUrl: z.string().max(300),
    cfxUrl: z.string().max(300),
  }),
});

router.get('/landing', async (_req, res) => {
  try {
    const cms = await getLandingCms();
    res.json({ ok: true, cms });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.put('/landing', async (req: AuthedRequest, res) => {
  try {
    const parsed = landingCmsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid CMS payload.' });
      return;
    }

    const db = getDbPool();
    const updater = req.user!.globalName || req.user!.username;
    await db.query(
      `INSERT INTO lumora_cms_settings (setting_key, value_json, updated_by)
       VALUES ('landing', ?, ?)
       ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_by = VALUES(updated_by)`,
      [JSON.stringify(parsed.data), updater]
    );

    invalidateLandingCmsCache();
    res.json({ ok: true, cms: parsed.data });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.post('/landing/reset', async (req: AuthedRequest, res) => {
  try {
    const db = getDbPool();
    await db.query(
      `INSERT INTO lumora_cms_settings (setting_key, value_json, updated_by)
       VALUES ('landing', ?, ?)
       ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_by = VALUES(updated_by)`,
      [JSON.stringify(DEFAULT_LANDING_CMS), req.user!.globalName || req.user!.username]
    );
    invalidateLandingCmsCache();
    res.json({ ok: true, cms: DEFAULT_LANDING_CMS });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.post('/upload', mediaUpload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ ok: false, error: 'Image file is required.' });
    return;
  }
  res.status(201).json({
    ok: true,
    url: `/uploads/media/${req.file.filename}`,
  });
});

export default router;
