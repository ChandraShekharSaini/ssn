import { Link, Outlet } from "react-router-dom";
import { useAuth } from "../../features/auth/AuthContext";
import { ThemeToggle } from "../ui";
import { Logo } from "./Logo";

/** Chrome for the public reception form: no login required. */
export function PublicShell() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen bg-[radial-gradient(60rem_30rem_at_50%_-10%,var(--accent),transparent)]">
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
        <Logo />
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Link to={user ? "/dashboard" : "/login"} className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent">
            {user ? "Dashboard" : "Staff sign in"}
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-16 pt-6"><Outlet /></main>
    </div>
  );
}
