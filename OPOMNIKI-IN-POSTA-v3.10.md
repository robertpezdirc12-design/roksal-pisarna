# Opomniki prijav in prava e-pošta (v3.10)

Kaj je novega v v3.10.0: prijava ne obtiči tiho, pošta gre res v svet, povezavo pa lahko pošlješ
tudi kot SMS.

---

## 1. Opomnik stranki

**Kje:** `#/garancije` → prijava → **Pošlji opomnik** (gumb je viden pri prijavah v stanju
*nova* in *v obdelavi*).

* Besedilo je pripravljeno: *»Pozdravljeni, opominjamo vas na garancijsko prijavo GP-… (garancijski
  list GL-…) z dne … Prijava je odprta N dni; ogled in rešitev usklajujemo…«* — po želji ga urediš.
* Pošlje se **ista javna povezava** kot pri obvestilu (žeton se ne menja, stranka ima eno povezavo).
* Zabeleži se `reminded_at` in `reminder_count`; v pogledu prijave se pokaže *Opomniki: N × poslan
  opomnik · zadnji datum*.
* Za rešeno ali zavrnjeno prijavo strežnik opomnik zavrne: **409** *»Prijava je že rešena ali
  zavrnjena — opomnika ni več smiselno pošiljati.«*

**Kdaj je prijava »brez odgovora«:** ko je odprta (nova/v obdelavi) **7 dni** ali več in v tem
obdobju ni bilo opomnika. Meja se nastavi z `CLAIM_REMIND_DAYS` (privzeto 7).

Kje se vidi:

| mesto | prikaz |
|---|---|
| Nadzorna plošča → kartica **S terena** | vrstica *Prijave brez odgovora* + najstarejša prijava v dnevih |
| Seznam prijav (`#/garancije`) | pod datumom *»12 dni odprta · opomnik«* |
| Pogled prijave | rumen okvir **Čas za opomnik** + gumb **Pošlji opomnik** |

## 2. Prava e-pošta (Resend)

Vrstni red, ki ga strežnik uporabi (`server.js → deliverNotification`):

1. `RESEND_API_KEY` → `POST https://api.resend.com/emails` (`from` = `MAIL_FROM`, `to`, `subject`, `text`),
2. `MAIL_WEBHOOK_URL` → tvoj webhook (npr. Make/Zapier/poštni posrednik),
3. brez obojega → **demo**: obvestilo se zabeleži v `notifications`, povezava se prikaže za ročno pošiljanje.

Nastavitev na Vercelu (Project → Settings → Environment Variables, nato redeploy):

```
RESEND_API_KEY=re_...
MAIL_FROM=Roksal d.o.o. <info@roksal.com>   # domena mora biti potrjena v Resendu
```

Preverjanje: `GET /api/mail/status` (prijavljen uporabnik s pravico do obvestil) vrne

```json
{ "channel": "resend", "from": "Roksal d.o.o. <info@roksal.com>", "resend": true, "webhook": false, "remind_days": 7 }
```

Status vsakega sporočila je v `notifications` (`poslano` / `demo` / `napaka` + `error`), z datumom in
tem, kdo ga je poslal.

## 3. Kopiraj za SMS

V oknu po pošiljanju (obvestilo ali opomnik) je poleg povezave še **kratko besedilo** (do 300 znakov):

```
Opomnik: prijava GP-2026-001 je v obdelavi. https://<domena>/prijava.html?t=…
```

Gumb **Kopiraj za SMS** ga da v odložišče — prilepiš v SMS, Viber ali WhatsApp.

---

## API (v3.10)

| metoda | pot | prijava | opis |
|---|---|---|---|
| `POST` | `/api/warranty_claims/:id/notify` | da (`warranty_claims/update`) | telo `{kind:'obvestilo'\|'opomnik', recipient?, subject?, body?}`; vrne `kind`, `token`, `url`, `path`, `sms`, `delivered`, `channel`, `notified_at`, `reminded_at`, `reminder_count` |
| `GET` | `/api/mail/status` | da (`notifications/read`) | kateri kanal pošte je nastavljen |
| `GET` | `/api/dashboard` | da | nova polja `prijaveOpomnik`, `prijaveNajstarejsa` |

## Podatki

```sql
ALTER TABLE warranty_claims ADD COLUMN reminded_at    TEXT DEFAULT '';
ALTER TABLE warranty_claims ADD COLUMN reminder_count INTEGER DEFAULT 0;
```

SQLite: migracija ob zagonu (`db.js`). Postgres/Neon: `node scripts/pg-migrate.js`.

## Preizkus

```bash
node scripts/pg-smoke.js http://127.0.0.1:3000   # 57 preverjanj
node tests/vracila-claims.test.js                # tok vračila → prijava → obvestilo → opomnik → rešitev
node tests/demo-vloge.test.js                    # vse strani v vseh vlogah
node tests/garancija-content.test.js             # vsebina garancijskega lista
```

Pošiljanje preizkusiš brez pravega poštnega strežnika tako, da nastaviš `MAIL_WEBHOOK_URL` na svoj
testni strežnik (`node scripts/mock-mail.js` v razvoju) — obvestilo dobi status **poslano**, prejemnik in
vsebina pa se zapišeta v dnevnik strežnika.
