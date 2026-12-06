# check-in

Visitor check-in and lead management. Monorepo.

```
apps/api   FastAPI + SQLAlchemy + Alembic (Python, managed with uv)
apps/web   React 19 + Vite + Tailwind PWA
```

## Setup
```
cp .env.example .env && cp apps/api/.env.example apps/api/.env   # fill in values
npm install                      # web deps + root tooling
(cd apps/api && uv sync)         # api deps
npm run db:up && npm run db:migrate
npm run dev                      # api :8000 + web (proxies /api)
```

Other scripts: `npm run build | test | lint` (run across both apps).

## Deploy (Vercel)
Two projects, each with its Root Directory set to `apps/api` or `apps/web`
(enable "Include source files outside of the Root Directory" for web, since its lockfile is at the repo root).
