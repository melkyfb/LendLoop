#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
./infra/compose exec -T -e N8N_RUNNERS_BROKER_PORT=5699 n8n n8n execute --id=LendLoopRemind01
