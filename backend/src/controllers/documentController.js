import fs from 'node:fs';
import path from 'node:path';
import { Op } from 'sequelize';
import { Document, Client, Matter } from '../models/index.js';
import { isClientUser } from '../middleware/authMiddleware.js';
import { DEFAULT_TENANT_ID } from '../middleware/tenantMiddleware.js';
import { UPLOADS_ROOT } from '../middleware/uploadMiddleware.js';
import { emitNotification } from './notificationController.js';
import NotificationService from '../services/notificationService.js';
import { ensureClientMatter } from '../utils/matterHelpers.js';

function resolveLocalUploadPath(fileUrl) {
  if (!fileUrl || typeof fileUrl !== 'string') return null;
  const cleanUrl = fileUrl.replace(/^https?:\/\/[^\/]+/, '');
  const rel = cleanUrl.replace(/^\/(api\/)?uploads\//, '');
  const full = path.resolve(UPLOADS_ROOT, rel);
  if (full.startsWith(path.resolve(UPLOADS_ROOT)) && fs.existsSync(full)) {
    return full;
  }
  // Fallback: search by basename in UPLOADS_ROOT and subfolders
  const fileName = path.basename(cleanUrl);
  const inRoot = path.join(UPLOADS_ROOT, fileName);
  if (fs.existsSync(inRoot)) return inRoot;
  try {
    const subdirs = fs.readdirSync(UPLOADS_ROOT, { withFileTypes: true });
    for (const d of subdirs) {
      if (d.isDirectory()) {
        const candidate = path.join(UPLOADS_ROOT, d.name, fileName);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  } catch {}
  return null;
}

export const getDocuments = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;
    if (req.query.matter_id) where.matter_id = req.query.matter_id;
    if (req.query.client_id) where.client_id = req.query.client_id;
    if (req.query.document_type) where.document_type = req.query.document_type;
    if (req.query.status) where.status = req.query.status;

    if (isClientUser(req)) {
      where.client_id = req.user.id;
    }

    const documents = await Document.findAll({
      where,
      include: [
        { model: Client, as: 'client', attributes: ['id', 'full_name', 'email'] },
        { model: Matter, as: 'matter', attributes: ['id', 'title'] },
      ],
      order: [['created_at', 'DESC']],
    });
    res.json({ success: true, count: documents.length, data: documents });
  } catch (err) {
    next(err);
  }
};

export const getDocumentById = async (req, res, next) => {
  try {
    const document = await Document.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Matter, as: 'matter' },
      ],
    });
    if (!document) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if (isClientUser(req) && document.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    res.json({ success: true, data: document });
  } catch (err) {
    next(err);
  }
};

export const uploadDocument = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const tenantId = req.body.tenant_id || req.tenantId || DEFAULT_TENANT_ID;
    const relFolder = req.file.destination
      ? path.relative(UPLOADS_ROOT, req.file.destination).replace(/\\/g, '/')
      : '';
    const folderPrefix = relFolder && !relFolder.startsWith('..')
      ? `${relFolder}/`
      : `${String(tenantId).replace(/[^a-zA-Z0-9_-]/g, '') || 'default'}/`;
    const fileUrl = `/uploads/${folderPrefix}${req.file.filename}`;

    const clientId = isClientUser(req) ? req.user.id : req.body.client_id || null;
    const uploadedBy = isClientUser(req) ? 'CLIENT' : req.body.uploaded_by || 'STAFF';
    const replaceDocId = req.body.replace_document_id || req.body.reupload_of_id || null;
    const docType = req.body.document_type || 'OTHER';
    const resolvedMatterId = clientId
      ? await ensureClientMatter({ tenantId, clientId, matterId: req.body.matter_id || null })
      : req.body.matter_id || null;

    let targetDoc = null;
    if (replaceDocId) {
      targetDoc = await Document.findByPk(replaceDocId);
    } else if (uploadedBy === 'CLIENT' && clientId) {
      // Auto-replace the oldest NEEDS_REVISION / REQUESTED document of the same type for this client
      const matchWhere = {
        client_id: clientId,
        document_type: docType,
        status: { [Op.in]: ['NEEDS_REVISION', 'REQUESTED'] },
      };
      if (resolvedMatterId) {
        matchWhere.matter_id = resolvedMatterId;
      }
      targetDoc = await Document.findOne({
        where: matchWhere,
        order: [['created_at', 'ASC']],
      });
    }

    if (targetDoc) {
      if (isClientUser(req) && targetDoc.client_id !== req.user.id) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }

      // Remove the old rejected/revision physical file from disk if present
      const oldDiskPath = resolveLocalUploadPath(targetDoc.file_url);
      if (oldDiskPath && fs.existsSync(oldDiskPath)) {
        try {
          fs.unlinkSync(oldDiskPath);
        } catch {}
      }

      const nextStatus = uploadedBy === 'STAFF' ? req.body.status || 'APPROVED' : 'PENDING';
      await targetDoc.update({
        client_id: clientId || targetDoc.client_id,
        matter_id: resolvedMatterId || targetDoc.matter_id || null,
        file_name: req.body.file_name || req.file.originalname,
        file_url: fileUrl,
        mime_type: req.file.mimetype || null,
        document_type: docType || targetDoc.document_type || 'OTHER',
        document_type_other_text: req.body.document_type_other_text ?? targetDoc.document_type_other_text ?? null,
        uploaded_by: uploadedBy,
        status: nextStatus,
        staff_comment: null,
        created_at: new Date(),
      });

      if (uploadedBy === 'CLIENT') {
        await emitNotification({
          tenant_id: targetDoc.tenant_id,
          recipient_type: 'STAFF',
          recipient_id: null,
          type: 'document',
          title: 'Client Re-uploaded Document',
          description: `${targetDoc.file_name} (${targetDoc.document_type})`,
          link: '/app/documents',
        });
      }

      return res.status(200).json({ success: true, data: targetDoc });
    }

    const document = await Document.create({
      tenant_id: tenantId,
      client_id: clientId,
      matter_id: resolvedMatterId,
      file_name: req.body.file_name || req.file.originalname,
      file_url: fileUrl,
      mime_type: req.file.mimetype || null,
      document_type: req.body.document_type || 'OTHER',
      document_type_other_text: req.body.document_type_other_text || null,
      uploaded_by: uploadedBy,
      status: uploadedBy === 'STAFF' ? req.body.status || 'APPROVED' : 'PENDING',
    });

    if (uploadedBy === 'CLIENT') {
      await emitNotification({
        tenant_id: document.tenant_id,
        recipient_type: 'STAFF',
        recipient_id: null,
        type: 'document',
        title: 'Client Uploaded Document',
        description: `${document.file_name} (${document.document_type})`,
        link: '/app/documents',
      });
    } else if (document.client_id) {
      await emitNotification({
        tenant_id: document.tenant_id,
        recipient_type: 'CLIENT',
        recipient_id: document.client_id,
        type: 'document',
        title: 'New Document Shared by Attorney',
        description: `${document.file_name} is available in your portal.`,
        link: '/client/documents',
      });
    }

    res.status(201).json({ success: true, data: document });
  } catch (err) {
    next(err);
  }
};

export const downloadDocument = async (req, res, next) => {
  try {
    const document = await Document.findByPk(req.params.id);
    if (!document) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if (isClientUser(req) && document.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const diskPath = resolveLocalUploadPath(document.file_url);
    if (!diskPath || !fs.existsSync(diskPath)) {
      return res.status(404).json({
        success: false,
        message: 'Physical file not stored on server for this legacy record.',
      });
    }

    if (document.mime_type) {
      res.setHeader('Content-Type', document.mime_type);
    }
    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${encodeURIComponent(document.file_name || path.basename(diskPath))}"`
    );
    return res.sendFile(diskPath);
  } catch (err) {
    next(err);
  }
};

export const createDocument = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (!payload.tenant_id && req.tenantId) payload.tenant_id = req.tenantId;
    if (isClientUser(req)) {
      payload.client_id = req.user.id;
      payload.uploaded_by = 'CLIENT';
      payload.status = 'PENDING';
    }
    if (!payload.file_url && (payload.file_path || payload.url)) {
      payload.file_url = payload.file_path || payload.url;
    }
    if (!payload.document_type && (payload.doc_type || payload.type)) {
      payload.document_type = payload.doc_type || payload.type;
    }

    const document = await Document.create(payload);

    if (document.uploaded_by === 'CLIENT') {
      await emitNotification({
        tenant_id: document.tenant_id,
        recipient_type: 'STAFF',
        recipient_id: null,
        type: 'document',
        title: 'Client Uploaded Document',
        description: `${document.file_name} (${document.document_type})`,
        link: '/app/documents',
      });
    }

    res.status(201).json({ success: true, data: document });
  } catch (err) {
    next(err);
  }
};

export const updateDocument = async (req, res, next) => {
  try {
    const document = await Document.findByPk(req.params.id, {
      include: [{ model: Client, as: 'client' }],
    });
    if (!document) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if (isClientUser(req) && document.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const previousStatus = document.status;
    const updates = { ...req.body };
    if (isClientUser(req)) {
      // Clients may not self-approve documents
      delete updates.status;
      delete updates.staff_comment;
    }

    await document.update(updates);

    if (
      !isClientUser(req) &&
      updates.status &&
      updates.status !== previousStatus &&
      (updates.status === 'APPROVED' || updates.status === 'NEEDS_REVISION')
    ) {
      if (document.client_id) {
        await emitNotification({
          tenant_id: document.tenant_id,
          recipient_type: 'CLIENT',
          recipient_id: document.client_id,
          type: 'document',
          title:
            updates.status === 'APPROVED'
              ? 'Document Approved'
              : 'Document Revision Requested',
          description:
            updates.status === 'NEEDS_REVISION' && document.staff_comment
              ? `${document.file_name}: ${document.staff_comment}`
              : `${document.file_name} was marked ${updates.status}.`,
          link: '/client/documents',
        });
      }
      await NotificationService.sendDocumentStatusEmail({
        document,
        client: document.client,
      });
    }

    res.json({ success: true, data: document });
  } catch (err) {
    next(err);
  }
};

export const deleteDocument = async (req, res, next) => {
  try {
    const document = await Document.findByPk(req.params.id);
    if (!document) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if (isClientUser(req) && document.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const diskPath = resolveLocalUploadPath(document.file_url);
    if (diskPath && fs.existsSync(diskPath)) {
      fs.unlinkSync(diskPath);
    }
    await document.destroy();
    res.json({ success: true, message: 'Document deleted successfully' });
  } catch (err) {
    next(err);
  }
};
