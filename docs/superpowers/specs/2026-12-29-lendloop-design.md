# LendLoop | Product and engineering design

**29 December 2026 · For review · Fluence International, Inc.**

A neighbor needs a drill for the weekend. They can find one without opening an account, request it after signing in, and see the lender's decision immediately. The lender can tell who has the drill, when it is due and whether a reminder went out. A failed email must never undo an approved loan.

The six-page technical brief supplies the stack, roles, data boundaries and workflow contracts. The portfolio approach is approved. The interaction details, operational choices and extensions below are proposals for review.

## Approaches

| Scope | What a reviewer can evaluate | Tradeoff |
| --- | --- | --- |
| Brief only | Core lending and automation requirements | Less evidence of interaction design and failure recovery |
| Portfolio grade, selected | Working application, original identity, reproducible scenarios, tested permissions, workflow exports and short film | More effort on polish and reproducibility |
| Production extension | Managed queues, centralized secrets and distributed monitoring | Requires infrastructure beyond the take-home |

Success means a reviewer can follow the same loan from a public search to a confirmed return, inspect the role checks and reproduce a duplicate callback safely. The submission covers one shared community. Payments, chat, location tracking, public profiles, ratings, file uploads, recurring reservations and live infrastructure provisioning stay outside this release. No fake activity, fabricated verification or production compliance claims.

## Experience

Open directly on the tool board. Give the search field and useful inventory the first screen. An original continuous line forming two interlocking handles identifies LendLoop, with a legible wordmark and a small monochrome variant. Use warm paper, dark pine ink and a bright citrus accent with dark text. Pair a compact sans serif for labels with an expressive serif for headings. Category illustrations use simple technical linework and never imply a photograph of the listed item.

```text
LendLoop                                     Sign in
What do you need to borrow?
[ Search tools by name                             ]
All   Power tools   Garden   Kitchen   Camping   Other

Cordless drill 18V        Power tools      View tool
Pruning shears            Garden           View tool
```

- **Board /** — Search and category filters work with public names and categories alone. Show only active listings, including borrowed tools. A guest choosing a tool sees a sign-in explanation and returns to that detail after Clerk authentication. Avoid counts or sorting that reveal availability. Signed-in users see availability, condition, description and trusted status. Show names to loan participants only, with pickup arranged outside the app by neighbors who already know how to reach one another. No address collection.
- **Tool /tools/[id]** — Use a full page with a clear back link, date fields, a readable summary and Request to borrow. Owners get Edit listing. Borrowed items explain why requests are closed. Preserve entered dates on a conflict and refresh availability. Deleted and inaccessible records use the same unavailable message.
- **My listings** — Create, edit and retire tools. Require a trimmed name (2–80 characters), category, condition and description (1–500 characters). Explain that names are public and forbid personal details. Reject obvious email, phone and link patterns in names, render plain text and provide admin moderation. Free text cannot guarantee anonymity. Keep descriptions free of contact and pickup details. Lock edits and deletion during an approved loan.
- **My requests / Incoming requests** — Show tool, other participant, UTC dates, status and a chronological activity view including reminder count and last successful reminder. Lenders confirm approval, decline or return against a named tool and borrower. Explain competing declines before approval. A pending request never appears approved before server confirmation.
- **Admin** — Separate protected view for all loans, listing moderation including deleted history, trusted-lender toggles and sanitized automation outcomes. A badge means an administrator marked this member as trusted. It confers no permissions.

On phones, stack rows and forms, keep the primary action reachable and put account destinations in a labeled menu. On desktop use a wider list and detail layout. Include loading, empty inventory, no matches with Reset filters, offline, permission denied and retry states. Use semantic controls, keyboard navigation, focus restoration, announced errors, text status labels, visible focus, reduced motion, 44px targets and WCAG AA contrast. Check at 320, 768 and 1440px and 200% zoom.

## Architecture and boundaries

```mermaid
flowchart LR
  Guest --> Web[Next.js App Router]
  Member --> Web
  Web --> Clerk
  Clerk -->|JWT via browser| Convex
  Web <-->|Reactive queries and mutations| Convex
  Convex -->|Scheduled signed event| N[n8n in Docker]
  N -->|Scoped overdue read and signed outcomes| Convex
  N --> Mail[SMTP test inbox]
```

Next.js and TypeScript own navigation and presentation. Convex owns validation, authorization, persistence and transactions. Use Clerk's Convex integration with issuer and audience validation. On authenticated entry, upsert by verified subject using an indexed transactional lookup. Source display name and verified primary email from trusted Clerk data through a server-only sync. Require a verified email before lending or requesting. Refresh on sign-in and before dispatch, failing closed when the address is unavailable. Never accept identity, role, recipient or owner overrides from browser input.

Default new accounts to user. Bootstrap admins through a documented internal operation restricted to deployment operators using a known Clerk subject. Recheck stored permissions on every protected call. Admins can act as ordinary owners of their own tools. On other loans they have read-only access to tool, dates, status and opaque participant IDs. Omit names and email from that projection. No role switcher in the app.

### Records and access paths

Use Convex runtime validators on arguments and returns, explicit field projections and bounded pages. Begin with indexed category and active-state filters plus name search. Keep secrets and email addresses out of browser results, logs and persistent event payloads.

| Record | Fields and lookups |
| --- | --- |
| users | clerkId, displayName, role (user/admin), isTrustedLender. Index clerkId. Resolve email server-side by subject. |
| tools | ownerId, name, category (power_tools, garden, kitchen, camping, other), condition (new, good, fair), description, isAvailable, isDeleted. Index owner, active/category and searchable name. |
| loans | toolId, ownerId, borrowerId, startDate, endDate, status, lastReminderAt optional, reminderCount initially zero. Index owner, borrower, tool/status and status/endDate. |
| loanEvents | Immutable loanId, actor or system, transition, time, tool name snapshot and reason. Index loan/time. Participants and admins only. |
| deliveries | Event key, loan, event reference, recipient user ID, state, attempts and lease expiry. Index key and state/time for retry recovery. |
| automationLogs | idempotencyKey, optional loanId, eventType (request_notification, overdue_reminder, workflow_error), status (sent/failed), time and sanitized code. Index key and loan/time. |

Enforce uniqueness by reading the indexed key and writing in one transaction. Public tools.listPublic returns only _id, name and category. Authenticated tool lists omit deleted records except for admin moderation. Private dashboards derive the caller from the session. Only admins may call loans.listAll or users.setTrustedLender. Test access directly through backend functions.

### Loan invariants

Use UTC calendar dates stored as epoch milliseconds. Start may be today or later, end is inclusive and may equal start. A loan is overdue at midnight UTC following its end date. Display the time basis near date inputs. Approval reserves the tool immediately even for a future start, matching the single availability flag.

| Operation | Preconditions | Atomic result |
| --- | --- | --- |
| Request | Active available tool, different owner, valid dates, no pending request by this borrower for this tool | Create pending loan, notify owner |
| Approve | Owner, pending, available, end not passed | Approve one, mark unavailable, decline all other pending requests and notify each borrower |
| Decline | Owner, pending | Decline and notify borrower |
| Return | Owner, approved | Mark returned, restore availability and notify borrower |
| Retire | Owner or admin, no approved loan | Soft-delete, mark unavailable, decline pending requests and retain history |

Cap pending requests per tool at 25 to bound transaction work. Before checking the cap or duplicate requests, decline expired pending requests on the next request using a system event. Until then the owner can decline them manually. Declined and returned are terminal. Each transition appends history and schedules a delivery in the same transaction. Concurrent approvals recheck the same tool and loan records. One wins, the other caller receives a conflict and current state. Deny invalid operations without side effects.

## Automation contract

Keep three importable JSON exports under n8n/workflows. Pin the tested n8n image and document import, credential binding, error workflow selection and activation. Use a local SMTP capture inbox by default. For hosted Convex, configure a reachable HTTPS webhook URL. A cloud action cannot use the developer's localhost. Keep the editor private and expose only required webhook paths.

1. **lendloop-request-notification.json** receives POST events containing eventId, loanId, toolName, status, recipientEmail and dueDate (ISO UTC). Validate before sending. Claim the event atomically via a signed Convex endpoint, then send and post a signed outcome. Use a stable event ID across retries. Record delivery separately from loan status.
2. **lendloop-overdue-reminders.json** runs at 09:00 UTC. GET /api/overdue-loans uses a dedicated read-only bearer token and paginated results containing just loan ID, tool name, verified recipient and due date. Claim each reminder with a signed POST before sending, rechecking overdue state. POST /api/loans/reminder-status with loan ID, outcome and key reminder:{loanId}:{YYYY-MM-DD} based on the UTC run date. Only the first successful result for a valid claim increments the count and sets lastReminderAt. Preserve failed attempts separately. Accept delayed outcomes against the original claim.
3. **lendloop-error-handler.json** handles both workflows. Send only execution ID, allowlisted node name and normalized error code to a signed error endpoint. Restrict error visibility to admins. Disable persistence of sensitive execution data. If Convex is unreachable, surface failure in n8n and reconcile stale deliveries.

Sign timestamp, a period and exact raw UTF-8 body with HMAC-SHA256. Use X-LendLoop-Timestamp (Unix seconds) and X-LendLoop-Signature (hex). Verify before JSON parsing with a platform cryptographic verification primitive, reject malformed inputs and timestamps beyond ±300 seconds. Use independent directional secrets, authenticated endpoint-specific event types and stable idempotency keys. Authenticate overdue GET separately as specified. Return success for identical completed retries, reject conflicting payloads, and never echo secrets.

Retry transient failures three times after 2, 4 and 8 seconds with fresh signatures. Retry a failed write-back independently of email. Suppress parallel sends with a short claim lease. When SMTP acceptance is ambiguous, flag for review instead of blindly resending. Exactly-once accounting is achievable here. SMTP delivery can remain uncertain after a crash. Document manual reconciliation.

## Review package and acceptance

- README with prerequisites, local startup, environment ownership, Clerk configuration, Convex setup, n8n import, seed/reset instructions limited to development, test commands and troubleshooting. Provide placeholder values only. Separate deployment secrets, Docker secrets and public browser settings.
- Reproducible fixtures for two borrowers, an owner, an admin and an overdue loan. Map test identities to real development accounts. Provide a recorded walkthrough for reviewers without service credentials. Keep production authentication intact.
- Architecture and sequence diagrams, role matrix, threat model, workflow examples and production notes covering queues, observability, retention, key rotation and edge controls. State verified results separately from planned checks.
- A captioned 45–60 second HyperFrames walkthrough using synthetic data and actual application views. Show discovery, request and approval. Cut to a clearly labeled earlier overdue loan for reminder evidence, then return to the original loan for check-in. No real email, credentials or personal data in footage.
- Automated unit and Convex integration tests for date boundaries, access by every role, public response shape, self-borrowing, duplicate requests, simultaneous approvals, soft deletion, invalid transitions and audit consistency.
- Workflow contract tests for malformed, altered, stale and repeated messages, bearer scope, duplicate runs, retry exhaustion and sanitized failures. Import all three workflows into Docker and verify email capture plus callback accounting against a configured development environment.
- Run type checks, lint, production build and browser tests through guest, borrower, owner and admin journeys. Verify keyboard and mobile use. Record external checks as pending when credentials or connectivity prevent execution.

The builder chooses exact compatible versions, component structure, typography licenses, testing libraries and internal endpoint names. Keep the documented public contracts stable. Deployment, external email delivery and publication are outside this review.
