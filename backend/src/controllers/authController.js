import crypto from 'crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Profile, Client, Tenant, Employee, PasswordResetCode, AuditLog } from '../models/index.js';

const getClientIp = (req) => {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.ip || req.socket?.remoteAddress || null;
};

async function logAuthAudit(req, { action, tenantId, userId, email, details }) {
  try {
    await AuditLog.create({
      tenant_id: tenantId || req.tenantId || DEFAULT_TENANT_ID,
      user_id: userId || null,
      action,
      entity_type: 'auth',
      entity_id: userId || null,
      ip_address: getClientIp(req),
      metadata: { email: email || null, details: details || null },
    });
  } catch (e) {
    console.warn('[AuthAudit] Could not write audit log:', e?.message);
  }
}
import { DEFAULT_TENANT_ID } from '../middleware/tenantMiddleware.js';
import { UPLOADS_ROOT } from '../middleware/uploadMiddleware.js';
import FirebaseAdminService from '../services/firebaseAdminService.js';
import NotificationService from '../services/notificationService.js';
import { isClientUser } from '../middleware/authMiddleware.js';

const JWT_SECRET = process.env.JWT_SECRET || 'serawitlaw_default_secret_key_2026';
const PBKDF2_ITERATIONS = 100000;
const PBKDF2_KEYLEN = 64;
const PBKDF2_DIGEST = 'sha512';
const LEGACY_SALT = 'serawit_salt';
const LEGACY_ITERATIONS = 1000;

// Hash password with a per-user random 16-byte salt ("salt:hash")
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .pbkdf2Sync(String(password), salt, PBKDF2_ITERATIONS, PBKDF2_KEYLEN, PBKDF2_DIGEST)
    .toString('hex');
  return `${salt}:${derived}`;
}

function isLegacyPasswordHash(storedHash) {
  return Boolean(storedHash && !String(storedHash).includes(':'));
}

// Timing-safe password verification supporting both salted ("salt:hash") and legacy hashes
export function verifyPassword(password, storedHash) {
  if (!password || !storedHash || typeof storedHash !== 'string') return false;
  try {
    if (storedHash.includes(':')) {
      const [salt, expectedHex] = storedHash.split(':');
      if (!salt || !expectedHex) return false;
      const expected = Buffer.from(expectedHex, 'hex');
      const derived = crypto.pbkdf2Sync(String(password), salt, PBKDF2_ITERATIONS, PBKDF2_KEYLEN, PBKDF2_DIGEST);
      return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
    }
    const expected = Buffer.from(storedHash, 'hex');
    const derived = crypto.pbkdf2Sync(String(password), LEGACY_SALT, LEGACY_ITERATIONS, PBKDF2_KEYLEN, PBKDF2_DIGEST);
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function formatStaffUser(profile, employee = null, extra = {}) {
  return {
    id: profile.id,
    employee_id: employee?.id || profile.employee_id || null,
    email: profile.email,
    full_name: profile.full_name || employee?.full_name || null,
    phone: profile.phone || employee?.phone || null,
    role: profile.role || employee?.role || 'STAFF',
    permissions: employee?.permissions || profile.permissions || [],
    department: employee?.department || null,
    avatar_url: profile.avatar_url || extra.avatar_url || null,
    tenant_id: profile.tenant_id,
    user_type: 'staff',
  };
}

export function formatClientUser(client, extra = {}) {
  return {
    id: client.id,
    email: client.email,
    full_name: client.full_name,
    phone: client.phone,
    address: client.address,
    email_notifications: client.email_notifications !== false,
    avatar_url: client.avatar_url || extra.avatar_url || null,
    role: 'CLIENT',
    tenant_id: client.tenant_id,
    user_type: 'client',
  };
}

// Helper to generate a lightweight signed token
export function generateToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${signature}`;
}

// Helper to verify token
export function verifyToken(token) {
  try {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, signature] = parts;

    const headerData = JSON.parse(Buffer.from(header, 'base64url').toString());
    if (headerData?.alg !== 'HS256') return null;

    const expectedSig = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${header}.${body}`)
      .digest('base64url');

    const sigBuf = Buffer.from(signature);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (data.exp && Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

// Sign in (Staff or Client)
export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    // 1. Try finding staff profile (with self-healing for legacy schemas)
    let profile = null;
    try {
      profile = await Profile.findOne({
        where: { email },
        include: [{ model: Tenant, as: 'tenant' }],
      });
    } catch (findErr) {
      console.warn('[Auth] Profile lookup warning, attempting on-the-fly migration:', findErr?.message);
      try {
        await Profile.sequelize.query('ALTER TABLE `profiles` ADD COLUMN `employee_id` CHAR(36) NULL');
        await Profile.sequelize.query('ALTER TABLE `profiles` ADD COLUMN `permissions` JSON NULL');
      } catch (alterErr) {
        // Ignored if column already exists or insufficient privileges
      }

      try {
        profile = await Profile.findOne({
          where: { email },
          include: [{ model: Tenant, as: 'tenant' }],
        });
      } catch {
        // Fallback to strictly known base columns to guarantee login never fails on missing columns
        profile = await Profile.findOne({
          where: { email },
          attributes: ['id', 'email', 'full_name', 'role', 'phone', 'password_hash', 'tenant_id'],
          include: [{ model: Tenant, as: 'tenant' }],
        }).catch(() => null);
      }
    }

    if (profile) {
      if (!profile.password_hash || !verifyPassword(password, profile.password_hash)) {
        await logAuthAudit(req, { action: 'auth.login_failed', tenantId: profile.tenant_id, userId: profile.id, email, details: 'Invalid password (staff)' });
        return res.status(401).json({ success: false, message: 'Invalid email or password' });
      }
      if (isLegacyPasswordHash(profile.password_hash)) {
        await profile.update({ password_hash: hashPassword(password) }).catch(() => {});
      }
      const employee = await Employee.findOne({ where: { email: profile.email } });
      const user = formatStaffUser(profile, employee);
      const token = generateToken(user);
      await logAuthAudit(req, { action: 'auth.login_success', tenantId: profile.tenant_id, userId: profile.id, email: profile.email, details: `Staff sign-in (${user.role})` });
      return res.json({ success: true, token, user });
    }

    // 2. Try finding client
    let client = await Client.findOne({
      where: { email },
      include: [{ model: Tenant, as: 'tenant' }],
    });

    if (client) {
      if (!client.password_hash || !verifyPassword(password, client.password_hash)) {
        await logAuthAudit(req, { action: 'auth.login_failed', tenantId: client.tenant_id, userId: client.id, email, details: 'Invalid password (client)' });
        return res.status(401).json({ success: false, message: 'Invalid email or password' });
      }
      if (isLegacyPasswordHash(client.password_hash)) {
        await client.update({ password_hash: hashPassword(password) }).catch(() => {});
      }
      const user = formatClientUser(client);
      const token = generateToken(user);
      await logAuthAudit(req, { action: 'auth.login_success', tenantId: client.tenant_id, userId: client.id, email: client.email, details: 'Client sign-in' });
      return res.json({ success: true, token, user });
    }

    await logAuthAudit(req, { action: 'auth.login_failed', email, details: 'Account not found' });
    return res.status(401).json({ success: false, message: 'Invalid email or password' });
  } catch (err) {
    next(err);
  }
};

export const logout = async (req, res) => {
  await logAuthAudit(req, {
    action: 'auth.logout',
    tenantId: req.user?.tenant_id || req.tenantId,
    userId: req.user?.id,
    email: req.user?.email,
    details: 'User signed out',
  });
  res.json({ success: true });
};

// Public self-registration (always creates a CLIENT account; staff accounts are provisioned by admins)
export const register = async (req, res, next) => {
  try {
    const email = (req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password;
    const full_name = (req.body?.full_name || '').trim() || email.split('@')[0];

    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long',
      });
    }

    const [existingClient, existingProfile] = await Promise.all([
      Client.findOne({ where: { email } }),
      Profile.findOne({ where: { email } }),
    ]);
    if (existingClient || existingProfile) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists',
      });
    }

    let tenant_id = req.body?.tenant_id || req.tenantId;
    if (!tenant_id) {
      const firstTenant = await Tenant.findOne();
      tenant_id = firstTenant ? firstTenant.id : null;
    }

    const client = await Client.create({
      tenant_id,
      email,
      full_name,
      phone: req.body?.phone || null,
      password_hash: hashPassword(password),
    });

    const user = formatClientUser(client);
    const token = generateToken(user);
    return res.status(201).json({ success: true, token, user });
  } catch (err) {
    next(err);
  }
};

// Current authenticated user
export const getMe = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }
    if (req.user.role === 'CLIENT') {
      const client = await Client.findByPk(req.user.id);
      if (client) {
        return res.json({ success: true, user: formatClientUser(client) });
      }
    } else {
      let profile = null;
      try {
        profile = await Profile.findByPk(req.user.id);
        if (!profile && req.user.email) {
          profile = await Profile.findOne({ where: { email: req.user.email } });
        }
      } catch {
        profile = await Profile.findOne({
          where: { email: req.user.email },
          attributes: ['id', 'email', 'full_name', 'role', 'phone', 'password_hash', 'tenant_id'],
        }).catch(() => null);
      }
      if (profile) {
        const employee = await Employee.findOne({ where: { email: profile.email } });
        return res.json({ success: true, user: formatStaffUser(profile, employee) });
      }
    }
    res.json({ success: true, user: req.user });
  } catch (err) {
    next(err);
  }
};

export const updateMyProfile = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }
    const { full_name, phone, address, email_notifications, password, avatar_url } = req.body || {};

    if (password !== undefined && String(password).length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long',
      });
    }

    if (isClientUser(req)) {
      const client = await Client.findByPk(req.user.id);
      if (!client) {
        return res.status(404).json({ success: false, message: 'Client account not found' });
      }
      const updates = {};
      if (full_name !== undefined) updates.full_name = String(full_name).trim();
      if (phone !== undefined) updates.phone = phone;
      if (address !== undefined) updates.address = address;
      if (email_notifications !== undefined) updates.email_notifications = Boolean(email_notifications);
      if (avatar_url !== undefined) updates.avatar_url = avatar_url;
      if (password && String(password).length >= 8) {
        updates.password_hash = hashPassword(String(password));
      }
      await client.update(updates);
      if (updates.password_hash) {
        await logAuthAudit(req, { action: 'auth.password_changed', tenantId: client.tenant_id, userId: client.id, email: client.email, details: 'Client changed password' });
      }
      return res.json({
        success: true,
        user: {
          id: client.id,
          email: client.email,
          full_name: client.full_name,
          phone: client.phone,
          address: client.address,
          email_notifications: client.email_notifications !== false,
          avatar_url: client.avatar_url || null,
          role: 'CLIENT',
          tenant_id: client.tenant_id,
          user_type: 'client',
        },
      });
    }

    const profile = await Profile.findByPk(req.user.id);
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }
    const updates = {};
    if (full_name !== undefined) updates.full_name = String(full_name).trim();
    if (phone !== undefined) updates.phone = phone;
    if (avatar_url !== undefined) updates.avatar_url = avatar_url;
    if (password && String(password).length >= 8) {
      updates.password_hash = hashPassword(String(password));
    }
    await profile.update(updates);
    if (updates.password_hash) {
      await logAuthAudit(req, { action: 'auth.password_changed', tenantId: profile.tenant_id, userId: profile.id, email: profile.email, details: 'Staff changed password' });
    }
    res.json({
      success: true,
      user: {
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        phone: profile.phone,
        role: profile.role || 'STAFF',
        avatar_url: profile.avatar_url || null,
        tenant_id: profile.tenant_id,
        user_type: 'staff',
      },
    });
  } catch (err) {
    next(err);
  }
};

export const uploadMyAvatar = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image file uploaded' });
    }

    const tenantId = req.tenantId || req.user.tenant_id || DEFAULT_TENANT_ID;
    const relFolder = req.file.destination
      ? path.relative(UPLOADS_ROOT, req.file.destination).replace(/\\/g, '/')
      : '';
    const folderPrefix =
      relFolder && !relFolder.startsWith('..')
        ? `${relFolder}/`
        : `${String(tenantId).replace(/[^a-zA-Z0-9_-]/g, '') || 'default'}/`;
    const avatarUrl = `/uploads/${folderPrefix}${req.file.filename}`;

    if (req.user.role === 'CLIENT') {
      const client = await Client.findByPk(req.user.id);
      if (!client) {
        return res.status(404).json({ success: false, message: 'Client account not found' });
      }
      if (client.avatar_url && typeof client.avatar_url === 'string' && client.avatar_url.startsWith('/uploads/')) {
        const oldRel = client.avatar_url.replace(/^\/uploads\//, '');
        const oldFull = path.resolve(UPLOADS_ROOT, oldRel);
        if (oldFull.startsWith(path.resolve(UPLOADS_ROOT)) && fs.existsSync(oldFull)) {
          try {
            fs.unlinkSync(oldFull);
          } catch {}
        }
      }
      await client.update({ avatar_url: avatarUrl });
      return res.json({
        success: true,
        avatar_url: avatarUrl,
        user: {
          id: client.id,
          email: client.email,
          full_name: client.full_name,
          phone: client.phone,
          address: client.address,
          email_notifications: client.email_notifications !== false,
          avatar_url: client.avatar_url,
          role: 'CLIENT',
          tenant_id: client.tenant_id,
          user_type: 'client',
        },
      });
    }

    const profile = await Profile.findByPk(req.user.id);
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }

    // Delete old local avatar file if it was stored under /uploads/
    if (profile.avatar_url && typeof profile.avatar_url === 'string' && profile.avatar_url.startsWith('/uploads/')) {
      const oldRel = profile.avatar_url.replace(/^\/uploads\//, '');
      const oldFull = path.resolve(UPLOADS_ROOT, oldRel);
      if (oldFull.startsWith(path.resolve(UPLOADS_ROOT)) && fs.existsSync(oldFull)) {
        try {
          fs.unlinkSync(oldFull);
        } catch {}
      }
    }

    await profile.update({ avatar_url: avatarUrl });

    const employee = await Employee.findOne({ where: { email: profile.email } });
    return res.json({
      success: true,
      avatar_url: avatarUrl,
      user: {
        id: profile.id,
        employee_id: employee?.id || profile.employee_id || null,
        email: profile.email,
        full_name: profile.full_name || employee?.full_name,
        phone: profile.phone || employee?.phone,
        role: profile.role || employee?.role || 'STAFF',
        permissions: employee?.permissions || profile.permissions || [],
        department: employee?.department || null,
        avatar_url: profile.avatar_url,
        tenant_id: profile.tenant_id,
        user_type: 'staff',
      },
    });
  } catch (err) {
    next(err);
  }
};

// Public Firebase Web Config for Google Sign-In
export const getGoogleAuthConfig = async (_req, res, next) => {
  try {
    const config = await FirebaseAdminService.getFirebaseWebConfig();
    res.json({ success: true, data: config });
  } catch (err) {
    next(err);
  }
};

// Sign in / Sign up via Google (Firebase ID Token verified by Firebase Admin SDK)
export const googleSignIn = async (req, res, next) => {
  try {
    const { idToken, portal = 'client' } = req.body || {};
    if (!idToken) {
      return res.status(400).json({ success: false, message: 'idToken is required' });
    }

    let verified;
    try {
      verified = await FirebaseAdminService.verifyFirebaseIdToken(String(idToken));
    } catch (verifyErr) {
      return res.status(401).json({
        success: false,
        message: verifyErr?.message || 'Invalid or expired Google/Firebase authentication token.',
      });
    }

    const email = String(verified.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Google account did not provide a verified email address.',
      });
    }

    const tenantId = req.tenantId || (await Tenant.findOne({ order: [['created_at', 'ASC']] }))?.id || null;

    if (portal === 'staff') {
      let profile = await Profile.findOne({ where: { email } });
      const employee = await Employee.findOne({ where: { email } });

      if (!profile) {
        profile = await Profile.create({
          tenant_id: tenantId,
          email,
          full_name: employee?.full_name || verified.name || email.split('@')[0],
          phone: employee?.phone || null,
          role: employee?.role || 'STAFF',
          employee_id: employee?.id || null,
          permissions: employee?.permissions || [],
        });
      } else {
        const updates = {};
        if (!profile.full_name && (verified.name || employee?.full_name)) {
          updates.full_name = employee?.full_name || verified.name;
        }
        if (!profile.employee_id && employee?.id) {
          updates.employee_id = employee.id;
        }
        if (employee?.permissions && (!profile.permissions || profile.permissions.length === 0)) {
          updates.permissions = employee.permissions;
        }
        if (employee?.role && profile.role === 'STAFF') {
          updates.role = employee.role;
        }
        if (Object.keys(updates).length > 0) {
          await profile.update(updates);
        }
      }

      const user = formatStaffUser(profile, employee, { avatar_url: verified.picture || null });
      const token = generateToken(user);
      return res.json({ success: true, token, user });
    }

    // Client portal default: prioritize Client record, or allow existing Staff if already staff
    let client = await Client.findOne({ where: { email } });
    if (!client) {
      const staffMatch = await Profile.findOne({ where: { email } });
      if (staffMatch && req.body?.allow_staff !== false && portal !== 'client') {
        const user = formatStaffUser(staffMatch);
        const token = generateToken(user);
        return res.json({ success: true, token, user });
      }

      client = await Client.create({
        tenant_id: tenantId,
        email,
        full_name: verified.name || email.split('@')[0],
      });
    } else if (!client.full_name && verified.name) {
      await client.update({ full_name: verified.name });
    }

    const user = formatClientUser(client, { avatar_url: verified.picture || null });
    const token = generateToken(user);
    return res.json({ success: true, token, user });
  } catch (err) {
    next(err);
  }
};

// Request 6-digit password reset verification code via SMTP
export const forgotPassword = async (req, res, next) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const userType = req.body.user_type || 'staff';

    if (!email) {
      return res.status(400).json({ success: false, message: 'Email address is required' });
    }

    // Check if user exists in Profile (staff) or Client
    let targetName = null;
    let targetTenant = null;

    const profile = await Profile.findOne({
      where: { email },
      include: [{ model: Tenant, as: 'tenant' }],
    });
    const client = await Client.findOne({
      where: { email },
      include: [{ model: Tenant, as: 'tenant' }],
    });

    if (profile) {
      targetName = profile.full_name;
      targetTenant = profile.tenant;
    } else if (client) {
      targetName = client.full_name;
      targetTenant = client.tenant;
    }

    if (!profile && !client) {
      return res.status(404).json({
        success: false,
        message: 'No registered account found with that email address.',
      });
    }

    // Invalidate existing unused codes for this email
    await PasswordResetCode.update({ used: true }, { where: { email, used: false } });

    // Generate random 6-digit numeric verification code
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 mins

    await PasswordResetCode.create({
      email,
      code,
      user_type: userType,
      expires_at: expiresAt,
      used: false,
    });

    // Send verification code via SMTP
    let emailResult = null;
    try {
      emailResult = await NotificationService.sendPasswordResetCodeEmail({
        email,
        code,
        name: targetName,
        userType,
        tenant: targetTenant,
      });
    } catch (mailErr) {
      console.error('[forgotPassword] Error sending verification code email:', mailErr);
      return res.status(500).json({
        success: false,
        message: 'Failed to send verification code email. Please verify SMTP configuration.',
        error: mailErr.message,
      });
    }

    res.json({
      success: true,
      message: 'A 6-digit verification code has been sent to your email.',
      email,
      email_result: emailResult,
    });
  } catch (err) {
    next(err);
  }
};

// Verify 6-digit code before allowing new password entry
export const verifyResetCode = async (req, res, next) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const code = (req.body.code || '').trim();

    if (!email || !code) {
      return res.status(400).json({ success: false, message: 'Email and verification code are required' });
    }

    const record = await PasswordResetCode.findOne({
      where: {
        email,
        code,
        used: false,
      },
      order: [['created_at', 'DESC']],
    });

    if (!record) {
      return res.status(400).json({ success: false, message: 'Invalid verification code.' });
    }

    if (new Date() > new Date(record.expires_at)) {
      return res.status(400).json({ success: false, message: 'Verification code has expired. Please request a new code.' });
    }

    res.json({
      success: true,
      message: 'Verification code confirmed. You may now enter your new password.',
    });
  } catch (err) {
    next(err);
  }
};

// Reset password with verified code
export const resetPassword = async (req, res, next) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const code = (req.body.code || '').trim();
    const newPassword = (req.body.new_password || req.body.password || '').trim();

    if (!email || !code || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Email, verification code, and new password are required.',
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.',
      });
    }

    const record = await PasswordResetCode.findOne({
      where: {
        email,
        code,
        used: false,
      },
      order: [['created_at', 'DESC']],
    });

    if (!record) {
      return res.status(400).json({ success: false, message: 'Invalid or already used verification code.' });
    }

    if (new Date() > new Date(record.expires_at)) {
      return res.status(400).json({ success: false, message: 'Verification code has expired. Please request a new one.' });
    }

    // Invalidate code
    await record.update({ used: true });

    // Update password hash
    const passwordHash = hashPassword(newPassword);
    let updatedAny = false;

    const profile = await Profile.findOne({ where: { email } });
    if (profile) {
      await profile.update({ password_hash: passwordHash });
      updatedAny = true;
    }

    const client = await Client.findOne({ where: { email } });
    if (client) {
      await client.update({ password_hash: passwordHash });
      updatedAny = true;
    }

    if (!updatedAny) {
      return res.status(404).json({ success: false, message: 'No associated account found for this email.' });
    }

    res.json({
      success: true,
      message: 'Your password has been successfully reset. You can now sign in with your new password.',
    });
  } catch (err) {
    next(err);
  }
};
