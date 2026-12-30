# How a loan moves through LendLoop

One community shares one catalog. The Next.js App Router renders the board, tool pages and dashboards. In live mode the browser subscribes directly to Convex through [the Clerk bridge](../app/live.tsx). Convex owns the loan state. The browser-only [demo](../app/demo.ts) implements the same interface with synthetic data and no external effects.

```mermaid
flowchart LR
  Web[Next.js browser client] -->|Sign in| Clerk
  Web <-->|JWT, mutations and reactive queries| Convex
  Convex -->|Resolve verified primary email| Clerk
  Convex -->|Scheduled HTTPS POST| Notify[n8n Notify]
  Remind[n8n Remind] -->|Overdue pages| Convex
  Notify & Remind -->|Claims and outcomes| Convex
  Notify & Remind -->|SMTP| Mailpit
  Notify & Remind -->|Workflow exception| Report[n8n Report]
  Report -->|Normalized error| Convex
```

## Local dispatch

In the [Docker stack](local-stack.md), n8n receives webhooks and schedules recurring jobs. Redis coordinates work between two n8n workers. An execution can be retried after a worker failure, so each workflow still checks its Convex delivery claim before sending mail. The diagram shows logical workflow calls independent of worker placement.

## State and consistency

[Schema](../convex/schema.ts) indexes users by Clerk subject and tools by owner, active state and category. Name search filters active listings. Loans have owner and borrower indexes for dashboards, tool/status for competing requests and status/end date for overdue scans. Loan events preserve a tool name snapshot and transition history. Deliveries track attempts and claims. Automation logs track outcomes independently.

[Loan mutations](../convex/loans.ts) store dates at UTC midnight in milliseconds. Both dates must be today or later when requesting. The end is inclusive, so a one-day loan is valid and becomes overdue the following UTC midnight. Approval reserves the tool immediately even if the start is in the future.

```mermaid
sequenceDiagram
  participant B as Borrower
  participant C as Convex
  participant L as Lender
  participant N as n8n
  B->>C: Request available tool
  C->>C: Insert pending loan, event and queued delivery
  C-->>L: Reactive incoming request
  C->>N: Scheduled owner notification
  L->>C: Approve selected request
  C->>C: Reserve tool and decline competing requests atomically
  C-->>B: Updated status
  C->>N: Separate delivery for each affected borrower
  L->>C: Confirm return
  C->>C: Mark returned and restore availability
  C->>N: Scheduled borrower notification
```

A borrower can have one pending request per tool and cannot borrow their own tool. A successful new request closes expired pending requests before enforcing a limit of 25 current requests. An owner can decline a pending request manually. Convex transactions recheck the same tool and loan records on competing approvals. Once one wins, the competing request is no longer pending. Returned and declined loans are terminal.

[Listing retirement](../convex/tools.ts) soft-deletes the tool and declines pending loans. Editing is locked while approved. An administrator may retire a borrowed tool. The owner can still confirm return, and the retired listing remains hidden. Every normal transition [appends history and schedules a delivery](../convex/lib/events.ts) in the mutation. Network calls happen after commit. The diagram shows logical order, and delivery may lag or arrive out of order.

## One reminder per UTC run date

```mermaid
sequenceDiagram
  participant R as n8n Remind
  participant C as Convex
  participant M as Mailpit
  R->>C: 09:00 UTC GET /api/overdue-loans with bearer token
  C-->>R: Approved overdue loans with verified addresses and cursor
  loop Each result across all pages
    R->>C: Signed POST /api/claim with daily key
    C->>C: Recheck status, due date and key
    alt Claimed
      R->>M: Send plain text
      M-->>R: SMTP result
      R->>C: Signed POST /api/loans/reminder-status
      C->>C: Record outcome and count first success only
    else Already claimed or ineligible
      R->>R: Skip send
    end
  end
```

[HTTP routes](../convex/http.ts) return up to 20 loans per overdue page. Follow the cursor until isDone even when filtering unverified addresses leaves an empty page. A return before the claim prevents a reminder. A return after the claim can race with SMTP.

For example, Notify receives this event. IDs here are illustrative. A real claim needs a matching queued record.

```json
{
  "eventId": "eventA",
  "loanId": "loanA",
  "toolName": "Cordless drill",
  "status": "approved",
  "recipientEmail": "maya@example.test",
  "dueDate": "2026-12-28T00:00:00.000Z"
}
```

Notify uses eventA for its claim and result. For the same loan still outstanding the next day, Remind would submit these two separate POST bodies in order, with SMTP between them only when the claim succeeds.

```json
{ "type": "claim", "key": "reminder:loanA:2026-12-29", "loanId": "loanA" }
```

```json
{
  "type": "reminder",
  "key": "reminder:loanA:2026-12-29",
  "loanId": "loanA",
  "status": "sent"
}
```

See the [contract](contract.md) for headers and routes. [The worker](../n8n/lendloop.cjs) retries transient transport errors after 2, 4 and 8 seconds. Callback retries use fresh signatures and keep the key. They do not repeat SMTP. A sent receipt records the claim time as the reminder time. A delayed receipt cannot move that time backwards.

## Recover a delivery

1. In Admin, identify the time, event type and code. A deployment operator can correlate the loan, event, delivery key and automation logs in Convex. Keep addresses and raw bodies out of incident notes.
2. For a queued event, inspect scheduled jobs and attempts. Each attempt schedules a 60-second recovery check before network I/O. Every five minutes a Convex cron also requeues up to 50 jobs idle for more than five minutes, covering failures before the attempt starts. Fix connectivity, Clerk access or configuration before intervening. If no job remains, an operator can run internal `automation:dispatch` with `{"key":"EVENT_ID","expected":1}` for a still-queued event below four attempts. Replace 1 with the current attempt count. A terminal failed event has no automatic replay control.
3. A claimed delivery has a five-minute lease. If no receipt arrives, expiry records LEASE_EXPIRED and moves it to review. Check Mailpit or authoritative SMTP records for acceptance before taking action. A lost claim response can also leave a claim without a send.
4. If the worker has a confirmed outcome, retry only the signed result on its original endpoint with the same loan and key and a fresh timestamp. An expired lease can accept a late receipt. Identical completed results are safe to repeat. A conflict requires investigation. An explicit review result cannot be overwritten this way.
5. When acceptance remains uncertain, leave the record under review. Document the uncertainty and coordinate directly with participants. Never change the loan or manually increment counters to repair email. A subsequent UTC day gets a new reminder key while the loan remains overdue.

Report can fail during the same Convex outage. Inspect workflow health independently and reconcile stale deliveries once connectivity returns. SMTP acceptance cannot prove inbox delivery.
