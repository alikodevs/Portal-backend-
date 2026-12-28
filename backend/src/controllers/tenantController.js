import { Tenant, Profile, Client, Matter } from '../models/index.js';
import EmailService from '../services/emailService.js';

function sanitizeTenant(tenant) {
  if (!tenant) return tenant;
  const plain = typeof tenant.toJSON === 'function' ? tenant.toJSON() : { ...tenant };
  if (plain.branding && typeof plain.branding === 'object' && plain.branding.smtp) {
    const { pass, ...restSmtp } = plain.branding.smtp;
    plain.branding = {
      ...plain.branding,
      smtp: {
        ...restSmtp,
        has_password: Boolean(pass),
      },
    };
  }
  return plain;
}

async function resolveTargetTenant(req) {
  let tenant = null;
  if (req.tenantId) {
    tenant = await Tenant.findByPk(req.tenantId);
  }
  if (!tenant && req.tenantKey) {
    tenant = await Tenant.findOne({ where: { subdomain: req.tenantKey } });
  }
  if (!tenant) {
    tenant = await Tenant.findOne({ order: [['created_at', 'ASC']] });
  }
  return tenant;
}

export const getCurrentTenant = async (req, res, next) => {
  try {
    const tenant = await resolveTargetTenant(req);
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }
    res.json({ success: true, data: sanitizeTenant(tenant) });
  } catch (err) {
    next(err);
  }
};

export const updateCurrentTenant = async (req, res, next) => {
  try {
    const tenant = await resolveTargetTenant(req);
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }
    const payload = { ...req.body };
    // Preserve saved branding.smtp unless explicitly managed via /tenants/smtp
    if (payload.branding && typeof payload.branding === 'object' && tenant.branding?.smtp && !payload.branding.smtp?.pass) {
      payload.branding = {
        ...payload.branding,
        smtp: tenant.branding.smtp,
      };
    }
    await tenant.update(payload);
    res.json({ success: true, data: sanitizeTenant(tenant) });
  } catch (err) {
    next(err);
  }
};

export const getSmtpConfig = async (req, res, next) => {
  try {
    if (req.user?.role === 'CLIENT') {
      return res.status(403).json({ success: false, message: 'Staff permissions required' });
    }
    const tenant = await resolveTargetTenant(req);
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }
    const config = await EmailService.resolveSmtpConfig({ tenant });
    res.json({ success: true, data: EmailService.sanitizeConfigForClient(config) });
  } catch (err) {
    next(err);
  }
};

export const updateSmtpConfig = async (req, res, next) => {
  try {
    if (req.user?.role === 'CLIENT') {
      return res.status(403).json({ success: false, message: 'Staff permissions required' });
    }
    const tenant = await resolveTargetTenant(req);
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }

    const currentBranding = (tenant.branding && typeof tenant.branding === 'object' ? tenant.branding : {}) || {};
    const prevSmtp = (currentBranding.smtp && typeof currentBranding.smtp === 'object' ? currentBranding.smtp : {}) || {};
    const incoming = req.body || {};

    if (incoming.reset_to_env) {
      const { smtp, ...restBranding } = currentBranding;
      await tenant.update({ branding: restBranding });
      const resolved = await EmailService.resolveSmtpConfig({ tenant });
      return res.json({
        success: true,
        message: 'Reverted to server .env SMTP configuration.',
        data: EmailService.sanitizeConfigForClient(resolved),
      });
    }

    const nextSmtp = {
      enabled: incoming.enabled !== undefined ? Boolean(incoming.enabled) : Boolean(prevSmtp.enabled ?? incoming.host),
      service: incoming.service !== undefined ? String(incoming.service).trim() : prevSmtp.service || '',
      host: incoming.host !== undefined ? String(incoming.host).trim() : prevSmtp.host || '',
      port: incoming.port !== undefined ? Number(incoming.port) || 587 : prevSmtp.port || 587,
      secure: incoming.secure !== undefined ? Boolean(incoming.secure) : Boolean(prevSmtp.secure),
      user: incoming.user !== undefined ? String(incoming.user).trim() : prevSmtp.user || '',
      pass:
        incoming.pass !== undefined && incoming.pass !== '' && incoming.pass !== '********'
          ? String(incoming.pass)
          : incoming.clear_password
          ? ''
          : prevSmtp.pass || '',
      from_name: incoming.from_name !== undefined ? String(incoming.from_name).trim() : prevSmtp.from_name || tenant.name,
      from_email:
        incoming.from_email !== undefined
          ? String(incoming.from_email).trim()
          : prevSmtp.from_email || tenant.contact_email || '',
      send_meeting_links:
        incoming.send_meeting_links !== undefined ? Boolean(incoming.send_meeting_links) : prevSmtp.send_meeting_links !== false,
      send_invoice_due_notices:
        incoming.send_invoice_due_notices !== undefined
          ? Boolean(incoming.send_invoice_due_notices)
          : prevSmtp.send_invoice_due_notices !== false,
      invoice_due_days_before:
        incoming.invoice_due_days_before !== undefined
          ? Math.max(0, Number(incoming.invoice_due_days_before) || 0)
          : Number(prevSmtp.invoice_due_days_before || 0),
    };

    await tenant.update({
      branding: {
        ...currentBranding,
        smtp: nextSmtp,
      },
    });

    const resolved = await EmailService.resolveSmtpConfig({ tenant });
    res.json({
      success: true,
      message: 'SMTP notification settings saved.',
      data: EmailService.sanitizeConfigForClient(resolved),
    });
  } catch (err) {
    next(err);
  }
};

export const testSmtpConfig = async (req, res, next) => {
  try {
    if (req.user?.role === 'CLIENT') {
      return res.status(403).json({ success: false, message: 'Staff permissions required' });
    }
    const tenant = await resolveTargetTenant(req);
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }
    const { test_recipient, ...overrideFields } = req.body || {};
    const hasOverride = Object.keys(overrideFields).length > 0;
    const result = await EmailService.testSmtpConnection({
      tenantId: tenant.id,
      override: hasOverride ? overrideFields : null,
      testRecipient: test_recipient || req.user?.email || tenant.contact_email || '',
    });

    if (!result.success) {
      return res.status(400).json({ success: false, message: result.message, data: result });
    }

    res.json({ success: true, message: result.message, data: result });
  } catch (err) {
    next(err);
  }
};

export const provisionTenantApi = async (req, res, next) => {
  try {
    const { provisionTenant } = await import('../../scripts/provisionTenant.js');
    const result = await provisionTenant(req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

export const getTenants = async (req, res, next) => {
  try {
    const tenants = await Tenant.findAll({
      order: [['created_at', 'DESC']],
    });
    res.json({ success: true, count: tenants.length, data: tenants.map(sanitizeTenant) });
  } catch (err) {
    next(err);
  }
};

export const getTenantById = async (req, res, next) => {
  try {
    const tenant = await Tenant.findByPk(req.params.id, {
      include: [
        { model: Profile, as: 'profiles' },
        { model: Client, as: 'clients', limit: 10 },
        { model: Matter, as: 'matters', limit: 10 },
      ],
    });
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }
    res.json({ success: true, data: sanitizeTenant(tenant) });
  } catch (err) {
    next(err);
  }
};

export const createTenant = async (req, res, next) => {
  try {
    const tenant = await Tenant.create(req.body);
    res.status(201).json({ success: true, data: sanitizeTenant(tenant) });
  } catch (err) {
    next(err);
  }
};

export const updateTenant = async (req, res, next) => {
  try {
    const tenant = await Tenant.findByPk(req.params.id);
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }
    await tenant.update(req.body);
    res.json({ success: true, data: sanitizeTenant(tenant) });
  } catch (err) {
    next(err);
  }
};

export const deleteTenant = async (req, res, next) => {
  try {
    const tenant = await Tenant.findByPk(req.params.id);
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }
    await tenant.destroy();
    res.json({ success: true, message: 'Tenant deleted successfully' });
  } catch (err) {
    next(err);
  }
};
