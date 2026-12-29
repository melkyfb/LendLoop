# LendLoop local deployment and technical review

The working tree starts at 4483dd7 with existing persona edits. The supplied review refers to 866a441. Recheck each assumption locally. Keep the development stack private and the browser demo independent.

## P0 · Product behavior and evidence

- [x] Preserve existing display names independently of ownership IDs. Show a demo warning and reset instructions. Lead the README with an actual capture and link the existing film.
- [x] Filter available, active tools before search and pagination in convex/tools.ts. Hide unavailable guest details. Cover page boundaries and authenticated access in tests/catalog.test.ts.
- [x] Allow admin retirement during a loan. Keep the loan and its owner’s return action, keep the listing hidden after return. Cover negative cases, UI, demo and history.

## P1 · Local stack and verification

- [x] Run Next.js in a standalone non-root image, Traefik on loopback with a file provider, Convex and n8n on separate PostgreSQL 17 databases. Keep editor, inbox and deployment endpoints local.
- [x] Provision local secrets, Clerk development credentials and convex JWT, configure the self-hosted deployment, import workflows. Use one hosts entry for lendloop.local. Preserve volumes on restart.
- [x] Validate Compose, build, tests and CI definition. Run Chromium in CI without secrets. Record browser and service evidence separately.
- [ ] Gate live acceptance on a real sign-in, database persistence after restart, signed n8n deliveries in Mailpit, deduplication and failure recovery. Verify a mobile and admin capture with synthetic records before publication.

## P2 · Rationale

- [x] Document backend authorization, data minimization, signed messages and delivery recovery with risks and tests. Distinguish professional context from deployed product capabilities.

No remote publication, employer outreach, host file edits or system certificate installation is part of this work.

See [verification](../../verification.md) for completed local checks and remaining external checks. The reviewed GitHub merge commit has the same tree as the local baseline.
