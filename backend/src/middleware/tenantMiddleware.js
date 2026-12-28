import { Op } from 'sequelize';
import { tenantStorage, rawDefaultModels } from '../models/index.js';
import { getTenantDb } from '../config/tenantDb.js';

export const DEFAULT_TENANT_ID = '00000000-0000-0000-0000-000000000001';

/**
 * Middleware that resolves tenant database connection and activates
 * per-request AsyncLocalStorage context for Sequelize models.
 */
export async function tenantMiddleware(req, res, next) {
  try {
    let tenantKey =
      req.headers['x-tenant-slug'] ||
      req.headers['x-tenant-id'] ||
      req.query.tenant ||
      req.query.tenant_slug ||
      req.query.tenant_id ||
      (req.body && (req.body.tenant_slug || req.body.tenant_id));

    // If not found in headers or query, inspect host/subdomain (ignore infrastructure hosts)
    if (!tenantKey && req.hostname) {
      const parts = req.hostname.split('.');
      const infraHosts = new Set(['www', 'api', 'serawitlawbackend', 'serawitlaw']);
      if (parts.length > 2 && !infraHosts.has(parts[0].toLowerCase())) {
        tenantKey = parts[0];
      }
    }

    if (!tenantKey) {
      tenantKey = 'serawitlaw';
    }

    // Get or initialize tenant DB connection & models
    const tenantDbEntry = await getTenantDb(tenantKey, rawDefaultModels);

    req.tenantKey = tenantKey;
    req.tenantDb = tenantDbEntry.sequelize;
    req.tenantModels = tenantDbEntry.models;
    req.dbName = tenantDbEntry.dbName;

    // Resolve tenant ID from the active tenant DB
    let currentTenantId = DEFAULT_TENANT_ID;
    let resolvedTenant = null;
    try {
      if (tenantDbEntry.models.Tenant) {
        const isDefault =
          tenantKey === 'serawitlaw' ||
          tenantKey === 'default' ||
          tenantKey === DEFAULT_TENANT_ID;

        if (!isDefault) {
          const match = await tenantDbEntry.models.Tenant.findOne({
            where: {
              [Op.or]: [{ subdomain: tenantKey }, { id: tenantKey }],
            },
          });
          if (match) {
            currentTenantId = match.id;
            resolvedTenant = match;
          } else {
            const first = await tenantDbEntry.models.Tenant.findOne();
            if (first) {
              currentTenantId = first.id;
              resolvedTenant = first;
            }
          }
        } else {
          const defaultTenant = await tenantDbEntry.models.Tenant.findByPk(DEFAULT_TENANT_ID);
          if (defaultTenant) {
            currentTenantId = defaultTenant.id;
            resolvedTenant = defaultTenant;
          }
        }
      }
    } catch (e) {
      console.warn('[Tenant resolution fallback]', e.message);
    }

    const firmStatus = resolvedTenant?.branding?.status;
    if (
      (firmStatus === 'SUSPENDED' || firmStatus === 'CANCELLED') &&
      req.path !== '/api/health' &&
      !req.path.startsWith('/api/tenants/current')
    ) {
      return res.status(403).json({
        success: false,
        message: 'This firm workspace is currently suspended or cancelled. Contact support.',
      });
    }
    req.tenantId = currentTenantId;

    // Run downstream request processing inside the isolated tenant storage
    tenantStorage.run(tenantDbEntry, () => {
      next();
    });
  } catch (err) {
    console.error('[TenantMiddleware Error]', err.message);
    next(err);
  }
}

export default tenantMiddleware;
