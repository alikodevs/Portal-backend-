import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type Tone = "attention" | "neutral" | "done" | "danger";

const TONES: Record<string, Tone> = {
  // Documents & reviews
  PENDING: "attention",
  NEEDS_REVISION: "attention",
  APPROVED: "done",
  REJECTED: "danger",
  // Consultations & appointments
  REQUESTED: "attention",
  ACCEPTED_PENDING_PAYMENT: "attention",
  RESCHEDULE_PROPOSED: "attention",
  CONFIRMED: "done",
  BOOKED: "done",
  COMPLETED: "done",
  NO_SHOW: "danger",
  CANCELLED: "neutral",
  // Tasks & deadlines
  OPEN: "attention",
  DONE: "done",
  OVERDUE: "danger",
  // Billing & invoices
  DUE: "attention",
  PAID: "done",
  SUCCESS: "done",
  FAILED: "danger",
  VOID: "neutral",
  REFUNDED: "neutral",
  UNPAID: "attention",
  // Leads & matters
  NEW: "attention",
  CONTACTED: "attention",
  CONSULT_SCHEDULED: "attention",
  RETAINED: "done",
  CLOSED: "neutral",
  INTAKE: "attention",
  DOCS_PENDING: "attention",
  DOCS_COMPLETE: "done",
  PREP: "attention",
  REVIEW: "attention",
  FILED: "done",
  DECISION: "done",
};

/**
 * Status = coloured dot + text label (colour is never the only cue).
 *  done = green · attention = amber · danger = red · neutral = gray.
 */
export function StatusBadge({
  status,
  label,
  className,
}: {
  status?: string | null;
  label?: string;
  className?: string;
}) {
  const key = (status || "").toUpperCase();
  const tone = TONES[key] ?? "neutral";
  const text =
    label ??
    key
      .replace(/_/g, " ")
      .toLowerCase()
      .replace(/^\w/, (c) => c.toUpperCase());

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1.5 font-normal",
        className,
        tone === "danger" && "border-destructive/30 text-destructive",
        tone === "neutral" && "text-muted-foreground"
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          tone === "attention" && "bg-warning",
          tone === "done" && "bg-success",
          tone === "neutral" && "bg-muted-foreground/50",
          tone === "danger" && "bg-destructive"
        )}
      />
      {text || "—"}
    </Badge>
  );
}

