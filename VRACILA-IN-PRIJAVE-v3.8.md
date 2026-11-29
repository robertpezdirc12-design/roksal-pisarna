# Vračilo materiala in garancijske prijave — v3.8

Dve stvari, ki sta prej obstajali samo v glavi monterja in v e-pošti.

## 1. Vračilo materiala s terena

**Problem:** monter je s terena pripeljal 6 distančnikov, 2 deski in pol letve — zaloga v aplikaciji
pa je ostala nespremenjena, ker ostanek ni bil nikjer zapisan. Skladišče se s terenom ni ujemalo.

**Zdaj:** monter v **Evidenci montaže** (kjer podpiše prevzem) v kartici **Ostanek materiala** vpiše,
kaj pripelje nazaj: material izbira s seznama (ali vpiše svojega), doda količino in enoto, lahko več
vrstic. Vsaka vrstica je zapis `material_returns` s statusom **za knjiženje**.

Pisarna na strani **Skladišče** vidi kartico **Vračila s terena** in pri vsaki vrstici gumb
**Knjiži** — zaloga materiala se poveča za vrnjeno količino, zapis se zapre (`knjizeno`, kdo in kdaj).
Vrstico, ki ne drži, lahko prekliče (✕).

Pravice: monter vpiše in vidi vračila za svoje objekte, **knjiži in briše pa le pisarna**
(monter dobi 403, če poskusi sam).

## 2. Garancijske prijave

**Problem:** »deska se je dvignila« je prišlo po telefonu ali e-pošti; ni bilo številke, ni bilo
povezave na garancijski list in ni bilo sledi, kaj je bilo narejeno.

**Zdaj:** stran **Garancijske prijave** (`#/garancije`):

* **Nova prijava** — naročilo/objekt, **GL- številka** garancijskega lista (predizpolnjena, če
  prijavo odpreš z gumbom **Prijavi napako** na strani Garancijski list), datum, vrsta
  (material / montaža / drugo), opis in do 4 **fotografije** (stisnjene v telefonu).
* **Številka `GP-letnik-zaporedna`** (npr. `GP-2026-014`) se dodeli na strežniku — brez podvajanj,
  tudi če dva hkrati vnašata.
* Seznam s števci (odprte, rešene, zavrnjene, skupaj), filtri po statusu in iskanje po številki,
  kupcu, objektu in opisu.
* **Pogled prijave** — status, GL, datum, opis, rešitev, fotografije.
* **Reši prijavo** (pisarna) — status (nova / v obdelavi / rešena / zavrnjena), rešitev in samodejno
  zabeležena oseba in čas.
* **Natisni zapisnik** — A4 »Zapisnik o garancijski prijavi« s podatki, opisom, fotografijami,
  rešitvijo in podpisoma; primeren za stranko in za arhiv.

Pravice: monter prijavo odda in vidi svoje, **rešuje in briše pisarna**.

## 3. Fotografije izvedbe na garancijskem listu (v3.7 → v3.8)

Na strani **Garancijski list** je potrditveno polje **Priloži fotografije izvedbe (3. stran)**.
Fotografije se vzamejo iz **najnovejše zaključene evidence montaže** tega naročila (najprej »po«,
nato »pred«), do 6 slik. Tisk tako da **3 strani A4**: garancijski list, navodila za vzdrževanje in
fotografije s podpisom prevzema. Če fotografij v evidenci ni, je polje onemogočeno in piše zakaj.

## Podatkovni model

| Tabela | Ključna polja |
|---|---|
| `material_returns` | `report_id`, `project_id`, `material_id`, `name`, `qty`, `unit`, `status` (`za_knjizenje`/`knjizeno`), `note`, `created_by`, `booked_at`, `booked_by` |
| `warranty_claims` | `project_id`, `client_id`, `number`, `gl_number`, `date`, `kind`, `description`, `photos`, `status`, `resolution`, `resolved_at`, `resolved_by`, `created_by` |

Migracija: `db.js` ustvari tabeli ob zagonu (SQLite), za PostgreSQL je
`scripts/pg-migrate.js` (idempotentno, `CREATE TABLE IF NOT EXISTS`) — pognan na Neonu.

## Testi

```bash
node tests/vracila-claims.test.js          # cel tok prek API-ja (in čiščenje za sabo)
node tests/garancija-content.test.js       # vsebina garancijskega lista + navodil
node tests/demo-vloge.test.js              # seznami strani po vlogah
BASE=http://127.0.0.1:3000 node scripts/pg-smoke.js
```

`tests/vracila-claims.test.js` preveri tudi pravice: monter vračila ne more knjižiti (403) in
prijave ne more rešiti (403); pisarna lahko — in da se zaloga po knjiženju res poveča.

## Kako to uporablja monter

1. Zaključi montažo → v Evidenci montaže odpre **Ostanek materiala** → **Dodaj** → izbere material,
   vpiše količino → **Shrani vračilo**.
2. Če stranka že ob prevzemu javi napako: **Garancijski list** → **Prijavi napako** → opis + fotografija.

## Kako to uporablja pisarna

1. **Skladišče** → kartica **Vračila s terena** → **Knjiži** (zaloga se popravi).
2. **Garancijske prijave** → odpri prijavo → **Reši prijavo** → status + rešitev → **Natisni zapisnik**
   in pošlji stranki.
