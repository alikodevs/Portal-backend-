import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import PlatformAdminUser from '../models/PlatformAdminUser.js';
import { HttpError } from '../utils/platformHttp.js';
import { can } from '../utils/platformRbac.js';

export const COOKIE = 'pp_admin';
const MAX_AGE_MS = 12 * 60 * 60 * 1000;
const getJwtSecret = () =>
  process.env.PLATFORM_JWT_SECRET || process.env.JWT_SECRET || 'serawitlaw_default_secret_key_2026';
const isProd = () => process.env.NODE_ENV === 'production';

export function setPlatformSession(res, u) {
  const token = jwt.sign({ sub: u.id, v: u.tokenVersion }, getJwtSecret(), {
    expiresIn: '12h',
    audience: 'pp-admin',
  });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    secure: isProd(),
    sameSite: isProd() ? 'none' : 'lax',
    maxAge: MAX_AGE_MS,
    path: '/',
    domain: process.env.COOKIE_DOMAIN || undefined,
  });
}

export function clearPlatformSession(res) {
  res.clearCookie(COOKIE, {
    path: '/',
    secure: isProd(),
    sameSite: isProd() ? 'none' : 'lax',
    domain: process.env.COOKIE_DOMAIN || undefined,
  });
}

export const getRequire2faRoles = () =>
  (process.env.REQUIRE_2FA_ROLES ?? 'OWNER,ADMIN,FINANCE')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

export const getAdminEmailDomains = () =>
  (process.env.ADMIN_EMAIL_DOMAINS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);

export const mustEnable2fa = (u) => !u.totpEnabled && getRequire2faRoles().includes(u.role);

export function emailDomainProblem(email) {
  const domains = getAdminEmailDomains();
  if (!domains.length) return null;
  const domain = email.split('@')[1]?.toLowerCase() ?? '';
  return domains.includes(domain)
    ? null
    : `Use an email address at ${domains.map((d) => '@' + d).join(' or ')}.`;
}

export function enforcePlatformTwoFactor(req, _res, next) {
  if (req.admin?.mustEnable2fa) {
    return next(
      new HttpError(403, 'Turn on two-step verification in Settings to continue. Your role requires it.', {
        code: 'TWO_FACTOR_REQUIRED',
      })
    );
  }
  next();
}

export async function requirePlatformAdmin(req, _res, next) {
  try {
    const token = req.cookies?.[COOKIE];
    if (!token) throw new HttpError(401, 'Sign in to continue.');
    let payload;
    try {
      payload = jwt.verify(token, getJwtSecret(), { audience: 'pp-admin' });
    } catch {
      throw new HttpError(401, 'Your session has ended. Sign in again.');
    }
    const u = await PlatformAdminUser.findByPk(payload.sub);
    if (!u || u.status !== 'ACTIVE' || u.tokenVersion !== payload.v) {
      throw new HttpError(401, 'Your session has ended. Sign in again.');
    }
    req.admin = {
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      totpEnabled: u.totpEnabled,
      mustEnable2fa: mustEnable2fa(u),
    };
    next();
  } catch (e) {
    next(e);
  }
}

export const requirePlatformPerm = (perm) => (req, _res, next) => {
  if (!req.admin) return next(new HttpError(401, 'Sign in to continue.'));
  if (!can(req.admin.role, perm)) {
    return next(new HttpError(403, "Your role doesn't allow this. Ask an owner or admin."));
  }
  next();
};

export function requirePlatformAdminHeader(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-pp-admin') !== '1') return next(new HttpError(403, 'Request blocked.'));
  next();
}

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (t) => createHash('sha256').update(t).digest('hex');

export function passwordProblem(pw) {
  if (pw.length < 12) return 'Use at least 12 characters.';
  if (!/[a-z]/i.test(pw) || !/\d/.test(pw)) return 'Use letters and at least one number.';
  return null;
}
