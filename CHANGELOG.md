# Zgodovina različic — Roksal · prodajna pisarna

Vse pomembne spremembe po posameznih izdajah. Podrobnosti so v ločenih dokumentih
(`MERITVENI-LISTI-v3.2.md`, `IZ-ZAJEMA-V-PONUDBO-v3.2.md`, `IZ-SKICE-V-DELAVNICO-v3.1.md`, `SKICA-v3.0.md`, …).

---

## v3.97.0 — 3. 12. 2026
**Iteracija 4 · terenski UX: dotik in dostopnost na terenu, jasen status brez povezave, brez računovodskih prikazov.**

- **Dotik na terenu:** cilji na zaslonu na dotik (rokavice, sonce) dosežejo vsaj ~44 px; `touch-action: manipulation` prepreči zakasnitev dvojnega povečanja ob pritisku; omejena barva ob dotiku. Prostovoljni velik način (gumb rokavic) ostaja na voljo za še večje gumbe in vrstice.
- **Fokus in bralnik zaslona:** vidna `:focus-visible` sled na gumbih, korakih zajema, navigaciji in kljukicah; `#toasts` je `role="status" aria-live="polite"`; brezpovezavni pas je prav tako statusna regija. Številčna polja mer prek ene delegirane poslušalke dobijo `inputmode="decimal"`, `autocomplete="off"` in `spellcheck="false"`.
- **Jasnost brez povezave:** pas novico pove, da se zajem, izmere, sporočila in evidence shranijo v telefon in pošljejo ob povezavi (namesto starega sporočila, da zajem potrebuje povezavo).
- **Okolje in gibanje:** `overscroll-behavior: contain` v modalih; varni robovi telefona (`safe-area-inset-bottom`) za obvestila in offline pas; `prefers-reduced-motion` izklopi animacije; `color-scheme: light`; splošni `transition: all` nadomeščen s konkretnimi prehodi barv ozadja in obrobe.
- **Berljivost kartic pritrdil:** dolga besedila v vrstici se prirežejo in ne lomijo mreže; glava kartice ima jasnejši kontrast.
- **Meje obsega:** v terenskih modulih (monter, zajem, meritve) ni cen, DDV, avansov in marž; statični test to preverja vsako izgradnjo.
- **Testi:** `tests/ux-static.test.js` (`npm run test:ux`); Iteracija 1–3 in e2e (način Monter, brez signala, zajem, rezervacije, skladišče, terenske pravice) ostanejo zeleni; samostojna datoteka `standalone/Roksal-demo.html` je prenovljena.

## v3.96.0 — 3. 12. 2026
**Iteracija 3 · temelj materiala in pritrdil: kartice V1–V7 brez povezave, revija kataloga, rezervacije in poraba (B12–B15, temelj na demo semenu).**

- **B13 · kartica pritrdil:** `fastener-cards.js` zbranih sedem pravil V1–V7 (kje, kateri vijak, razmak, sveder, kratko navodilo). Modul deluje brez omrežja in je v samostojni različici; Način Monter ga uporabi pred lokalnimi konstantami.
- **B12 · revija kataloga:** `catalog-audit.js` poveže izračun profilov (BOM) z materiali zaloge: manjkajoča vezava profila na SKU (napaka), palica z enoto `kos` (opozorilo), zaloga pod minimumom, podvojena šifra. Pravi cenik dobavitelja se vnese pozneje; modul preverja skladnost.
- **B14 · rezervacija za termin:** nova tabela `material_reservations`; `GET/POST /api/reservations` z idempotentnim `request_key`; prosta zaloga = stanje − aktivne rezervacije; 409, če zaloga ne pokrije količine.
- **B15 · poraba ob montaži:** `POST /:id/consume` zmanjša zalogo prek pogojnega UPDATE in vpiše `stock_adjustments` (ključ `…-poraba`); `POST /:id/release` rezervacijo sprosti brez spreminjanja zaloge.
- **Pravice:** branje rezervacij: admin, prodaja, monter; pisanje: admin, prodaja. Cene računovodstva niso vklopljene.
- **Testi:** `tests/iter3-fasteners.test.js`, `iter3-catalog.test.js`, `iter3-reserve.test.js` (`npm run test:iter3`); Iteracija 1 in 2 ostata zeleni; `node --check` čez vse spremenjene datoteke.

## v3.95.0 — 3. 12. 2026
**Iteracija 2 · brez signala: čakalna vrsta za zajeme in izmere, dokazna fotografija z žigom, kontrolne meje montaže (B08–B11).**

- **B08 · vrsta brez signala:** pravila `offline-rules.js` določajo, kaj gre v telefon ob nedosegu strežnika — sporočila s terena, evidence montaže, zajemi in nove izmere (`POST /measurements`). Vsak vnos dobi edinstven `client_key`, da ponovni klik (npr. brez signala) ne ustvari dvojnika; oznaka v vrsti pokaže vrsto (sporocilo / evidenca / zajem). Po povezavi se vnosi pošljejo samodejno, popravki obstoječih zapisov (PUT) ostanejo zahtevani po povezavi.
- **B09 · dokazna fotografija:** `evidence-photo.js` vsaki sliki doda temni dokazni pas: čas zajema, avtor (monter), kontrolno točko, naslov, GPS (če ga brskalnik dovoli) in kratek odtis (hash) vsebine. Metapodatki (`photo_meta`) se hranijo ob zajemu; žig je risan na platnu pred stiskanjem JPEG.
- **B10 · kontrolne meje montaže:** `field-checks.js` preverja trde meje — razmik stebrov/nosilcev (ograja ≤ 150 cm, terasa ≤ 40 cm, fasada ≤ 60 cm, pregradna ≤ 120 cm) in režo med deskami pri terasi (5–8 mm); kršitev **blokira oddajo** v pisarno. Mehka opozorila (foto vir mere, podlaga v zemlji, manjkajoča fotografija) oddajo le opozorijo. V 4. koraku zajema je seznam kontrol z dejanskimi vrednostmi.
- **B11 · paketi brez povezave:** zajem in izmera brez signala ostaneta odprta v obrazcu, z jasnim sporočilom »shranjeno v telefonu«; izpolnjene mere in slike niso izgubljene ob obisku brez omrežja.
- **Testi:** `tests/iter2-queue.test.js` (pravila vrste, ključ, oznaka), `tests/iter2-photo.test.js` (odtis, metapodatki, besedilo žiga), `tests/iter2-checks.test.js` (trde meje in mehka opozorila); stari Iteracija-1 testi in obstoječi e2e ostanejo zeleni.
- **Podrobnosti:** brez novih podatkovnih stolpcev (meta podatki na sliki in kontrolah se vozijo znotraj obstoječega `payload` JSON); sestavljena samostojna datoteka (`build-standalone.js`) vključuje nove module.

## v3.94.0 — 3. 12. 2026
**Iteracija 1 · zaupanja vredna mera: vir, toleranca in razred A/B/C, veriga razmikov, diagonale, laser (Web Serial), celotna zgodovina, CSV.**

- **Izhodišče:** izmerjena dolžina je bila številka brez izvora: foto mera (±2–3 cm) in merilna vrv (±1 cm) se nista ločevali; ključna groba mera je lahko šla naravnost v razrez. Undo je hranil le oris in odseke, ne pa skale/perspektive.
- **Vir in toleranca (US-1):** vsaka mera dobi vir (`laser` ±2 mm, `meter` ±10 mm, `foto·persp.` 30 mm/m, `foto` 20 mm/m) in razred **A / B / C**. Na seznamu meritev je oznaka z vrednostjo tolerance; ključna mera razreda **C** blokira Delavniško risbo, razen z utemeljeno izjemo (vsaj 5 znakov). Strežnik pri potrditvi »pripravljeno za izdelavo« preveri enake pravile in vrne 400 z naštevnim seznamom pomanjkljivih preverb.
- **Veriga razmikov (US-2):** vsota polj se primerja s celoto (prag `max(10 mm, 1 %)`); zeleno/rdeče sporočilo, predlog enakomernega skrčenja (gumb porazdeli odstop) ali dodatnega stebra po meji profila (ROMB 145 cm).
- **Diagonale (US-3):** pri orisu s štirimi vogali se izračunata diagonali (meja 10 mm) in odstopi notranjih kotov od 90°; slika rdeče, če deska ne bo legala.
- **Laser (US-4):** gumb `laser` pri meri prek **Web Serial** (Chromium/Edge, 9600 baud); parser sprejema `1.215 m`, `1215` (mm), `121,5 cm`, `2.45`; napaka ali brez naprave pusti ročni vnos neomejeno. Web Bluetooth ostaja naslednja iteracija.
- **Zgodovina (US-5):** posnetek obdrži skalo, referenco, perspektivo, višino, razmik, vrsto, nagib in smer desk — undo po nastavitvi perspektive ne pomeša starega merila.
- **List in CSV (US-6):** noga meritvenega lista izpiše vire, najslabši razred, stanje verige in diagonali; gumb `CSV mere` izvozi stolpce oznaka, dolžina_cm, vir, toleranca_mm, razred, opomba.
- **Podatki:** nov stolpec `measure_meta` (JSON: viri, razredi, veriga, diagonale, izjema); segmenti hranijo `source`, `tolMm`, `raw`. Knjigovodskih cen in pravic se spremembe ne dotikajo; monter tudi v tej različici ne vidi cen.
- **Testi:** `tests/iter1-{tolerance,chain,diagonal,laser,history}.test.js` (5 datotek, čisti Node, brez brskalnika); obstoječi e2e (način Monter, brez signala, v3.93 fasada, zajem, pritrdila) ostanejo zeleni.

## v3.93.0 — 3. 12. 2026
**Fasada ni več »ni merodajno«: dobi svoj model — sesanje vetra na oblogo, pritrditev in sidra v podlago.**

- **Izhodišče:** v3.88 je fasado zavestno izločila (»veter prevzame objekt«), ker je prostostoječi steber dal nesmiselnih 797 %. A pisarna za fasado vseeno potrebuje odgovor — le z **drugim modelom**.
- **Zdaj:** `TEHNIKA.compute()` prepozna sistem in za fasado uporabi model obloge:
  - veter **813 Pa** × koeficient sesanja 1,2 → **sesanje 975 Pa** na oblogo;
  - **obloga** kot pas med podkonstrukcijo (50 cm): σ **0,05 MPa** (0 %), poves **0,0 mm** od L/300 = 1,7 mm — obloga ni merodajna;
  - **pritrditev obloge**: 975 / 4 vijaka na m² = **0,24 kN/vijak** (30 % od 0,8 kN);
  - **sidro podkonstrukcije v podlago**: 975 / 2 sidra na m² = **0,49 kN/sidro** (33 % od 1,5 kN) — **merodajno**.
- **Meja modela je zapisana v UI in v paketu:** »Robnih con (vogali, robovi stavbe) tu ne računamo — tam je sesanje lahko do dvakrat večje; preveri jih statik.«
- **Ograja se ne spremeni:** 83 cm meje in 145 % ostaneta; **terasa ostane brez številke** (Roksal zanjo še nima modela) — zavestno, z razlogom.
- **Kar fasada NE dobi:** meje razmika stebrov in variant »kaj pomaga« — tam merodajna ni geometrija stebrov, ampak pritrditev.
- **Cena, razrez in podpis paketa se ne spremenijo** (test to zahteva); v `inputs/tehnika.json` so štiri preverbe obloge in tlak sesanja.

## v3.92.0 — 3. 12. 2026
**»Kaj pomaga«: pri razmiku, ki ne zdrži, variante z eno spremembo — in poštena sodba, kaj ne pomaga.**

- **Izhodišče:** v3.91 pove »83 cm je meja, načrt ima 120 cm«. Pisarna pa vpraša: *kaj naj naredim?*
- **Zdaj:** `TEHNIKA.variants()` preračuna iste preverbe z **eno spremembo naenkrat** (razmik ostane iz načrta):
  - kot v načrtu **83 cm** — ne zadostuje;
  - **3 sidra na steber 124 cm** — zadostuje;
  - **močnejše sidro (6 → 12 kN) 127 cm** — zadostuje, a mejo prevzame **steber**;
  - **steber 80×80 mm 97 cm** — **še vedno premalo**, ker sidro ostane merodajno;
  - **močnejša letva (55 → 60 mm) 83 cm** — **ne premakne nič**, ker sidro omejuje, ne letva;
  - 3 sidra + močnejše 127 cm — zadostuje.
- **Poštena sodba:** tabela pove »zadostuje« / »še vedno premalo« in zakaj (merodajna preverba). Če nobena varianta ne doseže razmika, UI to pove in predlaga **zmanjšanje razmika**.
- **Meja ostaja meja:** variante so **računske, ne ponudba** — cena (3042,80 €), razrez (44 palic / 116 kosov / 638 kg) in podpis paketa se **ne spremenijo** (test to zahteva). Katera rešitev je prava, odločita statik in ponudba.
- **Blok se prikaže le, ko je načrt res nad mejo** (pri 80 cm ga ni); za fasado in teraso ga ni (ni merodajno).
- **Zapis v paketu:** `inputs/tehnika.json` dobi `variants` (`items` s `s_max_cm`, `governing`, `ok`, `any_fix`, opozorilo »ne ponudba«). V variantah **ni polja za ceno**.

## v3.91.0 — 29. 11. 2026
**Največji razmik stebrov: iz preverb (v3.88) izračunana meja razmika — in katera preverba jo določi.**

- **Izhodišče:** v3.88 je povedala »sidro je pri 120 cm na 145 %«. Pisarna pa v resnici vpraša obratno: *koliko smem dati narazen stebre?*
- **Zdaj:** `TEHNIKA.maxSpacing(d, m, sections, over)` reši isti model po razmiku. Za privzeto ograjo (180 × 110 cm, steber 68×68, letva 45×55) dobi:
  - letva upogib **220 cm**, letva poves **147 cm**, steber **127 cm**, sidro **83 cm** → meja je najmanjša: **83 cm**, merodajno **sidro**;
  - naprej preverjanje se ujame: pri 83 cm = **100 %**, pri 95 cm = **114 %**, pri 71 cm = **86 %** (test to zahteva);
  - če sidro ojačamo (6 → 12 kN), mejo prevzame **steber: 127 cm** — meja ni »pravilo«, ampak rezultat predpostavk.
- **UI:** pod tabelo piše »Največji razmik stebrov po teh predpostavkah: **83 cm** · načrt ima 120 cm — **145 % meje, preveč** · merodajno: Sidro«, z mejami po posameznih preverbah. Ko je razmik v mejah (npr. 80 cm), piše »v mejah (96 % meje)« in opozorila ni.
- **Meja ostaja meja:** »ni priporočilo za gradnjo«, »končno odločitev potrdi statik«, ne vpliva na ceno, razrez ali risbo. Za fasado in teraso številke **ni** (isti razlog kot v3.88).
- **Zapis v paketu:** `inputs/tehnika.json` dobi `max_spacing` (`s_max_cm`, `current_cm`, `governing`, `by_check`, opozorilo). Podpis paketa ostane `RH-1-R2-e50572c3` — meja ni mera.
- **Popravek ob tem:** sprememba mere v delovnem prostoru (npr. razmika) zdaj osveži tudi tehnični pregled; prej je panel ostal pri starih številkah do menjave načrta.
- **Popravek testa (ne aplikacije):** `tests/v379.test.js` je imel zapisano revizijo **R17/R18** namesto prebrane iz baze. Na sveži demo bazi (R2) je zato padel; na stari bazi je »uspeval« po naključju. Zdaj revizijo prebere iz baze in preveri, da se v prilogi zapiše **točno tista** — trditev je strožja, ne mehkejša. Enako `tests/v391.test.js`: podpis paketa se prebere pred in po tehničnem listu in primerja.
- **Opomba o prejšnjih izdajah:** lokalne serije v3.88–v3.90 so tekle na strežniku, ki je še držal staro bazo, zato je bil v3.79 tam zelen po naključju. Ta izdaja je prva po popravku preverjena na **sveži bazi** (`demo-reset` + seme + migracija, revizija R2).

## v3.90.0 — 29. 11. 2026
**Filter prilog po vrsti in reviziji: dolg seznam ostane urejen, nič se ne skrije brez sledi.**

- **Izhodišče:** ko ima načrt več revizij, je seznam prilog dolg in se meša (modeli, razrezi, PDF-ji, paketi). Iskanje »kje je tisti STL iz prejšnje revizije« je bilo ročno.
- **Zdaj:** nad tabelo sta dve izbiri — **vrsta** (STL, DXF, STEP, 3MF, PDF … s števci) in **revizija** (vse / trenutna R*N* / starejše / novejše, s števci). Pod njima piše **»Prikazanih X od Y«**.
- **Filter je pogled in to pove:** ko kaj skrije, piše »Skritih N — filter spremeni le pogled; priloge ostanejo pri načrtu«. Opozorila o starih revizijah (v3.86) in o drugem paketu (v3.87) se računajo na **celotnem** seznamu, ne na filtriranem — filter ne more utišati opozorila.
- **Nič se ne prepiše:** filter ne briše, ne premešča in ne spremeni načrta; izračun ostane 44 palic / 116 kosov / 638 kg (test to zahteva). Ob menjavi načrta se filter sam počisti.
- Brez filtra je seznam enak kot prej (dodatek, ne sprememba).

## v3.89.0 — 29. 11. 2026
**Prerez po višini: pove, kateri pas modela manjka (npr. zgornja deska), in opozori, če je model izvožen leže.**

- **Izhodišče:** v3.84 je primerjala material po dolžini — to je ujelo »manjka kos na koncu«, ne pa »manjka zgornja deska« ali »ograja je nižja«.
- **Zdaj:** ista metoda (`volumeProfile`) dela po **poljubni osi**; `heightProfile` reže po **Z (0 = tla)** na 10 enakih pasov in v vsakem primerja prostornino mreže in sestava. Pas, kjer je ena stran prazna, dobi značko **»v modelu prazno« / »v sestavu prazno«** — to je konkretna sled, ne le »gabarit se ne ujema«.
- **Obe osi data isto vsoto:** pri ograji 180 × 110 cm je prerez po dolžini **552 L** in prerez po višini **552 L** (test to zahteva) — prerez ne izmišlja materiala.
- **Ležeč model:** če se višina v prilogi bolj ujema z **globino** sestava kot z višino, UI pove »**Model je videti leže** — obrni model v SOMA in ga izvozi znova«. Tiha napačna primerjava je slabša od opozorila.
- **Meja ostaja ista:** prerez je bralna informacija; ne vpliva na ceno, razrez ali risbo, načrt ostane Roksalov. Višina je os Z in to je v UI zapisano.
- **Slovnica:** »razhaja v 1 pasu« / »v 2 pasovih« / »v N pasovih« (prej bi pisalo »v 1 pasovih«).

## v3.88.0 — 29. 11. 2026
**Tehnični pregled v pisarni: veter, upogib in poves letve, napetost stebra, sila na sidro — z zapisanimi predpostavkami.**

- **Izhodišče:** SOMA je znala statiko (FEM), Roksal pa le pravila montaže in količine. Za odločitev »ali ta razmik stebrov zdrži« je bilo treba v namizno aplikacijo.
- **Zdaj:** nov modul `public/tehnika.js` (brez knjižnic) računa v brskalniku, pošteno in pregledno:
  - **vetrni tlak** `q = 0,5·ρ·v²·k·c` → pri 25 m/s = **813 Pa**;
  - **letva med stebroma**: `M = w·L²/8`, `σ = M/W` → **3,5 MPa** (30 %), poves `f = 5wL⁴/(384EI)` → **2,1 mm** (54 % od L/300);
  - **steber** (vpeto v podnožje): `σ = M/W + N/A` → **11,3 MPa** (95 %);
  - **sidro**: `T = M/(h/2)` → **8,7 kN** (145 % — kritično, in to pove).
- **Predpostavke so vidne in spremenljive:** veter, σ_dov, E v vnosnih poljih; vse ostalo v razdelku »Predpostavke« z † (potrdi pri dobavitelju/statiku). Sprememba vetra 25 → 35 m/s da 1593 Pa in sidro 283 %.
- **Kdaj ocena NI merodajna — tudi to pove:** fasada (pritrjena na objekt, veter prevzame objekt) in terasa (merodajna je pohodna obremenitev in razpon nosilcev, ki ga načrt ne poda) → značka »ni merodajno za ta sistem«, razlog, tabela oslabljena. Prej je ista formula za 4 m fasadni steber kazala 797 %.
- **Poštena meja v UI in v paketu:** »To ni statični izračun … za gradbeno dovoljenje je potreben pooblaščen statik«, vrednosti ne vplivajo na ceno, razrez ali risbo. Tehnični list gre s paketom kot **`inputs/tehnika.json`** (`roksal.tehnika/1`: tlak, geometrija, predpostavke, preverbe, sodba, uporabnost).
- **Podpis mer se ne spremeni:** tehnične predpostavke niso mere — podpis paketa ostane `RH-1-R2-e50572c3` (preverjeno v testu).
- **Test `tests/v388.test.js`:** vse štiri preverbe z vrednostmi in mejami, predpostavke, opozorilo, preračun ob spremembi vetra, »ni merodajno« za teraso in fasado, `inputs/tehnika.json` v paketu, količine nespremenjene (44 palic · 116 kosov · 638 kg).

## v3.87.0 — 29. 11. 2026
**Paket gre iz pisarne s podpisom — in model se vrne s podpisom. Roksal ve, iz katerega paketa je.**

- **Izhodišče:** paket za namizno SOMA je nosil mere in vire, a ko se je model vrnil, ni bilo nobene zveze med prilogo in paketom, iz katerega je nastala. Ostala je le primerjava geometrije.
- **Podpis paketa:** `RH-<risba>-R<revizija>-<hash8>`, izpeljan iz **mer in njihovih virov** (FNV-1a), ne iz ure — zato je isti na obeh straneh in ga človek lahko prepiše. Primer: `RH-1-R2-e50572c3`. Sprememba ene mere ali revizije spremeni podpis (preverjeno v testu).
- **V paketu:** `inputs/roksal.json` dobi polje `signature`, dodan je **`signature.json`** (`roksal.soma-signature/1`), da ga namizna SOMA lahko prepiše v glavo izvoza. Podpis je viden tudi v seznamu paketov v pisarni.
- **Ob prilogi:** podpis se pošlje s prilogo in shrani (`drawing_files.handoff`; stolpec se doda tudi na obstoječih bazah, aditivno). V seznamu piše **»iz paketa: RH-…«** ali **»iz drugega paketa: RH-…«**; v pogledu na model je pas **»Isti paket«** (zeleno) ali **»Priloga je iz drugega paketa«** (jantarno, z obema podpisoma in nasvetom).
- **Brez podpisa ni napake:** priloga, priložena brez povezave, je označena »brez podpisa paketa« in ostane veljavna. Neveljaven podpis (napačna oblika) se v bazo ne shrani — preverjeno na strežniku z regexom.
- **Test `tests/v387.test.js`:** podpis ponovljiv in občutljiv na mero/revizijo; paket vsebuje `signature.json` (tudi v prenesenem .zip); priloga iz istega paketa → »Isti paket«; priloga s tujim podpisom → opozorilo v seznamu in pogledu z obema podpisoma; brez/neveljaven podpis → označeno, ne zavrnjeno; izračun 44 palic · 116 kosov nespremenjen.

## v3.86.0 — 29. 11. 2026
**Priloga iz druge revizije se ne skriva več: opozorilo je v seznamu IN ob pogledu na model.**

- **Izhodišče:** seznam prilog je od v3.79 kazal »nastalo pri R2 — načrt je zdaj R3«, a ko si prilogo odprl, so se gabariti, primerjava in žični model prikazali, kot da so današnji. Opozorilo je ostalo v seznamu.
- **Zdaj:** revizija potuje s prilogo v pogled (`data-file-rev`, `data-file-cur`). Če se razlikuje, je na vrhu pogleda **rumen pas**: *»Priloga je starejša od načrta — datoteka je nastala pri R2, načrt je R3 … izvozi ga znova, preden se nanj opreš. Roksal ostane vir resnice.«* Enako za obratni primer (datoteka novejša od načrta → preveri, ali je bila revizija objavljena).
- **Povzetek nad seznamom:** *»1 priloga je iz starejše revizije. Načrt je R3 — priloga je zapis tistega trenutka.«* Vrstica pri datoteki zdaj loči **starejšo** (»model je starejši od načrta«) od **novejše** (»datoteka je novejša od načrta«); prej je bil vsak drugačen R označen enako.
- **Ni lepljivo:** pri prilogi iz trenutne revizije opozorila ni; ko odpreš drugo prilogo, se prejšnje opozorilo ne prenese (preverjeno v testu).
- **Test `tests/v386.test.js`:** ista revizija → brez opozorila v seznamu in pogledu; načrt R+1 → povzetek + vrstica + pas v pogledu z obema revizijama in »Roksal ostane vir resnice«; priloga novejša od načrta → opozorilo stoji **ob** izpisani primerjavi; vrnitev na isto revizijo → opozorilo izgine; izračun 44 palic · 116 kosov nespremenjen. Test revizijo načrta dvigne in v `finally` vrne nazaj.

## v3.85.0 — 29. 11. 2026
**STEP ni več samo okvir: iz oglišč in robov v datoteki se sestavi žični model.**

- **Izhodišče:** v3.81 je za STEP pokazala le `CARTESIAN_POINT`-e in gabarit — ker B-rep ploskev brskalnik ne zna izrisati. A datoteka nosi tudi **`VERTEX_POINT` in `EDGE_CURVE`**, iz katerih je geometrija vidna.
- **Zdaj:** nov prebirnik `parseStepWire` zbere entitete (`#id=TYPE(...)`), poveže `EDGE_CURVE` → `VERTEX_POINT` → `CARTESIAN_POINT` in iz robov nariše **žični model** (`mountWire`, vrtenje s povlekom, približevanje s kolescem, globinsko senčenje: bližje = temnejše).
- **Poštena meja:** premice (`LINE`) so narisane **točno**; krivulje (`CIRCLE`, `B_SPLINE_CURVE`, …) so narisane kot **tetiva med oglišči** in to v UI tudi piše (»niso točna oblika«). Ploskve ostajajo neizrisane — kartica to pojasni, enako kot prej.
- **Datoteka brez robov** (samo točke, kot v v3.81) ostane pri gabaritih: platno prazno, vrstice »Robov« ni. To preverja test, da se starejše vedenje ne izgubi.
- **Info blok:** Točk · **Robov 12 (vse premice)** ali **(premice 8 · krivulje 4)** · Oglišč · Gabarit · Oblika.
- **Test `tests/v385.test.js`:** STEP škatle 120 × 68 × 1100 mm → 12 robov, 8 oglišč, 2660 pikslov na platnu, vrtenje spremeni pogled; krivulje → 8 premic + 4 tetive z opozorilom; samo točke → gabariti, brez izrisa; izračun nespremenjen (44 palic · 116 kosov · 638 kg).

## v3.84.0 — 29. 11. 2026
**SOMA pove, KJE se model in sestav razlikujeta — material po odsekih, ne le skupni gabarit.**

- **Izhodišče:** v3.82 je primerjala celoto (gabarit in prostornino). Če se celota ujema, se lahko še vedno skriva manjkajoč kos nekje na sredini.
- **Zdaj:** ob pogledu na prilogo sestav in mrežo razrežemo na **10 enakih odsekov po daljši osi** in v vsakem primerjamo prostornino (L = dm³, toleranca 15 %). Blok **»Kje se razlikuje — material po dolžini«** izpiše odsek za odsekom (`−9–7,2 m · 56,3 / 56,3 L · +0 %`) in značko **»profil se ujema« / »razhaja v N odsekih«**.
- **Prostornina odseka je izračunana točno, ne vzorčeno:** pri mreži se ploskve odrežejo na pas (Sutherland–Hodgman) in prispevek vsake ploskve se vzame po izreku divergence s poljem vzdolž osi, ki ni os odsekov (rezalne kapice imajo tam normalo 0, zato jih ni treba zapirati). Pri sestavu je odsek kar presek škatle z odsekom. Izmerjeno na demo ograji: **552 L = 552 L**, v vseh 10 odsekih 0 %.
- **Poštena meja, izmerjena ne ugibana:** poskusili smo šteti dele iz mreže (otočja = sklenjene lupine). Na pravem sestavu to **ne deluje**: 124 delov se dotika, zato v mreži nastane 49 otočij, v sestavu pa 1–76 sklenjenih teles (odvisno od razmika desk). Zato UI to pove naravnost — »ker se deli dotikajo … **njihovo število ni mera**« — in kot mero uporabi material v odsekih.
- **Brez spremembe računa:** priloga ostane zapis; palice, kosi in masa se ne spremenijo (test: 44 palic · 116 kosov · 638 kg pred in po prilogah).
- **Test `tests/v384.test.js`:** sestav 124 delov → 49 otočij (dokaz, da štetje delov ni mera), isti model → profil 0 % v vseh 10 odsekih, **odrezan model** (brez zadnjih 25 % dolžine) → »razhaja v 2 odsekih«, zadnji odsek 8,7 / 56,3 L (−84,5 %) — ker ostanejo letve po vsej dolžini; pomanjšan model 0,6× → razhaja v vseh 10 odsekih z opozorilom »Roksal ostane vir resnice«.

## v3.83.0 — 29. 11. 2026
**Dva dolgo rdeča testa sta zelena — brez popuščanja: ena resnična napaka v postavitvi dokumenta in ena zastarela predpostavka, ki je bila tiho napačna.**

- **Specifikacija materiala (A4)** se je v tisku / PDF izpisala na **3 straneh**, čeprav je dokument označen kot dvostranski (»Stran 1 / 2«, »Stran 2 / 2«). Vsebina prve strani je od v3.27 zrasla (pritrdila, svedri, minimalne količine) in je presegla natisljivo višino za ~38 mm. Zdaj: ožje robove (`@page` 10/12/9 mm), manjši razmiki naslovov in gostejše vrstice tabele — **PDF je spet natanko 2 strani**, besedilo ostaja berljivo (tabele 9–9,2 pt). Vsebina dokumenta se ni spremenila.
- **Pojasnilo definicije:** v opombi specifikacije zdaj izrecno piše, da se **odpadek meri od kupljenih palic** in se zato z izkoristkom ne sešteva v 100 % (izkoristek = kosi ÷ (kupljene palice + material s police)).
- **Test izkoristka in etiket:** aritmetični blok (izkoristek + odpadek = 100 %, mm se izidejo) je od v3.74 meril napačen način — takrat so odrezki s police postali privzeti, zato je vhod postal »kupljene palice + polica«. Blok zdaj meri način **brez police** (kot izvirno, z `use_offcuts: false`), **dodan pa je nov blok za privzeti način**, ki preverja, da vhod = palice + polica, da se mm izidejo, da izkoristek ne preseže 100 % in da polica res zmanjša število palic. Izmerjeno: 41 → 27 palic, izkoristek 87,6 → 95,1 %, s police 21,0 m.
- **Testi:** `v3*` **45 / 0** (sveža demo baza), CI-lista **46 / 46** v drugem teku (prvi tek je imel `offline-ownership` rdeč — nestabilen v seriji, samostojno zelen).

## v3.82.0 — 29. 11. 2026
**Krog se sklene: mreža, ki jo vrne SOMA, se primerja z Roksalovim sestavom — ujemanje tiho, razhajanje z opozorilom.**

- **Izhodišče:** priloga se je znala shraniti in izrisati (v3.79–v3.81), ni pa povedala, ali je model res istega obsega kot načrt.
- **Zdaj:** ob pogledu na prilogo je podatkovni blok **Primerjava z Roksalom**: dolžina, globina in višina (mreža / Roksal, razlika v mm), **prostornina v m³** (iz mreže po izreku divergence, iz sestava iz škatel) in dvažka: **»gabarit se ujema / razhaja«** ter **»prostornina ± x %«**.
- **Meje so zapisane:** toleranca je **2 % ali 50 mm** pri gabaritu in **10 %** pri prostornini. Ko je presežena, stran pove, da gre za večjo razliko, naj se preveri revizija ali obseg, in da **Roksal ostane vir resnice** — priloga je zapis, ne nova resnica.
- **Česa ne primerjamo:** trikotnikov **ne** primerjamo s kosi. To je izrecno napisano, da številke ne bi zavajale.
- **Primer iz testa:** isti model → `Dolžina 18088 / 18088 mm`, prostornina **+0 %**, »gabarit se ujema«. Pomanjšan na 0,6× → `10852,8 / 18088 mm (−7235,2)`, prostornina **−78,4 %**, »gabarit se razhaja« in opozorilo o toleranci.
- **Preverjeno:** nov `tests/v382.test.js` — ujemanje pripravljenega STL, razhajanje pri pomanjšanem, opozorilo in meje, čiščenje prilog, Delavnica dela, brez napak v konzoli. `v377`–`v381` ostajajo ✔.

## v3.81.0 — 29. 11. 2026
**Priloga, ki jo vrne namizna SOMA, se izriše: STL in 3MF kot mreža, STEP kot gabariti — vidiš točno, kaj je prišlo nazaj.**

- **Izhodišče:** priloge (v3.79) so se znale shraniti, ne pa pokazati. Lastnik je želel, da vidi **isti model**, ki ga je SOMA vrnila, ne le Roksalovega sestava.
- **Zdaj:** pri prilogi **STL** in **3MF** je gumb **Poglej** — datoteka se prebere v brskalniku (binarni in ASCII STL, 3MF kot zip z `3D/3dmodel.model`, tudi stisnjen) in se **izriše kot mreža**: vrtenje z vlečenjem, približevanje s kolescem, senčenje po normalah. Ob pogledu piše **število trikotnikov**, **gabarit v mm** in **oblika zapisa**.
- **Primer iz testa:** priložen STL in 3MF iz pisarne → oba 1.488 trikotnikov, gabarit **18.088 × 88 × 1.120 mm**, izrisanih 119 odtenkov (ni prazno platno).
- **STEP:** B-rep teles brskalnik ne izriše, zato se za STEP pokažejo **gabariti iz `CARTESIAN_POINT`** in jasno opozorilo, da je za trdno geometrijo potrebno jedro CadQuery/OpenCascade v namizni SOMA. Ni lažnega izrisa.
- **3MF gre zdaj tudi kot priloga** (strežnik ga je prej zavrnil kot neznano vrsto): `3mf` je dodan med dovoljene vrste, vnos pa ga ponuja.
- **Preverjeno:** nov `tests/v381.test.js` — obe prilogi imata gumb Poglej, STL izriše 1.488 trikotnikov z gabaritom ~18 m, 3MF prebran z enako mrežo, zapiranje pogleda, STEP pokaže 4 točke in gabarit 120 × 68 × 1.100 mm z opozorilom o B-rep, priloge se počistijo, Delavnica dela, brez napak v konzoli.

## v3.80.0 — 29. 11. 2026
**SOMA v pisarni dobi vse funkcije, ki jih brskalnik zmore: Model · Preveri · Kosovnica · Risbe · Izvozi · Agent.**

- **Izhodišče:** v3.79 je imela 3D pogled, prereze in priloge — manjkale so funkcije, ki jih SOMA pozna kot `build`, `inspect`, `drawing`, `export` in navodila agentu. Zdaj so v pisarni, v zavihkih iste strani.
- **Model:** 3D sestav, skupine delov, mere (predogled) in prerezi iz knjižnice profilov — kot doslej.
- **Preveri (kot `soma inspect`):** osem preverjanj z oznako *velja / preveri* — dolžina in višina sestava proti načrtu (s toleranco), kosi in palice, masa, izkoristek proti meji 70 %, **izmerjene mere** (koliko mer je še `assumed`), pravila izračuna in število delov v pogledu. Povzetek pove `7 / 8 preverjanj velja`.
- **Kosovnica:** postavke iz Roksalovega izračuna + `parts.csv`.
- **Risbe:** **trije pogledi** (nariv, tloris, stran) iz istega sestava, z merami v mm in gabaritom; prenos **SVG** in tiskanje.
- **Izvozi:** DXF (R12), STL (binarni), **3MF** (pravi zip z `[Content_Types].xml`, `_rels/.rels`, `3D/3dmodel.model`, mreža v mm — preverjeno: 992 točk, 1488 trikotnikov), SVG risba, **`model.py`** (predloga CadQuery z `param` vrednostmi in prerezi iz knjižnice: `POST_W = 68`, `BOARD_W = 150`, `def build()`), `parts.csv` in paket `.zip`. **STEP ostane pri namizni SOMA** in stran to pove — v pisarni ni B-rep jedra.
- **Agent:** generirano navodilo za agenta (mere, prerezi, pravila, meje: ne spreminjaj razreza, brez cen in kupcev), gumb za kopiranje, in pojasnilo, **kaj teče kje**: model/pregled/risbe/izvozi v pisarni, B-rep jedro in FEM v namizni SOMA.
- **Popravki, ki so se pokazali pri tem:** seznam izvozov se ob prerisu znova nariše, zato poslušalec stoji na strani (delegirano) in ne na gumbih; izvozi, ki jih brskalnik rad odpre namesto prenese (SVG, `.py`, `.csv`), dobijo `application/octet-stream`, da se res prenesejo.
- **Preverjeno:** nov `tests/v380.test.js` — šest zavihkov, 8 preverjanj, kosovnica + `parts.csv`, risba s tremi pogledi in merami v mm (~18 m), 3MF z mrežo, `model.py` s prerezi in `import cadquery`, STL/DXF veljavna, navodilo agentu z mejami, vrnitev na 3D, Delavnica dela, brez napak v konzoli. `tests/v377`, `v378`, `v379` ostajajo ✔.

## v3.79.0 — 29. 11. 2026
**3D kaže prave prereze iz knjižnice profilov, priloge pa se shranijo k načrtu in reviziji, pri kateri so nastale.**

- **Pravi prerezi (prvič):** sestav v SOMA prostoru ni več iz škatel s privzetimi merami — prerez prebere iz **imena profila v Roksalovi knjižnici**: `Alu steber 68×68` → 68 × 68 mm, `Deska WoodCore 150×25` → 150 × 25 mm, `Zaključna letev 45×55`, `Podložna letev 40×30`. Pod merami piše `Prerez: Steber 68×68 mm · Deska 150×25 mm · Letev 45×55 mm`, terasa pa `Nosilec 40×30 mm`. Če profila ni, ostane mera iz risbe in stran to pove — nič se ne izmišlja.
- **Priloge načrta (novo):** kartica **3 · Priloge načrta** shrani **STEP/STP, STL, DXF, PDF, JSON in slike** k risbi. Vsaka priloga nosi **revizijo risbe v trenutku nalaganja** (strežnik jo zapiše sam, ne odjemalec), kdo jo je priložil in kdaj; na voljo sta prenos in brisanje. Če risba napreduje (npr. priloga R17 pri načrtu R18), se pri prilogi izpiše **»nastalo pri R17 — načrt je zdaj R18; preveri, ali se ujema«**.
- **Priloga ni sprememba risbe:** izračun, kosi in razrez ostanejo enaki (test to preveri pred in po nalaganju). Priloga je zapis, kaj je kdo izdelal — ne nova resnica.
- **Strežnik (dodano, nič obstoječe ni spremenjeno):** `GET/POST/DELETE /api/drawings/:id/files` in `GET /api/drawings/:id/files/:fileId`. Dovoljene so le znane vrste datotek (drugo = 400), prazna datoteka = 400, več kot 6 MB = 413, neznana priloga = 404; branje zahteva pravico do risb, pisanje in brisanje pa vlogo, ki sme risbe urejati. Tabela `drawing_files` se ustvari ob prvi uporabi (SQLite in PostgreSQL), zato obstoječe migracije ostanejo nedotaknjene.
- **Preverjeno:** nov `tests/v379.test.js` — prerezi 68×68/150×25/45×55 (ograja) in 40×30 (terasa), priloga se shrani z R17 in uporabnikom, prenos vrne **enake bajte**, priloga preživi osvežitev strani, pri R18 je označena kot starejša, `.exe`/prazna/brez imena = 400 in neznana = 404, brisanje počisti seznam, izračun se ne spremeni, Delavnica dela, brez novih napak v konzoli. Vsi `v3*` testi ✔, CI-regresija ✔.

## v3.78.0 — 29. 11. 2026
**SOMA se odpre znotraj Roksala: klik v meniju → delovni prostor s 3D sestavom, merami in izvozi.**

- **Izhodišče:** v3.77 je znala le pripraviti `.zip` za namizno SOMA. Lastnik je želel, da se **vmesnik odpre v pisarni** (»klikneš, se odpre vmesnik«), ne da bi bilo treba iti v drugo aplikacijo.
- **Zdaj:** stran `#/soma` je delovni prostor: levo **sestav** (stebri in profili, letve in nosilci, deske, kapice/noge — klik skupino poudari, ostalo sivo) in **mere** z oznako vira (izmerjeno / ni izmerjeno); v sredini **3D pogled** (vleci = vrtenje, kolesce = približaj), ki ga izriše Roksalov generator `Quote3D` iz istih parametrov kot Delavnica; desno **rezultat** (kosi, palice, masa, material) in **kosovnica** pod pogledom.
- **Mere so predogled:** sprememba dolžine/višine/razmika/deske/reže takoj preračuna sestav in pokaže **razliko do načrta** (+kosi, +palice, ±€). V načrt se **nič ne zapiše** — test to preveri na strežniku (`length_cm` ostane 1800, medtem ko predogled računa z 2400). Gumb »Vrni na načrt« počisti predogled.
- **Izvozi:** `DXF` (R12/AC1009, vsak kos iz razreza je pravokotnik na sloju profila s svojo kodo — risba za žago), `STL` (binarni, trikotniki iz škatel sestava — za ogled/tisk, ne za CNC) in `Paket za SOMA` (`.zip` z `inputs/roksal.json`, `NOTES.md`, `AGENTS.md`, `parts.csv`). **STEP ostaja pri namizni SOMA** — CadQuery/OpenCascade in pritrdila, ki jih Roksal ne modelira; stran to pove v rezultatu in ne obljublja, da je STEP že izdelan.
- **Namensko brez sprememb v Roksalu:** geometrija se ne prepisuje — uporabi se obstoječi `Quote3D` (nespremenjen), količine pa `wsCompute` iz Delavnice. Nobena obstoječa stran se ne prestavi; `NAV_ROLE` ostaja enak (monter in računovodja SOMA ne vidita).
- **Popravek, ki se je pokazal pri tem:** brskalnik ime datoteke s šumniki v `download` **zavrže** (prenos se je imenoval »download«). Imena so zdaj čisto ASCII (`…-Hocevar-R17.dxf`); velja tudi za paket.
- **Preverjeno:** nov `tests/v378.test.js` — klik v meniju odpre 3D platno (708×430, 394 barv), sestav ima 4 skupine, klik skupine spremeni izris, predogled 1800 → 2400 cm spremeni izračun in načrt ostane 1800, »Vrni na načrt« počisti, DXF ima 116 kosov (R12, EOF, kode), STL 1488 trikotnikov (12 na del), paket `.zip` se prenese, Delavnica dela, brez napak v konzoli. `tests/v377.test.js` ostaja ✔ (paket in primerjava nespremenjena).

## v3.77.0 — 29. 11. 2026
**SOMA je dodana stran v pisarni: iz načrta naredi paket za namizno SOMA in primerja, kar ta vrne — Roksal se ne spremeni.**

- **Izhodišče:** SOMA (`Kai-Jungsthoefel/SOMA`, GPL-3.0 + Model Exception) je namizna aplikacija Electron + Python/CadQuery z lastnim MCP strežnikom. Njena doktrina je *»every bridge is a file handoff«* — brez `--http`, brez demona, ki bi ga SOMA zaganjala. V brskalnik je ni mogoče vložiti (namizni runtime ~1 GB, brez peskovnika), zato **integracija ni vključitev kode, ampak izmenjava datotek**.
- **Dodano (nič obstoječega se ne prestavi ali spremeni):** nova postavka v meniju `SOMA — pomočnik`, pot `#/soma`, drobtinica in `public/soma.js`. Obstaleče strani, izračuni in dokumenti so nedotaknjeni; test `tests/v377.test.js` to preveri na koncu (Delavnica in Nadzorna plošča se odpreta kot prej).
- **Kaj stran naredi:** za vsak načrt iz seznama pripravi **paket `.zip`** (`roksal-soma-<načrt>-R<rev>.zip`) s `inputs/roksal.json` (shema `roksal.soma/1`: mere z `source`/`confidence`, komponente, pravila iz `wsCompute().rules`, `required_outputs`), `NOTES.md` (človeški povzetek), `AGENTS.md` (navodila za agenta: Roksal ostane vir resnice za količine in razrez, ne spreminjaj rezultatov, SOMA nima peskovnika) in `parts.csv` (kosi iz liste razreza). ZIP se sestavi v brskalniku brez knjižnic (STORE + lasten CRC32), zato dela tudi brez povezave.
- **Viri mer se preslikajo po pravilih v3.76:** `rocno`/`meritev` → `measured`/`high`, `foto` → `measured`/`low`, `privzeto`/`ni_zabelezen`/`ai` → `assumed`/`low`. Ocena nikoli ne postane meritev; paket v `NOTES.md` in v opozorilu na strani pove, koliko mer je privzetih.
- **Priložitev rezultata:** druga kartica sprejme `.json`, ki ga SOMA vrne (tolerantno na `parts/items/bom/components`, `dimensions/measures/bbox`), prepozna postavke in jih **primerja** s številkami iz Roksala (kosi, postavke, skupna dolžina). Nič se ne shrani — rezultat je le branje in opozorilo, kjer se številki razlikujeta. Prilaganje STEP/DXF/PDF na načrt pride v naslednji fazi, ko bo dogovorjena oblika datoteke in revizije; stran to pove tudi, če vložiš `.step`.
- **Licenca:** koda SOMA (TypeScript/Python) se v Roksal **ne prenaša** — GPL-3.0 bi naredila GPL tudi celotno pisarno. Prenese se samo `inputs/roksal.json` in nazaj JSON/STEP/DXF, ki po Model Exception ostanejo uporabnikove.
- **Preverjeno:** nov `tests/v377.test.js` (SOMA v meniju; paket se prenese in v njem so `inputs/roksal.json`, `NOTES.md`, `AGENTS.md`, `parts.csv`; shema `roksal.soma/1`; mere imajo vir in demo načrti pravilno dobijo `assumed`, ker nimajo zabeležene izmere; uvoz JSON-a prepozna 2 postavki in pokaže primerjavo z obema stolpcema; STEP pove, da prilaganje še ne; Delavnica in Nadzorna plošča delata; brez napak v konzoli).

## v3.76.0 — 29. 11. 2026
**Vsaka kritična mera pove svoj vir — in privzeta mera ne sprosti izdelave.**

- **Izhodišče:** zajem na terenu je vir beležil le za dolžino in višino (`public/capture.js`), pisarna pa ga ni videla nikjer; kontrolni seznam »Pripravljeno za izdelavo« (`wsReadyChecks`) je preveril samo, ali za naročilo obstaja **kaka** izmera. Načrt s privzetimi merami je bil torej lahko »pripravljen za izdelavo«.
- **Teren:** zajem zapiše vir za **vsako** kritično mero (dolžina, višina, razmik stebrov, širina deske, reža, smer). Pravilo: vrednost, enaka privzetku sistema, vira **ne** potrdi (ostane »privzeto«); vrednost, ki se od privzetka razlikuje, dobi »ročni vnos«.
- **Pisarna:** nova vrstica `Vir mer` v pregledu izračuna in `Mere:` na vrhu liste razreza — npr. *»dolžina — ročni vnos · višina — s fotografije · kontrolna mera ±0,9 % (2026-12-01)«*; če mera ni izmerjena, dokument to pove z **»ni izmerjeno: višina«** in v isti barvi kot opozorila.
- **Blokada:** točka `izmera` na kontrolnem seznamu zdaj zahteva, da imata dolžina in višina **zabeležen vir, ki ni privzetek in ni ocena**. Brez tega načrt ni »pripravljen za izdelavo«; izjema z razlogom ostaja mogoča in se zabeleži (obstoječa pot). Meritev, ki ni izrecno povezana z načrtom, se upošteva, če ima zabeležen vir in pripada istemu naročilu.
- **Posledica, ki jo je treba vedeti:** načrti, ki so imeli samo privzete ali v pisarni vpisane mere, zdaj **niso več** tiho »pripravljeni« — pokažejo, koliko točk manjka, in zahtevajo izmero ali izjemo z razlogom.
- **Preverjeno:** nov `tests/v376.test.js` — zabeležen vir šteje (in se izpiše v obeh dokumentih), privzeta višina pomeni »ni pripravljeno« z navedbo, katera mera manjka, izjema brez razloga je zavrnjena, z razlogom se zabeleži, terenski zajem pa v `CAP.sources` zapiše razmik in režo, nespremenjene širine deske pa ne potrdi. `tests/v340.test.js` dopolnjen: njegova izmera zdaj nosi vir. Vsi `v3*` testi ✔ (39), naročilniški sklop 46 ✔ / 0 ✘, rollback ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.75.0 — 29. 11. 2026
**Zunanji model se na Vercelu prijavi z OIDC žetonom objave — brez ključa v okolju.**

- **Izhodišče:** adapter je bil pripravljen, a je zahteval `AI_API_KEY`; v produkciji je zato `/api/ai/budget` javljal `provider: mock`, poraba pa je bila 0. Ključ, ki ga je lastnik posredoval za preverjanje, je gateway zavrnil (**401 authentication failed** na `https://ai-gateway.vercel.sh/v1`, preverjeno neposredno) — zato ga v projekt **nisem** shranil.
- **Zdaj:** `cad/ai/provider-external.js` uporabi po vrsti (1) `AI_API_KEY`, če je nastavljen (BYOK), (2) sicer **`VERCEL_OIDC_TOKEN`**, ki ga Vercel izda vsaki objavi in velja le znotraj nje, (3) sicer ostane deterministični `mock` in **nič ne gre v svet**. Ob OIDC so privzeti naslov `https://ai-gateway.vercel.sh/v1` in imena modelov v obliki `openai/gpt-4o-mini` (gateway zahteva `ponudnik/model`).
- **Status pove, s čim se prijavlja:** `auth: "api_key" | "vercel_oidc" | "none"`; v Nastavitvah → AI proračun in poraba piše, ali gre za lasten ključ ali za OIDC objave.
- **Varnost:** na Vercelu ni dolgotrajne skrivnosti, ki bi jo bilo treba rotirati; žeton preneha veljati z objavo. `AI_ENABLED=0` ugasne klic tudi ob OIDC.
- **Preverjeno:** nov `tests/v375.test.js` — brez prijave ostane `mock` in posnemovalnik ne prejme **nobenega** klica; z OIDC gre klic na `/v1/chat/completions` z `Bearer <žeton>`, žetoni se preberejo; privzeti naslov/model sta gateway; `AI_API_KEY` ima prednost pred OIDC; `AI_ENABLED=0` ustavi tudi OIDC. Vsi klici v preizkusu gredo na lokalni posnemovalnik — nobenega plačanega klica.

## v3.74.0 — 29. 11. 2026
**Delavnica v pisarni privzeto porabi odrezke s police in pove, koliko palic s tem prihrani.**

- **Napaka:** odrezki so se uporabili le, če je bila na risbi nastavljena zastavica `use_offcuts` — v pisarni je nihče ni nastavil, zato je Delavnica za vsak objekt kupila polne palice, polica pa je samevala. Za napušč z dovolj dolgimi ostanki na polici je to pomenilo **43 palic namesto 18**.
- **Zdaj:** `wsCompute()` v pisarni privzeto vključi polico (`WS_OFFCUTS_DEFAULT = true`); kdor želi brez, poda `use_offcuts: false` (teren in primeri to počnejo in njihova izbira ostane nespremenjena).
- **Pregled izračuna pove prihranek:** vrstica `S police prihranjeno: 25 palic (43 → 18)` nastane iz **vzporednega izračuna brez police** (`wsOffcutImpact`), ne iz ugibanja. Ob tem ostane `Iz police porabljeno: 38,40 m (25 odrezkov)`.
- **Cena se ne spremeni:** material ostane **1 188,14 €** z in brez police — odrezki so zaloga in se ne štejejo dvakrat; prihranek je v **palicah**, ne v ceni.
- **Kje se vidi:** ista vrstica `S police prihranjeno: 14 palic (82 → 68)` je tudi v **listi razreza**, ki jo pisarna natisne pred izdelavo (primer: demo terasa 34 m² — 82 palic brez police, 68 s polico).
- **CI-popravek (test):** `tests/purchase-busy-ui.test.js` je v CI občasno padel z »Brez zasedenega modala«, ker `sw.js` po aktivaciji prevzame stran (`clients.claim()`) in zahteve tečejo skozi service worker — `page.route` jih takrat ne vidi, zato je test tiho ustvaril pravo naročilnico. Test zdaj zažene brskalnik z blokiranim service workerjem; 503 je determiniran.
- **Usklajeni testi:** `tests/v373.test.js` za preverjanje podvajanja odrezkov zdaj izračun računa z `use_offcuts: false` (sicer bi drugi izračun že sam vzel kose s police in ostanki ne bi bili isti); dodano je preverjanje, da privzetek ne doda novih vrstic in da polica ne naraste čez shranjeno. `tests/primeri.test.js` je bil osvežen z novim izračunom (ograja 44 → 43 palic, ker primer uporabi odrezke s police; cena nespremenjena).
- **Preverjeno:** nov `tests/v374.test.js` (privzeto porabi polico; eksplicitno »uporabi odrezke« da isto število palic; `wsOffcutImpact.savedBars` = razlika 43 → 18; besedilo v specifikaciji vsebuje `S police prihranjeno 25 palic (43 → 18)`; material enak z in brez police; izklop privzetka vrne 43 palic), vsi izdajni testi v338–v374 ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.73.0 — 29. 11. 2026
**Ostanki z razreza gredo na polico zbrani po dolžini, s kodo, ki nosi dolžino, in brez podvajanja.**

- **Napaka:** gumb »Shrani odrezke tega razreza« je vsak ostanek vpisal kot svoj vnos s kodo **brez dolžine** (`D150`). Za napušč L 500×250 je to pomenilo **43 vrstic** (24 × deska 1500 mm + 12 × letev 950 mm + 7 × letev 1000 mm), na polici pa se ni videlo, kako dolgi so; ponoven klik je vse podvojil.
- **Zdaj:** ostanki se **združijo po (profil, dolžina)** — `D150-1500 × 24`, `P40-950 × 12`, `P40-1000 × 7` — koda nosi dolžino, zato je na polici takoj jasno, kaj je uporabno. Vpis gre v enem koraku, lokacija `delavnica`, opomba pove načrt in izvorno količino (`razrez · v373 ostanki (24× 1500 mm)`).
- **Brez podvajanja:** pred vpisom se preveri, kaj je za **isti načrt** že na polici; kar je tam, se preskoči in to tudi pove (`Vsi odrezki tega razreza so že na polici (43).`). Ponoven klik ne doda ničesar (43 → 0 dodanih, 3 vnosi ostanejo 3).
- **Gumb pove količino:** `Shrani odrezke tega razreza (43 kosov · 54,4 m)` — pred klikom je jasno, koliko materiala gre na polico.
- **Prag ostane 400 mm:** krajši ostanki gredo v odpad in se ne vpisujejo (enako kot prej, `WS_REMNANT`).
- **Testi — manj naključne rdeče:** `tests/offline-ownership.test.js` je v polni seriji občasno dobil prazen `flush` (vrstica še ni bila pripravljena); zdaj enkrat ponovi, preden pade. Isto početje kot pri `day-priority-ui` (v3.70) in `material-mobile-ui` (v3.70.0).
- **Preverjeno:** nov `tests/v373.test.js` (model: 43 ostankov / 54 400 mm; shranjevanje: 43 kosov v 3 vnose s kodami `D150-1500`, `P40-950`, `P40-1000`; ponoven klik: 0 dodanih / 43 preskočenih / 3 vnosi; vmesnik vidi iste vrstice; gumb `43 kosov · 54,4 m`), vsi izdajni testi v338–v373 ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.72.0 — 29. 11. 2026
**Naročilnica pred naročilom pokaže, koliko materiala je v ponudbi in koliko nabava nanese več.**

- **Zakaj:** nabava kupuje **cele palice in cele pakete**, ponudba pa računa material po izmeri. Razlika je resnična (za napušč L 500×250: kosovnica **1 188,14 €**, nabava **1 341,22 €**), a je bila doslej nevidna — kupec jo je videl šele na računu.
- **Novo v oknu naročilnice:** pod skupnim zneskom je vrstica `Material v ponudbi: 1.188,14 € · nabava +153,08 € (+12,9 %) nad planom — cele palice in pakiranja`. Plan se bere iz iste kosovnice kot ponudba (`wsCompute(d).material`), zato se številke ne morejo razhajati.
- **Sproti:** ob vsaki spremembi količine ali cene se razlika preračuna; pri nižji nabavi piše `pod planom` (zeleno), pri višji `nad planom` (rdeče), pri enaki vrednosti `točno na planu`. Vrstica je desno poravnana pod skupnim zneskom in se v ozkem oknu prelomi, ne skrije. Ko ni izbrane nobene količine, piše `nič ni izbrano za naročilo`, da ni zavajajočih −100 %.
- **Cena ponudbe se ne spremeni:** kosovnica ostaja **material 1 188,14 € / skupaj 1 465,64 €**, obešala ostajajo **0 €/kos** v postavki »Nosilci in obešala (m²)«.
- **Preverjeno:** nov `tests/v372.test.js` (plan 1 188,14 € proti nabavi 1 341,22 € = **+153,08 € / +12,9 %**; plan se ujema z `wsCompute`.material; ničlanje količin → `nič ni izbrano za naročilo`; polovične cene → `pod planom`; terasa ima svoj plan 1 467,16 €; brez napak v brskalniku), vsi izdajni testi v338–v372 ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.71.0 — 29. 11. 2026
**Vsaka koda iz razrezne liste ima material, dobavitelja in ceno — in naročilnica se s pakiranji ujame z Delavnico.**

- **Napaka:** `SKU_MAP` je pokrival le `V50`, `SP`, `PK`, `DS` in `OB`. Za ostale kode je `needFromDrawing()` sestavil `koda + '-BAR'`, ki v registru ne obstaja — v naročilnici so bile to vrstice v skupini **»Brez dobavitelja«**, z zalogo `—` in ceno `0,00 €`: **D150** (deske), **P40** (podložne letve), **Z45** (zaključna letev), **ML46** (morala), **V39** (kniping vijak), **V42** (vijak 4,2×25), **SV32/SV42/SV50/SV60** (svedri), **T67** (turbo vijak), **LK** (L-kotnik) in **KL** (fasadni klip). Za napušč L 500×250 je bila tako naročilnica vredna **267,32 €**, medtem ko kosovnica material oceni na 1 188 €.
- **Register materiala:** dodanih **21 blagovnih vrst** (`MAT_371` v `db.js`): 12 palic (`D150-BAR`, `D90-BAR`, `Z45-BAR`, `ML46-BAR`, `P40-BAR`, `AC20-BAR`, `RM67-BAR`, `PL128-BAR`, `PL100-BAR`, `PL57-BAR`, `KB80-BAR`, `R92-BAR`) in 9 drobnih (`V39-KOS`, `V42-KOS`, `T67-KOS`, `SV32-KOS`, `SV42-KOS`, `SV50-KOS`, `SV60-KOS`, `LK-KOS`, `KL-KOS`). Nabavna cena je izpeljana iz cenika Delavnice (**prodajna ÷ 1,62**), zato se cena v naročilnici in v ponudbi ne razhajata; zaloga je 0, dokler je ne prevzamemo. Idempotentna migracija `v3.71` jih doda tudi v obstoječe baze. Register ima zdaj **44 materialov** (prej 24).
- **Svedri gredo v naročilo:** Delavnica jih je že pisala v naročilo materiala (1 sveder ≈ 70 vrtin), naročilnica pa jih ni poznala. Zdaj jih bere iz `model.drills` in zanje naroči svoj kos.
- **Ena pakiranja v obeh dokumentih:** naročilnica uporablja **`WS_PACK` iz Delavnice** (`wsPacks`), zato so količine do kosa enake:
  - material v enoti **paket** → naroča se v paketih (`OB`: 45 kos = **1 paket (50 kos)**, 210,00 €),
  - material po **kosih** → naroča se v kosih, zaokroženih na pakiranje (`V39`: 234 kos → **1 × 200 + 1 × 100 (300 kos)**, 0,15 €/kos = **45,00 €**).
  - `WS_PACK.vijak50` usklajen z registrom (`V50-100` je paket 100, ne 200) — Delavnica zdaj za 804 vijake piše `9 × 100 (900 kos)`, enako kot naročilnica. Isto vrednost ima tabela profilov (`profiles-seed.js`, `pack 100 / pack_half 100`), da `tests/v345.test.js` ostane veljaven.
  - `scripts/profiles-seed.js` po novem **uskladi svoje vrstice** (`updated_by='seme'`), kadar se pakiranje v kodi spremeni; lastnikovih prilagoditev ne dotakne. Ob tem je bil v profile dodan manjkajoči `obesalo` (paket 50/25), tako da je pakiranje obešal urejljivo tudi v tabeli profilov.
- **Naročilnica za napušč (pred → po):** skupina »Brez dobavitelja« z `—`/`0,00 €` → vsaka vrstica ima dobavitelja, zalogo in ceno; skupaj po izbiri **267,32 € → 1 341,22 €** (deske 811,92 €, letve 159,98 €, obešala 210,00 €, vijaki 45,00 €, svedri 11,32 €, spone 72,00 €, distančniki 30,00 €).
- **Preverjeno:** nov `tests/v371.test.js` (vseh 19 kod ima material z dobaviteljem in ceno; nobene skupine »Brez dobavitelja« na napušču, terasi, ograji in fasadi; deske 24 × 33,83 € = 811,92 €, letve 19 × 8,42 € = 159,98 €, obešala 1 paket = 210,00 €, vijaki 300 kos = 45,00 €, svedra 5,92 € + 6,40 €, skupaj 1 341,22 €; ujemanje z `wsOrder` do kosa: OB 50, V39 300, SP 300, DS 50, svedri 4 + 4), vsi izdajni testi v338–v371 ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.
- **Cena ponudbe se ne spremeni:** obešala ostajajo v postavki `Nosilci in obešala (m²)`, kosovnica napušča ostaja `material 1 188 €` / `total 1 466 €`.

## v3.70.0 — 29. 11. 2026
**Obešala za napušč so naročljiva pri dobavitelju — z materialom, zalogo in ceno, ne več kot slepi `OB-BAR`.**

- **Napaka:** v naročilnici so obešala obstajala le na videz. `SKU_MAP` v `public/orders.js` ni poznal kode `OB`, zato je `needFromDrawing()` ustvaril vrstico `OB-BAR` brez materiala: **brez dobavitelja, zaloga 0, cena `0,00 €`**. V delavniški specifikaciji je pakiranje pisalo prazno (`45 kos —`), ker `WS_PACK` ni imel ključa `obesalo`, čeprav je `wsPacks` količino že zaokrožil.
- **Material:** novo blago `OB-PAK` · **Obešalo za napušč – nastavljivo (paket 50 kosov)** · enota `paket` (50 kosov † dogovor z dobaviteljem) · nabavna **210,00 €/paket** (50 × 4,20 €) · prodajna **340,20 €** · dobavitelj **Inox Line d.o.o.** (`supplier_id 3`). V demo bazo ga doda idempotentna migracija `v3.70`; vmesna vrstica `OB-KOS` iz razvoja se počisti.
- **Naročilnica (pred → po):** `OB-BAR` · `—` dobavitelj · `0,00 €` → `OB` · **Obešalo za napušč – nastavljivo (paket 50 kosov)** · potreba **45 kos** → **naročiti 1 paket (50 kos)** · **210,00 €**.
- **Enota je paket, ne kos:** zaloga, naročanje in prevzem se morajo šteti v isti enoti, drugače se kos in paket seštejeta (npr. 32 kosov zaloge bi »pojedlo« 32 paketov potrebe in naročilo bi padlo na 0). Zato je enota materiala `paket`, enako kot pri `V50-100`. Odpravljeno tudi v testih: `purchase-create`, `purchase-receipt`, `purchase-receipt-ui`, `purchase-concurrency` in `stock-adjust` ne jemljejo več »prvega materiala s seznama«, ampak fiksni `D140-BAR`, da nov material v registru ne postane njihova tarča.
- **Naročilnica — potreba v kosih:** stolpec `Potreba` pri pakiranju > 1 pokaže oboje — `45 kos · 1 paket` (prej samo `1 paket`), da so številke enake kot v Delavnici in na papirju za monterja.
- **Testi — deterministično:** `tests/day-priority-ui.test.js` je v polni seriji občasno padel, ker je service worker prevzel nadzor nad stranjo (`clients.claim`) in fetch ni več šel skozi `page.route`; test zdaj teče z `serviceWorkers: 'block'`, zato je prestrezanje `/api/schedule` zanesljivo.
- **Delavnica — specifikacija in tisk:** vrstica se glasi `Obešalo za napušč (nastavljivo) † · 1 × 50 (50 kos)` s potrebo `45` in naročilom `50` (prej `45 kos —`).
- **Cena ponudbe se ne spremeni:** obešalo ostaja v postavki `Nosilci in obešala (m²)` (`eurKos = 0`), zato je kosovnica še vedno `material 1 188 €`, `total 1 466 €` in `tests/v370.test.js` to preveri (brez podvajanja).
- **Preverjeno:** nov `tests/v370.test.js` (material `OB-PAK` z enoto `paket`, dobaviteljem in ceno 210,00 €; vrstica naročilnice iz `#po-new` → `#po-dr` s količino 1 paket in 210,00 €; `wsCompute` 45 obešal po 0 €; tisk `1 × 50 (50 kos) †`; zaloga se pred testom normalizira, da test ni odvisen od prejšnjih prevzemov), vsi izdajni testi v338–v370 ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.
- **Odprto:** `vijak39` (`V39`, 234 kos na tem napušču) še nima vnosa v `SKU_MAP` in pade na `V39-BAR` (neznan material, brez dobavitelja) — kandidat za preslikavo na `V50-100` ali lastno blago.

## v3.69.0 — 29. 11. 2026
**Obešala so vidna v 3D, javna povezava za stranko pa pokaže padec in obešala. Ni več sirot v modelu.**

- **3D scena — obešala:** napušč dobi **jeklene sponke** pod nosilci (material `steel`, 30 × 30 × 30 mm), postavljene po **istem pravilu kot jih šteje model** (na ≤ 100 cm nosilca, vsaj 2) — za 9,25 m² jih je **45**, kar se ujema s kosovnico in količinami. Sponke ostanejo znotraj tlorisa (mere scene se ne razširijo) in sledijo padeu. `counts.hangers` je v sceni, opomba pove `Obešala so v 3D prikazana kot 45 jeklenih sponk pod nosilci (na ≤ 100 cm).` Terasa ostane brez njih (0).
- **Javna scena ponudbe (QR za stranko):** `GET /api/public/quote/:token/scene` pošlje `slope { pct, dropMm }` in `counts.hangers`, opis pod 3D pa doda `45 obešal · nagib 2 % (padec 5 cm)` — stranka vidi enake številke kot monter na papirju.
- **SVG scena (natis/PDF):** obešala so v vektorski sliki (ista geometrija kot na platnu), izhod ostaja determinističen.
- **Popravek — sirote v modelu:** `scripts/cad-migrate.js` doslej ni čistil konstrukcij izbrisanih risb; take sirote so motile preverjanje zastarelosti (`konstrukcija 8 ni zastarela`). Zdaj migracija sirote odstrani (`· odstranjene sirote: N`) in pusti nedotaknjene konstrukcije brez risbe.
- **Preverjeno:** nov `tests/v369.test.js` (45 sponk, 3 cm, znotraj tlorisa, sledijo padeu, opomba; terasa 0; SVG determinističen in bogatejši od plošče brez obešal; zasebna in javna scena vrneta nagib 2 % / 50 mm in 45 obešal; opis na javni strani; čiščenje sirot), vsi izdajni testi v338–v369 ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.68.1 — 29. 11. 2026
**Popravek: montažna shema v tehničnem paketu je za teraso in napušč kazala »undefined / NaN«.**

- **Napaka:** `pkMountSvg` je za vse sisteme risala ograjno shemo (odseki, polja, stebri). Pri terasi/napušču teh podatkov model ne pozna, zato je stran za stranko in monterja pisala `undefined st.`, `NaN cm`, `undefined mm` in `Skupaj: … 0,00 m`, risba nosilcev pa je bila prazna.
- **Popravek:** terasa/napušč imata svojo stran — **razpored nosilcev po tlorisu** (13 nosilcev na 42 cm za 5,00 × 2,50 m), podnapis `16 vrst desk · 9,25 m² (očrtano 12,5 m²) · nosilci 23,4 m · deske 60 m`, tabelo (površina, vrst desk, nosilci, deske, obešala **45 kos / 3,5 na nosilec**, nagib **2 % · padec 5 cm na 250 cm**, višini **252,5 / 247,5 cm**), pas s padeem in opombe za montažo (krojenje po tlorisu `23,4 m namesto 32,5 m`, obešala, padec, ravnost podkonstrukcije).
- **Preverjeno:** `tests/v368.test.js` razširjen — shema napušča **ne vsebuje** `undefined`/`NaN`, ima razpored nosilcev, površino, obešala in opombo o padcu; vsi izdajni testi v338–v368 ✔, `pg-smoke` 152 ✔ / 0 ✘.
- **Slike:** `slike/v3681-paket-napusc.png` (shema pred/po), `slike/v368-paket-nagib.png` (prejšnje stanje z napako).

## v3.68.0 — 29. 11. 2026
**Nagib je tudi v tehničnem paketu, v DXF za žago in kot oznaki višin v 3D sceni.**

- **Tehnični paket — montažna shema:** nov pas s prerezom padea: poševna črta `ob steni 252,5 cm` → `na prostem robu 247,5 cm`, podpis `nagib 2 % · padec 5 cm na 250 cm (poudarjeno)`; v opombah za montažo `Napušč pada stran od hiše: 2 % = 5 cm na 250 cm. Obešala nastavite po padcu, najnižja točka je na prostem robu.`
- **Tehnični paket — kosovnica:** vrstica `Nagib 2 % · padec 5 cm na 250 cm globine · ob steni 252,5 cm, na robu 247,5 cm`. Ravna izvedba (0 %) ne dobi ne pasa ne vrstice.
- **DXF za žago:** glava datoteke dobi dve vrstici iz kanoničnega modela — `Nagib 2 % - padec 5 cm (kot 1,15)` in `Visje ob steni, nizje na prostem robu - obesala nastavi po padcu.` Datoteka ostane **ASCII** (R12), terasa brez nagiba ostane brez vrstic.
- **3D scena:** pri nagibu se dodata **dve temni merili** — ob steni in na prostem robu, vsako visoko natanko padec (5 cm) in zamaknjeno za padec; opomba pove `… padec 5 cm proti prostemu robu; temni merili ob steni in na robu kažeta razliko`. Višina scene zraste le za padec (iz 0,125 m na 0,169 m).
- **Preverjeno:** nov `tests/v368.test.js` (DXF enota: 2 vrstici, ASCII; kanon: 5 cm in hash; 3D: 2 merili po 5 cm z zamikom 5 cm, ravna izvedba 0; paket: shema z višinama in opombo, kosovnica z vrstico, ravna brez; DXF iz shranjene konstrukcije prek `cad-migrate` vsebuje nagib, terasa ne), vsi izdajni testi v338–v368 ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.67.0 — 29. 11. 2026
**Nagib napušča gre z risbe v izvoze za delavnico — tisk liste razreza, CSV in Excel.**

- **En vir besedila (`wsSlopeLines`):** `Nagib 2 % · padec 5 cm na 250 cm globine (kot 1,15°)` + `Ob steni 252,5 cm, na prostem robu 247,5 cm — obešala nastavi po padcu.` Nobena datoteka si ne izmišlja svojega padea; ravna izvedba (0 %) bloka **ne** dobi.
- **Lista razreza (tisk/PDF):** nov okvir **»Nagib in padec«** nad tabelo rezov, z opozorilom rdeče, kadar je nagib zunaj 1,5–5 %.
- **CSV (Excel):** v glavi `Nagib (%);2;padec (cm);5;globina (cm);250;kot (°);1,15` in `Višina;ob steni;252,5;na robu;247,5`.
- **Excel s formulami:** vrstici nagiba v glavi lista **Razrez** in nov razdelek **»Nagib in padec«** na listu **Povzetek** (nagib %, padec cm, globina, kot, višina ob steni, višina na robu, opozorilo).
- **3D:** opis pod sceno doda `nagib 2 % (padec 5 cm)`; scena iz shranjenega načrta vrne `slope { pct, dropMm }` in opombo o padcu.
- **Preverjeno:** nov `tests/v367.test.js` (besedilo za vse izvoze, blok na tisku + odsotnost pri 0 %, dejanski prenos CSV in Excel iz Delavnice z branjem datoteke, 3D padec 50 mm iz shranjenega načrta), vsi izdajni testi v338–v367 ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.66.0 — 29. 11. 2026
**Napušč ima nagib — isti padec v izmeri, količinah, prerezu, Delavnici, 3D in terenskem paketu.**

- **Nagib je parameter modela (`pad_pct`).** Napušč ima privzeto **2 %**, terasa **0 %**; izrecno vpisan nagib velja pri obeh. Padec = **globina × nagib**: pri napušču 500 × 250 cm z izrezom 9,25 m² je to **5,0 cm na 250 cm** (kot 1,15°), ob steni 252,5 cm / na prostem robu 247,5 cm.
- **Opozorilo zunaj priporočila:** pod 1,5 % ali nad 5 % model doda opozorilo »Nagib X % je zunaj priporočila 1,5–5 % — preveri odvod vode.«
- **Izmera:** novo polje **Nagib (%)** (privzeto 2, korak 0,5, obseg 0–20), shranjeno v bazi; pri terasi polja ni.
- **Količine:** opis postavke pove padec — `Nosilci in obešala (m²) · 13 vrst, 23,4 m · 45 obešal · nagib 2 % (padec 5 cm)`; enota **m²** in cena **22 €** ostaneta.
- **Prerez meritvenega lista:** deska in nosilec sta narisana poševno (poligona), z rdečo oznako `nagib 2 % · padec 5 cm`, puščico padca in oznako »višje ob steni«; kjer je padec na risbi premajhen, se poudari in dopiše »(poudarjeno)« — mere ostanejo prave.
- **Delavnica:** polje **Nagib (%)** v obrazcu (prenese se z izmere) in vrstica v izračunu `Nagib 2 % · padec 5 cm na 250 cm (kot 1,15°)`.
- **3D scena:** padec je viden — kosi se po globini razdelijo in spustijo za padec (striženje, ker so kosi poravnani z osmi); višina modela zraste za ~5 cm, opomba pove »Nagib 2 % je v 3D prikazan kot padec 5 cm«.
- **Terenski paket:** `Napušč 9,25 m² · 13 vrst nosilcev · razmik 40 cm · 45 obešal · nagib 2 % (padec 5 cm)`.
- **Kanonski model:** `pad_pct`, `drop_cm` in `angle_deg` so v povzetku in v hashu (`pad_pct` je med `PARAMS`) — sprememba nagiba je nova revizija.
- **Popravek iz v3.65:** `wsDeckModel` je obešala in privzeti nagib vezal na ime sistema kot besedo, modelFor/kanon pa pošiljata opis sistema — obešala so bila v kanonu **0**. Zdaj se odloča po ključu (`napusc`), zato kanon in 3D vidita **45 obešal** in **2 %**.
- **Baza:** `pad_pct` v `measurements` in `drawings` (SQLite migracija v3.66 + `pg-schema.sql`).
- **Preverjeno:** nov `tests/v366.test.js` (privzetek 2 % / 5,0 cm / 1,15°, 0 % = ravno, 3,5 % = 8,8 cm, terasa 0 %, opozorila pri 1 % in 6 %, 3D padec, polje in količine v izmeri, prerez, paket, prenos v Delavnico, shranjen načrt s pad_pct, hash), vsi izdajni testi v338–v366 ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.65.0 — 29. 11. 2026
**Napušč: obešala so v razrezu, na meritvenem listu in na pakirni listi.**

- **Obešala v modelu:** pri napušču model izračuna obešala na **≤ 100 cm vsakega nosilca** (najmanj 2 na nosilec) — za napušč 500 × 250 cm z izrezom 9,25 m² to pomeni **45 kosov (3,5 / nosilec)**, v kosovnici/razrezu kot profil **OB**. Terasa leži na podkonstrukciji in obešal **ne** dobi (0).
- **Cena se ne podvaja:** obešalo je v registru z **0 €**, ker je cena že v postavki »Nosilci in obešala (m²)« (22 €/m²). Material napušča ostane **1.188 €** — enako kot pri terasi z isto površino.
- **Meritveni list:** opis postavke pove količine — `Nosilci in obešala (m²) · 13 vrst, 23,4 m · 45 obešal` (prej le »Nosilci in obešala (m²)«). Enota in cena ostaneta **9,25 m² × 22 €**.
- **Terenski paket:** `Napušč 9,25 m² · 13 vrst nosilcev · razmik 40 cm · 45 obešal`.
- **Delavnica:** v izračunu v živo nova vrstica `Obešala 45 kos · na ≤ 100 cm (3,5 / nosilec)`; površina in nosilci po tlorisu (v3.62) veljata tudi za napušč — izrez 9,25 m², nosilci **23,40 m** (očrtano 32,50 m).
- **Preverjeno:** nov `tests/v365.test.js` (model: 9,25 m² / 23,40 m / 13 vrst / 45 obešal, 45 v kosovnici, terasa 0, material nespremenjen; list s količinami; pakirna lista; prenos v Delavnico s sistemom `napusc`, izračun v živo; shranjen načrt obdrži obešala), vsi izdajni testi v338–v365 ✔, 46 testov v CI-vrstnem redu ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.64.0 — 29. 11. 2026
**3D pogled in kanonični model rišeta L/U teraso po izmerjenem tlorisu.**

- **`cad/canon`:** `area_m2` in `outline` sta del parametrov modela (`params_json`), površina se po potrebi izračuna iz orisa (Shoelace), povzetek pa dobi `area_m2`, `area_rect_m2`, `board_m`, `joist_m`, `outline_points`. Prej je model za L-teraso 8,25 m² poznal le očrtani pravokotnik — **12 m², 76 m desk, 33 m nosilcev**.
- **`cad/scene` (3D):** pri orisu se nosilci in deske narišejo po odsekih (vsak nosilec s svojo dolžino, vsaka vrsta deske s svojo), ne več kot polna plošča.
- **Številke pred → po (L 4 × 3 m, izrez 8,25 m²):** deske **11,40 → 8,02 m²** (76 → 53,50 m), nosilci **33 → 22,50 m**, tloris 4,04 × 3,00 m, **30 škatel** namesto polne plošče. Pravokotnik 12 m² ostane **11,40 m² / 33 m**.
- **Popravek pri načrtih brez orisa:** `joist_m` je delil kose namesto sešteval — 11 × 1,50 m = **16,5 m** namesto 33 m; zdaj **33 m** (enako kot list in 3D).
- Hash modela se spremeni ob spremembi orisa (isti vhod = isti hash, preverjeno), zato se obstoječe konstrukcije ob migraciji posodobijo.
- **Preverjeno:** nov `tests/v364.test.js` (model in 3D za L/pravokotnik/brez orisa; hash stabilnost; shranjen načrt prek API da isti model in isto 3D), vsi izdajni testi v338–v364 ✔, 46 testov v CI-vrstnem redu ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘. Posnetek: `slike/v364-3d-terasa.png`.

## v3.63.0 — 29. 11. 2026
**Razrezna lista desk sledi tlorisu — 76 m → 53,50 m pri L-terasi.**

- **Deske po tlorisu:** vsaka vrsta desk dobi dolžino iz izmerjenega orisa (`wsDeckBoardPlan`, enaka pot kot nosilci). Prej je Delavnica pri L-terasi 8,25 m² narezala **19 vrst × 2 kosa po 2,00 m = 76 m** desk (kot poln pravokotnik 12 m²), pakirna lista pa je pisala 8,91 m².
- **Številke pred → po** (deska 150 mm, reža 5 mm): L-oris 8,25 m² **76,00 → 53,50 m** (10 × 4,00 m + 9 × 1,50 m, **8,03 m²** desk), U-oris 14,4 m² **→ 91,00 m** (8 × 5,00 m + 17 × 3,00 m), pravokotnik 12 m² **76 m (nespremenjeno)**.
- **Izračun v živo in povzetek na listu:** `Deske po tlorisu 53,5 m · 19 kosov (8,03 m²)`; pakirna lista ostane pri nabavnih m² (8,91 m² = 8,25 + 8 % rezerve).
- **Pravokotnik ostane po starem** (enaki kosi, enaka razrezna lista) — tloris se uporabi le, kadar se dolžine desk od očrtanega pravokotnika res razlikujejo (> 0,5 m).
- **CI:** `tests/search-ui.test.js` je v prvem poskusu v3.62 obvisel (čakanje brez omejitve) in porabil celotno 15-minutno okno; zdaj ima 15-s varovalko in 20-s privzeti timeout, okno opravila pa je **15 → 25 min**.
- **Preverjeno:** nov `tests/v363.test.js` (L 53,50 m / 19 kosov / 8,03 m² / 10 × 4,00 + 9 × 1,50; pravokotnik 76 m brez »po tlorisu«; U 91,00 m; izračun v živo; shranjen načrt obdrži razrez; pakirna lista 8,91 m²), vsi izdajni testi v338–v363 ✔, 46 testov v CI-vrstnem redu ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.62.0 — 29. 11. 2026
**Delavnica reže nosilce po izmerjenem tlorisu — iste številke kot meritveni list in terenski paket.**

- **Prenos »Delavniška risba«** pri terasi in napušču pošlje še **oris (L/U) in površino**; načrt ju shrani (`area_m2`, `outline`) in ju uporabi pri izračunu. Prej je Delavnica poznala le pravokotnik: **33 m nosilcev in 12 m²** za teraso, ki je v resnici **8,25 m²**.
- **Ena funkcija za vse tri liste:** `wsDeckJoistPlan()` iz orisa izračuna dolžino vsakega nosilca (presečišča z orisom, even-odd), skupne metre in površino. Berejo jo meritveni list, 3D model, terenski paket in Delavnica.
- **Številke pred → po** (terasa 11 vrst, razmik 40 cm): L-oris 8,25 m² **22,69 → 22,50 m**, U-oris 14,4 m² **37,44 → 38,00 m**, pravokotnik 12 m² **33 m (nespremenjeno)**.
- **Izračun v živo:** `Površina 8,25 m² (očrtano 12 m²)`, `Nosilci po tlorisu 22,5 m (očrtano 33 m)`; razrez nosilcev dobi dejanske dolžine (L: 4 × 3,00 m + 7 × 1,50 m po razrezu na palice).
- **Risba v Delavnici** je izrezana po orisu (`clipPath`): deske, nosilci, spone in vijaki ne segajo več v »prazni« del L/U; oznake vrst N1…N11 so izven orisa, površina je v težišču.
- **Varnost:** če se v Delavnici spremeni dolžina ali globina, oris ne velja več in se zavrže (izračun po pravokotniku, brez tihih napak).
- Shema: `drawings.area_m2`, `drawings.outline` (SQLite migracija + `pg-schema.sql` / `pg-migrate.js`), `withComputed` za načrte razčleni oris (prej bi odjemalec dobil besedilo in risal 101 »točko«).
- **Preverjeno:** nov `tests/v362.test.js` (izmera 6 točk → 8,25 m² in 22,50 m; prenos 400 × 300; Delavnica 8,25 m²/22,5 m; shranjen načrt 6 točk + 8,25 m²; pravokotnik ostane 33 m; sprememba dolžine zavrže oris), vsi izdajni testi v338–v362 ✔, 46 testov v CI-vrstnem redu ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.61.0 — 29. 11. 2026
**Terenski paket za teraso in napušč: tloris z nosilci, površina in razpored na pakirni listi.**

- **Meritveni list:** terasa in napušč dobita svoj tloris — oris v merilu, **nosilci prečno na deske** z izmerjenim razmikom, mere širina/globina (vsaka **enkrat**) in **površina v težišču**. Prej je bil za teraso le pravokotnik z m², pri L-orisu pa sta bili dve »400 cm« in oznaka površine čez koto.
- **Vrstica pod tlorisom:** `Terasa 8,25 m² · 11 vrst nosilcev · razmik 40 cm · 22,69 m po površini` (pravokotnik: `… · 33 m`); napušč: `Napušč 12 m² · nosilci in obešala 12 m²`.
- **Pakirna lista:** nova vrstica z razporedom — `11 vrst · razmik 40 cm` (pri lomljenem orisu `· po površini`), da monter ve, s kakšnim razmikom polagati nosilce.
- **Opisi v pakirni listi se niso več zlepili s količino** (»WoodCore deska za teraso 150|2,96 m²«): opis se reže glede na izmerjeno širino stolpca, količina ima svoj desni rob (razmak ≥ 36 px pri vseh vrsticah).
- **Checklist pri terasi/napušču:** uporabi meje za teraso iz **izmere**, ne iz risbe projekta — prej je zahteval »razmik stebrov največ 145 cm (ROMB-67)«, zdaj **»razmik nosilcev največ 40 cm (Terasa)«**, reža 5–6 mm, spona + inox 3,9×32. Ograja ostane pri stebrih (ROMB-67, 145 cm).
- **Preverjeno:** nov `tests/v361.test.js` (terasa 12 m², L 8,25 m², napušč, ograja; ena mera na os, površina v tlorisu, razmaki v pakirni listi ≥ 2 px), vsi izdajni testi v338–v361 ✔, 46 testov v CI-vrstnem redu ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.60.0 — 29. 11. 2026
**Isto število stebrov v modelu, Delavnici in na terenskem paketu.**

- **3D model / terenski paket:** `measureModel()` je število stebrov računal iz **vpisanega** razmika, ne iz izmerjenih polj — 18 m pri 120 cm je dalo **16 stebrov**, meritveni list in ponudba pa **17** (16 izmerjenih polj po 112,5 cm). Zdaj model uporabi izmerjeni razmik: **17 = 17**.
- **Prenos »V delavnico«** je poslal `post_spacing 120` namesto izmerjenih 113, zato je načrt v Delavnici računal 16 stebrov. Zdaj gre **113 cm** → izračun v živo pokaže **16 polj / 17 stebrov**, dolžina 1800 cm, višina 110 cm.
- **Terenski paket:** pakirna lista **18 m · 17 kos** (prej 16 kos).
- **Terasa in napušč** (preverjeno in pokrito s testom): nosilci po dejanski površini tudi pri lomljenih orisih — L 8,25 m² → **22,69 m** (pravokotnik iste očrtane velikosti bi dal 33 m), U 14,4 m² → **37,44 m**, pravokotnik 12 m² → 33 m, samo mere → 33 m, perspektiva 9 m² → 24,75 m.
- **Manjša pospravka:** shranjevanje meritev zapiše v `persp` le dimenziji slike (brez 40 kB sličice, da se seznam izmer ne podvoji); fotografija na listu pride iz vrstice same.
- **Preverjeno:** nov `tests/v360.test.js` (model = količine 17/17, prenos v Delavnico 113 cm in 16/17, paket 18 m/17 kos, terasa L/U/pravokotnik/mere/perspektiva), vsi izdajni testi v338–v360 ✔, 46 testov v CI-vrstnem redu ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.59.0 — 29. 11. 2026
**Izmerjena polja določijo število stebrov; perspektiva in fotografija na listu.**

- **Veriga polj (razmiki med stebri).** Monter v načinu »Veriga« klika od prvega do zadnjega stebra — vsak odsek je eno polje. Prej so se polja štela kot dolžine, stebri pa so se računali iz **vpisanega razmika**: 16 polj po 112,5 cm (18 m) je dalo **16 stebrov namesto 17** (in razmik 120 cm namesto 112,5). Zdaj iz polj sledi: **18 m · 17 stebrov · razmik 112,5 cm**, risba kaže 17 stebrov, količine pa 17 kos — prej sta se risba in količine razšli.
- **Varovalka:** kadar so vsi odseki prepoznani kot višina (npr. 6 meritev po 110 cm pri višini 110 cm), seznam dolžin ni smel ostati prazen — količine so pokazale **»-Infinity m«**. Zdaj ostanejo končne številke.
- **Perspektiva (4 točke):** povzetek meritev v urejevalniku (**»3 meritev · povprečje … · razpon …«**) se pri perspektivi ni prikazal, ker je pogoj zahteval enotno merilo, ki je pri perspektivi 0. Zdaj se prikaže — skupaj z opozorilom »Perspektiva popravljena (4 točke)«.
- **List iz baze (paket za teren):** liste je gradil iz vrstic baze in ob tem izgubil fotografijo — na listu je pisalo **»brez fotografije«**, črt meritev pa ni bilo. Zdaj so na listu fotografija, oris in meritve; ob merjenju se v `persp` (obstoječi JSON stolpec, brez migracije) shranijo še dimenzije slike in sličica, zato je list enak kot v urejevalniku tudi pri perspektivi.
- **Najdaljša stranica pri verigi polj** je celotna dolžina (18 m), ne eno polje (1,13 m).
- **Preverjeno:** nov `tests/v359.test.js` (veriga 16 × 112,5 → 18 m/17; veriga 10 × 150 → 15 m/11; perspektiva 150 × 100 cm, 1,44 m², koti ≈ 90°; fotografija + 3 črte na listu; povzetek v urejevalniku; varovalka; mešana veriga 9 m), vsi izdajni testi v338–v359 ✔, 46 testov v CI-vrstnem redu ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘.

## v3.58.1 — 29. 11. 2026
**Test zasedenosti naročilnic ne more več tiho ustvariti naročilnice.**

- V CI je test `purchase-busy-ui` padel tako, da je v modalu stala **ustvarjena naročilnica NAR-2026-019** namesto opozorila o zasedenosti: aplikacija je tisti tek izvajala v **lokalnem načinu** (`S.localMode`), zato zahteva ni šla skozi prestreznik in 503 se ni zgodil. Test je bil takrat »zelen po naključju« oziroma nerazumljivo rdeč.
- Zdaj test pred začetkom preveri živo povezavo (`S.token`, `!S.localMode`), ob neuspehu enkrat osveži stran in šele nato sporoči jasno napako — brez skritega pisanja v lokalno bazo.
- Klik na »Preverjam in ustvarjam …« se ponovi, če modal še ni pripet (isti vzorec kot pri `purchase-create-ui`): **4/4 zaporednih ponovitev**.
- Aplikacijska koda nespremenjena glede na v3.58.0.

## v3.58.0 — 29. 11. 2026
**Meritev po odsekih: kontrolna mera, manjkajoča višina in podvojena linija.**

- **Kontrolna mera je bila del ograje.** Odsek z oznako »kontrolna mera« (meritev za preverjanje fotografije) je šel v izračun: 18 m ograja s 5 m kontrolno mero je dobila **43,2 m in 38 stebrov**. Zdaj je izločena iz dolžine, ostane pa merilo natančnosti (±0 %, kontrolna mera 500 cm na listu). **18 m · 16 stebrov.**
- **Brez vpisane višine se pogled od strani ni prepoznal.** 18 m + 1,1 m + 18 m + 1,1 m je postalo **38,2 m in 33 stebrov**, višina na listu pa privzetih 100 cm. Višina se zdaj vzame iz navpičnih odsekov: **18 m · 16 stebrov · 110 cm**.
- **Isto, kadar se vpisana višina (90 cm) od odsekov (110 cm) razlikuje** — prej 38,2 m · 33, zdaj 18 m · 16 stebrov.
- **Navpični odsek, ki ni višina** (A 6 m + B 4 m + C 3 m) se ne izloči več kot višina; vrstni red odsekov na listu ostane A + B + C. **13 m · 12 stebrov.**
- **Stopnice (18 m + 0,8 m podaljšek):** 26 m · 23 stebrov. Risba je prej kazala 18 m · 16 stebrov (najdaljšo stranico), količine pa 26 m — zdaj se ujemata, tudi oznaka kota piše 2600 cm (26,00 m) z vejico.
- **Ista linija, izmerjena dvakrat** (zgoraj in spodaj), se šteje enkrat: 18 m, ne 36 m.
- **Osnova količin na listu** pri odsekih piše »dolžina odsekov (26 m)«, ne »najdaljša stranica (18 m)«.
- **Naslov izmere** se je na listu izgubil, kadar je list nastal iz vrstice baze (paket za teren); paket zdaj uporabi `measureContext`, zato ima tudi pravo višino (110 cm, prej vedno 100 cm) in popravek stare osnove.
- **Test zasedenosti naročilnic** (`purchase-busy-ui`) je počakal na isti race kot `purchase-create-ui`: klik na »Preverjam in ustvarjam …« lahko pade, še preden je modal pripet na dogodke. Zdaj test pogoj ponovi s ponovnim klikom (isti ključ, brez podvajanja): **4/4 zaporednih ponovitev** (prej občasno 0/1).
- **Preverjeno:** nov `tests/v358.test.js`, vsi izdajni testi v338–v358 ✔, 46 testov v CI-vrstnem redu ✔, rollback ponudbe ✔, `pg-smoke` 152 ✔ / 0 ✘; 3D risbe iste (16 stebrov / 90 desk, `stale: false`).

## v3.57.2 — 29. 11. 2026
**Skladišče: test mobilnih kartic ni več nihajen (CI je zaradi njega padel).**

- Prehod na `#/materials` se v CI kdaj izgubi, ker se usmerjevalnik veže po prvem izrisu. Test zdaj pogled odpre s ponovitvijo (do 3×, z osvežitvijo strani) in ob neuspehu izpiše hash, vsebino pogleda in število kartic — prej je samo potekel s »waiting for locator('.material-mobile-card')«.
- Preklop na namizno tabelo ob `1024 × 768` je asinhron (poslušalec na `resize`), zato test počaka, da je tabela vidna in mobilni seznam skrit, namesto da bi to preveril v istem trenutku.
- **Rezultat:** 5/5 zelenih zaporednih ponovitev (prej 2/3, v CI 0/1). Aplikacijska koda nespremenjena.

## v3.57.1 — 29. 11. 2026
**Test naročilnic ni več nihajen (CI je zaradi njega padel dvakrat zapored).**

- `tests/purchase-create-ui.test.js` je »izgubljen odgovor« simuliral po vrstnem redu zahteve (`route.abort()` takoj po `route.fetch()`). Če je brskalnik odgovor že prejel, je aplikacija videla uspeh, opozorila »Izid ni potrjen« ni bilo in čakanje je poteklo — v CI dvakrat zapored, lokalno občasno (2 od 8).
- Zdaj test zahtevo prepozna **po vsebini** (2. postavka) in vrne **502** — strežnik naročilnico zapiše, odjemalec pa vidi napako, ki ni dokončna. Samo prvi poskus izgubi odgovor, nadaljevanje mora uspeti.
- Klik na »Preverjam in ustvarjam …« se ponovi, če modal še ni pripet na dogodke (test klikne hitreje kot človek); ob tem se preverja, da se naročilnice **ne podvojijo**.
- **Rezultat:** 8/8 zelenih zaporednih lokalnih ponovitev (prej 6/8), čas testa s 54 s na 3 s. Aplikacijska koda nespremenjena glede na v3.57.0.
- **Ista past v drugih testih:** `v3.54` je vzel prvo ponudbo z risbo (lahko brez modela) — zdaj uporabi ponudbo, za katero je prej potrdil model; `v3.57` je vzel prvi `project_id` v seznamu izmer — zdaj vzame projekt, katerega **najnovejša** izmera je zajem s terena (natanko tako izbira terenski paket). Oba testa sta zdaj neodvisna od podatkov, ki jih pustijo drugi testi: **46 + 20 testov zelenih tudi na onesnaženi bazi**.

## v3.57.0 — 29. 11. 2026
**Ista mera povsod: kar pokaže meritev, to dobi Delavnica in monter na terenu.**

- **Izbira izmere v Delavnici** je brala vrstico iz baze (`height_cm`, `post_spacing`) naravnost v izračun, ki bere `height` in `spacing`. Zato je za izmero »Ograja – Hočevar« ponujala **10,18 m in 10 stebrov** (pravilno 4,08 m in 5), izmera iz zajema s terena pa je bila označena kot **»brez orisa«**, čeprav ima 425 × 110 cm.
- **Terenski paket** (A4 za monterja) je imel isto napako: meritveni list je kazal 425 cm, **pakirna lista pa 10,7 m ograje in 11 stebrov** namesto 4,25 m in 5. Zdaj sta oba iz istega izračuna.
- **Ena pot za vse porabnike:** nova `measureContext(sheet)` pretvori vrstico iz baze v stanje urejevalnika, izračuna geometrijo in **popravi staro shranjeno osnovo** (obseg pri pogledu od strani). Uporabljajo jo seznam izmer, izbira v Delavnici in terenski paket — zato se številke ne morejo več raziti med zasloni.
- **Preverjeno:** `tests/v357.test.js` (measureContext 4,08 m / 5 stebrov in 4,25 m / 5 stebrov, izbira v Delavnici »425 × 110 cm« in »408 × 100 cm« brez »brez orisa«, terenski paket 4,25 m in brez 10,7 m), vseh **20 izdajnih testov zelenih** (v338–v357), 46 ostalih testov, `pg-smoke` **152 ✔ / 0 ✘**. Risbe nespremenjene (`e0cebe02…`, `72fb0e33…`, `d82a7520…`, `stale: false`).

## v3.56.0 — 29. 11. 2026
**Meritve, drugi krog: vsak način merjenja mora dati isto številko kot model — tudi ko orisa ni.**

- **Ograja po odsekih s terena (brez orisa).** Mere A 6 m + B 4 m + C 3 m so **dolžina ograje 13 m in 13 stebrov**. Prej je rezerva sestavila pravokotnik »najdaljša stranica × višina« in iz 13 m naredila **20 m** (višino je štela dvakrat), iz enega samega odseka 9 m pa 20,2 m.
- **Fotografija z dvema odsekoma** (18 m + 1,1 m) ali s celim okvirjem je **pogled od strani**: 18 m, 16 stebrov — ne več obseg 19,1 m s 17 stebri. Navpični odseki (≈ višina) se prepoznajo in izločijo iz dolžine.
- **Podvojena končna točka orisa** (uporabnik klikne nazaj na začetek) je delala stranico dolžine 0 — iz nje fantomski steber in kot 180°. Zdaj se točka izloči: koti so 90 · 90 · 90 · 90°, število stebrov in obseg pa enaka kot brez nje.
- **Ozek panel 0,5 × 1,1 m:** dolžina je **0,5 m in 2 stebra** (prej 1,1 m in 4 stebri, ker je bila za dolžino vzeta višina).
- **Stare izmere** imajo osnovo količin shranjeno kot »obseg«, čeprav je oris pogled od strani — zato je demo izmera »Ograja – Hočevar« kazala **10,18 m namesto 4,08 m**. Ob odprtju se osnova preklopi na dolžino, na listu in v urejevalniku pa piše, kaj je bilo storjeno, z gumbom **Vrni obseg** (izrecna izbira ostane mogoča).
- **Izmera samo z dolžino in višino** (zajem s terena brez fotografije) ni imela ne orisa ne odsekov → list je bil **prazen**. Zdaj se iz shranjenih mer nariše pravokotnik: 4,25 m, 5 stebrov.
- **Seznam izmer je računal drugače kot urejevalnik** (baza ima `height_cm` / `post_spacing`, izračun bere `height` / `spacing`), zato so kartice kazale 10,18 m in 38,2 m. Zdaj ima seznam isto stanje kot urejevalnik (`sheetState`) in iste številke.
- **Osnova količin se ni izrisala brez orisa** — pri ograji po odsekih ali samo z merama ni bilo videti ne osnove ne števila stebrov. Zdaj se izriše vedno.
- **Nosilci terase pri L-orisu:** model pozna le pravokotnik, zato se metrina prerazporedi po dejanski površini (8,25 m² izreza → **22,69 m** nosilcev, ne 33 m za 12 m²); opis pove »11 kos prečno, po površini«, pravokotna terasa ostane pri 33 m = model.
- **Opis postavke na A4** je bil odrezan pri 46 znakih — »odseki A 6 m + B« brez konca. Zdaj gre v dve vrstici in je viden v celoti.
- **Shranjevanje izmere zapiše tudi dolžino** (`length_cm` je bila doslej vedno 0, razen pri zajemu s terena).
- **Preverjeno:** `tests/v356.test.js` (odseki 13 m/13 stebrov, en odsek 9 m, fotografija 18 m/16 stebrov, podvojena točka, ozek panel, stara izmera 4,08 m + obvestilo + 5 stebrov, izmera samo z merama 4,25 m/5 stebrov, kartice brez podvojenih dolžin, terasa L 22,69 m napram 33 m, celoten opis na listu), `tests/v355.test.js` in ostalih **19 izdajnih testov zelenih**, `pg-smoke` **152 ✔ / 0 ✘**. Risbe nespremenjene — vse 3 konstrukcije imajo **enak SHA-256** scene (`e0cebe02…`, `72fb0e33…`, `d82a7520…`), `stale: false`.

## v3.55.0 — 29. 11. 2026
**Meritve: izračun se mora ujemati z risbo, razrezom in modelom — zdaj se tudi res.**

Popravki so v istem vrstnem redu, kot jih človek na terenu sreča:

- **Notranji koti (prej napačni).** Stranica je kazala *smer* (0°/90°/180°/270°), zato je pravokotnik imel kote 180/90/0/270, L-obris pa 180/0/270. Zdaj se računa **notranji kot pri oglišču**: pravokotnik `90 · 90 · 90 · 90°`, L-obris `90 · 90 · 90 · 270 · 90 · 90°` (vdolbina = 270°). Koti so tudi **vidni** — v urejevalniku pri vsaki stranici in na merilnem listu v vrstici »Obseg«.
- **Pogled od strani ni več obseg.** Oris 18,0 × 1,1 m je pogled od strani; obseg je višino štel dvakrat in iz 18 m naredil **38,2 m ter 33 stebrov**. Nov `looksLikeElevation` tak oris prepozna in šteje **dolžino: 18 m, 16 stebrov** — enako kot model Delavnice (`wsCompute`). Tloris 18 × 10 m ostane obseg (56 m), ker se 1000 cm ne ujema z višino 110 cm. **Izrecna izbira uporabnika ima prednost** pred samodejno presojo (novi meritveni listi zato hranijo prazno izbiro `''`, ne vsiljenega `'obseg'`).
- **Sklenjen obris ni več štel vogala dvakrat.** Ograja okoli terase 18 × 10 m ima **48 stebrov**, ne 49 — vogal pripada dvema stranicama in se šteje enkrat.
- **Nosilci pri terasi = model.** Meritev je štela nosilce po globini (9 × 4 m = 36 m), model pa prečno na deske (**11 × 3 m = 33 m**) — kosovnica in list se nista ujemala. Zdaj se število in metrina nosilcev bereta iz istega modela, v opisu pa piše `11 × 3,00 m prečno`.
- **Višina iz orisa.** Če višina ni vnesena, se za opis postavke vzame izmerjena višina orisa — `WPC ograja DP57, 110 cm`, ne več privzetih 100 cm.
- **Merilni list A4 je usklajen sam s seboj.** Vrstica »Osnova količin« je kazala `obseg 38,20 m`, količine pa so bile izračunane po 18 m — zdaj piše `najdaljša stranica (18 m)`. Pri pogledu od strani se vrstica »Obseg« preimenuje v **»Dolžina × višina«** (18 m × 1,1 m). Pri lomljeni ograji risba označi, da prikazuje **stranico A**, in zraven napiše celotno ograjo (`po odsekih 8 m · 10 stebrov`), da se 4 stebri na risbi ne berejo kot 4 v ponudbi.
- **List se prilega na A4.** Naslovni blok se je s 180 px visoko fotografijo in 9 vrsticami iztegnil **pod rob lista** (zadnja vrstica in noga sta bili odrezani); zdaj se višina bloka izračuna iz razpoložljivega prostora, noga lista pa je pod levim stolpcem.
- **Zajem s terena:** prazno polje za režo med deskami ni več tiho »reža 0« — vzame se privzetek za vrsto (5 mm terasa, 8 mm ograja), ki ga obrazec tudi kaže.
- **Preverjeno:** `tests/v355.test.js` (koti pravokotnik/L-obris, pogled od strani 18 m in 16 stebrov = model, izrecna izbira obsega, tloris 48 stebrov, nosilci 33 m = model, koti na listu, višina iz orisa, površine = `wsCompute` za 4 vrste, zajem = `wsCompute`), `pg-smoke` **152 ✔ / 0 ✘**. **Nobena risba se ne spremeni** — vseh 3 konstrukcij ima pred in po spremembi **enak SHA-256** scene (`e0cebe02…`, `72fb0e33…`, `d82a7520…`), `stale: false`.

## v3.54.0 — 29. 11. 2026
**3D iz modela tudi tam, kjer ga stranka in pisarna res vidita: na strani za potrditev in v A4 ponudbi.**

- **Potrditvena stran za stranko** (`potrditev.html`) zdaj bere **isto sceno kot Delavnica** (`GET /api/public/quote/:token/scene`) — geometrijo iz modela iste revizije, ne več približka iz mer. Pod 3D piše: `… 16 stebrov · 90 desk · model R15 · isti model kot risba in razrez`.
- **Starejši približek ostaja samo kot rezerva**, če modela ni — in to tudi pove (»približek iz mer (model še ni izdelan)«). Nič več tihe razlike med sliko in risbo.
- **3D slika v A4 ponudbi** (natis / PDF): nov `cad/scene-svg.js` nariše sceno v **SVG** (vektor, oster tudi pri 300 dpi, brez zunanjih knjižnic), pod sliko pa piše `model R… · objekt · različica · ista revizija kot risba in razrez`. Če modela ni, se ponudba natisne brez slike — brez izmišljene risbe.
- **Nove poti:** `GET /api/cad/:id/scene.svg`, `GET /api/cad/scene.svg?drawing=<id>` (samo admin/prodaja; 401 brez prijave, 403 monter), `GET /api/public/quote/:token/scene` (brez prijave, **brez cen** v odgovoru).
- **Ena funkcija za vse tri izhode**: `cadScenePayload` — JSON za aplikacijo, SVG za A4 in javna scena za stranko nastanejo iz iste scene, zato se števila ne morejo raziti.
- **Preverjeno:** `tests/v354.test.js` (slika = scena = risba za 3 konstrukcije, determinizem SVG, pravice 401/403, javna scena do škatle enaka modelu in brez €/cene/popusta, stranka vidi `model R15`, A4 vsebuje sliko z revizijo), `pg-smoke` **152 ✔ / 0 ✘** (+3). Nobena risba se ne spremeni — 3D bere, ne piše.

## v3.53.0 — 29. 11. 2026
**Vse pripravljeno do ključa — in preverjeno brez enega samega plačanega klica.**

- **Manjka samo `AI_API_KEY`.** Osnovni naslov (`https://api.openai.com/v1`) in ime modela (`gpt-4o-mini`) imata privzete vrednosti; ob ključu se ponudnik vklopi sam. Za evropskega ponudnika se dodata `AI_BASE_URL` in `AI_MODEL` — koda se ne spreminja.
- **Stikalo za izklop `AI_ENABLED=0`** ugasne ponudnika tudi ob prisotnem ključu (brez brisanja ključa). Kartica v Nastavitvah pove, kaj je pripravljeno in kaj manjka.
- **`POST /api/ai/probe`** (samo admin) — en majhen klic, ki preveri, ali ključ dela. Gre skozi proračun in se zabeleži kot vsako opravilo. Ko ključa ni, se **nič ne pošlje**: odgovor vrne `ai_not_configured` in pove, kaj manjka.
- **Nastavitve → AI proračun → »Ponudnik modela«**: model, naslov, kaj manjka, gumb *Preveri ključ* (brez ključa zaklenjen) in kako se ponudnik izklopi.
- **Dokaz brez plačila:** `tests/v353.test.js` požene adapter proti **lokalnemu posnemovalniku ponudnika** (preveri naslov `/v1/chat/completions`, glavo `Authorization`, ime modela, `temperature: 0`, `response_format: json_object`, branje žetonov iz odgovora in napako 401) in nato **celo pot na drugem strežniku z lastno bazo**: predlog iz »modela« → shema → obvezni predogled, poraba 900+25 žetonov = **0,925 €** po ceniku 1 €/1k, plus preverjanje ključa. Zunanjega klica ni.
- **Preverjeno:** `tests/v353.test.js`, `scripts/pg-smoke.js` **149 ✔ / 0 ✘** (+2), v345–v352 in `ai-kakovost` ✔; `tests/v351.test.js` posodobljen na novo pravilo (sam ključ vklopi, stikalo izklopi).

## v3.52.0 — 29. 11. 2026
**Kaj model vidi: brez imena stranke, s pregledom pred pošiljanjem. Meja 50 €.**

Dve odločitvi uporabnika, izpeljani do konca — z preizkusoma, ne le z obljubo.

- **Ime stranke se ne pošilja.** Naslov načrta (»Ograja 18 m – Hočevar«) se pred sestavo navodila odreže na ločilu → »Ograja 18 m«. Model dobi sistem, revizijo, mere, odseke in zahtevo; v navodilu ni priimka, cen, IBAN-ov, davčnih številk ali e-pošte. Če bi kdaj kdo dodal polje v povzetek načrta, preizkus `tests/v352.test.js` in `pg-smoke` to ujameta.
- **Pogled pred pošiljanjem.** Novo `GET /api/ai/prompt?construction_id=…&request=…` (admin in prodaja; monter 403) vrne **celotno besedilo**, ki bi šlo k ponudniku. V oknu modela je razdelek *Kaj bi šlo k ponudniku (pregled)* — človek vidi, kaj se pošlje, preden se pošlje; v njem piše tudi, ali bi šlo k zunanjemu modelu ali ostane v pisarni.
- **Privzeta mesečna meja 50 €** (prej 10 €) — v kodi (`cad/ai/gateway.js`) in v Nastavitvah; cene na žeton ostanejo 0 €/1k, dokler zunanji ponudnik ni priključen.
- **Preverjeno:** nov `tests/v352.test.js` (odrez imena v štirih primerih, povzetek brez priimka, pregled brez denarja in davčnih podatkov, privzete meje 50 € brez baze — tudi za obdobje brez vrstice, pravice, pregled v oknu), `scripts/pg-smoke.js` **147 ✔ / 0 ✘** (+4), v345–v351 in `ai-kakovost` ✔.
- **Kaj še ni:** ime ponudnika in model. Koda je pripravljena in privzeto ugasnjena (`AI-PONUDNIK.md`); do jasne odločitve nobenega plačanega klica.

## v3.51.0 — 29. 11. 2026
**F3b (prvi del): predlog iz zahteve v oknu modela — zunanji model še ni priključen.**

Človek vpiše, kaj bi spremenil, in dobi predlog z razliko; potrditev ostane njegova. Plačanega klica v tej izdaji NI: ponudnik je privzeto ugasnjen in se ne vključi sam.

- **Shema predloga (`cad/ai/schema.js`)** je edina vrata med besedilom in orodjem. Dovoljena so tri orodja in polja iz `cad/tools.js`; izmišljeno orodje, izmišljeno polje, besedilo namesto številke, neveljaven enum in odvečen argument se zavržejo v celoti — z razlogom, ki ga človek vidi.
- **Navodilo modelu (`cad/ai/prompt.js`)** vsebuje le povzetek načrta (naslov, sistem, revizija, mere, odseki) in zahtevo. Brez strank, cen, naslovov — kar ni v navodilu, tega model ne more ponoviti.
- **Zunanji ponudnik (`cad/ai/provider-external.js`)** je edini kraj za plačan klic in je privzeto ugasnjen: potrebuje `AI_PROVIDER=openai-compatible` **in** `AI_ENABLED=1` **in** `AI_API_KEY` **in** `AI_BASE_URL` **in** `AI_MODEL`. Status pove, kaj manjka; brez tega ostane lokalni preizkuševalnik. Tako noben razvojni zagon, noben preizkus in nobena napaka v konfiguraciji ne porabijo denarja.
- **V oknu „Uredi model“**: polje *Povej, kaj bi spremenil* → **Predlagaj** (ali Enter). Predlog izpolni polje in vrednost, prikaže razliko, porabo v žetonih in € ter ostanek opravil. **Potrdi spremembo** ostane človekova; če je zahteva nejasna, se razlika počisti in gumb zaklene (nikoli ne ostane star predlog). Izčrpan proračun (402) je povedan z besedilom, ne s tiho napako.
- **Kakovostna regresija (`tests/ai-kakovost.test.js`, R11)**: 20 stavkov z znanimi izidi (15 jasnih, 4 nejasni, 1 zunaj mej). Preveri tudi, da 20 predlogov **ne spremeni risbe** — ista revizija, isti kosi, isti ID-ji. Ko se ponudnik zamenja, ostane datoteka ista in razlika v kakovosti je vidna takoj.
- **Pravice in meje ostajajo:** monter predlogov ne more klicati (403); vsak predlog gre skozi gateway in je zabeležen v `ai_runs`.
- **Preverjeno:** nov `tests/v351.test.js` (ponudnik privzeto ugasnjen in se ne vklopi brez vseh štirih nastavitev; shema zavrže 6 vrst napačnih predlogov; navodilo ne vsebuje denarja ali strank; predlog ne spremeni risbe; potrditev z `base_rev` dvigne revizijo z razlogom; vmesnik), `tests/ai-kakovost.test.js` (20 stavkov), v345–v350 in `scripts/pg-smoke.js` **143 ✔ / 0 ✘**.
- **Kaj še manjka do pravega modela:** vaša odločitev o ponudniku in modelu ter mesečni ceni. Takrat se vpišejo `AI_*` nastavitve in cene v Nastavitvah → AI proračun; koda se ne spreminja.

## v3.50.0 — 29. 11. 2026
**F4: proračun in merjenje porabe za AI opravila.**

Do zdaj ni bilo nobene meje: kdor bi priključil model, bi lahko porabil, kolikor bi hotel, in nihče ne bi vedel, koliko. Zdaj gre vsak »pameten« klic skozi gateway: meja se preveri **pred** klicem, poraba se zabeleži **po** njem.

- **Meja pred klicem, ne po njem.** Mesečna meja je v opravilih in v €. Ko je dosežena, strežnik vrne **402** s sporočilom, ki pove, katera meja je bila dosežena, koliko je porabljeno in kje se meja dvigne. Zavrnjen poskus se zabeleži kot `blocked` in **ne porabi opravila** — brez tega bi ena zanka porabila proračun, preden bi kdo opazil.
- **Poraba na opravilo.** Vsaka vrstica v `ai_runs` pove opravilo, ponudnika, vhodne in izhodne žetone, ceno po ceniku, ki je veljal takrat, kdo in kdaj. Kasnejša sprememba cenika ne prepiše zgodovine.
- **Zunanjega modela NI.** Ponudnik je deterministični razčlenjevalnik `cad/ai/rules.js` (»naredi ograjo višjo na 130 cm« → `set_parameter height_cm 130`, »podaljšaj na 20 m« → `length_cm 2000`). Zato je merjenje ponovljivo in brez mreže; cene so privzeto **0 €/1k žetonov**, zato je poraba v denarju 0,00 € in štejejo opravila. Vsak odgovor vsebuje `external: false`, da vmesnik ne more lagati. Pravi model pride v F3b — šele po odobritvi modela in obsega.
- **`POST /api/ai/run`** — opravili `ping` (preizkus merjenja) in `cad.edit` (predlog spremembe modela). Za `cad.edit` je predlogu **vedno priložen predogled** z `base_rev`: predlog ne spremeni risbe, uporabo potrdi človek.
- **Nejasna zahteva ni ugibanje.** Če iz stavka ni mogoče izluščiti mere, odgovor to pove (`unclear`), predogleda ni — opravilo pa je vseeno zaračunano, ker so žetoni porabljeni.
- **`GET /api/ai/budget`, `GET /api/ai/usage`, `PUT /api/ai/budget`.** Meje berejo admin, prodaja in računovodstvo; **piše jih le admin** (meja porabe je denar). Vnos se preveri (0–10.000 €, 0–100.000 opravil, cene 0–1.000 €/1k); meja **0** pomeni izklopljeno. Sprememba gre v dnevnik aktivnosti.
- **Nastavitve → kartica „AI proračun in poraba“**: obdobje, opravila, žetoni, poraba v €, urejanje mej in cen, gumb **Preizkusi merjenje** in zgodovina zadnjih opravil. Ob izčrpani meji pove, kaj storiti.
- **Nove tabele** `ai_runs` in `ai_budget` (SQLite in Postgres migracija `scripts/pg-migrate.js`).
- **Preverjeno:** nov `tests/v350.test.js` (meja pred klicem in 402; zavrnjen poskus ne porabi opravila; cena po ceniku se ujema z izračunom; meje se z branjem ne spreminjajo; negativne in necele vrednosti 400; predlog modela ne spremeni kosovnice ali revizije; nejasna zahteva zaračunana; monter 403, prodaja bere in pošilja, meje piše le admin; vmesnik pokaže porabo, preizkus jo poveča, ob meji pove razlog), poleg tega v345–v349 in `scripts/pg-smoke.js` **143 ✔ / 0 ✘** (+8, samo branje).

## v3.49.0 — 29. 11. 2026
**R9: vmesnik za orodja nad modelom (orodja iz F3a dobijo obraz).**

Do zdaj so bila orodja (`preview` / `apply` / `undo`) dostopna le prek API-ja — človek v pisarni jih ni mogel uporabiti, ne da bi klical `curl`. Zdaj je na kartici načrta v Delavnici gumb **Model**: izbereš polje in novo vrednost, pritisneš **Predoglej**, vidiš razliko (stara → nova vrednost, elementi, stebri, kosi, material) in šele nato **Potrdi spremembo**.

- **Predogled nič ne zapiše.** Dokazano s preizkusom: revizija, kosovnica in zgodovina orodij so po predogledu nespremenjeni (`135 kosov`, R ostane). „Potrdi“ je do predogleda zaklenjen.
- **Potrditev gre vedno z revizijo podlage.** Vmesnik pošlje `base_rev`, ki ga je vrnil predogled; če je risbo medtem kdo drug spremenil, strežnik vrne 409 in vmesnik to pove z besedilom *„Risba je bila medtem spremenjena — predoglejte znova“*, gumb pa se znova zaklene. Nikoli ne prepiše tuje spremembe in nikoli ne ponovi sam.
- **Revizija nosi razlog.** Zapis v risbi: `orodje Nastavi parameter: vmesnik Delavnice` — v zgodovini risbe je vidno, da sprememba ni prišla od ročnega urejanja.
- **Razveljavitev iz zgodovine je nova revizija**, nikoli prepis; drugi klik istega koraka vrne 409. Preizkus to preveri skozi gumb v oknu, ne prek API-ja.
- **Imena polj se ravnajo po sistemu:** pri ograji *Višina / Razmik stebrov / Debelina stebra*, pri terasi in napušču *Globina / Razmik nosilcev / Širina nosilca*, pri fasadi *Razmik podkonstrukcije / Debelina morale*. Napačno ime bi človeka zavedlo pri vnosu številke.
- **Zgodovina na načrtu** kaže kdaj, kaj (orodje + razlika), kdo, stanje in gumb *Razveljavi* le pri korakih, ki še veljajo.
- **Monter gumba ne vidi**, orodja so zanj 403. V samostojni različici brez strežnika okno pove, da urejanje modela potrebuje povezavo s pisarno.
- **Dopolnjena manjkajoča poglavja** v tej zgodovini za v3.46.0, v3.47.0 in v3.48.0 (v izdajah so bili opisani le v README); vsebina je povzeta po izdanem stanju, nič ni nazaj datirano na novo.
- **Preverjeno:** nov `tests/v349.test.js` (predogled ne zapiše ničesar; razlika vidna v brskalniku z novo vrednostjo, kosi in ceno; potrditev dvigne revizijo z razlogom iz vmesnika; razveljavitev prek gumba = nova revizija, druga 409; tuja sprememba med predogledom = 409 z razumljivim sporočilom in zaklenjenim gumbom; monter brez gumba in 403 na obeh klicih; brez napak v konzoli), poleg tega v345–v348 in `scripts/pg-smoke.js` **135 ✔ / 0 ✘**. Nobena obstoječa risba se ne spremeni.

## v3.48.0 — 1. 12. 2026
**F5: DXF razrezni list za žago.**

Žaga je doslej mere prepisovala z risbe; zdaj dobi datoteko, ki jo odpre neposredno.

- **`GET /api/cad/:id/dxf`** sestavi iz modela DXF R12 (AC1009) v milimetrih: vsak kos je pravokotnik prave dolžine z oznako (profil, dolžina, ID elementa), plasti `KOSI` / `OZNAKE` / `GLAVA`, vsebina v celoti ASCII (šumniki prečrkovani), ime datoteke nosi revizijo (`razrez-<načrt>-R<rev>.dxf`).
- **Zastarel model se ne izvozi (409)** — žaga ne sme dobiti starega razreza; po `rebuild` izvoz spet deluje. Monter 403, neznana konstrukcija 404.
- V 3D predogledu ponudbe je gumb **DXF za žago**.
- Preverjeno: `tests/v348.test.js` (R12, mm, ASCII, dolžine kosov proti modelu na ± 1 mm — 132 kosov, največja razlika 0,000 mm, pravice, 409, prenos v brskalniku), `scripts/pg-smoke.js` **135 ✔ / 0 ✘**.

## v3.47.0 — 1. 12. 2026
**F3a: orodja nad modelom — predogled, uporaba, razveljavitev.**

- **`POST /api/cad/:id/preview`** vrne razliko po poljih, elemente, kose in ceno pred/po ter `base_rev`; nič ne zapiše. **`POST /api/cad/:id/apply`** naredi novo revizijo z razlogom in zgradi model znova; `base_rev` varuje pred tujo spremembo (409), neveljaven predlog 400. **`POST /api/cad/:id/tool/:runId/undo`** povrne prejšnje mere kot novo revizijo (drugi klic 409).
- **`GET /api/cad/:id/bom`** sestavi kosovnico iz modela; **`GET /api/cad/:id/tools`** vrne zgodovino korakov.
- **Nova tabela `tool_runs`** (kaj, prej, potem, kdo, kdaj, razveljavljeno) in vpis v dnevnik aktivnosti.
- **Brez klica na jezikovni model** — F3a je deterministična; meje in zapis ostanejo v `cad/tools.js`.
- Preverjeno: `tests/v347.test.js`, `scripts/pg-smoke.js` (+7 preizkusov, samo branje).

## v3.46.0 — 1. 12. 2026
**F2: 3D iz modela.**

- **`GET /api/cad/:id/scene`** vrne škatle v metrih, števila (stebri, deske, letve, nosilci), razpon, revizijo in oznako zastarelosti. Sceno sestavi isti generator, po katerem se riše, zato se števila ne morejo razhajati z risbo in razrezom.
- Zastarel model ostane pri starih merah in to pove; `POST /api/cad/:id/rebuild` ga prestavi na novo revizijo skupaj z risbo.
- Preverjeno: `tests/v346.test.js`.

## v3.45.1 — 29. 11. 2026
**Drobno dopolnilo k F1: jasnost pri praznih poljih in preizkus neaktivnega profila.**

- **Prazno polje v kartici „Profili in palice“ zdaj pove, kaj pomeni.** Pri svedrih pakiranje v kodi ni določeno in se v izračunu šteje 1 kos; prej je bilo polje tiho prazno. Zdaj ima napis *„ni določeno“* in pojasnilo ob kazalcu — prazno polje ni napaka, je pa res, da pakiranja ni.
- **Preizkus neaktivnega profila.** `tests/v345.test.js` zdaj preveri še, da profil z oznako *aktivno = ne* ostane v risbi (obstoječa dela se ne pokvarijo), ostane označen in obdrži ceno.
- Skupaj **118 ✔ / 0 ✘** na `scripts/pg-smoke.js`.

## v3.45.0 — 29. 11. 2026
**F1: profili in palice iz kode v bazo (druga faza načrta CAD iz issue #1).**

Do zdaj so bile širine desk, dolžine palic, cene in pakiranja zapisane v `public/workshop.js`. Ko je dobavitelj spremenil ceno ali ko je zmanjkalo palic v dolžini 4000 mm, je bil za to potreben razvijalec in nova izdaja. Zdaj so v tabeli `profiles` in jih pisarna popravi sama.

Risba se **ne spremeni**: konstante v `workshop.js` ostanejo, vrednosti iz baze se vanje le prelijejo (`public/profiles.js`). Zakaj tako in ne s prepisom vseh 26 mest, kjer `workshop.js` profile bere: ob prepisu bi eno mesto zlahka ostalo staro in risba bi kazala drugo ceno kot BOM. Tako je koda ista, resnica pa je v bazi.

- **Nova tabela `profiles`** (26 profilov: 13 palic in 13 drobnega materiala) z oznako, imenom, družino, €/m ali €/kos, dolžino palice, širino, kg/m, pakiranjem, polovičnim pakiranjem, dobaviteljem, opombo in oznako *aktivno*.
- **Sejanje je idempotentno** (`node scripts/profiles-seed.js`): prvi tek doda 26 vrstic, drugi ne doda ničesar („dodanih 0, obstoječih 26“). Seme ni prepisano ročno — izvoženo je iz konstant prek `value()` v `cad/workshop-node.js`, zato se seme in risba ne moreta razhajati.
- **`GET /api/profiles` in `PUT /api/profiles/:key`** (admin in prodaja; monter dobi 403 — cene so denar). Odgovor pove, kaj se je spremenilo (`changed`), zavrnitev pa vrne 400 s slovenskim sporočilom: dolžina palice 300–12.000 mm, širina 10–600 mm, pakiranje 1–1000, cena največ 5000. Vsak prepis se zapiše v dnevnik aktivnosti.
- **Nastavitve → kartica „Profili in palice“:** tabela vseh profilov, urejanje cene, palice, širine, pakiranja in oznake *aktivno*, gumb **Shrani profile** pošlje le spremenjene vrstice (diff), nato prebere profile znova in ponovno izriše pogled.
- **Neaktiven profil ne izgine iz obstoječih risb.** Označen je kot neaktiven (pisarna ga ne ponudi za novega), stara dela pa se ne pokvarijo — nič se ne zgodi tiho.
- **Brez strežnika ostane koda edini vir.** V samostojni različici in pri monterju preliv odpove tiho in risba uporabi konstante iz `workshop.js` — enako kot do zdaj.
- **Preverjeno:** nov `tests/v345.test.js` (baza == koda za vseh 26 profilov po vsakem polju; idempotentno sejanje; sprememba palice 4000 → 2200 mm v brskalniku spremeni razrez terase — 64 → 83 palic desk; vrnitev na prvotno vrednost vrne tudi risbo; meje, 404, prazno telo; monter 403, prodaja 200) in sedem novih preizkusov v `scripts/pg-smoke.js`, ki podatkov ne spreminjajo (zavrnjena vrednost je varna tudi na produkciji). Skupaj **118 ✔ / 0 ✘**.
- **V oblak gre kot migracija + dokaz:** `scripts/pg-migrate.js` ustvari tabelo `profiles`, `node scripts/profiles-seed.js` jo napolni; preizkus to preveri proti produkciji.

## v3.44.0 — 1. 12. 2026
**F0: kanonični model konstrukcije — nizi in elementi s stabilnimi ID-ji (prva faza CAD načrta iz issue #1).**

Risba se **ne spremeni**: `drawings` ostane vir za izris, vse dosedanje delo velja naprej. Ob njej pa zdaj teče model, iz katerega se bodo v naslednjih fazah računali 3D, BOM in razrez — namesto da bi si vsaka faza izmislila svojo resnico.

- **Nove tabele:** `constructions` (ena konstrukcija = ena risba), `runs` (nizi; L-balkon = dva niza, s svojo dolžino, višino in — kjer je zabeležen — kotom), `parts` (`part_id` je berljiv in stabilen: `P-A-3` za steber, `deska140:K-01` za kos razreza, `FX-V2` za pritrdilo), `deps` (za naslednje faze) in `derived` (izpeljanke z hashom).
- **Model se gradi iz istega generatorja, po katerem se riše.** `cad/workshop-node.js` naloži `public/workshop.js` v peskovnik in kliče `wsFenceModel`/`wsDeckModel` — torej iste formule, ne prepisanih. Če bi se model računal po svoje, bi migracija lahko tiho spremenila risbo; tako se to ne more zgoditi.
- **Migracija je idempotentna** (`node scripts/cad-migrate.js`): drugi tek ne doda in ne pobriše ničesar; obstoječi elementi obdržijo `created_at` in `locked`, spremeni se le mera.
- **Zaznava zastarelosti:** če se načrt spremeni, `GET /api/cad` vrne `stale: true` in izpeljanka dobi status `stale`, dokler je ne obnovimo z `POST /api/cad/:id/rebuild`. Zastareli model **ne kaže novih mer** — stare ostanejo vidne, kar je edino pošteno.
- **API:** `GET /api/cad`, `GET /api/cad/:id`, `POST /api/cad/:id/rebuild` (admin/prodaja; monter dobi 403).
- **Preverjeno:** nov `tests/v344.test.js` (stebri v modelu se ujemajo z generatorjem v brskalniku za vsako demo risbo, ID-ji preživijo spremembo višine, zastarelost in rebuild, idempotentnost migracije, pravice) in osmimi novimi preizkusi v `scripts/pg-smoke.js` (111 ✔). Test po sebi **povrne mere načrta** — revizijska sled se ne prepisuje, zato revizija ostane višja, geometrija pa enaka.
- **Vstavljanje elementov gre v paketih po 100.** Prva različica je ob 476 elementih delala 476 ločenih poizvedb čez Neon (pooled): migracija ene same baze je trajala **79 s**. Po paketiranju je isti posel **8,7 s** (lokalno 0,07 s za 348 elementov).
- **V oblak gre kot migracija + dokaz:** `scripts/pg-migrate.js` je v Neonu ustvaril `constructions`, `runs`, `parts`, `deps`, `derived` (skupaj 37 tabel), `node scripts/cad-migrate.js` pa je iz 5 risb zgradil 5 konstrukcij in 476 elementov — podatki so izpeljani iz risb, zato jih je mogoče kadarkoli obnoviti.
- Med delom je test ujel pravo napako: `wsSys` je v `workshop.js` deklariran s `const`, zato v peskovniku ni bil viden in je fasada dobila 25 stebrov, kot da je ograja. Zdaj se bere iz konteksta, fasada pa ima 0 stebrov — kot na risbi.

## v3.43.0 — 1. 12. 2026
**PWA: ikona na zaslonu, delo brez povezave in pas »Na voljo je nova različica« (P6).**

- **Ikona na začetnem zaslonu telefona ali tablice** (`manifest.webmanifest`, ikone 192 in 512 px + maskabilna za Android, barva vratu `#b45309`, `display: standalone`). Aplikacija se odpre brez naslovne vrstice brskalnika — monterju ni treba tipkati naslova.
- **Service worker** (`sw.js`) predpomni **lupino in vse, kar naloži index.html**, skupaj s `?v=`; seznam se prebere iz `index.html`, da ga ob novi datoteki ni treba ročno dopolnjevati (ob namestitvi se v predpomnilnik zapiše 37 kosov).
- **Pravila, ki jih držimo:** navigacija gre vedno najprej na omrežje (po objavi ne ostanemo na stari strani), `/api/` se ne predpomnilni nikoli (zaledje ima svoj outbox in svoja pravila), ostale datoteke se postrežejo iz predpomnilnika in v ozadju osvežijo. Preizkus: z izklopljenim omrežjem se stran naloži in izriše, `/api/health` pa pošteno vrne, da zaledja ni.
- **Nova različica se nikoli ne zamenja tiho.** Ko se service worker posodobi, se prikaže pas »Na voljo je nova različica« z gumboma **Osveži** in **Pozneje**; če človek izbere »Pozneje«, nadaljuje z delom, pas izgine, stran se ne osveži. Preverjanje se ponovi ob vrnitvi na stran (telefon pogosto oživi iz ozadja).
- **Kjer PWA ni mogoča, se ne zgodi nič:** `file://` (samostojna različica) in predogledi brez omrežja service workerja ne registrirajo, aplikacija dela naprej. Samostojna različica ostane ena datoteka, brez service workerja.
- **Vercel:** `sw.js` in `manifest.webmanifest` imata `max-age=0, must-revalidate` (service worker se ne sme predpomniti dolgoročno) in `Service-Worker-Allowed: /`.
- **Preverjeno:** nov `tests/v343.test.js` — manifest v slovenščini z ikonama 192/512 in maskabilno, ikone res PNG, `CACHE` v `sw.js` se ujema z `APP_VERSION` (da se predpomnilnik ob izdaji ne pozabi dvigniti), registracija in aktivacija v brskalniku, delo brez povezave, zaledje brez predpomnjenja, pas za novo različico z obema gumboma.

## v3.42.1 — 29. 11. 2026
**Enote pri proračunu ur usklajene z »Delom«; objava tega popravka čaka na konec dnevne kvote za objave.**

- **Napaka:** proračun ur je bil izračunan po povprečni postavki **enega monterja** (22 €/h), dejanske ure pa so **ure ekipe** — v tem obrazcu je znesek dela ure × vsota postavk vseh članov, zato sta dva monterja dve postavki na uro. Pri dvočlanski ekipi je to skrilo faktor dva in proračun napihnilo (1.440 € montaže je izpadlo kot 65,5 h, v resnici je 45,6 h).
- **Zdaj:** vrstni red je nastavitev (`money.labor_rate_eur`) → **povprečna urna postavka ekipe iz zabeleženih ur** (1.440 € ÷ 31,58 €/h = 45,6 h) → »privzeto: dva monterja«, če ni ne enega ne drugega. Blok v razčlenitvi vedno pove, od koder postavka je.
- Pojasnilo pod tabelo govori o **»Ure«** (prej »Ure (ocena → res)«, kar ni držalo za proračun), razlika v odstotkih pa uporablja pravi znak minus (»−62 %«) namesto vezaja.
- Oznaka »Od koder proračun« je prestavljena v svojo vrstico (prej se je zalepila na znesek), `tests/v342.test.js` pa izračun zdaj preveri tako, da postavko prebere iz prikaza in primerja `900 € ÷ postavka` s proračunom v vrstici — test tako ne more zaobiti napačnih enot.
- **Stanje objave:** v produkciji teče v3.42.0 (commit `ed03c10`). Ta popravek (`0cfe714`) je v repozitoriju, a ga ni bilo mogoče objaviti: Vercel je vrnil `payment_required — api-deployments-free-per-day (100)`; kvota se ponastavi **2. 12. 2026 ob 11.23**. Do takrat produkcija kaže proračun po postavki enega monterja.

## v3.42.0 — 29. 11. 2026
**Soll–Ist ure: koliko ur cena montaže še pokrije in koliko smo jih res porabili (P5).**

- **Ocene si ne izmišljujemo iz časovnega kataloga, ki ga nimamo.** Vrednost montažnih postavk ponudbe (cena − nabavna cena, če je vpisana) se deli z urno postavko; dobljeno število je **proračun ur** — koliko ur cena dela pokrije pri lastni ceni dela. Če ga prekoračimo, marža dela pade pod nič, tudi kadar je posel še v plusu.
- **Če lastnik v Nastavitvah vpiše prodajno ceno ure**, ista formula vrne **načrtovane ure** (vrednost montaže ÷ cena, po kateri prodajamo uro), prikaz pa se preimenuje v »ocena / res« z razliko v odstotkih — »ocenjeno 20,0 h · dejansko 7,5 h (−62 %)«.
- **Kje se vidi:** nova karta v *Času in marži* (»Ure (proračun / res): 181,2 h / 7,5 h · 4 % porabljenega proračuna · 5 naročil z montažno postavko«), nov stolpec **Ure** v tabeli po naročilih in blok v razčlenitvi posla z izračunom (»900,00 € montaže ÷ 22,00 €/h (povprečje ekip)«).
- **Razlog pri urah ni ugiban:** izpišejo se opombe, ki so jih ljudje vpisali ob vnosu časa (npr. »Zaključni profil ob stopnicah je vzel več časa«), in sicer najprej tista z največ urami.
- **Kjer ocene ni, to piše:** če ponudba montažne postavke nima, vrstica pravi **»ocena ni na voljo«** — brez številke, ki bi izgledala kot izračun.
- **Nova nastavitev** `money.labor_rate_eur` (Nastavitve → Prag donosnosti): *Urna postavka za proračun ur*; 0 = povprečje urnih postavk ekip.
- **Popravek številčenja (najden med testi):** nova ponudba je dobila `PON-2026-23587`, ker je števec upošteval vsako številko, ki se je končala s cifro — tudi testne, kot `TEST-PON-88425b023586`. Zdaj štejejo le številke v obliki `PON-2026-045`; zamenjava predpone številčenja ne začne znova, testne številke pa ga ne premaknejo.
- **Popravka, ki sta se pokazala med delom:** stran je včasih izrisala privzete vrednosti, ker se nastavitve niso počakale (zdaj jih zagon in *Čas in marža* počakata), in neznane nastavitve so se tiho izgubile — zdaj strežnik vrne 400 z razlago »osvežite stran«, namesto da bi vnos izginil.
- **Preverjeno:** nov `tests/v342.test.js` (proračun 900 € ÷ 22 €/h = 40,9 h, 7,5 h = 18 %; prodajna cena 45 €/h → 20,0 h načrtovanih in −62 %; naročilo brez montaže → »ocena ni na voljo«; razlog iz opomb) in dopolnjen `tests/v341.test.js`.

## v3.41.0 — 29. 11. 2026
**Zaslon Nastavitve (podjetje, banka, številčenje) in prag donosnosti pri ponudbi.**

- **Nastavitve niso več v kodi in okolju.** Nov zaslon `#/nastavitve` z razdelki *Podjetje in banka · Številčenje dokumentov · Prag donosnosti naročila* in s poštenim seznamom »kaj še ni nastavljivo«. Podatki so v tabeli `settings` (ključ/vrednost; SQLite migracija v3.41, `pg-schema.sql`, `scripts/pg-migrate.js`).
- **Vrstni red veljavnosti:** nastavitve v bazi → spremenljivka okolja (`COMPANY_*`) → privzeta vrednost v kodi. Obstale namestitve se ne spremenijo same; ko lastnik vpiše vrednost v zaslonu, ta prevlada, pri vsakem polju pa piše, od kod je (»privzeto« / »iz okolja«) in kaj polje v resnici uporablja.
- **Kar se takoj pozna na dokumentih:** naziv, ulica in kraj (tudi polji 18 in 19 v UPN QR), telefon, e-pošta, **IBAN**, banka in koda namena. Preverjanje IBAN s kontrolno številko (mod 97) — napačen se ne shrani, razlog je povedan. Dokler je v polju preizkusni IBAN, dokumenti nosijo opozorilo *»Preizkusni IBAN — koda ni za pravo plačilo.«*
- **Številčenje dokumentov je nastavljivo:** predpona ponudb in računov, število cifer in ali se števec z novim letom začne znova; na zaslonu je **predogled** naslednje številke (`PON-2026-046`, `RAČ-2026-076`). Predlog uporabljajo vse poti, ki ustvarijo ponudbo ali račun (obrazec, delavnica, zajem, skica, izmera).
- **Prag donosnosti (P3).** V nastavitvah `Najnižja vrednost naročila` in `Ocena priprave in poti` (0 = izklopljeno). V urejevalniku ponudbe se pod seštevkom postavk pokaže **rumeno opozorilo, ne blokada**: *»Pod pragom 350,00 €: priprava in pot (ocena 60,00 €) pobereta ves dobiček tega posla — do praga manjka 150,00 €. Dvigni ceno ali združi z drugim delom.«* Seznam ponudb take ponudbe označi (`pod pragom 350,00 €`), v **Čas in marža** pa ista meja stoji ob dejanski marži.
- **Pravice:** nastavitve berejo pisarna in računovodstvo, **piše jih le administrator** — podatki gredo na vsak dokument. Vsaka sprememba se zapiše v dejavnost s staro in novo vrednostjo (npr. »spremeni nastavitve: IBAN (SI52 … → SI56 …)«).
- **Ista definicija za oba sveta:** `public/settings-defs.js` velja v brskalniku in v strežniku, zato se zaslon ne more razhajati s preverjanjem. Demo brez strežnika (`local-api.js`) nastavitve shrani v brskalnik in jih uporabi pri platnici paketa.
- **Napaka, ki jo je ujel `pg-smoke` (in ne bi smela priti v produkcijo):** sloj PostgreSQL je vsakemu `INSERT`-u brez `RETURNING` pripel »RETURNING id«, tabela `settings` pa ima besedilni ključ — na Neonu je zato vsako shranjevanje nastavitev vrnilo 500, medtem ko je SQLite delal. To je natanko razred napake iz v3.39. Popravljeno dvakrat: `settings` zdaj zahteva `RETURNING key`, `db-pg.js` pa `RETURNING id` doda le, kadar poizvedba nima `ON CONFLICT`.
- **Preverjeno:** nov `tests/v341.test.js` (pravice, IBAN mod 97, sprememba na dokumentu, dejavnost, predpona v novi ponudbi, 200 € → opozorilo, 500 € → brez, prodaja brez gumba za shranjevanje) in `pg-smoke` (sedaj 103 preizkusa) — tudi na PostgreSQL, kjer je bila v3.39 napaka s parametri.

## v3.40.0 — 29. 11. 2026
**Žig stanja na vsakem listu in nespremenljiv posnetek izračuna ob potrditvi.**

- **Na papirju piše, ali se sme rezati.** Doslej je risba poznala le »izdano / ni izdano«; zdaj nosi stanje iz kontrolnega seznama: **`OSNUTEK — NI POTRJENO ZA IZDELAVO`** (rdeče), **`POTRJENO Z IZJEMAMI · Rn`** (rumeno, z razlogi izjem) ali **`POTRJENO ZA IZDELAVO · Rn`** (zeleno, s kdaj/kdo in opombo, da so podatki iz posnetka ob potrditvi). Enako piše na listi razreza (trak čez vrh), na **vsaki nalepki kosa** (`R2 · POTRJENO ZA IZDELAVO`, oz. `NE REZATI` pri osnutku) in v glavi **Excela in CSV** (stolpec »Stanje« + »Sprememba od izdaje«).
- **Potrjeno je le tisto, kar je pisarna res potrdila.** Izpolnjene točke same po sebi še niso potrditev — načrt z lepimi podatki, ki ga nihče ni potrdil, ostane osnutek. (To je bilo med razvojem napačno in je zdaj pokrito s testom.)
- **Posnetek izračuna ob potrditvi:** `POST /api/drawings/:id/ready` poleg izjem shrani `snapshot` (model rezov, kosi, palice, masa, material in skupaj, revizija). Izvozi za delavnico (**lista razreza + nalepke, Excel, CSV, SVG**) se odslej delajo **iz posnetka**, ne iz živih podatkov — list, ki ga je delavec dobil, se ne more tiho spremeniti za njegovim hrbtom.
- **Razlika se pokaže, ne skrije:** če se izračun od potrditve spremeni (cene, količine), predogled in list razreza izpišeta `Podatki so se od izdaje spremenili: Material (€) 2.810 → 2.930 · izdano stanje Rn`, izvoz pa ostane pri izdanem stanju. Za novo stanje je treba izdati novo revizijo.
- **Posnetek ne preživi spremembe načrta:** nova revizija, sprememba mere/sistema ali `DELETE /ready` izbrišeta potrditev **in** posnetek — ni možnosti, da bi list nosil žig za mere, ki ne veljajo več. Posnetek, ki ni za trenutno revizijo, se ne uporabi (`wsSnapshot` preveri `rev`).
- **Strežnik ne zaupa odjemalcu:** posnetek brez `model.bars` je zavrnjen (400, »Posnetek izračuna je pomanjkljiv…«), večji od 400 kB prav tako (413). Nov stolpec `drawings.snapshot` (SQLite migracija v3.40, `pg-schema.sql`, `scripts/pg-migrate.js`).
- **Tehnični paket in naslovnica:** vrstica **»Pripravljenost načrtov«** (npr. »0 od 1 načrtov potrjenih za izdelavo«) in stanje na vsakem načrtu v kosovnici in shemi — paket, ki gre stranki ali na mizo, pove, ali je kaj od tega že potrjeno.
- **Preverjeno:** nov `tests/v340.test.js` (posnetek se shrani/zavrne/počisti, žig v treh stanjih, nalepke, CSV glava, zaznana razlika pri spremenjeni ceni) in posodobljen `tests/excel-formule.test.js` (izvoz odklene kontrolni seznam z obrazloženimi izjemami, kot v resnici).

## v3.39.0 — 1. 12. 2026
**UPN QR na računu in opominu, kontrolni seznam »pripravljeno za izdelavo«, dopolnjen meritveni list.**

- **UPN QR po standardu Združenja bank Slovenije** (`public/upn.js`): 20 polj, ločenih z LF, znesek v centih (11 cifer), rok plačila `DD.MM.LLLL`, sklic `SI00 + zadnjih 8 cifer številke dokumenta` in kontrolna vsota dolžin polj (3 cifre). Koda je različica 15, ECC M, **zapisana v ISO-8859-2** — č/š/ž so enobajtni, kot jih pričakujejo mobilne banke (sicer bi »Hočevar« prišel pokvarjen).
- **Podatki prejemnika iz nastavitev, ne iz kode:** `GET /api/finance/config` vrne ime, ulico, kraj, IBAN, banko in kodo namena (`COMPANY_STREET`, `COMPANY_CITY`, `COMPANY_IBAN`, `COMPANY_PURPOSE_CODE`). Dokler `COMPANY_IBAN` ni nastavljen, je v demu preizkusni IBAN, ki prestane kontrolno številko (mod 97) — dokument zato nosi **vidno opozorilo »Preizkusni IBAN — koda ni za pravo plačilo.«**
- **Znesek v kodi je enak znesku na papirju:** pri računu s postavkami se koda izdela iz seštevka postavk, pri avansu iz »za plačilo«, pri uvoženem računu brez postavk iz shranjenega zneska (tak dokument zdaj tudi izpiše znesek in opombo, da razčlenitev DDV ni znana, namesto dosedanjih 0,00 €).
- **Opomin ima natisljivo različico s QR** (gumb »Natisni opomin s QR«): A4 z besedilom stopnje, tabelo plačila in kodo. Opomin še vedno **ne obračuna obresti sam** — to na dokumentu tudi piše.
- **Kontrolni seznam »Pripravljeno za izdelavo«** v delavnici: sedem točk — mere linije in višine, pravila programa (R1–R6), kosi s kodami, povezava z naročilom in stranko, izmera ali kontrolna mera, **vsota odsekov = skupna dolžina (±1 cm)** in izdana revizija. Izvozi za delavnico (**lista razreza + nalepke, Excel s formulami, razrez CSV**) so do potrditve zaklenjeni; klik ponudi seznam.
- **Izjema je mogoča, a le z razlogom:** točke, ki jih ni mogoče izpolniti (npr. merjeno na papirju), se označijo z razlogom (vsaj 5 znakov) — strežnik to preveri, zabeleži kdo/kdaj in zapiše v dejavnost. Potrditev velja za posamezno izdajo: **sprememba mere, sistema ali nova revizija jo razveljavi** (`POST/DELETE /api/drawings/:id/ready`, nov stolpec `drawings.ready`).
- **Meritveni list za ograjo dopolnjen** s tem, kar je na terenu povzročalo klice v pisarno: način pritrditve (od zgoraj / na čelo plošče / stenska konzola), **debeline slojev pri bočni montaži**, okapnica/žleb in kam se steka voda, **padec poda**, **vagres / referenčna linija** in tabela **fotografij detajlov, kjer je ob sliki zapisano, katero mero potrjuje**.
- **Preverjeno s pravim dekoderjem:** `tests/upn-qr.test.js` (jsQR) in `tests/v339.test.js` prebereta kodo s **posnetka natisnjenega dokumenta** (2× gostota) in primerjata znesek v kodi z zneskom na papirju; test preveri tudi, da izjema brez razloga ne gre skozi, da revizija razveljavi potrditev in da so izvozi pred potrditvijo zaklenjeni.
- **Omejitev, ki jo je treba povedati:** koda je po bajtih pravilna, **oznake ECI 4 pa v kodi ni** (knjižnica qrcode-generator je ne zna zapisati). Pred trditvijo »deluje v vseh bankah« jo je treba preizkusiti v NLB Klik, OTP in Delavski hranilnici — zato je v seznamu stanja funkcija označena kot **delno**.

## v3.35.0 — 29. 11. 2026
**P2-10: primeri iz delavnice kot študije primera (na javni strani).**

- `/predstavitev` ima nov razdelek **»Primeri iz delavnice — številke iz aplikacije«** z dvema primeroma (terasa 34 m² – Zupan, ograja 18 m – Hočevar), napisana po vzorcu, ki ga je bilo vredno vzeti: **(a) ena številka spredaj** (»82 → 68 palic«, »48 → 44 palic«), **(b) tabela po profilih** s kosi, palicami, izkoristkom in ostanki, **(c) štiri do pet povedi »kaj kaže ta primer«** in **(d) kaj dobi delavnica** (razrezna lista, etikete, detajli, spoji).
- **Številke niso prepisane:** `scripts/primeri.js` jih izračuna z istim modelom (`wsCompute`) iz demo načrtov in zapiše v `public/primeri.js`; povedi se sestavijo iz teh številk, zato se besedilo ne more razhajati z izračunom.
- Nov `tests/primeri.test.js` (5 skupin): datoteka je iz iste različice, stran izriše oba primera, **vsaka objavljena številka se ujema z modelom** (palice, kosi, izkoristek po profilih, ostanki, material), povedi navajajo iste številke, stran pove, od kod številke so, in se naloži brez napak v konzoli.
- Na strani je pojasnilo, da gre za demo načrte in da test ob vsaki izdaji preveri ujemanje.

## v3.34.1 — 29. 11. 2026
**Notranje: testi ne puščajo več smeti v demo bazi.**

- `tests/quote-terms.test.js` je za seboj ustvarjal načrt, projekt in stranko, ki so ostali v demo bazi — zdaj jih ob koncu pobriše. V demu so po več zagonih nastajali načrti z imenom »Načrt 9dbaec87…«, ki jih uporabnik vidi kot prazne kartice.
- Demo baza je osvežena iz semena (`db.js → seed()`): 4 uporabniki, 10 strank, 11 projektov, 8 ponudb, 3 načrti, 2 meritvi, 4 odrezki s police — brez testnih ostankov.
- Nov `scripts/demo-reset.sh`: ustavi strežnik, zavrže demo bazo in jo znova naloži iz semena (uporabno po vsaki daljši testni seriji).
- Brez sprememb v izračunu ali videzu.

## v3.34.0 — 29. 11. 2026
**P2-6: skupni rezi glava–rep pri 45° zaključkih.**

- Lomljena ograja ima na vsakem vogalu dva zaključka letve pod 45°. Nova funkcija `wsSharedCuts()` pove, koliko rezov prihrani en sam prehod rezila za dva kosa: **vogali × 2 letvi = pari**, prihranek na par pa je **širina profila (45 mm) + rezerva za rez (3,2 mm) = 48,2 mm**.
- **Detajl B na delavniški risbi** (2D, brez 3D): dva kosa položena glava–rep, ena črtkana črta »EN REZ«, opomba, da drugi kos obrnemo, da dobimo zrcalni zaključek — in poleg številke za ta načrt (npr. *2 vogala × 2 letvi = 4 pari · 4 rezov manj (iz 8) · ≈ 193 mm manj odpada · ≈ 80 s manj žaganja*).
- **Vrstica v specifikaciji** in v tehničnem paketu: »Skupni rezi 45°« z istimi številkami, zato se risba, specifikacija in ponudba ne morejo razhajati.
- **Količine se ne spremenijo:** prihranek je pri odpadu, palice ostanejo iste — to na risbi tudi piše, da ne bi kdo pričakoval manj naročenega materiala.
- Brez vogalov (enojna ograja, terasa, ravni odsek) funkcije ni — nobenih izmišljenih številk; nov `tests/skupni-rezi.test.js` to tudi preveri.

## v3.33.0 — 29. 11. 2026
**P2-7: Excel z živimi formulami — datoteka nastane v brskalniku.**

- Gumb **»Excel s formulami«** v listu načrta prenese pravi `.xlsx` (dva lista: **Razrez** in **Povzetek**), z glavo podjetja, revizijo in datumom.
- **Vsote so formule, ne prepisane številke:** skupna dolžina `=C8/1000*D8`, masa `=E8*F8`, vrednost `=E8*H8`, vsote `=SUM(…)`, povzetek se sklicuje na list (`='Razrez'!D13`), skupaj `=B11+B12`. V delovnem zvezku je `fullCalcOnLoad="1"`, zato Excel ob odprtju vse preračuna tudi, če se cene med potjo spremenijo.
- **Brez knjižnic in brez strežnika:** zip (shranjene datoteke + CRC32) in OOXML se sestavita v `public/workshop.js` (`wsZip`, `wsSheetXml`, `wsXlsxBlob`), zato izvoz deluje tudi na terenu brez povezave — v predogledu datoteke in v demu enako kot na strežniku.
- Obseg: **59 testov** v repozitoriju; nov `tests/excel-formule.test.js` prebere prenešeno datoteko kot zip (CRC vsakega dela), preveri formule, dva lista in da se vrednosti v datoteki ujemajo z izračunom (214 m · 814 kg · 2 810,42 € na demo terasi).
- Excel je dodan tudi v seznam stanja funkcij (»na voljo zdaj«).

## v3.32.1 — 29. 11. 2026
**Stanje funkcij dopolnjeno z v3.32.** Na javni strani in v aplikaciji sta zdaj med »na voljo zdaj« tudi formuli v merah in spoj kosov s poravnavo na steber (prej sta bili v seznamu »v razvoju«, čeprav sta že narejeni).

## v3.32.0 — 29. 11. 2026
**P2 iz analize Kalepis (8–9): formule v merah in spoj kosov, daljših od palice.**

- **Formule v merah (P2-8)** — polja mer v delavnici sprejmejo izraz: `=L/15`, `=(L-40)/3`, `=S*2,5`. Spremenljivke `L` (dolžina), `H` (višina), `S` (razmik stebrov), operacije `+ − × ÷` in oklepaji, decimalna vejica ali pika. Pod poljem se izpiše `= 120`, neveljavna formula pa je rdeče označena (nikoli tiho 0). Račun je lasten parser — **brez `eval()`**.
- **Spoj kosov, daljših od palice (P2-9)** — `wsSplicePlan()` razdeli kos tako, da **spoj pade na steber** (ali nosilec): 18 000 mm letve na palici 4 000 mm → `3 600 × 5`, spoji na `3 600 / 7 200 / 10 800 / 14 400 mm`; če poravnava zahteva več delov, ostane enakomerna delitev (nikoli slabša nabava).
- **Spoj je viden:** oznaka `S1 … S4` s črtkano črto na zgornji letvi risbe, vrstica **»Spoji kosov«** v specifikaciji, opozorilo v izračunu (»Z45: 10 kosov je daljših od palice — spoj na 3 600 / 7 200 … mm (poravnan s stebrom)«).
- Polja mer so zdaj `type="text"` s številsko tipkovnico (na telefonu ostane decimalna tipkovnica) — drugače formule ni bilo mogoče vpisati.
- Nov test `tests/formule-spoji.test.js` (5 skupin: varen parser, formula v polju, načrt spoja, spoj na risbi/specifikaciji, predpisani deli).

## v3.31.3 — 29. 11. 2026
**Demo polica in posnetek usklajena s številkami.**

- Sejana polica je zdaj 14 odrezkov nosilca (2000 mm) in 12 desk (1200 mm) — na demo načrtih se učinek vidi takoj: **terasa 34 m²: 82 → 68 palic (14 odrezkov, 28 m)**, **ograja 18 m: 48 → 44 palic (12 odrezkov, 13,6 m)**.
- Javna stran in seznam stanja navajata te izmerjene številke (prej so bile iz drugega nabora podatkov).
- 2-minutni video posnet znova na končnih demo podatkih (1:44, 2,3 MB).

## v3.31.2 — 29. 11. 2026
**`/predstavitev` brez končnice.** Na Vercelu je stran delovala le kot `/predstavitev.html`, ker statična pot ne gre skozi Express; dodan je rewrite v `vercel.json`, da velja tudi kratka pot (lokalno jo je strežnik že podpiral).

## v3.31.1 — 29. 11. 2026
**Popravki po prvem preizkusu P1 (etikete, izkoristek, polica).**

- **Polica odrezkov na terenu:** `wsCompute` je bral le `S.data.offcuts` (pisarna); monter je register naložil v `MO.offcuts`, zato je stikalo »uporabi odrezke s police« ostalo brez učinka. Zdaj se uporabi tudi monterjev register — demo ograja 18 m: **48 → 46 palic, 8 odrezkov (9,1 m)**, prikaz v povzetku »Iz police: 8 odrezkov · 9,1 m«.
- **Demo polica:** sejanih je nekaj ostankov prejšnjih razrezov (nosilec 2000 × 6, deska 1200 × 8, letev 900 × 4, steber 700 × 2), da je mehanizem viden takoj po prijavi.
- **Številke se ujemajo:** »Od tega nerabno« v izračunu je kazal 0 mm, ker je bral neobstoječe `model.wasteMm`; razrezna lista zdaj piše ostanke kot »N kosov · X m« namesto zavajajočega »N × X mm«, nerabni odpad pa tudi v odstotkih.

## v3.31.0 — 29. 11. 2026
**P1 iz analize Kalepis (3–4): cene z enotami in javne oznake stanja + 2-minutni video.**

- **Cene v treh enotah (P1-3)** — pogovorno okno »Cene in enote« v urejevalniku načrta: `€/m²`, `€/kos`, `€/paket` (in `€/m` kot osnova za palice). Pretvorba gre prek širine profila in dolžine palice, zato je skupni znesek v vseh enotah enak. Pakiranje je označeno z †.
- **»Uporabi cene iz zadnje ponudbe«** — prenese cene iz ponudbe z največ ujemanji (ujemanje po merah profila in vrsti artikla, le ponudbe vezane na projekt); ročno vnesene cene ostanejo nedotaknjene. Vir cene je viden v vrstici.
- **»ocenjeno 6 od 8 postavk«** — števec nad tabelo in na gumbu; prazna cena je izrecno »brez cene« in postavke ne tiho šteje kot 0 €.
- **Knjiga cen** (`roksal_pbook_v1` v lokalni shrambi) — cene tečejo v `wsBars`, izračun materiala, nabavo in ponudbo.
- **Javna stran `/predstavitev` (P1-4)** — vsaka funkcija ima oznako **Na voljo zdaj / Delno na voljo / V razvoju / Ni v načrtu**, s poštenim odstavkom »kaj aplikacija ne dela« (meritev, statika, pakiranja).
- **2-minutni video** — `public/video/predstavitev.webm` (VP9, 1,5 MB, brez zvoka, z napisi) in poster; posnet s `scripts/naredi-video.js`, prikazuje prijavo → delavnico in cene → razrez in etikete → monterja.
- **V aplikaciji:** gumb »Stanje funkcij · video« v stranskem meniju in povezava s prijavne strani.
- Nov test `tests/cene-enote.test.js` (5 skupin: pretvorbe, vpliv na material, cene iz ponudbe, števec ocenjenih postavk, UI menjava enote) in `tests/stanje-video.test.js`.

## v3.29.0 — 29. 11. 2026
**P1 iz analize Kalepis (1–2 in 5): etikete kosov, izkoristek kot številka, odrezki s police prvi, pisna definicija.**

- **Etikete kosov (A4, 3 × 7)** — na vsako dolžino profila ena etiketa: koda profila, dolžina, `×količina`, ime artikla, obseg kod (`K-01 … K-12`) in QR koda s seznamom oznak. Kode so iste kot na risbi razreza. Gumb v 3. koraku monterja (`#mo-labels`), tisk ali prenos HTML brez signala.
- **Izkoristek kot velika številka** — `m.yieldPct` = dolžina kosov ÷ (kupljene palice + material s police); v povzetku monterja vrstica z odstotkom, ostanki in odpadkom, v specifikaciji vrstica `Izkoristek` in `Uporabni ostanki`.
- **Najprej polica, potem palica** — `wsBars()` zna kot vhod vzeti registrirane odrezke (`cap` na palico, tesni odrezki prvi, odrezek ne rodi novega odrezka). Stikalo »Uporabi odrezke s police« v 2. koraku monterja; demo terasa 600 × 400: **41 → 25 palic, 16 odrezkov (24 m), izkoristek 87,6 → 96,3 %**.
- **Monter sme brati register odrezkov** (samo branje) — prej je bil 403, zato stikalo ni delovalo na telefonu.
- **Pisna definicija (P1-5)** — v specifikaciji: izkoristek, uporabni ostanki ≥ 400 mm, odpadek pod to mero, rez 3,2 mm na vsak rez.
- Nov test `tests/izkoristek-etikete.test.js` (5 skupin): aritmetika izkoristka, motor odrezkov, stikalo na telefonu, etikete in QR, definicija v specifikaciji.

## v3.28.0 — 29. 11. 2026

**Shrani in nadaljuj s kodo** — četrta (zadnja) točka načrta. Monter na terenu prekine
delo, pisarna pa ga nadaljuje z isto izmero, brez prepisovanja številk po telefonu.

### Kako dela
1. Monter v 3. koraku pritisne **»Shrani in nadaljuj →«** in dobi **kodo s šestimi znaki**
   (npr. `VVN-J3M`, zapisana `XXX-XXX`), ki jo lahko kopira z enim klikom.
2. Pisarna (ali drug telefon) v **1. koraku** vpiše kodo v polje **»Nadaljuj s kodo«** in
   pritisne »Odpri« — odpre se isti sistem, iste mere, isti naziv, iste kljukice, na istem
   koraku, kjer je monter končal.
3. Pod poljem je seznam **zadnjih treh shranjenih** (koda, naziv, datum) — klik odpre.

### Podrobnosti
- **Koda brez zamenjav:** abeceda brez črk I in O ter števk 0 in 1, da se na papirju in po
  telefonu ne bere narobe. Male črke in pomišljaj niso obvezni — `vvn j3m` deluje enako.
- **Posodabljanje:** »Posodobi shranjeno« ohrani **isto kodo** (pisarna ne dobi nove).
- **Varno:** koda velja samo za prijavljene uporabnike (admin, prodaja, monter); zapis ve,
  kdo ga je shranil in kdaj. Napačna koda javi »Te kode ni v pisarni — preveri črke«.
- **Brez signala:** če povezave ni, aplikacija pove, da koda nastane, ko se telefon poveže;
  v samostojni različici (demo brez strežnika) kode preživijo osvežitev strani (localStorage).

### Podatki
- Nova tabela `monter_resume` (SQLite + Postgres + `scripts/pg-migrate.js`), tri poti:
  `POST /api/monter/resume`, `GET /api/monter/resume`, `GET /api/monter/resume/:code`.
- Enake poti posnema vgrajeno demo zaledje (`build-local-api.js`), tako da deluje tudi
  v samostojni datoteki brez strežnika.

### Testi
- Nov `tests/nadaljuj-kodo.test.js` (6 sklopov): koda v obliki `XXX-XXX` brez I/O/0/1,
  posodobitev ohrani kodo, **pisarna v drugi seji in drugi vlogi** vpiše kodo in dobi mere
  840 × 520 ter naziv, vrnitev na mere deluje, napačna koda javi opozorilo, telefon
  390 px (koda 336 px, gumb 48 px, brez prelivanja), zapis na strežniku ve, kdo je shranil.
- Regresija: `specifikacija`, `pravila-pakiranja`, `nacin-monter`, `stopnice-klop`,
  `sablone`, `risba-pritrdila`, `risba-oznake`, `demo-vloge`, `smoke-test.js`, `pg-smoke` — vse zeleno.

---

## v3.27.0 — 29. 11. 2026

**Specifikacija materiala** — samostojen dokument formata A4, ki gre lahko stranki ali
na mizo v delavnico, ne da bi moral kdorkoli prepisovati številke. Tretja od štirih
načrtovanih točk (sledi: shrani in nadaljuj s kodo).

### Kaj je na dokumentu (2 lista A4 pokončno)
1. **Glava** — ROKSAL · WoodCore, **številka specifikacije** (npr. `SP-ORG-3011-296`),
   datum, sistem; podnaslov z naročilom, kupcem in monterjem.
2. **Izmera in izračun** — vse mere, ki so bile vnesene, in izračun: kosi, obseg,
   površina v m², palice, odpad %, masa, material, montaža, skupaj (ocena).
3. **Pravila montaže** — ista pravila R1–R6 kot na zaslonu, z ✓ oz. ⚠ in kratkim virom.
4. **Naročilo materiala** — koda, artikel, minimum, **naroči** (zaokroženo na pakiranje),
   skupaj kosov; pod tabelo **pritrdila in svedri** (V2/V4/V5 … kje, razmak, sveder).
5. **Masa pošiljke** — palice, masa palic, drobne postavke.
6. **Opombe in podpisi** — pakiranja so predpostavka (»potrdi pri dobavitelju«), masa je
   masa palic, pravilnik ni statični izračun; črti za »Izmeril / monter« in »Naročnik«.

### Povezava z risbo
- Risba in specifikacija nosita **isto številko** — v naslovnem bloku risbe je nova vrstica
  »Specifikacija« (naslovni blok je zato gostejši, a še vedno nad črto žiga).

### Kako se uporablja
- V 3. koraku Načina Monter sta dva gumba: **Specifikacija — natisni / shrani PDF** in
  **Prenesi specifikacijo (HTML, brez signala)**; prejšnji »Natisni risbo A4« ostane.
- Dokument je samostojna HTML stran z vgrajenim CSS — brez knjižnic, brez interneta,
  tisk prek pogovora brskalnika (»Shrani kot PDF«).

### Testi
- Nov `tests/specifikacija.test.js` (8 sklopov): glava in številka, izmera + izračun,
  pravila z ✓/⚠, naročilo (naroči ≥ min), pritrdila = model, masa, **PDF natanko 2 strani**,
  ista številka na risbi, prenos HTML (10 kB), terasa z lastno številko in predlogom 35 cm.
- Regresija: `pravila-pakiranja`, `nacin-monter`, `risba-oznake`, `risba-pritrdila`,
  `stopnice-klop`, `sablone`, `demo-vloge`, `smoke-test.js` — vse zeleno.

---

## v3.26.1 — 29. 11. 2026

**Razmik nosilcev: predlog aplikacije + tri hitre izbire** (odgovor na vprašanje
»ali monter sam prilagaja razmike ali naj jih pripravi aplikacija«).

- **Aplikacija predlaga standard** — pri terasi se mere odprejo s **35 cm** (prej 40 cm);
  pri ograji s **133 cm**, pri fasadi s **50 cm**. Monterju ni treba ničesar računati.
- **Tri (do štiri) hitre izbire** pod poljem: terasa **33 / 35 / 38 / 40 cm**,
  ograja **120 / 133 / 145 cm**, fasada **50 / 80 / 100 cm**; predlog je označen.
- Pod izbiro je ena vrstica razlage: »Priporočilo 33–35 cm, dovoljeno do 38 cm;
  40 cm = opozorilo.« Vrednost nad mejo ostane mogoča (monter vidi situacijo),
  a pravilnik R2 jo obarva oranžno.
- Popravek: na telefonu so bila polja z merami v dveh kolonah in so se številke
  odrezale — zdaj je pri ≤ 560 px **ena kolona** s polno širino.

Testi: `pravila-pakiranja` (predlog 35 cm brez opozorila, izbira 40 cm → opozorilo,
hitre izbire 33/35/38/40), `nacin-monter`, `risba-pritrdila`, `risba-oznake`,
`stopnice-klop`, `sablone`, `smoke-test.js` — vse zeleno.

---

## v3.26.0 — 29. 11. 2026

**Pravila WoodCore in naročilo materiala** — monterju na terenu in prodajalcu v pisarni
povesta, kaj je pri izbrani izmeri dovoljeno in koliko materiala res naročiti.
Prva dva od štirih načrtovanih korakov (sledita: specifikacija v PDF in shrani/nadaljuj s kodo).

### Pravila, vezana na profil + postavitev + uporabo + pritrditev
V 3. koraku (»Preveri in natisni«) je nova kartica **Pravila WoodCore** — vsako pravilo
je zeleno ✓ ali oranžno ⚠ in ima kratek vir (Roksal priporočila).

| # | Pravilo | Meja |
|---|---|---|
| R1 | Reža med deskami | 5–30 mm (ograja 0,5–3 cm · terasa 3–8 · fasada 6–10) |
| R2 | Razmik stebrov / nosilcev | ograja prečno 133–145 cm, pokončno do 200 cm; terasa 33–35 (do 38) cm; fasada Romb 80 / Kubo 100 / polna deska 50 cm |
| R3 | Ročaj — vijačenje in kondenz | vijačenje od zgoraj na 50 cm, luknje Ø5 za kondenz na 50 cm |
| R4 | Romb in skrito vijačenje | notranje vijačenje le pri romb profilu; pri polni deski obvezno vidno |
| R5 | Podlaga za pritrditev | okrogle cevi **niso dovoljene** — potrebna ravna površina |
| R6 | Korito na ograji | kovinska konstrukcija na 70 cm, ne na WPC deske |

### Naročilo po pakiranjih + masa pošiljke
- Minimalna količina po izračunu → **zaokroženo na pakiranje dobavitelja**
  (`wsPacks`): 440 sponk → **2 × 200 + 1 × 100 (500 kos)**, 165 vijakov → **1 × 200**.
- Tabela **Naročilo materiala** (Koda · artikel · min. · naroči) z oznako **†** pri
  pakiranjih, ki so **predpostavka** — v orodju piše »potrdi pri dobavitelju«.
- **Masa pošiljke**: palice (kos, masa) ločeno od drobnega materiala.
- Enaka besedila v **Kopiraj povzetek** za SMS/e-pošto.

### Popravljeno
- **Mere v Načinu Monter so se ob vsaki osvežitvi ponastavile na privzete** (primerjava
  `MO.d.system` ni nikoli obstajala, zato je `moEnsure` vedno znova ustvaril nov objekt).
  Zdaj vnos ostane, povzetek in pravila pa se računajo iz vnesenih mer.
- Pri enaki količini zaokroževanje raje izbere **polno pakiranje** (1 × 200 namesto 2 × 100).

### Testi
- Nov `tests/pravila-pakiranja.test.js` (7 sklopov): obstojnost vnosa, 5–6 pravil,
  opozorilo za okrogle cevi, korito 70 cm, vrstice naročila ≥ minimum, pakiranja,
  masa pošiljke, opozorilo pri 40 cm nosilcev, telefon 390 px brez prelivanja.
- Regresija: `nacin-monter`, `stopnice-klop`, `sablone`, `risba-pritrdila`,
  `risba-oznake`, `demo-vloge`, `smoke-test.js` (8 korakov), Postgres `pg-smoke`
  (83 preverjanj) — vse zeleno.

---

## v3.25.0 — 30. 11. 2026

**Način Monter** — vodeni meritev v treh korakih, narejen za telefon in za nekoga,
ki ni računalničar. Zadnja postaja načrta iz `ANALIZA-MONTER-2026.md`.

### Trije koraki (nova stran `#/monter`, v meniju tudi monterju)
1. **Izberi sistem** — velike kartice (Terasa, Ograja, Fasada, Stopnice, Klop, ≥ 96 px),
   en klik odpre prave mere.
2. **Vnesi mere** — velika polja s tipkama **−/+** (52 px, na telefonu 52 px), imena polj
   se prilagodijo sistemu (pri stopnicah se doda **gaz**, pri klopi **naslon**). Ob vsaki
   spremembi se osvežita **predogled risbe** in **povzetek**: kosi, palice, masa, cena in
   vrstica pritrdil (V1 434 · V2 67 · V3 64).
3. **Preveri in natisni** — **kljukice s terena** (podlaga, padec, reža ob zidu, razmik …),
   ki so pogoj za zaključek; **»pritrdila — pokaži mi«**: klik na vrstico odpre navodilo
   (kje, razmak, sveder, kako) **in detajl A** za ta sistem.

### Dejanja na koncu
- **Zaključi in shrani** → načrt nastane v Delavnici (risba + razrezna lista + pritrdila).
- **Natisni risbo A4**, **Prenesi SVG** (deluje tudi brez signala na objektu), **Kopiraj povzetek**.
- »Začni znova« počisti kljukice in mere.

### Pod pokrovom
- Nov modul `monter.js` (brez zunanjih knjižnic), iste funkcije kot delavnica:
  `wsCompute`, `wsMiniSvg`, `wsDetailA`, `buildWorkshopSvg` — monter in pisarna imata
  vedno iste številke.
- V meniju je »Način Monter« viden tudi v vlogi **monter**; na telefonu (≤ 980 px) je
  postavitev v eni koloni.

## v3.24.0 — 30. 11. 2026

**Stopnice in klop sta postala prava sistema delavnice** — z izračunom materiala,
razrezno listo, pritrdili in lastno risbo. Do zdaj ju je bilo mogoče le narisati
kot skico, ne pa izračunati.

### Stopnice (`wsStairsModel`)
- Vhodi: **širina** stopnic, **število stopnic**, **višina stopnice** (17 cm) in **gaz** (30 cm);
  privzeto 100 cm / 5 / 17 / 30.
- Na stopnico gre `ceil(gaz ÷ 150)` desk (privzeto 2 × 150 mm = 300 mm), deske so prek
  celotne širine; **2 nosilca 40×60** dolžine `√(višina² + globina²) + 12 cm`.
- **Ročaj** WoodCore 92×45 (dolžina poševnine + 30 cm), vijaki V5 na 50 cm.
- Pritrdila: **V4** inox 4,5×40 (2 na desko, od spodaj v nosilec), **V3** turbo 6,7×80
  (2 na nosilec v tla), **V5** ročaj.
- Opozorila: višina > 18 cm, gaz < 26 cm, skupna višina > 3 m (potrebna podesta).
- Risba: **pogled s strani** (stopniščna linija z debelino deske 25 mm, poševni nosilec,
  ročaj s stebrički, kote 850 / 1500 / 17-30) + **čelni pogled** (širina, 2 nosilca po 6 cm od roba).

### Klop (`wsBenchModel`)
- Vhodi: **dolžina**, **višina sedišča** (45 cm), **globina sedišča** (45 cm), **naslon** (28 cm; 0 = brez).
- Sedišče `ceil(globina ÷ 150)` desk (privzeto 3), naslon `ceil(naslon ÷ 150)` desk (2);
  noge 40×60 (2, pri ≥ 250 cm 3) + 2 prečki.
- Pritrdila: **V1** spona med deskami, **V4** vijak 4,5×40 skozi desko v nogo (luknja +1 mm).
- Risba: **profil** (višina sedišča, globina, naslon, noga, V1/V4) + **pogled spredaj** (dolžina, noge).

### Skupno
- Oba sistema sta v urejevalniku načrtov in v katalogu šablon skice (šabloni »Stopnice 5 stopnic«
  in »Klop 2 m« zdaj nastavita pravi sistem).
- Detajl A ima svoji različici (»deska stopnice × nosilec«, »sedišče × noga«), prerez pa oznake
  »nosilec 40×60« oz. »noga 40×60«.

## v3.23.1 — 30. 11. 2026

Popravek šablon ograje: **stebri so zdaj enakomerno razporejeni**, polje nikoli ni
daljše od 130 cm (prej je zadnje polje ostalo kot ostanek — npr. 130 + 20 cm).
- Ograja 8 m: 8 stebrov na 114 cm (prej 130 cm + ostanek).
- Ograja z lomom 90°: enako po obeh krakih; opomba navaja oba razmika.
- Opomba s terena dobi **dejanski** razmik, ne več okrogle vrednosti.
- Test preveri enakomernost razmikov in mejo 130 cm.

## v3.23.0 — 30. 11. 2026

**Katalog šablon v skici s terena** — monter ne začne več s praznim listom: izbere
šablono in ima v enem kliku obris, deske, stebre, kote in opombo s pravili.

### Devet šablon (`SK_TEMPLATES`)
| Šablona | Kaj vstavi | Kaj prinese s seboj |
|---|---|---|
| Terasa 4 × 3 m | obris 400 × 300, 20 desk | koti, reža 6 mm ob zidu, padec 1 cm/m |
| Terasa 6 × 4 m (z spojem) | obris 600 × 400, dve polji desk | dolžinski spoj, alu cev +3 cm |
| Ograja 8 m ravna | linija 800, stebri na 130 cm | kot 800, ročaj na 50 cm, V4 / V7 |
| Ograja z lomom 90° | dve liniji 600 + 400, vogalni steber | 1 mm reža v kotu, stebri ≤ 130 cm |
| Stopnice 5 stopnic | 5 stopnic, tla | 17 / 30 cm, V1 na vsakem nosilcu |
| Klop 2 m | sedišče 200 × 45, naslon, noge | 3 deske 150×25, reža 5 mm |
| Fasada z odprtino | stena 600 × 300 + okno, morale | morale na 75 cm, klip V6, odštej odprtino |
| Napušč / pergola | strop 500 × 300, nosilci | nosilci na 40 cm, kapnica |
| Prazna mreža | — | za posebne primere |

### Kako deluje
- Trak **»Šablona:«** nad risalnim listom — 9 velikih gumbov (46 px, na telefonu 56 px),
  berljivih tudi z rokavicami; vsak gumb ima namig »kaj prinese«.
- Ob kliku se **merilo samodejno prilega listu** (30–100 px/m), obris se centrira.
- Šablona napolni **naziv, sistem in opombo s terena** s pravili (npr. »reža 6 mm ob zidu,
  padec ≥ 1 cm/m, V1 na vsakem križišču«), da pisarna dobi iste številke kot monter.
- Deske so v šabloni narisane kot tanek vzorec (20–27 črt), da tloris ostane berljiv;
  povzetek takoj pokaže »Deske 20 · skupaj 8000 cm«.
- Če je na listu že kaj narisanega, aplikacija pred zamenjavo vpraša.

## v3.22.0 — 30. 11. 2026

Register profilov usklajen s programom Roksal in **sloj pritrdil na delavniški risbi**:
monter na A4 listu vidi, *kje* je vijak, *kakšen* vijak, *na koliko* in *s katerim svedrom*.

### Register profilov (usklajeno s cenikom roksal.com)
- Deska **150×25** (palica 4000 mm) namesto 140×25 — koda **D150**.
- **Podložna letev 40×30** (2200 mm) namesto »nosilec 50×30 / 6000 mm« — koda **P40**.
- **Zaključna letev 45×55** (4000 mm) namesto »letva 60×25« — koda **Z45**.
- **Turbo vijak za beton 6,7×80** namesto »vijak 5×60 + sidro« — koda **T67**.
- Novi profili v registru: **RM67** romb 67×26, **PL128** 128×16,5, **PL100** 100×12,
  **PL57** 57×32, **KB80** kubo 80×42, **R92** ročaj 92×45, **ML46** macesnova morala 40×60,
  **LK** L-kotnik, **KL** fasadni klip.
- Širina deske se pripne na širino, ki jo profil res ima na zalogi (57/67/90/100/128/150);
  shranjena dela s 140 mm se same preračunajo na 150 mm.

### Sloj pritrdil na risbi (V1 … V7)
- **Pravila pritrditve** (`WS_FXL`): vsaka koda ima opis, mesto, razmak in sveder.
  - V1 spona + inox vijak 3,9×32 — stik deska × podložna letev, na vsakem križišču
  - V2 inox vijak 4,2×25 — zaključna letev, na 30 cm
  - V3 turbo vijak 6,7×80 — podložna letev → beton, na vsakem stiku letve
  - V4 inox vijak 4,5×40 — deska → steber (vidno), vsak steber, 3 cm od roba
  - V5 inox vijak 4,2×25 — ročaj → nosilna cev, na 50 cm
  - V6 fasadni klip + vijak — deska → morala, na vsaki morali
  - V7 L-kotnik + kniping vijak — steber → romb (skrito), levo in desno
- **Simboli na risbi**: krog = spona/klip, krog s križem = vijak, trikotnik = turbo sidro,
  kvadrat = kotnik. Gostota simbolov je omejena (~130 na risbo), da ostane list berljiv.
- **Tabela »PRITRDILA — KJE IN KAKO«** v opombah lista: koda, opis, razmak, količina.
- **DETAJL A** ob prerezu: povečan stik (deska × letev, steber × deska, deska × morala)
  z oznako vijaka in odmikom od roba reza.
- Količine pritrdil se računajo iz geometrije (`model.fx`) in se ujemajo z razrezno listo;
  razrezna lista ima nov stolpec **»Na risbi«** s kodo V1 … V7.
- Ograja z rombom (67 mm) samodejno preklopi na skrito vijačenje (alu cev + L-kotniki);
  fasada dobi morale 40×60 namesto »profila 40«.

## v3.21.0 — 30. 11. 2026

Izboljšane tehnične risbe in meritveni listi — več kotov, jasnejše oznake in
shema »kako meriti«, da se mere na terenu ne zamenjajo.

### Delavniška risba (A4)
- **Kotna veriga razmikov nosilcev** pod tlorisom: črtice na vsakem nosilcu,
  mera 400 mm na polju (ko je polje preozko, ena skupna oznaka »razmik × n polj«).
  Doslej je bila kotirana le skupna dolžina, razmik pa le v opombah.
- **Nosilci so zdaj vidni čez deske** (prej so bili narisani pod njimi in so v
  tisku izginili) — črtkana oranžna črta z oznako N1 … N16.
- **Izvodi (leader črte)** od oznak do detajla: deska, nosilec, reža, ostanek.
  Prej so oznake lebdele ob risbi brez povezave.
- **Ostanek globine** (npr. 90 mm pri 4000 mm) je šrafiran in označen — delavnica
  vidi, koliko je treba obrezati ali zapreti z zaključno desko.
- **Merilna palica** (0 – 0,5 – 1 m) v merilu risbe + v glavi lista opomba
  »Mere v mm · tloris shematski«.
- **Prerez sestave v pravih razmerjih**: debeline 25 mm (deska), 30 mm (nosilec),
  40 mm (ležalnik) s kotno verigo in skupno višino sestave (npr. »višina sestave
  95 mm · razmik nosilcev 40 cm«), tla s šrafuro in ležalnik kot trapez.
- **Pogled fasade/pregrade**: kotna veriga razmika profilov (600 mm) in izvoda za
  desko in profil.
- **Naslovni blok**: vrstice so zgostene, žig veljavnosti (»Izdano · R1« oz.
  »NI IZDANO · R1 — preveri v pisarni«) ima svojo vrstico in se ne prekriva več
  z vrstico »Izdaja«.

### Meritveni listi (terenski A4)
- **Shema »Kako meriti«** pri vsakem listu (ograja, terasa, fasada): mala risba
  pokaže, katera mera je dolžina, katera globina/višina, kje so nosilci oz.
  profili, kako je z režo ob zidu in kje se meri odprtina.
- **Nova vrstica »Diagonali (cm) — preveri pravokotnost«** na vseh treh listih
  (obe diagonali se morata ujemati do ±1 cm).
- Pod mrežo skice je zapisano merilo: pri 1:50 je 1 kvadratek = 25 cm
  (debela črta 1 m), list pokrije 4,2 × 3,8 m.

### Skica s terena
- **Merilna palica je del risbe** (SVG, natis, izvoz) — prej je bila le na
  zaslonu, zato na papirju ni bilo razmerja. Ob njej piše »mere v cm · mreža X cm«.
- V glavi natisa je poleg sistema tudi **naročilo/projekt**.

### Preverjeno
- nov preizkus `tests/risba-oznake.test.js`: kote razmikov, izvode, prerez z
  debelinami, naslovni blok, shema meritvenega lista.
- `tests/demo-vloge.test.js` (rok 20/20, nina 20/20, petra 10/10, igor 10/10),
  `smoke-test.js` — brez napak; `scripts/pg-smoke.js` na Postgresu 83 ✔ / 0 ✘.

---

## v3.20.2 — 30. 11. 2026

### Spremenjeno
- **Vračila materiala lahko knjiži tudi računovodstvo.** Knjiženje vračila v zalogo
  (`POST /api/material_returns/:id/book`) je doslej dovolilo le pisarni
  (admin, prodaja), čeprav računovodstvo vračila vidi in mu plošča kaže kartico
  »Vračila za knjiženje« — klik je končal pri sporočilu »Knjiženje opravi pisarna«.
  Zdaj knjiži **pisarna ali računovodstvo**; brisanje in popravki ostanejo pisarni,
  monter še vedno ne knjiži.
  - `NARROW.material_returns.update = ['admin', 'prodaja', 'racunovodja']`
    (strežnik in odraz v odjemalcu).
  - Gumb »Knjiži« na strani Skladišče se zdaj odloča po pravici na vračilih
    (`material_returns.update`), ne po pravici na zalogi — računovodstvo ga zato
    vidi, monter pa ne.
  - Knjiženje ostane ena transakcija z zaščito pred dvojnim klikom (409).

### Preverjeno
- nov preizkus `tests/vracila-knjizenje-vloge.test.js`: računovodstvo knjiži (200,
  zapiše `booked_at`/`booked_by`), ponovno knjiženje 409, monter 403,
  računovodstvo ne briše (403), pisarna počisti.
- `scripts/pg-smoke.js` na Postgresu: **83 ✔ / 0 ✘** (dodana oba primera).
- SQLite demo: `demo-vloge`, `activity-order`, `smoke-test.js` — brez napak.

---

## v3.20.1 — 30. 11. 2026

Popravek po preizkusu v3.20.0 na Postgresu (Neon). Izdaja ne prinaša novih
funkcij, le odpravo napake in uskladitev preizkusov z veljavnim pravilom
pošiljanja.

### Popravljeno
- **Uvodnik dejavnosti na plošči (Postgres).** Starejši vpisi v dnevnik
  dejavnosti nimajo datuma (`created_at` je NULL), v Postgresu pa NULL pri
  `ORDER BY created_at DESC` pride prvi. Plošča je zato trajno kazala stare
  vpise in nikoli novih (obvestila strankam, opomniki, knjiženja).
  - `logActivity()` zdaj zapiše čas tudi sam, ne le zanašajoč se na privzeto
    vrednost baze.
  - poizvedba plošče vrstice brez datuma postavi na konec
    (`CASE WHEN created_at IS NULL OR created_at = '' THEN 1 ELSE 0 END`),
    urejanje deluje enako v SQLite in Postgresu.
  - nov preizkus `tests/activity-order.test.js`: vpisi z datumom ne smejo
    slediti vpisom brez datuma in datirani vpisi so padajoče urejeni.

### Usklajeno (brez spremembe vedenja)
- Preizkus `scripts/pg-smoke.js` zdaj upošteva pravilo iz v3.20.0: datum
  obvestila in štetje opomnikov se zapišeta **samo ob resnični oddaji**
  (kanal `resend` ali `webhook`). V demo načinu se zabeleži poskus
  (»zabeleži poskus …«), zato sta `notified_at` in `reminder_count` prazna —
  to je namerno, ne napaka. Preizkus zato preverja obe veji.
- Preizkus knjiženja vračil uporablja pot `POST /material_returns/:id/book`
  (pisarna) in dodatno preveri, da računovodstvo ne knjiži (`403`).

### Preverjeno
- Postgres (Neon): `scripts/pg-smoke.js` **82 ✔ / 0 ✘** v demo načinu in
  **82 ✔ / 0 ✘** z nastavljenim `MAIL_WEBHOOK_URL` (kanal `webhook` →
  `poslano`, datum obvestila in štetje opomnika se zapišeta).
- SQLite demo: `tests/activity-order.test.js`, `tests/demo-vloge.test.js`
  (rok 20/20, nina 20/20, petra 10/10, igor 10/10), `smoke-test.js` — brez napak.

---

## v3.20.0 — 30. 11. 2026

**Tema:** utrjevanje poslovnih in terenskih postopkov. Ta izdaja zaokroži osemnajst
committov, ki so bili med 29. in 30. novembrom že v produkciji, a jih verzija v3.19.1 ni
zajela. Jedro: **transakcije in zaklepanja** tam, kjer sta doslej dve sočasni dejanji lahko
ustvarili dvojno številko ali dvojni prevzem, in **jasnejša sporočila** povsod, kjer je
uporabnik ugibal, kaj se je zgodilo.

### Varnost podatkov in sočasnost

* **Nove tabele in zaklepanja:** `quote_accept_lock`, `purchase_number_lock`,
  `purchase_number_counters`, `purchase_creation_requests`, `quote_acceptance_snapshots`,
  `purchase_receipts`, `stock_adjustments` (SQLite + Postgres, migracija
  `scripts/pg-migrate.js`; v produkcijski bazi preverjeno **30/30 tabel**).
* **Prevzem ponudbe je transakcija** — s snapshotom ponudbe ob prevzemu, da poznejša
  sprememba cen ne spremeni tega, kar je stranka potrdila.
* **Številčenje naročilnic** gre skozi števec z zaklepanjem — dve hkratni naročilnici ne
  moreta dobiti iste številke (`admission.js`, testi `purchase-concurrency`, `purchase-admission`).
* **Dostop po vlogah** je pokrit s testi (`access-scope`, `field-write-demo`): monter ne vidi
  cen, ne ustvarja ponudb in ne odpira tujih meritev.

### Ponudbe, obvestila, dnevni povzetek

* Status pošiljanja se posodobi **šele ob oddaji ponudniku** — ne ob odpiranju predogleda.
* Povezave v sporočilih so pravilne tudi pri urejenem besedilu (`message-links`).
* Izid pošiljanja dnevnega povzetka je izpisan nedvoumno (uspeh / napaka / napaka po
  prejšnjem uspehu) — test `delivery-state`, `digest-sending-ui`.
* Pisarniški dnevni pregled in ročno pošiljanje sta ločena, z jasnim statusom obvestil.

### Teren (monter)

* **Naslednji termin** je izpostavljen na monterjevem zaslonu (`day-priority-ui`).
* **Jasnost meritev:** kaj je izmerjeno, kaj je prevzeto iz fotografije in kaj manjka
  (`capture-ux`).
* **Brez lažne potrditve shranjevanja brez signala:** potrditev se prikaže šele, ko je vnos
  res v čakalni vrsti (`offline-storage`, `offline-clarity-ui`).
* Čakalna vrsta pove, koliko vnosov čaka in kateri so zavrženi.

### Delavnica in zaloga

* **Izdaja načrta** je jasneje ločena od preverjanja; opozorila za risbo in razrez so
  nedvoumna (`workshop-clarity`).
* **Mobilni pregled zaloge** je poenostavljen (manj stolpcev, večje tarče).
* **Zasedenost pri ustvarjanju naročilnic** je omejena in sporočena uporabniku.

### Prijava in transport

* Prijavni žetoni se prenašajo strožje (`auth-transport-ui`, `auth-config`).
* Preverjanje prijavnih zahtevkov je utrjeno, neveljavni zahtevki vrnejo jasno napako
  (`request-errors`, `auth-login`).

### Kakovost

* **CI (`.github/workflows/ci.yml`)**: sintaksa vseh datotek, zagon strežnika in health,
  Playwright, `e2e.js` in **45 regresijskih testov** — vsak push na `main`.
* `smoke-test.js` naloži vse skripte iz `index.html` in počaka na izris (ne na fiksni zamik).
* README posodobljen z navodili za uvedbo in opozorili.

**Opomba k verziji:** v3.19.1 je ostal brez taga; tag je bil dodan 30. 11. 2026 na commit
`8b0df50`. Ta izdaja (v3.20.0) je prva po njem in opisuje vseh 18 committov.

## v3.19.1 — 29. 11. 2026

**Tema:** popravek zaslona »brez povezave« in posodobitev testov.

* **Popravek (teren):** ob zagonu brez signala se je zaslon »Ni povezave s pisarno«
  lahko izrisal, še preden se je naložila čakalna vrsta (`offline-queue.js`) — čip
  s številom čakajočih vnosov je ostal prazen. Zdaj aplikacija počaka na `OQ`
  in število vnosov vedno prikaže.
* **Testi:** `smoke-test.js` posodobljen za novejšo postavitev aplikacije — naloži
  vse skripte iz `index.html` (ne le `app.js`) in počaka na izris prijave,
  namesto fiksnih 400 ms. Odpravljene podvojene deklaracije skript v jsdom.

---

## v3.19.0 — 29. 11. 2026

**Tema:** meritve z toleranco, register odrezkov in primerjava dolžin zaloge — 4. in zadnja
faza izboljšav za monterja in delavnico (meritve · razrezi · vijaki).

### Primerjava dolžin zaloge (največji učinek)

* Za glavni profil se ob vsakem razrezu preizkusijo **2200 / 3000 / 4000 / 5800 mm** in
  pokažejo palice, odpadek, vrednost odpadka in **nabava palic v €**. Primer (terasa 6 × 4 m):
  | Zaloga | Palic | Odpadek |
  |---|---|---|
  | 2200 mm | 97 | 17,6 % |
  | **3000 mm** | **70** | **12,4 %** |
  | 4000 mm | 70 | 27,6 % |
  | 5800 mm | 70 | 44,8 % |
* Tabela je na **listi razreza**, povzetek v **izračunu v živo** (»Zaloga: 3000 mm — najboljša
  izbira«). Odločitev o nabavi dolžine tako temelji na številu, ne na občutku.
* Ker so kosi pri fasadi 4000 mm iz zaloge 3000 mm, razrez pokaže **33 % odpadka** in
  **214 m odrezkov** — to je zdaj vidno in merljivo, ne skrito.

### Register odrezkov (novo)

* Nova tabela **`offcuts`** (SQLite + Postgres, migracija `scripts/pg-migrate.js`).
* V risbi je gumb **Odrezki**: seznam po profilih (koda, dolžina, kos, lokacija, načrt) in
  **»Shrani odrezke tega razreza«** — vsak ostanek ≥ 400 mm se registrira z eno potezo
  (pri demo terasi 16 odrezkov = 32 m = 198 €).
* Pravilo: ostanek **< 400 mm gre v odpad**, ≥ 400 mm je zaloga in se porabi pred novo palico.
* Izračun v živo pokaže, koliko odrezkov je v registru (»16 × · 32.000 mm · 198 €«), z oznako,
  če so drugega profila.

### Meritve in tolerance

* Glava liste razreza izpiše **vir meritve**: `kontrolna mera ±0,4 % · preverjeno 12. 11. 2026`
  ali `brez kontrolne mere — pred razrezom preveri glavne mere z laserjem (±2 mm)`.
  (Raziskava: laser ±1–2 mm, telefon/AR ±2–5 cm — zato je razlika med meritvama pomembna.)
* Če načrt ni vezan na izmero, to na listi piše izrecno.

### Zaključek serije

S tem so zaključene vse štiri faze iz `PREDLOGI-MONTER-v3.16.md`:
**v3.16** kerf in best-fit, **v3.17** vijaki in sponke, **v3.18** checklist z mejami,
**v3.19** zaloga in odrezki. Skupni učinki na demo podatkih: sponke 39,4 → 20,2 kos/m²
(≈ −220 € na objoku), kos, ki se ni dal odrezati, ni več mogoč, 214 m odrezkov je
evidentiranih namesto v smeteh, in vrednost izven meje blokira prevzem.

## v3.18.0 — 29. 11. 2026

**Tema:** terenski checklist s številkami — 3. faza izboljšav za monterja in delavnico.
Checklista montaže je bila do zdaj **10 besednih kljukic** (»razmik po risbi«, »vijačenje po
predpisu«). Nobena ni imela vrednosti ne meje, zato se je dalo »potrditi« tudi 200 cm razmik
stebrov pri profilu, ki dovoli 145 cm. Zdaj ima checklista **12 točk, od tega 5 meritev z
mejo**, in **vrednost izven meje blokira korak 7** v tehničnem paketu.

### Kontrolne točke z mejami

| Točka | Enota | Meja | Vir |
|---|---|---|---|
| Razmik stebrov (ograja) | cm | ≤ 145 / 133 / 110 (po profilu) | roksal.com |
| Razmik nosilcev (terasa) | cm | ≤ 40 | roksal.com |
| Reža med deskami | mm | 5–6 (terasa), 5–30 (ograja) | navodila |
| Odmik od tal / zidu | mm | ≥ 30 | roksal.com |
| Vijak od roba deske | mm | ≤ 150 | roksal.com |
| Temperatura ob montaži | °C | −20…40 | → rezerva za raztezek |
| + 7 kljukic | — | podlaga, podkonstrukcija, luknje/vijaki, smer desk, letve, varnost, predaja | — |

* Profil in sistem se **ne ugibata**: bereta se iz risbe projekta in izbire v kalkulatorju
  Montaža (`fpProfileFor`), zato so meje vedno za pravi profil.
* **Vrednost izven meje = rdeča vrstica** v evidenci montaže, rdeč zapis na A4 in **blokiran
  korak 7** (»Tu se ustavi: 7. Montaža — Razmik stebrov: 200 cm (dovoljeno 1–145 cm)«).
* **Manjkajoča točka ni blokada** — delo v teku je opozorilo, blokira le izmerjena vrednost
  izven meje (da ne blokiramo vsake evidence, ki še ni izpolnjena).
* **Temperatura ob montaži** se zapiše na terenu; iz nje se po tabeli iz Montaže izračuna
  rezerva za raztezek (`fpReserve`).
* Evidence **pred v3.18** (brez meritev) se prikažejo kot »evidenca pred v3.18 — meritve
  manjkajo« (opozorilo), ne kot napaka — stari zapisi se ne pokvarijo.
* Zaključek montaže ob izven-mejni vrednosti zahteva **izrecno potrditev** z razlogom v opombah.

### Povezava s tehničnim paketom

* **Korak 6 (Naročilnica / razrez)** ima novo kontrolo **»razrez brez napak«** — če ima
  razrez rdeče opozorilo (nerabni odpad > 18 %, spone izven 20–22 kos/m², kos = zaloga),
  korak blokira.
* Banner v kartici zdaj pokaže **pravi razlog** blokade (prej prvo ne-ok kljukico, ki ni bila
  vzrok).

---

## v3.17.0 — 29. 11. 2026

**Tema:** vijaki in pritrdila — 2. faza izboljšav za monterja in delavnico.
Do zdaj je bila v razrezu **ena sama vrstica »Vijak inox 5×50«** za vse detajle, količina
sponk pa je bila izračunana z napačno formulo. Zdaj ima vsak detajl svoj vijak, svoj sveder
in svoje mesto, sponke pa se ujemajo s predpisom proizvajalca **20–22 kos/m²**.

### Popravki, ki spremenijo količine

* **Terasa — nosilci so bili vzporedni z deskami.** Razmik nosilcev se je računal po globini
  in risal po dolžini, zato je bilo nosilcev premalo in sponk preveč. Nosilci so zdaj **prečni
  na deske** (razmik teče po dolžini), dolžina nosilca je globina terase.
* **Sponke po geometriji** — `(vrst − 1) × nosilcev + 2 na vrsto`, enako kot v kalkulatorju
  Montaža (`montaza.js:141–142`). Terasa 6 × 4 m: **972 → 485 sponk** (39,4 → **20,2 kos/m²**),
  pri 0,45 €/kos približno **−220 €** materiala na enem objoku. Sanity opozorilo za spone
  izven 20–22 kos/m² ostaja kot kontrola.
* **4 ločeni vijaki namesto enega:**
  | Koda | Vijak | Kje | Sveder |
  |---|---|---|---|
  | **V39** | inox A2 3,9×32 | skrit spoj pri rombu (skozi alu cev) | 3,2 mm + luknja 4,2–4,5 mm |
  | **V50** | inox A2 5,0×50 | vidno vijačenje (polna deska, fasada) | 6,0 mm, ≥ 150 mm od roba |
  | **V42** | inox A2 4,2×25 | ročaj in zaključne letve, **na 50 cm** | 5,0 mm |
  | **VS60** | inox A2 5×60 + sidro | podkonstrukcija / sidranje | 8,0 mm |
* **Ročaj se vijači po pravilu 50 cm** (`ceil(dolžina / 500) + 1` na kos) — prej se v delavnici
  ni štel posebej.
* **Svedri kot potrošni material** v količinah in v ceni: 1 sveder ≈ **70 vrtin**
  (3,2 / 4,2 / 5,0 / 6,0 mm), izpeljano iz števila vijakov.
* **3 % rezerve** na drobni material (izguba, padci) — ena konstanta `WS_FIX.reserve`.
* Vsa pravila pritrdil so na enem mestu (`WS_FIX`, `WS_FIXINFO`) — preverljiva in prilagodljiva.

### Kje monter to vidi

* **Lista razreza** ima novo tabelo **PRITRDILA**: koda, količina, *kje gre* in *s katerim
  svedrom*, plus vrstice svedrov.
* **Izračun v živo** v delavnici: vrstica `Pritrdila · SP 485 · V39 485 · svedri 2`.
* **Terenski paket (A4)** ima nov pas **PRITRDILA** nad podpisi: romb 3,2 → 4,2–4,5; vidno
  5,0×50 s svedrom 6,0 in ≥ 150 mm od roba; ročaj na 50 cm; sponke 20–22 kos/m², reža 5–6 mm.

### Znano / naslednje faze

* Faza 3 (v3.18): terenski checklist s številkami in mejami po profilu (razmik stebrov,
  reža, odmik od tal, temperatura → raztezek).
* Faza 4 (v3.19): tolerance meritev (`±2 mm` laser / `±3 cm` telefon), register odrezkov,
  primerjava dolžin zaloge (3000 mm pri fasadi 4000 mm je vzrok za 33 % odpadka).

## v3.16.1 — 29. 11. 2026

**Popravek:** kartica v delavnici je kazala `nerabno 0 %`, tudi ko je bil nerabni odpad
visok — manjkal je agregat `scrapPct` v `wsCompute`, zato je opozorilo padlo nazaj na
skupni odpadek. Zdaj kartica, izračun v živo in lista razreza kažejo isto število.
Brez sprememb v izračunu razreza (število palic in kode kosov ostajajo enaki).

## v3.16.0 — 29. 11. 2026

**Tema:** razrez po pravilih žage — 1. faza izboljšav za monterja in delavnico
(meritve · razrezi · vijaki). Razrezna lista prej ni poznala **debeline lista** in je
dopuščala kos, ki se prilega palici »točno do konca« — v delavnici je bil tak kos 3 mm
prekratek. Zdaj se kerf odšteje, palice se polnijo z **best-fit** logiko, vsak kos dobi
**kodo (K-xx)** in **nalepko**, odpadek pa je ločen na **nerabnega** in **odrezke**.

### Nove zmogljivosti

* **Debelina lista (kerf) 3,2 mm** se odšteje pri vsakem rezu. Prvi kos v palici se meri od
  konca palice (brez reza), vsak naslednji terja rez — zato 3 × 1000 mm **ne gre več** v
  palico 3000 mm (prej je »šlo«).
* **Best-fit decreasing** namesto »prvi ustreza«: kos gre v palico z najmanjšim preostankom,
  ki še ustreza. Število palic se pri demo načrtih ne poveča, izraba je enakomerna.
* **Odpadek v % in €** — v kartici delavnice in v izračunu v živo: `odpad 33 % · nerabno 0 %`.
  Ločeno se vodita **nerabni odpad** (ostanek < 400 mm, izguba) in **odrezki** (ostanek ≥ 400 mm,
  uporabna zaloga) — pri fasadi Hotela Ribno je to 214 m odrezkov v vrednosti 2.717 €.
* **Lista razreza + nalepke (A4)** — nov gumb v risbi: ena vrstica = ena palica, rezi po vrsti
  z kodami, izraba v %, ostanek (odrezek označen), opozorila razreza; **druga stran = nalepke**
  (3 × 9 na stran), vsaka z **kodo, dolžino, profilom, načrtom in revizijo**.
* **Sanity opozorila razreza** (`wsSanity`): nerabni odpad nad 12 %, palica brez rezerve
  (< 20 mm), kosi razdeljeni zaradi dolžine, palice porabljene do konca (kos = zaloga),
  **sponke izven 20–22 kos/m²** in reža med deskami izven 5–6 mm. Opozorila so tudi na listi
  razreza in v CSV-ju.
* **CSV razreza** ima nove stolpce: kode kosov, kerf, odrezki, odpad v €.

### Popravki

* Kos, daljši od palice, se deli na `ceil(kos / zaloga)` delov — prej je lahko nastal kos
  enak dolžini palice z **negativnim odpadkom** (−0,1 %), kar je bilo fizično nemogoče.
* Odpadek se ne more več prikazati kot negativno število.

### Znano / naslednje faze

* Faza 2 (v3.17): vijaki po detajlih (4 SKU + svedri), popravljene količine sponk
  (demo terasa kaže 39 kos/m² proti predpisanim 20–22), kartica »vijak → kam« v terenskem paketu.
* Faza 3 (v3.18): terenski checklist s številkami in mejami po profilu.
* Faza 4 (v3.19): tolerance meritev, register odrezkov, primerjava dolžin zaloge
  (zaloga 3000 mm pri fasadi 4000 mm je vzrok za 33 % odpadka).

---

## v3.15.0 — 29. 11. 2026

**Tema:** tehnični paket objekta, 5. sklop — **potek objekta v osmih korakih**.
Ena kartica na naročilo pove, kje smo, kaj manjka in kaj je naslednje dejanje; rdeč korak
pomeni »tu se ustavi«. S tem je **celotna serija v3.13–v3.15 zaključena**.

### Nove zmogljivosti

* **Nova stran »Potek objektov«** (`#/potek`, v meniju pod Delavnico) — vsa odprta naročila
  v enem pogledu: ime in naslov, **traku osmih točk** (zeleno / oranžno / rdeče / sivo) in
  oznaka prvega koraka, ki ne štima. Zgoraj KPI: koliko korakov **blokira**, koliko je še
  nezačetih, koliko čaka preveritev in koliko je odprtih naročil.
* **Kartica osmih korakov** (klik na vrstico, gumb v vrstici Naročil, kartica na Moj dan) —
  vsak korak ima **kontrolo z razlago** in **natanko en gumb** za naslednje dejanje:
  1. **Izmera** (Nina/Rok) — izmera obstaja · kontrolna mera ±% · odseki označeni
  2. **Skica** (monter) — skica obstaja · elementi vneseni · pregledana v pisarni
  3. **Načrt** (pisarna) — načrt obstaja · sistem/višina/razmik/smer desk · izdan delavnici
  4. **Kosovnica** (pisarna) — količine iz razrezne liste · **ni dvojnega vnosa** (ponudbe
     vezane na risbo) · odpadek pod nadzorom
  5. **Ponudba** (prodaja) — ponudba · povezana na risbo · poslana · odgovor stranke
  6. **Naročilnica / razrez** (delavnica) — naročilnica · **povezana na revizijo risbe** · razrez
  7. **Montaža** (monter) — termin · **shema + QR pri monterju** · poročilo s fotografijami
  8. **Prevzem → garancija** (pisarna) — prevzem zaprt · garancijski list izdan
* **Moj dan (pisarna)** — nova kartica *„Tehnični paket — kje se ustavi“* s petimi najbolj
  kritičnimi objekti; monterju se ne prikazuje (njemu je namenjen njegov seznam terminov).
* Iz kartice je **en klik do tiskanja tehničnega paketa** (v3.14) — brez iskanja po menijih.

### Preizkus

* 9 odprtih naročil: 54 korakov še nezačetih, 13 čaka preveritev, KPI se ujema s seznamom.
* Ponudba PON-2026-041 postavljena na *zavrnjeno* → kartica takoj **rdeča**: *„Tu se ustavi:
  5. Ponudba“*, korak 5 označen **ustavi**, KPI **1 korakov blokira**; po vrnitvi v *sprejeto*
  se stanja vrnejo.
* Demo in vloge: 19/19 strani brez napak (rok, nina), 10/10 (petra, igor).

---

## v3.14.0 — 29. 11. 2026

**Tema:** tehnični paket objekta, 3. in 4. sklop — **revizije z razliko in zaklepom**
ter **tehnična mapa s QR kodo**. Izdana risba se ne more več tiho spremeniti; vsaka
sprememba ima razlog, razliko in obvestilo. Na papirju pa QR pove, ali list, ki ga ima
monter v roki, še velja.

### Nove zmogljivosti

* **Revizija z razliko (Sklop 3)** — ko se spremeni katera koli mera, odsek, sistem ali smer
  desk, aplikacija sama sestavi razliko: *„dolžina +80 cm · cena +140 € · stebri +1“*.
  Zapis gre v `rev_log` kot `{rev, at, by, note, changes, diff}` in se izpiše v opombah
  risbe ter v pogledu revizij (najnovejša **veljavno**, starejše **ne velja**).
* **Zaklep izdanega (Sklop 3)** — ko je načrt *izdan / v izdelavi / zaključen*, so mere v
  urejevalniku zaklenjene; odpre jih gumb **Nova revizija**, ki zahteva **razlog**. Pravilo
  velja tudi na strežniku: poskus spremembe mer brez dviga revizije vrne **409**, nova
  revizija brez razloga **400**. Ob prehodu v »izdan« strežnik zapiše `issued_at` (datum
  izdaje), nova revizija pa izdajo razveljavi — list mora biti izdan na novo.
* **Obvestila o risbah (Sklop 3)** — vsaka nova revizija in vsaka izdaja zapišeta obvestilo
  v **Obvestila** (kanal *interno*, prejemnika *delavnica + monter*, vrsti
  `risba_revizija` / `risba_izdana`) z besedilom razlike — isti kanal kot v3.11, brez novih
  mehanizmov, zato je vsako sporočilo sledljivo in ponovno posljivo.
* **Tehnični paket (Sklop 4)** — ena datoteka za papir: **naslovnica z indeksom**, meritveni
  list, delavniška risba, **kosovnica z razrezom**, **montažna shema** in — če je izdan —
  garancijski list. Vsaka stranica nosi nogo *projekt · objekt · revizija · datum · stran x/y*;
  mešana lega (A4 ležeče za risbe, pokončno za garancijo) je izvedena z imenovanimi stranmi.
  Gumb **Tehnični paket** je v Delavnici (v glavi in na risbi) in pri vsakem naročilu.
* **QR na papirju (Sklop 4)** — risba, kosovnica in shema dobijo QR, ki vodi na novo javno
  stran **`risba.html?t=…`**: na telefonu brez prijave pokaže **trenutno revizijo**,
  sodbo *»Ta risba je veljavna — R2, 29. 11. 2026«*, mere, odseke, razrez in opombe ter
  seznam revizij (starejše označene **ne velja**). Povezava je javna, brez osebnih podatkov,
  in je vezana na risbo (`drawings.public_token`), ne na naročilo.

### Podatkovni model

* `drawings` +`public_token TEXT DEFAULT ''`, +`issued_at TEXT DEFAULT ''`
  (SQLite in Postgres; migracija se izvede samodejno).

### Preizkus

* Izdan načrt R1 → sprememba dolžine brez revizije: **409**; z revizijo brez razloga:
  **400**; z razlogom: **R2**, `issued_at` počiščen, obvestilo *„dolžina +80 cm · cena +140 € ·
  stebri +1“* v Obvestilih; javna stran na telefonu: **R2 veljavno**, R1 **ne velja**.
* Tehnični paket za naročilo z 1 izmero in 3 načrti: **11 strani**, 11 nog s pravilnim
  številčenjem, 3 QR kode, tiskanje v en dokument z imenovanimi stranmi.
* Demo in vloge: 19/19 strani brez napak (rok, nina), 10/10 (petra, igor).

---

## v3.13.0 — 29. 11. 2026

**Tema:** tehnični paket objekta, 1. in 2. sklop — **odseki in obseg** ter
**kontrolna mera s tolerancami**. Lomljena (L/U) ograja se odslej meri, ceni in reže po
**odsekih**, ne po najdaljši stranici; vsaka izmera lahko nosi **preverjeno natančnost**,
ki potuje z risbo do delavnice.

### Nove zmogljivosti

* **Osnova količin (Sklop 1)** — v urejevalniku izmere je nov blok **„Količine ograje — kaj
  naj se šteje?“**: vsaka stranica orisa je svoj odsek (A, B, C …), izbirate pa med
  **po obsegu odsekov** (privzeto) in **po najdaljši stranici**. Število stebrov se šteje
  **po odsekih** (`Σ ceil(odsek / razmik) + 1`), vogal med odsekoma je **en skupni steber**.
  Izbira se shrani v izmeri (`length_basis`) in se upošteva povsod: v količinah za ponudbo,
  v meritvenem listu na terenu, v delavniški risbi in v razrezu.
* **Kontrolna mera in toleranca (Sklop 2)** — v izmeri označite odsek kot **kontrolno mero**
  in vpišete **izmerjeno dolžino na terenu**; aplikacija primerja terensko mero, mero iz
  fotografije in odstopanje v % ter pokaže sodbo: **≤1,5 % = v redu**, **≤3 % = preveri**,
  **>3 % = popravi oris**. Rezultat (`accuracy_pct`, `checked_at`) se shrani kot dokaz in se
  prikaže kot značka na seznamu izmer, v glavi delavniške risbe in na načrtu.
* **Delavnica po odsekih** — načrt lahko nosi **odseke** (`segments`); risba dobi
  **razviti pogled** (odseki drug ob drugem, sorazmerno z dolžino, označeni vogali), razrezna
  lista pa reže **čez vse odseke v enem teku z enakimi palicami** — ostanki enega odseka se
  porabijo v naslednjem. Revizija se dvigne tudi ob spremembi odsekov.
* **Varovalka pri izdaji** — če risba prehaja v *izdan/izdelava*, izmera pa **nima kontrolne
  mere**, aplikacija vpraša za potrditev („Meritev ni preverjena“) in dogodek ostane v revizijah.
* **Ponudba in količine** — postavke ograje se glasijo npr. *„WPC ograja DP57, 100 cm (m) ·
  odseki A 10 m + B 4 m + C 6 m + D 6 m + E 4 m + F 10 m“* s količino **po obsegu** (40 m)
  in številom stebrov po odsekih (37 kos); terasa in napušč dobita vrstici **robna deska /
  zaključni rob in obroba (m)**.

### Podatkovni model

* `measurements` +`length_basis TEXT DEFAULT 'obseg'`, +`accuracy_pct REAL DEFAULT 0`,
  +`checked_at TEXT DEFAULT ''`; `drawings` +`segments TEXT DEFAULT '[]'`.
  Migracija se izvede samodejno (SQLite in Postgres).

### Preizkus

* L-ograja 10 + 4 + 6 + 6 + 4 + 10 m: obseg **40,00 m**, **37 stebrov** po odsekih,
  ponudba **40 m × 132 €** (5.280 €) + 37 × 38 € + komplet 145 € + montaža 40 m × 45 €,
  razrez 40 m v enem teku; kontrola 82 cm teren / 83 cm foto = **0,6 % → v redu**.
* Demo in vloge: 19/19 strani brez napak (rok, nina), 10/10 (petra, igor).

---

## v3.12.0 — 29. 11. 2026

**Tema:** zanka se sklene. Ko pisarna prijavo reši, lahko **stranka sama oceni rešitev**
(1–5 zvezdic + komentar), pisarna pa si z enim klikom pripravi **dnevni povzetek** — kaj danes
čaka ekipo, v enem sporočilu.

### Nove zmogljivosti

* **Ocena stranke po rešitvi** — na javni strani prijave (`prijava.html?t=…`) se po statusu
  *rešena* oz. *zavrnjena* pokaže blok **„Kako smo rešili vašo prijavo?“**: 5 zvezdic, neobvezen
  komentar (do 800 znakov) in gumb **Pošlji oceno**. Po oddaji se prikaže zahvala z lastno oceno,
  datumom in besedilom. Ena ocena na prijavo — druga oddaja vrne **409**, ocena pred rešitvijo
  **409**, vrednost zunaj 1–5 **400**, neveljaven žeton **404**.
* **Ocena v pisarni** — na seznamu prijav pod statusom zvezdice z oceno; v podrobnostih blok
  **Ocena stranke** (zvezdice, ocena, komentar, datum); v KPI vrstici kartica **Ocena strank**
  (povprečje + število ocen + koliko jih je 4–5).
* **Dnevni povzetek** — nova kartica na nadzorni plošči: ponudbe brez odgovora, odprte prijave,
  vračila za knjiženje, zapadli računi, sporočila s terena, današnji termini in povprečna ocena.
  Gumb **Pošlji** pripravi e-poštno sporočilo (prejemnik privzeto prijavljeni uporabnik),
  pošlje skozi isti kanal kot ostala obvestila in ga zabeleži v **Obvestila** (vrsta
  *dnevni_povzetek*). Brez poštnega ključa se sporočilo pripravi in zabeleži (demo) ter ga je
  mogoče **kopirati**.

### API

* `POST /api/public/claim/:token/rate` `{ rating: 1–5, text? }` → `201 { ok, rating, rated_at, text }`.
* `GET /api/digest` (admin, prodaja, računovodstvo) — števci + današnji termini + ocene.
* `POST /api/digest/send` `{ recipient }` (admin, prodaja) → `201 { ok, recipient, subject, body, delivered, digest }`.

### Podatki

* `warranty_claims` dobi `rating`, `rating_text`, `rated_at` (SQLite + PostgreSQL migracija).
  Polja nastavlja **samo javna stran s ključem povezave** — urejanje prijave v pisarni jih
  (tako kot `notify_token`) ne prepiše.

### Demo

* Dve ocenjeni prijavi (5/5 in 3/5) in ena rešena brez ocene, da je na javni strani videti oba
  stanja; demo zaledje pozna `/digest`, `/digest/send` in ocenjevanje.

---

## v3.11.0 — 29. 11. 2026

**Tema:** nobeno sporočilo ne izgine. Nova stran **Obvestila** pokaže, kaj je stranka prejela in
kaj je treba poslati znova; **ponudbe brez odgovora** dobijo opomnik z istim tokom kot prijave.

### Nove zmogljivosti

* **Obvestila** (`#/obvestila`) — vsa poslana sporočila (ponudbe, opomniki, garancijske prijave,
  termini) s prejemnikom, zadevo, celotnim besedilom in statusom *poslano / zabeleženo / napaka*.
  Iskanje, filtri po statusu in vrsti, števci. Iz podrobnosti: **Kopiraj besedilo** in
  **Pošlji znova** — sporočilo gre ponovno skozi isti kanal, zabeleži se kdo in kdaj.
  Seznam obvestil zdaj vrne tudi ime stranke in naročila.
* **Ponudbe brez odgovora** — v seznamu ponudb stolpec **Odgovor** (*12 dni · brez opomnika*) in
  gumb **Pošlji opomnik**: pripravljeno besedilo z vrednostjo in veljavnostjo, javna povezava do
  ponudbe, kratko besedilo za SMS; zabeleži se `reminded_at` / `reminder_count`.
  Za sprejeto ali zavrnjeno ponudbo strežnik vrne **409**.
* **Nadzorna plošča** — kartica *S terena* dobi vrstico **Ponudbe brez odgovora** (7+ dni,
  najstarejša v dnevih); različice iste ponudbe (A/B/C) štejejo enkrat.
* `QUOTE_REMIND_DAYS` (privzeto 7) določa mejo »brez odgovora«.

### Podatki

* `quotes` dobi `reminded_at` in `reminder_count`; `quotes` tudi `sent_at` / `sent_to` v osnovni
  shemi (doslej le migracija).

## v3.10.1 — 29. 11. 2026

**Popravek postavitve.** Številka prijave (`GP-2026-001`) in GL- številka lista se v seznamu
garancijskih prijav ne lomita več v dve vrstici.

## v3.10.0 — 29. 11. 2026

**Tema:** prijava ne obtiči. Če stranka po tednu dni še ni dobila odgovora, pisarna to vidi in
v enem kliku pošlje opomnik. Zraven: pravo pošiljanje e-pošte (Resend) in kratko besedilo za SMS.

### Nove zmogljivosti

* **Opomnik stranki** — v prijavi gumb **Pošlji opomnik**: pripravljeno besedilo (»opominjamo vas
  na prijavo GP-… z dne …«), ista javna povezava. Opomnik se zabeleži (`reminded_at`, `reminder_count`)
  in vidi v pogledu prijave; za rešeno prijavo strežnik opomnik zavrne (409).
* **Prijave brez odgovora** — kartica **S terena** na nadzorni plošči dobi vrstico z opozorilom:
  koliko prijav je odprtih 7+ dni in koliko dni je najstarejša. V seznamu prijav piše
  »12 dni odprta · opomnik«.
* **Pošta prek Resend** — z `RESEND_API_KEY` (in neobveznim `MAIL_FROM`) gre e-pošta res v svet;
  brez ključa ostane `MAIL_WEBHOOK_URL` ali demo. `GET /api/mail/status` pove, kateri kanal je v uporabi.
* **Kopiraj za SMS** — ob pošiljanju se pripravi kratko besedilo (do 300 znakov) s povezavo za
  SMS/Viber; gumb **Kopiraj za SMS**.
* `CLAIM_REMIND_DAYS` (privzeto 7) določi, po kolikih dneh se prijava šteje za »brez odgovora«.

### Popravki

* Popravek prijave (status, rešitev) ne zbriše več javne povezave stranke — `notify_token`,
  `notified_at`, `reminded_at` in `reminder_count` so izvzeti iz polj, ki jih urejanje prepiše.

## v3.9.1 — 29. 11. 2026

**Popravki k v3.9.0.** Samostojna različica (datoteka brez strežnika) je ob zagonu javila napako
in se ni naložila; obvestilo stranki zdaj v samostojni različici pove, da povezava v celoti deluje
le na strežniku. Demo podatki so očiščeni (brez sledi preizkusov) in pripravljeni za predstavitev.

## v3.9.0 — 29. 11. 2026

**Tema:** stranka dobi svoj odgovor. Ko pisarna reši garancijsko prijavo, stranki pošlje
**obvestilo s povezavo** do javne strani prijave — brez prijave v aplikacijo. Zraven še:
kaj čaka na pisarno na enem mestu, predlog naročilnice iz nizke zaloge in analiza prijav.

### Nove zmogljivosti

* **Obvestilo stranki iz prijave** (`#/garancije` → prijava → **Obvesti stranko**): prejemnik
  (privzeto e-pošta stranke), zadeva in besedilo so pripravljeni; v besedilo se vstavi
  `[TU-BO-POVEZAVA]`, ki se ob pošiljanju zamenja z javno povezavo. Po pošiljanju se prikaže
  povezava za kopiranje, prijava dobi oznako **Stranka obveščena** (kdaj, komu).
  Obvestilo se zabeleži v `notifications` (kanal e-pošta, predloga `garancija`).
* **Javna stran prijave** `/prijava.html?t=žeton` — brez prijave: številka GP in GL, stranka,
  objekt, vrsta prijave, opis s fotografijami, potek (prejeto → v obdelavi → rešitev),
  odgovor Roksala in **Natisni / shrani PDF**. Deluje tudi na telefonu.
  Neveljaven ali neznan žeton vrne 404; žeton se ustvari ob prvem obvestilu.
* **Kartica »S terena«** na nadzorni plošči: vračila, ki čakajo na knjiženje, odprte in nove
  garancijske prijave ter sporočila monterjev — s povezavami na ustrezno stran.
* **Predlog naročilnice iz nizke zaloge** (Skladišče): kartica *Zaloga pod minimumom* s količinami
  do minimuma, ki jih lahko popraviš; en klik ustvari **osnutek naročilnice** in odpre Naročilnice.
* **Analiza prijav** (`#/garancije`): kje se prijave pojavljajo (po vrsti objekta) in
  povprečni čas do rešitve.

### Podatki

* `warranty_claims` dobi `notify_token` in `notified_at` (migracija se izvede sama, na Postgresu
  prek `scripts/pg-migrate.js`).
* Demo podatki: dve garancijski prijavi (ena v obdelavi, ena rešena) in vračilo materiala,
  ki čaka na knjiženje — da so kartice ob prvem odprtju polne.

## v3.8.1 — 29. 11. 2026

**Popravek postavitve.** Zapisnik o garancijski prijavi (A4) je imel preveliki okvir opisa in
rešitve ter podpisa previsoko — zdaj se višina okvirov prilagodi besedilu, podpisa sta pri dnu
lista in pod njima je opomba, da so veljavni pogoji na garancijskem listu.

## v3.8.0 — 29. 11. 2026

**Tema:** kar se zgubi med terenom in pisarno — ostanek materiala, ki ga monter pripelje nazaj,
in napake, ki jih stranka javi po prevzemu. Oboje ima zdaj številko, status in sled.

### Nove zmogljivosti

* **Vračilo materiala s terena** — v **Evidenci montaže** kartica *Ostanek materiala*: monter izbere
  material s seznama (ali vpiše svojega), doda količino/enoto in več vrstic; zapis gre v
  `material_returns` s statusom **za knjiženje** (deluje tudi brez signala).
  Na strani **Skladišče** kartica **Vračila s terena** z gumbom **Knjiži**: zaloga se poveča za vrnjeno
  količino, zapis dobi kdo/kdaj. Monter vračila ne more knjižiti sam (403).
* **Garancijske prijave** — nova stran `#/garancije`: prijava z **GL- številko** garancijskega lista,
  vrsto (material/montaža/drugo), opisom in do 4 fotografijami; **številka `GP-letnik-zaporedna`**
  se dodeli na strežniku. Števci (odprte/rešene/zavrnjene), filtri, iskanje, pogled prijave,
  **reševanje** (status + rešitev + kdo/kdaj, pisarna) in **A4 zapisnik** za stranko.
  Gumb **Prijavi napako** na strani *Garancijski list* odpre prijavo za isti objekt z GL- številko.
* **Fotografije izvedbe na garancijskem listu** — potrditveno polje *Priloži fotografije izvedbe (3. stran)*
  vzame do 6 fotografij iz najnovejše zaključene evidence (najprej »po«, nato »pred«); tisk da **3 strani A4**
  s podpisom prevzema. Brez fotografij v evidenci je polje onemogočeno z obrazložitvijo.

### Podatki in pravice

* Novi tabeli `material_returns` in `warranty_claims` (SQLite ob zagonu, PostgreSQL prek
  `scripts/pg-migrate.js`, pognano na Neonu — 22 tabel).
* `POLICY`/`NARROW` na strežniku in v odjemalcu: monter piše vračila in prijave, **pisarna** knjiži
  in rešuje. Monter vidi le vračila/prijave svojih objektov.
* `beforeCreate` sme biti asinhron (številčenje prijav bere bazo).

### Testi

* `tests/vracila-claims.test.js` (nov) — cel tok prek API-ja: vračilo → 403 za monterja → prijava s
  številko → 403 za reševanje → pisarna reši → knjiženje poveča zalogo → čiščenje za sabo.
* `tests/demo-vloge.test.js` — rok 19, nina 19, petra 10, igor 10 strani.
* `tests/garancija-content.test.js` — nespremenjeno (19 točk) + 3. stran preverjena v brskalniku.

---

## v3.7.0 — 29. 11. 2026

**Tema:** stranka ob prevzemu dobi papir, ki ga lahko obesi na oglasno desko — garancijski list
in navodila za vzdrževanje. Monter jih natisne s terena, ko podpiše prevzem.

### Nove zmogljivosti

* **Stran »Garancijski list«** (`public/garancija.js`, `#/garancija`) — v meniju za *Montažo*,
  dosegljiva tudi iz **Evidence montaže** (gumb »Garancijski list«) in z **Montaže** (gumb v glavi).
  Podatke potegne iz naročila (kupec, naslov), izdelek/odtenek/količino in ime kupca vpišeš sproti;
  obrazec se zapomni v telefonu (localStorage `roksal_garancija`) in deluje brez povezave.
* **1. stran — GARANCIJSKI LIST**: podatki o objektu in izdelku, številka lista `GL-letoprojekta`,
  poudarjenih **15 let garancije**, **5 pogojev**, pod katerimi garancija velja (padec **1 cm/m**,
  letve **30–35 cm**, reže **5–6 mm** / ob zidu **6 mm**, polaganje po navodilih, montaža nad **+5 °C**),
  stolpca **»Garancija krije«** in **»Garancija ne krije«**, kaj stranka prejme, reklamacijski kontakt,
  podpisa predaje in prevzema, opomba, kraj in datum.
* **2. stran — NAVODILA ZA VZDRŽEVANJE**: šest sklopov (čiščenje z vodo in visokotlačnim čistilcem,
  filci na pohištvu, praske in **brusni papir 40**, kamenčki na čevljih, zima in zmrzovanje,
  kaj ne uporabljati), **vzdrževanje skozi leto** (pomlad–zima), »česa ne delati«, »kdaj pokličite nas«,
  **QR koda** na uradna navodila WoodCore v PDF, kontakt in podpis prevzema navodil.
* **Tisk 2 strani A4** — oba lista v enem pojavnem oknu z `page-break-before`, kar da pri »Natisni / PDF«
  dvostranski dokument; preverjeno tudi kot PDF (2 strani).

### Povezave z obstoječim

* **Evidenca montaže** — v footerju evidence je nov gumb *Garancijski list* (odpre list za isto naročilo
  in prepiše ime podpisnika), prav tako v pogledu *Montaža zaključena* po zaključku montaže.
* **Montaža** — gumb *Garancijski list* v glavi strani.
* Meni (`NAV`, `NAV_ROLE` za monterja), `ROUTE_VIEWS`, `CRUMBS`, `?v=43`, vključitev v enotno datoteko
  (`build-standalone.js`, `renderGarancija`), `APP_VERSION = v3.7`.

### Testi

* `tests/garancija-content.test.js` — oba lista se sestavita brez brskalnika; 19 vsebinskih točk
  (15 let, 1 cm/m, 5–6 mm, +5 °C, granulacija 40, QR, GL-številka, podpisnik …).
* `tests/demo-vloge.test.js` — seznami strani: rok 18, nina 18, petra 10, igor 9 (nova stran pri obeh,
  ki delata s strankami, in pri monterju).
* Playwright: izbira naročila iz povezave, vnos na list, tisk (2 SVG v pojavnem oknu, PDF 2 strani),
  mobilni pogled 414 px, gumb v evidenci montaže — **brez napak v konzoli**.

---

## v3.6.0 — 29. 11. 2026

**Tema:** monter dobi na telefon priročnik za objekt — ali sme začeti, koliko materiala in kaj pri tej meri velja.

### Nove zmogljivosti

* **Stran »Montaža«** (`public/montaza.js`, `#/montaza`) — v meniju monterja za *Meritvenimi listi*,
  na »Moj dan« med hitrimi gumbi. Deluje tudi brez povezave.
* **Pogoji pred začetkom** — temperatura (pod **+5 °C** montaža ni dovoljena), padec (**≥ 1 cm/m**),
  podlaga (beton **≥ 6 cm**, gramoz, ravna plošča), skladiščenje, reža med deskami **5–6 mm**,
  letve **30–35 cm**, zaključna letev ob zidu. Rezultat: »Pogoji so izpolnjeni« ali seznam, kaj manjka.
* **Izračun terase** — deske, letve 2,2 m, distančniki, vijaki, zaključna letev in **rezerva za
  raztezek po tabeli iz navodil** glede na temperaturo ob montaži (−5 °C → 8 mm, 20 °C → 5 mm na 4 m).
  Opomniki: prečno na padec → rez **5°** in luknje **fi 4,2 mm**; dolžinski spoj → dve deski v nasprotni
  smeri in alu cev 3 cm daljša.
* **Izračun ograje** — stebri po profilih (ROMB-67 **145 cm**, POLNA-128 **110 cm**, DESKA-150 **133 cm**),
  število desk in ročaja; opomniki (alu cev obvezna, predvrtanje +1 mm, vijak 3 cm od roba reza pri spoju).
* **Fasada** — referenčne kartice: letve 4×6 na 70–80 cm, skupna debelina romba 7,1 cm, polna deska 100,
  Kubo alu cevi, pravilo »luknja večja od vijaka«.
* **Zapiši v evidenco** — pogoji in izračun se shranijo kot poročilo s terena (pisarna ga vidi);
  brez signala gre zapis v čakalno vrsto. **Natisni A4** — en list s pogoji, izračunom in podpisi.

### Popravki

* **Moj dan** je počasno nalaganje lahko prepisalo stran, na katero se je monter že premaknil
  (zdaj preveri, ali je še na svojem zaslonu).
* Raztezek in ostala pravila so prepisana iz uradnih navodil Roksala, ne iz splošnih izkušenj.

Podrobnosti: [`MONTAZA-v3.6.md`](MONTAZA-v3.6.md).

---

## v3.5.0 — 29. 11. 2026

**Tema:** aplikacija se preseli v oblak — ista koda, ista gesla, iste strani.

### Nove zmogljivosti

* **PostgreSQL (Neon)** — `store.js` izbere bazo glede na `DATABASE_URL`: v oblaku PostgreSQL,
  na računalniku v pisarni SQLite. `db-pg.js` prevaja poizvedbe (`?` → `$1`, `LIKE` → `ILIKE`,
  `date('now')`/`strftime` → ISO datumi, `MAX(0,…)` → `GREATEST`, `INSERT … RETURNING id`),
  `db-sqlite-async.js` pa ohrani staro pot.
* **Vercel** — `api/index.js` + `vercel.json`: statične datoteke iz `public/`, `/api/*` v funkcijo,
  regija fra1. Celotno zdravje: `/api/health` odgovori `{ ok: true, db: true }`.
* **Prenos podatkov** — `pg-schema.sql` (20 tabel) in `scripts/pg-import.js` (192 vrstic iz
  pisarniške baze v oblak).
* **Preizkus celotne poti v oblaku** — `scripts/pg-smoke.js`: 36 preizkusov (prijave in pravice,
  18 seznamov, iskanje, stranke, sporočilo s terena, štoparica, zaloga, plačilo računa,
  javna ponudba brez prijave, monter brez pravic).

### Spremembe

* `server.js`: dostopi do baze so asinhroni, skupni lovilec napak (napaka v eni poti ne podre
  strežnika), poizvedbe nadzorne plošče tečejo vzporedno.
* `package.json`: `pg`, `better-sqlite3` med neobvezne odvisnosti (v oblaku se ne namešča),
  `engines.node = 22.x`.
* Dokumentacija: [`NEON-VERCEL.md`](NEON-VERCEL.md).

---

## v3.4.0 — 29. 11. 2026

**Tema:** brez signala se nič ne izgubi — vnos gre v telefon in se pošlje sam.

### Nove zmogljivosti

* **Čakalna vrsta (outbox)** — `public/offline-queue.js`: sporočilo s terena in evidenca montaže se ob
  izgubi povezave shranita v **IndexedDB** in se samodejno pošljeta, ko se povezava vrne (tudi po zaprtju
  aplikacije). Fotografija gre zraven.
* **Pregled čakalne vrste** — modal »Čakalna vrsta« (ikona ure v zgornji vrstici s števcem): kaj čaka,
  kdaj, kdo, gumb **Zavrzi** in **Pošlji zdaj**; zavrnjen vnos ostane z razlogom strežnika.
* **Vidna napoved** — rdeča vrstica »Ni povezave s pisarno · N vnosov v telefonu čaka …« z gumbom
  *Pošlji zdaj*; na »Moj dan« rumena vrstica z gumbom *Poglej*.
* **Zagon brez povezave** — namesto vgrajenih demo podatkov zaslon »Ni povezave s pisarno« s številom
  vnosov, ki čakajo, in gumbom *Poskusi znova* (prijava ostane).
* Slovenska dvojina pri štetju (»2 vnosa«, »Dve sporočili«).

### Spremembe

* `api()`: ob omrežni napaki v pravi seji vrne `{ queued: true }` za vnose, ki ne potrebujejo odgovora
  strežnika (`/field_messages` POST, `/field_reports` POST/PUT); ostali ohranijo pošteno opozorilo.
* Evidenca: zaključek brez signala pove, da termin in račun uredi pisarna, ko prejme vnos.
* Demo seja (»Vstopi brez strežnika«) je označena in ob osvežitvi ne pade v zaslon »brez povezave«.

### Preverjeno

* Brez signala: sporočilo + evidenca v vrsti → ponovni zagon → vrsta preživi → vrnitev signala →
  vrsta prazna, oba vnosa v pisarni; pisarna sporočilo vidi na nadzorni plošči.
* Zagon brez strežnika: zaslon »brez povezave« z »2 vnosa v tem telefonu čakata«, brez demo podatkov.
* Samostojna `Roksal-demo.html` in demo seja prek »Vstopi brez strežnika« delujeta naprej (0 napak).
* Vloge × strani: 16/16, 16/16, 10/10, 7/7 — brez napak konzole. `node e2e.js` 7/7, baza vrnjena.

---

## v3.3.0 — 29. 11. 2026

**Tema:** monterjev zaslon — kaj me čaka, s čim se peljem, kako sporočim, da nekaj manjka.

### Nove zmogljivosti

* **Moj dan (`#/dan`)** — domači zaslon za teren in privzeta stran po prijavi za monterja:
  kartice današnjih/jutrišnjih objektov z uro, naslovom, stranko, ekipo in opombami; razdelki
  *Danes / Jutri / Ta teden*; oznaka **Naslednji**.
* **Gumbi na kartici** — **Navigiraj** (Google Maps), **Pokliči** (`tel:`), **Začni/Ustavi** (štoparica iz
  *Čas in marža*), **Kaj peljem** (terenski paket A4), **Evidenca** (montaža, fotografije, podpis),
  **Sporoči**.
* **Sporočila s terena** — nova tabela `field_messages` + `/api/field_messages`: monter odda sporočilo
  (manjka material / dodatno delo / ovira / stranka / opomba) s fotografijo; pisarna ga v kartici
  **Sporočila s terena** prevzame in reši, monter vidi stanje.
* **Veliki gumbi** — preklop *roka* poveča gumbe in vrstice (rokavice, sonce); izbira se zapomni.
* **Brez signala brez prevare** — ob izgubi povezave rdeča vrstica in jasno opozorilo, da vnos ni shranjen;
  prej je aplikacija tiho preklopila na demo podatke.

### Spremembe

* Montermu nadzorna plošča ni več v meniju (ostane dostopna prek `#/dashboard`); meni se začne z *Moj dan*.
* Števec v meniju pri *Moj dan* = nova (še neprevzeta) sporočila s terena.
* `db.js`: demo sporočila s terena (novo / v prevzemu / rešeno).

### Prenosi

* `Roksal-3.3.0-win-x64-portable.zip` — namizna aplikacija za Windows (razširi, zaženi `Roksal.exe`).
* `Roksal-demo-v3.3.0.html` — samostojna različica za brskalnik.

### Preverjeno

* Vloge × strani: administrator 16/16, prodaja 16/16, računovodstvo 10/10, monter 7 v meniju + nadzorna
  plošča — brez napak konzole in brez 4xx.
* Mobilno (390 × 844): navigacija/klic na pravi naslov, štoparica start/stop, sporočilo → pisarna →
  prevzem → rešeno, veliki gumbi 58 → 76 px.
* Prekinjeno omrežje: rdeča vrstica + opozorilo, obrazec ostane izpolnjen, brez tihega preklopa na demo.
* Samostojna različica: `#/dan` in sporočila delujejo tudi brez strežnika.

---

## v3.2.0 — 29. 11. 2026

**Tema:** pot od terena do ponudbe je sklenjena — tudi ko monter na terenu **nima telefona**.

### Nove zmogljivosti

* **Iz zajema s terena v risbo in ponudbo** (`#/capture`) — kartica **»Iz zajema naprej«** pod planom:
  povzetek materiala in montaže iz istega motorja kot Delavnica (`wsCompute`), gumba
  **Ustvari delavniško risbo** in **Ustvari ponudbo iz razreza**, povezavi »Risba #N / Odpri risbo« in
  »Ponudba #N / Pojdi na ponudbe«. Ponoven klik ustvari novo revizijo risbe oz. novo ponudbo.
  Zajem ostane povezan (`measurements.drawing_id`, `measurements.quote_id`).
* **Pošiljanje ponudbe po e-pošti** — gumb ✉ v seznamu ponudb: prejemnik, zadeva, sporočilo in povezava
  za potrditev. `POST /api/quotes/:id/send` ustvari `accept_token`, zapiše obvestilo (`notifications`,
  e-pošta/ponudba), ponudbo označi kot **poslano** (`sent_at`, `sent_to`) in vrne povezavo.
* **Ponudba A4 — tisk / PDF** — glava Roksal, kupec in objekt (z navedbo delavniške risbe), postavke s
  količino in ceno, `Skupaj brez DDV`, `DDV 22 %`, `Za plačilo`, opombe, noga z veljavnostjo in TRR.
* **Meritveni listi za tisk** (`#/forms`, nov menijski vnos, viden tudi monterju) — natisljivi listi A4 za
  **ograjo, teraso in fasado**; predogled, tiskanje posamično ali vse tri skupaj (vsak na svoji strani).
  List vsebuje glavo s podatki naročila in stranke, polja, **enaka poljem v aplikaciji**, tabelo
  odsekov/odprtin, **mrežo za skico 5 × 5 mm**, opombe, kontrolni seznam, polje »za pisarno — vneseno v
  aplikacijo« in podpisa. Izpolnjen list se vnese v zajem ali skico.

### Dostava in vzdrževanje

* `GET /api/health` — javno preverjanje delovanja (aplikacija + baza) za deploy skripte, Caddy in CI.
* `DATA_DIR` iz okolja — baza v produkciji v `/var/lib/roksal/roksal.db`.
* `deploy/` — `README-DEPLOY.md` (VPS + GitHub po korakih), `roksal.service` (systemd), `Caddyfile`
  (HTTPS), `deploy.sh` (pull → namestitev → restart → čakanje na health), `backup.sh` (konsistentna
  kopija SQLite, 14 dni), `ecosystem.config.js` (pm2).
* `vercel.json` — statični demo (samostojna različica kot `index.html`).
* `.github/workflows/ci.yml` — ob pushu: sintaksa vseh JS, zagon strežnika, `/api/health`, `e2e.js`,
  gradnja samostojne različice.

### Spremembe v bazi

* `quotes.sent_at`, `quotes.sent_to` (pošiljanje ponudbe),
* `measurements.drawing_id`, `measurements.quote_id` (povezava zajema z risbo in ponudbo).

Migracija se izvede samodejno ob zagonu; obstoječe baze ostanejo nespremenjene.

### Preverjeno

* Vloge × strani: administrator 15/15, prodaja 15/15, računovodstvo 10/10, monter 7/7 — brez napak
  konzole in brez napak 4xx.
* Zajem 425 × 100 cm, razmik 120 cm → risba **#16** + ponudba **PON-2026-047** (728,04 € brez DDV,
  888,20 € z DDV); povezava shranjena v `measurements #10`.
* Pošiljanje ponudbe: `201`, dostava `demo`, žeton, `status = poslano`, obvestilo zapisano; potrditvena
  stran izpiše ponudbo s kupcem.
* Ponudba A4: 1 stran; meritveni listi: 3 strani A4.
* Samostojna različica (`standalone/Roksal-demo.html`): meritveni listi in prenos v risbo/ponudbo
  delujejo brez strežnika.

### Znane omejitve

* Brez `MAIL_WEBHOOK_URL` se e-pošta **ne pošlje** — obvestilo se zapiše kot `demo` (namenoma, za varen
  preizkus). Za pravo pošiljanje je treba nastaviti poštni webhook v `/etc/roksal.env`.
* Monter nima pravic za risbe in ponudbe (403) — v zajemu dobi opombo, da risbo in ponudbo pripravi pisarna.
* SQLite ni primeren za Vercel (serverless brez trajnega diska) — tam teče le statični demo.

---

## v3.1.0 — 29. 11. 2026

* **Iz skice v delavnico in ponudbo** (`#/sketch`): kartica »Iz skice naprej« — izpeljane mere z virom,
  material po risbi, opozorila o razmiku stebrov, gumba **Ustvari delavniško risbo** in
  **Ustvari ponudbo iz razreza**; skica ostane povezana (risba #, ponudba #).
* Monter vidi mere in popis **brez cen**, namesto risbe ima **»Oddaj skico v pisarno«**.
* Dokument: `IZ-SKICE-V-DELAVNICO-v3.1.md`.

## v3.0.0 — 29. 11. 2026

* **Skica s terena** (`#/sketch`): risanje s prstom po praznem mrežastem listu, orodja, ki **vstavljajo**
  elemente (steber, deska, dimenzija, simbol, opomba), »Vstavi po merah«, kalibracija z znano mero,
  povzetek z opozorili, shranjevanje, tisk A4 in izvoz SVG.
* Dokument: `SKICA-v3.0.md`.

## v2.9.0 — 29. 11. 2026

* **Zajem s terena** (`#/capture`): fotografija + dve meri z metra → plan, razrezna lista, vijačni načrt,
  koraki montaže, preverjanje zaloge in kontrole točnosti.
* Dokument: `ZAJEM-TERENA-v2.9.md`.

## v2.0 – v2.8 — 29. 11. 2026

Delavniška risba in razrezna lista (v2.0), spletna potrditev ponudbe s podpisom (v2.1), revizije A/B/C
(v2.2), 3D povezava za stranko (v2.3), planer montaž (v2.4), obveščanje stranke (v2.5), čas in marža (v2.6),
naročilnice (v2.7), pravice po vlogah in izvoz v računovodstvo (v2.8). Dokumenti z enakimi imeni v korenu repozitorija.
