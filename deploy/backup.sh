#!/usr/bin/env bash
# Roksal · prodajna pisarna — varnostna kopija baze SQLite
# namestitev: cp deploy/backup.sh /usr/local/bin/roksal-backup && chmod +x /usr/local/bin/roksal-backup
# cron:      10 2 * * * root /usr/local/bin/roksal-backup
set -euo pipefail

DB="${DATA_DIR:-/var/lib/roksal}/roksal.db"
DEST="${BACKUP_DIR:-/var/backups/roksal}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%F-%H%M)"

mkdir -p "$DEST"

if [ ! -f "$DB" ]; then
  echo "Baza $DB ne obstaja — kopije ni mogoče narediti." >&2
  exit 1
fi

# .backup je varen tudi med delovanjem aplikacije (WAL)
sqlite3 "$DB" ".backup '$DEST/roksal-$STAMP.db'"
gzip -f "$DEST/roksal-$STAMP.db"

# obdrži zadnjih N dni
find "$DEST" -name 'roksal-*.db.gz' -mtime +"$KEEP_DAYS" -delete

echo "✔ kopija: $DEST/roksal-$STAMP.db.gz ($(du -h "$DEST/roksal-$STAMP.db.gz" | cut -f1))"
ls -1t "$DEST"/roksal-*.db.gz | tail -n +2 | head -n 3 >/dev/null || true
