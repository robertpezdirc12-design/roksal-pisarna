# Dostava v produkcijo — VPS + GitHub

Aplikacija **Roksal · prodajna pisarna** je Node.js/Express s SQLite bazo (`better-sqlite3`).
Zato ne teče na Vercelu (serverless, brez trajnega diska), ampak na **VPS** — kjer baza in priloge
preživijo posodobitve. GitHub je vir kode, strežnik se posodablja z `git pull`.

```
GitHub (zasebni repo)  ──git pull──►  VPS (Ubuntu 22.04/24.04)
                                        node server.js  (systemd, port 3000)
                                        Caddy: HTTPS + obratni posrednik
                                        /var/lib/roksal/roksal.db  (baza, WAL)
```

Predvideni poti:

| Kaj | Pot |
|---|---|
| Koda | `/opt/roksal` |
| Baza + priloge | `/var/lib/roksal` |
| Nastavitve (skrivnosti) | `/etc/roksal.env` |
| Varnostne kopije | `/var/backups/roksal` |
| Dnevnik | `journalctl -u roksal -f` |

---

## 0. Kaj potrebuješ

* VPS z Ubuntu 22.04 ali 24.04 (1 vCPU / 1 GB RAM zadostuje), javni IP.
* Domena ali poddomena, npr. `pisarna.roksal.si`, usmerjena na IP strežnika (A zapis).
* Dostop do repozitorija: **deploy key** (priporočeno) ali žeton samo za branje.

---

## 1. Priprava strežnika (enkrat)

```bash
# kot root
adduser --system --group --home /opt/roksal --shell /usr/sbin/nologin roksal
mkdir -p /var/lib/roksal /var/backups/roksal
chown -R roksal:roksal /opt/roksal /var/lib/roksal /var/backups/roksal

# Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs git caddy sqlite3 ufw

# požarna pregrada: samo SSH, HTTP, HTTPS
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
```

### Deploy key za GitHub (brez žetona v kodi)

```bash
sudo -u roksal ssh-keygen -t ed25519 -C "roksal-vps" -f /opt/roksal/.ssh/id_ed25519 -N ""
sudo -u roksal cat /opt/roksal/.ssh/id_ed25519.pub
# → GitHub → repo → Settings → Deploy keys → Add deploy key (brez "Allow write")
```

---

## 2. Prenos kode in namestitev

```bash
sudo -u roksal git clone git@github.com:robertpezdirc12-design/roksal-pisarna.git /opt/roksal/app
cd /opt/roksal/app
sudo -u roksal npm ci --omit=dev
```

`better-sqlite3` se prevede ob namestitvi; če manjka orodje:
`apt-get install -y build-essential python3`.

### Nastavitve

```bash
cp .env.example /etc/roksal.env
nano /etc/roksal.env          # nastavi JWT_SECRET (openssl rand -hex 32) in PORT
chmod 600 /etc/roksal.env
```

### Prvi zagon (ročno, za preizkus)

```bash
sudo -u roksal env $(grep -v '^#' /etc/roksal.env | xargs) node server.js
# v drugem terminalu:
curl -s localhost:3000/api/health
# {"ok":true,"app":"roksal-pisarna","version":"v3.2",...}
```

---

## 3. Sistemd storitev (samodejni zagon)

```bash
cp deploy/roksal.service /etc/systemd/system/roksal.service
systemctl daemon-reload
systemctl enable --now roksal
systemctl status roksal
```

Če uporabljaš **pm2** namesto systemd: `npm i -g pm2 && pm2 start deploy/ecosystem.config.js && pm2 save && pm2 startup`.

---

## 4. HTTPS z Caddyjem (samodejni certifikat)

```bash
cp deploy/Caddyfile /etc/caddy/Caddyfile
nano /etc/caddy/Caddyfile      # zamenjaj domeno
systemctl reload caddy
```

Caddy ob prvem obisku sam pridobi certifikat Let's Encrypt. Aplikacija je nato na
`https://pisarna.roksal.si`.

---

## 5. Varnostne kopije baze

```bash
cp deploy/backup.sh /usr/local/bin/roksal-backup
chmod +x /usr/local/bin/roksal-backup
# vsako noč ob 2:10, 14 dni hrambe
echo "10 2 * * * root /usr/local/bin/roksal-backup" > /etc/cron.d/roksal-backup
```

Kopija je konsistentna (`sqlite3 .backup`, ne `cp`), stisnjena v `/var/backups/roksal`.
Obnovitev:

```bash
systemctl stop roksal
gunzip -c /var/backups/roksal/roksal-2026-11-29.db.gz > /var/lib/roksal/roksal.db
chown roksal:roksal /var/lib/roksal/roksal.db
systemctl start roksal
```

---

## 6. Posodobitve (vsak nov dan razvoja)

```bash
sudo -u roksal /opt/roksal/app/deploy/deploy.sh
```

Skript: `git pull` → `npm ci --omit=dev` → `systemctl restart roksal` → počaka na `/api/health`.
Če health ne odgovori, izpiše zadnjih 20 vrstic dnevnika in se ustavi z napako.

Ročno enako:

```bash
cd /opt/roksal/app && sudo -u roksal git pull && sudo -u roksal npm ci --omit=dev && systemctl restart roksal
```

---

## 7. Prvi vstop in prava baza

Ob prvem zagonu `db.js` **ustvari bazo in jo napolni z demo podatki** (uporabniki, naročila,
ponudbe …). Za resnično uporabo:

1. prijavi se kot `rok@roksal.si / demo123`, **takoj zamenjaj gesla** (Uporabniki) in ustvari svoje,
2. izbriši demo naročila/ponudbe, ki jih ne želiš (ali začni s prazno bazo: ustavi storitev,
   `rm /var/lib/roksal/roksal.db*`, zaženi znova — dobiš svežo demo bazo brez tvojih vnosov),
3. vnesi svoje materiale in cene v **Skladišče** ter urne postavke v **Čas in marža**,
4. za pošiljanje ponudb po e-pošti nastavi `MAIL_WEBHOOK_URL` in `MAIL_API_KEY` v `/etc/roksal.env`
   (brez tega se obvestila zapišejo kot `demo` in se ne pošljejo).

---

## 8. Nadzor

```bash
systemctl status roksal            # ali: pm2 status
journalctl -u roksal -f            # dnevnik v živo
curl -s https://pisarna.roksal.si/api/health
ls -lh /var/backups/roksal         # kopije
```

---

## 9. Kaj ostane na Vercelu (neobvezno)

Za **predstavitveno povezavo** (brez vnosov) lahko objaviš samostojno različico:

1. Vercel → *Add New Project* → uvozi ta repo.
2. Framework preset: **Other**, *Build command*: `node build-standalone.js`,
   *Output directory*: `standalone`.
3. `standalone/Roksal-demo.html` preimenuj v `index.html` (ali v `vercel.json` nastavi rewrite).
4. Rezultat je javna povezava z demo podatki v brskalniku (localStorage), brez strežnika in brez baze.

Produkcija s pravimi podatki ostane na VPS.
