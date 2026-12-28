import { portalFields } from '@workspace/common';
import { hasPermission, RequirePermission } from '@workspace/auth';
import { DocumentStatus } from '@prisma/client/practice';
import {
  Delete,
  Put,
  ForbiddenException,
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { StorageService } from '@workspace/storage';
import { EventBusService } from '@workspace/event-bus';
import { DomainEvents } from '@workspace/contracts';
import { PrismaService } from '../prisma/prisma.service';

class CreateDocumentDto {
  @IsOptional() @IsUUID() matter_id?: string;
  @IsOptional() @IsUUID() client_id?: string;
  @IsString() file_name!: string;
  @IsString() file_url!: string;
  @IsOptional() @IsString() mime_type?: string;
  @IsString() document_type!: string;
}

@Controller('api/documents')
export class DocumentsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly storage: StorageService,
  ) {}

  private isClient(user: any): boolean {
    return user?.role === 'CLIENT' || user?.user_type === 'client';
  }

  private async lookup(req: any, id: string) {
    const doc = await this.prisma.document.findFirst({
      where: {
        id,
        tenantId: req.user.tenant_id,
        ...(this.isClient(req.user) ? { clientId: req.user.id } : {}),
      },
    });
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }

  @Get(':id')
  async findOne(@Req() req: any, @Param('id') id: string) {
    return { success: true, data: portalFields(await this.lookup(req, id)) };
  }

  @Put(':id')
  async update(
    @Req() req: any,
    @Param('id') id: string,
    @Body()
    dto: {
      document_type_other_text?: string;
      status?: DocumentStatus;
      staff_comment?: string;
      document_type?: string;
    },
  ) {
    const doc = await this.lookup(req, id);
    const client = this.isClient(req.user);
    if (!client && !hasPermission(req.user, 'manage_documents')) throw new ForbiddenException();
    if (dto.status && !Object.values(DocumentStatus).includes(dto.status))
      throw new BadRequestException('Invalid document status');
    const updated = await this.prisma.document.update({
      where: { id, tenantId: doc.tenantId },
      data: {
        documentTypeOtherText: dto.document_type_other_text,
        ...(!client
          ? { documentType: dto.document_type, status: dto.status, staffComment: dto.staff_comment }
          : {}),
      },
    });
    return { success: true, data: portalFields(updated) };
  }

  @Delete(':id')
  @RequirePermission('manage_documents')
  async remove(@Req() req: any, @Param('id') id: string) {
    const doc = await this.lookup(req, id);
    await this.prisma.document.delete({ where: { id, tenantId: doc.tenantId } });
    return { success: true };
  }

  @Get()
  async findAll(@Req() req: any, @Query('matter_id') matterId?: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const where: any = { tenantId };
    if (matterId) where.matterId = matterId;
    if (this.isClient(req.user)) where.clientId = req.user.id;

    const docs = await this.prisma.document.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, count: docs.length, data: docs.map(portalFields) };
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(@Req() req: any, @UploadedFile() file: any, @Body() body: any) {
    if (!file) throw new BadRequestException('File is required');
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const replaceId = body.replace_document_id || body.reupload_of_id;
    const previous = replaceId ? await this.lookup(req, replaceId) : null;
    const fileUrl = await this.storage.saveLocal(tenantId, file.originalname, file.buffer);
    const uploadedBy = this.isClient(req.user) ? 'CLIENT' : 'STAFF';

    const doc = previous
      ? await this.prisma.document.update({
          where: { id: previous.id, tenantId },
          data: {
            fileName: file.originalname,
            fileUrl,
            mimeType: file.mimetype,
            uploadedBy,
            status: 'PENDING',
            staffComment: null,
          },
        })
      : await this.prisma.document.create({
          data: {
            tenantId,
            matterId: body.matter_id || null,
            clientId: this.isClient(req.user) ? req.user.id : body.client_id || null,
            fileName: file.originalname,
            fileUrl,
            mimeType: file.mimetype || null,
            documentType: body.document_type || 'OTHER',
            documentTypeOtherText: body.document_type_other_text || null,
            uploadedBy,
          },
        });

    await this.eventBus.publish(DomainEvents.DOCUMENT_UPLOADED, tenantId, {
      documentId: doc.id,
      matterId: doc.matterId,
      fileName: doc.fileName,
    });
    return { success: true, data: portalFields(doc) };
  }

  @Get(':id/download')
  async download(@Req() req: any, @Param('id') id: string, @Res() res: any) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const doc = await this.prisma.document.findFirst({
      where: { id, tenantId, ...(this.isClient(req.user) ? { clientId: req.user.id } : {}) },
    });
    if (!doc) throw new NotFoundException('Document not found');

    const fileName = path.basename(doc.fileUrl);
    const filePath = this.storage.resolveSafePath(tenantId, fileName);
    if (!fs.existsSync(filePath)) throw new NotFoundException('Stored file not found');

    res.setHeader('Content-Disposition', `attachment; filename="${doc.fileName}"`);
    if (doc.mimeType) res.setHeader('Content-Type', doc.mimeType);
    return res.sendFile(filePath);
  }

  @Post()
  async create(@Req() req: any, @Body() dto: CreateDocumentDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const uploadedBy = this.isClient(req.user) ? 'CLIENT' : 'STAFF';
    const doc = await this.prisma.document.create({
      data: {
        tenantId,
        matterId: dto.matter_id ?? null,
        clientId: this.isClient(req.user) ? req.user.id : (dto.client_id ?? null),
        fileName: dto.file_name,
        fileUrl: dto.file_url,
        mimeType: dto.mime_type ?? null,
        documentType: dto.document_type,
        uploadedBy,
      },
    });

    await this.eventBus.publish(DomainEvents.DOCUMENT_UPLOADED, tenantId, {
      documentId: doc.id,
      matterId: doc.matterId,
      fileName: doc.fileName,
    });
    return { success: true, data: portalFields(doc) };
  }

  @Patch(':id/status')
  @RequirePermission('manage_documents')
  async updateStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: string; staff_comment?: string },
  ) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.document.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Document not found');

    const updated = await this.prisma.document.update({
      where: { id },
      data: {
        status: body.status as any,
        ...(body.staff_comment !== undefined ? { staffComment: body.staff_comment } : {}),
      },
    });
    return { success: true, data: updated };
  }
}
