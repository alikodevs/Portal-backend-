import * as React from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/page";
import { LineChart as LineChartIcon } from "lucide-react";

type Metric = "matters" | "consultations" | "revenue";

const METRICS: Record<Metric, { label: string; format: (n: number) => string; description: string }> = {
  matters: {
    label: "Matters",
    format: (n) => n.toLocaleString(),
    description: "New cases opened per month",
  },
  consultations: {
    label: "Consults",
    format: (n) => n.toLocaleString(),
    description: "Consultations booked per month",
  },
  revenue: {
    label: "Revenue",
    format: (n) => `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
    description: "Billed invoices per month",
  },
};

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

function buildMonthlyBuckets(matters: any[], appointments: any[], invoices: any[]) {
  const buckets: { key: string; label: string; matters: number; consultations: number; revenue: number }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "short" });
    buckets.push({ key, label, matters: 0, consultations: 0, revenue: 0 });
  }
  const map = new Map(buckets.map((b) => [b.key, b]));

  for (const m of matters) {
    if (!m.created_at) continue;
    const d = new Date(m.created_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const b = map.get(key);
    if (b) b.matters += 1;
  }

  for (const a of appointments) {
    const dt = a.date_time || a.created_at;
    if (!dt) continue;
    const d = new Date(dt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const b = map.get(key);
    if (b) b.consultations += 1;
  }

  for (const inv of invoices) {
    const dt = inv.paid_at || inv.created_at;
    if (!dt) continue;
    const d = new Date(dt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const b = map.get(key);
    if (b) b.revenue += Number(inv.amount || 0);
  }

  return buckets;
}

export function ActivityTrendChartCard({
  matters = [],
  appointments = [],
  invoices = [],
  trend,
  isLoading,
}: {
  matters?: any[];
  appointments?: any[];
  invoices?: any[];
  trend?: { label: string; matters: number; consultations: number; retained: number }[];
  isLoading?: boolean;
}) {
  const [metric, setMetric] = React.useState<Metric>("matters");
  const meta = METRICS[metric];

  const buckets = React.useMemo(() => {
    if (trend && trend.length > 0) {
      return trend;
    }
    return buildMonthlyBuckets(matters, appointments, invoices);
  }, [trend, matters, appointments, invoices]);

  const chartData = buckets.map((b: any) => ({
    label: b.label,
    matters: b.matters ?? 0,
    consultations: b.consultations ?? 0,
    retained: b.retained ?? 0,
    revenue: b.revenue ?? 0,
  }));

  const maxVal =
    metric === "revenue"
      ? Math.max(100, ...chartData.map((d: any) => d.revenue))
      : metric === "consultations"
      ? Math.max(10, ...chartData.map((d: any) => d.consultations))
      : Math.max(10, ...chartData.map((d: any) => Math.max(d.matters, d.retained)));
  const yDomainMax = Math.ceil(maxVal * 1.2);

  const config = {
    matters: { label: "Matters", color: "#818cf8" },
    consultations: { label: "Consultations", color: "#f59e0b" },
    retained: { label: "Retained", color: "#10b981" },
    revenue: { label: "Revenue", color: "#10b981" },
  } satisfies ChartConfig;

  return (
    <Card className="gap-4 rounded-2xl border border-border/80 bg-card shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between pb-2">
        <div>
          <CardTitle className="text-base font-bold text-foreground">Matters over time</CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">
            New matters, consultations and revenue per month
          </CardDescription>
          <div className="flex items-center gap-4 mt-2.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#818cf8]" />
              <span className="font-medium text-foreground">Matters</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
              <span className="font-medium text-foreground">Consultations</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#10b981]" />
              <span className="font-medium text-foreground">Retained</span>
            </span>
          </div>
        </div>
        <CardAction>
          <Tabs value={metric} onValueChange={(v) => setMetric(v as Metric)}>
            <TabsList className="bg-raised/70 border border-border/50">
              <TabsTrigger value="matters" className="text-xs px-3">
                Matters
              </TabsTrigger>
              <TabsTrigger value="consultations" className="text-xs px-3">
                Consults
              </TabsTrigger>
              <TabsTrigger value="revenue" className="text-xs px-3">
                Revenue
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardAction>
      </CardHeader>
      <CardContent className="px-2 sm:px-6 pt-2">
        {isLoading && !matters.length && !appointments.length && !trend ? (
          <Skeleton className="h-[240px] w-full" />
        ) : (
          <ChartContainer config={config} className="aspect-auto h-[240px] w-full">
            <AreaChart
              data={chartData}
              margin={{ left: 4, right: 12, top: 8, bottom: 4 }}
            >
              <defs>
                <linearGradient id="fillMatters" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#818cf8" stopOpacity={0.25} />
                  <stop offset="100%" stopColor="#818cf8" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="fillConsults" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.25} />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="fillRetained" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity={0.25} />
                  <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={metric === "revenue" ? 48 : 32}
                tickMargin={4}
                allowDecimals={false}
                domain={[0, yDomainMax]}
                tickFormatter={(v) => (metric === "revenue" ? compact.format(Number(v)) : String(v))}
              />
              <ChartTooltip
                cursor={{ stroke: "rgba(255,255,255,0.15)" }}
                content={
                  <ChartTooltipContent
                    indicator="line"
                    formatter={(v, name) => (
                      <div className="flex w-full justify-between gap-6">
                        <span className="text-muted-foreground capitalize">{String(name)}</span>
                        <span className="font-bold tabular-nums">
                          {String(name).toLowerCase() === "revenue"
                            ? `$${Number(v).toLocaleString()}`
                            : Number(v).toLocaleString()}
                        </span>
                      </div>
                    )}
                  />
                }
              />
              {metric === "consultations" && (
                <Area
                  dataKey="consultations"
                  type="monotone"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  fill="url(#fillConsults)"
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--background))" }}
                />
              )}
              {metric === "matters" && (
                <>
                  <Area
                    dataKey="matters"
                    type="monotone"
                    stroke="#818cf8"
                    strokeWidth={2.5}
                    fill="url(#fillMatters)"
                    activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--background))" }}
                  />
                  <Area
                    dataKey="retained"
                    type="monotone"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fill="url(#fillRetained)"
                    activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--background))" }}
                  />
                </>
              )}
              {metric === "revenue" && (
                <Area
                  dataKey="revenue"
                  type="monotone"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#fillRetained)"
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--background))" }}
                />
              )}
            </AreaChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

