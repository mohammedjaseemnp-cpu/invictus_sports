import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AuthSessionUser, StaffRole } from '../src/domain/types';

export interface StoredCredentialHash {
  salt: string;
  hash: string;
  updatedAt: string;
}

export type RoleCredentialMap = Partial<Record<StaffRole, StoredCredentialHash>>;

export interface AuthenticatedRequest extends Request {
  staffUser?: AuthSessionUser;
}

const SESSION_SIGNING_KEY =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

const ENV_ROLE_KEYS: Record<StaffRole, string> = {
  admin: 'ADMIN_PASSCODE',
  organiser: 'ORGANISER_PASSCODE',
  judge: 'JUDGE_PASSCODE',
};

export function hashPasscode(passcode: string): StoredCredentialHash {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return {
    salt,
    hash: derived,
    updatedAt: new Date().toISOString(),
  };
}

export function verifyPasscodeHash(
  passcode: string,
  stored: StoredCredentialHash,
): boolean {
  const derivedBuf = crypto.scryptSync(passcode, stored.salt, 64);
  const storedBuf = Buffer.from(stored.hash, 'hex');
  if (derivedBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, storedBuf);
}

export function getEnvPasscode(role: StaffRole): string | null {
  const raw = process.env[ENV_ROLE_KEYS[role]];
  if (!raw) return null;
  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    /^MY_[A-Z0-9_]+$/i.test(trimmed) ||
    trimmed === 'REPLACE_ME' ||
    trimmed === 'CHANGE_ME'
  ) {
    return null;
  }
  return trimmed;
}

export function verifyRolePasscode(
  role: StaffRole,
  passcode: string,
  storedCredentials: RoleCredentialMap,
): boolean {
  const envPasscode = getEnvPasscode(role);
  if (envPasscode !== null) {
    const a = Buffer.from(passcode, 'utf8');
    const b = Buffer.from(envPasscode, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  const stored = storedCredentials[role];
  if (!stored) return false;
  return verifyPasscodeHash(passcode, stored);
}

export function getRoleConfigurationStatus(
  storedCredentials: RoleCredentialMap,
): {
  initialized: boolean;
  roles: Record<StaffRole, { configured: boolean; source: 'env' | 'claimed' | 'unconfigured' }>;
} {
  const rolesList: StaffRole[] = ['admin', 'organiser', 'judge'];
  const roles = {} as Record<
    StaffRole,
    { configured: boolean; source: 'env' | 'claimed' | 'unconfigured' }
  >;

  let allConfigured = true;
  for (const role of rolesList) {
    if (getEnvPasscode(role) !== null) {
      roles[role] = { configured: true, source: 'env' };
    } else if (storedCredentials[role]) {
      roles[role] = { configured: true, source: 'claimed' };
    } else {
      roles[role] = { configured: false, source: 'unconfigured' };
      allConfigured = false;
    }
  }

  return {
    initialized: allConfigured,
    roles,
  };
}

interface TokenPayload {
  role: StaffRole;
  displayName: string;
  iat: number;
  exp: number;
}

export function issueSessionToken(user: AuthSessionUser): string {
  const now = Date.now();
  const payload: TokenPayload = {
    role: user.role,
    displayName: user.displayName,
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): AuthSessionUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as TokenPayload;
    if (
      !parsed ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now() ||
      (parsed.role !== 'admin' &&
        parsed.role !== 'organiser' &&
        parsed.role !== 'judge')
    ) {
      return null;
    }
    return {
      role: parsed.role,
      displayName: parsed.displayName,
    };
  } catch {
    return null;
  }
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.staffUser = user;
  next();
}

export function requireRole(...allowedRoles: StaffRole[]) {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): void => {
    if (!req.staffUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.staffUser.role)) {
      res.status(403).json({
        error: `Access denied. Role '${req.staffUser.role}' is not authorised for this action.`,
      });
      return;
    }
    next();
  };
}
