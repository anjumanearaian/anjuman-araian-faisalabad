#!/bin/sh
# GOV-01/05/09/11. Local Docker Engine only.
set -eu
cd "$(dirname "$0")"
unset DOCKER_HOST DOCKER_CONTEXT COMPOSE_FILE COMPOSE_PROFILES
export AEA_DRILL_PASSWORD="$(openssl rand -hex 32)"
dc() { docker --context default compose --env-file /dev/null -f compose.yaml -p aea-drill "$@"; }
case "${1:-start}" in
  start)
    dc config -q
    dc up -d --build --wait --wait-timeout 150
    dc exec -T db sh /opt/drill.sh
    curl -fsS --max-time 10 http://127.0.0.1:8787/api/health >/dev/null
    echo 'Open http://127.0.0.1:8787 (temporary, synthetic data only)' ;;
  stop) dc down ;;
  *) echo 'Use start or stop'; exit 2 ;;
esac
