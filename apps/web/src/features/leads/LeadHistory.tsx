import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronRight, Download, Mail, Phone, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge, Button, Card, Dialog, EmptyState, Combobox, PageHeader, Pagination, Popover, PopoverContent, PopoverTrigger, Table, TableSkeleton, Td, Th } from "../../components/ui";
import { get } from "../../lib/api";
import { atLeast } from "../../lib/roles";
import { cn, fmtDateTime, initials } from "../../lib/utils";
import type { AdminSubBrand, Lead, Page, User } from "../../types/api";
import { useAuth } from "../auth/AuthContext";

const PAGE_SIZE = 15;
const EMPTY = { subBrand: "", manager: "", from: "", to: "" };

export default function LeadHistory() {
  const { user } = useAuth();
  const isAdmin = atLeast(user, "admin");
  const isManager = user?.role === "manager";
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [subBrand, setSubBrand] = useState("");
  const [manager, setManager] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Lead | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY);

  // A search sent from the top bar arrives as ?q=...
  useEffect(() => { const v = params.get("q"); if (v !== null) setQ(v); }, [params]);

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

  const dateCls = "min-h-11 w-full rounded-xl border border-line bg-ground px-3 text-sm text-ink shadow-xs transition-colors hover:border-field focus:border-brand focus:bg-card focus:outline-none focus:ring-4 focus:ring-brand/12";
  const filterCount = [subBrand, manager, from, to].filter(Boolean).length;
  const openPanel = (o: boolean) => { if (o) setDraft({ subBrand, manager, from, to }); setPanelOpen(o); };
  const applyFilters = () => { setSubBrand(draft.subBrand); setManager(draft.manager); setFrom(draft.from); setTo(draft.to); setPage(1); setPanelOpen(false); };
  const day = (v: string) => new Date(`${v}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const chips = [
    subBrand && { key: "sb", label: subBrands.data?.find((x) => x.id === subBrand)?.name ?? "Sub-brand", remove: () => { setSubBrand(""); setPage(1); } },
    manager && { key: "mg", label: managers.data?.find((u) => u.id === manager)?.full_name ?? "Manager", remove: () => { setManager(""); setPage(1); } },
    (from || to) && { key: "dt", label: from && to ? `${day(from)} to ${day(to)}` : from ? `From ${day(from)}` : `Until ${day(to)}`, remove: () => { setFrom(""); setTo(""); setPage(1); } },
    search && { key: "q", label: `"${search}"`, remove: () => { setQ(""); setSearch(""); setPage(1); } },
  ].filter(Boolean) as { key: string; label: string; remove: () => void }[];
  const total = leads.data?.total;

  return (
    <>
      <PageHeader title={isManager ? "My check-ins" : "Check-ins"}
        description={total === undefined ? "Search, filter and export check-ins." : `${total.toLocaleString()} ${total === 1 ? "check-in" : "check-ins"}${active ? " match your filters" : " in total"}. Search, filter and export.`}
        action={<a href={exportUrl} className="btn btn-secondary"><Download className="size-4" />Export CSV</a>} />

      <Card className="overflow-hidden">
        {/* Toolbar: search + one Filters button that holds every other filter */}
        <div className="border-b border-line" role="search">
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="group flex min-h-11 flex-1 items-center gap-3 rounded-xl border border-line bg-ground px-4 shadow-xs transition-all duration-150 hover:border-field focus-within:border-brand focus-within:bg-card focus-within:ring-4 focus-within:ring-brand/12">
              <Search className="size-4.5 shrink-0 text-muted-foreground group-focus-within:text-brand" aria-hidden />
              <input aria-label="Search check-ins" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or phone"
                className="min-w-0 flex-1 bg-transparent outline-none! placeholder:text-muted-foreground/70" />
              {q && <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-line/60 hover:text-ink"><X className="size-4" aria-hidden /></button>}
            </div>

            <Popover open={panelOpen} onOpenChange={openPanel}>
              <PopoverTrigger asChild>
                <button type="button" aria-label={filterCount ? `Filters, ${filterCount} applied` : "Filters"}
                  className={cn("inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold shadow-xs transition-colors",
                    panelOpen || filterCount ? "border-blush bg-tint text-deep" : "border-line bg-card text-ink hover:border-field")}>
                  <SlidersHorizontal className="size-4.5" aria-hidden />Filters
                  {filterCount > 0 && <span className="grid size-5 place-items-center rounded-full bg-brand text-xs font-bold text-white tabular-nums">{filterCount}</span>}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" sideOffset={8} className="w-[min(24rem,calc(100vw-2rem))] shadow-xl">
                <form onSubmit={(e) => { e.preventDefault(); applyFilters(); }}>
                  <div className="flex items-center justify-between border-b border-line px-4 py-3">
                    <h2 className="text-base">Filter check-ins</h2>
                    <button type="button" onClick={() => setDraft(EMPTY)} disabled={!draft.subBrand && !draft.manager && !draft.from && !draft.to}
                      className="text-sm font-medium text-brand hover:underline disabled:pointer-events-none disabled:opacity-40">Reset</button>
                  </div>
                  <div className="space-y-4 p-4">
                    <PanelField label="Sub-brand">
                      <Combobox ariaLabel="Filter by sub-brand" size="default" className="w-full" value={draft.subBrand} onChange={(v) => setDraft((d) => ({ ...d, subBrand: v }))} allLabel="All sub-brands"
                        options={subBrands.data?.map((x) => ({ value: x.id, label: x.name, group: x.brand.name, display: `${x.name} · ${x.brand.name}` })) ?? []} />
                    </PanelField>
                    {isAdmin && (
                      <PanelField label="Manager">
                        <Combobox ariaLabel="Filter by manager" size="default" className="w-full" value={draft.manager} onChange={(v) => setDraft((d) => ({ ...d, manager: v }))} allLabel="All managers"
                          options={managers.data?.map((u) => ({ value: u.id, label: u.full_name })) ?? []} />
                      </PanelField>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                      <PanelField label="From">
                        <input type="date" value={draft.from} max={draft.to || undefined} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} className={dateCls} />
                      </PanelField>
                      <PanelField label="To">
                        <input type="date" value={draft.to} min={draft.from || undefined} onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))} className={dateCls} />
                      </PanelField>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 border-t border-line p-4">
                    <Button type="button" variant="ghost" size="sm" onClick={() => setPanelOpen(false)}>Cancel</Button>
                    <Button type="submit" size="sm">Apply filters</Button>
                  </div>
                </form>
              </PopoverContent>
            </Popover>
          </div>

          {chips.length > 0 && (
            <ul className="flex flex-wrap items-center gap-2 px-4 pb-4" aria-label="Applied filters">
              {chips.map((c) => (
                <li key={c.key}>
                  <button type="button" onClick={c.remove} aria-label={`Remove filter ${c.label}`}
                    className="inline-flex min-h-8 items-center gap-2 rounded-full border border-blush bg-tint pl-3 pr-2 text-sm font-medium text-deep transition-colors hover:bg-blush/50">
                    {c.label}<X className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
              <li><button type="button" onClick={clear} className="min-h-8 px-2 text-sm font-medium text-muted-foreground hover:text-ink hover:underline">Clear all</button></li>
            </ul>
          )}
        </div>

        <Table label="Check-ins" min="64rem">
          <thead><tr className="bg-ground/60">
            <Th>Visitor</Th>
            <Th>Phone</Th>
            <Th>Sub-brand</Th>
            <Th>Assigned to</Th>
            {!isManager && <Th>Registered by</Th>}
            <Th>Reference</Th>
            <Th aria-sort={sort === "desc" ? "descending" : "ascending"}>
              <button className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-ink" onClick={() => setSort(sort === "desc" ? "asc" : "desc")}
                aria-label={`Sort by date, currently ${sort === "desc" ? "newest" : "oldest"} first`}>
                Date{sort === "desc" ? <ArrowDown className="size-3.5 text-brand" aria-hidden /> : <ArrowUp className="size-3.5 text-brand" aria-hidden />}
              </button>
            </Th>
            <Th><span className="sr-only">Actions</span></Th>
          </tr></thead>
          {leads.isLoading ? <TableSkeleton cols={cols} /> : (
            <tbody>
              {leads.data?.items.map((l) => {
                const d = new Date(l.created_at);
                return (
                  <tr key={l.id} tabIndex={0} aria-label={`View check-in for ${l.full_name}`}
                    className="group cursor-pointer border-b-2 border-dotted border-muted-foreground/30 transition-colors last:border-b-0 hover:bg-tint/50 focus-visible:bg-tint/50 focus-visible:-outline-offset-2"
                    onClick={() => setSelected(l)} onKeyDown={(e) => { if (e.key === "Enter") setSelected(l); }}>
                    <Td><div className="flex items-center gap-3">
                      {l.has_photo ? <img src={`/api/v1/leads/${l.id}/photo`} alt="" loading="lazy" className="size-10 shrink-0 rounded-full object-cover" />
                        : <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint font-display text-sm font-bold text-deep">{initials(l.full_name)}</span>}
                      <div className="min-w-0"><p className="truncate font-semibold text-ink">{l.full_name}</p>
                        <p className="truncate text-xs text-muted-foreground">{l.email}</p>
                        </div></div></Td>
                    <Td className="tabular-nums">{l.phone}</Td>
                    <Td><p className="font-medium">{l.sub_brand.name}</p><p className="text-xs text-muted-foreground">{l.brand.name}</p></Td>
                    <Td ><span className="inline-flex items-center gap-2">
                      <span className="grid size-6 place-items-center rounded-full bg-ground font-display text-[0.6875rem] font-bold text-muted-foreground ring-1 ring-line ring-inset">{initials(l.assigned_manager.full_name)}</span>
                      {l.assigned_manager.full_name}</span></Td>
                    {!isManager && <Td >{l.registered_by?.full_name ?? <Badge>Public form</Badge>}</Td>}
                    <Td ><span className="rounded-ctl bg-ground px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground tabular-nums ring-1 ring-line ring-inset">{l.id.slice(0, 8).toUpperCase()}</span></Td>
                    <Td ><p className="font-medium tabular-nums">{d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">{d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</p></Td>
                    <Td className="w-10 text-right"><ChevronRight className="ml-auto size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand" aria-hidden /></Td>
                  </tr>
                );
              })}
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
                : <span className="grid size-12 place-items-center rounded-full bg-tint font-display font-bold text-deep">{initials(selected.full_name)}</span>}
              <div><p className="text-lg font-semibold">{selected.full_name}</p><p className="text-sm text-muted-foreground">{fmtDateTime(selected.created_at)}</p></div>
            </div>
            <dl className="divide-y rounded-xl border text-sm">
              <D k="Email"><a className="inline-flex items-center gap-2 text-primary hover:underline" href={`mailto:${selected.email}`}><Mail className="size-3.5" />{selected.email}</a></D>
              <D k="Phone"><a className="inline-flex items-center gap-2 text-primary hover:underline" href={`tel:${selected.phone}`}><Phone className="size-3.5" />{selected.phone}</a></D>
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

const PanelField = ({ label, children }: { label: string; children: React.ReactNode }) =>
  <label className="block space-y-2"><span className="text-sm font-medium text-ink">{label}</span>{children}</label>;
