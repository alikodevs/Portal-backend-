import fs from 'node:fs';
import path from 'node:path';
import { Op } from 'sequelize';
import { MessageThread, Message, Client, Matter, MatterType, PracticeArea } from '../models/index.js';
import { isClientUser } from '../middleware/authMiddleware.js';
import { DEFAULT_TENANT_ID } from '../middleware/tenantMiddleware.js';
import { UPLOADS_ROOT } from '../middleware/uploadMiddleware.js';
import { emitNotification } from './notificationController.js';
import { ensureClientMatter } from '../utils/matterHelpers.js';

// Get all threads
export const getThreads = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;
    if (req.query.client_id) where.client_id = req.query.client_id;
    if (req.query.matter_id) where.matter_id = req.query.matter_id;

    if (isClientUser(req)) {
      where.client_id = req.user.id;
    }

    const threads = await MessageThread.findAll({
      where,
      include: [
        { model: Client, as: 'client', attributes: ['id', 'full_name', 'email'] },
        {
          model: Matter,
          as: 'matter',
          attributes: ['id', 'title', 'case_type', 'matter_type_id', 'metadata'],
          include: [
            {
              model: MatterType,
              as: 'matter_type',
              attributes: ['id', 'key', 'name'],
              include: [{ model: PracticeArea, as: 'practice_area', attributes: ['id', 'key', 'name'] }],
            },
          ],
        },
        {
          model: Message,
          as: 'messages',
          order: [['created_at', 'ASC']],
        },
      ],
      order: [['created_at', 'DESC']],
    });

    const formatted = threads.map((t) => {
      const plain = t.toJSON();
      if (plain.matter) {
        const meta = plain.matter.metadata && typeof plain.matter.metadata === 'object' ? plain.matter.metadata : {};
        plain.matter.practice_key =
          plain.matter.matter_type?.practice_area?.key ||
          meta.practice_key ||
          null;
        plain.matter.uscis_form_code = meta.uscis_form_code || null;
      }
      return plain;
    });

    res.json({ success: true, count: formatted.length, data: formatted });
  } catch (err) {
    next(err);
  }
};

// Get single thread with all its messages
export const getThreadById = async (req, res, next) => {
  try {
    const thread = await MessageThread.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Matter, as: 'matter' },
        {
          model: Message,
          as: 'messages',
          order: [['created_at', 'ASC']],
        },
      ],
    });
    if (!thread) {
      return res.status(404).json({ success: false, message: 'Message thread not found' });
    }
    if (isClientUser(req) && thread.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    res.json({ success: true, data: thread });
  } catch (err) {
    next(err);
  }
};

// Create a new thread (enforces 1 thread per client per matter)
export const createThread = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (!payload.tenant_id && req.tenantId) payload.tenant_id = req.tenantId;
    if (isClientUser(req)) {
      payload.client_id = req.user.id;
    }

    if (payload.client_id) {
      payload.matter_id = await ensureClientMatter({
        tenantId: payload.tenant_id,
        clientId: payload.client_id,
        matterId: payload.matter_id || null,
      });
    }

    let thread = null;
    let created = false;
    if (payload.client_id && payload.matter_id) {
      thread = await MessageThread.findOne({
        where: {
          tenant_id: payload.tenant_id || DEFAULT_TENANT_ID,
          client_id: payload.client_id,
          matter_id: payload.matter_id,
        },
        order: [['created_at', 'ASC']],
      });
    }

    if (!thread) {
      thread = await MessageThread.create(payload);
      created = true;
    }

    // If initial message provided, create it
    if (req.body.initial_message) {
      const senderType = isClientUser(req) ? 'CLIENT' : req.body.sender_type || 'STAFF';
      await Message.create({
        tenant_id: thread.tenant_id,
        thread_id: thread.id,
        sender_id: req.body.sender_id || req.user?.id || thread.client_id,
        sender_type: senderType,
        text: req.body.initial_message,
        attachment_url: req.body.attachment_url || null,
      });

      await emitNotification({
        tenant_id: thread.tenant_id,
        recipient_type: senderType === 'CLIENT' ? 'STAFF' : 'CLIENT',
        recipient_id: senderType === 'CLIENT' ? null : thread.client_id,
        type: 'message',
        title: senderType === 'CLIENT' ? 'New Client Message' : 'New Attorney Message',
        description: String(req.body.initial_message).slice(0, 120),
        link: senderType === 'CLIENT' ? '/app/messages' : '/client/messages',
      });
    }

    const fullThread = await MessageThread.findByPk(thread.id, {
      include: [{ model: Message, as: 'messages' }],
    });

    res.status(created ? 201 : 200).json({ success: true, data: fullThread });
  } catch (err) {
    next(err);
  }
};

// Get messages in a thread
export const getMessagesByThread = async (req, res, next) => {
  try {
    const threadId = req.params.threadId || req.params.id;
    const thread = await MessageThread.findByPk(threadId);
    if (!thread) {
      return res.status(404).json({ success: false, message: 'Message thread not found' });
    }
    if (isClientUser(req) && thread.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const messages = await Message.findAll({
      where: { thread_id: threadId },
      order: [['created_at', 'ASC']],
    });
    res.json({ success: true, count: messages.length, data: messages });
  } catch (err) {
    next(err);
  }
};

// Send message in a thread
export const sendMessage = async (req, res, next) => {
  try {
    const threadId = req.params.threadId || req.body.thread_id;
    if (!threadId) {
      return res.status(400).json({ success: false, message: 'thread_id is required' });
    }

    const thread = await MessageThread.findByPk(threadId);
    if (!thread) {
      return res.status(404).json({ success: false, message: 'Message thread not found' });
    }
    if (isClientUser(req) && thread.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const sender_id =
      req.user?.id ||
      req.body.sender_id ||
      (req.body.sender_type === 'STAFF' ? thread.tenant_id : thread.client_id) ||
      thread.client_id ||
      thread.tenant_id;

    const sender_type = isClientUser(req)
      ? 'CLIENT'
      : req.body.sender_type || 'STAFF';
    const text = req.body.text || req.body.body || req.body.message || '';

    const message = await Message.create({
      tenant_id: thread.tenant_id,
      thread_id: thread.id,
      sender_id,
      sender_type,
      text: text || (req.body.attachment_url ? 'Shared an attachment' : ''),
      attachment_url: req.body.attachment_url || null,
    });

    await emitNotification({
      tenant_id: thread.tenant_id,
      recipient_type: sender_type === 'CLIENT' ? 'STAFF' : 'CLIENT',
      recipient_id: sender_type === 'CLIENT' ? null : thread.client_id,
      type: 'message',
      title: sender_type === 'CLIENT' ? 'New Client Message' : 'New Message from Legal Team',
      description: String(message.text).slice(0, 120),
      link: sender_type === 'CLIENT' ? '/app/messages' : '/client/messages',
    });

    res.status(201).json({ success: true, data: message });
  } catch (err) {
    next(err);
  }
};

// Mark opposite-side messages in a thread as read
export const markThreadRead = async (req, res, next) => {
  try {
    const thread = await MessageThread.findByPk(req.params.id);
    if (!thread) {
      return res.status(404).json({ success: false, message: 'Message thread not found' });
    }
    if (isClientUser(req) && thread.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const oppositeSender = isClientUser(req) ? 'STAFF' : 'CLIENT';
    const [updatedCount] = await Message.update(
      { read_at: new Date() },
      {
        where: {
          thread_id: thread.id,
          sender_type: oppositeSender,
          read_at: { [Op.is]: null },
        },
      }
    );

    res.json({ success: true, data: { updatedCount } });
  } catch (err) {
    next(err);
  }
};

export const uploadMessageAttachment = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No attachment uploaded' });
    }
    const relFolder = req.file.destination
      ? path.relative(UPLOADS_ROOT, req.file.destination).replace(/\\/g, '/')
      : '';
    const fallbackTenant = String(req.tenantId || DEFAULT_TENANT_ID).replace(/[^a-zA-Z0-9_-]/g, '') || 'default';
    const tenantFolder = relFolder && !relFolder.startsWith('..') ? relFolder : fallbackTenant;
    res.status(201).json({
      success: true,
      data: {
        attachment_url: `/api/messages/attachments/${tenantFolder}/${req.file.filename}`,
        file_name: req.file.originalname,
        mime_type: req.file.mimetype,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const downloadMessageAttachment = async (req, res, next) => {
  try {
    const tenantFolder = String(req.params.tenantFolder || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const fileName = path.basename(String(req.params.fileName || ''));
    const fullPath = path.resolve(UPLOADS_ROOT, tenantFolder, fileName);
    if (!fullPath.startsWith(path.resolve(UPLOADS_ROOT)) || !fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: 'Attachment not found' });
    }
    return res.sendFile(fullPath);
  } catch (err) {
    next(err);
  }
};

export default {
  getThreads,
  getThreadById,
  createThread,
  getMessagesByThread,
  sendMessage,
  markThreadRead,
  uploadMessageAttachment,
  downloadMessageAttachment,
};
