# Obvestila in opomniki ponudb (v3.11)

Kaj je novega v v3.11.0: vsako sporočilo stranki je vidno in ga je mogoče ponoviti; ponudba, ki
ostane brez odgovora, dobi opomnik.

---

## 1. Stran Obvestila (`#/obvestila`)

**Kdo jo vidi:** administrator in prodaja (pravica `notifications/read`).

Kaj pokaže:

* **Števce:** Poslano · Zabeleženo · Napake · Skupaj.
* **Seznam** vseh sporočil (najnovejša zgoraj): kdaj, prejemnik (+ stranka), zadeva in začetek
  besedila, vrsta sporočila, status pošiljanja in morebitna napaka.
* **Filtri:** po statusu (*poslano / zabeleženo / napake*) in po vrsti (*ponudba, opomnik ponudbe,
  garancijska prijava, opomnik prijave, potrditev termina, opomnik pred montažo …*) ter iskanje po
  prejemniku, zadevi in besedilu.
* **Podrobnosti** (klik na vrstico): celotno besedilo, kdo ga je poslal, povezava na stranko in
  naročilo, gumb **Kopiraj besedilo**.
* **Pošlji znova** — sporočilo gre ponovno skozi isti kanal (Resend / webhook / demo), zabeleži se
  nov datum in kdo ga je poslal. Uporabno, ko se stranka pritoži, da ni prejela pošte.

Vrste sporočil (`template`) in njihove oznake so v `public/obvestila.js` (`NOTIFY_TPL`); nova vrsta
se prikaže samodejno, ko se pojavi v bazi.

## 2. Ponudbe brez odgovora

**Kje:** `#/quotes` → stolpec **Odgovor**.

* Za ponudbo v statusu *poslano* piše, koliko dni čaka (*12 dni*), kolikokrat je bil opomnik že
  poslan (*1× opomnik · 20. 11. 2026*) in — če je odgovora konec — gumb **Pošlji opomnik**.
* Okno ponudi pripravljeno besedilo:

  > Pozdravljeni, ponudba PON-2026-043 (2.984,00 €) je še vedno veljavna in čaka na vaš odgovor.
  > Poslali smo jo pred 12 dnevi. Cena velja do 15. 12. 2026. … Ponudba in potrditev: `[TU-BO-POVEZAVA]`

* Po pošiljanju se prikaže javna povezava do ponudbe (`/potrditev.html?t=…`) in **kratko besedilo za
  SMS/Viber** (do 300 znakov) z gumboma za kopiranje.
* Zabeleži se `reminded_at` in `reminder_count`; za **sprejeto** ali **zavrnjeno** ponudbo strežnik
  vrne **409** (*»Ponudba je zaključena — opomnika ni več smiselno pošiljati.«*).
* Meja je **7 dni** (`QUOTE_REMIND_DAYS`), merjeno od `sent_at` (ali `created_at`, če `sent_at` ni
  zapisan). Ponovni opomnik je mogoč po naslednjih 7 dneh.

**Nadzorna plošča:** kartica *S terena* ima vrstico **Ponudbe brez odgovora** s številom in
najstarejšo ponudbo v dnevih; klik vodi na seznam ponudb. Različice iste ponudbe (A/B/C) štejejo
enkrat — stranka odgovarja na skupino.

---

## API (v3.11)

| metoda | pot | prijava | opis |
|---|---|---|---|
| `POST` | `/api/quotes/:id/remind` | da (`quotes/update`) | telo `{recipient?, subject?, body?}`; vrne `url`, `path`, `sms`, `delivered`, `channel`, `reminded_at`, `reminder_count` |
| `POST` | `/api/notifications/:id/resend` | da (`notifications/write`) | ponovno pošlje zabeleženo obvestilo; vrne `delivered`, `channel`, `sent_at`, `notification` |
| `GET` | `/api/notifications` | da | seznam z `client_name` in `project_title` |
| `GET` | `/api/dashboard` | da | nova polja `ponudbeBrezOdgovora`, `ponudbeNajstarejsa` |

## Podatki

```sql
ALTER TABLE quotes ADD COLUMN reminded_at    TEXT DEFAULT '';
ALTER TABLE quotes ADD COLUMN reminder_count INTEGER DEFAULT 0;
```

SQLite: samodejno ob zagonu · Postgres/Neon: `node scripts/pg-migrate.js`.

## Preizkus

```bash
node scripts/pg-smoke.js http://127.0.0.1:3000   # 64 preverjanj
node tests/vracila-claims.test.js
node tests/demo-vloge.test.js                    # rok 19/19, nina 19/19, petra 10/10, igor 10/10
node tests/garancija-content.test.js
```

Ročni preizkus: `rok@roksal.si` / `demo123` → **Ponudbe** → pri *PON-2026-043* klik **Pošlji
opomnik** → kopiraj povezavo → **Obvestila** → odpri sporočilo → **Pošlji znova**.
