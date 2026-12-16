# Release coverage

Local QA on 16 December 2026 used Node 24, PostgreSQL 17 and headless Chromium against a production Next.js build. Six unit and integration tests and six browser and HTTP tests passed. No payment or messaging provider was called.

| Area | State | Evidence or dependency |
| --- | --- | --- |
| Account, onboarding and workspace switching | Implemented and tested locally | Signup, login, logout, reload, invitation use, cross-tenant read and write denial, including a direct RLS check |
| Customers and invoices | Implemented and tested | Creation, terms, tax arithmetic, duplicate prevention, invoice payment history and remaining balance |
| CSV import | Implemented and tested | Mapping, quoted values, validation, duplicates in-file and on re-import, amount display |
| Manual payments | Implemented and tested | ₹10,000 issued, ₹4,000 paid, ₹6,000 remaining across views, ₹6,001 rejected, final ₹6,000 paid, no reminder. Repeated keys return existing state. Concurrent attempts allow only one posting |
| Credits, reversals and voids | Partially tested | Unit coverage for credit and reversal integrity and roles. Void, editing, archiving, draft issuance and customer statements need additional browser coverage |
| Action centre | Implemented and tested | Recorded evidence, unknown cause, editable saved draft, snooze, reopen, resolve, consent and dispute suppression. Owner is a text label, not delegated access |
| Reporting | Implemented and tested | Ageing boundaries, due today, time zones, report totals, as-of revisions, currency lock and CSV export. Historical labels use current customer names. DSO stays unavailable without complete credit sales |
| Interface | Implemented and tested | Keyboard search and Escape, mobile navigation, desktop and responsive widths from 320 to 1440 px. Automated axe checks of the dashboard and public page cover selected WCAG 2.0 and 2.1 A and AA rules. No certification or full manual accessibility audit |
| Hosted authentication | Implemented, separate verification required | Needs Supabase Auth with email verification, a migrated PostgreSQL project and server environment. MFA, password recovery and member revocation UI remain open |
| Marketing | Partly implemented | Landing page, example workflow, proposed pricing, FAQ, self-service demo. A managed inbox and lead handling are needed for contact and scheduled demos |
| External messaging | Planned | Needs authorised sender, opt-in evidence, templates, outbound and incoming webhooks, queue, delivery statuses, quiet hours, limits and failures. There is no send endpoint |
| Integration failure and webhook replay | Planned | Unknown commands, including send and webhook, are rejected. There is no live provider adapter to test. Add signature checks, replay storage, outage fixtures and retry tests before enabling one |
| Documents, OCR and portal | Planned | Needs private object storage, scanning and quarantine, expiring links, extraction provenance, portal identity and review queues. Evidence is entered as text |
| LLM, advanced forecasting and AI evaluation | Planned | Suggestions use fixed rules. Evidence text is inert. No external model, classification, training, accuracy, privacy or cost evaluations. Implement tenant-scoped retrieval and structured review before enabling a model |
| Payment links, accounting and banking | Planned | Needs provider and ledger connections, webhook verification, reconciliation, multi-invoice and unapplied allocations, refunds, disputes with financial adjustments and approval policy |
| Automation and billing | Planned | Needs durable jobs, idempotent workers, retry and dead-letter handling, plan entitlements, billing provider, invoices, cancellation, retention operations, managed support and usage tracking |
| Operational assurance | Planned | Load tests, independent controls review, vendor and legal review, production backups and restore drills, monitoring, rotation, accessible keyboard and screen-reader walkthroughs |

## Product and architecture choices

The product emphasises getting one invoice imported and its first blocker resolved. No behavioural analytics are sent. Scheduled receipts use contractual due dates. Collections after an intervention do not establish causation.

Customer records embed one billing contact. Invoices store an aggregate net, tax, discount and description. A common append-only ledger distinguishes payments, credits and reversing entries. The current blocker lives on its own record and earlier versions remain in activity history. Bulk imports are atomic and leave an activity entry per row and per batch. There are no inactive mock tables for unconnected integrations.

A single typed workspace command API keeps the browser sandbox and server-backed product on the same business rules. API snapshots load the selected tenant’s full records. Client-side sorting, search and pagination suit small portfolios. A 20,000 invoice arithmetic limit is not a tested capacity. Move to bounded server queries and precomputed aggregates before scaling. Review Vercel response sizes before importing large datasets.
