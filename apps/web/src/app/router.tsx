import { Navigate, createBrowserRouter, type RouteObject } from "react-router-dom";
import { PublicShell } from "../components/layout/PublicShell";
import { AppLayout } from "../components/layout/AppLayout";
import AuditLogs from "../features/audit/AuditLogs";
import { useAuth } from "../features/auth/AuthContext";
import Brands from "../features/brands/Brands";
import BrandDetail from "../features/brands/BrandDetail";
import Dashboard from "../features/dashboard/Dashboard";
import LeadHistory from "../features/leads/LeadHistory";
import NewLead from "../features/leads/NewLead";
import SubBrands from "../features/sub-brands/SubBrands";
import Team from "../features/team/Team";
import Login from "../pages/Login";
import Profile from "../pages/Profile";
import { NotFound, Unauthorized } from "../pages/Status";
import { atLeast } from "../lib/roles";
import type { Role } from "../types/api";

/** `min` is the lowest role allowed in; anything above it passes too (hierarchy). */
function Protected({ min, children }: { min?: Role; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (min && !atLeast(user, min)) return <Navigate to="/unauthorized" replace />;
  return <>{children}</>;
}

function Home() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <Navigate to={user ? "/dashboard" : "/check-in"} replace />;
}

const from = (min: Role, el: React.ReactNode) => <Protected min={min}>{el}</Protected>;

const routes: RouteObject[] = [
  { path: "/login", element: <Login /> },
  { path: "/", element: <Home /> },
  { element: <PublicShell />, children: [{ path: "/check-in", element: <NewLead /> }, { path: "/new-lead", element: <Navigate to="/check-in" replace /> }] },
  {
    element: <Protected><AppLayout /></Protected>,
    children: [
      { path: "/dashboard", element: <Dashboard /> },
      { path: "/check-ins", element: <LeadHistory /> },
      { path: "/leads", element: <Navigate to="/check-ins" replace /> },
      { path: "/brands", element: from("admin", <Brands />) },
      { path: "/brands/:id", element: from("admin", <BrandDetail />) },
      { path: "/sub-brands", element: from("manager", <SubBrands />) },
      { path: "/team", element: from("manager", <Team />) },
      { path: "/audit", element: from("admin", <AuditLogs />) },
      { path: "/profile", element: <Profile /> },
      { path: "/unauthorized", element: <Unauthorized /> },
    ],
  },
  { path: "*", element: <NotFound /> },
];
export const router = createBrowserRouter(routes);
