import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRightLeft, Pencil, Plus, Search, X } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, Dialog, EmptyState, Input, PageHeader, Combobox, StatusBadge, Switch, Table, TableSkeleton, Td, Th, useToast, Alert } from "../../components/ui";
import { api, ApiError, get } from "../../lib/api";
import { atLeast } from "../../lib/roles";
import type { AdminSubBrand, Brand, User } from "../../types/api";
import { useAuth } from "../auth/AuthContext";

type Dlg = { kind: "edit"; sb: AdminSubBrand | null } | { kind: "assign"; sb: AdminSubBrand } | null;

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "unavailable", label: "Unavailable" },
  { value: "inactive", label: "Inactive" },
];
const statusOf = (s: AdminSubBrand) => (!s.is_active ? "inactive" : s.usable ? "active" : "unavailable");

export default function SubBrands() {
  const qc = useQueryClient(); const toast = useToast();
  // Admins and above create sub-brands, assign managers and switch them on/off; a manager
  // only maintains the details of the sub-brands they run.
  const canManage = atLeast(useAuth().user, "admin");
  const [dlg, setDlg] = useState<Dlg>(null);
  const [q, setQ] = useState(""); const [brandId, setBrandId] = useState(""); const [assigneeId, setAssigneeId] = useState(""); const [status, setStatus] = useState("");
  const subs = useQuery({ queryKey: ["sub-brands", "admin"], queryFn: () => get<AdminSubBrand[]>("/sub-brands") });
  const brands = useQuery({ queryKey: ["brands"], queryFn: () => get<Brand[]>("/brands") });
  const toggle = useMutation({
    mutationFn: (s: AdminSubBrand) => api.patch(`/sub-brands/${s.id}/status`, { is_active: !s.is_active }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sub-brands"] }); toast.success("Sub-brand updated"); },
    onError: (e: ApiError) => toast.error(e.message),
  });
  const needle = q.trim().toLowerCase();
  const rows = subs.data?.filter((s) =>
    (!needle || s.name.toLowerCase().includes(needle)) && (!brandId || s.brand.id === brandId) &&
    (!assigneeId || s.assignee.id === assigneeId) && (!status || statusOf(s) === status));
  const assignees = [...new Map(subs.data?.map((s) => [s.assignee.id, s.assignee.full_name])).entries()].map(([value, label]) => ({ value, label }));
  const filtered = !!(q || brandId || assigneeId || status);
  const clear = () => { setQ(""); setBrandId(""); setAssigneeId(""); setStatus(""); };

  return (
    <>
      <PageHeader title="Sub-brands" description="Each sub-brand routes new check-ins to one assigned manager."
        action={canManage ? <Button onClick={() => setDlg({ kind: "edit", sb: null })}><Plus className="size-4" />New sub-brand</Button> : undefined} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="group flex min-h-9 w-56 items-center gap-2 rounded-xl border border-line bg-ground px-3 shadow-xs transition-all duration-150 hover:border-field focus-within:border-brand focus-within:bg-card focus-within:ring-4 focus-within:ring-brand/12">
          <Search className="size-4 shrink-0 text-muted-foreground group-focus-within:text-brand" aria-hidden />
          <input type="search" aria-label="Search sub-brands" placeholder="Search sub-brands" value={q} onChange={(e) => setQ(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none! placeholder:text-muted-foreground/70" />
        </div>
        <Combobox ariaLabel="Filter by brand" value={brandId} onChange={setBrandId} allLabel="All brands" options={brands.data?.map((b) => ({ value: b.id, label: b.name })) ?? []} />
        <Combobox ariaLabel="Filter by manager" value={assigneeId} onChange={setAssigneeId} allLabel="All managers" options={assignees} />
        <Combobox ariaLabel="Filter by status" value={status} onChange={setStatus} allLabel="All statuses" options={STATUS_OPTIONS} className="min-w-36" />
        {filtered && <Button variant="ghost" size="sm" onClick={clear}><X className="size-4" />Clear</Button>}
      </div>
      <Card>
        <Table label="Sub-brands" min="44rem">
          <thead><tr><Th>Sub-brand</Th><Th>Assigned manager</Th><Th>Check-ins</Th><Th>Status</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
          {subs.isLoading ? <TableSkeleton cols={5} rows={4} /> : (
            <tbody className="divide-y">
              {rows?.map((s) => (
                <tr key={s.id} className="hover:bg-ground">
                  <Td><div className="font-medium">{s.name}</div>
                    <div className="text-xs text-muted-foreground">{s.brand.name} {!s.brand_is_active && <Badge tone="danger">Brand inactive</Badge>}</div></Td>
                  <Td><span className="inline-flex items-center gap-2">{s.assignee.full_name}{!s.assignee.is_active && <span title="Assigned manager is inactive"><AlertTriangle className="size-4 text-warning" /></span>}</span></Td>
                  <Td className="tabular-nums">{s.lead_count}</Td>
                  <Td><div className="flex items-center gap-3">{canManage && <Switch checked={s.is_active} label={`${s.is_active ? "Deactivate" : "Activate"} ${s.name}`} onChange={() => toggle.mutate(s)} disabled={toggle.isPending} />}
                    {s.usable ? <StatusBadge active /> : <Badge tone={s.is_active ? "danger" : "neutral"}>{s.is_active ? "Unavailable" : "Inactive"}</Badge>}</div></Td>
                  <Td className="whitespace-nowrap text-right">
                    {canManage && <Button variant="ghost" size="sm" onClick={() => setDlg({ kind: "assign", sb: s })}><ArrowRightLeft className="size-4" />Reassign</Button>}
                    <Button variant="ghost" size="sm" onClick={() => setDlg({ kind: "edit", sb: s })}><Pencil className="size-4" />Edit</Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          )}
        </Table>
        {rows?.length === 0 && <EmptyState title={filtered ? "No matching sub-brands" : "No sub-brands"} text={filtered ? "Try changing or clearing the filters." : canManage ? "Create one and assign a manager." : "Nothing is assigned to you yet."} />}
      </Card>
      {dlg?.kind === "edit" && <EditDialog sb={dlg.sb} brands={brands.data ?? []} onClose={() => setDlg(null)} />}
      {dlg?.kind === "assign" && <AssignDialog sb={dlg.sb} onClose={() => setDlg(null)} />}
    </>
  );
}

/** Active managers of one brand: only those can run that brand's sub-brands. */
function useManagers(brandId: string) {
  return useQuery({
    queryKey: ["users", "manager", "active", brandId], enabled: !!brandId,
    queryFn: () => get<User[]>("/users", { role: "manager", is_active: true, brand_id: brandId }),
  });
}

function EditDialog({ sb, brands, onClose }: { sb: AdminSubBrand | null; brands: Brand[]; onClose(): void }) {
  const qc = useQueryClient(); const toast = useToast();
  const [name, setName] = useState(sb?.name ?? ""); const [brandId, setBrandId] = useState(sb?.brand.id ?? "");
  const emps = useManagers(brandId);
  const [userId, setUserId] = useState(""); const [err, setErr] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      if (sb) await api.patch(`/sub-brands/${sb.id}`, { name });
      else await api.post("/sub-brands", { name, brand_id: brandId, assigned_user_id: userId });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sub-brands"] }); toast.success(sb ? "Sub-brand updated" : "Sub-brand created"); onClose(); },
    onError: (e: ApiError) => setErr(e.fields.name ?? e.message),
  });
  return (
    <Dialog open onClose={onClose} title={sb ? "Edit sub-brand" : "New sub-brand"}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        {!sb && <>
          <Combobox label="Parent brand" value={brandId} onChange={(v) => { setBrandId(v); setUserId(""); }} placeholder="Select a brand…" required
            options={brands.filter((b) => b.is_active).map((b) => ({ value: b.id, label: b.name }))} />
          <Combobox label="Assigned manager" value={userId} onChange={setUserId} placeholder={brandId ? "Select a manager…" : "Choose a brand first"} disabled={!brandId} required hint="Receives every check-in registered for this sub-brand."
            options={emps.data?.map((u) => ({ value: u.id, label: u.full_name })) ?? []} />
        </>}
        {err && <Alert tone="error">{err}</Alert>}
        <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending} disabled={!name.trim() || (!sb && (!brandId || !userId))}>Save</Button></div>
      </form>
    </Dialog>
  );
}

function AssignDialog({ sb, onClose }: { sb: AdminSubBrand; onClose(): void }) {
  const qc = useQueryClient(); const toast = useToast(); const emps = useManagers(sb.brand.id);
  const [userId, setUserId] = useState(sb.assignee.is_active ? sb.assignee.id : ""); const [err, setErr] = useState("");
  const save = useMutation({
    mutationFn: () => api.patch(`/sub-brands/${sb.id}/assignment`, { assigned_user_id: userId }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sub-brands"] }); toast.success("Assignment updated"); onClose(); },
    onError: (e: ApiError) => setErr(e.message),
  });
  return (
    <Dialog open onClose={onClose} title={`Reassign ${sb.name}`} description={`Currently ${sb.assignee.full_name}`}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Combobox label="New manager" value={userId} onChange={setUserId} placeholder="Select a manager…" required autoFocus
          options={emps.data?.map((u) => ({ value: u.id, label: u.full_name })) ?? []} />
        <p className="rounded-xl bg-secondary/60 p-3 text-sm text-muted-foreground">Applies to <b>new</b> check-ins only. The {sb.lead_count} existing check-in{sb.lead_count === 1 ? "" : "s"} keep their original assignee.</p>
        {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
        <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending} disabled={!userId || userId === sb.assignee.id}>Reassign</Button></div>
      </form>
    </Dialog>
  );
}
