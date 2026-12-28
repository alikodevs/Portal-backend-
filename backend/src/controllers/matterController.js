import { Op } from 'sequelize';
import { Matter, Client, Task, Document, Appointment, InjuryCaseDetail, CaseAssignment, Employee, PracticeArea, MatterType } from '../models/index.js';
import { isClientUser } from '../middleware/authMiddleware.js';
import { emitNotification } from './notificationController.js';
import NotificationService from '../services/notificationService.js';
import { generateMatterReference } from '../utils/matterHelpers.js';

export const getMatters = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;
    if (req.query.client_id) where.client_id = req.query.client_id;
    if (req.query.stage) where.stage = req.query.stage;
    if (req.query.case_type) where.case_type = req.query.case_type;
    if (req.query.matter_type_id) where.matter_type_id = req.query.matter_type_id;

    if (isClientUser(req)) {
      where.client_id = req.user.id;
    } else if (req.user) {
      const userRole = (req.user.role || '').toUpperCase();
      const isSuper = userRole === 'SUPER_ADMIN' || userRole === 'FIRM_ADMIN';
      const permissions = Array.isArray(req.user.permissions) ? req.user.permissions : [];
      const canViewAll = isSuper || permissions.includes('view_all_matters');
      const idsToCheck = [req.user.employee_id, req.user.id].filter(Boolean);

      if (!canViewAll && idsToCheck.length > 0) {
        // Staff without view_all_matters ONLY see their assigned matters
        const assignments = await CaseAssignment.findAll({
          where: { employee_id: { [Op.in]: idsToCheck } },
          attributes: ['matter_id'],
        });
        const assignedMatterIds = assignments.map((a) => a.matter_id).filter(Boolean);

        const orConditions = [
          { id: { [Op.in]: assignedMatterIds } },
        ];
        for (const targetId of idsToCheck) {
          orConditions.push({ assigned_staff_ids: { [Op.like]: `%${targetId}%` } });
        }
        where[Op.or] = orConditions;
      }
    }

    const matters = await Matter.findAll({
      where,
      include: [
        { model: Client, as: 'client', attributes: ['id', 'full_name', 'email', 'phone'] },
        {
          model: CaseAssignment,
          as: 'assignments',
          include: [{ model: Employee, as: 'employee', attributes: ['id', 'full_name', 'role', 'email'] }],
        },
      ],
      order: [['created_at', 'DESC']],
    });
    res.json({ success: true, count: matters.length, data: matters });
  } catch (err) {
    next(err);
  }
};

export const getMatterById = async (req, res, next) => {
  try {
    const matter = await Matter.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Task, as: 'tasks' },
        { model: Document, as: 'documents' },
        { model: Appointment, as: 'appointments' },
        { model: InjuryCaseDetail, as: 'injury_details' },
        {
          model: CaseAssignment,
          as: 'assignments',
          include: [{ model: Employee, as: 'employee' }],
        },
      ],
    });
    if (!matter) {
      return res.status(404).json({ success: false, message: 'Matter not found' });
    }
    if (isClientUser(req) && matter.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    res.json({ success: true, data: matter });
  } catch (err) {
    next(err);
  }
};

export const createMatter = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (!payload.tenant_id && req.tenantId) {
      payload.tenant_id = req.tenantId;
    }

    // Task 5: Server-side check - block creating matter for a disabled practice area
    let practiceKey = payload.practice_key || payload.practice || payload.practice_area || null;
    if (!practiceKey && payload.case_type) {
      const ct = String(payload.case_type).toLowerCase();
      if (ct.includes('felon') || ct.includes('misdemeanor') || ct.includes('dui') || ct.includes('crimin')) {
        practiceKey = 'criminal';
      } else if (ct.includes('divorce') || ct.includes('custody') || ct.includes('parenting') || ct.includes('support') || ct.includes('family')) {
        practiceKey = 'family';
      } else if (ct.includes('injury') || ct.includes('accident') || ct.includes('malpractice')) {
        practiceKey = 'personal_injury';
      } else if (ct.includes('llc') || ct.includes('corp') || ct.includes('contract') || ct.includes('business')) {
        practiceKey = 'business';
      } else if (ct.includes('real_estate') || ct.includes('title') || ct.includes('lease') || ct.includes('eviction')) {
        practiceKey = 'real_estate';
      } else if (ct.includes('will') || ct.includes('trust') || ct.includes('probate') || ct.includes('estate')) {
        practiceKey = 'estate_planning';
      } else if (ct.includes('severance') || ct.includes('wrongful') || ct.includes('discrimination') || ct.includes('employment')) {
        practiceKey = 'employment';
      }
    }

    if (payload.matter_type_id) {
      const mType = await MatterType.findByPk(payload.matter_type_id, {
        include: [{ model: PracticeArea, as: 'practice_area' }],
      });
      if (mType?.practice_area) {
        if (mType.practice_area.enabled === false) {
          return res.status(403).json({
            success: false,
            message: `Cannot create matter: practice area "${mType.practice_area.name}" is turned off.`,
          });
        }
        practiceKey = mType.practice_area.key;
      }
    } else if (practiceKey) {
      const where = { key: practiceKey };
      if (payload.tenant_id) where.tenant_id = payload.tenant_id;
      const pArea = await PracticeArea.findOne({ where });
      if (pArea && pArea.enabled === false) {
        return res.status(403).json({
          success: false,
          message: `Cannot create matter: practice area "${pArea.name}" is turned off.`,
        });
      }
    }

    if (!payload.reference_number) {
      payload.reference_number = generateMatterReference();
    }

    const matter = await Matter.create(payload);

    if (matter.client_id) {
      await emitNotification({
        tenant_id: matter.tenant_id,
        recipient_type: 'CLIENT',
        recipient_id: matter.client_id,
        type: 'status',
        title: 'New Case Opened',
        description: matter.title,
        link: '/client/status',
      });
    }

    res.status(201).json({ success: true, data: matter });
  } catch (err) {
    next(err);
  }
};

export const updateMatter = async (req, res, next) => {
  try {
    const matter = await Matter.findByPk(req.params.id, {
      include: [{ model: Client, as: 'client' }],
    });
    if (!matter) {
      return res.status(404).json({ success: false, message: 'Matter not found' });
    }

    const oldStage = matter.stage;
    await matter.update(req.body);

    if (req.body.stage && req.body.stage !== oldStage && matter.client_id) {
      await emitNotification({
        tenant_id: matter.tenant_id,
        recipient_type: 'CLIENT',
        recipient_id: matter.client_id,
        type: 'status',
        title: 'Case Stage Updated',
        description: `${matter.title} moved from ${oldStage} to ${req.body.stage}.`,
        link: '/client/status',
      });
      await NotificationService.sendStageUpdateEmail({
        matter,
        client: matter.client,
        oldStage,
        newStage: req.body.stage,
      });
    }

    res.json({ success: true, data: matter });
  } catch (err) {
    next(err);
  }
};

export const deleteMatter = async (req, res, next) => {
  try {
    const matter = await Matter.findByPk(req.params.id);
    if (!matter) {
      return res.status(404).json({ success: false, message: 'Matter not found' });
    }
    await matter.destroy();
    res.json({ success: true, message: 'Matter deleted successfully' });
  } catch (err) {
    next(err);
  }
};

export const createCaseAssignment = async (req, res, next) => {
  try {
    const { matter_id, employee_id, assignment_role = 'PARALEGAL' } = req.body;
    if (!matter_id || !employee_id) {
      return res.status(400).json({ success: false, message: 'matter_id and employee_id are required' });
    }

    const tenantId = req.tenantId || req.body.tenant_id;
    const existing = await CaseAssignment.findOne({
      where: { matter_id, employee_id },
    });
    if (existing) {
      await existing.update({ assignment_role, status: 'ACTIVE' });
      return res.json({ success: true, data: existing });
    }

    const assignment = await CaseAssignment.create({
      tenant_id: tenantId,
      matter_id,
      employee_id,
      assignment_role,
      status: 'ACTIVE',
      assigned_at: new Date(),
      assigned_by: req.user?.id || null,
    });

    const matter = await Matter.findByPk(matter_id);
    if (matter) {
      let staffIds = [];
      try {
        staffIds = Array.isArray(matter.assigned_staff_ids)
          ? matter.assigned_staff_ids
          : JSON.parse(matter.assigned_staff_ids || '[]');
      } catch {
        staffIds = [];
      }
      if (!staffIds.includes(employee_id)) {
        staffIds.push(employee_id);
        await matter.update({ assigned_staff_ids: staffIds });
      }
    }

    res.status(201).json({ success: true, data: assignment });
  } catch (err) {
    next(err);
  }
};

export const deleteCaseAssignment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const assignment = await CaseAssignment.findByPk(id);
    if (!assignment) {
      return res.status(404).json({ success: false, message: 'Assignment not found' });
    }

    const { matter_id, employee_id } = assignment;
    await assignment.destroy();

    const matter = await Matter.findByPk(matter_id);
    if (matter) {
      let staffIds = [];
      try {
        staffIds = Array.isArray(matter.assigned_staff_ids)
          ? matter.assigned_staff_ids
          : JSON.parse(matter.assigned_staff_ids || '[]');
      } catch {
        staffIds = [];
      }
      const updated = staffIds.filter((sid) => sid !== employee_id);
      await matter.update({ assigned_staff_ids: updated });
    }

    res.json({ success: true, message: 'Assignment removed' });
  } catch (err) {
    next(err);
  }
};
