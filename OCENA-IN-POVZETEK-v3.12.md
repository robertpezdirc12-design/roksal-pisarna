# Ocena stranke in dnevni povzetek — v3.12

Namen: prijava ni zaključena, ko je rešena, ampak ko stranka pove, da je bila rešitev v redu.
In pisarna ne potrebuje jutranjega pregledovanja petih strani — dovolj je en povzetek.

---

## 1. Ocena stranke po rešitvi

### Kje jo stranka odda

Javna stran prijave (`/prijava.html?t=<žeton>`) — ista povezava, ki jo stranka prejme po e-pošti
ob rešitvi. Ko je status **rešena** ali **zavrnjena**, se pod blokom »Kaj se dogaja« pojavi:

* naslov **Kako smo rešili vašo prijavo?**
* pet zvezdic (1–5) z oznako ob izbiri (*Slabo … Odlično*)
* neobvezen komentar (do 800 znakov)
* gumb **Pošlji oceno**

Po oddaji se blok spremeni v zahvalo: zvezdice (samo za branje), »Ocenili ste 4/5 — Zelo dobro«,
datum in zapisan komentar. Stran lahko stranka osveži — ocena ostane.

Pri prijavi, ki še ni rešena, bloka ni. Pri že ocenjeni prijavi je takoj videti zahvala.

### Kaj velja na strežniku

| Zahteva | Odgovor |
| --- | --- |
| `POST /api/public/claim/:token/rate { rating, text }` | `201 { ok, rating, rated_at, text }` |
| neveljaven / preklican žeton | `404` |
| prijava še ni rešena ali zavrnjena | `409` |
| ocena ni celo število 1–5 | `400` |
| prijava je že ocenjena | `409` (vrne obstoječo oceno in datum) |

Ocena se zapiše v `warranty_claims.rating`, `rating_text`, `rated_at` in v dnevnik aktivnosti.
Urejanje prijave v pisarni teh polj **ne prepiše** — enako kot pri `notify_token`.

### Kaj vidi pisarna

* **Seznam prijav** — pod statusom zvezdice in »4/5«.
* **Podrobnosti prijave** — blok *Ocena stranke*: zvezdice, ocena, komentar, datum;
  pri rešeni prijavi brez ocene opomba, da oceno odda stranka na svoji povezavi.
* **KPI vrstica** — kartica *Ocena strank*: povprečje (npr. **4/5**), število ocen in koliko jih je 4–5.

---

## 2. Dnevni povzetek

Kartica **Dnevni povzetek** na nadzorni plošči (desni stolpec, pod *S terena*) pokaže:

* ponudbe brez odgovora (+ najstarejša v dnevih),
* odprte garancijske prijave (+ koliko jih je brez odgovora 7+ dni),
* vračila materiala, ki čakajo knjiženje,
* zapadle račune in znesek,
* sporočila s terena brez odgovora,
* današnje termine (do 3),
* povprečno oceno strank.

Vsaka vrstica vodi na svojo stran. Če ni nič odprtega, kartica napiše *Vse je urejeno*.

Gumb **Pošlji** odpre prejemnika (privzeto e-pošta prijavljenega uporabnika) in ob potrditvi:

1. sestavi besedilo povzetka (datum, vse postavke, Roksal d.o.o.),
2. pošlje skozi isti kanal kot druga obvestila (Resend, če je `RESEND_API_KEY`, sicer demo),
3. zabeleži obvestilo vrste **dnevni_povzetek** v *Obvestila* (kdo, kdaj, prejemnik, celotno besedilo),
4. pokaže pripravljeno besedilo z gumbom **Kopiraj**.

Primer besedila:

```
Dnevni povzetek — 29. november 2026

Ponudbe brez odgovora: 1 (najstarejša 12 dni)
Garancijske prijave: 2 odprti, 1 brez odgovora 7+ dni
Vračila materiala za knjiženje: 1
Zapadli računi: 1 (4.210,00 €)
Sporočila s terena brez odgovora: 2
Danes na terenu: 3 (07:00 Montaža terase – dan 1 · 10:00 Ogled in izmere · 13:00 Dostava)
Ocene strank: 4/5 (3)

Roksal d.o.o.
```

### Pravice

| | povzetek bere | povzetek pošlje |
| --- | --- | --- |
| Rok (admin) | ✓ | ✓ |
| Nina (prodaja) | ✓ | ✓ |
| Petra (računovodstvo) | ✓ | — (403) |
| Igor (monter) | — (403) | — |

Pošiljanje gre skozi dovoljenje `notifications: write`, zato velja isto pravilo kot za pošiljanje
drugih obvestil.

---

## 3. Podatki in migracija

```sql
ALTER TABLE warranty_claims ADD COLUMN rating INTEGER DEFAULT 0;
ALTER TABLE warranty_claims ADD COLUMN rating_text TEXT DEFAULT '';
ALTER TABLE warranty_claims ADD COLUMN rated_at TEXT DEFAULT '';
```

* SQLite: `db.js` poskrbi ob zagonu (CREATE + ALTER).
* PostgreSQL (Neon): `node scripts/pg-migrate.js` — izvedeno, 22 tabel.

## 4. Demo podatki

| Prijava | Stanje | Ocena |
| --- | --- | --- |
| GP-2026-001 | v obdelavi | — |
| GP-2026-002 | rešena | **5/5** — »Ekipa je prišla v dveh dneh, ograja je kot nova. Hvala!« |
| GP-2026-003 | rešena | **3/5** — »Rešitev je dobra, le na nadomestni profil smo čakali predolgo.« |
| GP-2026-004 | rešena | čaka na oceno (za preizkus zvezdic) |

Povprečje v demu: **4/5** pri dveh ocenah.

## 5. Preizkusi

* `node scripts/pg-smoke.js` — 78 preverjanj (ocena, 409/400/404, dnevni povzetek, pravice vlog).
* `node tests/vracila-claims.test.js`, `garancija-content.test.js`, `demo-vloge.test.js`.
* Ročno (Playwright): zvezdice na telefonu, zahvala po oddaji, prikaz ocene v seznamu in
  podrobnostih, pošiljanje povzetka in kopiranje besedila.
