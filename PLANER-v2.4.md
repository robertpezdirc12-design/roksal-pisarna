# Planer Montaž — teden, ekipe, povleci-in-spusti (v2.4)

_Cilj: vodja montaže v enem pogledu vidi teden po ekipah in termin prestavi z miško ali prstom —
brez obrazcev, brez iskanja po datumih._

Zgrajeno 29. 11. 2026. Točka **5** iz načrta v [`ANALIZA-konkurenca.md`](ANALIZA-konkurenca.md).

![planer](shots/91-planer.png)

---

## 1. Kaj je na zaslonu

- **Mreža**: vrstice = **ekipe**, stolpci = **pon–ned** tekočega tedna (vikend svetlejši).
- **Vrstica tedna**: `30. nov – 6. dec 2026`, številka tedna (49), število terminov in ekip;
  puščici za prejšnji/naslednji teden in gumb **Ta teden**.
- **Kartica termina**: ura, vrsta (dobava / montaža / ogled — barvna črta), naziv, dodatni člani
  ekipe; opravljeni termini so zeleno obarvani s kljukico.
- **Glava dneva** kaže število terminov tistega dne; današnji dan je obarvan.
- **Ekipa** je `vodja` (prvo ime v polju *Ekipa*) — ostali člani so na kartici.
- **Neplanirano** (spodaj): naročila v statusu *naročeno / ponudba / dobava*, ki še nimajo termina.
- Klik na kartico odpre obrazec termina; prazna celica ima na hover **+** za nov termin s
  prednastavljenim datumom in ekipo.

## 2. Vlečenje

| Kaj | Kaj se zgodi |
| --- | --- |
| Kartica → drug dan, ista ekipa | spremeni se `date` |
| Kartica → druga ekipa | zamenja se **vodja**, ostali člani ostanejo (`Nina Zupan, Marko Vidmar`) |
| Kartica → prazna celica | isto, termin ostane v isti ekipi ali se prestavi |
| Neplanirano → celica | **ustvari se nov termin** (`Montaža – <naročilo>`, 08:00, izbrana ekipa) |
| Klik brez vlečenja | odpre se obrazec termina |

Med vlečenjem se izvirna kartica zasenči, ob kazalcu je poševna »senca«, ciljna celica pa dobi
rumen obroč. Sprememba se shrani **takoj** (optimistično: mreža se premakne najprej, `PUT` gre za
tem); če strežnik zavrne, se kartica vrne na prejšnje mesto in prikaže se opozorilo.

Na telefonu se mreža drsno pomika vodoravno, stolpec z ekipami ostane pripet.

## 3. Podrobnosti izvedbe

- Vlečenje je na **pointer events** (miš, prst, pero) — ni odvisno od HTML5 drag&drop, zato deluje
  tudi na dotik; prag 6 px loči klik od vlečenja.
- Ciljna celica se najde z `elementFromPoint().closest('[data-cell]')`, kar deluje tudi, ko kazalec
  prečka meje celic in kartice.
- Teden se računa **lokalno** (`plWeekStart` na ponedeljek, ISO številka tedna); datumi so zapisani
  kot `YYYY-MM-DD` brez časovnega pasu, zato ni zamika čez polnoč.
- Ob prvem obisku planer **skoči na najbližji teden z delom**, če ta teden nima terminov (v demu:
  30. nov), kasneje pa se drži izbire uporabnika.
- Vse spremembe gredo skozi obstoječi `/api/schedule` (`PUT`, `POST`) — v seznamu
  *Dobave in montaže* so vidne takoj, prav tako na nadzorni plošči.
- Deluje tudi v samostojni različici (vgrajeno zaledje, spremembe v pomnilniku brskalnika).

## 4. Preverjeno (29. 11. 2026)

| Kaj | Rezultat |
| --- | --- |
| Prikaz | teden 49 (30. 11. – 6. 12.), 3 termini, 4 ekipe: Igor Lozar 2 · Nina Zupan 1 · Marko Vidmar 0 · Skladišče Kranj 0 |
| Vlečenje na drugo ekipo | `Montaža terase – dan 1` → Nina Zupan, 2. 12.; na strežniku `date: 2026-12-02`, `crew: "Nina Zupan, Marko Vidmar"` |
| Vlečenje iz »Neplanirano« | ustvarjen termin `Montaža – Pregradna stena 12 m² – Sunrose 7`, 1. 12., Marko Vidmar |
| Klik na kartico | odpre obrazec z izpolnjenim nazivom |
| Tedni | 23.–29. nov → 30. nov–6. dec → 7.–13. dec, gumb *Ta teden* se vrne |
| Mobilno 412 px | 0 px vodoravnega prelivanja, mreža drsi, ekipe pripete |
| Samostojna različica | vlečenje deluje, kartica se prestavi v ciljno celico, 0 napak |
| Regresija | vseh 10 strani, 0 napak v konzoli |

## 5. Omejitve in predlogi

- **Ena ekipa na termin** (polje `crew` je besedilo). Predlog: ekipe kot šifrant + več ekip na termin.
- **Brez trajanja** (kartica je točka v dnevu, ne blok 07:00–15:00) — predlog: `start`/`end` in
  opozorilo ob prekrivanju.
- **Brez tedenskega povzetka ur / zasedenosti** — predlog: stolpec »dni na terenu« in kapacitete.
- Ni **povleci-razširi** za več dni (montaža, ki traja 3 dni) — predlog: razteg čez več celic.
- Ni sinhronizacije s koledarjem (Google/Outlook) — smiselno šele po točki 6 (obveščanje).

## 6. Naslednji korak

Točka **6** iz načrta — **obveščanje stranke iz termina** (SMS/e-pošta: »jutri ob 7h prihajamo«),
kar se pripne na kartico termina in uporabi podatke, ki jih planer že ima.

## 7. Datoteke

| Datoteka | Kaj je notri |
| --- | --- |
| `public/app.js` | `renderPlanner()`, tedenski izračuni, vlečenje (`startPlDrag`), prefill obrazcev |
| `public/styles.css` | `.pl-*` (mreža, kartice, senca pri vlečenju, mobilna postavitev) |
| `public/app.js` (NAV) | nova postavka **Planer** med »Dobave in montaže« in »Skladišče« |
