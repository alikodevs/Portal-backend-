import crypto from 'node:crypto';
import { rawDefaultModels } from '../models/index.js';
import PlatformFirm from '../models/PlatformFirm.js';
import { hashPassword } from '../controllers/authController.js';

export function portalStatus() {
  return { connected: true, canImport: true };
}

export async function listPortalTenants() {
  const { Tenant, Profile } = rawDefaultModels;
  const tenants = await Tenant.findAll({ order: [['created_at', 'ASC']] });
  const results = [];
  for (const t of tenants) {
    const branding = t.branding && typeof t.branding === 'object' ? t.branding : {};
    let ownerProfile = await Profile.findOne({
      where: { tenant_id: t.id, role: 'SUPER_ADMIN' },
      order: [['created_at', 'ASC']],
    });
    if (!ownerProfile) {
      ownerProfile = await Profile.findOne({
        where: { tenant_id: t.id, role: 'FIRM_ADMIN' },
        order: [['created_at', 'ASC']],
      });
    }
    results.push({
      tenantId: t.id,
      name: t.name,
      slug: t.subdomain || null,
      ownerName: ownerProfile?.full_name || branding.attorney_name || t.name,
      ownerEmail: ownerProfile?.email || t.contact_email || branding.email || null,
    });
  }
  return results;
}

/**
 * Provisions a workspace Tenant + initial owner Profile/Employee in the core MySQL app
 * when a Firm is created in the Platform Admin dashboard (or linked if slug already exists).
 */
export async function provisionTenantForFirm(firm) {
  try {
    const { Tenant, Profile, Employee } = rawDefaultModels;
    let tenant = null;

    if (firm.tenantId) {
      tenant = await Tenant.findByPk(firm.tenantId);
    }
    if (!tenant && firm.slug) {
      tenant = await Tenant.findOne({ where: { subdomain: firm.slug } });
    }
    if (!tenant) {
      tenant = await Tenant.create({
        name: firm.name,
        subdomain: firm.slug,
        contact_email: firm.ownerEmail,
        phone: firm.phone || null,
        address: [firm.city, firm.state].filter(Boolean).join(', ') || null,
        branding: {
          firm_name: firm.name,
          short_name: firm.name,
          attorney_name: firm.ownerName,
          email: firm.ownerEmail,
          phone: firm.phone || '',
          id_prefix: `${firm.slug.slice(0, 2).toUpperCase() || 'PP'}-`,
          status: firm.status,
        },
      });
    }

    // Ensure owner Profile + Employee exist for this tenant
    if (firm.ownerEmail) {
      const existingProfile = await Profile.findOne({
        where: { email: firm.ownerEmail, tenant_id: tenant.id },
      });
      if (!existingProfile) {
        const tempPassword = crypto.randomBytes(12).toString('hex');
        const profile = await Profile.create({
          tenant_id: tenant.id,
          email: firm.ownerEmail,
          full_name: firm.ownerName || firm.name,
          role: 'FIRM_ADMIN',
          password_hash: hashPassword(tempPassword),
          phone: firm.phone || null,
        });
        const existingEmp = await Employee.findOne({
          where: { email: firm.ownerEmail, tenant_id: tenant.id },
        });
        if (!existingEmp) {
          const emp = await Employee.create({
            tenant_id: tenant.id,
            user_id: profile.id,
            full_name: firm.ownerName || firm.name,
            email: firm.ownerEmail,
            role: 'FIRM_ADMIN',
            phone: firm.phone || null,
            active: true,
          });
          await profile.update({ employee_id: emp.id });
        }
      }
    }

    if (firm.tenantId !== tenant.id || !firm.portalSyncedAt || firm.portalError) {
      await firm.update({ tenantId: tenant.id, portalSyncedAt: new Date(), portalError: null });
    }
    return tenant;
  } catch (err) {
    console.warn('[PlatformProvision] Could not provision tenant:', err?.message);
    if (firm?.update) {
      await firm.update({ portalError: String(err?.message || 'Provisioning failed').slice(0, 300) }).catch(() => {});
    }
    return null;
  }
}

/** Links a PlatformFirm to its workspace Tenant and returns { tenantId, error, firm }. */
export async function linkFirmToPortal(firmOrId) {
  const f = typeof firmOrId === 'string' ? await PlatformFirm.findByPk(firmOrId) : firmOrId;
  if (!f) return { tenantId: null, error: 'Firm not found', firm: null };
  if (f.tenantId) {
    if (!f.portalSyncedAt) await f.update({ portalSyncedAt: new Date(), portalError: null });
    return { tenantId: f.tenantId, error: null, firm: f };
  }
  const tenant = await provisionTenantForFirm(f);
  await f.reload();
  if (tenant) {
    return { tenantId: tenant.id, error: null, firm: f };
  }
  return { tenantId: null, error: f.portalError || 'Could not provision firm in portal.', firm: f };
}

export async function syncFirmStatusToTenant(firm) {
  if (!firm?.tenantId) return;
  try {
    const { Tenant } = rawDefaultModels;
    const tenant = await Tenant.findByPk(firm.tenantId);
    if (!tenant) return;
    const branding = (tenant.branding && typeof tenant.branding === 'object' ? { ...tenant.branding } : {});
    branding.status = firm.status;
    await tenant.update({ branding });
  } catch (err) {
    console.warn('[PlatformProvision] Could not sync firm status to tenant:', err?.message);
  }
}
