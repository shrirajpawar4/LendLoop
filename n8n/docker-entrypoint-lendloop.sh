#!/bin/sh
# Import credentials and workflows from the image, publish them, then start n8n.
# Any failure aborts the start (set -e) so a half-configured n8n never serves traffic silently.
set -e

IMPORT_DIR=/opt/lendloop
WORKFLOW_IDS="lendloopErrorHdl lendloopRequests lendloopOverdue1"

# On a fresh volume n8n only registers its encryption key when the server has started once, and
# `import:credentials` fails with "No active encryption key found" before that. If the first import
# fails, boot n8n briefly (until /healthz answers), stop it, and retry.
bootstrap() {
  echo "[lendloop] first start on a fresh volume: initialising n8n"
  n8n start >/tmp/n8n-bootstrap.log 2>&1 &
  pid=$!
  i=0
  until wget -qO- "http://127.0.0.1:${N8N_PORT:-5678}/healthz" >/dev/null 2>&1; do
    i=$((i + 1))
    if [ "$i" -gt 120 ]; then echo "[lendloop] bootstrap timed out"; cat /tmp/n8n-bootstrap.log; exit 1; fi
    sleep 1
  done
  kill -TERM "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
}

echo "[lendloop] importing credentials"
if ! n8n import:credentials --input="$IMPORT_DIR/credentials/mailpit-smtp.json"; then
  bootstrap
  n8n import:credentials --input="$IMPORT_DIR/credentials/mailpit-smtp.json"
fi

echo "[lendloop] importing workflows"
n8n import:workflow --separate --input="$IMPORT_DIR/workflows"

for id in $WORKFLOW_IDS; do
  echo "[lendloop] publishing workflow $id"
  n8n publish:workflow --id="$id"
done

echo "[lendloop] starting n8n"
exec /docker-entrypoint.sh "$@"
