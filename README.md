# EPL Invincibles

Draft a squad from Premier League players (1992-93 on). Simulate a season. Go 38 league matches unbeaten. FA Cup, League Cup and Champions League matches do not count, but they cost fatigue.

The design and build plan is in [docs/PLAN.md](docs/PLAN.md).

## Stack

- Next.js (App Router, TypeScript), Tailwind
- Supabase (shared project; all tables in schema `epl`)
- Vercel (deploy on push to `main`)
- Vitest for engine tests

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local`. Fill in the Supabase URL and publishable (or anon) key.
3. In the Supabase SQL editor, run `supabase/migrations/0001_epl_schema.sql`.
4. In Supabase: Project Settings > Data API > Exposed schemas. Add `epl`.
5. `npm run dev`, then open http://localhost:3000/api/health. Expect `{"ok":true,"db":"connected"}`.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Production build |
| `npm test` | Engine unit tests |
| `npm run lint` | ESLint |

## Layout

```
app/            pages and API routes
lib/engine/     game engine (pure TypeScript, no UI or DB imports)
lib/supabase/   Supabase clients (browser and server)
supabase/       SQL migrations
tests/          engine tests
docs/           plan and decisions
```
