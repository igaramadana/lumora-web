import crypto from 'crypto';
import type { IncomingMessage } from 'http';
import type { Duplex } from 'stream';
import { WebSocketServer, WebSocket } from 'ws';
import { env, type StaffRole } from '../config/env.js';
import { getDbPool } from '../db/pool.js';
import { getSessionByToken } from './discordAuth.js';
import type { RowDataPacket } from 'mysql2';

export interface OnlinePlayerSnapshot {
  source: number;
  identifier: string;
  name: string;
  fivemName?: string;
  discord?: string | null;
  job?: { name: string; label: string; grade: number; onDuty: boolean };
  isAdmin?: boolean;
  group?: string | null;
  staffRole?: StaffRole | null;
  shiftId?: number | null;
  sessionSec?: number;
  ping?: number;
}

interface PendingCommand {
  resolve: (value: { ok: boolean; error?: string; [key: string]: unknown }) => void;
  timer: NodeJS.Timeout;
}

class FiveMBridgeHub {
  private fivemWss = new WebSocketServer({ noServer: true });
  private panelWss = new WebSocketServer({ noServer: true });
  private fivemSocket: WebSocket | null = null;
  private fivemPingTimer: NodeJS.Timeout | null = null;
  private panelClients = new Set<WebSocket>();
  private pendingCommands = new Map<string, PendingCommand>();
  private syncingShifts = false;

  public connected = false;
  public lastHeartbeatAt: string | null = null;
  public resourceVersion: string | null = null;
  public playerCount = 0;
  public onlinePlayers: OnlinePlayerSnapshot[] = [];

  constructor() {
    this.fivemWss.on('connection', (socket) => {
      if (this.fivemSocket && this.fivemSocket.readyState === WebSocket.OPEN) {
        this.fivemSocket.close(1000, 'replaced');
      }
      this.fivemSocket = socket;
      this.connected = true;
      this.startFiveMPing(socket);
      this.broadcastPanel('bridge:status', this.getStatus());

      socket.on('message', (raw) => {
        this.handleFiveMMessage(String(raw), socket);
      });

      socket.on('close', () => {
        if (this.fivemSocket === socket) {
          this.stopFiveMPing();
          this.fivemSocket = null;
          this.connected = false;
          this.playerCount = 0;
          this.onlinePlayers = [];
          this.broadcastPanel('bridge:status', this.getStatus());
        }
      });
    });

    this.panelWss.on('connection', (socket) => {
      this.panelClients.add(socket);
      socket.send(
        JSON.stringify({
          event: 'bridge:status',
          ts: Date.now(),
          data: this.getStatus(),
        })
      );

      socket.on('close', () => {
        this.panelClients.delete(socket);
      });
    });
  }

  public getStatus() {
    return {
      connected: this.connected,
      lastHeartbeatAt: this.lastHeartbeatAt,
      resourceVersion: this.resourceVersion,
      playerCount: this.playerCount,
      onlineStaffCount: this.onlinePlayers.filter((p) => p.isAdmin).length,
      onlinePlayers: this.onlinePlayers,
    };
  }

  public isPlayerOnline(identifier: string): OnlinePlayerSnapshot | null {
    return this.onlinePlayers.find((p) => p.identifier === identifier) || null;
  }

  public async handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (url.pathname === '/ws/fivem') {
      if (!this.verifyFiveMAuth(url)) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      this.fivemWss.handleUpgrade(req, socket, head, (ws) => {
        this.fivemWss.emit('connection', ws, req);
      });
      return;
    }

    if (url.pathname === '/ws/panel') {
      const cookieHeader = req.headers.cookie || '';
      const tokenMatch = cookieHeader.match(/(?:^|;\s*)lumora_session=([^;]+)/);
      const rawToken = tokenMatch ? decodeURIComponent(tokenMatch[1]) : '';
      const session = await getSessionByToken(rawToken);
      if (!session) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      this.panelWss.handleUpgrade(req, socket, head, (ws) => {
        this.panelWss.emit('connection', ws, req);
      });
      return;
    }

    socket.destroy();
  }

  private verifyFiveMAuth(url: URL): boolean {
    if (!env.bridgeSecret) return true;
    const ts = url.searchParams.get('ts') || '';
    const sig = url.searchParams.get('sig') || '';
    if (!ts || !sig) return false;

    const tsNum = Number(ts);
    if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > 5 * 60 * 1000) {
      return false;
    }

    const expected = crypto.createHmac('sha256', env.bridgeSecret).update(ts).digest('hex');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  private startFiveMPing(socket: WebSocket) {
    this.stopFiveMPing();
    this.fivemPingTimer = setInterval(() => {
      if (this.fivemSocket !== socket || socket.readyState !== WebSocket.OPEN) {
        this.stopFiveMPing();
        return;
      }
      try {
        socket.ping();
      } catch {
        socket.terminate();
      }
    }, 20_000);
  }

  private stopFiveMPing() {
    if (this.fivemPingTimer) {
      clearInterval(this.fivemPingTimer);
      this.fivemPingTimer = null;
    }
  }

  public shutdown() {
    this.stopFiveMPing();
    if (this.fivemSocket && this.fivemSocket.readyState === WebSocket.OPEN) {
      try {
        this.fivemSocket.close(1001, 'server_restarting');
      } catch {
        this.fivemSocket.terminate();
      }
    }
    for (const client of this.panelClients) {
      try {
        client.close(1001, 'server_restarting');
      } catch {
        client.terminate();
      }
    }
  }

  private handleFiveMMessage(raw: string, socket: WebSocket) {
    try {
      const envelope = JSON.parse(raw) as { event?: string; data?: Record<string, unknown> };
      const event = envelope.event;
      const data = envelope.data || {};
      if (!event) return;

      if (event === 'server:hello') {
        this.resourceVersion = String(data.version || '2.1.0');
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ event: 'bridge:ack', ts: Date.now() }));
        }
        this.broadcastPanel('bridge:status', this.getStatus());
        return;
      }

      if (event === 'server:heartbeat') {
        this.lastHeartbeatAt = new Date().toISOString();
        this.playerCount = Number(data.playerCount || 0);
        this.onlinePlayers = Array.isArray(data.players)
          ? (data.players as OnlinePlayerSnapshot[])
          : [];
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ event: 'bridge:ack', ts: Date.now() }));
        }
        this.broadcastPanel('bridge:status', this.getStatus());
        void this.syncHeartbeatStaffShifts(this.onlinePlayers);
        return;
      }

      if (event === 'command:result') {
        const requestId = String(data.requestId || '');
        const pending = this.pendingCommands.get(requestId);
        if (pending) {
          clearTimeout(pending.timer);
          this.pendingCommands.delete(requestId);
          pending.resolve(data as { ok: boolean; error?: string });
        }
        return;
      }

      // Forward report & shift events straight to connected web staff panels
      this.broadcastPanel(event, data);
    } catch {
      // Ignore malformed JSON frames
    }
  }

  /**
   * Reconciles active staff shifts if FiveM restarted or missed a disconnect event.
   */
  private async syncHeartbeatStaffShifts(players: OnlinePlayerSnapshot[]) {
    if (this.syncingShifts) return;
    this.syncingShifts = true;
    try {
      const db = getDbPool();
      const activeStaffDiscordIds = new Set<string>();

      for (const p of players) {
        if (!p.isAdmin || !p.discord) continue;
        const discordId = p.discord.replace(/^discord:/, '');
        if (!discordId) continue;
        activeStaffDiscordIds.add(discordId);

        const staffRole: StaffRole =
          p.staffRole && ['founder', 'developer', 'head_admin', 'admin', 'helper'].includes(p.staffRole)
            ? p.staffRole
            : p.group === 'superadmin'
              ? 'head_admin'
              : p.group === 'admin'
                ? 'admin'
                : 'helper';

        const [openRows] = await db.query<RowDataPacket[]>(
          'SELECT id FROM lumora_staff_shifts WHERE discord_id = ? AND clock_out_at IS NULL LIMIT 1',
          [discordId]
        );

        if (openRows.length === 0) {
          await db.query(
            `INSERT INTO lumora_staff_shifts (discord_id, staff_name, staff_role, citizenid, server_id, duration_sec, end_reason)
             VALUES (?, ?, ?, ?, ?, ?, 'active')`,
            [discordId, p.name, staffRole, p.identifier, p.source, Math.max(0, Number(p.sessionSec || 0))]
          );
        } else {
          await db.query(
            `UPDATE lumora_staff_shifts
             SET duration_sec = TIMESTAMPDIFF(SECOND, clock_in_at, CURRENT_TIMESTAMP),
                 staff_name = ?,
                 server_id = ?
             WHERE id = ?`,
            [p.name, p.source, openRows[0].id]
          );
        }
      }

      // Close stale shifts where the staff member is no longer in the live heartbeat
      const [allOpen] = await db.query<RowDataPacket[]>(
        'SELECT id, discord_id FROM lumora_staff_shifts WHERE clock_out_at IS NULL'
      );
      for (const row of allOpen) {
        const dId = String(row.discord_id);
        if (!activeStaffDiscordIds.has(dId)) {
          await db.query(
            `UPDATE lumora_staff_shifts
             SET clock_out_at = CURRENT_TIMESTAMP,
                 duration_sec = TIMESTAMPDIFF(SECOND, clock_in_at, CURRENT_TIMESTAMP),
                 end_reason = 'server_left'
             WHERE id = ?`,
            [row.id]
          );
        }
      }
    } catch {
      // Non-fatal background sync
    } finally {
      this.syncingShifts = false;
    }
  }

  public broadcastPanel(event: string, data: unknown) {
    const payload = JSON.stringify({ event, ts: Date.now(), data });
    for (const client of this.panelClients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }

  public sendCommand(
    command: string,
    data: Record<string, unknown>,
    timeoutMs = 7000
  ): Promise<{ ok: boolean; error?: string; [key: string]: unknown }> {
    if (!this.fivemSocket || this.fivemSocket.readyState !== WebSocket.OPEN) {
      return Promise.resolve({ ok: false, error: 'Bridge FiveM sedang tidak terhubung.' });
    }

    const requestId = crypto.randomUUID();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingCommands.delete(requestId);
        resolve({ ok: false, error: 'Timeout menunggu respons dari server FiveM.' });
      }, timeoutMs);

      this.pendingCommands.set(requestId, { resolve, timer });
      this.fivemSocket!.send(JSON.stringify({ command, data, requestId }));
    });
  }
}

export const fivemBridge = new FiveMBridgeHub();
