#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")/.."
key=$(./infra/compose exec -T backend ./generate_admin_key.sh)
test -n "$key"
printf 'CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3210\nCONVEX_SELF_HOSTED_ADMIN_KEY=%s\n' "$key" > .local/convex.env
{
 grep -E '^(CLERK_SECRET_KEY|CLERK_JWT_ISSUER_DOMAIN)=' .local/clerk.env
 grep -E '^(EVENT_SECRET|CALLBACK_SECRET|OVERDUE_TOKEN)=' .local/stack.env
 printf 'N8N_WEBHOOK_URL=http://n8n:5678/webhook/lendloop-events\nLENDLOOP_LOCAL_DOCKER=1\n'
} > .local/backend.env
export CONVEX_AGENT_MODE=anonymous
node_modules/.bin/convex env set --env-file .local/convex.env --from-file .local/backend.env --force
node_modules/.bin/convex deploy --env-file .local/convex.env --typecheck enable
