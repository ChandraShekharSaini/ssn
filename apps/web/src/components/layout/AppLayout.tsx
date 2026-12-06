import type { LucideIcon } from "lucide-react";
import { Building2, ClipboardList, LayoutDashboard, LogOut, Menu, ScrollText, Layers, ExternalLink, UserCircle, Users, X } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation, Link } from "react-router-dom";
import { useAuth } from "../../features/auth/AuthContext";
import { ROLE_LABEL, atLeast } from "../../lib/roles";
import { cn, initials } from "../../lib/utils";
import type { Role } from "../../types/api";
import { ThemeToggle } from "../ui";
import { Logo } from "./Logo";

// `min` = lowest role that sees the entry; higher roles see it too.
const NAV: { to: string; label: string; icon: LucideIcon; min: Role }[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, min: "receptionist" },
  { to: "/check-ins", label: "Check-ins", icon: ClipboardList, min: "receptionist" },
  { to: "/brands", label: "Brands", icon: Building2, min: "admin" },
  { to: "/sub-brands", label: "Sub-brands", icon: Layers, min: "manager" },
  { to: "/team", label: "Team", icon: Users, min: "manager" },
  { to: "/audit", label: "Audit logs", icon: ScrollText, min: "admin" },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const items = NAV.filter((n) => atLeast(user, n.min))
    .map((n) => (n.to === "/check-ins" && user?.role === "manager" ? { ...n, label: "My check-ins" } : n));
  const current = items.find((n) => loc.pathname.startsWith(n.to))?.label ?? (loc.pathname === "/profile" ? "Profile" : "");

  const sidebar = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-16 items-center px-5"><Logo /></div>
      <nav aria-label="Main" className="flex-1 space-y-1 px-3 py-2">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} onClick={() => setOpen(false)}
            className={({ isActive }) => cn("flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition",
              isActive ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-xs" : "text-sidebar-foreground/80 hover:bg-sidebar-accent")}>
            <Icon className="size-4.5" aria-hidden />{label}
          </NavLink>
        ))}
        {user?.role !== "manager" && (
          <Link to="/check-in" className="mt-4 flex items-center gap-3 rounded-lg border border-dashed border-sidebar-border px-3 py-2.5 text-sm font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent">
            <ExternalLink className="size-4.5" aria-hidden />Open reception form
          </Link>
        )}
      </nav>
      <div className="border-t border-sidebar-border p-3">
        <NavLink to="/profile" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg p-2 hover:bg-sidebar-accent">
          <span className="grid size-9 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{initials(user?.full_name ?? "")}</span>
          <span className="min-w-0 flex-1 text-sm"><span className="block truncate font-medium">{user?.full_name}</span>
            <span className="block text-xs text-muted-foreground">{user && ROLE_LABEL[user.role]}</span></span>
        </NavLink>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className="sticky top-0 hidden h-screen border-r border-sidebar-border lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-black/40" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-64 shadow-2xl">{sidebar}</aside>
        </div>
      )}
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur sm:px-8">
          <button className="rounded-lg p-2 hover:bg-accent lg:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu">
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
          <p className="flex-1 font-medium text-muted-foreground">{current}</p>
          <ThemeToggle />
          <NavLink to="/profile" className="rounded-lg p-2 text-muted-foreground hover:bg-accent" aria-label="Profile"><UserCircle className="size-5" /></NavLink>
          <button onClick={logout} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent">
            <LogOut className="size-4" /><span className="hidden sm:inline">Sign out</span>
          </button>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8"><Outlet /></main>
      </div>
    </div>
  );
}
