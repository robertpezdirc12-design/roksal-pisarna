# v3.2 — Meritveni listi za tisk (fasada, ograja, terasa)

Za monterja, ki na teren **ne vzame telefona ali tablice**. Doma si natisne prazen **meritveni list A4**,
na objektu meri z metrom in piše vanj — polja na papirju so **enaka poljem v aplikaciji**, zato se podatki
pozneje vnesejo brez prevajanja in brez izgube mer.

Nova stran: **Meritveni listi** (`#/forms`, ikona odložišča) — v meniju jo imajo *admin*, *prodaja* in
**monter**; računovodstvo je ne potrebuje.

---

## 1. Kaj je na strani

* Tri kartice — **Ograja**, **Terasa**, **Fasada** — vsaka s kratkim opisom in seznamom poglavij lista.
* **Natisni** pri vsaki kartici (en list) in **Natisni vse tri (A4)** (trije listi, vsak na svoji strani).
* **Predogled** — list se odpre v oknu, tako kot bo na papirju, z gumbom *Natisni / PDF*.
* Kratek postopek **»Kako izpolnjen list vneseš v aplikacijo«** s povezavama na `#/capture` in `#/sketch`.

![Meritveni listi](shots/196-meritveni-listi.png)

Predogled lista za fasado v aplikaciji: `shots/197-meritveni-list-predogled.png`.
Natisnjeni listi: `shots/198-meritveni-listi-A4.pdf` (vse tri strani), posamezno
`198b-meritveni-list-ograja-A4.png`, `199-meritveni-list-terasa-A4.png`, `200-meritveni-list-fasada-A4.png`.

---

## 2. Zgradba lista (enaka pri vseh treh)

| Blok | Vsebina |
|---|---|
| **Glava** | *Meritveni list — Ograja/Terasa/Fasada*, opozorilo »izmeri z metrom«, desno Roksal (naslov, telefon, e-pošta) |
| **Podatki** | Naročilo / objekt · Stranka · Naslov · **Datum meritve** · **Izmeril** · Telefon stranke |
| **Osnovne mere** | po meri posameznega sistema (spodaj) — vsaka vrstica ima dve polji za vpis |
| **Tabela** | 10 vrstic za odseke / odprtine (od–do, dolžina oz. m², opomba) |
| **Konstrukcija** | stebri/nosilci/profili, razmiki, sidra, podlaga, opombe |
| **Skica** | mreža 5 mm z močnejšo črto vsakih 25 mm, ~84 × 92 mm — dovolj za tloris balkona ali terase |
| **Opombe** | 7 vrstic (42 mm) |
| **Kontrolni seznam** | 5 kljukic, prilagojenih sistemu (podlaga, ovire, dostop, barva, »mere preverjene dvakrat«) |
| **Za pisarno** | kdo je list vnesel v aplikacijo in datum/podpis |
| **Podpis** | *Podpis izmeril* in *Podpis stranke (dogovor o merah)* + drobni tisk |

### Polja po sistemih

**Ograja** — dolžina linije, višina ograje, smer desk (vodoravno/pokončno), širina deske in reža;
polja in stebri (od–do, dolžina, opomba); število stebrov, razmik, odmik od roba/vogala, podlaga
(beton/opeka/les/ploščice), sidra na steber (4 × M10), opombe o ovirah in naklonu.

**Terasa** — dolžina, širina/globina, višina od tal, smer desk, reža med deskami in obroba; razmik nosilcev,
višina podkonstrukcije, distančniki/zračni sloj, število nosilcev, sidra na točko (2 ×), odvod vode/naklon;
odseki in ovire (od–do v m, kaj je tam).

**Fasada** — dolžina, višina, skupna površina (m²), smer desk, širina deske in reža; tabela odprtin
(okno/vrata/prezračevanje, širina, višina, m² — 8 vrstic); razmik profilov, število profilov,
distančnik/zračni sloj, podlaga (opeka, beton, izolacija), sidra na profil (3 ×), opombe (parapet, žleb, odkap).

---

## 3. Kako se papir vrne v aplikacijo

1. Monter doma natisne liste za sisteme, ki jih bo meril (lahko tudi vse tri — list je ena A4 stran).
2. Na objektu vpiše mere in v mrežo nariše skico (stebre kot kvadratke, deske kot črte, ovire z oznako,
   smer odpiranja vrat).
3. Doma ali v pisarni odpre **Zajem s terena** (`#/capture`) ali **Skico** (`#/sketch`) in prepiše mere;
   fotografija ni obvezna — dovolj sta dve meri z metra.
4. Aplikacija iz mer izračuna **material, vijake in montažo** (`wsCompute`) in iz zajema naredi
   **risbo in ponudbo** (glej [`IZ-ZAJEMA-V-PONUDBO-v3.2.md`](IZ-ZAJEMA-V-PONUDBO-v3.2.md)).
5. V polje **»Za pisarno«** na listu se vpiše, kdo je list vnesel in kdaj — list ostane kot dokaz merjenja
   in se priloži k naročilu.

Zakaj tako: monter včasih nima telefona, tablice ali pokritja, papir pa ne odpove. Ker so polja na listu
identična poljem v aplikaciji, ni izgube pri prepisovanju in ni »prevajanja« med papirjem in obrazcem.

---

## 4. Tehnično

* `public/forms.js` — `FORM_SYSTEMS` (ograja/terasa/fasada), `formFields(system)` (vsebina lista),
  `formSheetHtml(system)` (HTML lista), `formsDoc(systems)` (celoten dokument za tisk), `formsPrint(systems)`
  (novo okno + `print()`), `formsPreview(system)` (predogled v modalnem oknu), `renderForms()` (stran).
* Slogi lista so **omejeni na `.fm-doc`**, da ne vplivajo na aplikacijo. Mreža skice ni CSS-gradient in ne
  SVG-pattern, ampak **eksplicitne črte** (`svgGrid()`), ker se vzorec pri tisku v PDF v Chromu ni obnesel
  enako kot na zaslonu; enote so v **mm**, zato je mreža na papirju res 5 × 5 mm.
* Tisk: `@page { size: A4; margin: 10mm }`, vsak list `page-break-after: always`.
* Stran je na voljo tudi v samostojni različici (`build-standalone.js` vključi `forms.js`) — tiskanje deluje
  brez strežnika.

---

## 5. Preverjeno

| Preizkus | Rezultat |
|---|---|
| `#/forms` kot **monter** | meni: Nadzorna plošča · Zajem · Skica · **Meritveni listi** · Dobave · Planer · Skladišče (7 strani) |
| Kartice | Ograja, Terasa, Fasada + »Natisni vse tri (A4)« |
| Predogled ograje | odprt modal, 10 vnosnih polj v blokih, mreža skice, gumb *Natisni / PDF* |
| Tisk vse treh | dokument s **3 listi**, naslovi *Meritveni list — Ograja / Terasa / Fasada*, PDF **3 strani A4** |
| Vse vloge | rok 15/15, nina 15/15, petra 10/10, igor 7/7 strani — brez napak konzole in brez 4xx |
| Samostojna različica | `file://…/Roksal-demo.html` → meritveni listi se odprejo, 3 gumbi za tisk |

---

## 6. Kaj je še mogoče dodati (ni del v3.2)

* **QR koda** na listu, ki na telefonu odpre isti zajem s prednastavljenim sistemom in merami —
  uporabno, ko monter telefon vseeno ima.
* **Skeniranje izpolnjenega lista** (fotografija papirja → priponka k izmeri), da ostane dokaz merjenja.
* **Vnaprej izpolnjen list** iz obstoječega naročila (stranka, naslov, datum) — manj prepisovanja v pisarni.
* **Ožji list za montažo** (samo kontrolni seznam in mere stebrov) na pol A4.
