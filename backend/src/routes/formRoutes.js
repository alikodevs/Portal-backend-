import { Router } from 'express';
import { USCISForm } from '../models/index.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const { case_type } = req.query;
    let forms = await USCISForm.findAll({
      order: [['code', 'ASC']],
    });

    if (case_type) {
      forms = forms.filter((f) => {
        const types = f.related_case_types;
        if (Array.isArray(types)) {
          return types.includes(case_type);
        }
        return false;
      });
    }

    res.json({ success: true, count: forms.length, data: forms });
  } catch (err) {
    next(err);
  }
});

router.get('/:code', async (req, res, next) => {
  try {
    const form = await USCISForm.findOne({
      where: { code: req.params.code },
    });
    if (!form) {
      return res.status(404).json({ success: false, message: 'USCIS form not found' });
    }
    res.json({ success: true, data: form });
  } catch (err) {
    next(err);
  }
});

router.patch('/:idOrCode', async (req, res, next) => {
  try {
    const { idOrCode } = req.params;
    const { Op } = await import('sequelize');
    const form = await USCISForm.findOne({
      where: {
        [Op.or]: [{ id: idOrCode }, { code: idOrCode }],
      },
    });

    if (!form) {
      return res.status(404).json({ success: false, message: 'USCIS form not found' });
    }

    const { fee, edition_date, last_checked_at, name, description, instructions_url, pdf_url } = req.body;
    const updates = {};
    if (fee !== undefined) updates.fee = fee;
    if (edition_date !== undefined) updates.edition_date = edition_date;
    if (last_checked_at !== undefined) updates.last_checked_at = last_checked_at;
    if (name !== undefined) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (instructions_url !== undefined) updates.instructions_url = instructions_url;
    if (pdf_url !== undefined) updates.pdf_url = pdf_url;

    await form.update(updates);
    res.json({ success: true, data: form });
  } catch (err) {
    next(err);
  }
});

export default router;
