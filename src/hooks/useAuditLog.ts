import { useMutation, useQuery } from "@tanstack/react-query";
import { httpClient } from "@/services";

export type AuditAction =
  | "matter.created"
  | "matter.stage_changed"
  | "document.uploaded"
  | "document.reuploaded"
  | "document.approved"
  | "document.rejected"
  | "document.deleted"
  | "document.downloaded"
  | "payment_plan.created"
  | "invoice.paid"
  | "client.created"
  | "appointment.booked";

export interface LogAuditInput {
  action: AuditAction;
  entity_type: string;
  entity_id: string;
  metadata?: Record<string, unknown>;
}

export async function logAudit(input: LogAuditInput) {
  try {
    await httpClient.post("/audit-logs", {
      action: input.action,
      entity_type: input.entity_type,
      entity_id: input.entity_id,
      metadata: input.metadata ?? {},
    });
  } catch (e) {
    console.warn("[audit] failed", e);
  }
}

export function useLogAudit() {
  return useMutation({ mutationFn: logAudit });
}

export interface AuditLogFilters {
  entity_type?: string;
  action?: string;
  from?: string;
  to?: string;
  search?: string;
}

export function useAuditLogs(filters: AuditLogFilters = {}) {
  return useQuery({
    queryKey: ["audit_logs", filters],
    queryFn: async () => {
      const data = await httpClient.get<any[]>("/audit-logs", filters);
      return data || [];
    },
  });
}
