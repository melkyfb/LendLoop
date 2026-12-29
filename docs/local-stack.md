# Local integration

Use a dedicated development instance and synthetic identities. Docker Compose runs six containers under the project name `lendloop-local`. Traefik routes the Next.js app on HTTPS port 443 and the Convex API and WebSocket on HTTPS port 8443. Both use the same hostname. PostgreSQL 17 has separate roles and databases for Convex and n8n. Mailpit captures all workflow mail.

## Open an existing installation

Add this line to the host's hosts file yourself.

```text
127.0.0.1 lendloop.local
```

Run `./infra/compose up -d --wait`. Open [LendLoop](https://lendloop.local), [the Convex version endpoint](https://lendloop.local:8443/version), [n8n](http://localhost:5678) and [Mailpit](http://127.0.0.1:8025). The generated certificate is self-signed. Check its fingerprint with `openssl x509 -in .local/tls/server.crt -noout -fingerprint -sha256`. Configure trust for that leaf in the development browser on both origins. Do not disable browser certificate verification. The automated browser check pins its public key for that process only. Complete n8n owner registration locally before using its editor.

Clerk credentials are in the ignored file `.local/clerk.env`. If the SDK provisioned the development instance, use the private link in `.local/clerk-claim.txt` to associate it with your own Clerk account. Do not share that URL or upload the file.

## First installation on a new machine

Use Node 24, pnpm 11.25.0, OpenSSL and Docker Compose v2. Install dependencies with `pnpm install --frozen-lockfile`. From the project root run:

```sh
./infra/prepare.sh
node --env-file-if-exists=.env infra/clerk.mjs --create
./infra/compose up -d --build --wait backend n8n mailpit traefik
./infra/deploy.sh
./infra/import.sh
./infra/compose up -d --build --wait app
```

The Clerk step uses the installed SDK's experimental accountless provisioning API when no keys are provided. Alternatively supply a dedicated Clerk test key pair in the shell and omit `--create`. The script creates the convex JWT template if missing. A conflicting template stops setup. Check the template claims in the main README. Claim the instance before relying on long-term access.

The deployment script generates a local Convex admin key and updates only the loopback backend with seven application settings. Import publishes all three bundled workflows and restarts the local worker. Reimporting replaces matching IDs. Save editor changes before reimporting. For Docker builds, only public keys and the public URL enter the builder. Rebuild the app after changing either value.

```sh
node infra/check-browser.mjs
node --env-file=.local/clerk.env --env-file=.local/convex.env infra/check-live.mjs
# Optional, once per fresh database. Creates four test identities including a fixture admin.
node --env-file=.local/clerk.env --env-file=.local/convex.env infra/seed.mjs
./infra/reminders.sh
./infra/reminders.sh
```

The browser check uses Playwright Chromium or Brave. The live check creates or reuses two development users, completes a loan and retires its listing. The seed script briefly enables the development fixture guard, then disables it. The two reminder runs should yield one reminder per overdue loan on the same UTC date. The manual CLI trigger shares the scheduled worker. Avoid saving raw execution output in source control.

Traefik uses a file provider with no Docker socket mounted. The editor, inbox, API and proxy listen on loopback only. Internal callbacks and PostgreSQL use the Compose network. Signed notifications allow HTTP only to the exact n8n service URL when the local backend switch is enabled. Use HTTPS and leave that switch unset outside local development. Keep the private directory and named volumes together. New passwords do not reset existing roles. Stop with `./infra/compose down` without removing volumes.
