import * as React from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { format } from "date-fns";

export function UpcomingDeadlinesCard({ tasks = [], deadlines }: { tasks?: any[]; deadlines?: any[] }) {
  let displayItems: any[] = [];

  if (deadlines && deadlines.length > 0) {
    displayItems = deadlines.slice(0, 3);
  } else if (tasks && tasks.length > 0) {
    const taskItems = tasks
      .filter((t) => t.due_date && t.status !== "DONE" && t.status !== "COMPLETED")
      .slice(0, 3)
      .map((t) => {
        const dt = new Date(t.due_date);
        const diffMs = dt.getTime() - Date.now();
        const diffDays = Math.ceil(diffMs / 86400000);
        let urgency = `${diffDays} days`;
        let barColor = "bg-[#f59e0b]";
        let badgeStyle = "bg-amber-500/15 text-amber-800 dark:text-amber-400 border-amber-500/30";
        let dotColor = "bg-amber-400";

        if (diffDays <= 0) {
          urgency = "Overdue";
          barColor = "bg-[#f43f5e]";
          badgeStyle = "bg-rose-500/15 text-rose-800 dark:text-rose-800 dark:text-rose-400 border-rose-500/30";
          dotColor = "bg-rose-400";
        } else if (diffDays <= 3) {
          urgency = `${diffDays} days`;
          barColor = "bg-[#f43f5e]";
          badgeStyle = "bg-rose-500/15 text-rose-400 border-rose-500/30";
          dotColor = "bg-rose-400";
        } else if (diffDays <= 10) {
          urgency = diffDays <= 7 ? "1 week" : `${diffDays} days`;
        } else {
          urgency = `${Math.round(diffDays / 7)} weeks`;
          barColor = "bg-[#3b82f6]";
          badgeStyle = "bg-blue-500/15 text-blue-800 dark:text-blue-400 border-blue-500/30";
          dotColor = "bg-blue-400";
        }

        return {
          id: t.id,
          title: t.title,
          dateStr: format(dt, "MMM d"),
          urgency,
          barColor,
          badgeStyle,
          dotColor,
        };
      });

    if (taskItems.length > 0) {
      displayItems = taskItems;
    }
  }

  return (
    <Card className="gap-4 rounded-2xl border border-border/80 bg-card shadow-sm flex flex-col justify-between">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle className="text-base font-bold text-foreground">Deadlines</CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">
            Statutes &amp; filing dates
          </CardDescription>
        </div>
        <CardAction>
          <Link
            to="/app/tasks"
            className="text-xs font-semibold text-muted-foreground hover:text-amber-400 flex items-center gap-0.5 transition-colors"
          >
            Calendar <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3.5 pt-2">
        {displayItems.length === 0 ? (
          <div className="py-7 text-center text-xs text-muted-foreground">
            <p className="font-semibold text-foreground">No upcoming deadlines</p>
            <p className="mt-1">All upcoming statutes and court filings will appear here.</p>
          </div>
        ) : (
          displayItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between p-2 rounded-xl hover:bg-raised/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className={`w-1 h-9 rounded-full ${item.barColor} shrink-0`} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground truncate">{item.title}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{item.dateStr}</p>
                </div>
              </div>
              <span
                className={`shrink-0 ml-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${item.badgeStyle}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${item.dotColor}`} />
                {item.urgency}
              </span>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

