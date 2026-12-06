import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { Building2 } from "lucide-react";
import { Alert, Button, Input, ThemeToggle } from "../components/ui";
import { useAuth } from "../features/auth/AuthContext";

export default function Login() {
  const { user, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(email, password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_0.95fr]">
      {/* The one committed region: deep brand band */}
      <aside className="relative hidden bg-hero text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3 px-10 pt-10">
          <img src="/brand/ssa-mark.png" alt="" className="h-12 w-auto rounded-xl bg-white p-1" />
          <span className="font-display text-sm font-bold">SSA India</span>
        </div>

        <div className="max-w-lg px-10 pb-6 pt-16">
          <p className="text-sm font-semibold text-hero-soft">Reception desk</p>
          <h1 className="mt-3 text-white lg:text-4xl xl:text-5xl">Welcome back to the lobby.</h1>
          <p className="mt-5 max-w-md text-base text-hero-soft">
            Sign in to manage check-ins, brands, and your front-desk team.
          </p>
          <div className="mt-10 flex items-center gap-3 rounded-xl bg-white/10 px-4 py-3 text-sm">
            <Building2 className="size-5 shrink-0 text-amber" aria-hidden />
            <span>Staff access for SSA India brands</span>
          </div>
        </div>

        <p className="px-10 pb-10 text-xs text-hero-soft">SSA India, Reception Check-ins</p>
      </aside>

      {/* Sign-in composition */}
      <section className="flex min-h-dvh flex-col bg-ground">
        <header className="flex items-center justify-between px-5 py-4 sm:px-8">
          <Link to="/check-in" className="flex items-center gap-3 lg:invisible lg:pointer-events-none">
            <img src="/brand/ssa-mark.png" alt="SSA India" className="h-8 w-auto" />
            <span className="text-sm font-display font-extrabold tracking-tight">SSA India</span>
          </Link>
          <ThemeToggle />
        </header>

        <main className="flex flex-1 items-center justify-center px-5 pb-16 pt-4 sm:px-8">
          <div className="w-full max-w-sm">
            <div className="mb-8 lg:mb-10">
              <img
                src="/brand/ssa-mark.png"
                alt="SSA India"
                className="mb-5 h-12 w-auto lg:hidden"
              />
              <p className="text-sm font-semibold text-brand">Staff portal</p>
              <h1 className="mt-2">Sign in</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Use your SSA India work email to continue.
              </p>
            </div>

            <form onSubmit={submit} className="space-y-4" noValidate>
              <Input
                label="Email"
                type="email"
                autoFocus
                autoComplete="username"
                placeholder="you@ssaindia.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Input
                label="Password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              {error && (
                <Alert tone="error">{error}</Alert>
              )}
              <Button type="submit" loading={busy} size="lg" className="mt-2 w-full">
                Sign in
              </Button>
            </form>

            <p className="mt-8 text-center text-sm text-muted-foreground">
              Visiting a property?{" "}
              <Link to="/check-in" className="link">
                Check in here
              </Link>
            </p>
          </div>
        </main>
      </section>
    </div>
  );
}
