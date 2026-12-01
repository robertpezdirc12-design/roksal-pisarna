#!/bin/sh
# Osveži lokalno demo bazo iz semena (db.js → seed()).
# Testi pišejo v skupno demo bazo, zato po daljši seriji ostanejo testni
# projekti in stranke. Ta skript bazo zamenja s svežo in znova požene strežnik.
# Uporaba: sh scripts/demo-reset.sh   (strežnik teče na :3000)
set -e
cd "$(dirname "$0")/.."
PORT="${PORT:-3000}"
echo "→ ustavljam strežnik na :$PORT"
for p in $(ss -ltnp 2>/dev/null | grep ":$PORT" | grep -o 'pid=[0-9]*' | cut -d= -f2); do kill -9 "$p" 2>/dev/null || true; done
sleep 1
echo "→ brišem staro bazo"
rm -f data/roksal.db data/roksal.db-wal data/roksal.db-shm
echo "→ zaganjam strežnik (ob prazni bazi se seme naloži samo)"
nohup node server.js >/tmp/srv.log 2>&1 &
echo $! > /tmp/roksal.pid   # da lahko klicatelj (CI) strežnik tudi ustavi
for i in $(seq 1 20); do
  sleep 1
  if curl -s "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then break; fi
done
node -e "
const db=require('better-sqlite3')('data/roksal.db');
const c=(t)=>db.prepare('SELECT COUNT(*) c FROM '+t).get().c;
console.log('✓ demo baza osvežena:', ['users','clients','projects','quotes','drawings','measurements','offcuts']
  .map(t=>c(t)+' '+t).join(' · '));
"
