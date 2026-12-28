import { useState } from "react";
import { MemberEditor } from "@/components/platform/MemberEditor";
import { ListControls, ListFooter } from "@/components/platform/ListControls";
import { useListState, usePagedList } from "@/lib/platform/usePlatformList";
import { useCan } from "@/lib/platform/auth";
import { Link } from "react-router-dom";
import { Users as UsersIcon } from "lucide-react";
import { ago, titleCase } from "@/lib/platform/format";
import type { FirmUser } from "@/lib/platform/types";
import { Avatar, Button, Card, Empty, ErrorNote, PageHeader, SearchInput, Select, Skeleton, StatusBadge, Table, Td, Th } from "@/components/platform/ui";

export default function Users() {
  const can = useCan();
  const [editing, setEditing] = useState<FirmUser | null>(null);
  const state = useListState({ createdAt: "Date added", name: "Name", firm: "Firm", role: "Role", lastActiveAt: "Last active" });
  const role = state.params.get("role") ?? "";
  const status = state.params.get("status") ?? "";
  const q = state.query.q;
  const list = usePagedList<FirmUser>("users", "/users", state, { role, status });
  return (
    <>
      <PageHeader title="Firm users" sub="Attorneys, staff and billing contacts in the platform directory." />
      <Card pad={false}>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <SearchInput className="w-full sm:w-72" value={state.search} onChange={state.setSearch} placeholder="Search by name or email" />
          <Select aria-label="Role" className="w-40" value={role} onChange={(e) => state.change({ role: e.target.value })}>
            <option value="">All roles</option>{["OWNER", "ATTORNEY", "STAFF", "BILLING"].map((r) => <option key={r} value={r}>{titleCase(r)}</option>)}
          </Select>
          <Select aria-label="Status" className="w-40" value={status} onChange={(e) => state.change({ status: e.target.value })}>
            <option value="">Any status</option><option value="ACTIVE">Active</option><option value="INVITED">Invited</option><option value="DISABLED">Off</option>
          </Select>
          <ListControls state={state} />
        </div>
        {list.error ? <div className="p-4"><ErrorNote error={list.error} /></div> : !list.data ? <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
          : list.data.items.length === 0 ? <Empty icon={<UsersIcon size={22} />} title={q || role || status ? "No users match" : "No firm users yet"} /> : (
            <>
              <Table>
                <thead><tr><Th>Name</Th><Th>Firm</Th><Th>Role</Th><Th>Status</Th><Th>Last active</Th>{can("users:write") && <Th>Actions</Th>}</tr></thead>
                <tbody>
                  {list.data.items.map((u) => (
                    <tr key={u.id} className="hover:bg-cream/60">
                      <Td><div className="flex items-center gap-3"><Avatar name={u.name} size={30} /><div><b className="block">{u.name}</b><span className="text-[12.5px] text-sub">{u.email}</span></div></div></Td>
                      <Td>{u.firm && can("firms:read") ? <Link to={`/platform/firms/${u.firm.id}`} className="font-semibold hover:text-flame">{u.firm.name}</Link> : u.firm?.name ?? "—"}</Td>
                      <Td>{titleCase(u.role)}</Td>
                      <Td><StatusBadge status={u.status} /></Td>
                      <Td className="text-sub">{ago(u.lastActiveAt)}</Td>
                      {can("users:write") && <Td><Button variant="outline" size="sm" onClick={() => setEditing(u)}>Edit</Button></Td>}
                    </tr>
                  ))}
                </tbody>
              </Table>
              <ListFooter state={state} total={list.data.total} />
            </>
          )}
      </Card>
      {editing && <MemberEditor firmId={editing.firmId} user={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
