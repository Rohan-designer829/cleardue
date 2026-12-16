# ClearDue AI

A Next.js receivables workspace for service teams. Review outstanding invoices, document blockers, record payments and export balances in the organisation’s currency. The product uses deterministic suggestions. It does not deliver external reminders or transfer money.

## Start locally

Use Node 24 and npm. Run the following for a fictional in-memory demo at [the demo route](http://127.0.0.1:3000/demo). Reloading clears sandbox changes. No credentials are needed.

```sh
npm ci
npm run dev
```

For persistent development accounts, install Docker with Compose and run these commands in a fresh checkout. They create a new local environment file, so preserve any existing configuration first.

```sh
export CLEARDUE_DEV_PASSWORD="$(node -p "require('node:crypto').randomBytes(24).toString('hex')")"
docker compose up -d --wait
printf "DATABASE_URL=postgres://postgres:%s@127.0.0.1:5477/cleardue\nLOCAL_AUTH=1\n" "$CLEARDUE_DEV_PASSWORD" > .env.local
npm run migrate
npm run dev
```

Open [the account page](http://127.0.0.1:3000/welcome), choose **Get started**, create an account and enter your organisation details. The local adapter uses salted scrypt and does not verify email ownership. Keep it on loopback and use test data. It is disabled on Vercel. For a hosted workspace, see [operations](docs/operations.md).

## Use the product

1. Add a customer, enter their billing address and select only confirmed reminder channels. For a bulk import, choose **Invoices → Import CSV** and download the template. The preview checks amounts, dates, currency, duplicate numbers and column mapping. It accepts up to 500 rows and 500 KB. A single error blocks the import. New contacts begin with no permissions.
2. Create a draft or issue an invoice. Enter exact tax amounts after reviewing the calculation in your accounting system. Due today counts as current. The **Overview** period controls collections and trends. Open balance cards are current snapshots.
3. Review the **Action centre**. Record evidence and an owner. Draft an editable reminder for a permitted channel, snooze the case, or resolve with a note. Disputed and settled accounts cannot create reminder drafts.
4. Record a verified-by-you payment reference against an invoice. Each receipt is marked manual. Amounts cannot exceed the balance. Admins may post credit notes, reverse entries or void an invoice with no posted entries. There is no hard delete of financial history.
5. Compare totals in **Reports**, check the as-of date and export the detailed CSV. Historical reports use issue dates, dated entries, revisions and previous blocker records. Backdated entries restate earlier balances. The start date controls collections. The scheduled 30-day total excludes disputes. It is not a probability forecast.
6. Use **Settings** to create an invitation code. Give it privately to the intended recipient. Codes expire in 48 hours, require the invited email and work once. Auditors can view and export. Operators can manage customers, invoices and receipts. Admins also control settings, invitations, credits, voids and reversals.

## Verification

Use a disposable local database. Tests insert fictional accounts and financial rows. Run the database migration first. Set TEST_DATABASE_URL to the local test connection to enable integration tests.

```sh
export TEST_DATABASE_URL="$(node --env-file=.env.local -p 'process.env.DATABASE_URL')"
npm run check
npm test
npm run build
npx playwright install chromium
npm run e2e
```

The browser suite starts the production build on loopback port 3022. Set CHROMIUM to use an existing Chromium executable. The release gate includes local database tests, API checks and desktop and mobile browser flows. See [QA and feature coverage](docs/coverage.md).

## Source map

| Location | Purpose |
| --- | --- |
| app/api/workspace/route.ts | Same-origin JSON endpoint, validation, session cookie and typed errors |
| lib/model.ts | Money, statuses, ageing, permissions, report and command types |
| lib/service.ts | Shared pure mutation logic. Only the server persists live changes |
| lib/server.ts | Auth adapters, membership checks, ledger transactions and append-only history |
| lib/sample.ts | Temporary sample workspace with fictional invoices, payments and evidence |
| components | Application shell, marketing site, charts, tables, dialogs and forms |
| supabase/migrations | PostgreSQL schema and tenant policies |
| docs/openapi.json | OpenAPI 3.1 request schema. Regenerate with node --import tsx scripts/openapi.ts |
| docs/design.md | Component and token handoff |
| tests | Unit, integration, HTTP, accessibility and browser checks |

This release is for evaluation. Review the [remaining work and dependencies](docs/coverage.md) before handling customer financial information.
