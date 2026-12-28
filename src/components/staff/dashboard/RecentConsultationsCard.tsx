import * as React from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Video, Phone, Users } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { format } from "date-fns";

export function RecentConsultationsCard({
  appointments = [],
  consultations,
  isLoading,
}: {
  appointments?: any[];
  consultations?: any[];
  isLoading?: boolean;
}) {
  const activeAppts = appointments.filter(
    (a) => a.status === "CONFIRMED" || a.status === "BOOKED" || a.status === "REQUESTED"
  );

  let displayItems: any[] = [];

  if (consultations && consultations.length > 0) {
    displayItems = consultations.slice(0, 3);
  } else if (activeAppts.length > 0) {
    const colors = ["bg-[#8b5cf6]", "bg-[#f43f5e]", "bg-[#0ea5e9]", "bg-[#10b981]", "bg-[#f59e0b]"];
    displayItems = activeAppts.slice(0, 3).map((a, idx) => {
      const d = a.date_time ? new Date(a.date_time) : new Date();
      return {
        id: a.id,
        dayName: format(d, "EEE"),
        dayNum: format(d, "d"),
        color: colors[idx % colors.length],
        name: a.client?.full_name || a.lead?.full_name || a.client_name || "Consultation Client",
        service: a.service_type || a.notes || a.matter?.title || "Legal Consultation",
        time: format(d, "h:mm a"),
        mode: a.mode === "in_person" || a.consultation_type === "IN_PERSON" ? "In person" : a.mode === "phone" || a.consultation_type === "PHONE" ? "Phone" : "Video",
      };
    });
  }

  return (
    <Card className="gap-4 rounded-2xl border border-border/80 bg-card shadow-sm flex flex-col justify-between">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle className="text-base font-bold text-foreground">Upcoming consultations</CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">
            Next 7 days
          </CardDescription>
        </div>
        <CardAction>
          <Link
            to="/app/appointments"
            className="text-xs font-semibold text-muted-foreground hover:text-amber-400 flex items-center gap-0.5 transition-colors"
          >
            See all <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3.5 pt-2">
        {displayItems.length === 0 ? (
          <div className="py-7 text-center text-xs text-muted-foreground">
            <p className="font-semibold text-foreground">No upcoming consultations</p>
            <p className="mt-1">Scheduled client meetings will appear here automatically.</p>
          </div>
        ) : (
          displayItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between p-2 rounded-xl hover:bg-raised/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`h-11 w-11 rounded-xl ${item.color} text-white flex flex-col items-center justify-center shrink-0 shadow-sm leading-none`}>
                  <span className="text-[10px] font-medium uppercase tracking-wider opacity-90">{item.dayName}</span>
                  <span className="text-base font-bold mt-0.5">{item.dayNum}</span>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{item.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{item.service}</p>
                </div>
              </div>
              <div className="text-right shrink-0 ml-3">
                <p className="text-xs font-semibold text-foreground">{item.time}</p>
                <p className="text-[11px] text-muted-foreground flex items-center justify-end gap-1 mt-0.5">
                  {item.mode === "Video" && <Video className="h-3 w-3" />}
                  {item.mode === "Phone" && <Phone className="h-3 w-3" />}
                  {item.mode === "In person" && <Users className="h-3 w-3" />}
                  <span>{item.mode}</span>
                </p>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
