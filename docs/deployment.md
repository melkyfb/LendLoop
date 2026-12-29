# Publishing LendLoop

The [checks](../.github/workflows/ci.yml) run on pull requests to main and pushes to main. They install a frozen lockfile, run ESLint, TypeScript, Vitest, a demo build and Chromium through Playwright. The [main branch rule](https://github.com/melkyfb/LendLoop/settings/rules/30832540) requires a successful GitHub Actions `verify` check on an up-to-date branch. Vercel deployment is manual.

## GitHub Pages for a portfolio review

The [public demo](https://melky.tech/LendLoop/) runs on Pages. The [workflow](../.github/workflows/pages.yml) tests each pull request against the repository subpath. Pushes to main and manual runs on main publish only the exported folder after the two-tab Chromium test. When troubleshooting a stale response, compare the deployed revision with a fresh request using a version query parameter. The domain uses Cloudflare.

For local inspection run `node infra/pages.mjs`, then `python3 -m http.server 3180 --bind 127.0.0.1 --directory out`. Open [the static build](http://127.0.0.1:3180/LendLoop/) or run `node infra/check-pages.mjs`. The export never copies the live provider, backend, proxy or environment files. A query parameter selects the tool so user-created IDs survive a direct reload on static hosting. Demo data stays in browser storage. Check that you have permission to publish the current sample display names before releasing.

## Vercel for Next.js

Use [external CI](https://vercel.com/docs/git/external-pipelines). Create separate Vercel projects for demo and live mode. Choose the Next.js framework preset with the repository root, Node 24 and the default Next.js build. Avoid duplicate automatic Git deployments. The [manual workflow](../.github/workflows/vercel.yml) runs checks first, pulls the selected environment, validates the mode, builds and uploads prebuilt output.

Create only the GitHub Environments you need. Their names follow `vercel-{demo|live}-{preview|production}`, for example `vercel-demo-preview`. Restrict to main and require review for production. In each environment add variables `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` from the corresponding project and secret `VERCEL_TOKEN` scoped to the intended team. Keep tokens out of pull request jobs.

| Vercel project | Environment settings |
| --- | --- |
| Demo | Set NEXT_PUBLIC_DEMO=true and omit Clerk and Convex settings. |
| Live preview | Set NEXT_PUBLIC_DEMO=false, NEXT_PUBLIC_CONVEX_URL to an HTTPS development convex.cloud origin, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY for a Clerk test instance. |
| Live production | Use the same variable names with a dedicated production Convex origin and production Clerk keys. Configure the production domain in Clerk. |

Run **Deploy LendLoop to Vercel** with preview first. Review the URL in the Actions summary, then use the production target when ready. The guard rejects missing or mismatched keys, local Convex endpoints and backend-only secrets. If sensitive settings are unavailable to the local Vercel build, validation fails closed.

## Connected infrastructure

The Vercel workflow releases Next.js only. Provision [Convex Cloud](https://docs.convex.dev/production/hosting/vercel) separately. Set the Clerk issuer and secret, webhook URL and independent automation secrets inside the matching Convex deployment. Deploy the same revision with `pnpm exec convex deploy` using a deployment-scoped key in a trusted operator environment, then verify the returned origin before releasing Next.js. Keep an existing compatible backend revision during rollback.

The custom n8n image needs a continuously running Docker host. Only its signed notification webhook should be reachable over HTTPS. Restrict its editor and database. The local stack uses PostgreSQL for both n8n and self-hosted Convex. Convex Cloud manages the app database separately. The current worker deliberately delivers to Mailpit. A real SMTP transport, credentials, alerting and backup tests are separate production work. No local secrets, databases or certificates are transferred by either publishing workflow.
