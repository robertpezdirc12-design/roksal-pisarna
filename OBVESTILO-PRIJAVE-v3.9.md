# Obvestilo stranki iz garancijske prijave + javna stran prijave (v3.9)

Kaj je novega v v3.9.0, kje v aplikaciji je in kako se preizkusi.

---

## 1. Obvestilo stranki (pisarna)

**Kje:** `#/garancije` → klik na prijavo → **Obvesti stranko**.

Pisarna dobi pripravljeno sporočilo:

* **Prejemnik** — privzeto e-pošta stranke iz kartoteke (če je ni, je treba naslov vpisati;
  strežnik vrne `400` z razlago *»Stranka nima e-pošte — vnesite naslov.«*),
* **Zadeva** — npr. *Garancijska prijava GP-2026-002 je rešena*,
* **Sporočilo** — kratek povzetek stanja; oznaka `[TU-BO-POVEZAVA]` se ob pošiljanju zamenja
  z javno povezavo do prijave.

Po pošiljanju se odpre drugo okno s **povezavo**, ki jo lahko kopiraš (za SMS, Viber, e-pošto iz
drugega programa). Prijava dobi pasico **Stranka obveščena** z datumom in prejemnikom.

Vsako obvestilo se zabeleži v tabelo `notifications` (kanal *e-pošta*, predloga `garancija`,
status *poslano* / *demo*, napaka, kdo in kdaj). Brez nastavljenega `MAIL_WEBHOOK_URL` aplikacija
sporočila ne pošlje v svet, ampak ga zabeleži kot **demo** — povezava in zabeležka vseeno nastaneta,
tako da se tok lahko preizkusi brez poštnega strežnika.

## 2. Javna stran prijave (stranka)

**Kje:** `https://<domena>/prijava.html?t=<žeton>` — brez prijave, brez aplikacije.

Stran pokaže:

* številko prijave `GP-letnik-zaporedna` in garancijski list `GL-…`,
* stranko in objekt (naslov),
* vrsto prijave in opis s fotografijami,
* potek: **Prijava prejeta → V obdelavi → Rešitev** z datumi,
* **odgovor Roksala** (rešitev, kdo jo je zapisal),
* gumb **Natisni / shrani PDF** (A4, enak zapisnik kot iz pisarne),
* podatke podjetja in opombo o 15-letni garanciji na WoodCore deske.

Žeton (`notify_token`, 24 znakov) nastane ob prvem obvestilu in se ne spreminja — stranko lahko
na isto povezavo napotiš večkrat. Neveljaven žeton vrne **404** in prijazno sporočilo.
Stran je narejena za telefon (en stolpec, veliki gumbi, berljiva tipografija).

## 3. Kartica »S terena« (nadzorna plošča)

Prva kartica v desnem stolpcu nadzorne plošče: koliko **vračil** čaka na knjiženje, koliko
**garancijskih prijav** je odprtih in novih ter koliko **sporočil monterjev** čaka odgovor.
Vsaka vrstica vodi na ustrezno stran.

## 4. Predlog naročilnice iz nizke zaloge (skladišče)

**Kje:** `#/materials` → kartica **Zaloga pod minimumom**.

Za vsak material pod minimumom je predlagana količina (do minimuma), ki jo lahko popraviš.
Gumb **Ustvari osnutek** ustvari naročilnico s statusom *osnutek* (postavke = materiali in količine)
in te prestavi na **Naročilnice**, kjer jo dopolniš (dobavitelj, cene) in oddaš.
Kartica se prikaže samo uporabnikom z pravico pisanja v naročilnice.

## 5. Analiza prijav

**Kje:** `#/garancije`, kartica **Kje se prijave pojavljajo** — število prijav po vrsti objekta
(terasa, ograja, fasada, napušč, pregradna) in povprečni čas do rešitve (»rešeno še isti dan«,
kadar je čas 0–1 dan).

---

## API (v3.9)

| metoda | pot | prijava | opis |
|---|---|---|---|
| `POST` | `/api/warranty_claims/:id/notify` | da, pravica `warranty_claims/update` | pošlje (ali pripravi) obvestilo, vrne `token`, `url`, `path`, `recipient`, `subject`, `body`, `delivered`, `error`, `notified_at` |
| `GET` | `/api/public/claim/:token` | **ne** | javni podatki prijave za stranko |

Javni odgovor vsebuje: `number`, `gl_number`, `date`, `kind`, `description`, `status`,
`resolution`, `resolved_at`, `resolved_by`, `notified_at`, `photos[]`, `client_name`,
`project_title`, `project_address`, `company{name,address,phone,email}`.
Ne razkrije notranjih opomb, cen, ur ali drugih strank.

## Podatki

```sql
ALTER TABLE warranty_claims ADD COLUMN notify_token TEXT DEFAULT '';
ALTER TABLE warranty_claims ADD COLUMN notified_at  TEXT DEFAULT '';
```

Migracija se na SQLite izvede sama ob zagonu (`db.js`), na Postgresu/Neonu z
`node scripts/pg-migrate.js`. Demo podatke doda `node scripts/seed-claims-pg.js` (samo če so
tabele prazne).

## Preizkus

```bash
node scripts/pg-smoke.js http://127.0.0.1:3000   # 49 preverjanj (7 novih za obvestilo + javno stran)
node tests/vracila-claims.test.js                # tok vračila + prijave + obvestila stranki
node tests/demo-vloge.test.js                    # vse strani v vseh vlogah
node tests/garancija-content.test.js             # vsebina garancijskega lista
```

Ročni preizkus: prijavi se kot `rok@roksal.si` / `demo123` → **Garancijske prijave** → odpri
prijavo *GP-2026-002* → **Obvesti stranko** → **Pošlji** → kopiraj povezavo → odpri v telefonu
(ali v drugem brskalniku brez prijave).
