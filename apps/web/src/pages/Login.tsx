import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowRight, Building2 } from "lucide-react";
import { Button, Input, ThemeToggle } from "../components/ui";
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
    <div className="login-page grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      {/* Brand plane — hero signal for Amberstone */}
      <aside className="login-brand relative isolate hidden overflow-hidden text-white lg:flex lg:flex-col lg:justify-between">
        <div className="login-brand-wash absolute inset-0" />
        <div className="login-brand-grid absolute inset-0 opacity-[0.18]" />
        <div className="login-brand-orb absolute -left-24 top-1/4 size-[28rem] rounded-full bg-primary/30 blur-3xl" />
        <div className="login-brand-orb-delayed absolute -right-16 bottom-0 size-[22rem] rounded-full bg-emerald-300/20 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3 px-10 pt-10">
          <img src="/brand/amberstone-mark.png" alt="" className="h-10 w-auto brightness-0 invert" />
          <span className="text-sm font-medium tracking-[0.18em] uppercase text-white/70">Amberstone</span>
        </div>

        <div className="relative z-10 max-w-lg px-10 pb-6 pt-16">
          <p className="login-rise font-mono text-xs tracking-[0.22em] text-primary uppercase">Reception desk</p>
          <h1 className="login-rise login-rise-2 mt-4 text-4xl font-semibold leading-[1.1] tracking-tight xl:text-5xl">
            Welcome back to the lobby.
          </h1>
          <p className="login-rise login-rise-3 mt-5 max-w-md text-base leading-relaxed text-white/70">
            Sign in to manage check-ins, brands, and your front-desk team.
          </p>

          <div className="login-rise login-rise-4 mt-10 flex items-center gap-3 border-l border-white/20 pl-4 text-sm text-white/65">
            <Building2 className="size-4 shrink-0 text-primary" aria-hidden />
            <span>Staff access for Amberstone properties</span>
          </div>
        </div>

        <p className="relative z-10 px-10 pb-10 text-xs text-white/40">
          Amberstone · Reception Check-ins
        </p>
      </aside>

      {/* Sign-in composition */}
      <section className="relative flex min-h-screen flex-col bg-background">
        <div className="absolute inset-0 bg-[radial-gradient(42rem_24rem_at_80%_-10%,var(--accent),transparent)]" />
        <header className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-8">
          <Link to="/check-in" className="flex items-center gap-2.5 lg:invisible lg:pointer-events-none">
            <img src="/brand/amberstone-mark.png" alt="Amberstone" className="h-8 w-auto" />
            <span className="text-sm font-semibold tracking-tight">Amberstone</span>
          </Link>
          <ThemeToggle />
        </header>

        <main className="relative z-10 flex flex-1 items-center justify-center px-5 pb-16 pt-4 sm:px-8">
          <div className="login-rise w-full max-w-[22.5rem]">
            <div className="mb-8 lg:mb-10">
              <img
                src="/brand/amberstone-mark.png"
                alt="Amberstone"
                className="mb-5 h-12 w-auto lg:hidden"
              />
              <p className="font-mono text-[11px] tracking-[0.2em] text-muted-foreground uppercase">Staff portal</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">Sign in</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Use your Amberstone work email to continue.
              </p>
            </div>

            <form onSubmit={submit} className="space-y-4" noValidate>
              <Input
                label="Email"
                type="email"
                autoFocus
                autoComplete="username"
                placeholder="you@amberstoneproperties.com"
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
                <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              )}
              <Button type="submit" loading={busy} size="lg" className="mt-2 w-full">
                Sign in
                {!busy && <ArrowRight className="size-4" aria-hidden />}
              </Button>
            </form>

            <p className="mt-8 text-center text-sm text-muted-foreground">
              Visiting a property?{" "}
              <Link to="/check-in" className="font-medium text-primary underline-offset-4 hover:underline">
                Check in here
              </Link>
            </p>
          </div>
        </main>
      </section>
    </div>
  );
}
