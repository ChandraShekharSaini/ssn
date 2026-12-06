import { useQuery } from "@tanstack/react-query";
import { CalendarDays, CalendarRange, Sun } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, CardHeader, EmptyState, PageHeader, Skeleton, StatCard } from "../../components/ui";
import { get } from "../../lib/api";
import { atLeast } from "../../lib/roles";
import { fmtDateTime, isoDay } from "../../lib/utils";
import type { CountBy, Dashboard as DashboardData, Role } from "../../types/api";
import { useAuth } from "../auth/AuthContext";
import { RankedBars, TrendChart } from "./charts";

const RANGES = [7, 30, 90] as const;
const SCOPE_NOTE: Record<Role, string> = {
  super_admin: "Here's how every brand is doing.",
  admin: "Check-ins across the brands you manage.",
  manager: "Check-ins for the sub-brands you manage.",
  receptionist: "Check-ins for your sub-brand.",
};
type Tab = "brand" | "sub_brand" | "manager";

export default function Dashboard() {
  const { user } = useAuth();
  const [days, setDays] = useState<number>(30);
  const [tab, setTab] = useState<Tab>("sub_brand");

  const to = new Date(); const from = new Date(); from.setDate(to.getDate() - (days - 1));
  const q = useQuery({
    queryKey: ["dashboard", days, isoDay(to)],
    queryFn: () => get<DashboardData>("/dashboard/summary", { date_from: isoDay(from), date_to: isoDay(to) }),
    placeholderData: (p) => p,
  });
  const d = q.data;

  const tabs: { id: Tab; label: string; rows?: CountBy[] }[] = [
    { id: "brand", label: "Brand", rows: d?.by_brand },
    { id: "sub_brand", label: "Sub-brand", rows: d?.by_sub_brand },
    ...(atLeast(user, "admin") ? [{ id: "manager" as const, label: "Manager", rows: d?.by_manager }] : []),
  ];
  const active = tabs.find((t) => t.id === tab) ?? tabs[0];

  return (
    <>
      <PageHeader title={`Hello, ${user?.full_name.split(" ")[0]}`}
        description={SCOPE_NOTE[user?.role ?? "super_admin"]}
        action={
          <div className="inline-flex rounded-lg border bg-card p-0.5 shadow-xs" role="group" aria-label="Date range">
            {RANGES.map((n) => (
              <button key={n} onClick={() => setDays(n)} aria-pressed={days === n}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${days === n ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{n} days</button>
            ))}
          </div>
        } />

      {q.isError ? (
        <Card><EmptyState title="Couldn't load the dashboard" text={(q.error as Error).message} action={<Button onClick={() => q.refetch()}>Retry</Button>} /></Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard loading={!d} label="Today" value={d?.leads_today} icon={Sun} />
            <StatCard loading={!d} label="This week" value={d?.leads_this_week} icon={CalendarDays} />
            <StatCard loading={!d} label="This month" value={d?.leads_this_month} icon={CalendarRange} />
          </div>

          <Card>
            <CardHeader title="Check-ins" description={d ? `${d.range_leads} in the last ${days} days` : undefined} />
            <div className="p-5">{d ? <TrendChart data={d.daily} /> : <Skeleton className="h-56 w-full" />}</div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Breakdown" action={
                <div className="inline-flex rounded-lg bg-muted p-0.5" role="tablist">
                  {tabs.map((t) => (
                    <button key={t.id} role="tab" aria-selected={active.id === t.id} onClick={() => setTab(t.id)}
                      className={`rounded-md px-3 py-1 text-sm font-medium transition ${active.id === t.id ? "bg-card shadow-xs" : "text-muted-foreground hover:text-foreground"}`}>{t.label}</button>
                  ))}
                </div>} />
              {d ? <RankedBars rows={active.rows ?? []} /> : <div className="p-5"><Skeleton className="h-32" /></div>}
            </Card>

            <Card>
              <CardHeader title="Recent" action={<Link to="/check-ins" className="text-sm font-medium text-primary hover:underline">View all</Link>} />
              {!d ? <div className="p-5"><Skeleton className="h-32" /></div> : d.recent.length === 0 ? <EmptyState title="No check-ins yet" /> : (
                <ul className="divide-y">
                  {d.recent.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                      <div className="min-w-0"><p className="truncate font-medium">{l.full_name}</p>
                        <p className="truncate text-xs text-muted-foreground">{l.sub_brand.name} → {l.assigned_manager.full_name}</p></div>
                      <time className="shrink-0 text-xs text-muted-foreground" dateTime={l.created_at}>{fmtDateTime(l.created_at)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
