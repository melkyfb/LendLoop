# Security and threat model

LendLoop protects member identities, loan history, control of each listing, reminder counts and credentials for Clerk, Convex and automation. It assumes a single community, trusted deployment operators, a private n8n editor and a private SMTP capture network. The [architecture](architecture.md) describes the data flows. These are design assumptions and source-based scenarios. See [verification](verification.md) for checks actually performed.

## Role matrix

A lender is a member acting on a tool they own. A borrower is a member requesting someone else's tool. Admins retain ordinary participant rights.

| Operation                                                   | Guest              | Member                                                                    | Admin                               |
| ----------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------- | ----------------------------------- |
| Search tools                | Available only, ID, name, category | Also condition, description, availability, own-tool flag and lender badge | Same as member                      |
| Create or request                                           | No                 | Create as self, request another member's available tool                   | Same as member                      |
| Edit or retire an available tool                            | No                 | Own only                                                                  | Any active listing                  |
| Retire a borrowed tool | No | No | Yes, preserving the active loan |
| Inspect retired listings                                    | No                 | No                                                                        | Yes                                 |
| Approve, decline, mark returned                             | No                 | Owner only                                                                | Owner only                          |
| Read loan history                                           | No                 | Own incoming and outgoing, with counterpart name                          | Also all loans with participant IDs |
| List members, change trusted badge, inspect automation logs | No                 | No                                                                        | Yes                                 |
| Promote to admin or run fixtures                            | No                 | No                                                                        | Deployment operator only            |

The trusted badge is informational. The live admin loan and badge views use opaque member IDs. These allow correlation across loans. Neither projection includes email. Admin logs show the latest 100 sanitized outcomes. The member directory returns only IDs and trust flags in pages of up to 100 members. See [users](../convex/users.ts#L58), [loans](../convex/loans.ts#L128) and [automation](../convex/automation.ts#L39).

## Boundaries and risks

The following scenarios are prioritized by potential harm and who could reach the affected interface.

**Unauthorized decisions and account elevation.** A signed-in member can bypass the interface and submit arbitrary record IDs directly to Convex. [Auth configuration](../convex/auth.config.ts) binds the issuer and audience. [Server-side sync](../convex/users.ts#L13) resolves the verified primary address and display name from Clerk using the authenticated subject. New accounts default to user. [Loan decisions](../convex/loans.ts#L64) check the caller, owner, state and availability inside the transaction. [Listing edits](../convex/tools.ts#L133) allow admin moderation. Role promotion is an internal operation. Protect deployment credentials and verify subjects before promotion.

Primary address verification runs at sync and for recipient lookup. Require a verified email claim in the Clerk token for listing creation, loan requests and approval. [Member checks](../convex/users.ts#L58) rely on the token and stored account. They do not contact Clerk on every mutation. A changed verification or lock state may therefore take time to affect an existing session. Add revocation handling and test account changes before relying on immediate suspension.

**Exposure of recipients or forged automation.** An external caller could submit forged events, replay receipts or seek the overdue borrower list. [Convex](../convex/lib/signing.ts) and [the worker](../n8n/lendloop.cjs) authenticate POSTs using HMAC-SHA256 over Unix seconds, a period and the exact UTF-8 body. They check a ±300 second window and compare signatures before parsing the signed JSON. [Callbacks](../convex/http.ts#L53) check type and fields for each path. The separate bearer token grants overdue reads including addresses. Possession of that token alone cannot authorize writes.

The time window permits repeated messages. [Atomic claims and outcomes](../convex/automation.ts#L88) bind a key to a loan and prevent duplicate successful accounting. They cannot establish that a compromised worker actually sent mail. The event signer is trusted for notification content and recipient. A stolen callback secret could falsify outcomes for known claims. Use TLS and restrict which operators can read either side's environment.

**Worker compromise and mail privacy.** [Compose](../docker-compose.yml) enables environment access in n8n Code nodes. All three workflows run with access to the shared credentials. Only trusted operators should edit workflows, install modules or access Docker. Successful, failed and manual execution saving are disabled in Compose. Live executions, upstream logs and Mailpit can still reveal message data. Keep Mailpit on a private development host. Clear test messages after use. Use authenticated, encrypted transport for external mail.

**Public disclosure through free text.** Anyone can enumerate [public catalog fields](../convex/tools.ts#L52). The [listing validator](../convex/tools.ts#L104) blocks obvious contact patterns in names. Members can still disclose information in names or descriptions. Avoid contact and pickup details, review reports promptly and arrange pickup separately. Soft deletion retains historical snapshots. Removing a listing cannot retract prior email or cached copies.

**Resource exhaustion and missed notifications.** Public requests can consume search, workflow and identity-service capacity. Page bounds and the pending-request cap limit individual transactions. They cannot prevent repeated traffic. Callback length is checked after reading the body. Rate-limit at the edge, bound request sizes before buffering, and restrict ingress to required methods and paths. Monitor direct Convex traffic too. For ambiguous mail acceptance follow [delivery recovery](architecture.md#recover-a-delivery).

## Deployment checklist

- Enforce live public settings at build time. The [demo provider](../app/providers.tsx) trusts browser storage and permits persona selection. Never use it for real records. Keep the [fixture guard](../convex/fixtures.ts#L14) unset outside isolated development.
- Store secrets in managed configuration. Generate independent values per environment and direction. For rotation pause triggers, drain in-flight work, update both sides, recreate workers, verify a synthetic delivery and resume. There is no overlapping-key window. Revoke exposed credentials promptly and reconcile interrupted claims.
- Restrict editor and dashboard access, maintain audited backups and set retention limits for retired tools, loan events, delivery records, logs and inbox data. Preserve claim keys for the full retry and reconciliation period. The app has no automatic retention policy.
- At larger scale, introduce a durable work queue with bounded concurrency, delayed retries and a dead-letter review process. Preserve original keys across workers. Alert on overdue scan gaps, queued age, expired claims, callback failures and identity-service errors. Use independent monitoring when Convex itself is unavailable. Exclude raw payloads, email addresses, tokens and signatures from telemetry.
