import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRightLeft, Pencil, Plus, Power } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, Dialog, EmptyState, FilterChips, FilterPopover, Input, PageHeader, PanelField, RowActions, type RowAction, SearchField, Combobox, StatusBadge, Switch, Table, TableSkeleton, Td, Th, useToast, Alert } from "../../components/ui";
import { api, ApiError, get } from "../../lib/api";
import { atLeast } from "../../lib/roles";
import { initials } from "../../lib/utils";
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
  const [draft, setDraft] = useState({ brandId: "", assigneeId: "", status: "" });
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

  const filterCount = [brandId, assigneeId, status].filter(Boolean).length;
  const chips = [
    brandId && { key: "br", label: brands.data?.find((x) => x.id === brandId)?.name ?? "Brand", remove: () => setBrandId("") },
    assigneeId && { key: "as", label: assignees.find((x) => x.value === assigneeId)?.label ?? "Manager", remove: () => setAssigneeId("") },
    status && { key: "st", label: STATUS_OPTIONS.find((x) => x.value === status)?.label ?? status, remove: () => setStatus("") },
    q.trim() && { key: "q", label: `"${q.trim()}"`, remove: () => setQ("") },
  ].filter(Boolean) as { key: string; label: string; remove: () => void }[];
  const openPanel = () => setDraft({ brandId, assigneeId, status });
  const applyPanel = () => { setBrandId(draft.brandId); setAssigneeId(draft.assigneeId); setStatus(draft.status); };
  const total = subs.data?.length;
  const max = Math.max(1, ...(subs.data?.map((x) => x.lead_count) ?? [0]));

  return (
    <>
      <PageHeader title="Sub-brands"
        description={total === undefined ? "Each sub-brand routes new check-ins to one assigned manager." : `${total} ${total === 1 ? "sub-brand" : "sub-brands"}${filtered ? `, ${rows?.length ?? 0} shown` : ""}. Each routes new check-ins to one assigned manager.`}
        action={canManage ? <Button onClick={() => setDlg({ kind: "edit", sb: null })}><Plus className="size-4" />New sub-brand</Button> : undefined} />

      <Card className="overflow-hidden">
        <div className="border-b border-line" role="search">
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <SearchField value={q} onChange={setQ} label="Search sub-brands" placeholder="Search sub-brands" />
            {canManage && (
              <FilterPopover count={filterCount} onOpen={openPanel} onApply={applyPanel} onReset={() => setDraft({ brandId: "", assigneeId: "", status: "" })}
                resetDisabled={!draft.brandId && !draft.assigneeId && !draft.status}>
                <PanelField label="Brand">
                  <Combobox ariaLabel="Filter by brand" size="default" className="w-full" value={draft.brandId} onChange={(v) => setDraft((d) => ({ ...d, brandId: v }))} allLabel="All brands"
                    options={brands.data?.map((b) => ({ value: b.id, label: b.name })) ?? []} />
                </PanelField>
                <PanelField label="Manager">
                  <Combobox ariaLabel="Filter by manager" size="default" className="w-full" value={draft.assigneeId} onChange={(v) => setDraft((d) => ({ ...d, assigneeId: v }))} allLabel="All managers" options={assignees} />
                </PanelField>
                <PanelField label="Status">
                  <Combobox ariaLabel="Filter by status" size="default" className="w-full" value={draft.status} onChange={(v) => setDraft((d) => ({ ...d, status: v }))} allLabel="All statuses" options={STATUS_OPTIONS} />
                </PanelField>
              </FilterPopover>
            )}
          </div>
          <FilterChips chips={chips} onClear={clear} />
        </div>

        <Table label="Sub-brands" min="56rem">
          <thead><tr><Th>Sub-brand</Th><Th>Assigned manager</Th><Th>Check-ins</Th><Th>Status</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
          {subs.isLoading ? <TableSkeleton cols={5} rows={4} /> : (
            <tbody>
              {rows?.map((s) => (
                <tr key={s.id}>
                  <Td><div className="flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint font-display text-sm font-extrabold text-deep" aria-hidden>{initials(s.name)}</span>
                    <div className="min-w-0"><p className="font-semibold text-ink">{s.name}</p>
                      <p className="flex items-center gap-2 text-xs text-muted-foreground">{s.brand.name}{!s.brand_is_active && <Badge tone="danger">Brand inactive</Badge>}</p></div></div></Td>
                  <Td><span className="inline-flex items-center gap-2">
                    <span className="grid size-8 place-items-center rounded-full bg-ground font-display text-xs font-bold text-muted-foreground ring-1 ring-line ring-inset" aria-hidden>{initials(s.assignee.full_name)}</span>
                    {s.assignee.full_name}{!s.assignee.is_active && <span title="Assigned manager is inactive"><AlertTriangle className="size-4 text-warning" aria-label="Assigned manager is inactive" /></span>}</span></Td>
                  <Td><div className="flex min-w-36 items-center gap-3"><b className="w-10 tabular-nums">{s.lead_count.toLocaleString()}</b>
                    <div className="h-2 flex-1 rounded-full bg-ground" role="presentation"><div className="h-2 rounded-full bg-brand" style={{ width: `${(s.lead_count / max) * 100}%` }} /></div></div></Td>
                  <Td><div className="flex items-center gap-3">{canManage && <Switch checked={s.is_active} label={`${s.is_active ? "Deactivate" : "Activate"} ${s.name}`} onChange={() => toggle.mutate(s)} disabled={toggle.isPending} />}
                    {s.usable ? <StatusBadge active /> : <Badge tone={s.is_active ? "danger" : "neutral"}>{s.is_active ? "Unavailable" : "Inactive"}</Badge>}</div></Td>
                  <Td className="w-16 text-right"><RowActions label={`Actions for ${s.name}`} items={[
                    { label: "Edit details", icon: Pencil, onSelect: () => setDlg({ kind: "edit", sb: s }) },
                    ...(canManage ? [{ label: "Reassign manager", icon: ArrowRightLeft, onSelect: () => setDlg({ kind: "assign", sb: s }) }] : []),
                    "separator",
                    ...(canManage ? [{ label: s.is_active ? "Deactivate" : "Activate", icon: Power, tone: s.is_active ? "danger" as const : undefined, onSelect: () => toggle.mutate(s) }] : []),
                  ].filter((x, i, arr) => !(x === "separator" && (i === arr.length - 1))) as RowAction[]} /></Td>
                </tr>
              ))}
            </tbody>
          )}
        </Table>
        {rows?.length === 0 && <EmptyState title={filtered ? "No matching sub-brands" : "No sub-brands"} text={filtered ? "Try changing or clearing the filters." : canManage ? "Create one and assign a manager." : "Nothing is assigned to you yet."}
          action={filtered ? <Button variant="outline" onClick={clear}>Clear filters</Button> : undefined} />}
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
