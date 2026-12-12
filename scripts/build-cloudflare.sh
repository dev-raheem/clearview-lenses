#!/usr/bin/env bash
# Builds the app for Cloudflare Workers.
#   npm run cf:build
# Prisma's client has to be generated for the workerd runtime for this build only, so this script
# generates it from a temporary copy of the schema and restores the normal Node.js client afterwards.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="prisma/.schema.cloudflare.prisma"
restore() { rm -f "$tmp"; npx prisma generate >/dev/null; echo "Restored the Node.js Prisma client."; }
trap restore EXIT
awk '{ print } /^generator client \{/ { print "  runtime  = \"cloudflare\"" }' prisma/schema.prisma > "$tmp"
npx prisma generate --schema "$tmp"
npx opennextjs-cloudflare build
