#!/bin/sh
# Render the config template from environment variables, then run the core.
# Required env: UUID   (set it in your platform's env settings, never commit it)
# Optional env: WSPATH (default /api), PORT (usually injected by the platform)
set -e

: "${UUID:?UUID env required}"
: "${WSPATH:=/api}"
: "${PORT:=8080}"
export UUID WSPATH PORT

envsubst < /usr/local/etc/node/config.template.json > /usr/local/etc/node/config.json
exec /usr/local/bin/core run -config /usr/local/etc/node/config.json
