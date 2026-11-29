# Revizije ponudbe A/B/C — v2.2

_Cilj: ena ponudba, več izvedb (barva, deska, alu zaključki, z montažo ali brez) — stranka vidi vse
različice drugo ob drugi in potrdi točno eno; prodaja ima pregled, kaj je izbrano._

Zgrajeno 29. 11. 2026. Točka **3** iz načrta v [`ANALIZA-konkurenca.md`](ANALIZA-konkurenca.md).

![različice v seznamu ponudb](shots/70-ponudbe-razlicice.png)

---

## 1. Model

Revizija ni novo naročilo in ni nova ponudba — je **različica iste ponudbe**. Zato so v tabeli
`quotes` štirje novi stolpci:

| Stolpec | Pomen | Primer |
| --- | --- | --- |
| `group_no` | matična številka ponudbe, skupna vsem različicam | `PON-2026-043` |
| `rev` | oznaka različice A–F | `B` |
| `variant` | kaj je pri tej različici drugače (vidi jo tudi stranka) | `Alu zaključki, skrita pritrjevanje` |
| `parent_id` | iz katere različice je nastala (veriga A → B → C) | `12` |

Številka različice je `PON-2026-043-B` (matična številka + črka), osnovna ponudba obdrži
`PON-2026-043`. Vsaka različica ima **svoje postavke, svojo ceno in svoj javni token** — zato lahko
stranka preklaplja med njimi, ne da bi kaj prepisali.

## 2. Kako teče pri prodaji

1. Pri ponudbi je nova ikona **Različice** (sloji). Klik odpre pregled **A / B / C**: kaj je
   drugače, znesek, **razlika proti osnovni** (`+225,00 €`, `−810,00 €`) in status.
2. **Nova različica** — vpišeš »kaj je drugače« in klikneš *Ustvari*: nastane kopija postavk z
   naslednjo črko, takoj se odpre urejevalnik, da prilagodiš postavke. Do šest različic (A–F).
3. V seznamu ponudb je pri skupini **samo najnovejša različica** (ali potrjena, če je katera
   potrjena), z oznako `A/B/C` in podnaslovom »3 različice · kaj je drugače«. Seznam tako ostane
   kratek, vse različice pa so en klik stran.
4. Povezava za stranko je **ena za vse različice** — stranka na isti strani vidi zavihke A/B/C.

![pregled različic](shots/71-razlicice-modal.png)

## 3. Kaj vidi stranka

Na strani za potrditev (`/potrditev.html?t=…`) so nad ponudbo **zavihki različic** s kratkim opisom
in ceno. Preklop takoj posodobi postavke, znesek in gumb za potrditev (»Potrjujem različico B ·
4 019,00 €«). Pod naslovom piše »Ograja 18 m – Hočevar · **različica B**«.

Ko stranka potrdi:
- izbrana različica dobi status **Sprejeto** in sled soglasja (ime, datum, ura, IP, podpis),
- **ostale različice iste ponudbe se samodejno označijo »Ni izbrana«** in v njihovem zavihku piše
  »NI IZBRANA«; če jih stranka pozneje odpre, dobi mirno sporočilo *Ta različica ni bila izbrana* s
  povezavo na izbrano,
- zgornja značka se obarva zeleno: »Izbrana različica B — ostale različice ne veljajo več.«,
- v aktivnost se zapiše `potrdi ponudbo PON-2026-043-B (različica B) na spletu … — 2 drugih različic ni izbranih`.

![stranka izbira različico](shots/72-razlicice-stranka.png)
![različica B na strani stranke](shots/73-razlicica-b-stranka.png)
![potrjena različica B](shots/74-razlicica-b-potrjena.png)

## 4. API

```
POST /api/quotes/:id/revision     (prijava) { variant } → nova različica s kopijo postavk
GET  /api/public/quote/:token     (javno)   + polja rev, variant, group_no in group[]
POST /api/public/quote/:token/accept (javno) potrdi izbrano različico, ostale → 'ni_izbrana'
```

- `group[]` v javnem odgovoru vsebuje vse različice: `rev`, `variant`, `total`, `token`, `status`,
  `accepted`, `is_current`. Če različica še nima tokena, se ustvari ob prvem prikazu strani.
- Status `ni_izbrana` je nov v seznamu statusov ponudbe (siv, »Ni izbrana«) in ima svoj filter.
- Nove ponudbe dobijo `group_no = number` in `rev = 'A'` že ob ustvarjanju (tudi v samostojni
  različici), zato je vsaka ponudba samodejno veljavna skupina s tremi različicami.

## 5. Preverjeno (29. 11. 2026)

| Kaj | Rezultat |
| --- | --- |
| Seznam ponudb | 6 vrstic (8 zapisov v bazi) — skupina `PON-2026-043` prikazana kot `C` · »3 različice · Samo dobava, brez montaže« |
| Pregled različic | A 3 794 € / B 4 019 € (+225) / C 2 984 € (−810), 3–4 postavke |
| Nova različica | iz C nastane `PON-2026-043-D` s kopijo postavk in lastnim opisom; obrazec se odpre z izpolnjenimi polji |
| Stranka | zavihki A–D, preklop spremeni znesek in gumb; potrditev B → B »Sprejeto«, A/C/D »Ni izbrana« |
| Po potrditvi | seznam pokaže potrjeno različico B z imenom in datumom; modal pokaže zelen blok »Izbrana različica B« |
| Mobilno 412 px | 0 px vodoravnega prelivanja, zavihki se prelomijo v dva stolpca |
| Samostojna različica | združevanje in ustvarjanje različic deluje (brez javne strani, kot prej) |
| Regresija | vseh 9 strani + ustvarjanje/urejanje/brisanje ponudb, 0 napak v konzoli |

## 6. Omejitve in naslednji koraki

- **Primerjava različic** je tabelarična (kaj je drugače + cena). Predlog: stranski prikaz postavk
  »samo v B« / »samo v C« (diff po vrsticah) — uporabno, ko se razlikuje veliko postavk.
- **Ni »predloga različice«** (npr. vedno ista trojka: standard / premium / dobava) — predlog:
  shranjene predloge razlik za hitro pripravo.
- Številka različice je vezana na črko do F; za več variant bi bilo treba preiti na `-R2` številčenje.
- Ko je različica izbrana, ostanejo ostale trajno v stanju »Ni izbrana« — predlog: arhiv po 90 dneh.
- **Naslednji korak načrta je točka 4** — 3D/živa povezava za stranko (vrtljiv model iz istih
  parametrov, ki jih že pozna Delavnica), nato točka 5 (planer s povleci-in-spusti).

## 7. Datoteke

| Datoteka | Kaj je notri |
| --- | --- |
| `db.js` | stolpci `group_no/rev/variant/parent_id`, migracija, demo skupina A/B/C na `PON-2026-043` |
| `server.js` | `POST /api/quotes/:id/revision`, `group[]` v javnem payloadu, `ni_izbrana` pri potrditvi, `group_no` ob ustvarjanju |
| `public/potrditev.html` | zavihki različic, besedilo potrditve po različici, stanje »ni izbrana« |
| `public/app.js` | `quoteSiblings/quoteLatest/revChip`, modal različic, oznaka v seznamu, polje *Različica* |
| `public/styles.css` | `.rev-chip`, `.rev-table` |
| `build-local-api.js` | `quotes/:id/revision`, `group_no` pri novih ponudbah |
