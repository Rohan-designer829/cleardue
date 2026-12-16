# Deployment and operations

## Configuration

| Server variable | Use |
| --- | --- |
| DATABASE_URL | Runtime PostgreSQL URL. Use a TLS connection and a pooler in transaction mode for serverless hosting. The driver disables prepared statements |
| MIGRATION_URL | Optional direct migration connection for an operator running the migration. Keep it outside the hosted runtime |
| SUPABASE_URL | Project API URL for authentication |
| SUPABASE_PUBLISHABLE_KEY | Project publishable key used by the server Auth adapter. Never use a service-role key here |
| APP_ORIGIN | Optional exact https origin, without a trailing slash. The default uses the current request host. Pin each environment if using a trusted custom domain |
| LOCAL_AUTH | Development-only loopback credential adapter. Set to 1 only on your own isolated development machine. Vercel disables it |

## New hosted environment

1. Use an empty, dedicated PostgreSQL or Supabase project. Back up any existing data first. On Supabase enable email and password signup with email confirmation. Set the site URL to the canonical production origin. Configure Auth email delivery and allowed redirect URLs.
2. Apply the SQL migration from supabase/migrations as the database owner using the Supabase SQL editor, or set MIGRATION_URL in a private local environment and run `npm run migrate`. Confirm the runtime role was created. Keep the cleardue schema private. Do not expose it through the browser Data API.
3. The runtime login needs access to the private account, session, invitation, membership and organisation tables. Ledger transactions switch to the non-owner cleardue_runtime role with transaction-local actor and space IDs. Use a dedicated restricted login with only the required grants and authentication policies. Never supply database credentials to the browser.
4. Import the repository into Vercel as Next.js at the repository root, Node 24. Run the standard `npm run build`. Set server variables for production on Vercel and use a different database for preview deployments. Never commit local environment files. Rebuild after setting variables.
5. Verify the homepage, /demo, /welcome and /api/workspace. A logged-out GET returns connection configuration only. Without configuration the public site serves a fictional in-memory demo. Configured state alone is not a database health check. Test verified authentication, create a disposable tenant and repeat the acceptance workflow before admitting financial data.

## Data and recovery

The migration creates organisations, memberships, accounts, invitations, sessions, throttle, customers, invoices, ledger_entries, blockers, audit_events and command_log. Tenant composite keys prevent links across workspaces. Payloads store typed records with database-generated link and amount columns. The API acquires an organisation lock, verifies the expected revision and records an idempotency key in the same transaction as each financial mutation. New payments and credit notes require unique references. Payment and audit rows are append-only for the application. Workspace members can see their workspace records and member emails. A case owner is an assignment label only.

Store encrypted backups outside the web runtime. Before upgrades, take a verified snapshot and restore to a separate staging project. Check membership access, row counts, ageing totals, receipts, reversal pairs and the newest audit event. Preserve the old environment during cutover. For a rollback, pause writes, return the app to the last compatible build, restore to a separate database when necessary, reconcile any later writes and then change the server URL. Do not drop the ledger or edit audit records to correct a posting. A restoration drill is still required.

If a credential leaks, disable the affected connection, rotate the secret at its provider, update the server environment, redeploy and review account and audit logs. Revoke active sessions for affected accounts. The API emits an opaque error reference without financial payloads. Set alerts for 5xx errors, failed logins and database saturation. Plan periodic cleanup of expired sessions, rate buckets and invitations. Sessions last eight hours. Production hardening includes request-size limits at the edge, stronger CSP nonces and checking hosted identity revocation during an active session.

## Optional integrations

Leave all external services disconnected by default. The settings screen lists their state. A messaging adapter needs an authorised sender, opt-in and template validation, quiet hours, review or approved rule, a delivery ledger and signed callbacks. Stop on disputes, settlement or opt-out. A payment adapter needs a separate webhook endpoint, signature and timestamp checks, replay-safe identifiers and reconciliation tests. A model adapter needs a structured schema, scoped retrieval, evidence citations and human approval. Treat all incoming text as untrusted. Keep provider credentials in server secrets and review retention and applicable obligations before activation.
