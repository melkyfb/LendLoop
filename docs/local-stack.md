# Local integration

Use a dedicated development instance and synthetic identities. Docker Compose runs nine containers under the project name `lendloop-local`. Traefik routes the Next.js app on HTTPS port 443 and the Convex API and WebSocket on HTTPS port 8443. Both use the same hostname. PostgreSQL 17 has separate roles and databases for Convex and n8n. Mailpit captures all workflow mail.

## Open an existing installation

Add this line to the host's hosts file yourself.

```text
127.0.0.1 lendloop.local
```

Run `./infra/prepare.sh` to add the Redis password to an existing stack without replacing database credentials. Then run `./infra/compose up -d --build --wait`. Open [LendLoop](https://lendloop.local), [the Convex version endpoint](https://lendloop.local:8443/version), [n8n](http://localhost:5678) and [Mailpit](http://127.0.0.1:8025). The generated certificate is self-signed. Check its fingerprint with `openssl x509 -in .local/tls/server.crt -noout -fingerprint -sha256`. Configure trust for that leaf in the development browser on both origins. Do not disable browser certificate verification. The automated browser check pins its public key for that process only. Complete n8n owner registration locally before using its editor.

Clerk credentials are in the ignored file `.local/clerk.env`. If the SDK provisioned the development instance, use the private link in `.local/clerk-claim.txt` to associate it with your own Clerk account. Do not share that URL or upload the file.

## First installation on a new machine

Use Node 24, pnpm 11.25.0, OpenSSL and Docker Compose v2. Install dependencies with `pnpm install --frozen-lockfile`. From the project root run:

```sh
./infra/prepare.sh
node --env-file-if-exists=.env infra/clerk.mjs --create
./infra/compose up -d --build --wait backend n8n worker mailpit traefik
./infra/deploy.sh
./infra/import.sh
./infra/compose up -d --build --wait app
```

The Clerk step uses the installed SDK's experimental accountless provisioning API when no keys are provided. Alternatively supply a dedicated Clerk test key pair in the shell and omit `--create`. The script creates the convex JWT template if missing. A conflicting template stops setup. Check the template claims in the main README. Claim the instance before relying on long-term access.

The deployment script generates a local Convex admin key and updates only the loopback backend with seven application settings. Import publishes all three bundled workflows and restarts the main instance and both workers. Reimporting replaces matching IDs. Save editor changes before reimporting. For Docker builds, only public keys and the public URL enter the builder. Rebuild the app after changing either value.

```sh
node infra/check-browser.mjs
node --env-file=.local/clerk.env --env-file=.local/convex.env infra/check-live.mjs
# Optional, once per fresh database. Creates four test identities including a fixture admin.
node --env-file=.local/clerk.env --env-file=.local/convex.env infra/seed.mjs
./infra/reminders.sh
./infra/reminders.sh
```

The browser check uses Playwright Chromium or Brave. The live check creates or reuses two development users, completes a loan and retires its listing. The seed script briefly enables the development fixture guard, then disables it. The two reminder runs should yield one reminder per overdue loan on the same UTC date. Use the webhook test below to verify queue dispatch separately from CLI executions. Avoid saving raw execution output in source control.

Traefik uses a file provider with no Docker socket mounted. The editor, inbox, API and proxy listen on loopback only. Internal callbacks and PostgreSQL use the Compose network. Signed notifications allow HTTP only to the exact n8n service URL when the local backend switch is enabled. Use HTTPS and leave that switch unset outside local development. Keep the private directory and named volumes together. New passwords do not reset existing roles. Stop with `./infra/compose down` without removing volumes.


## Redis and n8n workers

The local override runs [n8n in queue mode](https://docs.n8n.io/hosting/scaling/queue-mode/). The main process receives signed webhooks and schedules work. Redis holds the job queue. Two workers use the same n8n image, encryption key and PostgreSQL database, with five concurrent executions per worker. Convex still controls loan state and delivery claims. Mailpit receives the test messages.

Redis requires a password and has no published port. Its append-only files live in the private `redis_data` volume. The noeviction policy protects queued work from eviction. Monitor memory and disk space. A single local Redis instance remains a point of failure. Protect volumes and avoid printing resolved Compose settings or job payloads.

Run `./infra/check-queue.sh` after publishing the workflows on an idle development stack. This creates a synthetic loan using two Clerk development accounts and retires the listing after return. The test expects three new Bull jobs and three new Mailpit messages within a minute. Concurrent reminders can affect the counts. Use `./infra/compose ps` to check readiness and `./infra/compose logs --tail 30 worker` for job distribution. Treat logs as private.

To change worker count temporarily, run `./infra/compose up -d --wait --scale worker=3 worker`. The default is two. Use `./infra/compose up -d --build --wait n8n worker` when updating the shared image. Standalone `docker-compose.yml` keeps its original execution mode.
