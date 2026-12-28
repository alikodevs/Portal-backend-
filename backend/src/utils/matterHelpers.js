import { Op } from 'sequelize';
import { Matter } from '../models/index.js';
import { DEFAULT_TENANT_ID } from '../middleware/tenantMiddleware.js';

export function generateMatterReference() {
  const rand = Math.floor(1000 + Math.random() * 9000);
  const ts = Date.now().toString().slice(-4);
  return `MAT-${ts}${rand}`;
}

/**
 * Ensures a valid matter_id exists for a client-scoped record (document, invoice, message thread).
 * If matterId is provided, validates ownership; otherwise finds the client's active/latest matter
 * or creates a default "General" matter.
 */
export async function ensureClientMatter({ tenantId, clientId, matterId }) {
  const effectiveTenantId = tenantId || DEFAULT_TENANT_ID;

  if (matterId) {
    const existing = await Matter.findByPk(matterId);
    if (!existing) {
      const err = new Error('Selected matter was not found');
      err.status = 404;
      throw err;
    }
    if (clientId && existing.client_id && existing.client_id !== clientId) {
      const err = new Error('Selected matter does not belong to this client');
      err.status = 400;
      throw err;
    }
    return existing.id;
  }

  if (!clientId) return null;

  const activeOrLatest = await Matter.findOne({
    where: {
      tenant_id: effectiveTenantId,
      client_id: clientId,
    },
    order: [
      ['stage', 'ASC'],
      ['created_at', 'DESC'],
    ],
  });

  if (activeOrLatest) {
    return activeOrLatest.id;
  }

  const generalMatter = await Matter.create({
    tenant_id: effectiveTenantId,
    client_id: clientId,
    title: 'General',
    case_type: 'OTHER',
    stage: 'INTAKE',
    reference_number: generateMatterReference(),
  });

  return generalMatter.id;
}
