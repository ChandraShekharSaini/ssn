import { useQuery } from "@tanstack/react-query";
import { ArrowDownUp, Download, Mail, Phone, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Card, Dialog, EmptyState, Combobox, PageHeader, Pagination, Table, TableSkeleton, Td, Th } from "../../components/ui";
import { get } from "../../lib/api";
import { atLeast } from "../../lib/roles";
import { fmtDateTime, initials } from "../../lib/utils";
import type { AdminSubBrand, Lead, Page, User } from "../../types/api";
import { useAuth } from "../auth/AuthContext";

const PAGE_SIZE = 15;

export default function LeadHistory() {
  const { user } = useAuth();
  const isAdmin = atLeast(user, "admin");
  const isManager = user?.role === "manager";
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [subBrand, setSubBrand] = useState("");
  const [manager, setManager] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Lead | null>(null);

  // Debounced search-as-you-type
  useEffect(() => { const t = setTimeout(() => { setSearch(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const filters = {
    q: search || undefined, sub_brand_id: subBrand || undefined, assigned_user_id: manager || undefined,
    date_from: from ? `${from}T00:00:00` : undefined,
    // end of the chosen day: backend treats date_to as exclusive, so use next midnight
    date_to: to ? new Date(new Date(`${to}T00:00:00`).getTime() + 864e5).toISOString() : undefined,
    sort,
  };
  const leads = useQuery({
    queryKey: ["leads", filters, page],
    queryFn: () => get<Page<Lead>>("/leads", { ...filters, page, page_size: PAGE_SIZE }),
    placeholderData: (p) => p,
  });
  const subBrands = useQuery({ queryKey: ["sub-brands", "filter"], queryFn: () => get<AdminSubBrand[]>("/sub-brands") });
  const managers = useQuery({ queryKey: ["users", "manager"], enabled: isAdmin, queryFn: () => get<User[]>("/users", { role: "manager" }) });

  const active = [search, subBrand, manager, from, to].filter(Boolean).length;
  const clear = () => { setQ(""); setSearch(""); setSubBrand(""); setManager(""); setFrom(""); setTo(""); setPage(1); };
  const exportUrl = `/api/v1/reports/leads/export?${new URLSearchParams(
    Object.entries(filters).filter(([, v]) => v) as [string, string][])}`;
  const cols = isManager ? 7 : 8;

  return (
    <>
      <PageHeader title={isManager ? "My check-ins" : "Check-ins"} description="Search, filter and export check-ins."
        action={<a href={exportUrl} className="inline-flex h-10 items-center gap-2 rounded-lg border border-input bg-card px-4 text-sm font-medium shadow-xs hover:bg-accent"><Download className="size-4" />Export CSV</a>} />

      <Card>
        <div className="space-y-3 border-b p-4" role="search">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input aria-label="Search check-ins" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or phone"
              className="h-10 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-sm shadow-xs placeholder:text-muted-foreground/70" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Combobox ariaLabel="Filter by sub-brand" value={subBrand} onChange={(v) => { setSubBrand(v); setPage(1); }} allLabel="All sub-brands"
              options={subBrands.data?.map((s) => ({ value: s.id, label: s.name, group: s.brand.name, display: `${s.name} · ${s.brand.name}` })) ?? []} />
            {isAdmin && (
              <Combobox ariaLabel="Filter by manager" value={manager} onChange={(v) => { setManager(v); setPage(1); }} allLabel="All managers"
                options={managers.data?.map((u) => ({ value: u.id, label: u.full_name })) ?? []} />
            )}
            <div className="flex h-9 items-center rounded-lg border border-input bg-card pl-2.5 pr-1 shadow-xs">
              <input type="date" aria-label="From date" value={from} max={to || undefined}
                onChange={(e) => { setFrom(e.target.value); setPage(1); }}
                className="h-9 w-[126px] border-0 bg-transparent p-0 text-sm text-foreground focus:outline-none" />
              <span className="px-1 text-muted-foreground" aria-hidden>–</span>
              <input type="date" aria-label="To date" value={to} min={from || undefined}
                onChange={(e) => { setTo(e.target.value); setPage(1); }}
                className="h-9 w-[126px] border-0 bg-transparent p-0 text-sm text-foreground focus:outline-none" />
            </div>
            {active > 0 && <Button variant="ghost" size="sm" onClick={clear}><X className="size-4" />Clear ({active})</Button>}
          </div>
        </div>

        <Table>
          <thead><tr>
            <Th>Visitor</Th><Th>Phone</Th><Th>Sub-brand</Th><Th>Assigned to</Th>
            {!isManager && <Th>Registered by</Th>}<Th>Reference</Th>
            <Th><button className="inline-flex items-center gap-1 uppercase" onClick={() => setSort(sort === "desc" ? "asc" : "desc")} aria-label={`Sort by date, currently ${sort === "desc" ? "newest" : "oldest"} first`}>Date<ArrowDownUp className="size-3" /></button></Th>
            <Th><span className="sr-only">Actions</span></Th>
          </tr></thead>
          {leads.isLoading ? <TableSkeleton cols={cols + 1} /> : (
            <tbody className="divide-y">
              {leads.data?.items.map((l) => (
                <tr key={l.id} className="cursor-pointer hover:bg-accent/50" onClick={() => setSelected(l)}>
                  <Td><div className="flex items-center gap-3">
                    {l.has_photo ? <img src={`/api/v1/leads/${l.id}/photo`} alt="" loading="lazy" className="size-9 rounded-full object-cover" />
                      : <span className="grid size-9 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">{initials(l.full_name)}</span>}
                    <div><p className="font-medium">{l.full_name}</p><p className="text-xs text-muted-foreground">{l.email}</p></div></div></Td>
                  <Td className="tabular-nums">{l.phone}</Td>
                  <Td><p>{l.sub_brand.name}</p><p className="text-xs text-muted-foreground">{l.brand.name}</p></Td>
                  <Td>{l.assigned_manager.full_name}</Td>
                  {!isManager && <Td className="text-muted-foreground">{l.registered_by?.full_name ?? "Public form"}</Td>}
                  <Td className="font-mono text-xs text-muted-foreground">{l.id.slice(0, 8).toUpperCase()}</Td>
                  <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(l.created_at)}</Td>
                  <Td><Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setSelected(l); }}>View</Button></Td>
                </tr>
              ))}
            </tbody>
          )}
        </Table>
        {leads.isError && <EmptyState title="Couldn't load check-ins" text={(leads.error as Error).message} action={<Button onClick={() => leads.refetch()}>Retry</Button>} />}
        {leads.data?.items.length === 0 && <EmptyState title="No check-ins found" text={active ? "Try changing or clearing your filters." : "Check-ins will appear here once visitors check in."} action={active ? <Button variant="outline" onClick={clear}>Clear filters</Button> : undefined} />}
        <Pagination page={page} pageSize={PAGE_SIZE} total={leads.data?.total ?? 0} onPage={setPage} />
      </Card>

      <Dialog open={!!selected} onClose={() => setSelected(null)} title="Check-in details" description={selected ? `Reference ${selected.id.slice(0, 8).toUpperCase()}` : undefined}>
        {selected && (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              {selected.has_photo
                ? <img src={`/api/v1/leads/${selected.id}/photo`} alt={`Photo of ${selected.full_name}`} className="size-16 rounded-full object-cover" />
                : <span className="grid size-12 place-items-center rounded-full bg-primary font-semibold text-primary-foreground">{initials(selected.full_name)}</span>}
              <div><p className="text-lg font-semibold">{selected.full_name}</p><p className="text-sm text-muted-foreground">{fmtDateTime(selected.created_at)}</p></div>
            </div>
            <dl className="divide-y rounded-lg border text-sm">
              <D k="Email"><a className="inline-flex items-center gap-1.5 text-primary hover:underline" href={`mailto:${selected.email}`}><Mail className="size-3.5" />{selected.email}</a></D>
              <D k="Phone"><a className="inline-flex items-center gap-1.5 text-primary hover:underline" href={`tel:${selected.phone}`}><Phone className="size-3.5" />{selected.phone}</a></D>
              <D k="Reason for visit">{selected.reason || "—"}</D>
              <D k="Brand">{selected.brand.name}</D>
              <D k="Sub-brand">{selected.sub_brand.name}</D>
              <D k="Assigned to">{selected.assigned_manager.full_name}</D>
              <D k="Registered by">{selected.registered_by?.full_name ?? "Public form"}</D>
            </dl>
            <p className="text-xs text-muted-foreground">Assignment is fixed at check-in and doesn't change if the sub-brand is reassigned later.</p>
          </div>
        )}
      </Dialog>
    </>
  );
}

const D = ({ k, children }: { k: string; children: React.ReactNode }) =>
  <div className="flex items-center justify-between gap-4 px-4 py-3"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{children}</dd></div>;
