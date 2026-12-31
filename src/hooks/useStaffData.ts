import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Tables, TablesInsert, TablesUpdate } from "@/types/database";
import { 
  leadService,
  clientService,
  matterService,
  taskService,
  appointmentService,
  documentService,
  billingService,
  uscisFormService,
  dashboardService,
  messageService,
  DEFAULT_TENANT_ID
} from "@/services";
import { getPortalTenantId, getPortalUserRaw } from "@/lib/portalSession";

export function getActiveTenantId(): string {
  return getPortalTenantId() || DEFAULT_TENANT_ID;
}

// ============ LEADS ============
export function useLeads() {
  return useQuery({
    queryKey: ["leads"],
    queryFn: async () => {
      const data = await leadService.getLeads();
      return (data || []) as Tables<"leads">[];
    },
  });
}

export function useCreateLead() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (lead: Omit<TablesInsert<"leads">, "tenant_id"> & { tenant_id?: string }) => {
      return await leadService.createLead({ ...lead, tenant_id: lead.tenant_id || getActiveTenantId() });
    },
    onSuccess: (newLead) => {
      queryClient.setQueryData<Tables<"leads">[]>(["leads"], (old) => {
        if (!old) return [newLead];
        return [newLead, ...old.filter(l => l.id !== newLead.id)];
      });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Lead created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error creating lead", description: error.message, variant: "destructive" });
    },
  });
}

export function useUpdateLead() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ id, ...updates }: TablesUpdate<"leads"> & { id: string }) => {
      return await leadService.updateLead(id, updates);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<Tables<"leads">[]>(["leads"], (old) => {
        if (!old) return [];
        return old.map(l => l.id === updated.id ? updated : l);
      });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Lead updated successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error updating lead", description: error.message, variant: "destructive" });
    },
  });
}

// ============ CLIENTS ============
export function useClients() {
  return useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const data = await clientService.getClients();
      return (data || []) as Tables<"clients">[];
    },
  });
}

export function useCreateClient() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (client: Omit<TablesInsert<"clients">, "tenant_id"> & { tenant_id?: string }) => {
      return await clientService.createClient({ ...client, tenant_id: client.tenant_id || getActiveTenantId() });
    },
    onSuccess: (newClient) => {
      queryClient.setQueryData<Tables<"clients">[]>(["clients"], (old) => {
        if (!old) return [newClient];
        return [newClient, ...old.filter(c => c.id !== newClient.id)];
      });
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Client created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error creating client", description: error.message, variant: "destructive" });
    },
  });
}

export function useUpdateClient() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ id, ...updates }: TablesUpdate<"clients"> & { id: string }) => {
      return await clientService.updateClient(id, updates);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<Tables<"clients">[]>(["clients"], (old) => {
        if (!old) return [];
        return old.map(c => c.id === updated.id ? updated : c);
      });
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      toast({ title: "Client updated successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error updating client", description: error.message, variant: "destructive" });
    },
  });
}

// ============ MATTERS ============
export function useMatters() {
  return useQuery({
    queryKey: ["matters"],
    queryFn: async () => {
      const data = await matterService.getMatters();
      return data || [];
    },
  });
}

export function useMatter(id?: string) {
  return useQuery({
    queryKey: ["matter", id],
    queryFn: async () => {
      if (!id) return null;
      return await matterService.getMatterById(id);
    },
    enabled: Boolean(id),
  });
}

export function useCreateMatter() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (matter: Omit<TablesInsert<"matters">, "tenant_id"> & { tenant_id?: string }) => {
      return await matterService.createMatter({ ...matter, tenant_id: matter.tenant_id || getActiveTenantId() });
    },
    onSuccess: (newMatter) => {
      queryClient.setQueryData<any[]>(["matters"], (old) => {
        if (!old) return [newMatter];
        return [newMatter, ...old.filter(m => m.id !== newMatter.id)];
      });
      queryClient.invalidateQueries({ queryKey: ["matters"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Matter created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error creating matter", description: error.message, variant: "destructive" });
    },
  });
}

export function useUpdateMatter() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ id, ...updates }: TablesUpdate<"matters"> & { id: string }) => {
      return await matterService.updateMatter(id, updates);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<any[]>(["matters"], (old) => {
        if (!old) return [];
        return old.map(m => m.id === updated.id ? { ...m, ...updated } : m);
      });
      queryClient.invalidateQueries({ queryKey: ["matters"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Matter updated successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error updating matter", description: error.message, variant: "destructive" });
    },
  });
}

// ============ TASKS ============
export function useTasks() {
  return useQuery({
    queryKey: ["tasks"],
    queryFn: async () => {
      const data = await taskService.getTasks();
      return data || [];
    },
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (task: Omit<TablesInsert<"tasks">, "tenant_id"> & { tenant_id?: string }) => {
      return await taskService.createTask({ ...task, tenant_id: task.tenant_id || getActiveTenantId() });
    },
    onSuccess: (newTask) => {
      queryClient.setQueryData<any[]>(["tasks"], (old) => {
        if (!old) return [newTask];
        return [newTask, ...old.filter(t => t.id !== newTask.id)];
      });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Task created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error creating task", description: error.message, variant: "destructive" });
    },
  });
}

export function useUpdateTask() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ id, ...updates }: TablesUpdate<"tasks"> & { id: string }) => {
      return await taskService.updateTask(id, updates);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<any[]>(["tasks"], (old) => {
        if (!old) return [];
        return old.map(t => t.id === updated.id ? { ...t, ...updated } : t);
      });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Task updated successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error updating task", description: error.message, variant: "destructive" });
    },
  });
}

// ============ APPOINTMENTS ============
export function useAppointments() {
  return useQuery({
    queryKey: ["appointments"],
    queryFn: async () => {
      const data = await appointmentService.getAppointments();
      return data || [];
    },
  });
}

export function useCreateAppointment() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (appointment: Omit<TablesInsert<"appointments">, "tenant_id"> & { tenant_id?: string }) => {
      return await appointmentService.createAppointment({ ...appointment, tenant_id: appointment.tenant_id || getActiveTenantId() });
    },
    onSuccess: (newAppt) => {
      queryClient.setQueryData<any[]>(["appointments"], (old) => {
        if (!old) return [newAppt];
        return [newAppt, ...old.filter(a => a.id !== newAppt.id)];
      });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["todays-appointments"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Appointment booked successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error creating appointment", description: error.message, variant: "destructive" });
    },
  });
}

export function useUpdateAppointment() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ id, ...updates }: TablesUpdate<"appointments"> & { id: string }) => {
      return await appointmentService.updateAppointment(id, updates);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<any[]>(["appointments"], (old) => {
        if (!old) return [];
        return old.map(a => a.id === updated.id ? { ...a, ...updated } : a);
      });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["todays-appointments"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Appointment updated successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error updating appointment", description: error.message, variant: "destructive" });
    },
  });
}

// ============ DOCUMENTS ============
export function useDocuments() {
  return useQuery({
    queryKey: ["documents"],
    queryFn: async () => {
      const data = await documentService.getDocuments();
      return data || [];
    },
  });
}

export function useCreateDocument() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (doc: Omit<TablesInsert<"documents">, "tenant_id"> & { tenant_id?: string }) => {
      return await documentService.createDocument({ ...doc, tenant_id: doc.tenant_id || getActiveTenantId() });
    },
    onSuccess: (newDoc) => {
      queryClient.setQueryData<any[]>(["documents"], (old) => {
        if (!old) return [newDoc];
        return [newDoc, ...old.filter(d => d.id !== newDoc.id)];
      });
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Document created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error creating document", description: error.message, variant: "destructive" });
    },
  });
}

export function useUpdateDocument() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ id, ...updates }: TablesUpdate<"documents"> & { id: string }) => {
      return await documentService.updateDocument(id, updates);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<any[]>(["documents"], (old) => {
        if (!old) return [];
        return old.map(d => d.id === updated.id ? { ...d, ...updated } : d);
      });
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Document updated successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error updating document", description: error.message, variant: "destructive" });
    },
  });
}

// ============ INVOICES ============
export function useInvoices() {
  return useQuery({
    queryKey: ["invoices"],
    refetchOnWindowFocus: 'always',
    refetchInterval: query => query.state.data?.some(invoice => invoice.hosted_state === 'ISSUED') ? 30000 : false,
    queryFn: async () => {
      const data = await billingService.getInvoices();
      return data || [];
    },
  });
}

export function useCreateInvoice() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (invoice: Omit<TablesInsert<"invoices">, "tenant_id"> & { tenant_id?: string }) => {
      return await billingService.createInvoice({ ...invoice, tenant_id: invoice.tenant_id || getActiveTenantId() });
    },
    onSuccess: (newInv) => {
      queryClient.setQueryData<any[]>(["invoices"], (old) => {
        if (!old) return [newInv];
        return [newInv, ...old.filter(i => i.id !== newInv.id)];
      });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["payment-reminders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast({ title: "Invoice created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error creating invoice", description: error.message, variant: "destructive" });
    },
  });
}

// ============ USCIS FORMS ============
export function useUSCISForms() {
  return useQuery({
    queryKey: ["uscis-forms"],
    queryFn: async () => {
      const data = await uscisFormService.getForms();
      return (data || []) as Tables<"uscis_forms">[];
    },
  });
}

export { useDashboardStats, useDashboardOverview } from "@/features/dashboard/useDashboard";

// ============ TODAY'S APPOINTMENTS ============
export function useTodaysAppointments() {
  return useQuery({
    queryKey: ["todays-appointments"],
    queryFn: async () => {
      return await dashboardService.getTodaysAppointments();
    },
  });
}

// ============ RECENT ACTIVITY ============
export function useRecentActivity() {
  return useQuery({
    queryKey: ["recent-activity"],
    queryFn: async () => {
      return await dashboardService.getRecentActivity();
    },
  });
}

// ============ MESSAGE THREADS ============
export function useMessageThreads() {
  return useQuery({
    queryKey: ["message-threads"],
    queryFn: async () => {
      return await messageService.getThreads();
    },
  });
}

export function useMessages(threadId: string | null) {
  return useQuery({
    queryKey: ["messages", threadId],
    queryFn: async () => {
      if (!threadId) return [];
      return await messageService.getMessages(threadId);
    },
    enabled: !!threadId,
  });
}

export function useSendMessage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (message: Omit<TablesInsert<"messages">, "tenant_id" | "sender_id"> & { sender_id?: string; tenant_id?: string }) => {
      const savedUser = getPortalUserRaw();
      let senderId = message.sender_id;
      if (!senderId && savedUser) {
        try {
          senderId = JSON.parse(savedUser).id;
        } catch (_) {}
      }
      return await messageService.sendMessage({
        ...message,
        tenant_id: message.tenant_id || getActiveTenantId(),
        sender_id: senderId || "system",
      } as TablesInsert<"messages">);
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["messages", variables.thread_id] });
    },
    onError: (error: any) => {
      toast({ title: "Error sending message", description: error.message, variant: "destructive" });
    },
  });
}

export function useCreateMessageThread() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (thread: Omit<TablesInsert<"message_threads">, "tenant_id"> & { tenant_id?: string }) => {
      return await messageService.createThread({ ...thread, tenant_id: thread.tenant_id || getActiveTenantId() });
    },
    onSuccess: (newThread) => {
      queryClient.setQueryData<any[]>(["message-threads"], (old) => {
        if (!old) return [newThread];
        return [newThread, ...old.filter(t => t.id !== newThread.id)];
      });
      queryClient.invalidateQueries({ queryKey: ["message-threads"] });
    },
  });
}
