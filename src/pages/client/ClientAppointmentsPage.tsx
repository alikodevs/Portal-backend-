import { Link, useNavigate } from "react-router-dom";
import { Scale, LogOut, Calendar, Clock, Video, MapPin, Loader2, ArrowLeft, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { useClientProfile, useClientAppointments } from "@/hooks/useClientData";
import { format, isPast, isFuture } from "date-fns";
import { appointmentTypeLabels, caseTypeLabels, appointmentStatusLabels } from "@/lib/types";

const statusVariants: Record<string, "default" | "success" | "secondary" | "destructive"> = {
  BOOKED: "default",
  COMPLETED: "success",
  CANCELLED: "secondary",
  NO_SHOW: "destructive",
};

const ClientAppointmentsPage = () => {
  const navigate = useNavigate();
  const { user, signOut, loading: authLoading } = useAuth();
  const { data: profile, isLoading: profileLoading } = useClientProfile();
  const { data: appointments, isLoading: appointmentsLoading } = useClientAppointments();

  const handleLogout = async () => {
    await signOut();
    navigate("/login");
  };

  if (authLoading || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    navigate("/login");
    return null;
  }

  const upcomingAppointments = appointments?.filter(apt => 
    isFuture(new Date(apt.date_time)) && apt.status === "BOOKED"
  ) || [];

  const pastAppointments = appointments?.filter(apt => 
    isPast(new Date(apt.date_time)) || apt.status !== "BOOKED"
  ) || [];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b bg-card">
        <div className="container flex h-16 items-center justify-between">
          <Link to="/client" className="flex items-center gap-2">
            <div className="h-8 w-8 rounded bg-primary flex items-center justify-center">
              <Scale className="h-4 w-4 text-accent" />
            </div>
            <span className="font-display font-bold">Appointments</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground hidden sm:inline">
              {profile?.full_name}
            </span>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4 mr-2" />Logout
            </Button>
          </div>
        </div>
      </header>

      <div className="container max-w-4xl py-8">
        <div className="flex items-center justify-between mb-6">
          <Button variant="ghost" onClick={() => navigate("/client")}>
            <ArrowLeft className="h-4 w-4 mr-2" />Back to Dashboard
          </Button>
          <Button variant="hero" onClick={() => navigate("/book")}>
            <Plus className="h-4 w-4 mr-2" />Book Appointment
          </Button>
        </div>

        {/* Upcoming Appointments */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-accent" />
              Upcoming Appointments
            </CardTitle>
          </CardHeader>
          <CardContent>
            {appointmentsLoading ? (
              <div className="text-center py-8">
                <Loader2 className="h-6 w-6 animate-spin mx-auto" />
              </div>
            ) : !upcomingAppointments.length ? (
              <div className="text-center py-8 text-muted-foreground">
                <Calendar className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No upcoming appointments</p>
                <Button variant="outline" className="mt-4" onClick={() => navigate("/book")}>
                  Schedule Now
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {upcomingAppointments.map((apt) => (
                  <div 
                    key={apt.id} 
                    className="flex items-center justify-between p-4 rounded-lg bg-accent/5 border border-accent/20"
                  >
                    <div className="flex items-center gap-4">
                      <div className="p-3 rounded-lg bg-accent/10">
                        <Calendar className="h-6 w-6 text-accent" />
                      </div>
                      <div>
                        <div className="font-semibold text-lg">
                          {format(new Date(apt.date_time), "EEEE, MMMM d, yyyy")}
                        </div>
                        <div className="flex items-center gap-4 text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="h-4 w-4" />
                            {format(new Date(apt.date_time), "h:mm a")}
                          </span>
                          <span className="flex items-center gap-1">
                            <Video className="h-4 w-4" />
                            {appointmentTypeLabels[apt.appointment_type as keyof typeof appointmentTypeLabels]}
                          </span>
                        </div>
                        <div className="text-sm mt-1">
                          <Badge variant="secondary">
                            {caseTypeLabels[apt.application_type as keyof typeof caseTypeLabels]}
                          </Badge>
                        </div>
                      </div>
                    </div>
                    <Badge variant={statusVariants[apt.status || "BOOKED"]}>
                      {appointmentStatusLabels[apt.status as keyof typeof appointmentStatusLabels] || apt.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Past Appointments */}
        {pastAppointments.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                Past Appointments
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {pastAppointments.map((apt) => (
                  <div 
                    key={apt.id} 
                    className="flex items-center justify-between p-4 rounded-lg bg-muted/50"
                  >
                    <div className="flex items-center gap-4">
                      <div className="p-2 rounded-lg bg-muted">
                        <Calendar className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <div>
                        <div className="font-medium">
                          {format(new Date(apt.date_time), "MMMM d, yyyy")} at {format(new Date(apt.date_time), "h:mm a")}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {appointmentTypeLabels[apt.appointment_type as keyof typeof appointmentTypeLabels]} - {caseTypeLabels[apt.application_type as keyof typeof caseTypeLabels]}
                        </div>
                      </div>
                    </div>
                    <Badge variant={statusVariants[apt.status || "COMPLETED"]}>
                      {appointmentStatusLabels[apt.status as keyof typeof appointmentStatusLabels] || apt.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default ClientAppointmentsPage;
