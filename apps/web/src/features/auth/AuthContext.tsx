import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, get, setCsrfToken } from "../../lib/api";
import type { Session, User } from "../../types/api";

interface AuthState { user: User | null; setUser(u: User): void; loading: boolean; login(e: string, p: string): Promise<void>; logout(): Promise<void> }
const Ctx = createContext<AuthState>(null!);

// The session lives in an httpOnly cookie the page can't read, so remember that a login
// happened. Visitors who never signed in (the public check-in page) then skip /auth/me
// entirely instead of logging a 401 on every load.
const HINT = "has_session";
const hint = {
  get: () => { try { return localStorage.getItem(HINT) === "1"; } catch { return false; } },
  set: () => { try { localStorage.setItem(HINT, "1"); } catch { /* storage unavailable */ } },
  clear: () => { try { localStorage.removeItem(HINT); } catch { /* storage unavailable */ } },
};

// Shared so React StrictMode's double effect run (dev) issues a single request.
let restoring: Promise<Session | null> | null = null;
function restoreSession(): Promise<Session | null> {
  if (!hint.get()) return Promise.resolve(null);
  restoring ??= get<Session>("/auth/me")
    .catch(() => { hint.clear(); return null; })
    .finally(() => { restoring = null; });
  return restoring;
}
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    restoreSession()
      .then((s) => { if (s) { setCsrfToken(s.csrf_token); setUser(s.user); } })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email: string, password: string) => {
    const s = (await api.post<{ data: Session }>("/auth/login", { email, password })).data.data;
    setCsrfToken(s.csrf_token);
    hint.set();
    setUser(s.user);
  };
  const logout = async () => {
    await api.post("/auth/logout").catch(() => undefined);
    setCsrfToken("");
    hint.clear();
    setUser(null);
  };
  return <Ctx.Provider value={{ user, setUser, loading, login, logout }}>{children}</Ctx.Provider>;
}
