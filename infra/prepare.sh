#!/bin/sh
set -eu
umask 077
mkdir -p .local/tls
if [ ! -e .local/stack.env ]; then
  for key in POSTGRES_PASSWORD CONVEX_PASSWORD N8N_PASSWORD EVENT_SECRET CALLBACK_SECRET OVERDUE_TOKEN N8N_ENCRYPTION_KEY; do
    printf '%s=%s\n' "$key" "$(openssl rand -hex 32)"
  done > .local/stack.env
fi
if ! grep -q '^REDIS_PASSWORD=' .local/stack.env; then
  printf 'REDIS_PASSWORD=%s\n' "$(openssl rand -hex 32)" >> .local/stack.env
fi
if [ ! -s .local/tls/server.crt ] || ! openssl x509 -in .local/tls/server.crt -checkend 86400 -noout >/dev/null; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 180 -subj '/CN=lendloop.local' \
    -addext 'subjectAltName=DNS:lendloop.local' -addext 'basicConstraints=critical,CA:FALSE' \
    -addext 'extendedKeyUsage=serverAuth' -keyout .local/tls/server.key -out .local/tls/server.crt
fi
