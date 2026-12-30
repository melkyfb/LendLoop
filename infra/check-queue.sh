#!/bin/sh
# Run on an otherwise idle, isolated development stack with Mailpit.
set -eu
cd "$(dirname "$0")/.."
jobs() {
  ./infra/compose exec -T redis sh -ec '
    export REDISCLI_AUTH="$REDIS_PASSWORD"
    redis-cli ping | grep -qx PONG
    redis-cli --raw get bull:jobs:id
  '
}
messages() {
  node -e 'fetch("http://127.0.0.1:8025/api/v1/messages").then(r => r.json()).then(data => console.log(data.total))'
}
before_jobs=$(jobs)
before_mail=$(messages)
node --env-file=.local/clerk.env --env-file=.local/convex.env infra/check-live.mjs
for attempt in $(seq 1 30); do
  sleep 2
  current=$(jobs)
  mail=$(messages)
  if [ "$((current - before_jobs))" -eq 3 ] && [ "$((mail - before_mail))" -eq 3 ]; then
    echo "Observed three queued jobs and three new Mailpit messages."
    exit 0
  fi
done
echo "Expected three new jobs and messages. Check worker logs and overlapping activity." >&2
exit 1
