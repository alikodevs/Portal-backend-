import { ArrowDown, ArrowUp } from "lucide-react";
import { PAGE_SIZES, type ListState } from "@/lib/platform/usePlatformList";
import { Button, Pagination, Select } from "./ui";

export function ListControls({ state }: { state: ListState }) {
  const { query, change, sorts } = state;
  const ascending = query.direction === "asc";
  const Direction = ascending ? ArrowUp : ArrowDown;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[13px] text-sub">
      <label className="flex items-center gap-2">Sort by
        <Select className="w-auto" value={query.sort} onChange={e => change({ sort: e.target.value })}>
          {Object.entries(sorts).map(([field, label]) => <option key={field} value={field}>{label}</option>)}
        </Select>
      </label>
      <Button variant="outline" size="sm" aria-label={ascending ? "Sort descending" : "Sort ascending"}
        title={ascending ? "Ascending" : "Descending"} onClick={() => change({ direction: ascending ? "desc" : "asc" })}>
        <Direction size={16} aria-hidden />
      </Button>
      <label className="flex items-center gap-2">Rows
        <Select className="w-auto" value={query.pageSize} onChange={e => change({ pageSize: e.target.value })}>
          {PAGE_SIZES.map(n => <option key={n}>{n}</option>)}
        </Select>
      </label>
    </div>
  );
}

export function ListFooter({ state, total }: { state: ListState; total: number }) {
  return <Pagination page={state.query.page} pageSize={state.query.pageSize}
    total={total} onPage={page => state.change({ page: String(page) })} />;
}
