# LendLoop

**Borrow what you need. Lend what you don’t.**

Neighbors can search a shared tool board, request a loan and follow it through return. Owners decide who borrows each tool. Email runs separately, so a delivery failure leaves the loan intact.

[Open the interactive demo](https://melky.tech/LendLoop/) · [Watch the 45-second walkthrough](https://raw.githubusercontent.com/melkyfb/LendLoop/main/demo/lendloop.mp4) · [Architecture](docs/architecture.md) · [Security and permissions](docs/security.md) · [Verification record](docs/verification.md)

[Case study](https://melky.tech/en/projects/lendloop/) · [Estudo de caso](https://melky.tech/pt/projetos/lendloop/)

[![Guest tool board with name search and category filters](demo/assets/1.png)](demo/assets/1.png)

**Browser demo** · Choose a sample account without signing up. Changes stay in this browser. The reminder is seeded and no email is sent. The film shows an earlier catalog. [Approval history](demo/assets/6.png) · [Earlier reminder](demo/assets/7.png) · [Mobile](demo/assets/mobile.png) · [Admin activity](demo/assets/admin.png)

[Local Docker stack](docs/local-stack.md) · [GitHub Actions and Vercel](docs/deployment.md) · [Decision records](docs/decisions.md)

## What to check

Guests see only available tools. An administrator can retire a borrowed tool while the owner retains the right to record its return. Returning it keeps the listing hidden. See the [catalog tests](tests/catalog.test.ts), [loan tests](tests/loans.test.ts) and [browser journey](e2e/journeys.spec.ts).

## Try it without credentials

Use Node.js 24 and pnpm 11.25.0. From a fresh checkout with no service keys, run

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). Search for the cordless drill, sign in as Maya Chen and request it for today. Sign out and choose Sam Rivera to submit a competing request. As Eli Brooks, approve Maya in Incoming requests. Check Sam's decline and the earlier pressure washer loan with a sample reminder. Return the drill as Eli. Alex Morgan can inspect Admin.

The demo stores sample records in browser local storage and the selected account per tab. Sign out, open Sign in and choose **Reset demo** to replace that browser's sample data. No Clerk, Convex, scheduler or email service runs in this mode. Never enter personal information. With live settings present, use `NEXT_PUBLIC_DEMO=true pnpm dev` for a separate demo session.

## Connect a development deployment

Use a Clerk development application, a Convex cloud development deployment and, for automation, Docker with Compose and a reachable HTTPS webhook. Keep all accounts and mail synthetic. [Environment example](.env.example) lists the variables. Split them by destination before filling them in.

| Destination                                    | Settings                                                                                                        |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Next.js browser bundle via `.env.local`        | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CONVEX_URL` (the .convex.cloud URL), `NEXT_PUBLIC_DEMO=false` |
| Next.js server and Convex CLI via `.env.local` | `CLERK_SECRET_KEY` for Clerk middleware, `CONVEX_DEPLOYMENT` for CLI targeting                                  |
| Convex development environment                 | `CLERK_JWT_ISSUER_DOMAIN`, the same `CLERK_SECRET_KEY`, `N8N_WEBHOOK_URL`                                       |
| Docker Compose                                 | `CONVEX_SITE_URL` (https://your-deployment.convex.site without trailing slash)                                  |
| Both Convex and Compose                        | `EVENT_SECRET`, `CALLBACK_SECRET`, `OVERDUE_TOKEN`                                                              |

1. In Clerk, enable verified email sign-in. Configure the Convex integration with audience `convex`. If the session token lacks this audience, the installed provider requests a JWT template named `convex`. Use Clerk's Convex preset with that exact name, the default subject and audience `convex`.
2. On whichever token the client sends, include `"email_verified": "{{user.email_verified}}"` as a [Clerk JWT claim](https://clerk.com/docs/guides/sessions/jwt-templates). It must resolve to boolean `true` for lending and requests. Never hardcode the value. Clerk reports whether an email is verified. Server sync separately checks the primary address. Copy the issuer URL matching the token's `iss` into the Convex issuer setting.
3. Run `pnpm exec convex dev` and choose a cloud development project. Check the generated deployment and client URL in `.env.local`. Set deployment variables in the Convex dashboard. If the first push pauses for the issuer, set it there and rerun the command. Keep the watcher running.
4. Complete `.env.local` with the Clerk keys and demo flag. Start `pnpm dev` in a second terminal. For fixtures, seed before signing in. Otherwise, sign in with a verified primary address to create a member.
5. For an unseeded administrator, a deployment operator can run `pnpm exec convex run users:bootstrapAdmin '{"clerkId":"user_REPLACE_ME"}'` after that member's first sync. Verify the development deployment and the intended Clerk subject first. The trusted badge grants no privileges.

Both public service settings must be present for live mode. Missing both selects the demo even when the flag is false. Missing just one shows a setup error. Restart Next.js after edits and rebuild before serving a production bundle.

### Development fixtures

Use four fresh, dedicated Clerk development subjects with verified primary addresses. Set `LENDLOOP_FIXTURES=development` only on an isolated development deployment. Replace each placeholder below. Keep the same mapping for cleanup.

```sh
subjects='{"owner":"user_ELI","borrower":"user_MAYA","secondBorrower":"user_SAM","admin":"user_ALEX"}'
pnpm exec convex run fixtures:seed "$subjects"
```

Use separate browser profiles for the accounts. Eli owns the available drill and the pressure washer borrowed by Sam, due two UTC days ago with zero reminders. Clerk sync refreshes each display name. Reset refuses mixed loans with outsiders, mismatched subjects or oversized datasets. After testing, sign out, stop workflow activity and let pending jobs finish. **Reset removes fixture data**. Confirm the subjects and deployment again, run `pnpm exec convex run fixtures:reset "$subjects"` and remove the guard variable. Manage Clerk test accounts and Mailpit messages separately.

## Run n8n and Mailpit

Generate three independent random values, for example by running `openssl rand -hex 32` three times. Bind each value to its corresponding name in both services. Store the four Compose settings in a private file outside the checkout, such as `$HOME/.lendloop.env` with mode 600. This keeps them out of Next.js's automatic root .env loading. Never put them in workflow JSON.

```sh
docker compose --env-file "$HOME/.lendloop.env" config --quiet
docker compose --env-file "$HOME/.lendloop.env" up -d --build
```

1. Open [n8n](http://127.0.0.1:5678), set up the local owner and import the three JSON files from [n8n/workflows](n8n/workflows) using **Import from File**. Start with the error handler (LendLoop Report), then import Notify and Remind. The custom n8n 2.50.21 image supplies `lendloop.cjs`. Its Code nodes use the environment directly. SMTP is fixed to `mailpit:1025` inside Compose with no credentials or TLS.
2. Save Report. In both Notify and Remind settings select **LendLoop Report** as the error workflow, especially if import changed its ID. Save and publish the two trigger workflows. Keep Notify's raw body and last-node response settings. Remind runs daily at 09:00 UTC.
3. Forward only POST `/webhook/lendloop-events` through an HTTPS reverse proxy to port 5678. Set Convex `N8N_WEBHOOK_URL` to the full public URL including that path. Cloud actions cannot reach your localhost. Keep the editor, test webhook and [Mailpit inbox](http://127.0.0.1:8025) private.
4. Submit a fresh request. Look for the owner's message in Mailpit and a sent result in Admin. Run Remind twice on the same UTC date with the overdue fixture. Expect one new reminder and one increment. See the [HTTP contract](docs/contract.md) and [recovery guide](docs/architecture.md#recover-a-delivery).

Stop with `docker compose --env-file "$HOME/.lendloop.env" down`. The n8n volume persists. Treat Mailpit as disposable.

## Checks

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

Playwright starts a demo server on port 3100 and prefers Brave if installed at the configured Linux path. Stop any existing server on that port first. Browser journeys exercise sample data. Convex tests and workflow tests run separately.

For a configured transport check, [smoke.mjs](tests/smoke.mjs) requires a real queued, unclaimed development event and an isolated @example.test recipient. Set `SMOKE_EVENT` to its six-field JSON payload in the shell, then run `node --env-file="$HOME/.lendloop.env" tests/smoke.mjs`. It posts twice and checks the inbox delta. Check the callback in Admin separately. A completed event cannot exercise the first send.

## Troubleshooting

| Symptom                            | Check                                                                                                                                                           |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Demo accounts appear unexpectedly  | Inspect both public settings and the demo flag used at build time.                                                                                              |
| Authentication fails after sign-in | Match Clerk instance, issuer, audience, template name and server keys. Verify the primary address and retry sign-in.                                            |
| Loan saved without mail            | Inspect Admin codes, HTTPS reachability, published webhook path and Compose environment. Recreate containers after changing secrets.                            |
| HTTP 401 or 409                    | Check clock skew, exact raw bytes and directional secret or bearer token for 401. For 409 compare the key, loan, endpoint and previous outcome before retrying. |
| Empty reminder run                 | Check the UTC date, approved status, verified borrower and existing daily claim.                                                                                |
| Docker unavailable                 | The browser demo and local test suites still work. Record live checks as pending.                                                                               |

## Recreate the walkthrough

Build in demo mode, run `pnpm start -H 127.0.0.1 -p 3168`, then run the following in a second terminal at the project root with FFmpeg, FFprobe and a Chromium browser installed.

```sh
node demo/capture.mjs
cp node_modules/gsap/dist/gsap.min.js demo/assets/
HYPERFRAMES_NO_TELEMETRY=1 pnpm dlx hyperframes@0.10.80 render demo --fps 30 --crf 19 --output demo/lendloop.mp4
```

The capture uses a new browser context with synthetic identities. The earlier pressure washer loan demonstrates a seeded reminder. The captioned film has no audio.
