#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<'SQL'
\getenv convex_pass CONVEX_PASSWORD
\getenv n8n_pass N8N_PASSWORD
CREATE USER convex PASSWORD :'convex_pass';
CREATE USER n8n PASSWORD :'n8n_pass';
CREATE DATABASE convex_self_hosted OWNER convex;
CREATE DATABASE n8n OWNER n8n;
REVOKE CONNECT ON DATABASE convex_self_hosted FROM PUBLIC;
REVOKE CONNECT ON DATABASE n8n FROM PUBLIC;
SQL
