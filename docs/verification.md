# Verification record

Local review on 29 December 2026 using Node 24.24.0 and pnpm 11.25.0. The browser build used the standalone demo with no service keys.

| Check | Result and scope |
| --- | --- |
| TypeScript and ESLint | Passed `pnpm typecheck` and `pnpm lint`. |
| Production | `pnpm build` passed. Next uses the pinned TypeScript compiler API because the embedded Node subprocess returned empty configuration output. The production server returned the board on loopback. |
| Automated behavior | `pnpm test` passed 29 tests in seven files. Includes guest and admin projections, verification changes, competing approvals, expired requests, the 25-request limit, returns, fixture safety, raw signatures, retries, stale jobs and overlapping reminders. |
| Cross-service contract | The actual CommonJS worker exchanged requests with the Convex test HTTP router. Two identical notifications and two reminder runs produced one notification and one reminder. Clerk and SMTP were simulated. |
| Browser | `pnpm test:e2e` passed seven Playwright tests in headless Brave. Coverage includes 320, 768 and 1440 px, 200% CSS zoom, keyboard navigation and dialog focus, reduced motion, a mid-form conflict, role restrictions and a multi-tab loan lifecycle. |
| Workflow packaging | `docker compose config -q` passed. Tests parsed the three exports and exercised worker behavior. |
| Walkthrough | HyperFrames rendered the silent [film](../demo/lendloop.mp4). FFprobe reported 1,350 H.264 frames at 1920 × 1080 over 45 seconds. Sampled all nine scenes for readability. HyperFrames reported nine nonblocking structure warnings because the scene elements share a single composition. |

## Remaining integration checks

No live Clerk or Convex credentials were supplied. The local account could not access the Docker daemon. The tests above do not establish that the container image builds, the Code nodes resolve the worker, the external webhook is reachable or a live message reaches Mailpit.

1. Follow the [setup guide](../README.md) with dedicated development accounts. Check token claims, guest responses, sign-in return and separate live sessions.
2. Build the Docker image, import and publish the workflows, and verify the raw webhook, worker module, scheduled trigger and error association. Confirm one notification and receipt per request.
3. Run the overdue flow twice on the same UTC day. Confirm one reminder, one successful write-back and one increment. Check that an intentionally unavailable test inbox leaves the loan unchanged and produces a sanitized outcome.

The browser checks cover selected accessibility behaviors. Screen-reader and cross-browser testing remain outstanding.
