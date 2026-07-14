# Amazon Seller Profit Optimizer

A live profitability and pricing decision tool for Amazon Australia sellers — enter product cost and pricing details and instantly see fees, profit, margin, ROI and pricing recommendations.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/profit-optimizer/` — the app itself: `index.html`, `src/style.css`, `src/script.js`, `public/data/categories.json` (Amazon AU referral fee tiers by category).

## Architecture decisions

- The Profit Optimizer is intentionally plain HTML/CSS/vanilla JS (no React/Vue/Angular), per explicit user requirement. It runs inside the shared react-vite artifact scaffold purely as a static bundler/dev-server host — the scaffold's React files were removed and are not used.
- No backend/database is used for this app — all calculations are client-side and category fee data is static JSON, never hardcoded in JS.

## Product

- **Amazon Seller Profit Optimizer** — lets Amazon Australia sellers enter category, price and costs and instantly see referral/advertising/affiliate/fulfilment fees, net profit, margin, ROI, break-even price, a business health score with recommendations, and a target-margin pricing table.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
