# Roksal v oblak — Neon (PostgreSQL) + Vercel

Aplikacija je ista kot prej. Spremenjeno je samo **od kod bere podatke**: namesto datoteke
`data/roksal.db` (SQLite) jih v oblaku bere iz **PostgreSQL baze pri Neonu**. Koda se sama odloči:

| Kje teče | Kaj uporabi |
| --- | --- |
| računalnik v pisarni / namizna različica | SQLite (`data/roksal.db`) — ničesar ni treba nastaviti |
| Vercel (oblak) | PostgreSQL — ker je nastavljena `DATABASE_URL` |

Odločitev je v `store.js` (3 vrstice): če je `DATABASE_URL` nastavljen, naloži `db-pg.js`,
sicer `db-sqlite-async.js`. Nobena pot v `server.js` ne ve, katera baza je spodaj.

---

## Kaj je v oblaku

* **Spletna stran + API:** Vercel, regija **fra1** (Frankfurt) — blizu Neona (eu-central-1) in
  blizu Kranja.
* **Baza:** Neon PostgreSQL 16, projekt `roksal-pisarna`, baza `neondb`, 20 tabel.
* **Povezava:** samo prek *pooled* naslova (`…-pooler…`), ker brezstrežniška funkcija vsak
  zagon odpre novo povezavo. `PG_POOL_MAX` je zato 2 (na Vercelu) oz. 8 (drugje).
* **Prijava:** enaka kot prej (`rok@`, `nina@`, `petra@`, `igor@` + `demo123`), piškotek JWT
  podpiše `JWT_SECRET` iz okolja.

### Naslov

```
https://roksal-pisarna-robertpezdirc12-designs-projects.vercel.app
```

(Produkcijska domena projekta; vsaka objava dobi še svoj `…-<hash>.vercel.app` naslov.)

> **Pomembno:** pri novem projektu je Vercel privzeto vklopil *Deployment Protection* (Vercel
> Authentication). Takrat vsak obisk vrne prijavo v Vercel in monter s telefona ne pride noter.
> Za ta projekt je zaščita **izklopljena** (`ssoProtection: null`), dostop pa varuje prijava same
> aplikacije (e-pošta + geslo, piškotek JWT). Če se kdaj znova vklopi, jo izklopiš v
> *Project → Settings → Deployment Protection → Vercel Authentication → Disabled*.

---

## Postavitev od začetka (če bi bilo treba ponoviti)

1. **Neon** — projekt `roksal-pisarna` (PG16, eu-central-1), baza `neondb`.
   `pg-schema.sql` naloži tabele:
   ```bash
   psql "$DATABASE_URL" -f pg-schema.sql
   ```
2. **Prenos obstoječih podatkov** iz pisarniške SQLite baze (`data/roksal.db`):
   ```bash
   DATABASE_URL="postgresql://…pooler…" node scripts/pg-import.js
   ```
   Skript prebere `data/roksal.db`, izprazni tabehe v Neonu in jih napolni (192 vrstic, 20 tabel),
   nato popravi števce id-jev (`setval`).
3. **Vercel** — projekt poveži z repozitorijem `roksal-pisarna`, veja `main`.
   Okoljske spremenljivke (Production + Preview):
   * `DATABASE_URL` = pooled naslov iz Neona (`…-pooler…&sslmode=require`),
   * `JWT_SECRET` = poljuben dolg niz (brez njega bi se ob vsaki objavi odjavili),
   * neobvezno `PG_POOL_MAX=2`.
4. **Objava** — `git push` na `main`; Vercel zgradi sam (`npm install --omit=dev`, brez build koraka).

---

## Kako je koda prilagojena

* `db-pg.js` — prevajalnik poizvedb: `?` → `$1`, `LIKE` → `ILIKE`, `date('now')`,
  `strftime('%Y-%m', …)`, `MAX(0, …)` → `GREATEST(0, …)`, `INSERT` dobi `RETURNING id`.
  `COUNT`/`SUM` vrneta število, ne niza.
* `db-sqlite-async.js` — ovitek okoli obstoječe SQLite kode, da imata oba pogona enak (async) vmesnik.
* `server.js` — vsak dostop do baze je `await`; skupni lovilec napak poskrbi, da napaka v eni poti
  ne podre celega strežnika (`Express 4` tega ne naredi sam).
* Nadzorna plošča pošlje svoje poizvedbe **vzporedno** (19 zaporednih krogov → 3) — v oblaku je
  vsak krog do baze dodatna milisekunda ali dve, v pisarni pa je bila razlika 2,8 s → 0,5 s.

## Preizkusi

```bash
# 36 preizkusov čez celotno API pot (pravice, CRUD, štoparica, zaloga, javna ponudba)
node scripts/pg-smoke.js https://roksal-pisarna-robertpezdirc12-designs-projects.vercel.app

# čiščenje po preizkusih (izbriše testne ure, vrne zalogo in račun)
DATABASE_URL="…" node scripts/pg-reset-demo.js
```

## Česa oblak ne dela

* **Datoteke na disk** — brezstrežniška funkcija je začasna. Priloge, ki jih aplikacija shranjuje
  kot datoteke (npr. izvozi), v oblaku ne obstanejo; fotografije s terena se shranjujejo v bazo
  (base64) in te ostanejo.
* **Natisljivi listi in PDF** se izdelajo v brskalniku, zato v oblaku delujejo enako.
* **Namizna različica (Electron)** ostane na SQLite in se ne povezuje v oblak.

## Varnost

* Gesla so v bazi zgoščena (bcrypt), seja je podpisana (JWT, 12 h).
* `DATABASE_URL` in `JWT_SECRET` sta le v Vercelu (encrypted env) in v `/home/user/.keys/`
  na razvojnem računalniku — nikoli v gitu.
