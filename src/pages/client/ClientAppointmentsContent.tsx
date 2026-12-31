import { cn } from "@/lib/utils";
import { useState } from "react";
import { useCheckout } from "@/features/billing/useCheckout";
import { Link } from "react-router-dom";
import { Calendar, Clock, Video, Loader2, Plus, Copy, ExternalLink, CalendarClock, CheckCircle2, XCircle } from "lucide-react";
import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useClientAppointments } from "@/hooks/useClientData";
import { appointmentService } from "@/services";
import { appointmentTypeLabels, caseTypeLabels, appointmentStatusLabels } from "@/lib/types";
import { Page, PageHeader, EmptyState } from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { VideoMeetingModal } from "@/components/appointments/VideoMeetingModal";
import { useToast } from "@/hooks/use-toast";

const activeStatuses = new Set([
  "REQUESTED",
  "ACCEPTED_PENDING_PAYMENT",
  "CONFIRMED",
  "BOOKED",
  "RESCHEDULE_PROPOSED",
]);

const ClientAppointmentsContent = () => {
  const { data: appointments, isLoading } = useClientAppointments();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const checkout = useCheckout("appointment");

  const [videoAppt, setVideoAppt] = useState<any>(null);
  const [rescheduleAppt, setRescheduleAppt] = useState<any>(null);
  const [cancelAppt, setCancelAppt] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [proposedDate, setProposedDate] = useState("");
  const [proposedTime, setProposedTime] = useState("10:00");
  const [busyId, setBusyId] = useState<string | null>(null);

  const upcomingAppointments =
    appointments?.filter((apt: any) => activeStatuses.has(apt.status || "BOOKED")) || [];

  const pastAppointments =
    appointments?.filter((apt: any) => !activeStatuses.has(apt.status || "BOOKED")) || [];

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleAppt || !proposedDate || !proposedTime) return;
    try {
      setBusyId(rescheduleAppt.id);
      const [h, m] = proposedTime.split(":");
      const dt = new Date(proposedDate);
      dt.setHours(parseInt(h || "10", 10), parseInt(m || "0", 10), 0, 0);
      await appointmentService.rescheduleAppointment(rescheduleAppt.id, {
        proposedDateTime: dt.toISOString(),
        proposedBy: "CLIENT",
      });
      await queryClient.invalidateQueries({ queryKey: ["client-appointments"] });
      toast({ title: "Reschedule request submitted" });
      setRescheduleAppt(null);
    } catch (err: any) {
      toast({ title: "Reschedule failed", description: err.message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptReschedule = async (aptId: string) => {
    try {
      setBusyId(aptId);
      await appointmentService.acceptReschedule(aptId);
      await queryClient.invalidateQueries({ queryKey: ["client-appointments"] });
      toast({ title: "Proposed time accepted", description: "Your consultation has been confirmed." });
    } catch (err: any) {
      toast({ title: "Could not accept proposal", description: err.message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelAppt) return;
    try {
      setBusyId(cancelAppt.id);
      const res = await appointmentService.cancelAppointment(cancelAppt.id, cancelReason.trim() || undefined);
      await queryClient.invalidateQueries({ queryKey: ["client-appointments"] });
      toast({
        title: "Consultation cancelled",
        description: res.payment_status === "REFUNDED"
          ? "Your full refund has been issued."
          : res.payment_status === "REFUND_PENDING"
            ? "Your refund is pending. Check your appointment history for updates."
            : undefined,
      });
      setCancelAppt(null);
      setCancelReason("");
    } catch (err: any) {
      // The server can save the cancellation before the refund request finishes.
      await queryClient.invalidateQueries({ queryKey: ["client-appointments"] });
      toast({ title: "Could not confirm cancellation", description: err.message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <Page className="max-w-4xl">
      <PageHeader
        title="Appointments"
        description="Join video consultations, manage scheduling, and track upcoming dates"
        actions={
          <Link to="/book">
            <Button size="sm">
              <Plus className="h-4 w-4 mr-1.5" />
              Book Appointment
            </Button>
          </Link>
        }
      />

      {/* Upcoming Consultations */}
      <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
        <CardHeader className="pb-4 border-b border-border/50 bg-raised/20">
          <CardTitle className="text-base font-semibold">Upcoming Consultations</CardTitle>
          <CardDescription>{upcomingAppointments.length} active</CardDescription>
        </CardHeader>
        <CardContent>
          {!upcomingAppointments.length ? (
            <EmptyState
              icon={Calendar}
              title="No upcoming appointments"
              description="Schedule a video or in-person consultation with your attorney anytime."
              action={
                <Link to="/book">
                  <Button variant="outline" size="sm">
                    Schedule Now
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {upcomingAppointments.map((apt: any) => (
                <div key={apt.id} className="rounded-xl border border-border/60 bg-raised/30 hover:bg-raised/60 transition-colors p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 shadow-xs">
                        <Calendar className="h-4 w-4 stroke-[2.2]" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-sm">
                            {format(new Date(apt.date_time), "EEEE, MMMM d, yyyy")}
                          </span>
                          {apt.reference_number && (
                            <Badge variant="outline" className="font-mono text-[11px] font-normal">
                              {apt.reference_number}
                            </Badge>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {format(new Date(apt.date_time), "h:mm a")}
                          </span>
                          <span className="flex items-center gap-1">
                            <Video className="h-3.5 w-3.5" />
                            {appointmentTypeLabels[apt.appointment_type as keyof typeof appointmentTypeLabels] || apt.appointment_type}
                            {apt.consultation_type ? ` · ${apt.consultation_type}` : ""}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {caseTypeLabels[apt.application_type as keyof typeof caseTypeLabels] || apt.application_type}
                          {apt.uscis_form_code ? ` · Form ${apt.uscis_form_code}` : ""}
                        </p>
                      </div>
                    </div>
                    <StatusBadge
                      status={apt.status || "BOOKED"}
                      label={
                        appointmentStatusLabels[apt.status as keyof typeof appointmentStatusLabels] ||
                        apt.status
                      }
                    />
                  </div>

                  {/* Video Meeting & Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    {apt.meeting_link ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button type="button" size="sm" onClick={() => setVideoAppt(apt)} className="btn-gold font-bold rounded-xl shadow-xs">
                          <Video className="h-3.5 w-3.5 mr-1.5" />
                          Join Video Meeting
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            navigator.clipboard?.writeText(apt.meeting_link);
                            toast({ title: "Video meeting link copied" });
                          }}
                        >
                          <Copy className="h-3.5 w-3.5 mr-1.5" />
                          Copy Link
                        </Button>
                        <Button type="button" variant="ghost" size="sm" asChild>
                          <a href={apt.meeting_link} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                            Open Tab
                          </a>
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {apt.status === "ACCEPTED_PENDING_PAYMENT"
                          ? "Complete payment to unlock your video room link."
                          : apt.status === "REQUESTED"
                          ? "Awaiting attorney confirmation."
                          : "Video room provisioned upon confirmation."}
                      </span>
                    )}

                    <div className="flex flex-wrap items-center gap-2 ml-auto">
                      {apt.status === "ACCEPTED_PENDING_PAYMENT" && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={checkout.busy || busyId === apt.id}
                          onClick={() => checkout.start(apt.id)}
                        >
                          {checkout.payingId === apt.id && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                          Pay ${Number(apt.consultation_fee || 150)}
                        </Button>
                      )}
                      {apt.status === "RESCHEDULE_PROPOSED" && apt.proposed_by !== "CLIENT" && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={busyId === apt.id}
                          onClick={() => handleAcceptReschedule(apt.id)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                          Accept Proposed Time
                        </Button>
                      )}
                      {["CONFIRMED", "BOOKED"].includes(apt.status) && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setRescheduleAppt(apt);
                            setProposedDate(format(new Date(apt.date_time), "yyyy-MM-dd"));
                            setProposedTime(format(new Date(apt.date_time), "HH:mm"));
                          }}
                        >
                          <CalendarClock className="h-3.5 w-3.5 mr-1.5" />
                          Reschedule
                        </Button>
                      )}
                      {["REQUESTED", "ACCEPTED_PENDING_PAYMENT", "CONFIRMED", "BOOKED", "RESCHEDULE_PROPOSED"].includes(apt.status) && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setCancelAppt(apt)}
                        >
                          <XCircle className="h-3.5 w-3.5 mr-1.5" />
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Past Appointments */}
      {pastAppointments.length > 0 && (
        <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
          <CardHeader className="pb-4 border-b border-border/50 bg-raised/20">
            <CardTitle className="text-base font-semibold">Past Appointments</CardTitle>
            <CardDescription>{pastAppointments.length} recorded</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {pastAppointments.map((apt: any) => (
              <div
                key={apt.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-md border bg-muted/20 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <Clock className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div>
                    <div className="text-sm font-medium">
                      {format(new Date(apt.date_time), "MMMM d, yyyy")} at{" "}
                      {format(new Date(apt.date_time), "h:mm a")}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {appointmentTypeLabels[apt.appointment_type as keyof typeof appointmentTypeLabels]} —{" "}
                      {caseTypeLabels[apt.application_type as keyof typeof caseTypeLabels]}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2" aria-live="polite">
                  {apt.payment_status === "REFUND_PENDING" && <Badge variant="outline">Refund pending</Badge>}
                  {apt.payment_status === "REFUNDED" && <Badge variant="secondary">Refund issued</Badge>}
                  <StatusBadge
                    status={apt.status || "COMPLETED"}
                    label={
                      appointmentStatusLabels[apt.status as keyof typeof appointmentStatusLabels] ||
                      apt.status
                    }
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <VideoMeetingModal
        open={!!videoAppt}
        onOpenChange={(o) => !o && setVideoAppt(null)}
        meetingLink={videoAppt?.meeting_link}
        title="Video Consultation Room"
        subtitle={
          videoAppt
            ? `${format(new Date(videoAppt.date_time), "MMM d, yyyy 'at' h:mm a")}`
            : undefined
        }
        referenceNumber={videoAppt?.reference_number}
      />

      {/* Cancel Appointment Dialog */}
      <Dialog open={!!cancelAppt} onOpenChange={(o) => !o && setCancelAppt(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Cancel Consultation</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCancelSubmit} className="space-y-4">
            <p className="text-xs text-muted-foreground">
              Cancellations made at least 24 hours before the scheduled consultation are eligible for a full refund.
            </p>
            <div className="space-y-2">
              <Label htmlFor="cli-cancel-reason">Reason (Optional)</Label>
              <Input
                id="cli-cancel-reason"
                placeholder="Reason for cancelling..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCancelAppt(null)}>
                Keep Appointment
              </Button>
              <Button type="submit" variant="destructive" disabled={!!busyId}>
                Confirm Cancel
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reschedule Form Dialog */}
      <Dialog open={!!rescheduleAppt} onOpenChange={(o) => !o && setRescheduleAppt(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Request Reschedule</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRescheduleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="cli-resched-date">New Date *</Label>
              <Input
                id="cli-resched-date"
                type="date"
                required
                min={new Date().toISOString().split("T")[0]}
                value={proposedDate}
                onChange={(e) => setProposedDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cli-resched-time">New Time *</Label>
              <Input
                id="cli-resched-time"
                type="time"
                required
                value={proposedTime}
                onChange={(e) => setProposedTime(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRescheduleAppt(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!!busyId}>
                Submit Proposal
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Page>
  );
};

export default ClientAppointmentsContent;
