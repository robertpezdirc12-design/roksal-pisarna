#!/usr/bin/env bash
# Roksal · prodajna pisarna — posodobitev na strežniku
# uporaba:  sudo -u roksal /opt/roksal/app/deploy/deploy.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/roksal/app}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"
SERVICE="${SERVICE:-roksal}"

cd "$APP_DIR"

echo "→ trenutna različica: $(git rev-parse --short HEAD) ($(git log -1 --format=%s))"
echo "→ git pull"
git pull --ff-only

echo "→ npm ci --omit=dev"
npm ci --omit=dev --no-audit --no-fund

echo "→ ponovni zagon storitve $SERVICE"
if command -v systemctl >/dev/null && systemctl list-unit-files | grep -q "^${SERVICE}.service"; then
  sudo systemctl restart "$SERVICE"
else
  pm2 restart roksal --update-env
fi

echo "→ čakanje na $HEALTH_URL"
for i in $(seq 1 30); do
  if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
    echo "✔ aplikacija odgovarja: $(curl -fsS "$HEALTH_URL")"
    echo "✔ nova različica: $(git rev-parse --short HEAD)"
    exit 0
  fi
  sleep 1
done

echo "✘ aplikacija se ni dvignila — zadnji dnevnik:" >&2
journalctl -u "$SERVICE" -n 20 --no-pager >&2 || pm2 logs roksal --lines 20 --nostream >&2
exit 1
