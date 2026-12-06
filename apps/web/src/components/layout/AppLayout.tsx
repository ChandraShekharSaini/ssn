import type { LucideIcon } from "lucide-react";
import { Building2, ChevronDown, ClipboardList, Download, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Plus, ScrollText, Search, Share, ShieldCheck, Smartphone, UserCircle, Layers, Users, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../features/auth/AuthContext";
import { type BeforeInstallPromptEvent, isIos, isStandalone } from "../../lib/pwa";
import { ROLE_LABEL, atLeast } from "../../lib/roles";
import { cn, initials } from "../../lib/utils";
import type { Role } from "../../types/api";
import { Button, Popover, PopoverContent, PopoverTrigger, ThemeToggle } from "../ui";
import { Logo } from "./Logo";

type NavItem = { to: string; label: string; icon: LucideIcon; min: Role };
// `min` = lowest role that sees the entry; higher roles see it too. Empty groups are hidden.
const GROUPS: { id: string; label: string; items: NavItem[] }[] = [
  { id: "workspace", label: "Workspace", items: [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, min: "receptionist" },
    { to: "/check-ins", label: "Check-ins", icon: ClipboardList, min: "receptionist" },
  ] },
  { id: "manage", label: "Manage", items: [
    { to: "/brands", label: "Brands", icon: Building2, min: "admin" },
    { to: "/sub-brands", label: "Sub-brands", icon: Layers, min: "manager" },
    { to: "/team", label: "Team", icon: Users, min: "manager" },
  ] },
  { id: "insights", label: "Insights", items: [
    { to: "/audit", label: "Audit logs", icon: ScrollText, min: "admin" },
  ] },
];

const COLLAPSE_KEY = "sidebar-collapsed";
const CLOSED_KEY = "sidebar-closed-groups";

const readClosed = (): string[] => { try { return JSON.parse(localStorage.getItem(CLOSED_KEY) ?? "[]"); } catch { return []; } };

/** Captures the browser's install prompt so the sidebar can offer "Install app" any time. */
function useInstall() {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() => isStandalone());
  useEffect(() => {
    const onBip = (e: Event) => setEvt(e as BeforeInstallPromptEvent);
    const onDone = () => { setInstalled(true); setEvt(null); };
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onDone);
    return () => { window.removeEventListener("beforeinstallprompt", onBip); window.removeEventListener("appinstalled", onDone); };
  }, []);
  const ios = isIos();
  return { available: !installed && (!!evt || ios), ios, install: async () => { if (!evt) return; await evt.prompt(); await evt.userChoice; setEvt(null); } };
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === "1");
  const [closed, setClosed] = useState<string[]>(readClosed);
  const [term, setTerm] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const app = useInstall();

  const groups = GROUPS
    .map((g) => ({
      ...g,
      items: g.items.filter((n) => atLeast(user, n.min))
        .map((n) => (n.to === "/check-ins" && user?.role === "manager" ? { ...n, label: "My check-ins" } : n)),
    }))
    .filter((g) => g.items.length > 0);

  const toggleCollapsed = () => setCollapsed((c) => { localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1"); return !c; });
  const toggleGroup = (id: string) => setClosed((c) => {
    const next = c.includes(id) ? c.filter((x) => x !== id) : [...c, id];
    localStorage.setItem(CLOSED_KEY, JSON.stringify(next));
    return next;
  });

  // Mobile drawer: Escape closes, page behind does not scroll, route change closes.
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open]);

  // "/" jumps to search from anywhere that is not a text field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || t?.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const v = term.trim();
    nav(v ? `/check-ins?q=${encodeURIComponent(v)}` : "/check-ins");
    searchRef.current?.blur();
  };

  /** `rail` = icon-only desktop state. The drawer is always full width. */
  const renderSidebar = (rail: boolean) => (
    <div className="flex h-full flex-col bg-card text-ink">
      <div className={cn("flex h-16 shrink-0 items-center", rail ? "justify-center" : "justify-between pl-4 pr-3")}>
        <Link to="/dashboard" aria-label="SSA India, dashboard"><Logo compact={rail} /></Link>
        {!rail && (
          <button onClick={toggleCollapsed} aria-label="Collapse sidebar" aria-expanded
            className="hidden size-10 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-ground hover:text-ink lg:grid">
            <PanelLeftClose className="size-5" aria-hidden />
          </button>
        )}
      </div>

      <nav aria-label="Main" className="flex-1 space-y-4 overflow-y-auto px-3 py-2">
        {rail && (
          <button onClick={toggleCollapsed} aria-label="Expand sidebar" aria-expanded={false}
            className="mx-auto hidden size-10 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-ground hover:text-ink lg:grid">
            <PanelLeftOpen className="size-5" aria-hidden />
          </button>
        )}
        {user?.role !== "manager" && (
          <Link to="/check-in" title={rail ? "New check-in" : undefined} aria-label="New check-in"
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand text-sm font-semibold text-white shadow-sm transition-[filter,transform] hover:brightness-110 active:scale-[0.98]">
            <Plus className="size-5" strokeWidth={2.5} aria-hidden />{!rail && "New check-in"}
          </Link>
        )}
        {groups.map((g) => {
          const isClosed = !rail && closed.includes(g.id);
          return (
            <div key={g.id}>
              {rail ? <div className="mx-3 mb-2 h-px bg-line" aria-hidden /> : (
                <button type="button" onClick={() => toggleGroup(g.id)} aria-expanded={!isClosed} aria-controls={`grp-${g.id}`}
                  className="mb-1 flex min-h-9 w-full items-center justify-between rounded-lg px-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase transition-colors hover:text-ink">
                  {g.label}<ChevronDown className={cn("size-4 transition-transform duration-200", isClosed && "-rotate-90")} aria-hidden />
                </button>
              )}
              {!isClosed && (
                <ul id={`grp-${g.id}`} className="space-y-1">
                  {g.items.map(({ to, label, icon: Icon }) => (
                    <li key={to}>
                      <NavLink to={to} title={rail ? label : undefined} aria-label={rail ? label : undefined}
                        className={({ isActive }) => cn("flex min-h-11 items-center rounded-xl border text-sm font-medium transition-colors",
                          rail ? "justify-center" : "gap-3 px-3",
                          isActive ? "border-brand bg-tint font-semibold text-deep" : "border-transparent text-muted-foreground hover:bg-ground hover:text-ink")}>
                        {({ isActive }) => (<>
                          <Icon className={cn("size-5 shrink-0", isActive && "text-brand")} strokeWidth={isActive ? 2.25 : 2} aria-hidden />
                          {!rail && <span className="flex-1 truncate">{label}</span>}
                          {!rail && isActive && <span className="size-2 rounded-full bg-brand" aria-hidden />}
                        </>)}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-line p-3">
        {app.available && !rail && (
          <div className="space-y-3 rounded-2xl border border-line bg-ground p-3">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint text-brand"><Smartphone className="size-5" aria-hidden /></span>
              <div className="min-w-0 text-sm leading-snug">
                <p className="font-semibold">Get the app</p>
                <p className="text-xs text-muted-foreground">{app.ios ? "Tap Share, then Add to Home Screen." : "Opens from your home screen, works offline."}</p>
              </div>
            </div>
            {app.ios ? (
              <p className="flex items-center justify-center gap-2 rounded-xl border border-line bg-card py-2 text-xs font-medium text-muted-foreground"><Share className="size-4" aria-hidden />Share, Add to Home Screen</p>
            ) : (
              <Button variant="outline" size="sm" className="w-full" onClick={() => void app.install()}><Download className="size-4" aria-hidden />Install app</Button>
            )}
          </div>
        )}
        <button onClick={logout} title={rail ? "Sign out" : undefined} aria-label="Sign out"
          className={cn("flex min-h-11 w-full items-center rounded-xl text-sm font-medium text-muted-foreground transition-colors hover:bg-tint hover:text-deep", rail ? "justify-center" : "gap-3 px-3")}>
          <LogOut className="size-5 shrink-0" aria-hidden />{!rail && "Sign out"}
        </button>
      </div>
    </div>
  );

  return (
    <div className={cn("min-h-dvh lg:grid lg:transition-[grid-template-columns] lg:duration-300 lg:ease-[cubic-bezier(0.22,1,0.36,1)]",
      collapsed ? "lg:grid-cols-[5rem_1fr]" : "lg:grid-cols-[17rem_1fr]")}>
      <a href="#content" className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-sm text-ground focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <aside className="sticky top-0 hidden h-screen overflow-hidden border-r border-line lg:block">{renderSidebar(collapsed)}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-ink/50" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-72 max-w-[85vw] shadow-xl">{renderSidebar(false)}</aside>
        </div>
      )}
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-card px-(--page-pad)">
          <button className="grid size-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-ground lg:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu" aria-expanded={open}>
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>

          <form onSubmit={submitSearch} role="search"
            className="group flex min-h-11 min-w-0 max-w-xl flex-1 items-center gap-3 rounded-full border border-line bg-ground px-4 shadow-xs transition-all duration-150 hover:border-field focus-within:border-brand focus-within:bg-card focus-within:ring-4 focus-within:ring-brand/12">
            <Search className="size-5 shrink-0 text-muted-foreground group-focus-within:text-brand" aria-hidden />
            <input ref={searchRef} value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Search check-ins" placeholder="Search check-ins"
              className="min-w-0 flex-1 bg-transparent outline-none! placeholder:text-muted-foreground/70" />
            <kbd className="hidden size-6 shrink-0 place-items-center rounded-md border border-line bg-card font-sans text-xs text-muted-foreground group-focus-within:hidden sm:grid" aria-hidden>/</kbd>
          </form>

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden min-h-11 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm font-medium md:inline-flex">
              <ShieldCheck className="size-4.5 text-brand" aria-hidden />{user && ROLE_LABEL[user.role]}
            </span>
            <ThemeToggle />
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" aria-label="Account menu"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full pl-1 pr-3 transition-colors hover:bg-ground data-[state=open]:bg-ground">
                  <span className="grid size-9 place-items-center rounded-full bg-tint font-display text-sm font-bold text-deep">{initials(user?.full_name ?? "")}</span>
                  <span className="hidden max-w-32 truncate text-sm font-medium sm:block">{user?.full_name.split(" ")[0]}</span>
                  <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" sideOffset={8} className="w-64 shadow-xl">
                <div className="border-b border-line p-4">
                  <p className="truncate font-semibold">{user?.full_name}</p>
                  <p className="truncate text-sm text-muted-foreground">{user?.email}</p>
                </div>
                <div className="p-2">
                  <Link to="/profile" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors hover:bg-ground"><UserCircle className="size-5 text-muted-foreground" aria-hidden />Profile</Link>
                  <button onClick={logout} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors hover:bg-tint hover:text-deep"><LogOut className="size-5 text-muted-foreground" aria-hidden />Sign out</button>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </header>
        <main id="content" className="w-full min-w-0 px-(--page-pad) py-6 md:py-(--page-pad)"><div className="page-stack"><Outlet /></div></main>
      </div>
    </div>
  );
}
