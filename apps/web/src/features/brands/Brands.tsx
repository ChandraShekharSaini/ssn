import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, Dialog, EmptyState, PageHeader, StatusBadge, Switch, Table, TableSkeleton, Td, Textarea, Th, Input, useToast } from "../../components/ui";
import { api, ApiError, get } from "../../lib/api";
import type { AdminSubBrand, Brand } from "../../types/api";
import { useAuth } from "../auth/AuthContext";

export default function Brands() {
  const qc = useQueryClient(); const toast = useToast();
  // Admins edit the brands they run; creating a brand or switching it on/off is a super admin job.
  const isSuper = useAuth().user?.role === "super_admin";
  const [editing, setEditing] = useState<Brand | "new" | null>(null);
  const brands = useQuery({ queryKey: ["brands"], queryFn: () => get<Brand[]>("/brands") });
  const subs = useQuery({ queryKey: ["sub-brands", "admin"], queryFn: () => get<AdminSubBrand[]>("/sub-brands") });
  const toggle = useMutation({
    mutationFn: (b: Brand) => api.patch(`/brands/${b.id}/status`, { is_active: !b.is_active }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["brands"] }); qc.invalidateQueries({ queryKey: ["sub-brands"] }); toast.success("Brand updated"); },
    onError: (e: ApiError) => toast.error(e.message),
  });
  const subsOf = (id: string) => subs.data?.filter((s) => s.brand.id === id) ?? [];

  return (
    <>
      <PageHeader title="Brands" description={isSuper ? "Main brands and the admins who run them. Deactivating one stops new check-ins for all its sub-brands." : "The brands you manage."}
        action={isSuper ? <Button onClick={() => setEditing("new")}><Plus className="size-4" />New brand</Button> : undefined} />
      <Card>
        <Table>
          <thead><tr><Th>Brand</Th><Th>Admins</Th><Th>Sub-brands</Th><Th>Check-ins</Th><Th>Status</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
          {brands.isLoading ? <TableSkeleton cols={6} rows={3} /> : (
            <tbody className="divide-y">
              {brands.data?.map((b) => {
                const s = subsOf(b.id);
                return (
                  <tr key={b.id} className="hover:bg-accent/40">
                    <Td><p className="font-medium">{b.name}</p>{b.description && <p className="text-xs text-muted-foreground">{b.description}</p>}</Td>
                    <Td>{b.admins.length ? <div className="flex flex-wrap gap-1.5">{b.admins.map((a) => <span key={a.id} className={`rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground ${a.is_active ? "" : "line-through opacity-60"}`}>{a.full_name}</span>)}</div> : <span className="text-muted-foreground">None</span>}</Td>
                    <Td>{s.length ? <div className="flex flex-wrap gap-1.5">{s.map((x) => <Link key={x.id} to="/sub-brands" className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground hover:brightness-95">{x.name}</Link>)}</div> : <span className="text-muted-foreground">None</span>}</Td>
                    <Td className="tabular-nums">{s.reduce((a, x) => a + x.lead_count, 0)}</Td>
                    <Td><div className="flex items-center gap-3">{isSuper && <Switch checked={b.is_active} label={`${b.is_active ? "Deactivate" : "Activate"} ${b.name}`} onChange={() => toggle.mutate(b)} disabled={toggle.isPending} />}<StatusBadge active={b.is_active} /></div></Td>
                    <Td className="text-right"><Button variant="ghost" size="sm" onClick={() => setEditing(b)}><Pencil className="size-4" />Edit</Button></Td>
                  </tr>
                );
              })}
            </tbody>
          )}
        </Table>
        {brands.data?.length === 0 && <EmptyState title="No brands yet" action={isSuper ? <Button onClick={() => setEditing("new")}>Create a brand</Button> : undefined} text={isSuper ? undefined : "Ask a super admin to assign you to a brand."} />}
      </Card>
      <BrandDialog target={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function BrandDialog({ target, onClose }: { target: Brand | "new" | null; onClose(): void }) {
  const qc = useQueryClient(); const toast = useToast();
  const brand = target && target !== "new" ? target : null;
  const [name, setName] = useState(""); const [desc, setDesc] = useState(""); const [err, setErr] = useState("");
  const [seed, setSeed] = useState<typeof target>(null);
  if (seed !== target) { setSeed(target); setName(brand?.name ?? ""); setDesc(brand?.description ?? ""); setErr(""); }

  const save = useMutation({
    mutationFn: () => brand ? api.patch(`/brands/${brand.id}`, { name, description: desc || null }) : api.post("/brands", { name, description: desc || null }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["brands"] }); toast.success(brand ? "Brand updated" : "Brand created"); onClose(); },
    onError: (e: ApiError) => setErr(e.fields.name ?? e.message),
  });
  return (
    <Dialog open={!!target} onClose={onClose} title={brand ? "Edit brand" : "New brand"}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus error={err} hint="Names are unique, ignoring capitalisation." />
        <Textarea label="Description" value={desc} onChange={(e) => setDesc(e.target.value)} />
        <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending}>Save</Button></div>
      </form>
    </Dialog>
  );
}
