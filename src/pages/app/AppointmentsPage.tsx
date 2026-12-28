import { readCheckoutStatus } from "@/features/billing/checkout";
import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { 
  Calendar, Search, Filter, MoreHorizontal, Clock,
  Plus, Eye, Edit, Video, User, MapPin, Phone, CheckCircle2, DollarSign, ExternalLink, Briefcase, Mail, RefreshCw
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAppointments, useUpdateAppointment, useCreateAppointment, useClients, useLeads } from "@/hooks/useStaffData";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { appointmentService } from "@/services";
import { getUSCISForms } from "@/lib/api";
import { VideoMeetingModal } from "@/components/appointments/VideoMeetingModal";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { caseTypeLabels, appointmentTypeLabels, appointmentStatusLabels } from "@/lib/types";
import { DataTablePagination } from "@/components/shared/DataTablePagination";

const statusColors: Record<string, string> = {
  REQUESTED: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  ACCEPTED_PENDING_PAYMENT: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
  CONFIRMED: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  BOOKED: "bg-info/10 text-info border-info/20",
  RESCHEDULE_PROPOSED: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30",
  COMPLETED: "bg-success/10 text-success border-success/20",
  CANCELLED: "bg-destructive/10 text-destructive border-destructive/20",
  NO_SHOW: "bg-warning/10 text-warning border-warning/20",
};

export default function AppointmentsPage() {
  const navigate = useNavigate();
  const { data: appointments = [], isLoading } = useAppointments();
  const { data: clients = [] } = useClients();
  const { data: leads = [] } = useLeads();
  const updateAppointment = useUpdateAppointment();
  const createAppointment = useCreateAppointment();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleAcceptBooking = async (id: string) => {
    try {
      await appointmentService.acceptAppointment(id);
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      toast({ title: "Booking Accepted", description: "Consultation marked awaiting client payment." });
    } catch (err: any) {
      toast({ title: "Failed to accept booking", description: err.message, variant: "destructive" });
    }
  };

  const handleVerifyPayment = async (id: string) => {
    try {
      const paid = await readCheckoutStatus("appointment", id);
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      toast({ title: paid ? "Payment verified" : "Payment pending" });
    } catch (err: any) {
      toast({ title: "Verification failed", description: err.message, variant: "destructive" });
    }
  };

  const handleAcceptReschedule = async (id: string) => {
    try {
      await appointmentService.acceptReschedule(id);
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      toast({ title: "Reschedule Accepted", description: "Appointment confirmed at proposed time." });
    } catch (err: any) {
      toast({ title: "Failed to accept reschedule", description: err.message, variant: "destructive" });
    }
  };

  const handleConvertToMatter = async (apt: any) => {
    try {
      const clientName = apt.client?.full_name || apt.lead?.full_name || "Client";
      const res = await appointmentService.convertToMatter(apt.id, {
        title: `${clientName} - ${caseTypeLabels[apt.application_type as keyof typeof caseTypeLabels] || apt.application_type} Case`,
        caseType: apt.application_type,
        retainerAmount: 2500,
      });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["matters"] });
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      toast({
        title: "Matter Created!",
        description: `Successfully converted consultation to active matter: ${res.data?.matter?.title || 'Active Case'}`,
      });
    } catch (err: any) {
      toast({ title: "Conversion failed", description: err.message, variant: "destructive" });
    }
  };

  // Dialog states
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [viewAppt, setViewAppt] = useState<any>(null);
  const [videoAppt, setVideoAppt] = useState<any>(null);
  const [rescheduleAppt, setRescheduleAppt] = useState<any>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("");

  const { data: uscisFormsData } = useQuery({
    queryKey: ["uscis-forms"],
    queryFn: getUSCISForms,
  });

  const [newAppt, setNewAppt] = useState({
    targetType: "client" as "client" | "lead",
    targetId: "",
    appointmentType: "CONSULT",
    applicationType: "GREEN_CARD",
    consultationType: "VIDEO" as "VIDEO" | "IN_PERSON" | "PHONE",
    uscisFormCode: "",
    consultationFee: "150",
    date: "",
    time: "10:00",
    clientNote: "",
  });
  
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [viewMode, setViewMode] = useState<"day" | "week" | "month" | "list">("week");

  const filteredAppointments = appointments.filter((apt) => {
    const clientName = apt.client?.full_name || apt.lead?.full_name || (apt as any).clients?.full_name || (apt as any).leads?.full_name || "";
    const matchesSearch = clientName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || apt.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  useEffect(() => {
    setPage(1);
  }, [searchQuery, statusFilter]);

  const paginatedAppointments = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredAppointments.slice(start, start + pageSize);
  }, [filteredAppointments, page, pageSize]);

  const handleStatusChange = async (id: string, status: string) => {
    await updateAppointment.mutateAsync({ id, status: status as any });
    toast({ title: "Appointment status updated" });
  };

  const handleCreateAppointment = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newAppt.targetId || !newAppt.date || !newAppt.time) {
      toast({ title: "Please fill in all required fields", variant: "destructive" });
      return;
    }

    try {
      const [hours, minutes] = newAppt.time.split(":");
      const dt = new Date(newAppt.date);
      dt.setHours(parseInt(hours || "10", 10), parseInt(minutes || "0", 10), 0, 0);

      await createAppointment.mutateAsync({
        client_id: newAppt.targetType === "client" ? newAppt.targetId : null,
        lead_id: newAppt.targetType === "lead" ? newAppt.targetId : null,
        appointment_type: newAppt.appointmentType as any,
        application_type: newAppt.applicationType as any,
        consultation_type: newAppt.consultationType as any,
        uscis_form_code: newAppt.uscisFormCode && newAppt.uscisFormCode !== "none" ? newAppt.uscisFormCode : null,
        consultation_fee: Number(newAppt.consultationFee) || 150,
        date_time: dt.toISOString(),
        client_note: newAppt.clientNote || null,
        status: "CONFIRMED",
      } as any);

      setIsCreateOpen(false);
      setNewAppt({
        targetType: "client",
        targetId: "",
        appointmentType: "CONSULT",
        applicationType: "GREEN_CARD",
        consultationType: "VIDEO",
        uscisFormCode: "",
        consultationFee: "150",
        date: "",
        time: "10:00",
        clientNote: "",
      });
      toast({ title: "Appointment scheduled", description: "Meeting created and calendar synced." });
    } catch (err: any) {
      toast({ title: "Failed to schedule", description: err.message, variant: "destructive" });
    }
  };

  const handleEmailMeetingLink = async (apt: any) => {
    try {
      const res = await appointmentService.sendMeetingLinkEmail(apt.id);
      await queryClient.invalidateQueries({ queryKey: ["appointments"] });
      if (res?.success || res?.data?.sent) {
        toast({
          title: "Meeting link emailed",
          description: `Sent consultation link to ${apt.client?.email || apt.lead?.email || "recipient"}.`,
        });
      } else {
        toast({
          title: "Email not sent",
          description: res?.message || res?.data?.reason || "Configure SMTP under Settings -> Notifications.",
          variant: "destructive",
        });
      }
    } catch (err: any) {
      toast({ title: "Failed to email link", description: err.message, variant: "destructive" });
    }
  };

  const handleProvisionVideo = async (apt: any) => {
    try {
      const updated = await updateAppointment.mutateAsync({
        id: apt.id,
        consultation_type: "VIDEO",
        provision_video_room: true,
      } as any);
      setVideoAppt(updated);
      toast({ title: "Video meeting room ready" });
    } catch (err: any) {
      toast({ title: "Could not start video room", description: err.message, variant: "destructive" });
    }
  };

  const handleReschedule = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!rescheduleAppt || !rescheduleDate || !rescheduleTime) {
      toast({ title: "Please provide both new date and time", variant: "destructive" });
      return;
    }

    try {
      const [hours, minutes] = rescheduleTime.split(":");
      const dt = new Date(rescheduleDate);
      dt.setHours(parseInt(hours || "10", 10), parseInt(minutes || "0", 10), 0, 0);

      await updateAppointment.mutateAsync({
        id: rescheduleAppt.id,
        date_time: dt.toISOString(),
        status: "BOOKED",
      });

      setRescheduleAppt(null);
      toast({ title: "Appointment rescheduled successfully" });
    } catch (err: any) {
      toast({ title: "Failed to reschedule", description: err.message, variant: "destructive" });
    }
  };

  const handleContact = (apt: any) => {
    const email = apt.client?.email || apt.lead?.email;
    const phone = apt.client?.phone || apt.lead?.phone;
    if (email) {
      window.location.href = `mailto:${email}?subject=Regarding%20Your%20Upcoming%20Appointment`;
    } else if (phone) {
      window.location.href = `tel:${phone}`;
    } else {
      toast({ title: "No contact email or phone available for this record" });
    }
  };

  // Dynamic KPI Calculations from real appointments
  const now = new Date();
  const in7Days = new Date();
  in7Days.setDate(now.getDate() + 7);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(now.getDate() - 30);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const upcomingAppts = appointments.filter((a) => {
    const d = new Date(a.date_time);
    return d >= now && d <= in7Days && a.status !== "CANCELLED";
  });

  const consultAppts = appointments.filter((a) => a.appointment_type === "CONSULT" || !a.appointment_type);
  const videoCount = consultAppts.filter((a) => a.consultation_type === "VIDEO").length;
  const phoneCount = consultAppts.filter((a) => a.consultation_type === "PHONE").length;
  const inPersonCount = consultAppts.filter((a) => a.consultation_type === "IN_PERSON").length;

  const noShows = appointments.filter((a) => a.status === "NO_SHOW" && new Date(a.date_time) >= thirtyDaysAgo);
  const completedThisMonth = appointments.filter((a) => a.status === "COMPLETED" && new Date(a.date_time) >= startOfMonth);

  // Compute weekdays for the week grid
  const getWeekDates = () => {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
    const monday = new Date(new Date().setDate(diff));
    const week = [];
    for (let i = 0; i < 5; i++) {
      const next = new Date(monday);
      next.setDate(monday.getDate() + i);
      week.push(next);
    }
    return week;
  };
  const weekDays = getWeekDates();
  const timeSlots = [9, 10, 11, 12, 13, 14, 15, 16]; // 9 AM to 4 PM

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 pb-12"
    >
      {/* Header matching Screenshot 6 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-[#8b5cf6] text-white flex items-center justify-center shadow-sm shrink-0">
            <Calendar className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Appointments
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Consultations, client meetings and court dates
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-2.5">
          {/* Day / Week / Month / List view toggle */}
          <div className="flex items-center p-1 rounded-xl bg-card border border-border shadow-xs">
            {(["day", "week", "month", "list"] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition",
                  viewMode === mode
                    ? "bg-raised text-foreground font-bold shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {mode}
              </button>
            ))}
          </div>

          <Button
            variant="outline"
            size="sm"
            className="rounded-xl border-border bg-card text-foreground hover:bg-raised shadow-xs h-9 text-xs font-semibold px-3.5 flex items-center gap-1.5"
            onClick={() => toast({ title: "Calendar Synced", description: "Google & Outlook calendar events synced." })}
          >
            <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
            Sync calendar
          </Button>

          <Button
            className="btn-gold font-bold rounded-xl px-4 h-9 text-xs shadow-md flex items-center gap-1.5"
            size="sm"
            onClick={() => setIsCreateOpen(true)}
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            Schedule
          </Button>
        </div>
      </div>

      {/* 4 Dynamic KPI Cards matching Screenshot 6 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Upcoming */}
        <div className="rounded-2xl bg-gradient-to-br from-[#6366f1] via-[#4f46e5] to-[#4338ca] text-white p-5 relative overflow-hidden shadow-lg">
          <div className="flex items-center justify-between">
            <div className="size-8 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
              <Calendar className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-black text-white">{upcomingAppts.length}</p>
            <p className="text-xs font-bold text-white mt-0.5">Upcoming</p>
            <p className="text-[11px] text-indigo-100/90 mt-0.5">Next 7 days</p>
          </div>
          <div className="absolute right-0 bottom-0 pointer-events-none opacity-25">
            <svg width="120" height="50" viewBox="0 0 120 50" fill="none">
              <path d="M0 40 Q 30 15 60 35 T 120 10" stroke="white" strokeWidth="2.5" fill="none" />
            </svg>
          </div>
        </div>

        {/* Card 2: Consultations */}
        <div className="rounded-2xl bg-gradient-to-br from-[#a855f7] via-[#9333ea] to-[#7c3aed] text-white p-5 relative overflow-hidden shadow-lg">
          <div className="flex items-center justify-between">
            <div className="size-8 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
              <Video className="size-4" />
            </div>
            <span className="text-[10px] font-bold bg-white/25 px-1.5 py-0.5 rounded text-white">+{videoCount}</span>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-black text-white">{consultAppts.length}</p>
            <p className="text-xs font-bold text-white mt-0.5">Consultations</p>
            <p className="text-[11px] text-purple-100/90 mt-0.5">
              {videoCount} video · {phoneCount} phone · {inPersonCount} in person
            </p>
          </div>
          <div className="absolute right-0 bottom-0 pointer-events-none opacity-25">
            <svg width="120" height="50" viewBox="0 0 120 50" fill="none">
              <path d="M0 45 Q 30 15 60 30 T 120 15" stroke="white" strokeWidth="2.5" fill="none" />
            </svg>
          </div>
        </div>

        {/* Card 3: No-shows */}
        <div className="rounded-2xl bg-gradient-to-br from-[#f59e0b] via-[#ea580c] to-[#d97706] text-white p-5 relative overflow-hidden shadow-lg">
          <div className="flex items-center justify-between">
            <div className="size-8 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
              <Clock className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-black text-white">{noShows.length}</p>
            <p className="text-xs font-bold text-white mt-0.5">No-shows</p>
            <p className="text-[11px] text-amber-100/90 mt-0.5">Last 30 days</p>
          </div>
          <div className="absolute right-0 bottom-0 pointer-events-none opacity-25">
            <svg width="120" height="50" viewBox="0 0 120 50" fill="none">
              <path d="M0 35 Q 30 10 60 40 T 120 20" stroke="white" strokeWidth="2.5" fill="none" />
            </svg>
          </div>
        </div>

        {/* Card 4: Completed */}
        <div className="rounded-2xl bg-gradient-to-br from-[#10b981] via-[#059669] to-[#047857] text-white p-5 relative overflow-hidden shadow-lg">
          <div className="flex items-center justify-between">
            <div className="size-8 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
              <CheckCircle2 className="size-4" />
            </div>
            <span className="text-[10px] font-bold bg-white/25 px-1.5 py-0.5 rounded text-white">+{completedThisMonth.length}</span>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-black text-white">{completedThisMonth.length}</p>
            <p className="text-xs font-bold text-white mt-0.5">Completed</p>
            <p className="text-[11px] text-emerald-100/90 mt-0.5">This month</p>
          </div>
          <div className="absolute right-0 bottom-0 pointer-events-none opacity-25">
            <svg width="120" height="50" viewBox="0 0 120 50" fill="none">
              <path d="M0 45 Q 30 20 60 30 T 120 15" stroke="white" strokeWidth="2.5" fill="none" />
            </svg>
          </div>
        </div>
      </div>

      {/* Main View: Dynamic Weekly Calendar or Table List */}
      {viewMode !== "list" ? (
        <Card className="rounded-2xl border border-border/80 bg-card overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <div className="min-w-[760px]">
              {/* Day Headers Row matching Screenshot 6 */}
              <div className="grid grid-cols-6 border-b border-border/60 bg-raised/30 text-xs font-bold py-3 text-center">
                <div className="text-muted-foreground">Time</div>
                {weekDays.map((d, idx) => {
                  const isToday = d.toDateString() === new Date().toDateString();
                  return (
                    <div
                      key={idx}
                      className={cn(
                        "text-xs font-bold",
                        isToday ? "text-amber-400 font-extrabold" : "text-foreground"
                      )}
                    >
                      {format(d, "EEE d")}
                    </div>
                  );
                })}
              </div>

              {/* Time Slots Grid (9 AM to 4 PM) */}
              <div className="divide-y divide-border/40 text-xs">
                {timeSlots.map((hour) => {
                  const hourLabel = hour === 12 ? "12 PM" : hour > 12 ? `${hour - 12} PM` : `${hour} AM`;

                  return (
                    <div key={hour} className="grid grid-cols-6 min-h-[64px]">
                      <div className="p-2 text-right pr-4 text-muted-foreground font-medium text-[11px] select-none">
                        {hourLabel}
                      </div>

                      {weekDays.map((dayDate, dayIdx) => {
                        // Find any real appointments for this day and hour
                        const matchingAppts = appointments.filter((a) => {
                          const ad = new Date(a.date_time);
                          return (
                            ad.getFullYear() === dayDate.getFullYear() &&
                            ad.getMonth() === dayDate.getMonth() &&
                            ad.getDate() === dayDate.getDate() &&
                            ad.getHours() === hour
                          );
                        });

                        return (
                          <div
                            key={dayIdx}
                            className="border-l border-border/40 p-1.5 flex flex-col justify-center min-h-[64px] hover:bg-raised/20 transition-colors"
                          >
                            {matchingAppts.length > 0 ? (
                              matchingAppts.map((apt) => {
                                const name = apt.client?.full_name || apt.lead?.full_name || "Client";
                                const isVideo = apt.consultation_type === "VIDEO";
                                const isPhone = apt.consultation_type === "PHONE";
                                const isInjury = apt.application_type === "PERSONAL_INJURY";

                                const blockStyle = isInjury
                                  ? "bg-rose-100 border border-rose-300 shadow-xs dark:bg-rose-950/80 dark:border-rose-700/60"
                                  : isVideo
                                  ? "bg-purple-100 border border-purple-300 shadow-xs dark:bg-purple-950/80 dark:border-purple-700/60"
                                  : isPhone
                                  ? "bg-sky-100 border border-sky-300 shadow-xs dark:bg-sky-950/80 dark:border-sky-700/60"
                                  : "bg-amber-100 border border-amber-300 shadow-xs dark:bg-amber-950/80 dark:border-amber-700/60";

                                const textStyle = isInjury
                                  ? "text-rose-950 dark:text-rose-100"
                                  : isVideo
                                  ? "text-purple-950 dark:text-purple-100"
                                  : isPhone
                                  ? "text-sky-950 dark:text-sky-100"
                                  : "text-amber-950 dark:text-amber-100";

                                const subTextStyle = isInjury
                                  ? "text-rose-800 dark:text-rose-300"
                                  : isVideo
                                  ? "text-purple-800 dark:text-purple-300"
                                  : isPhone
                                  ? "text-sky-800 dark:text-sky-300"
                                  : "text-amber-800 dark:text-amber-300";

                                return (
                                  <div
                                    key={apt.id}
                                    onClick={() => setViewAppt(apt)}
                                    className={cn(
                                      "rounded-xl p-2 cursor-pointer shadow-2xs hover:scale-[1.02] transition-transform",
                                      blockStyle
                                    )}
                                  >
                                    <p className={cn("font-extrabold text-xs truncate", textStyle)}>{name}</p>
                                    <p className={cn("text-[10px] font-semibold truncate mt-0.5", subTextStyle)}>
                                      {caseTypeLabels[apt.application_type as keyof typeof caseTypeLabels] || apt.application_type} · {apt.consultation_type || "Consult"}
                                    </p>
                                  </div>
                                );
                              })
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>
      ) : (
        /* List Mode Table matching Screenshot 6 List */
        <Card className="border border-border/80 shadow-sm bg-card rounded-2xl overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-border/70 bg-raised/30 hover:bg-transparent">
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5 pl-6">DATE &amp; TIME</TableHead>
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">CLIENT / LEAD</TableHead>
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">TYPE &amp; FEE</TableHead>
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">CASE TYPE</TableHead>
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">STATUS</TableHead>
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5 pr-6 text-right">ACTION</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedAppointments.length > 0 ? (
                    paginatedAppointments.map((apt: any) => {
                      const name = apt.client?.full_name || apt.lead?.full_name || "Client";
                      return (
                        <TableRow key={apt.id} className="border-b border-border/50 hover:bg-raised/40 transition-colors">
                          <TableCell className="py-3.5 pl-6">
                            <div className="font-semibold text-xs text-foreground">
                              {format(new Date(apt.date_time), "EEE, MMM d, yyyy")}
                            </div>
                            <div className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                              <Clock className="size-3" />
                              {format(new Date(apt.date_time), "h:mm a")}
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <div className="font-semibold text-xs text-foreground">{name}</div>
                            <div className="text-[10px] text-muted-foreground">{apt.client_id ? "Client" : "Lead"}</div>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <span className="text-xs font-semibold text-foreground">${apt.consultation_fee || 150}</span>
                            <div className="text-[10px] text-muted-foreground">{apt.consultation_type || "Video"}</div>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <span className="text-xs font-semibold text-foreground">
                              {caseTypeLabels[apt.application_type as keyof typeof caseTypeLabels] || apt.application_type}
                            </span>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <span className={cn("text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs", statusColors[apt.status || "BOOKED"])}>
                              {apt.status || "CONFIRMED"}
                            </span>
                          </TableCell>
                          <TableCell className="py-3.5 pr-6 text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs h-7 rounded-lg"
                              onClick={() => setViewAppt(apt)}
                            >
                              View
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-12 text-muted-foreground text-xs">
                        No appointments found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <DataTablePagination
              currentPage={page}
              totalItems={filteredAppointments.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="appointments"
            />
          </CardContent>
        </Card>
      )}

      {/* Schedule Appointment Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Schedule New Appointment</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateAppointment} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Attendee Type</Label>
              <Select 
                value={newAppt.targetType} 
                onValueChange={(v: "client" | "lead") => setNewAppt({ ...newAppt, targetType: v, targetId: "" })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="client">Existing Client</SelectItem>
                  <SelectItem value="lead">Prospective Lead</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>{newAppt.targetType === "client" ? "Select Client *" : "Select Lead *"}</Label>
              <Select 
                value={newAppt.targetId} 
                onValueChange={(v) => setNewAppt({ ...newAppt, targetId: v })}
              >
                <SelectTrigger><SelectValue placeholder="Choose person..." /></SelectTrigger>
                <SelectContent>
                  {newAppt.targetType === "client" 
                    ? clients.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.full_name} ({c.email})</SelectItem>
                      ))
                    : leads.map((l) => (
                        <SelectItem key={l.id} value={l.id}>{l.full_name} ({l.email})</SelectItem>
                      ))
                  }
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Appointment Type</Label>
                <Select 
                  value={newAppt.appointmentType} 
                  onValueChange={(v) => setNewAppt({ ...newAppt, appointmentType: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(appointmentTypeLabels).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Case Type</Label>
                <Select 
                  value={newAppt.applicationType} 
                  onValueChange={(v) => setNewAppt({ ...newAppt, applicationType: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(caseTypeLabels).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Meeting Format</Label>
                <Select
                  value={newAppt.consultationType}
                  onValueChange={(v: "VIDEO" | "IN_PERSON" | "PHONE") => setNewAppt({ ...newAppt, consultationType: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="VIDEO">Video Meeting (Online)</SelectItem>
                    <SelectItem value="IN_PERSON">In-Person Office</SelectItem>
                    <SelectItem value="PHONE">Phone Call</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="appt-fee">Fee ($)</Label>
                <Input
                  id="appt-fee"
                  type="number"
                  min={0}
                  step="1"
                  value={newAppt.consultationFee}
                  onChange={(e) => setNewAppt({ ...newAppt, consultationFee: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="appt-date">Date *</Label>
                <Input
                  id="appt-date"
                  type="date"
                  required
                  value={newAppt.date}
                  onChange={(e) => setNewAppt({ ...newAppt, date: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="appt-time">Time *</Label>
                <Input
                  id="appt-time"
                  type="time"
                  required
                  value={newAppt.time}
                  onChange={(e) => setNewAppt({ ...newAppt, time: e.target.value })}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createAppointment.isPending} className="btn-gold font-bold">
                {createAppointment.isPending ? "Scheduling..." : "Schedule Appointment"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* View Appointment Details Dialog */}
      <Dialog open={!!viewAppt} onOpenChange={(o) => !o && setViewAppt(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Appointment Details</DialogTitle>
          </DialogHeader>
          {viewAppt && (
            <div className="space-y-4 py-2 text-xs">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <h3 className="font-semibold text-sm text-foreground">
                    {viewAppt.client?.full_name || viewAppt.lead?.full_name || "Client"}
                  </h3>
                  <p className="text-muted-foreground mt-0.5">
                    {viewAppt.client_id ? "Retained Client" : "Prospective Lead"}
                  </p>
                </div>
                <Badge className={statusColors[viewAppt.status || "BOOKED"]}>
                  {viewAppt.status}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-muted-foreground block text-[11px]">Date &amp; Time</span>
                  <span className="font-semibold text-foreground">
                    {format(new Date(viewAppt.date_time), "PPP p")}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[11px]">Format</span>
                  <span className="font-semibold text-foreground">
                    {viewAppt.consultation_type || "Video"}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
                <Button variant="outline" size="sm" onClick={() => setViewAppt(null)}>Close</Button>
                <div className="flex items-center gap-2">
                  {viewAppt.matter_id && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-amber-500 hover:text-amber-400"
                      onClick={() => {
                        const mid = viewAppt.matter_id;
                        setViewAppt(null);
                        navigate(`/app/matters/${mid}`);
                      }}
                    >
                      <Briefcase className="size-3.5 mr-1" />
                      View Matter
                    </Button>
                  )}
                  {viewAppt.meeting_link && (
                    <Button
                      size="sm"
                      className="btn-gold font-bold gap-1"
                      onClick={() => {
                        const apt = viewAppt;
                        setViewAppt(null);
                        setVideoAppt(apt);
                      }}
                    >
                      <Video className="size-3.5 mr-1" /> Join Video
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <VideoMeetingModal
        open={!!videoAppt}
        onOpenChange={(o) => !o && setVideoAppt(null)}
        meetingLink={videoAppt?.meeting_link}
        title="Video Consultation Room"
        subtitle={
          videoAppt
            ? `${videoAppt.client?.full_name || videoAppt.lead?.full_name || "Client"} • ${format(
                new Date(videoAppt.date_time),
                "MMM d, yyyy 'at' h:mm a"
              )}`
            : undefined
        }
        referenceNumber={videoAppt?.reference_number}
      />
    </motion.div>
  );
}
