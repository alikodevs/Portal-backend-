import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { TablesInsert, TablesUpdate } from "@/types/database";
import { billingService, httpClient, DEFAULT_TENANT_ID } from "@/services";
import { getPortalTenantId } from "@/lib/portalSession";
import { useClientProfile } from "@/hooks/useClientData";

// ============ PAYMENT PLANS ============
export function usePaymentPlans() {
  return useQuery({
    queryKey: ["payment-plans"],
    queryFn: async () => {
      return await billingService.getPaymentPlans();
    },
  });
}

export function useClientPaymentPlans() {
  const { data: clientProfile } = useClientProfile();
  return useQuery({
    queryKey: ["client-payment-plans", clientProfile?.id],
    queryFn: async () => {
      if (!clientProfile?.id) return [];
      return await billingService.getPaymentPlans({ client_id: clientProfile.id });
    },
    enabled: !!clientProfile?.id,
  });
}

type CreatePlanInput = Omit<TablesInsert<"payment_plans">, "tenant_id">;

/**
 * Create a payment plan AND generate the full schedule of invoices
 */
export function useCreatePaymentPlan() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreatePlanInput) => {
      const activeTenantId = getPortalTenantId() || DEFAULT_TENANT_ID;
      // 1. Insert payment plan
      const plan = await billingService.createPaymentPlan({
        ...input,
        tenant_id: (input as any).tenant_id || activeTenantId,
      });

      // 2. Generate invoice schedule
      const invoices: TablesInsert<"invoices">[] = [];
      const startDate = new Date(plan.billing_start_date);

      if (Number(plan.down_payment_amount) > 0) {
        invoices.push({
          tenant_id: activeTenantId,
          client_id: plan.client_id,
          matter_id: plan.matter_id,
          payment_plan_id: plan.id,
          amount: Number(plan.down_payment_amount),
          due_date: startDate.toISOString(),
          status: "DUE",
          line_items: [{ description: "Down payment", amount: Number(plan.down_payment_amount) }],
        });
      }

      for (let i = 0; i < plan.number_of_months; i++) {
        const d = new Date(startDate);
        d.setMonth(d.getMonth() + i);
        d.setDate(plan.billing_day_of_month);
        invoices.push({
          tenant_id: activeTenantId,
          client_id: plan.client_id,
          matter_id: plan.matter_id,
          payment_plan_id: plan.id,
          amount: Number(plan.monthly_amount),
          due_date: d.toISOString(),
          status: "DUE",
          line_items: [{ description: `Monthly payment ${i + 1} of ${plan.number_of_months}`, amount: Number(plan.monthly_amount) }],
        });
      }

      for (const inv of invoices) {
        await billingService.createInvoice(inv);
      }

      return plan;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payment-plans"] });
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Payment plan created", description: "Invoice schedule generated." });
    },
    onError: (e: Error) => toast({ title: "Error creating payment plan", description: e.message, variant: "destructive" }),
  });
}

export function useUpdatePaymentPlan() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, ...updates }: TablesUpdate<"payment_plans"> & { id: string }) => {
      return await httpClient.put(`/payments/plans/${id}`, updates);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payment-plans"] });
      toast({ title: "Payment plan updated" });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });
}

// ============ PAYMENT REMINDERS ============
export function usePaymentReminders() {
  return useQuery({
    queryKey: ["payment-reminders"],
    queryFn: async () => {
      return await httpClient.get<any[]>('/payments/reminders');
    },
  });
}

export function useSendReminder() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (payload: {
      id?: string;
      invoice_id?: string;
      client_id?: string | null;
      channel?: string;
      reminder_type?: string;
    }) => {
      if (payload.id && !payload.invoice_id) {
        return await httpClient.patch(`/payments/reminders/${payload.id}/send`);
      }
      return await httpClient.post('/payments/reminders', {
        invoice_id: payload.invoice_id,
        client_id: payload.client_id,
        reminder_type: payload.reminder_type || 'DUE_DATE_EMAIL',
        scheduled_date: new Date().toISOString().split('T')[0],
        status: 'PENDING',
      });
    },
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ["payment-reminders"] });
      const delivered = res?.emailDelivery?.success;
      const reason = res?.emailDelivery?.reason || res?.emailDelivery?.error;
      if (delivered) {
        toast({ title: "Invoice email sent via SMTP", description: "Reminder recorded and delivered to client." });
      } else if (reason) {
        toast({ title: "Reminder logged", description: `SMTP delivery skipped: ${reason}` });
      } else {
        toast({ title: "Reminder processed" });
      }
    },
  });
}

export function useInvoiceCronStatus() {
  return useQuery({
    queryKey: ["invoice-cron-status"],
    queryFn: async () => {
      return await httpClient.get<any>('/invoices/cron-status');
    },
  });
}

export function useProcessDueInvoices() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (force?: boolean) => {
      return await httpClient.post<any>('/invoices/process-due-notifications', { force: Boolean(force) });
    },
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ["payment-reminders"] });
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["invoice-cron-status"] });
      const d = res?.data || res;
      toast({
        title: "Due & overdue invoice cron check complete",
        description: `Checked ${d?.dueInvoicesFound ?? 0} invoice(s): ${d?.sentCount ?? 0} emailed (${d?.overdueSentCount ?? 0} overdue), ${d?.skippedCount ?? 0} skipped.`,
      });
    },
    onError: (e: Error) => toast({ title: "Failed to process due/overdue invoices", description: e.message, variant: "destructive" }),
  });
}

export function useRequestInvoicePayment() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (invoiceId: string) => {
      return await httpClient.post<any>(`/invoices/${invoiceId}/request-payment`);
    },
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ["payment-reminders"] });
      if (res?.sent || res?.success || res?.data?.sent) {
        toast({
          title: "Payment request emailed",
          description: res?.message || "Client invoice and payment link delivered via SMTP.",
        });
      } else {
        toast({
          title: "Could not send invoice email",
          description: res?.reason || res?.error || res?.message || "Verify client email and SMTP settings.",
          variant: "destructive",
        });
      }
    },
    onError: (e: Error) =>
      toast({ title: "Failed to send payment request", description: e.message, variant: "destructive" }),
  });
}

// ============ BILLING DASHBOARD STATS ============
export function useBillingStats() {
  return useQuery({
    queryKey: ["billing-stats"],
    queryFn: async () => {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString();

      const [invoices, plans, failedPayments] = await Promise.all([
        billingService.getInvoices(),
        billingService.getPaymentPlans(),
        httpClient.get<any[]>('/payments', { status: 'FAILED' }),
      ]);

      const today = new Date();
      const totalOutstanding = invoices?.filter(i => i.status === "DUE" || i.status === "OVERDUE")
        .reduce((s, i) => s + Number(i.amount), 0) ?? 0;
      const paidThisMonth = invoices?.filter(i => i.status === "PAID" && (i as any).paid_at && (i as any).paid_at >= monthStart && (i as any).paid_at <= monthEnd)
        .reduce((s, i) => s + Number(i.amount), 0) ?? 0;
      const overdueCount = invoices?.filter(i => i.status === "OVERDUE" || (i.status === "DUE" && i.due_date && new Date(i.due_date) < today)).length ?? 0;
      const upcomingMonthly = plans?.filter(p => p.status === "active").reduce((s, p) => s + Number(p.monthly_amount), 0) ?? 0;
      const failedCount = failedPayments?.length ?? 0;
      const activePlans = plans?.filter(p => p.status === "active").length ?? 0;
      const autoPayCount = plans?.filter(p => p.status === "active" && p.auto_charge_enabled).length ?? 0;

      return { totalOutstanding, paidThisMonth, overdueCount, upcomingMonthly, failedCount, activePlans, autoPayCount };
    },
  });
}
