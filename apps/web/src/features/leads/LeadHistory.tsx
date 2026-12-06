import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Building2, CalendarClock, Check, ChevronDown, ChevronUp, ClipboardList, Copy, Download, Eye, Layers, Mail, Phone, Repeat, UserCheck, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge, Button, Card, EmptyState, Combobox, PageHeader, FilterChips, RowActions, FilterPopover, PanelField, Pagination, SearchField, Sheet, Table, useToast, TableSkeleton, Td, Th } from "../../components/ui";
import { get } from "../../lib/api";
import { atLeast } from "../../lib/roles";
import { cn, fmtDateTime, initials } from "../../lib/utils";
import type { AdminSubBrand, Lead, Page, User } from "../../types/api";
import { useAuth } from "../auth/AuthContext";

const PAGE_SIZE = 15;
const EMPTY = { subBrand: "", manager: "", from: "", to: "", visitor: "" };
const VISITOR_OPTIONS = [{ value: "repeat", label: "Repeat visitors" }, { value: "first", label: "First-time visitors" }];

export default function LeadHistory() {
  const { user } = useAuth();
  const canFilterManager = atLeast(user, "sub_brand_admin");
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
  const [draft, setDraft] = useState(EMPTY);
  const [visitor, setVisitor] = useState("");

  // A search sent from the top bar arrives as ?q=...
  useEffect(() => { const v = params.get("q"); if (v !== null) setQ(v); }, [params]);

  // Debounced search-as-you-type
  useEffect(() => { const t = setTimeout(() => { setSearch(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const filters = {
    q: search || undefined, sub_brand_id: subBrand || undefined, assigned_user_id: manager || undefined,
    date_from: from ? `${from}T00:00:00` : undefined,
    // end of the chosen day: backend treats date_to as exclusive, so use next midnight
    date_to: to ? new Date(new Date(`${to}T00:00:00`).getTime() + 864e5).toISOString() : undefined,
    repeat: visitor === "repeat" ? true : visitor === "first" ? false : undefined,
    sort,
  };
  const leads = useQuery({
    queryKey: ["leads", filters, page],
    queryFn: () => get<Page<Lead>>("/leads", { ...filters, page, page_size: PAGE_SIZE }),
    placeholderData: (p) => p,
  });
  const subBrands = useQuery({ queryKey: ["sub-brands", "filter"], queryFn: () => get<AdminSubBrand[]>("/sub-brands") });
  const managers = useQuery({ queryKey: ["users", "manager"], enabled: canFilterManager, queryFn: () => get<User[]>("/users", { role: "manager" }) });

  const active = [search, subBrand, manager, from, to].filter(Boolean).length;
  const clear = () => { setQ(""); setSearch(""); setSubBrand(""); setManager(""); setFrom(""); setTo(""); setPage(1); };
  const exportUrl = `/api/v1/reports/leads/export?${new URLSearchParams(
    Object.entries(filters).filter(([, v]) => v) as [string, string][])}`;
  const [exporting, setExporting] = useState(false);
  const toast = useToast();
  /** Fetch the file first so the button can show progress, then hand it to the browser as a download. */
  const runExport = async () => {
    setExporting(true);
    try {
      const res = await fetch(exportUrl, { credentials: "include" });
      if (!res.ok) throw new Error("Export failed");
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: "check-ins.csv" });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Export ready");
    } catch { toast.error("Couldn't export check-ins. Please try again."); }
    finally { setExporting(false); }
  };
  const cols = isManager ? 7 : 8;

  const dateCls = "min-h-11 w-full rounded-full border border-line bg-ground px-4 text-sm text-ink shadow-xs transition-colors hover:border-field focus:border-brand focus:bg-card focus:outline-none focus:ring-4 focus:ring-brand/12";
  const filterCount = [subBrand, manager, from, to, visitor].filter(Boolean).length;
  const applyFilters = () => { setSubBrand(draft.subBrand); setManager(draft.manager); setFrom(draft.from); setTo(draft.to); setVisitor(draft.visitor); setPage(1); };
  const day = (v: string) => new Date(`${v}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const chips = [
    subBrand && { key: "sb", label: subBrands.data?.find((x) => x.id === subBrand)?.name ?? "Sub-brand", remove: () => { setSubBrand(""); setPage(1); } },
    manager && { key: "mg", label: managers.data?.find((u) => u.id === manager)?.full_name ?? "Manager", remove: () => { setManager(""); setPage(1); } },
    (from || to) && { key: "dt", label: from && to ? `${day(from)} to ${day(to)}` : from ? `From ${day(from)}` : `Until ${day(to)}`, remove: () => { setFrom(""); setTo(""); setPage(1); } },
    visitor && { key: "vt", label: VISITOR_OPTIONS.find((o) => o.value === visitor)?.label ?? "Visitors", remove: () => { setVisitor(""); setPage(1); } },
    search && { key: "q", label: `"${search}"`, remove: () => { setQ(""); setSearch(""); setPage(1); } },
  ].filter(Boolean) as { key: string; label: string; remove: () => void }[];
  const total = leads.data?.total;

  return (
    <>
      <PageHeader title={isManager ? "My check-ins" : "Check-ins"}
        description={total === undefined ? "Search, filter and export check-ins." : `${total.toLocaleString()} ${total === 1 ? "check-in" : "check-ins"}${active ? " match your filters" : " in total"}. Search, filter and export.`}
        action={<Button variant="secondary" loading={exporting} onClick={() => void runExport()}><Download className="size-4" aria-hidden />{exporting ? "Preparing…" : "Export CSV"}</Button>} />

      <Card className="overflow-hidden">
        <div data-tour="leads-toolbar" className="border-b border-line" role="search">
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <SearchField value={q} onChange={setQ} label="Search check-ins" placeholder="Search name, email or phone" />
            <FilterPopover count={filterCount} onOpen={() => setDraft({ subBrand, manager, from, to, visitor })} onApply={applyFilters} onReset={() => setDraft(EMPTY)}
              resetDisabled={!draft.subBrand && !draft.manager && !draft.from && !draft.to && !draft.visitor}>
              <PanelField label="Sub-brand">
                <Combobox ariaLabel="Filter by sub-brand" size="default" className="w-full" value={draft.subBrand} onChange={(v) => setDraft((d) => ({ ...d, subBrand: v }))} allLabel="All sub-brands"
                  options={subBrands.data?.map((x) => ({ value: x.id, label: x.name, group: x.brand.name, display: `${x.name} · ${x.brand.name}` })) ?? []} />
              </PanelField>
              {canFilterManager && (
                <PanelField label="Manager">
                  <Combobox ariaLabel="Filter by manager" size="default" className="w-full" value={draft.manager} onChange={(v) => setDraft((d) => ({ ...d, manager: v }))} allLabel="All managers"
                    options={managers.data?.map((u) => ({ value: u.id, label: u.full_name })) ?? []} />
                </PanelField>
              )}
              <PanelField label="Visitors">
                <Combobox ariaLabel="Filter by visitor type" size="default" className="w-full" value={draft.visitor} onChange={(v) => setDraft((d) => ({ ...d, visitor: v }))} allLabel="All visitors" options={VISITOR_OPTIONS} />
              </PanelField>
              <div className="grid grid-cols-2 gap-3">
                <PanelField label="From"><input type="date" value={draft.from} max={draft.to || undefined} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} className={dateCls} /></PanelField>
                <PanelField label="To"><input type="date" value={draft.to} min={draft.from || undefined} onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))} className={dateCls} /></PanelField>
              </div>
            </FilterPopover>
          </div>
          <FilterChips chips={chips} onClear={clear} />
        </div>

        <Table tour="leads-table" label="Check-ins" min="64rem" busy={leads.isFetching && !leads.isLoading}>
          <thead><tr>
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
                    className="group cursor-pointer"
                    data-flag={l.repeat_count ? "repeat" : undefined}
                    onClick={() => setSelected(l)} onKeyDown={(e) => { if (e.key === "Enter") setSelected(l); }}>
                    <Td><div className="flex items-center gap-3">
                      {l.has_photo ? <img src={`/api/v1/leads/${l.id}/photo`} alt="" loading="lazy" className="size-10 shrink-0 rounded-full object-cover" />
                        : <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint font-display text-sm font-bold text-deep">{initials(l.full_name)}</span>}
                      <div className="min-w-0"><p className="flex items-center gap-2 font-semibold text-ink"><span className="truncate">{l.full_name}</span>{!!l.repeat_count && <RepeatBadge n={l.repeat_count} />}</p>
                        <p className="truncate text-xs text-muted-foreground">{l.email}</p>
                        </div></div></Td>
                    <Td className="tabular-nums">{l.phone}</Td>
                    <Td><p className="font-medium">{l.sub_brand.name}</p><p className="text-xs text-muted-foreground">{l.brand.name}</p></Td>
                    <Td ><span className="inline-flex items-center gap-2">
                      <span className="grid size-6 place-items-center rounded-full bg-ground font-display text-xs font-bold text-muted-foreground ring-1 ring-line ring-inset">{initials(l.assigned_manager.full_name)}</span>
                      {l.assigned_manager.full_name}</span></Td>
                    {!isManager && <Td >{l.registered_by?.full_name ?? <Badge>Public form</Badge>}</Td>}
                    <Td ><span className="rounded-ctl bg-ground px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground tabular-nums ring-1 ring-line ring-inset">{l.id.slice(0, 8).toUpperCase()}</span></Td>
                    <Td ><p className="font-medium tabular-nums">{d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">{d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</p></Td>
                    <Td className="w-16 text-right"><RowActions label={`Actions for ${l.full_name}`} items={[
                      { label: "View details", icon: Eye, onSelect: () => setSelected(l) },
                      { label: "Call", icon: Phone, href: `tel:${l.phone}` },
                      { label: "Email", icon: Mail, href: `mailto:${l.email}` },
                    ]} /></Td>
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

      <LeadSheet lead={selected} items={leads.data?.items ?? []} onSelect={setSelected} onClose={() => setSelected(null)} />
    </>
  );
}

/** Check-in details in a right-hand side panel, with previous/next to step through the current page. */
function LeadSheet({ lead, items, onSelect, onClose }:
  { lead: Lead | null; items: Lead[]; onSelect(l: Lead): void; onClose(): void }) {
  // Keep the last lead mounted while the panel slides out, so the content doesn't vanish mid-animation.
  const [last, setLast] = useState<Lead | null>(null);
  if (lead && lead !== last) setLast(lead);
  const l = lead ?? last;
  const i = l ? items.findIndex((x) => x.id === l.id) : -1;
  const ref = l?.id.slice(0, 8).toUpperCase() ?? "";
  const [copied, setCopied] = useState(false);
  const copy = () => { void navigator.clipboard?.writeText(l!.id); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  const step = (n: number) => { const t = items[i + n]; if (t) onSelect(t); };

  useEffect(() => {
    if (!lead) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,select,[role=combobox]")) return;
      if (e.key === "ArrowDown" || e.key === "j") step(1);
      if (e.key === "ArrowUp" || e.key === "k") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <Sheet open={!!lead} onClose={onClose} title="Check-in details" description={l ? `Reference ${ref}` : undefined}
      header={l && (
        <div className="flex items-center gap-1">
          <span className="text-sm font-semibold text-muted-foreground">Check-in details</span>
          {i >= 0 && <span className="ml-2 text-xs text-muted-foreground tabular-nums">{i + 1} of {items.length}</span>}
        </div>
      )}
      footer={l && (
        <div className="flex flex-wrap items-center gap-2">
          <a href={`tel:${l.phone}`} className="btn btn-primary flex-1"><Phone className="size-4" />Call</a>
          <a href={`mailto:${l.email}`} className="btn btn-secondary flex-1"><Mail className="size-4" />Email</a>
          <button type="button" disabled={i <= 0} onClick={() => step(-1)} aria-label="Previous check-in" className="btn btn-secondary size-11 min-h-0 p-0"><ChevronUp className="size-4" /></button>
          <button type="button" disabled={i < 0 || i >= items.length - 1} onClick={() => step(1)} aria-label="Next check-in" className="btn btn-secondary size-11 min-h-0 p-0"><ChevronDown className="size-4" /></button>
        </div>
      )}>
      {l && (
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            {l.has_photo
              ? <img src={`/api/v1/leads/${l.id}/photo`} alt={`Photo of ${l.full_name}`} className="size-20 shrink-0 rounded-2xl object-cover ring-1 ring-line" />
              : <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-tint font-display text-2xl font-extrabold text-deep">{initials(l.full_name)}</span>}
            <div className="min-w-0">
              <h2 className="break-words text-xl">{l.full_name}</h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground"><CalendarClock className="size-4 shrink-0" aria-hidden />{fmtDateTime(l.created_at)}</p>
              <button type="button" onClick={copy} title="Copy full reference"
                className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-ctl bg-ground px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground tabular-nums ring-1 ring-line transition-colors ring-inset hover:text-ink">
                {ref}{copied ? <Check className="size-3.5 text-success" aria-label="Copied" /> : <Copy className="size-3.5" aria-hidden />}
              </button>
            </div>
          </div>

          {!!l.repeat_count && <RepeatNotice lead={l} />}

          <Section title="Contact">
            <D k="Email" icon={Mail}><a className="link break-all" href={`mailto:${l.email}`}>{l.email}</a></D>
            <D k="Phone" icon={Phone}><a className="link tabular-nums" href={`tel:${l.phone}`}>{l.phone}</a></D>
          </Section>

          <Section title="Visit">
            <div className="px-4 py-3"><p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Reason for visit</p>
              <p className={cn("mt-1 text-sm", !l.reason && "text-muted-foreground")}>{l.reason || "No reason given."}</p></div>
          </Section>

          <Section title="Routing">
            <D k="Brand" icon={Building2}>{l.brand.name}</D>
            <D k="Sub-brand" icon={Layers}>{l.sub_brand.name}</D>
            <D k="Assigned to" icon={UserCheck}>{l.assigned_manager.full_name}</D>
            <D k="Registered by" icon={ClipboardList}>{l.registered_by?.full_name ?? <Badge>Public form</Badge>}</D>
          </Section>

          <p className="text-xs text-muted-foreground">Assignment is fixed at check-in and doesn't change if the sub-brand is reassigned later.</p>
        </div>
      )}
    </Sheet>
  );
}

/** Amber "visited before" tag shown wherever a check-in appears. */
export const RepeatBadge = ({ n }: { n: number }) => (
  <span title={`${n} earlier ${n === 1 ? "visit" : "visits"} by the same person (same phone or email) at this sub-brand`}
    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber/25 px-2 py-0.5 text-xs font-semibold text-warning ring-1 ring-amber/50 ring-inset">
    <Repeat className="size-3.5" aria-hidden />Repeat {n > 1 ? `×${n + 1}` : "visit"}
  </span>
);

/** Banner + earlier visits for a returning visitor. Matches on phone, then filters out this check-in. */
function RepeatNotice({ lead }: { lead: Lead }) {
  const earlier = useQuery({
    queryKey: ["leads", "earlier", lead.id],
    queryFn: () => get<Page<Lead>>("/leads", { q: lead.phone, sub_brand_id: lead.sub_brand.id, page_size: 8 }),
  });
  const rows = earlier.data?.items.filter((x) => x.id !== lead.id && x.created_at < lead.created_at) ?? [];
  const n = lead.repeat_count ?? 0;
  return (
    <section aria-label="Repeat visitor" className="rounded-xl border border-amber/60 bg-amber/15 p-4 text-sm">
      <p className="flex items-center gap-2 font-semibold text-warning"><Repeat className="size-4" aria-hidden />Repeat visitor: visit {n + 1}</p>
      <p className="mt-1 text-muted-foreground">
        {lead.full_name} has checked in to {lead.sub_brand.name} {n} earlier {n === 1 ? "time" : "times"}{lead.last_visit_at ? `, most recently ${fmtDateTime(lead.last_visit_at)}` : ""}.
        Matched by phone or email.
      </p>
      {rows.length > 0 && (
        <ul className="mt-3 divide-y divide-amber/40 rounded-lg bg-card/70 ring-1 ring-amber/40 ring-inset">
          {rows.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0 truncate">{x.reason || "No reason given"}</span>
              <time className="shrink-0 text-xs text-muted-foreground tabular-nums" dateTime={x.created_at}>{fmtDateTime(x.created_at)}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section aria-label={title}>
    <h3 className="mb-2 text-xs font-semibold tracking-[0.08em] text-field uppercase">{title}</h3>
    <dl className="divide-y divide-line rounded-xl border border-line bg-card text-sm">{children}</dl>
  </section>
);

const D = ({ k, icon: Icon, children }: { k: string; icon: LucideIcon; children: React.ReactNode }) =>
  <div className="flex items-center justify-between gap-4 px-4 py-3">
    <dt className="flex items-center gap-2 text-muted-foreground"><Icon className="size-4 shrink-0" aria-hidden />{k}</dt>
    <dd className="min-w-0 text-right font-medium">{children}</dd>
  </div>;
