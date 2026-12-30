#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
./infra/compose exec -T n8n n8n import:workflow --separate --input=/workflows/
for id in LendLoopErrors01 LendLoopNotify01 LendLoopRemind01; do
 ./infra/compose exec -T n8n n8n publish:workflow --id="$id"
done
./infra/compose restart n8n worker
