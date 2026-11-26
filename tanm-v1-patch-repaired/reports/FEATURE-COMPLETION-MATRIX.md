# Feature completion matrix

Statuses: PASS / FAIL / NOT TESTED / BLOCKED / PARTIAL (defined in TEST-REPORT.md). **No feature is marked complete: none can be, because the build, database, HTTP layer and browser could not be run.** "Logic" = executed against the in-memory database double; "Render" = server-rendered with a fixture API.

| # | Feature group | Frontend | Backend logic | Database | Authn/authz | Validation | Errors/empty states | Responsive | A11y | Overall |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Public website and navigation | Render PASS | PASS (content visibility, search) | BLOCKED | PASS (public vs private) | PARTIAL | PASS (API-down render) | NOT TESTED | PARTIAL (static + contrast) | **PARTIAL** |
| 2 | Authentication and account | Render of first state only | PASS | BLOCKED | PASS (sessions, reset) | DTO NOT TESTED | PARTIAL | NOT TESTED | PARTIAL | **PARTIAL** |
| 3 | Partnership applications | first render only | PASS (incl. races) | BLOCKED | PASS | DTO NOT TESTED | PARTIAL | NOT TESTED | PARTIAL | **PARTIAL** |
| 4 | Partnership administration | first render only | PASS | BLOCKED | PASS (guard matrix) | DTO NOT TESTED | PARTIAL | NOT TESTED | PARTIAL | **PARTIAL** |
| 5 | Partner portal | first render only | PASS (isolation) | BLOCKED | PASS | PARTIAL | PARTIAL | NOT TESTED | PARTIAL | **PARTIAL** |
| 6 | Online giving | first render only | PASS (webhook, settlement) | BLOCKED | PASS | PARTIAL | PARTIAL | NOT TESTED | PARTIAL | **PARTIAL**; Paystack BLOCKED |
| 7 | Manual giving | first render only | PASS | BLOCKED | PASS | PARTIAL | PARTIAL | NOT TESTED | PARTIAL | **PARTIAL** |
| 8 | Receipts and statements | first render only | PASS (verified-only totals) | BLOCKED | PASS (own data) | PASS | PARTIAL | NOT TESTED | PARTIAL | **PARTIAL**; print-to-PDF NOT TESTED |
| 9 | Financial administration | first render only | PASS (atomic audit, separation of duties) | BLOCKED | PASS | PARTIAL | PARTIAL | NOT TESTED | PARTIAL | **PARTIAL**; no reversals (U-01) |
| 10 | Events and registration | Render PASS | PASS | BLOCKED | PASS | PARTIAL | PASS | NOT TESTED | PARTIAL | **PARTIAL** |
| 11 | Media and resources | Render PASS | PASS (access levels) | BLOCKED | PASS | PARTIAL | PASS | NOT TESTED | PARTIAL | **PARTIAL**; upload over HTTP NOT TESTED |
| 12 | CMS and content administration | first render only | PASS (workflow, consent) | BLOCKED | PASS | PASS (content engine) | PARTIAL | NOT TESTED | PARTIAL | **PARTIAL** |
| 13 | Notifications | first render only | PASS (atomic, after-commit email) | BLOCKED | PASS | PARTIAL | PARTIAL | NOT TESTED | PARTIAL | **PARTIAL**; email BLOCKED; automatic reminders not built (U-13) |
| 14 | Reporting | first render only | NOT TESTED (queries not unit-tested) | BLOCKED | PASS (guard) | NOT TESTED | PARTIAL | NOT TESTED | PARTIAL | **NOT TESTED** (logic); only authorization verified |
| 15 | User and role administration | first render only | PASS (guard rails, atomic) | BLOCKED | PASS | PARTIAL | PARTIAL | NOT TESTED | PARTIAL | **PARTIAL** |
| 16 | Audit logs | first render only | PASS (entries, stripping, atomicity) | BLOCKED | PASS | n/a | PARTIAL | NOT TESTED | PARTIAL | **PARTIAL** |
| 17 | Settings and integrations | first render only | PASS (atomic audit) | BLOCKED | PASS | PARTIAL | PARTIAL | NOT TESTED | PARTIAL | **PARTIAL**; Paystack, SMTP, storage BLOCKED |

Notes: "PARTIAL" validation = business-rule validation executed; the class-validator DTO layer was stubbed. Reporting queries (groupBy/aggregate, CSV export) have no executed tests; only their permission checks do.
