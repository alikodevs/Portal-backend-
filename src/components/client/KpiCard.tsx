import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { LucideIcon } from "lucide-react";

export default function KpiCard({
  label,
  value,
  context,
  href,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  context: string;
  href: string;
  icon: LucideIcon;
}) {
  return (
    <Link
      to={href}
      aria-label={`${label}: ${value}. ${context}`}
      className="block min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="h-full transition-colors hover:border-foreground/25">
        <CardContent className="p-5">
          <div className="flex justify-between gap-3">
            <p className="text-sm text-muted-foreground">{label}</p>
            <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
          </div>
          <p className="mt-3 break-words text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
          <p className="mt-2 text-xs text-muted-foreground">{context}</p>
        </CardContent>
      </Card>
    </Link>
  );
}
