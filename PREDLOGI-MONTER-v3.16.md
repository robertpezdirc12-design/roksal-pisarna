# Kaj izboljšati za monterja — na terenu in v delavnici

**Meritve · razrezi · vijaki**
Raziskovalno-predlogovni dokument · 29. 11. 2026 · izhodišče: v3.15.0

---

## ✅ Izvedeno (29. 11. 2026)

Vse štiri faze so izdane, objavljene in preverjene v produkciji:

| Faza | Verzija | Kaj je šlo v produkcijo |
|---|---|---|
| 1 | **v3.16.0 / 3.16.1** | kerf 3,2 mm, best-fit, odpadek v % in €, lista razreza z nalepkami K-xx, sanity opozorila |
| 2 | **v3.17.0** | 4 vrste vijakov + svedri, sponke po geometriji (39,4 → 20,2 kos/m²), prečni nosilci, ročaj na 50 cm, tabela PRITRDILA |
| 3 | **v3.18.0** | checklist z 12 točkami in 5 meritvami z mejami, blokada koraka 7, kontrola razreza v koraku 6 |
| 4 | **v3.19.0** | primerjava zaloge 2200/3000/4000/5800 mm, register odrezkov (`offcuts`), toleranca meritve na listi |

Podrobnosti: `CHANGELOG.md` (v3.16–v3.19). Spodnji dokument ostaja kot izhodiščna analiza.

---

## 0. Povzetek v šestih vrsticah

1. **Razrez ne pozna debeline lista** — koda prilega kose v palico brez 3,2 mm na rez, zato so najdaljši kosi na papirju dolgi točno do konca palice, v delavnici pa 3 mm prekratki. To je edina napaka v dokumentu, ki lahko uniči material.
2. **Razrez uporablja „prvi ustreza"** (first-fit) namesto „najboljši ustreza" (best-fit) in ne vrača odrezkov v obtok — po literaturi je razlika med ročnim načrtovanjem in best-fit ~15–25 % → 6–12 % odpadka.
3. **Sponke in vijaki se naročajo po formuli, ki ni preverjena z geometrijo** — pri terasi pridemo na ~35–39 sponk/m² (2 / (0,145 m × 0,35–0,40 m)), proizvajalci predpisujejo 20–22/m² → precenjen material za ~70–80 %.
4. **En sam „Vijak inox 5×50" za vse detajle** — romb rabi 3,9 mm vijak + 3,2 mm sveder skozi alu in 4,2–4,5 mm luknjo v rombu; polna deska vidno 5×50; ročaj na 50 cm. Monter danes iz pakirne liste ne vidi, kateri vijak gre kam.
5. **Terenski checklist je beseden, ne številčen** — 10 kljukic brez vrednosti. Pravila (razmik stebrov ≤ 145 cm, reža 5–6 mm, deska ≥ 30 mm od tal, luknja 1 mm večja od vijaka) obstajajo v kalkulatorju **Montaža**, ne pa na listu, ki ga ima monter v roki.
6. **Meritev nima tolerance** — telefon/AR je ±2–5 cm, laserski merilnik ±1–2 mm. Aplikacija tega ne razlikuje, zato kos, izmerjen z AR, izgleda enako verodostojno kot tisti z DISTO.

Predlagam 4 faze (v3.16 → v3.19), prva je čisto tehnična in prinese največ: **kerf + best-fit + lista razreza po palicah + sanity opozorila**.

---

## 1. Kaj že imamo (da ne podvajamo)

| Kos | Kje | Stanje |
|---|---|---|
| Razrez palic (first-fit), odpadke v mm/%, € in kg | `public/workshop.js` → `wsBars()` | deluje, brez kerfa |
| Kalkulator ograje/terase z pravili proizvajalca (maxPost 145/133/110, alu cev, raztezek po tabeli temperature, vrtina 3,2 / 4,2–4,5 mm, reža 5–6 mm, letve 30–35 cm, ročaj ≤ 4 m / 50 cm) | `public/montaza.js` | **bogato in pravilno** — a ločeno od delavnice |
| Risba + razrez (vizualni prikaz palic) | `public/risba.html` / `risba.js` | prikaz, ne izračun |
| Terenski paket A4 (meritveni list, pakirna lista, checklist, primopredaja) | `public/fieldpack.js` | checklist beseden, 10 točk |
| Tehnični paket 8 korakov (Sklop 5) | `public/workflow.js` | korak 6 „Naročilnica–razrez" preverja le papirje |
| Offline queue za terenske vnose | `public/offline.js` + `tests/offline-queue.test.js` | test še rdeč (znano) |

Ključna ugotovitev: **znanje o WPC je v aplikaciji že zapisano — manjka povezava med znanjem (Montaža) in izračunom (Delavnica) ter med izračunom in listom, ki ga monter dobi v roke.**

---

## 2. Razrezi (delavnica) — največji donos

### 2.1 Debeline lista (kerf) — napaka, ki dela prekratke kose

**Danes:** `if (b.used + len <= stock)` → palica 3000 mm sprejme 3 × 1000 mm. V resnici 3 rezi × 3,2 mm = 9,6 mm preveč.

**Predlog:**
- Konstanta `WS_KERF = 3.2` mm (nastavljiva 2,5–4,0; panelna žaga 4,0, ročna 2,5).
- Pogojevanje: `used + len + kerf * (cuts + 1) <= stock`.
- Odpadek se zmanjša za kerf × število rezov; v izpisu pokaži **„odpadek 34 mm + 4 rezi × 3,2 mm"**.
- Poseben opomin, ko je kos **na meji** (`ostanek < 20 mm`): „palica gre skozi samo brez rezerve — preveri na žagi".

**Učinek:** ni več kosa, ki se odreže 3 mm prekratek; odpadek se poveča le za ~0,1 % na palico.

### 2.2 „Najboljši ustreza" namesto „prvi ustreza"

Literatura (cutplan.ai, cutoptim.com, simulations4all): ročno načrtovanje **15–25 %** odpadka, first-fit decreasing **12–20 %**, best-fit **10–16 %**, guillotine rekurzivno **6–12 %**.

**Predlog:** zamenjaj `bins.find(...)` z izbiro palice z **najmanjšim preostankom, ki še ustreza** (best-fit decreasing). Ob tem obdrži izpis „kateri kos v katero palico" (že imamo `bars[].cuts`).
**Cilj:** odpadek ≤ 12 % pri profilih, v KPI kartici delavnice pokaži **odpadek v % in €** z barvo (zeleno ≤ 12 %, rumeno 12–18 %, rdeče > 18 %).

### 2.3 Odrezki kot zaloga (remnant registry)

Danes odpadek pade v smeti. V delavnici pa 700–1200 mm odrezki služijo za opaže, distančnike, ročaje.

**Predlog:**
- Tabela `offcuts(profile, len_mm, qty, lokacija, datum)`; vnos ob zaključku razreza (gumb „shrani odrezke ≥ 400 mm").
- Razrez **najprej pokrije kose iz odrezkov**, šele nato odpre novo palico.
- Pravilo: odrezek < 400 mm se ne shranjuje (ne pride več v poštev).

**Učinek:** realno 2–5 % manj novih palic pri ponavljajočih se profilih (ograja + terasa iste stranke).

### 2.4 Dodatek za obrez in lista razreza po palicah

- **Dodatek 5–10 mm** na zadnji kos v palici (rezanje na mestu, ravnanje roba) — stikalo „dodatek za obrez 5 mm".
- **Natisnljiva lista razreza**: ena vrstica = ena palica, zaporedje rezov z levo-proti-desno, končni ostanek. Primer:

| Palica | Profil | Rezi (mm) | Izraba | Ostanek |
|---|---|---|---|---|
| 1 | DESKA-140 (3000) | 1132 · 1132 · 700 | 2964 (98,8 %) | 36 mm |
| 2 | DESKA-140 (3000) | 1132 · 1132 · 620 | 2884 (96,1 %) | 116 mm → odrezek |

- **Oznake kosov**: vsak kos dobi kodo, ki je **ista kot v pakirni listi** (`K-07`), da monter na terenu ve, kateri kos je za katero polje. Opcija: A4 z nalepkami (24 nalepk/str., 50 × 30 mm).

### 2.5 Primerjava dolžin zaloge (€)

Deske so 2200 in 5800 mm (ROMB-67 je 5800). Za vsak profil izračunaj **dve varianti razreza** in pokaži razliko v € in odpadku: „5800 → 9,1 % odpadka, 412 €; 2200 → 14,8 %, 447 €". Monter/vodja se odloči z podatkom, ne po občutku.

---

## 3. Vijaki in pritrdila (teren + delavnica)

### 3.1 Količine: popravi faktor 2 pri sponkah

**Danes** (`workshop.js:232–233`): `spona = rows × (joistCount − 1) × 2`, `vijak = × 4`.
Za teraso (deska 140 + 5 mm reže, letve 35–40 cm) to da **~35–39 sponk/m²**, proizvajalci (vijaki.net, biomasster.si, merkur.si) predpisujejo **20–22 sponk/m²** pri 5–5,5 mm reži in letvah 400 mm.

**Predlog:**
- `spone = (rows − 1) × joistCount + 2 × rows` (notranji spoji + zaključna sponka na robovih), `vijaki = 1,05 × spone` (1 inox vijak na sponko + 5 % rezerve).
- **Sanity opozorilo**: izračunaj `spone/m²` in primerjaj z obsegom 20–22 → opozorilo, če pade izven.
- **Rezerva za izgubo**: 3 % sponke/vijaki, 5 % deske, 2 % profili — ena nastavitev, vidna na ponudbi.

**Učinek na 34 m²:** ~1.250–1.340 → ~730 sponk (21/m²); pri 0,45 €/kos **−250 €** na enem objoku (material, ki ga danes naročimo preveč). Inox sponke so 8,58 €/m² proti 5,25 €/m² za plastične — pri 34 m² je razlika ~113 €, zato naj bo **vrsta sponke jasna na ponudbi** (inox za teraso, plastika za suhe notranje površine).

### 3.2 Ločeni SKU-ji za vijake (monter mora vedeti, kateri gre kam)

| Detajl | Vijak | Sveder | Pravilo |
|---|---|---|---|
| ROMB-67, skrito | inox A2 3,9 × 32 | 3,2 mm skozi romb + alu | luknja v rombu **4,2–4,5 mm** (material se razteza) |
| POLNA-100/128, vidno | inox A2 5,0 × 50 | 6,0 mm (1 mm več od vijaka) | vijak po sredini deske, od roba ≤ 150 mm |
| Ročaj / zaključna letev | inox A2 4,2 × 25 | 5,0 mm | na **50 cm**, kos ≤ 4 m, v kotih 1 mm reže |
| Podkonstrukcija / distančnik | inox A2 5 × 60 + sidro | 8 mm | nikoli galvanski — **samo A2/A4** |

**Predlog:** v `WS_P` razbij `vijak` na 4 kode (`V39`, `V50`, `V42`, `VS60`), v BoQ dodaj **svedre** kot potrošni material (3,2 / 4,2 / 6 mm; poraba ~1 sveder na 60–80 vrtin v alu) in v **terenski paket** dodaj kartico „vijak → kam" (piktogrami, 1/3 A4).

### 3.3 Pravilo ≤ 150 mm od roba in 50 cm pri ročaju

Vijak ne sme biti bližje kot **150 mm od zgornjega roba** deske (sicer poka), ročaj pa se vijači **na vsakih 50 cm** (70–80 cm pri WPS). Formula `rows × n × 4` tega ne pozna.

**Predlog:** `vijaki_ograja = deske × podpore × 1` + `ročaj = ceil(dolžina_m / 0,5) + 1`; v kalkulatorju **Montaža** že imamo „ročaj na 50 cm" — prenesi isto formulo v delavnico, da se številke med sabo ujemajo (danes se ne).

---

## 4. Meritve (teren)

### 4.1 Toleranca meritve (telefon vs laser)

Raziskava: laser **±1–2 mm**, LiDAR telefon **±1–3 cm**, navadna AR aplikacija **±2–5 cm**.

**Predlog:**
- Vsaka meritev dobi **viro in toleranco**: `laser ±2 mm`, `meter ±5 mm`, `ročno/AR ±30 mm`.
- Kos, ki bo šel na žago, **ne sme** temeljiti na meritvi z toleranco > 5 mm brez opozorila: „Ta mera je iz AR (±3 cm) — pred razrezom preveri z laserjem."
- **Kontrola vsote (veriga)**: `A + B + C = celota`, tolerance **±10 mm**; če ne gre skupaj, rdeče: „vsota 6,42 m ≠ 6,45 m (razlika 3 cm)".
- **Diagonali** (pravokotnost terase/panela): |d1 − d2| ≤ **10 mm**.

### 4.2 Omejitve iz navodil tudi na skici

`measure.js` izračuna razmik stebrov (`Lcm / (posts − 1)`), ne pozna pa profila. **Predlog:** profil ograje na meritvi → takojšnje opozorilo, če razmik presega **145 / 133 / 128 / 110 cm**, in predlog števila stebrov `ceil(L / maxPost) + 1` (že logika v `montaza.js:165`, samo prenesi).

### 4.3 Meritev kot dokaz (foto + čas + GPS)

Terenske aplikacije kot nujno navajajo: fotografija s časovnim žigom in lokacijo, vezana na konkreten korak (ne le na objekt).

**Predlog:** meritev shrani `foto + timestamp + GPS + avtor`; v primopredajnem zapisniku je to dokaz za reklamacijo („deska je bila 34 mm od tal ob prevzemu"). Brez tega so foto dokazi ločeni od meritev.

### 4.4 Temperatura ob montaži → rezerva za raztezek

Tabela raztezka po temperaturi **že obstaja** (`montaza.js:25–66`). Manjka le, da jo monter vnese **na terenu**: polje „temperatura ob montaži" v checklistu → izračun rezerve (npr. 2 mm/m, 8 mm na 4 m desko, 20 mm na koncu) in opomin „deske so položene pri 4 °C — reže na koncih najmanj 10 mm".

---

## 5. Terenski checklist: iz kljukic v številke

Današnjih 10 točk (`fieldpack.js:7–18`) je splošnih. Predlog: **vsaka kritična točka ima vrednost, mejo in vir meje** — checklist se sestavi glede na profil iz meritve.

| Točka | Vnos | Meja | Vir |
|---|---|---|---|
| Razmik stebrov | __ cm | ≤ 145 / 133 / 110 (po profilu) | roksal.com |
| Reža med deskami | __ mm | 5–6 mm (terasa), 0,5–3 cm (ograja) | navodila / teak.hr |
| Deska od tal | __ mm | ≥ 30 mm (ograja), ≥ 30 mm podkonstrukcija | roksal.com |
| Odmik od zidu | __ mm | ≥ 6 mm (terasa), 5–10 mm | teak.hr |
| Razmik letev | __ cm | 30–35 cm (terasa), ≤ 50–70 cm (ograja) | roksal.com |
| Luknja v rombu | __ mm | 4,2–4,5 mm (skoznja 3,2) | roksal.com |
| Vijak od zgornjega roba | __ mm | ≤ 150 mm | roksal.com |
| Temperatura ob montaži | __ °C | → rezerva za raztezek | tabela v app |
| Diagonali | __ / __ mm | razlika ≤ 10 mm | praksa |
| Fotografija | obvezna | vsaka točka | terenska praksa |

Če vrednost pade izven meje → **rdeča točka, komentar obvezen, korak 7 „Montaža" v Tehničnem paketu se ne zapre**. To poveže Sklop 5 z realnim delom: danes korak 7 preverja le obstoj terenskega poročila.

---

## 6. Predlagani plan (faze)

| Faza | Verzija | Obseg | Zakaj prva | Ocena |
|---|---|---|---|---|
| **1 — Razrez, ki se ujema z žago** | **v3.16** | kerf 3,2 mm · best-fit · odpadek % € · lista razreza po palicah · kode kosov · sanity: spone/m², razmik stebrov, reža · cilj odpadek ≤ 12 % | edina napaka, ki uniči material; takoj vidna na vsakem naročilu | 3–4 dni |
| **2 — Vijaki brez ugibanja** | **v3.17** | 4 SKU-ji vijakov + svedri · popravljene količine sponk (−70 %) · 3–5 % rezerve · kartica „vijak → kam" v terenskem paketu | prihranek v € na objoku (≈240 € / 34 m²) + manj reklamacij | 2–3 dni |
| **3 — Terenski checklist s številkami** | **v3.18** | meje po profilu, vrednosti + foto, temperatura → raztezek, blokada koraka 7 | monter na terenu ne more „pozabiti" 145 cm | 3 dni |
| **4 — Meritve z toleranco in ostanki** | **v3.19** | vir/toleranca meritve, kontrola vsote ±10 mm, diagonali, odrezki kot zaloga, primerjava 2200/5800 | zahteva faze 1 (odrezki) in 3 (profil na meritvi) | 3–4 dni |

Vsaka faza = verzija, commit + tag, `npx vercel --prod`, health + Playwright + tabela rezultatov, kot doslej.

---

## 7. Kaj priporočam najprej

**Faza 1 sama po sebi opraviči izdajo:** monter danes lahko dobi kos, ki je 3 mm prekratek, in nihče v aplikaciji tega ne opazi. Kerf + best-fit + lista razreza po palicah so ~250 vrstic v `workshop.js` in ena nova tiskana stran.

Zatem **faza 2**, ker gre za denar v materialu (sponke precenjene za ~70 %) in za najpogostejše vprašanje monterja na terenu („kateri vijak, kateri sveder").

Fazi 3 in 4 sta kakovostna skoka, a zahtevata, da sta 1 in 2 že v produkciji.

---

## 8. Viri

**Proizvajalec in montaža (WPC)**
- roksal.com — navodila za montažo po profilih (največji razmik stebrov 145 / 133 / 110 cm, alu cev, vrtina 3,2 mm skozi alu in 4,2–4,5 mm v rombu, ročaj ≤ 4 m / 50 cm, vijak ≤ 150 mm od roba, deske 30–50 mm od tal, letve 500–700 mm).
- teak.hr — raztezki (2 mm/m, 8 mm pri 4 m, 20 mm na koncu), odmik od zidu 5–10 mm, letve 300–400 mm, A2/A4 inox obvezno, brez galvanskih vijakov.
- vijaki.net, biomasster.si, merkur.si — sponke 20–22 kos/m² pri 5–5,5 mm reži, inox vijak 3,8 × 25/32, cena 8,58 €/m² inox proti 5,25 €/m² plastika; DILA22 29 kos/m² (deska 145, letve 500).

**Razrez in optimizacija**
- cutplan.ai, cutoptim.com, simulations4all.com — kerf 2,5–4 mm (3,2 mm miza/panelna), ročno 15–25 % odpadka, first-fit 12–20 %, best-fit 10–16 %, guillotine 6–12 %, dodatek za obrez 5–10 mm/side, pravilo „najprej odrezki".

**Meritve**
- coohom.com — AR ±2–5 cm, LiDAR telefon ±1–3 cm, laser ±1–2 mm (Leica/Bosch/Fluke specifikacije).
- boschtools.com, magicplan, protoolreviews — Bluetooth merilniki in prenos meritev v aplikacijo.

**Terenska praksa**
- blog.assetpool.com, pocketapp.co.uk, fieldservicesoftware.io, forcelink.net — offline-first, foto s časom in lokacijo vezana na korak, podpis stranke, vidno stanje sinhronizacije, konfliktna pravila.
