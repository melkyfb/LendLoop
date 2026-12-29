# Engineering decisions

## 01 · Authorization in Convex

Clerk identifies the caller. [User checks](../convex/users.ts) and [loan decisions](../convex/loans.ts) derive ownership from the session and stored IDs. Hiding buttons alone would leave direct mutations unprotected. A JWT can outlive an account change. [Loan tests](../tests/loans.test.ts) cover forged ownership and unverified identities. Immediate revocation requires further integration.

## 02 · Explicit projections

[Public queries](../convex/tools.ts) filter availability before pagination and return three fields. Members can see borrowed inventory. Admin retirement keeps an open loan returnable without republishing the tool. Sending full documents and filtering in React would disclose private data. Public names still require moderation. See [catalog tests](../tests/catalog.test.ts).

## 03 · Signed messages and replay control

[Signatures](../convex/lib/signing.ts) bind the timestamp and raw body with separate directional keys. [Claims](../convex/automation.ts) prevent repeats within the clock window. A bearer token alone would allow replay of writes. Keys require rotation and a compromised worker can falsify receipts. See [automation tests](../tests/automation.test.ts).

## 04 · Transactions before delivery

[Loan events](../convex/lib/events.ts) queue delivery in the loan transaction. Sending synchronously would couple approvals to SMTP outages. Retries and recovery add operational complexity. Uncertain acceptance goes to review because duplicate email remains possible. See [workflow tests](../tests/workflows.test.ts).

## Healthcare engineering perspective

A healthcare SaaS team would also need to define organization boundaries, retention, revocation, auditable recovery and controls for sensitive information. These choices illustrate transferable engineering decisions in a nonclinical exercise. They establish no compliance status. Interview examples should distinguish personal contributions from assistant-generated work and distinguish verified results from deployment plans.
