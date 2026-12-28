import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/platform/api";
import { titleCase } from "@/lib/platform/format";
import type { FirmUser } from "@/lib/platform/types";
import { Button, Field, Input, Modal, Select, useToast } from "./ui";

const ROLES = ["OWNER", "ATTORNEY", "STAFF", "BILLING"] as const;

export function MemberEditor({ firmId, user, onClose }: { firmId: string; user?: FirmUser; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [u, setU] = useState({ name: user?.name ?? "", email: user?.email ?? "", role: user?.role ?? "ATTORNEY", barNumber: user?.barNumber ?? "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: () => api<{ overSeats: boolean }>(`/firms/${firmId}/users${user ? "/" + user.id : ""}`, { method: user ? "PATCH" : "POST", body: { ...u, barNumber: u.barNumber || null } }),
    onSuccess: (r) => { for (const key of ["firm", "firms", "users", "overview", "audit"]) void qc.invalidateQueries({ queryKey: [key] });
      toast(user ? "Directory profile updated" : r.overSeats ? "User added. The firm is now over its paid seats." : "User added"); onClose(); },
    onError: (e: ApiError) => setErrors(e.fields),
  });
  return (
    <Modal open onClose={onClose} title={user ? "Edit directory profile" : "Add a user"} sub="Directory changes affect seat counts here. Workspace sign-in is managed separately." footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()}>{user ? "Save changes" : "Add user"}</Button></>}>
      <div className="grid gap-4">
        <Field label="Name" htmlFor="un" error={errors.name}><Input id="un" value={u.name} onChange={(e) => setU({ ...u, name: e.target.value })} /></Field>
        <Field label="Email" htmlFor="ue" error={errors.email}><Input id="ue" type="email" value={u.email} onChange={(e) => setU({ ...u, email: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Role" htmlFor="ur"><Select id="ur" value={u.role} onChange={(e) => setU({ ...u, role: e.target.value as FirmUser['role'] })}>{ROLES.map((r) => <option key={r} value={r}>{titleCase(r)}</option>)}</Select></Field>
          <Field label="Bar number" htmlFor="ub" hint="Attorneys only. Optional."><Input id="ub" value={u.barNumber} onChange={(e) => setU({ ...u, barNumber: e.target.value })} /></Field>
        </div>
        {m.error && !Object.keys(errors).length && <p role="alert" className="text-sm text-rose-600">{(m.error as Error).message}</p>}
      </div>
    </Modal>
  );
}
