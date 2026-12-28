import { useState, useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Briefcase, Users, CheckSquare, FileText, ArrowRight, Plus, Scale } from "lucide-react";
import { useSuiteConfiguration } from "@/hooks/useSuiteData";
import { useMatters, useTasks, useDocuments } from "@/hooks/useStaffData";
import { practiceMatters, practiceCounts, isActivePracticeMatter } from "@/lib/practiceManagement";
import { getEnabledPracticeAreas, KNOWN_PRACTICE_AREAS } from "@/components/layout/staff-nav-config";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Page, PageHeader, EmptyState } from "@/components/shared/page";
import KpiCard from "@/components/client/KpiCard";

export function EnabledPracticeCards() {
  const q = useSuiteConfiguration();
  const cases = useMatters();

  if (q.isLoading || cases.isLoading) return <Skeleton className="h-36 rounded-xl" />;
  if (q.isError || cases.isError) {
    return (
      <div role="alert" className="flex items-center justify-between gap-4 rounded-xl border p-4">
        <p className="text-sm text-destructive">Could not load practice dashboards.</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void q.refetch();
            void cases.refetch();
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  const enabledNavAreas = getEnabledPracticeAreas(q.data?.areas);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Enabled practice dashboards</h2>
          <p className="text-sm text-muted-foreground">Live case &amp; client metrics scoped per active practice</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/app/settings/practice">Configure practices</Link>
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {enabledNavAreas.map((navDef) => {
          const matchingArea = q.data?.areas?.find(
            (a) => a.key === navDef.key || navDef.aliases.includes(a.key)
          ) || {
            id: navDef.key,
            tenant_id: "",
            key: navDef.key,
            name: navDef.title,
            icon: "Scale",
            enabled: true,
          };
          const counts = practiceCounts(practiceMatters(cases.data ?? [], matchingArea, q.data?.types ?? []));
          return (
            <Link
              key={navDef.key}
              to={navDef.dashboardUrl}
              className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="h-full rounded-2xl border border-border/80 bg-card shadow-sm hover:border-amber-500/40 hover:shadow-md transition-all">
                <CardContent className="p-5">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-md border"
                      style={{ backgroundColor: `${navDef.colorDot}20`, borderColor: `${navDef.colorDot}50` }}
                    >
                      <Scale className="h-4 w-4" style={{ color: navDef.colorDot }} />
                    </div>
                    <h3 className="font-semibold">{navDef.title}</h3>
                    <ArrowRight className="ml-auto h-4 w-4 text-muted-foreground" />
                  </div>
                  <dl className="mt-5 grid grid-cols-3 gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Active</dt>
                      <dd className="text-2xl font-semibold tabular-nums">{counts.active}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Clients</dt>
                      <dd className="text-2xl font-semibold tabular-nums">{counts.clients}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Closed</dt>
                      <dd className="text-2xl font-semibold tabular-nums">{counts.closed}</dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
            </Link>
          );
        })}
        {enabledNavAreas.length === 0 && (
          <Card className="sm:col-span-2 xl:col-span-3 border-dashed">
            <CardContent className="p-6 text-center text-sm text-muted-foreground">
              No practice areas are currently enabled.{" "}
              <Link to="/app/settings/practice" className="text-foreground underline underline-offset-4">
                Enable a practice area
              </Link>
              .
            </CardContent>
          </Card>
        )}
      </div>
    </section>
  );
}

export default function PracticeDashboard() {
  const { area: areaKey } = useParams();
  const [params, setParams] = useSearchParams();
  const [togglesVersion, setTogglesVersion] = useState(0);

  useEffect(() => {
    const handler = () => setTogglesVersion((v) => v + 1);
    window.addEventListener("serawit:practice-toggles-changed", handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener("serawit:practice-toggles-changed", handler);
      window.removeEventListener("storage", handler);
    };
  }, []);

  const q = useSuiteConfiguration();
  const cases = useMatters();
  const tasks = useTasks();
  const docs = useDocuments();

  if (q.isLoading || cases.isLoading) {
    return (
      <Page>
        <Skeleton className="h-64 rounded-xl" />
      </Page>
    );
  }
  if (q.isError || cases.isError) {
    return (
      <Page>
        <div role="alert" className="space-y-3 rounded-xl border p-6">
          <p className="text-sm text-destructive">Could not load this practice.</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void q.refetch();
              void cases.refetch();
            }}
          >
            Try again
          </Button>
        </div>
      </Page>
    );
  }

  const normalizedKey = (areaKey || "").toLowerCase().replace(/-/g, "_");
  const currentNavDef = KNOWN_PRACTICE_AREAS.find(
    (k) =>
      k.key === areaKey ||
      k.key === normalizedKey ||
      k.aliases.includes(areaKey || "") ||
      k.aliases.includes(normalizedKey)
  );

  const enabledPractices = getEnabledPracticeAreas(q.data?.areas);

  // Check if enabled in known practices, or in backend areas, or in local toggles
  const isExplicitlyDisabledInLocal = () => {
    if (typeof window === "undefined") return false;
    try {
      const stored = localStorage.getItem("serawit_practice_toggles");
      if (!stored) return false;
      const toggles = JSON.parse(stored);
      const aliases = [areaKey, normalizedKey, ...(currentNavDef?.aliases ?? [])].filter(Boolean) as string[];
      for (const a of aliases) {
        if (typeof toggles[a] === "boolean") {
          return !toggles[a];
        }
      }
    } catch {}
    return false;
  };

  const isEnabled =
    !isExplicitlyDisabledInLocal() &&
    (enabledPractices.some(
      (ep) =>
        ep.key === areaKey ||
        ep.key === normalizedKey ||
        ep.aliases.includes(areaKey || "") ||
        ep.aliases.includes(normalizedKey) ||
        (currentNavDef && (ep.key === currentNavDef.key || ep.aliases.includes(currentNavDef.key)))
    ) ||
      Boolean(
        q.data?.areas?.some((a) => {
          const ak = a.key?.toLowerCase();
          return (
            (ak === areaKey ||
              ak === normalizedKey ||
              (currentNavDef && currentNavDef.aliases.includes(ak ?? ""))) &&
            a.enabled !== false
          );
        })
      ) ||
      Boolean(currentNavDef?.defaultEnabled));

  let area = q.data?.areas.find(
    (a) => {
      const ak = a.key?.toLowerCase() ?? "";
      return (
        ak === areaKey ||
        ak === normalizedKey ||
        a.id === areaKey ||
        (currentNavDef && (currentNavDef.key === ak || currentNavDef.aliases.includes(ak))) ||
        (normalizedKey === "personal_injury" && ak === "injury") ||
        (normalizedKey === "injury" && ak === "personal_injury") ||
        (normalizedKey === "family_law" && ak === "family") ||
        (normalizedKey === "family" && ak === "family_law") ||
        (normalizedKey === "business_corporate" && (ak === "business" || ak === "business_corporate")) ||
        (normalizedKey === "employment_law" && (ak === "employment" || ak === "employment_law"))
      );
    }
  );

  if (!area) {
    area = {
      id: areaKey || (currentNavDef ? currentNavDef.key : "practice"),
      tenant_id: "",
      key: currentNavDef ? currentNavDef.key : (areaKey || "practice"),
      name: currentNavDef ? currentNavDef.title : (areaKey || "Practice Area"),
      icon: "Scale",
      enabled: true,
    };
  }

  const types = q.data?.types.filter((t) => t.practice_area_id === area.id) ?? [];
  const type = params.get("matterType");
  const scoped = practiceMatters(cases.data ?? [], area, q.data?.types ?? []).filter(
    (m) => !type || m.matter_type_id === type
  );
  const counts = practiceCounts(scoped);
  const ids = new Set(scoped.map((m) => m.id));
  const openTasks = (tasks.data ?? []).filter(
    (t: any) => t.matter_id && ids.has(t.matter_id) && t.status !== "DONE"
  );
  const pendingDocs = (docs.data ?? []).filter(
    (d: any) => d.matter_id && ids.has(d.matter_id) && d.status === "PENDING"
  );
  const base = `practice=${encodeURIComponent(area.key)}${type ? `&matterType=${encodeURIComponent(type)}` : ""}`;

  return (
    <Page>
      <PageHeader
        title={area.name}
        description="Practice-scoped matters, stage distribution, open tasks, and documents"
        actions={
          isEnabled ? (
            <Button asChild size="sm">
              <Link to={`/app/matters?${base}&new=1`}>
                <Plus className="mr-1.5 h-4 w-4" />
                New Matter
              </Link>
            </Button>
          ) : null
        }
      >
        <div className="flex flex-wrap gap-2">
          <Button variant={!type ? "default" : "outline"} size="sm" onClick={() => setParams({})}>
            All types
          </Button>
          {types
            .filter((t) => t.enabled)
            .map((t) => (
              <Button
                key={t.id}
                size="sm"
                variant={type === t.id ? "default" : "outline"}
                onClick={() => setParams({ matterType: t.id })}
              >
                {t.name}
              </Button>
            ))}
        </div>
      </PageHeader>

      {!isEnabled && (
        <div className="mb-4 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-400 flex items-center justify-between">
          <span>This practice area is currently disabled in sidebar settings. Existing records remain accessible.</span>
          <Button asChild variant="outline" size="sm" className="h-7 text-xs">
            <Link to="/app/settings/practice">Enable in Settings</Link>
          </Button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <KpiCard
          label="Active cases"
          value={counts.active}
          context="Open matters in this practice"
          href={`/app/matters?${base}&status=active`}
          icon={Briefcase}
        />
        <KpiCard
          label="Clients"
          value={counts.clients}
          context="Distinct clients linked to these cases"
          href={`/app/clients?${base}`}
          icon={Users}
        />
        <KpiCard
          label="All cases"
          value={counts.total}
          context={`${counts.closed} closed`}
          href={`/app/matters?${base}`}
          icon={Briefcase}
        />
        <KpiCard
          label="Open tasks"
          value={tasks.isError ? "Unavailable" : openTasks.length}
          context="Staff work for this practice"
          href={`/app/tasks?${base}&status=open`}
          icon={CheckSquare}
        />
        <KpiCard
          label="Documents awaiting review"
          value={docs.isError ? "Unavailable" : pendingDocs.length}
          context="Client documents pending review"
          href={`/app/documents?${base}&status=PENDING`}
          icon={FileText}
        />
      </div>

      <Card>
        <CardContent className="p-6 space-y-4">
          <h3 className="text-base font-semibold">Cases by stage</h3>
          <div className="flex flex-wrap gap-2">
            {Array.from(
              new Set(scoped.map((m) => m.current_stage_key ?? m.stage ?? "INTAKE"))
            ).map((stage) => (
              <Button asChild variant="outline" size="sm" key={stage}>
                <Link to={`/app/matters?${base}&stage=${encodeURIComponent(stage)}`}>
                  {q.data?.stages.find(
                    (s) => s.key === stage && types.some((t) => t.id === s.matter_type_id)
                  )?.name ?? stage.replace(/_/g, " ")}{" "}
                  ·{" "}
                  {
                    scoped.filter(
                      (m) => (m.current_stage_key ?? m.stage ?? "INTAKE") === stage
                    ).length
                  }
                </Link>
              </Button>
            ))}
            {!scoped.length && <p className="text-sm text-muted-foreground">No stage data yet.</p>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold">Active cases</h3>
            <Button asChild variant="outline" size="sm">
              <Link to={`/app/matters?${base}`}>Manage cases</Link>
            </Button>
          </div>
          {!scoped.length ? (
            <EmptyState
              icon={Briefcase}
              title="No cases in this practice yet"
              description="Open a new case or link existing matters to get started."
            />
          ) : (
            <div className="divide-y">
              {scoped
                .filter(isActivePracticeMatter)
                .slice(0, 10)
                .map((m: any) => (
                  <div className="flex flex-wrap items-center justify-between gap-3 py-3.5" key={m.id}>
                    <Link className="font-medium hover:underline" to={`/app/matters?${base}`}>
                      {m.title}
                    </Link>
                    {m.client_id && (
                      <Link className="text-sm text-muted-foreground hover:text-foreground" to="/app/clients">
                        {m.client?.full_name ?? m.clients?.full_name ?? "View client"}
                      </Link>
                    )}
                  </div>
                ))}
            </div>
          )}
        </CardContent>
      </Card>
    </Page>
  );
}
