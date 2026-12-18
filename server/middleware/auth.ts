import type { NextFunction, Request, Response } from 'express';
import { getSessionByToken, type SessionUser } from '../services/discordAuth.js';

export interface AuthedRequest extends Request {
  user?: SessionUser;
  sessionToken?: string;
}

export async function attachSession(req: AuthedRequest, _res: Response, next: NextFunction) {
  try {
    const rawToken = req.cookies?.lumora_session as string | undefined;
    if (rawToken) {
      const user = await getSessionByToken(rawToken);
      if (user) {
        req.user = user;
        req.sessionToken = rawToken;
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuthenticated(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ ok: false, error: 'Discord authentication required.' });
    return;
  }
  next();
}

export function requireStaff(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ ok: false, error: 'Discord authentication required.' });
    return;
  }
  if (req.user.accessTier !== 'superadmin' && req.user.accessTier !== 'staff') {
    res.status(403).json({
      ok: false,
      error: 'Staff operations access required (Founder, Developer, Head Admin, Admin, Helper).',
    });
    return;
  }
  next();
}

export function requireCmsAccess(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ ok: false, error: 'Discord authentication required.' });
    return;
  }
  if (req.user.accessTier !== 'superadmin' && req.user.accessTier !== 'donation_handler') {
    res.status(403).json({
      ok: false,
      error: 'CMS & Donation access required (Superadmin or Donation Handler).',
    });
    return;
  }
  next();
}

export function requireSuperadmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ ok: false, error: 'Discord authentication required.' });
    return;
  }
  if (req.user.accessTier !== 'superadmin') {
    res.status(403).json({
      ok: false,
      error: 'Superadmin access required (Founder, Developer, Head Admin).',
    });
    return;
  }
  next();
}

export function requireDevOrFounder(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ ok: false, error: 'Discord authentication required.' });
    return;
  }
  if (req.user.staffRole !== 'developer' && req.user.staffRole !== 'founder') {
    res.status(403).json({
      ok: false,
      error: 'Developer or Founder role required to edit the Dev Board.',
    });
    return;
  }
  next();
}
