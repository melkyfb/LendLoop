# Automation HTTP contract

The Convex deployment uses N8N_WEBHOOK_URL (full HTTPS URL including /webhook/lendloop-events). Docker uses CONVEX_SITE_URL (origin ending .convex.site, no trailing slash). Both use three independent random strings, EVENT_SECRET, CALLBACK_SECRET and OVERDUE_TOKEN.

All POST bodies use JSON and headers X-LendLoop-Timestamp (Unix seconds) and X-LendLoop-Signature (lowercase hex HMAC-SHA256 of timestamp + "." + exact UTF-8 body, ±300 s). Successful writes return HTTP 200. Use 4xx for terminal failures, 429 and 5xx for transient failures.

- Convex POST to N8N_WEBHOOK_URL signed with EVENT_SECRET sends exactly {eventId,loanId,toolName,status,recipientEmail,dueDate}. All strings. Status pending, approved, declined or returned. dueDate is UTC ISO with milliseconds.
- n8n GET /api/overdue-loans with Authorization Bearer OVERDUE_TOKEN, optional ?cursor=, returns {page:[{loanId,toolName,recipientEmail,dueDate}],continueCursor:string|null,isDone:boolean}.
- n8n signs all following POSTs with CALLBACK_SECRET. key is the eventId or reminder:{loanId}:{YYYY-MM-DD} for the UTC run date.
- /api/claim accepts {type:"claim",key,loanId}, returns {claimed:boolean}. Only true permits SMTP. A duplicate or returned reminder yields false. An expired uncertain claim requires review.
- /api/outcome accepts {type:"outcome",key,loanId,status} for event delivery.
- /api/loans/reminder-status accepts {type:"reminder",key,loanId,status}. Both outcome routes accept sent, failed or review. Identical retries succeed, conflicts return 409.
- /api/error accepts {type:"error",executionId,node,code:"WORKFLOW_FAILED"}. executionId is an opaque string. node is one of Notify, Remind, Unknown.
