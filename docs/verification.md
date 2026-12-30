# Verification record

Local review on 29 December 2026 using Node 26.15.1 and pnpm 11.25.0 locally. Docker uses Node 24 for Next.js. Browser journeys use sample data. Live checks are listed separately.

| Check | Result and scope |
| --- | --- |
| TypeScript and ESLint | Passed `pnpm typecheck` and `pnpm lint`. |
| Production | `pnpm build` passed. Next uses the pinned TypeScript compiler API because the embedded Node subprocess returned empty configuration output. The production server returned the board on loopback. |
| Automated behavior | `pnpm test` passed 35 tests in eight files. Includes guest and admin projections, blocked and locked Clerk profiles, forged role arguments and claims, verification changes, competing approvals, expired requests, the 25-request limit, returns, fixture safety, raw signatures, retries, stale jobs and overlapping reminders. |
| Cross-service contract | The actual CommonJS worker exchanged requests with the Convex test HTTP router. Two identical notifications and two reminder runs produced one notification and one reminder. Clerk and SMTP were simulated. |
| Browser | `pnpm test:e2e` passed eight Playwright tests in headless Brave. Coverage includes 320, 768 and 1440 px, 200% CSS zoom, keyboard navigation and dialog focus, reduced motion, a mid-form conflict, role restrictions and a multi-tab loan lifecycle. |
| Workflow packaging | `docker compose config -q` passed. Tests parsed the three exports and exercised worker behavior. |
| Walkthrough | HyperFrames rendered the silent [film](../demo/lendloop.mp4). FFprobe reported 1,350 H.264 frames at 1920 × 1080 over 45 seconds. Sampled all nine scenes for readability. HyperFrames reported nine nonblocking structure warnings because the scene elements share a single composition. |

## Review evidence

The hosted results below apply to revision `8f1bd7e`. The additional catalog and moderation checks describe this branch.

| Environment | Evidence | Boundary |
| --- | --- | --- |
| GitHub Actions | [Required checks](https://github.com/melkyfb/LendLoop/actions/runs/52615774245) and [Pages](https://github.com/melkyfb/LendLoop/actions/runs/52615774239) passed on main. | Node 24.24.0, pnpm 11.25.0, browser demo and simulated services. |
| Public demo | [HTTPS board](https://melky.tech/LendLoop/), video, security and verification links returned HTTP 200 without GitHub credentials. Chromium reloaded a detail page and completed request, approval and return across tabs. | Cloudflare injects analytics and challenge scripts. No live loan backend was exercised. |
| Guest catalog | [Catalog tests](../tests/catalog.test.ts) check search, visibility and restricted fields. | The policy in `3e52d4f` filters unavailable items before pagination. |
| Moderation | [Loan tests](../tests/loans.test.ts) and [Playwright](../e2e/journeys.spec.ts) cover retirement during a loan and the subsequent return. | The owner can record the return without restoring the listing. |
| Authorization | [Profile tests](../tests/catalog.test.ts) reject locked or banned accounts at sync. [Mutation tests](../tests/loans.test.ts) verify that forged admin roles leave a pending loan and listing intact. | Mock identities cannot validate JWT expiration or immediate revocation. |

## Local integration evidence

The following development checks were recorded during the earlier local stack run. They used isolated fixtures and no production mail accounts.

- The [Docker stack](local-stack.md) started six services. PostgreSQL reported connections to separate convex_self_hosted and n8n databases. Traefik returned the board over HTTPS. Playwright opened the Clerk sign-in form using a host override and certificate pin.
- The real development Clerk API issued two test sessions with the expected issuer, audience and verified email claim. Convex accepted both JWTs, synchronized both users and completed request, approval, return and retirement. This test used the SDK. It did not complete interactive browser login.
- Three local lifecycle checks produced nine signed notification outcomes. The initial n8n runner reported idle socket errors after delivery. The final run used non-pooled Node HTTP and produced three successful receipts without that error.
- All three workflows were imported and published. Two manual runs of the overdue workflow against the same fixture produced one reminder, one sent receipt and a reminder count of one. Mailpit contained ten messages in total. No external SMTP delivery was attempted. The 09:00 UTC scheduler was not observed firing.
- GitHub Pages export passed direct navigation, reload, request, approval and return across two tabs on a local static server. No requests left the project origin. Actionlint checked all three workflows. Vercel deployment remains unverified.
- Infrastructure restart and restore, external webhooks, live account revocation, cross-browser and screen-reader checks remain open. Delivery failure tests use simulations.

## Local Redis queue verification

After enabling queue mode, the stack grew from six to nine containers. Redis rejected unauthenticated access. With two workers ready, the development loan lifecycle produced jobs 1–3 and increased the Mailpit count from 10 to 13. Both workers processed jobs. A clean Redis restart with an idle queue preserved the counter at 3 and both workers recovered readiness. The [queue test](../infra/check-queue.sh) then produced jobs 4–6 and three more messages. This checks local recovery with an empty queue. It does not exercise an interrupted delivery, host failure or failover to another Redis instance.
