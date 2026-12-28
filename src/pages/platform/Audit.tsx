import { ListControls, ListFooter } from "@/components/platform/ListControls";
import { useListState, usePagedList } from "@/lib/platform/usePlatformList";
import { Link } from "react-router-dom";
import { History } from "lucide-react";
import { dateTime } from "@/lib/platform/format";
import type { AuditEntry } from "@/lib/platform/types";
import { Card, Empty, ErrorNote, PageHeader, SearchInput, Select, Skeleton, Table, Td, Th } from "@/components/platform/ui";

const TYPES: [string, string][] = [["", "Everything"], ["firm", "Firms and billing"], ["lead", "Leads"], ["ticket", "Support"], ["content", "Website"], ["plan", "Plans"], ["admin", "Team and sign-ins"], ["settings", "Settings"]];
const LINK: Record<string, (id: string) => string> = { firm: (id) => `/platform/firms/${id}`, lead: (id) => `/platform/leads/${id}`, ticket: (id) => `/platform/support/${id}` };

export default function Audit() {
  const state = useListState({ createdAt: "Time", actorEmail: "Actor", action: "Action" });
  const type = state.params.get("entityType") ?? "";
  const days = state.params.get("days") ?? "30";
  const list = usePagedList<AuditEntry>("audit", "/audit", state, { entityType: type, days });
  return (
    <>
      <PageHeader title="Audit log" sub="Every change made in this dashboard and every website request, with who did it and when." />
      <Card pad={false}>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <SearchInput className="w-full sm:w-72" value={state.search} onChange={state.setSearch} placeholder="Search what happened or who" />
          <Select aria-label="Area" className="w-48" value={type} onChange={(e) => state.change({ entityType: e.target.value })}>{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
          <Select aria-label="Period" className="w-40" value={days} onChange={(e) => state.change({ days: e.target.value })}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="365">Last year</option><option value="">All time</option></Select>
          <ListControls state={state} />
        </div>
        {list.error ? <div className="p-4"><ErrorNote error={list.error} /></div> : !list.data ? <div className="p-4"><Skeleton className="h-60" /></div> : list.data.items.length === 0 ? <Empty icon={<History size={22} />} title="Nothing recorded" /> : (
          <>
            <Table>
              <thead><tr><Th>When</Th><Th>Who</Th><Th>What happened</Th></tr></thead>
              <tbody>
                {list.data.items.map((a) => {
                  const href = !a.action?.startsWith("DELETE ") && a.entityId && LINK[a.entityType]?.(a.entityId);
                  return (
                    <tr key={a.id}>
                      <Td className="whitespace-nowrap text-sub">{dateTime(a.createdAt)}</Td>
                      <Td className="whitespace-nowrap">{a.actorEmail ?? "Website visitor"}</Td>
                      <Td>{href ? <Link to={href} className="hover:text-flame">{a.summary}</Link> : a.summary}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <ListFooter state={state} total={list.data.total} />
          </>
        )}
      </Card>
    </>
  );
}
