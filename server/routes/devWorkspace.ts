import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { Router } from 'express';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { getDbPool } from '../db/pool.js';
import {
  requireDevOrFounder,
  requireStaff,
  type AuthedRequest,
} from '../middleware/auth.js';

const router = Router();
router.use(requireStaff);

const devUploadsDir = path.resolve(process.cwd(), 'uploads', 'dev');
fs.mkdirSync(devUploadsDir, { recursive: true });

const devUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, devUploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      const safeExt = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext) ? ext : '.png';
      cb(null, `dev-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 6 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Image attachment must be PNG, JPG, WEBP, or GIF (max 6MB).'));
    }
  },
});

const optionalUrlSchema = z
  .string()
  .trim()
  .max(512)
  .nullable()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine(
    (val) => {
      if (!val) return true;
      if (val.startsWith('/uploads/')) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Preview link must be a valid http:// or https:// URL.' }
  );

const checklistItemSchema = z.object({
  id: z.string().trim().min(1).max(40),
  text: z.string().trim().min(1).max(200),
  done: z.boolean(),
});

const taskBodySchema = z.object({
  title: z.string().trim().min(3, 'Task title must be at least 3 characters').max(160),
  taskType: z.enum(['feature', 'bug_fix', 'improvement', 'infra']).default('feature'),
  area: z.string().trim().min(1).max(64).default('General'),
  status: z.enum(['backlog', 'todo', 'in_progress', 'testing', 'done']).default('todo'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  targetVersion: z
    .string()
    .trim()
    .max(32)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  assigneeName: z
    .string()
    .trim()
    .max(80)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  dueDate: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)),
  notes: z.string().trim().max(8000).optional().default(''),
  reason: z.string().trim().max(2500).optional().default(''),
  checklist: z.array(checklistItemSchema).max(50).optional().default([]),
  previewUrl: optionalUrlSchema,
  attachmentUrl: optionalUrlSchema,
});

const requestBodySchema = z.object({
  requestType: z.enum(['feature', 'bug_fix']).default('feature'),
  title: z.string().trim().min(3, 'Request title must be at least 3 characters').max(160),
  area: z.string().trim().min(1).max(64).default('General'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  description: z
    .string()
    .trim()
    .min(8, 'Please describe the feature or bug in at least 8 characters')
    .max(3000),
  reason: z
    .string()
    .trim()
    .min(10, 'Please explain why this should be added to the server (min 10 characters)')
    .max(2500),
  previewUrl: optionalUrlSchema,
  attachmentUrl: optionalUrlSchema,
});

const reviewRequestSchema = z.object({
  decision: z.enum(['approved', 'declined']),
  decisionNote: z.string().trim().max(1500).optional().default(''),
  initialStatus: z.enum(['backlog', 'todo', 'in_progress']).optional().default('todo'),
  targetVersion: z
    .string()
    .trim()
    .max(32)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  assigneeName: z
    .string()
    .trim()
    .max(80)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

interface ChecklistEntry {
  id: string;
  text: string;
  done: boolean;
}

function parseChecklist(raw: unknown): ChecklistEntry[] {
  if (!raw) return [];
  try {
    const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((item) => item && typeof item === 'object' && typeof item.text === 'string')
      .map((item, idx) => ({
        id: String(item.id || `chk-${idx}`),
        text: String(item.text).trim(),
        done: Boolean(item.done),
      }))
      .filter((item) => item.text.length > 0);
  } catch {
    return [];
  }
}

function mapTaskRow(row: RowDataPacket) {
  return {
    id: Number(row.id),
    requestId: row.request_id === null ? null : Number(row.request_id),
    title: String(row.title),
    taskType: String(row.task_type),
    area: String(row.area),
    status: String(row.status),
    priority: String(row.priority),
    targetVersion: row.target_version ? String(row.target_version) : null,
    assigneeName: row.assignee_name ? String(row.assignee_name) : null,
    dueDate: row.due_date ? formatDateOnly(row.due_date) : null,
    notes: row.notes ? String(row.notes) : '',
    reason: row.reason ? String(row.reason) : '',
    checklist: parseChecklist(row.checklist_json),
    previewUrl: row.preview_url ? String(row.preview_url) : null,
    attachmentUrl: row.attachment_url ? String(row.attachment_url) : null,
    createdBy: String(row.created_by),
    updatedBy: row.updated_by ? String(row.updated_by) : null,
    position: Number(row.position || 0),
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function mapRequestRow(row: RowDataPacket) {
  return {
    id: Number(row.id),
    requestType: String(row.request_type),
    title: String(row.title),
    area: String(row.area),
    priority: String(row.priority),
    description: String(row.description),
    reason: String(row.reason),
    previewUrl: row.preview_url ? String(row.preview_url) : null,
    attachmentUrl: row.attachment_url ? String(row.attachment_url) : null,
    status: String(row.status),
    decisionNote: row.decision_note ? String(row.decision_note) : null,
    requesterDiscordId: String(row.requester_discord_id),
    requesterName: String(row.requester_name),
    requesterRole: String(row.requester_role),
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null,
    linkedTaskId: row.linked_task_id ? Number(row.linked_task_id) : null,
    linkedTaskStatus: row.linked_task_status ? String(row.linked_task_status) : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function formatDateOnly(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  const d = new Date(value as Date);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function isDevOrFounder(req: AuthedRequest): boolean {
  return req.user?.staffRole === 'developer' || req.user?.staffRole === 'founder';
}

router.get('/', async (req: AuthedRequest, res) => {
  try {
    const db = getDbPool();
    const [taskRows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM lumora_dev_tasks
       ORDER BY
         position ASC,
         FIELD(priority, 'urgent', 'high', 'medium', 'low'),
         updated_at DESC`
    );

    const [requestRows] = await db.query<RowDataPacket[]>(
      `SELECT r.*, t.id AS linked_task_id, t.status AS linked_task_status
       FROM lumora_dev_requests r
       LEFT JOIN lumora_dev_tasks t ON t.request_id = r.id
       ORDER BY
         CASE WHEN r.status = 'pending' THEN 0 WHEN r.status = 'approved' THEN 1 ELSE 2 END ASC,
         FIELD(r.priority, 'urgent', 'high', 'medium', 'low'),
         r.created_at DESC`
    );

    const tasks = taskRows.map(mapTaskRow);
    const requests = requestRows.map(mapRequestRow);

    res.json({
      ok: true,
      canEditBoard: isDevOrFounder(req),
      tasks,
      requests,
      summary: {
        totalTasks: tasks.length,
        activeTasks: tasks.filter((t) => t.status === 'in_progress' || t.status === 'testing').length,
        completedTasks: tasks.filter((t) => t.status === 'done').length,
        pendingRequests: requests.filter((r) => r.status === 'pending').length,
        totalRequests: requests.length,
      },
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.post('/upload', devUpload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ ok: false, error: 'Image file is required.' });
    return;
  }
  res.status(201).json({
    ok: true,
    url: `/uploads/dev/${req.file.filename}`,
  });
});

router.post('/tasks', requireDevOrFounder, async (req: AuthedRequest, res) => {
  try {
    const parsed = taskBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'Invalid task data.',
      });
      return;
    }

    const d = parsed.data;
    const actor = req.user!.globalName || req.user!.username;
    const completedAt = d.status === 'done' ? new Date() : null;
    const db = getDbPool();

    const [insertRes] = await db.query<ResultSetHeader>(
      `INSERT INTO lumora_dev_tasks
        (title, task_type, area, status, priority, target_version, assignee_name, due_date,
         notes, reason, checklist_json, preview_url, attachment_url, created_by, updated_by, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        d.title,
        d.taskType,
        d.area,
        d.status,
        d.priority,
        d.targetVersion,
        d.assigneeName,
        d.dueDate,
        d.notes,
        d.reason,
        JSON.stringify(d.checklist),
        d.previewUrl,
        d.attachmentUrl,
        actor,
        actor,
        completedAt,
      ]
    );

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM lumora_dev_tasks WHERE id = ? LIMIT 1',
      [insertRes.insertId]
    );

    res.status(201).json({ ok: true, task: rows[0] ? mapTaskRow(rows[0]) : null });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.put('/tasks/:id', requireDevOrFounder, async (req: AuthedRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid task ID.' });
      return;
    }

    const db = getDbPool();
    const [existingRows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM lumora_dev_tasks WHERE id = ? LIMIT 1',
      [id]
    );
    const existing = existingRows[0];
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Task not found.' });
      return;
    }

    const parsed = taskBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'Invalid task data.',
      });
      return;
    }

    const d = parsed.data;
    const actor = req.user!.globalName || req.user!.username;
    const completedAt =
      d.status === 'done'
        ? existing.completed_at
          ? new Date(existing.completed_at)
          : new Date()
        : null;

    await db.query(
      `UPDATE lumora_dev_tasks
       SET title = ?, task_type = ?, area = ?, status = ?, priority = ?, target_version = ?,
           assignee_name = ?, due_date = ?, notes = ?, reason = ?, checklist_json = ?,
           preview_url = ?, attachment_url = ?, updated_by = ?, completed_at = ?
       WHERE id = ?`,
      [
        d.title,
        d.taskType,
        d.area,
        d.status,
        d.priority,
        d.targetVersion,
        d.assigneeName,
        d.dueDate,
        d.notes,
        d.reason,
        JSON.stringify(d.checklist),
        d.previewUrl,
        d.attachmentUrl,
        actor,
        completedAt,
        id,
      ]
    );

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM lumora_dev_tasks WHERE id = ? LIMIT 1',
      [id]
    );
    res.json({ ok: true, task: rows[0] ? mapTaskRow(rows[0]) : null });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.patch('/tasks/reorder', requireDevOrFounder, async (req: AuthedRequest, res) => {
  try {
    const parsed = z
      .object({
        taskId: z.coerce.number().int().positive(),
        targetStatus: z.enum(['backlog', 'todo', 'in_progress', 'testing', 'done']),
        orderedIds: z.array(z.coerce.number().int().positive()).max(500),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid reorder payload.' });
      return;
    }

    const { taskId, targetStatus, orderedIds } = parsed.data;
    const db = getDbPool();
    const actor = req.user!.globalName || req.user!.username;

    const [updateRes] = await db.query<ResultSetHeader>(
      `UPDATE lumora_dev_tasks
       SET status = ?, updated_by = ?, completed_at = IF(? = 'done', COALESCE(completed_at, NOW()), NULL)
       WHERE id = ?`,
      [targetStatus, actor, targetStatus, taskId]
    );

    if (updateRes.affectedRows === 0) {
      res.status(404).json({ ok: false, error: 'Task not found.' });
      return;
    }

    const uniqueIds = Array.from(new Set(orderedIds));
    for (let idx = 0; idx < uniqueIds.length; idx += 1) {
      await db.query(
        'UPDATE lumora_dev_tasks SET position = ? WHERE id = ? AND status = ?',
        [idx + 1, uniqueIds[idx], targetStatus]
      );
    }

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM lumora_dev_tasks WHERE id = ? LIMIT 1',
      [taskId]
    );
    res.json({ ok: true, task: rows[0] ? mapTaskRow(rows[0]) : null });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.patch('/tasks/:id/status', requireDevOrFounder, async (req: AuthedRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid task ID.' });
      return;
    }

    const parsed = z
      .object({
        status: z.enum(['backlog', 'todo', 'in_progress', 'testing', 'done']),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid task status.' });
      return;
    }

    const db = getDbPool();
    const actor = req.user!.globalName || req.user!.username;
    const nextStatus = parsed.data.status;

    const [updateRes] = await db.query<ResultSetHeader>(
      `UPDATE lumora_dev_tasks
       SET status = ?, updated_by = ?, completed_at = IF(? = 'done', COALESCE(completed_at, NOW()), NULL)
       WHERE id = ?`,
      [nextStatus, actor, nextStatus, id]
    );

    if (updateRes.affectedRows === 0) {
      res.status(404).json({ ok: false, error: 'Task not found.' });
      return;
    }

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM lumora_dev_tasks WHERE id = ? LIMIT 1',
      [id]
    );
    res.json({ ok: true, task: rows[0] ? mapTaskRow(rows[0]) : null });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.patch('/tasks/:id/checklist', requireDevOrFounder, async (req: AuthedRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid task ID.' });
      return;
    }

    const parsed = z
      .object({
        checklist: z.array(checklistItemSchema).max(50),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid checklist payload.' });
      return;
    }

    const db = getDbPool();
    const actor = req.user!.globalName || req.user!.username;
    const [updateRes] = await db.query<ResultSetHeader>(
      'UPDATE lumora_dev_tasks SET checklist_json = ?, updated_by = ? WHERE id = ?',
      [JSON.stringify(parsed.data.checklist), actor, id]
    );

    if (updateRes.affectedRows === 0) {
      res.status(404).json({ ok: false, error: 'Task not found.' });
      return;
    }

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM lumora_dev_tasks WHERE id = ? LIMIT 1',
      [id]
    );
    res.json({ ok: true, task: rows[0] ? mapTaskRow(rows[0]) : null });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.delete('/tasks/:id', requireDevOrFounder, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid task ID.' });
      return;
    }
    const db = getDbPool();
    const [delRes] = await db.query<ResultSetHeader>(
      'DELETE FROM lumora_dev_tasks WHERE id = ?',
      [id]
    );
    if (delRes.affectedRows === 0) {
      res.status(404).json({ ok: false, error: 'Task not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.post('/requests', async (req: AuthedRequest, res) => {
  try {
    const parsed = requestBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'Invalid request payload.',
      });
      return;
    }

    const d = parsed.data;
    const requesterName = req.user!.globalName || req.user!.username;
    const db = getDbPool();

    const [insertRes] = await db.query<ResultSetHeader>(
      `INSERT INTO lumora_dev_requests
        (request_type, title, area, priority, description, reason, preview_url, attachment_url,
         status, requester_discord_id, requester_name, requester_role)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
      [
        d.requestType,
        d.title,
        d.area,
        d.priority,
        d.description,
        d.reason,
        d.previewUrl,
        d.attachmentUrl,
        req.user!.discordId,
        requesterName,
        req.user!.staffRole,
      ]
    );

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT r.*, NULL AS linked_task_id, NULL AS linked_task_status
       FROM lumora_dev_requests r WHERE r.id = ? LIMIT 1`,
      [insertRes.insertId]
    );

    res.status(201).json({ ok: true, request: rows[0] ? mapRequestRow(rows[0]) : null });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.post('/requests/:id/review', requireDevOrFounder, async (req: AuthedRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid request ID.' });
      return;
    }

    const parsed = reviewRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'Invalid review payload.',
      });
      return;
    }

    const d = parsed.data;
    if (d.decision === 'declined' && d.decisionNote.trim().length < 5) {
      res.status(400).json({
        ok: false,
        error: 'Please provide a brief reason when declining a request.',
      });
      return;
    }

    const db = getDbPool();
    const [reqRows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM lumora_dev_requests WHERE id = ? LIMIT 1',
      [id]
    );
    const requestRow = reqRows[0];
    if (!requestRow) {
      res.status(404).json({ ok: false, error: 'Request not found.' });
      return;
    }

    const reviewer = req.user!.globalName || req.user!.username;

    await db.query(
      `UPDATE lumora_dev_requests
       SET status = ?, decision_note = ?, reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [d.decision, d.decisionNote || null, reviewer, id]
    );

    let createdTask: ReturnType<typeof mapTaskRow> | null = null;
    if (d.decision === 'approved') {
      // Check if already linked to a dev task
      const [existingTaskRows] = await db.query<RowDataPacket[]>(
        'SELECT * FROM lumora_dev_tasks WHERE request_id = ? LIMIT 1',
        [id]
      );

      if (existingTaskRows[0]) {
        createdTask = mapTaskRow(existingTaskRows[0]);
      } else {
        const starterChecklist: ChecklistEntry[] = [
          {
            id: `chk-${Date.now()}-1`,
            text:
              requestRow.request_type === 'bug_fix'
                ? 'Reproduce issue and identify root cause'
                : 'Implement core functionality on staging server',
            done: false,
          },
          {
            id: `chk-${Date.now()}-2`,
            text: 'Verify in-game and prepare for live deployment',
            done: false,
          },
        ];

        const [taskInsert] = await db.query<ResultSetHeader>(
          `INSERT INTO lumora_dev_tasks
            (request_id, title, task_type, area, status, priority, target_version, assignee_name,
             notes, reason, checklist_json, preview_url, attachment_url, created_by, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            String(requestRow.title),
            requestRow.request_type === 'bug_fix' ? 'bug_fix' : 'feature',
            String(requestRow.area || 'General'),
            d.initialStatus,
            String(requestRow.priority || 'medium'),
            d.targetVersion,
            d.assigneeName || reviewer,
            String(requestRow.description || ''),
            String(requestRow.reason || ''),
            JSON.stringify(starterChecklist),
            requestRow.preview_url ? String(requestRow.preview_url) : null,
            requestRow.attachment_url ? String(requestRow.attachment_url) : null,
            reviewer,
            reviewer,
          ]
        );

        const [newTaskRows] = await db.query<RowDataPacket[]>(
          'SELECT * FROM lumora_dev_tasks WHERE id = ? LIMIT 1',
          [taskInsert.insertId]
        );
        if (newTaskRows[0]) {
          createdTask = mapTaskRow(newTaskRows[0]);
        }
      }
    }

    const [updatedReqRows] = await db.query<RowDataPacket[]>(
      `SELECT r.*, t.id AS linked_task_id, t.status AS linked_task_status
       FROM lumora_dev_requests r
       LEFT JOIN lumora_dev_tasks t ON t.request_id = r.id
       WHERE r.id = ? LIMIT 1`,
      [id]
    );

    res.json({
      ok: true,
      request: updatedReqRows[0] ? mapRequestRow(updatedReqRows[0]) : null,
      task: createdTask,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.delete('/requests/:id', async (req: AuthedRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid request ID.' });
      return;
    }

    const db = getDbPool();
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT id, requester_discord_id, status FROM lumora_dev_requests WHERE id = ? LIMIT 1',
      [id]
    );
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Request not found.' });
      return;
    }

    const isOwnerPending =
      String(existing.requester_discord_id) === req.user!.discordId &&
      String(existing.status) === 'pending';

    if (!isDevOrFounder(req) && !isOwnerPending) {
      res.status(403).json({
        ok: false,
        error: 'Only Developers, Founders, or the requester (while pending) can delete this request.',
      });
      return;
    }

    await db.query('DELETE FROM lumora_dev_requests WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

export default router;
