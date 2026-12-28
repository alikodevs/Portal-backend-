import { PracticeArea, MatterType, StageTemplate, AuditLog, Matter } from '../models/index.js';
import { DEFAULT_TENANT_ID } from '../middleware/tenantMiddleware.js';

/**
 * GET /api/practices/configuration
 * Returns enabled/configured practice areas, matter types, and stage templates for active tenant
 */
export const getPracticeConfiguration = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;

    const [areas, types, stages] = await Promise.all([
      PracticeArea.findAll({ where, order: [['name', 'ASC']] }),
      MatterType.findAll({ where, order: [['name', 'ASC']] }),
      StageTemplate.findAll({ where, order: [['sort_order', 'ASC']] }),
    ]);

    res.json({
      success: true,
      data: {
        areas,
        types,
        stages,
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/practices/areas/:id
 * Toggle practice area enabled state or rename it
 */
export const updatePracticeArea = async (req, res, next) => {
  try {
    let area = null;
    const idOrKey = req.params.id;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrKey);
    if (isUuid) {
      try {
        area = await PracticeArea.findByPk(idOrKey);
      } catch {
        area = null;
      }
    }
    if (!area) {
      const where = { key: idOrKey };
      if (req.tenantId) where.tenant_id = req.tenantId;
      area = await PracticeArea.findOne({ where });
    }
    if (!area) {
      return res.status(404).json({ success: false, message: 'Practice area not found' });
    }
    const updates = {};
    if (typeof req.body.enabled === 'boolean') updates.enabled = req.body.enabled;
    if (req.body.name) updates.name = String(req.body.name).trim();

    const beforeState = { enabled: area.enabled, name: area.name };
    await area.update(updates);

    // Audit Log: Log every switch (who, when, before and after)
    try {
      await AuditLog.create({
        tenant_id: area.tenant_id,
        user_id: req.user?.id || null,
        action: typeof updates.enabled === 'boolean'
          ? (updates.enabled ? 'practice.enabled' : 'practice.disabled')
          : 'practice.updated',
        entity_type: 'practice_area',
        entity_id: area.id,
        metadata: {
          practice_key: area.key,
          practice_name: area.name,
          before: beforeState,
          after: updates,
          details: typeof updates.enabled === 'boolean'
            ? `${area.name}: ${beforeState.enabled ? 'on' : 'off'} → ${updates.enabled ? 'on' : 'off'}`
            : `${area.name} updated`,
          user_name: req.user?.full_name || req.user?.name || req.user?.email || 'Admin',
          user_email: req.user?.email || 'admin',
        },
      });
    } catch (e) {
      console.warn('[AuditLog] failed to log practice area change:', e?.message);
    }

    res.json({ success: true, data: area });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/practices/matter-types
 * Creates a new configured matter type under a practice area
 */
export const createMatterType = async (req, res, next) => {
  try {
    const { practice_area_id, name, key, number_prefix, default_fee_model } = req.body;
    if (!practice_area_id || !name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'practice_area_id and name are required' });
    }

    const area = await PracticeArea.findByPk(practice_area_id);
    if (!area) {
      return res.status(404).json({ success: false, message: 'Practice area not found' });
    }

    const tenant_id = area.tenant_id || req.tenantId || DEFAULT_TENANT_ID;
    const generatedKey =
      key ||
      `custom_${String(name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')}_${Date.now().toString().slice(-4)}`;

    const matterType = await MatterType.create({
      tenant_id,
      practice_area_id: area.id,
      key: generatedKey,
      name: String(name).trim(),
      number_prefix: number_prefix || 'MAT',
      default_fee_model: default_fee_model || 'flat',
      enabled: true,
    });

    try {
      await AuditLog.create({
        tenant_id,
        user_id: req.user?.id || null,
        action: 'matter_type.created',
        entity_type: 'matter_type',
        entity_id: matterType.id,
        metadata: {
          practice_name: area.name,
          name: matterType.name,
          key: matterType.key,
          user_email: req.user?.email || 'admin',
        },
      });
    } catch {}

    res.status(201).json({ success: true, data: matterType });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/practices/matter-types/:id
 * Toggle or update a matter type
 */
export const updateMatterType = async (req, res, next) => {
  try {
    const matterType = await MatterType.findByPk(req.params.id);
    if (!matterType) {
      return res.status(404).json({ success: false, message: 'Matter type not found' });
    }
    const updates = {};
    if (typeof req.body.enabled === 'boolean') updates.enabled = req.body.enabled;
    if (req.body.name) updates.name = String(req.body.name).trim();

    await matterType.update(updates);
    res.json({ success: true, data: matterType });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/practices/stages
 * Adds a stage template to a matter type
 */
export const createStageTemplate = async (req, res, next) => {
  try {
    const { matter_type_id, name, client_name, client_explainer, sort_order, key } = req.body;
    if (!matter_type_id || !name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'matter_type_id and name are required' });
    }

    const mt = await MatterType.findByPk(matter_type_id);
    if (!mt) {
      return res.status(404).json({ success: false, message: 'Matter type not found' });
    }

    const existingCount = await StageTemplate.count({ where: { matter_type_id } });
    const cleanName = String(name).trim();
    const generatedKey =
      key ||
      `${cleanName
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '')}_${Date.now().toString().slice(-4)}`;

    const stage = await StageTemplate.create({
      tenant_id: mt.tenant_id,
      matter_type_id: mt.id,
      sort_order: typeof sort_order === 'number' ? sort_order : existingCount,
      key: generatedKey,
      name: cleanName,
      client_name: client_name ? String(client_name).trim() : cleanName,
      client_explainer: client_explainer || null,
    });

    try {
      await AuditLog.create({
        tenant_id: mt.tenant_id,
        user_id: req.user?.id || null,
        action: 'stage.created',
        entity_type: 'stage_template',
        entity_id: stage.id,
        metadata: {
          matter_type_name: mt.name,
          stage_name: stage.name,
          stage_key: stage.key,
          user_email: req.user?.email || 'admin',
        },
      });
    } catch {}

    res.status(201).json({ success: true, data: stage });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/practices/stages/:id
 * Updates a stage template (name, client_name, sort_order)
 */
export const updateStageTemplate = async (req, res, next) => {
  try {
    const stage = await StageTemplate.findByPk(req.params.id);
    if (!stage) {
      return res.status(404).json({ success: false, message: 'Stage template not found' });
    }
    const beforeName = stage.name;
    const updates = {};
    if (req.body.name) updates.name = String(req.body.name).trim();
    if (req.body.client_name) updates.client_name = String(req.body.client_name).trim();
    if (typeof req.body.sort_order === 'number') updates.sort_order = req.body.sort_order;

    await stage.update(updates);

    try {
      await AuditLog.create({
        tenant_id: stage.tenant_id,
        user_id: req.user?.id || null,
        action: 'stage.updated',
        entity_type: 'stage_template',
        entity_id: stage.id,
        metadata: {
          before: beforeName,
          after: stage.name,
          user_email: req.user?.email || 'admin',
        },
      });
    } catch {}

    res.json({ success: true, data: stage });
  } catch (err) {
    next(err);
  }
};

/**
 * DELETE /api/practices/stages/:id
 * Deletes a stage template, optionally reassigning existing matters in that stage
 */
export const deleteStageTemplate = async (req, res, next) => {
  try {
    const stage = await StageTemplate.findByPk(req.params.id);
    if (!stage) {
      return res.status(404).json({ success: false, message: 'Stage template not found' });
    }

    const { targetStageKey } = req.body || req.query;
    if (targetStageKey) {
      await Matter.update(
        { stage: targetStageKey },
        { where: { stage: stage.key } }
      ).catch(() => null);
    }

    try {
      await AuditLog.create({
        tenant_id: stage.tenant_id,
        user_id: req.user?.id || null,
        action: 'stage.deleted',
        entity_type: 'stage_template',
        entity_id: stage.id,
        metadata: {
          stage_name: stage.name,
          stage_key: stage.key,
          moved_to: targetStageKey || null,
          user_email: req.user?.email || 'admin',
        },
      });
    } catch {}

    await stage.destroy();
    res.json({ success: true, message: 'Stage removed successfully' });
  } catch (err) {
    next(err);
  }
};

