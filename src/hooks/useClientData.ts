import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Tables } from "@/types/database";
import { 
  clientService, 
  matterService, 
  appointmentService, 
  documentService, 
  billingService, 
  messageService,
  httpClient,
} from "@/services";

// Hook to get the current client's data
export function useClientProfile() {
  const { user, isClient } = useAuth();
  
  return useQuery({
    queryKey: ["client-profile", user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const clients = await clientService.getClients({ user_id: user.id });
      const matched = clients?.find(
        (c: any) => c.id === user.id || c.user_id === user.id || (user.email && c.email === user.email)
      );
      return (matched || null) as Tables<"clients"> | null;
    },
    enabled: isClient && !!user?.id,
  });
}

// Hook to get the client's matters
export function useClientMatters() {
  const { data: clientProfile } = useClientProfile();
  
  return useQuery({
    queryKey: ["client-matters", clientProfile?.id],
    queryFn: async () => {
      if (!clientProfile?.id) return [];
      const data = await matterService.getMatters({ client_id: clientProfile.id });
      return data || [];
    },
    enabled: !!clientProfile?.id,
  });
}

// Hook to get the client's appointments
export function useClientAppointments() {
  const { data: clientProfile } = useClientProfile();
  
  return useQuery({
    queryKey: ["client-appointments", clientProfile?.id],
    queryFn: async () => {
      if (!clientProfile?.id) return [];
      const data = await appointmentService.getAppointments({ client_id: clientProfile.id });
      return data || [];
    },
    enabled: !!clientProfile?.id,
  });
}

// Hook to get the client's documents
export function useClientDocuments() {
  const { data: clientProfile } = useClientProfile();
  
  return useQuery({
    queryKey: ["client-documents", clientProfile?.id],
    queryFn: async () => {
      if (!clientProfile?.id) return [];
      const data = await documentService.getDocuments({ client_id: clientProfile.id });
      return data || [];
    },
    enabled: !!clientProfile?.id,
  });
}

// Hook to get the client's invoices
export function useClientInvoices() {
  const { data: clientProfile } = useClientProfile();
  
  return useQuery({
    queryKey: ["client-invoices", clientProfile?.id],
    queryFn: async () => {
      if (!clientProfile?.id) return [];
      const data = await billingService.getInvoices({ client_id: clientProfile.id });
      return data || [];
    },
    enabled: !!clientProfile?.id,
  });
}

// Hook to get the client's messages/threads with full message history
export function useClientMessages() {
  const { data: clientProfile } = useClientProfile();
  
  return useQuery({
    queryKey: ["client-messages", clientProfile?.id],
    queryFn: async () => {
      if (!clientProfile?.id) return [];
      const threads = await messageService.getThreads();
      const mine = threads?.filter(t => t.client_id === clientProfile.id) || [];
      const withMessages = await Promise.all(
        mine.map(async (t) => {
          const msgs = await messageService.getMessages(t.id).catch(() => t.messages || []);
          return { ...t, messages: msgs };
        })
      );
      return withMessages.sort((a, b) => {
        const aLast = a.messages?.[a.messages.length - 1]?.created_at || a.created_at || '';
        const bLast = b.messages?.[b.messages.length - 1]?.created_at || b.created_at || '';
        return new Date(bLast).getTime() - new Date(aLast).getTime();
      });
    },
    enabled: !!clientProfile?.id,
  });
}

// Hook for client dashboard stats
export function useClientDashboardStats() {
  const { data: clientProfile } = useClientProfile();
  
  return useQuery({
    queryKey: ["client-dashboard-stats", clientProfile?.id],
    queryFn: async () => {
      if (!clientProfile?.id) {
        return {
          activeMatters: 0,
          pendingDocuments: 0,
          unreadMessages: 0,
          upcomingAppointments: 0,
          totalBalance: 0,
          nextAppointment: null as any,
          currentMatter: null as any,
        };
      }

      const [matters, documents, threads, appointments, invoices] = await Promise.all([
        matterService.getMatters({ client_id: clientProfile.id }),
        documentService.getDocuments({ client_id: clientProfile.id }),
        messageService.getThreads(),
        appointmentService.getAppointments({ client_id: clientProfile.id }),
        billingService.getInvoices({ client_id: clientProfile.id }),
      ]);

      const clientThreads = threads?.filter(t => t.client_id === clientProfile.id) || [];
      const unreadMessages = clientThreads.reduce((count, thread) => {
        const unreadStaff = thread.messages?.filter(
          (m: any) => m.sender_type === "STAFF" && !m.read_at
        ) || [];
        return count + unreadStaff.length;
      }, 0);

      const activeMatters = matters?.filter((m: any) => m.stage !== "CLOSED" && m.current_stage_key !== "closed") || [];
      const pendingDocs =
        documents?.filter((d: any) => {
          const st = String(d.status || "").toUpperCase();
          return st === "PENDING" || st === "NEEDS_REVISION" || st === "REJECTED" || st === "REQUESTED";
        }) || [];
      const unpaidInvoices =
        invoices?.filter((i: any) => i.status === "DUE" || i.status === "OVERDUE" || i.status === "PENDING") || [];
      const totalBalance = unpaidInvoices.reduce((sum, inv) => sum + Number(inv.amount), 0);

      const activeApptStatuses = new Set([
        "BOOKED",
        "CONFIRMED",
        "ACCEPTED_PENDING_PAYMENT",
        "REQUESTED",
        "RESCHEDULE_PROPOSED",
      ]);
      const upcomingAppointments = (appointments || [])
        .filter((a) => activeApptStatuses.has(a.status || ""))
        .sort((a, b) => new Date(a.date_time).getTime() - new Date(b.date_time).getTime());

      return {
        activeMatters: activeMatters.length,
        pendingDocuments: pendingDocs.length,
        unreadMessages,
        upcomingAppointments: upcomingAppointments.length,
        totalBalance,
        nextAppointment: upcomingAppointments[0] || null,
        currentMatter: activeMatters[0] || null,
      };
    },
    enabled: !!clientProfile?.id,
  });
}

// Active selected matter synced across client pages
export function useActiveClientMatter(matters?: any[]) {
  const [selectedId, setSelectedId] = useState<string>(
    () => localStorage.getItem("serawit_active_matter_id") || ""
  );

  useEffect(() => {
    const sync = () => setSelectedId(localStorage.getItem("serawit_active_matter_id") || "");
    window.addEventListener("serawit-matter-change", sync);
    return () => window.removeEventListener("serawit-matter-change", sync);
  }, []);

  const list = matters || [];
  const activeMatter = list.find((m) => m.id === selectedId) || list[0] || null;

  const setActiveMatterId = (id: string) => {
    localStorage.setItem("serawit_active_matter_id", id);
    setSelectedId(id);
    window.dispatchEvent(new Event("serawit-matter-change"));
  };

  return { activeMatter, setActiveMatterId };
}

// Client-visible checklist tasks
export function useClientTasks() {
  const { data: clientProfile } = useClientProfile();
  return useQuery({
    queryKey: ["client-tasks", clientProfile?.id],
    queryFn: () => httpClient.get<any[]>("/tasks"),
    enabled: !!clientProfile?.id,
  });
}

export function useToggleClientTask() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (taskId: string) => httpClient.patch(`/tasks/${taskId}/complete`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["client-tasks"] });
      toast({ title: "Checklist updated" });
    },
  });
}

// Hook to send a message
export function useSendMessage() {
  const { data: clientProfile } = useClientProfile();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      threadId,
      text,
      attachment_url,
    }: {
      threadId: string;
      text: string;
      attachment_url?: string | null;
    }) => {
      if (!clientProfile?.id) {
        throw new Error("Not authenticated");
      }

      return await messageService.sendMessage({
        thread_id: threadId,
        body: text,
        text,
        attachment_url: attachment_url || null,
        sender_id: clientProfile.id,
        sender_type: "CLIENT" as any,
        tenant_id: clientProfile.tenant_id,
      } as any);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["client-messages"] });
      queryClient.invalidateQueries({ queryKey: ["client-dashboard-stats"] });
      toast({ title: "Message sent" });
    },
    onError: (error: any) => {
      toast({ title: "Error sending message", description: error.message, variant: "destructive" });
    },
  });
}
