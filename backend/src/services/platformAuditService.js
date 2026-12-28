import PlatformAuditLog from '../models/PlatformAuditLog.js';

export async function audit(req, action, entityType, entityId, summary, meta) {
  try {
    await PlatformAuditLog.create({
      actorId: req?.admin?.id ?? null,
      actorEmail: req?.admin?.email ?? null,
      action,
      entityType,
      entityId: entityId ?? null,
      summary,
      meta: meta ?? null,
      ip: req?.ip ?? null,
    });
  } catch (e) {
    console.warn('[PlatformAudit] failed:', e?.message);
  }
}
