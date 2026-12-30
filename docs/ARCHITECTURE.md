# Architecture and code-reading guide

This guide is a map for understanding the Check-In application, tracing a user action through the code, and making changes without crossing its boundaries accidentally. It complements the setup and feature overview in the repository [README](../README.md).

## 1. Start with the mental model

The application is a browser-based visitor and lead management system:

1. A visitor or staff member uses the React single-page app (SPA).
2. The SPA calls the FastAPI JSON API over HTTP.
3. API routers validate requests and resolve authentication dependencies.
4. Module services enforce business rules and coordinate related operations.
5. SQLAlchemy reads or writes the database; Alembic tracks schema changes.
6. Some saved actions also create audit records or notifications.

The frontend is not the security boundary. The API must enforce authentication, role permissions, and row-level data scope even when a request does not come from the normal UI.

```text
Browser / installed PWA
        │
        ├── React Router pages and feature components
        ├── TanStack Query for server state
        └── Axios client: /api/v1, cookies, CSRF header
                    │
                    ▼
             FastAPI application
        middleware, exception handlers, API router
                    │
        ┌───────────┴────────────┐
        │                        │
   module routers          core dependencies
   request/response        auth, permissions,
   validation              settings, database
        │                        │
        └───────────┬────────────┘
                    ▼
         module services and repositories
         business rules, filters, assignment
                    │
                    ▼
               SQLAlchemy ORM
                    │
             SQLite / PostgreSQL

Cross-cutting: Alembic migrations, audit log, notifications,
rate limits, PWA service worker, tests
```

## 2. Repository map

| Path | What to look for |
|---|---|
| `package.json` | Root npm workspaces and commands that run both apps |
| `apps/web/src/main.tsx` | Browser app providers and initial render |
| `apps/web/src/app/router.tsx` | URL routes, lazy-loaded pages, client-side role guards |
| `apps/web/src/features/` | User-facing feature screens and feature-specific UI |
| `apps/web/src/components/` | Shared layout and reusable UI |
| `apps/web/src/lib/api.ts` | HTTP client, CSRF header, response/error normalization |
| `apps/web/src/lib/query-client.ts` | Shared TanStack Query configuration |
| `apps/web/src/types/api.ts` | Frontend representations of API data |
| `apps/api/app/main.py` | FastAPI construction, middleware, health checks |
| `apps/api/app/api/router.py` | `/api/v1` prefix and module router registration |
| `apps/api/app/modules/` | Backend domains; usually routers, services, schemas, and models |
| `apps/api/app/core/` | Shared infrastructure: settings, DB, access, auth, errors, logging |
| `apps/api/app/common/` | Shared response and pagination types |
| `apps/api/app/models.py` | Imports all ORM models so SQLAlchemy metadata is complete |
| `apps/api/migrations/` | Alembic configuration and versioned schema changes |
| `apps/api/tests/` | API behavior and integration tests |
| `apps/api/app/cli.py` | Administrative and development management commands |
| `apps/web/vite.config.ts` | Local API proxy and PWA build configuration |
| `apps/web/vercel.json` | Static frontend rewrites, API forwarding, and response headers |
| `apps/api/index.py` | ASGI app entry point used by the API deployment |

Most backend modules follow this shape:

```text
modules/<domain>/
  router.py    HTTP routes, dependencies, response construction
  schemas.py   Pydantic input/output validation
  service.py   Business operations and transaction coordination
  models.py    SQLAlchemy tables and relationships (where applicable)
  repository.py Query building and persistence helpers (where applicable)
```

Not every module has every file. For example, reports mostly compose queries from other domain models; the leads module has a repository and assignment/import helpers because its workflows are more involved.

## 3. Runtime and entry points

### Browser application

`apps/web/src/main.tsx` mounts the app and provides the shared TanStack Query client, authentication context, toast notifications, router, PWA prompt, and plan-limit dialog. `apps/web/src/app/router.tsx` defines the routes and loads most pages on demand.

`apps/web/src/features/` contains feature pages such as leads, dashboard, events, brands, sub-brands, team, and audit. `apps/web/src/components/` contains shared pieces such as layouts, navigation, dialogs, and form controls.

The frontend uses:

- React and TypeScript for UI and application code.
- React Router for URL routing and route-level code splitting.
- TanStack Query for API-backed state and mutations.
- Axios through `src/lib/api.ts` for HTTP requests.
- React Hook Form and Zod for form state and client-side validation.
- Vite for development and production builds.
- `vite-plugin-pwa` and Workbox for the installable PWA and static asset caching.

The service worker caches frontend assets, not API responses: API requests are configured as `NetworkOnly`. In development, the Vite config proxies `/api` to `http://localhost:8000`; the service worker is disabled.

### API application

`apps/api/app/main.py` builds the FastAPI app, loads settings, configures logging and CORS, registers centralized exception handlers, and includes the router. `apps/api/app/api/router.py` mounts the business routers below `/api/v1`.

The API also exposes:

- `GET /health/live` — process liveness.
- `GET /health/ready` — checks database connectivity with `SELECT 1`.
- `/api/docs` and `/api/openapi.json` — API reference when docs are enabled (enabled outside production by default).

`apps/api/index.py` exposes the ASGI app for deployment. The API npm workspace runs Uvicorn through `uv`; see `apps/api/package.json`.

## 4. Core business concepts and data

The core organizational hierarchy is:

```text
Brand
  └── Sub-brand
        ├── Locations / stores
        ├── Sub-brand admin and managers
        └── Leads / check-ins
              ├── visits
              ├── extra phone numbers
              ├── photo and uploaded files
              └── optional event
```

For the complete table and foreign-key overview, see the [database architecture diagram (PNG)](../../database-architecture/image.png) or its [SVG source](../../database-architecture/database-architecture.svg). It reflects the checked-in SQLite database at Alembic revision `0018`.

Important persistence concepts:

- **Brand** is a tenant/business identity and carries plan limits.
- **Sub-brand** belongs to a brand, has active locations, an owning sub-brand admin, and a manager-assignment cursor.
- **User** has one of the four roles below. Admins can be associated with multiple brands; sub-brand admins and managers are anchored to a brand/sub-brand.
- **Lead** is the persistent customer/enquiry record. Its brand and sub-brand are recorded at creation; assignment to a manager is explicit.
- **LeadVisit** is an append-only record of a customer visit and who attended/recorded it.
- **LeadPhone** stores additional contact numbers; the primary phone remains on the lead.
- **LeadPhoto** and **LeadFile** store uploaded bytes in the database. Uploads are intentionally size-limited; larger drawings should be represented by a link.
- **Event** can be associated with a lead/check-in.
- **AuthSession**, **Notification**, **PushSubscription**, **AuditLog**, and **IdempotencyKey** support authentication, alerts, auditing, and safe retries.

The authoritative ORM definitions are in each module's `models.py`; `apps/api/app/models.py` imports them all. The relational schema is constrained with foreign keys and indexes. When investigating a field, check both its model and the corresponding Pydantic schema; API responses need not expose every database column.

## 5. Roles, authentication, and authorization

For the complete sign-in sequence, cookie/session storage, CSRF behavior, configuration, Postman testing, and troubleshooting, see the [Authentication and authorization guide](./AUTHENTICATION.md).

The backend role hierarchy is:

```text
super_admin > admin > sub_brand_admin > manager
```

This hierarchy answers "what tier is this user?" but does not by itself answer "which records may they access?" Authorization has two parts:

1. `app/core/permissions.py` authenticates a request and provides role dependencies such as `CurrentUser`, `AdminUser`, and `SubBrandAdminUser`.
2. `app/core/access.py` provides SQLAlchemy scope conditions. Services and repositories apply these conditions to queries so lists, details, exports, and summaries only include records in the user's tenant scope.

Treat the second part as essential. A passing role dependency is not permission to access every row. Do not rely on hidden buttons or route guards to secure data.

### Session flow

1. `POST /api/v1/auth/login` verifies a password and creates an `AuthSession`.
2. The browser receives a random session token in an HTTP-only cookie. The database stores its hash, not the raw token.
3. The response includes a CSRF token. The frontend keeps it in memory and `src/lib/api.ts` adds `X-CSRF-Token` to non-GET requests.
4. `get_current_user` in `app/core/permissions.py` validates the cookie-backed session, expiry, user status, and CSRF token on mutating requests.
5. `AuthProvider` in `src/features/auth/AuthContext.tsx` restores a session from `/auth/me` when its local hint indicates a previous login.
6. Logout invalidates the session and removes the browser cookie.

The local-storage hint is only an optimization; the HTTP-only cookie and API validation determine whether the user is authenticated.

## 6. Trace two end-to-end workflows

### Public check-in

Use this workflow to learn the main public path:

1. Open `apps/web/src/features/leads/NewLead.tsx`. It is shared by the public form and staff form.
2. The public form loads eligible choices from `GET /api/v1/public/sub-brands`. The staff form loads scoped sub-brands and may also load managers/events and request an assignment preview.
3. The submit mutation posts to `POST /api/v1/leads` for visitors, or `/api/v1/leads/staff` for staff. It sends an `Idempotency-Key` so retries/double-clicks do not create a second record.
4. Follow the route into `apps/api/app/modules/leads/router.py`. The public route applies an in-process IP rate limit; the staff route requires `CurrentUser`.
5. Follow the call to `leads.service.create_checkin`. It validates the sub-brand, status, store and optional event, resolves a manager, checks for a recent duplicate, writes lead/idempotency/audit data, commits, then attempts notifications.
6. Manager selection and workload logic live in `apps/api/app/modules/leads/assignment.py`; filters and result queries are in `repository.py`.
7. The route returns a created-lead response. The frontend shows the confirmation state and attempts any file uploads separately.

The duplicate guard is distinct from idempotency: idempotency handles replay of the same request key, while duplicate detection can return an earlier recent check-in for the same visitor/sub-brand/channel. Repeated visits outside the configured duplicate window remain records and can be marked as repeats.

For the frontend-to-database flow of both safeguards, see the [idempotency and duplicate-detection diagram (PNG)](../../database-architecture/idempotency-duplicate-flow.png) or its [SVG source](../../database-architecture/idempotency-duplicate-flow.svg). For a step-by-step explanation, see the [idempotency README](./IDEMPOTENCY_README.md).

### Authenticated read/update

Use this workflow to understand scoped staff pages:

1. Start from a page in `apps/web/src/features/`, for example `LeadHistory.tsx`.
2. Find its query key and API call. The API client unwraps the standard `{ data: ... }` envelope.
3. Find the matching endpoint in the relevant module `router.py`.
4. Follow route dependencies to `CurrentUser` or a role-specific dependency.
5. Follow the router's call into the service/repository. Check where `app.core.access` scope conditions are applied.
6. Follow ORM relationships/models to understand the returned shape. Compare the output schema and `apps/web/src/types/api.ts`.
7. Check the focused backend/frontend tests for expected behavior and permission boundaries.

This route → service → repository/model → schema → frontend query path is the most reliable way to understand a feature before changing it.

## 7. API and frontend data contract

API endpoints are grouped by domain and prefixed with `/api/v1`. The main route groups are auth, users, brands, sub-brands, leads, reports, dashboard, audit, search, notifications, and events. Use `/api/docs` in a local development environment to inspect the live OpenAPI contract.

Most successful JSON endpoints use the shared `ApiResponse` envelope:

```json
{ "success": true, "data": {} }
```

Errors are normalized by the API exception handlers and the frontend Axios interceptor. The frontend interceptor turns errors into `ApiError`, including field errors for forms and a special plan-limit event for the plan-limit dialog. File and photo download endpoints return raw bytes rather than a JSON envelope.

When changing a request or response:

1. Update the Pydantic schema and route/service behavior.
2. Update the frontend type in `src/types/api.ts` and the feature using it.
3. Consider existing API clients, exports, and tests; a type change may affect more than one page.
4. Add or adjust focused tests for the behavior and any authorization boundary.

## 8. Persistence and schema changes

`app/core/database.py` creates the SQLAlchemy engine and request-scoped sessions. The default database is SQLite; `DATABASE_URL` can select another supported SQLAlchemy database such as PostgreSQL. SQLite foreign keys are enabled by the database setup.

Alembic migrations in `apps/api/migrations/versions/` are the schema history. The migration environment imports `app.models` so Alembic sees all ORM metadata. For a database change:

1. Update the relevant SQLAlchemy model.
2. Generate a migration from `apps/api` with `uv run alembic revision --autogenerate -m "describe change"`.
3. Read and edit the generated migration; autogenerate is a starting point, not a correctness guarantee.
4. Test migration upgrade behavior, especially SQLite batch operations and nullable/default/backfill behavior.
5. Apply with `uv run alembic upgrade head` (or `npm run db:migrate` from the repository root).

Do not treat `Base.metadata.create_all()` in the test fixture as proof a production migration is correct: tests create a fresh schema directly, while deployed databases use Alembic history.

## 9. Local development and deployment shape

### Local development

Requirements are Node.js/npm, Python 3.12+, and `uv`.

```powershell
npm install
cd apps/api
uv sync
cd ..\..
npm run dev
```

The root `npm run dev` starts the API on port `8000` and Vite on its default port (normally `5173`). Vite proxies `/api` to the local API. You can also use `npm run dev:api` or `npm run dev:web` separately.

Useful root commands:

| Command | Purpose |
|---|---|
| `npm run build` | Type-check and build the web application |
| `npm test` | Run workspace tests that define a test script |
| `npm run lint` | Run workspace linters |
| `npm run db:migrate` | Apply API Alembic migrations |

The API's `apps/api/package.json` defines its own test (`pytest`), lint (`ruff`), and migration commands. The web workspace defines Vitest, Oxlint, and the Vite production build.

### API management CLI

`apps/api/app/cli.py` provides commands for one-off administration and development setup. Run them from `apps/api`:

```powershell
uv run python -m app.cli create-super-admin --email admin@example.com --name "Platform Admin"
uv run python -m app.cli seed
uv run python -m app.cli set-logos
```

`create-super-admin` prompts for a password. `seed` creates or updates the configured development/demo accounts, organization, and sample leads, and refuses to run when `ENVIRONMENT=production`. `set-logos` only fills missing sub-brand logos. Treat seed data and its account configuration as development-only; never use the seed workflow on a production database.

### Configuration and production topology

Settings are defined in `apps/api/app/core/config.py`. They are loaded from environment settings and `.env` according to the custom source ordering in that file. `apps/api/.env.example` is the configuration template; never commit real secrets or use demo seed data in production.

The deployed shape is a static frontend and a separate API service. `apps/web/vercel.json` forwards `/api/*` requests to the configured API host and sends other paths to the SPA entry point. `VITE_API_BASE_URL` can set an API base URL in the frontend; if it is empty, the browser uses same-origin `/api/v1`. The API deployment exposes the FastAPI app through `apps/api/index.py`.

Keep the following deployment settings aligned:

- The frontend's API base/proxy destination and the API's CORS allowlist.
- Cookie `Secure`/`SameSite` settings for the frontend/API origin relationship.
- `DATABASE_URL`, secrets, and environment flags on the API runtime.
- The database migration level before serving traffic.
- Optional VAPID settings if browser push notifications are enabled.

The Vercel rewrite destination is environment-specific configuration; verify it for the target deployment rather than assuming it points to a local or current production service.

## 10. Tests and how to use them while learning

Backend tests are under `apps/api/tests/`. The shared fixture creates an isolated temporary SQLite database, imports all models, and creates the schema. Prefer a focused test while changing one behavior:

```powershell
npm run test --workspace @check-in/api -- tests/test_duplicate_checkin.py
```

Frontend tests live alongside features/components and run in Vitest with jsdom:

```powershell
npm run test --workspace @check-in/web -- src/features/leads/NewLead.test.tsx
```

The exact test-file selector depends on the test runner and file name; if a selector is not accepted, run that workspace's test command without the selector. Then use:

```powershell
npm run lint
npm run build
```

Test a behavior at the layer that owns it. API tests should verify business outcomes and access boundaries; frontend tests should verify user-visible interactions. Do not use frontend visibility tests as substitutes for API authorization tests.

## 11. A practical reading sequence

For a first pass through the code, read in this order:

1. This guide's system map and repository map.
2. `apps/web/src/main.tsx`, then `apps/web/src/app/router.tsx`.
3. `apps/web/src/lib/api.ts` and `apps/web/src/features/auth/AuthContext.tsx`.
4. `apps/api/app/main.py`, then `apps/api/app/api/router.py`.
5. `apps/api/app/core/permissions.py` and `apps/api/app/core/access.py`.
6. One complete feature path, recommended: public check-in through `NewLead.tsx` → leads router → leads service → assignment/repository → lead model.
7. Its tests, then the corresponding migration and schemas.
8. `apps/api/app/core/config.py`, `apps/api/app/core/database.py`, Vite config, and deployment rewrites.

To investigate any other screen, follow its page's API call to the route and service rather than reading all modules linearly.

## 12. Change checklist

Before calling a feature change complete, check the relevant items:

- [ ] Follow the existing frontend feature and backend module patterns.
- [ ] Validate external input with the Pydantic schema and keep frontend validation/types aligned.
- [ ] Enforce authentication, role tier, and row-level scope in the API.
- [ ] Consider transaction boundaries, audit records, notifications, retries, and duplicate behavior.
- [ ] Add a migration for a persistent schema change; review generated SQL/operations.
- [ ] Add focused tests for new behavior and critical denial/error cases.
- [ ] Run the narrow test first, then the relevant linter/build.
- [ ] Update user-facing help or architecture docs when the workflow or system boundaries change.

## 13. Glossary

| Term | Meaning in this application |
|---|---|
| Brand | Top-level tenant/business |
| Sub-brand | Brand division that owns check-ins, locations, and a team |
| Store / location | A named location within a sub-brand; a manager may be associated with one |
| Lead | A visitor/customer enquiry record, including public walk-ins and staff-created enquiries |
| Check-in | The visitor-facing creation workflow for a lead |
| Assignment | Selection or explicit reassignment of the manager responsible for a lead |
| Idempotency key | Client-supplied key allowing a retried mutation to replay its original result |
| Duplicate check-in | Recent check-in treated as the same visit; separate from request replay |
| Row-level scope | Query filters limiting which tenant's records a user may access |
| PWA | Installable web app with a service worker for static assets and notification behavior |
