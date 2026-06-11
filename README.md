# World Cup Fantasy 2026

Draft-based fantasy game for the 2026 FIFA World Cup. Snake draft, weekly head-to-head, private leagues of 5–8 managers.

## Stack

- **Next.js 16** (App Router, Server Actions, API routes)
- **Tailwind CSS 4**
- **Supabase** (Postgres, Auth, Realtime)
- **Vercel Cron** — ESPN data polled every 60 seconds during live matches

## Getting Started

```bash
npm install
cp .env.example .env.local
# Fill in Supabase credentials
npm run dev
```

Run the schema in `supabase/schema.sql` in your Supabase SQL editor.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server |
| `npm run build` | Production build |
| `npm run db:migrate` | Apply schema |
| `npm run db:seed-squads` | Load all 48 World Cup squads from ESPN |

## Architecture

```
ESPN API → Vercel Cron (60s) → normalize → Postgres stats
                                    ↓
              Scoring engines (player + team, pure, recomputable)
                                    ↓
         Supabase Realtime → Next.js client (draft + live scores)
```

## Deploy to Vercel

1. Push to GitHub
2. Import project in Vercel
3. Set environment variables from `.env.example`
4. Cron job runs automatically via `vercel.json`

## Build Order (from spec)

1. ✅ Player + team scoring engines (tested)
2. ✅ ESPN adapter + cron poller
3. ✅ Schema + core CRUD scaffolding
4. ✅ Draft room (realtime-ready)
5. ✅ Lineups + per-match locks (UI)
6. ✅ Live scoring + standings (UI)
7. Waiver window (next)
