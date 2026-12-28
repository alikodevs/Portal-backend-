import * as React from "react";
import { Link } from "react-router-dom";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { matterBelongsToPractice, isActivePracticeMatter, type PracticeArea, type PracticeType } from "@/lib/practiceManagement";
import {
  CANONICAL_PRACTICE_LIST,
  CANONICAL_PRACTICES,
  normalizePracticeKey,
  getPracticeColor,
  type CanonicalPracticeKey,
} from "@/lib/practiceRegistry";

export function PracticeMixCard({
  matters = [],
  areas = [],
  types = [],
}: {
  matters?: any[];
  areas?: (PracticeArea & { name: string })[];
  types?: PracticeType[];
  caseload?: any;
}) {
  // Task 9: Count OPEN matters only (exclude closed)
  const openMatters = React.useMemo(() => {
    return matters.filter((m) => isActivePracticeMatter(m as any));
  }, [matters]);

  // Task 9: Show every practice that is ON, plus any practice that is OFF but still has open matters
  const practiceBreakdown = React.useMemo(() => {
    const list: {
      key: CanonicalPracticeKey;
      name: string;
      color: string;
      count: number;
      pct: number;
      enabled: boolean;
    }[] = [];

    const totalOpen = openMatters.length;

    for (const p of CANONICAL_PRACTICE_LIST) {
      const dbArea = areas.find((a) => normalizePracticeKey(a.key) === p.key);
      const isEnabled = dbArea ? dbArea.enabled !== false : p.defaultEnabled;

      const practiceMattersCount = openMatters.filter((m) =>
        matterBelongsToPractice(m, { key: p.key } as any, types)
      ).length;

      // Include if practice is turned ON or has open matters
      if (isEnabled || practiceMattersCount > 0) {
        const pct = totalOpen > 0 ? Math.round((practiceMattersCount / totalOpen) * 100) : 0;
        list.push({
          key: p.key,
          name: p.name,
          color: p.color,
          count: practiceMattersCount,
          pct,
          enabled: isEnabled,
        });
      }
    }

    return list;
  }, [openMatters, areas, types]);

  const total = openMatters.length;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;

  // Compute accumulated stroke offsets for donut segments
  let accumulatedLength = 0;
  const segments = practiceBreakdown.map((item) => {
    const strokeLength = total > 0 ? (item.count / total) * circumference : 0;
    const offset = accumulatedLength;
    accumulatedLength += strokeLength;
    return {
      ...item,
      strokeLength,
      offset,
    };
  });

  return (
    <Card className="gap-4 rounded-2xl border border-border/80 bg-card shadow-sm flex flex-col justify-between">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle className="text-base font-bold text-foreground">Caseload by practice</CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">
            Share of active open matters
          </CardDescription>
        </div>
        <CardAction>
          <Link
            to="/app/settings/practice"
            className="text-xs font-semibold text-muted-foreground hover:text-amber-400 transition-colors"
          >
            Configure
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="pt-2">
        {total === 0 ? (
          <div className="flex flex-col items-center justify-center p-6 text-center text-muted-foreground">
            <p className="text-xs font-medium">No open matters currently on file.</p>
            <p className="text-[11px] text-muted-foreground/70 mt-0.5">All active cases will appear in this breakdown.</p>
          </div>
        ) : (
          <div className="flex items-center gap-6">
            {/* Dynamic Donut Chart */}
            <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                {/* Background track */}
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  className="stroke-raised"
                  strokeWidth="12"
                  fill="none"
                />
                {/* Segments for each practice */}
                {segments.map((seg) => {
                  if (seg.count === 0) return null;
                  return (
                    <circle
                      key={seg.key}
                      cx="50"
                      cy="50"
                      r={radius}
                      stroke={seg.color}
                      strokeWidth="12"
                      fill="none"
                      strokeDasharray={`${seg.strokeLength} ${circumference}`}
                      strokeDashoffset={-seg.offset}
                      strokeLinecap="round"
                      className="transition-all duration-500"
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
                <span className="text-2xl font-extrabold text-foreground">{total}</span>
                <span className="text-[10px] text-muted-foreground mt-1 font-medium">open</span>
              </div>
            </div>

            {/* Dynamic Legend Items */}
            <div className="flex-1 space-y-2.5 max-h-[160px] overflow-y-auto pr-1">
              {practiceBreakdown.map((item) => (
                <div key={item.key} className="flex items-center justify-between">
                  <div className="flex items-start gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0 mt-1"
                      style={{ backgroundColor: item.color }}
                    />
                    <div>
                      <p className="text-xs font-bold text-foreground">
                        {item.name} {!item.enabled ? "(off)" : ""}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{item.pct}% of active cases</p>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-foreground tabular-nums">{item.count}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
