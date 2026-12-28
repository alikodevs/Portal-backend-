import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { IsArray, IsOptional, IsString, IsUUID } from 'class-validator';
import { RequirePermission } from '@workspace/auth';
import { callService, portalFields } from '@workspace/common';
import { PrismaService } from '../prisma/prisma.service';

class AssignmentsDto {
  @IsArray() @IsUUID('all', { each: true }) matter_ids!: string[];
  @IsOptional() @IsString() assignment_role?: string;
}

@Controller('api/employees/:id/cases')
@RequirePermission('manage_team')
export class AssignmentsController {
  constructor(private readonly prisma: PrismaService) {}

  private async employee(req: any, id: string) {
    const base = process.env.USER_SERVICE_URL || 'http://127.0.0.1:3001';
    await callService(base + '/api/employees/' + id, { headers: { authorization: req.headers.authorization } });
  }

  private async list(tenantId: string, employeeId: string) {
    const rows = await this.prisma.caseAssignment.findMany({
      where: { tenantId, employeeId },
      include: { matter: true },
    });
    return {
      success: true,
      count: rows.length,
      data: rows.map((a) => portalFields({ ...a, matter: portalFields(a.matter) })),
    };
  }

  @Get()
  async cases(@Req() req: any, @Param('id', ParseUUIDPipe) employeeId: string) {
    await this.employee(req, employeeId);
    return this.list(req.user.tenant_id, employeeId);
  }

  @Post()
  async replace(@Req() req: any, @Param('id', ParseUUIDPipe) employeeId: string, @Body() dto: AssignmentsDto) {
    await this.employee(req, employeeId);
    const tenantId = req.user.tenant_id;
    const selected = new Set(dto.matter_ids);
    const assignmentRole = dto.assignment_role || 'PARALEGAL';
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'assignments:' + tenantId},0))`;
      const previous = await tx.caseAssignment.findMany({ where: { tenantId, employeeId } });
      const all = new Set([...selected, ...previous.map((a) => a.matterId)]);
      const matters = await tx.matter.findMany({ where: { tenantId, id: { in: [...all] } } });
      if (matters.length !== all.size) throw new NotFoundException('Matter not found');
      for (const matter of matters) {
        const staff = new Set(Array.isArray(matter.assignedStaffIds) ? matter.assignedStaffIds : []);
        const where = { tenantId, employeeId, matterId: matter.id };
        if (selected.has(matter.id)) {
          staff.add(employeeId);
          const updated = await tx.caseAssignment.updateMany({
            where,
            data: { assignmentRole, status: 'ACTIVE' },
          });
          if (!updated.count)
            await tx.caseAssignment.create({ data: { ...where, assignmentRole, assignedBy: req.user.id } });
        } else {
          staff.delete(employeeId);
          await tx.caseAssignment.deleteMany({ where });
        }
        await tx.matter.update({ where: { id: matter.id }, data: { assignedStaffIds: [...staff] } });
      }
    });
    return this.list(tenantId, employeeId);
  }
}
