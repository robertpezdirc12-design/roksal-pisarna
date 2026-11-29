# Konkurenčna analiza za Roksal — Smart Glazier Business + CAD60

**Verzija 2 · 29. 11. 2026**

Namen dokumenta: ohraniti rezultate raziskave in primerjati dva konkurenčna pristopa z Roksalom
v1.9. Podrobnejši profil prvega sistema je v ločenem dokumentu
[`PRIMERJAVA-smart-glazier.md`](PRIMERJAVA-smart-glazier.md).

---

## 0. Metodologija in viri

| Vir | Kaj smo vzeli |
| --- | --- |
| smartglazier.com — *Software for Glass Installers*, *Smart Glazier Business*, *Field Management*, *Quoting*, *Shower Measure App* | moduli, proces, funkcije ponudb in terena |
| Capterra, GetApp, ContractorSoftwareHub, QuoteIQ (2026) | cene Smart Glazier (150/230/250 $ na uporabnika) |
| cad60.com — naslovnica, *Pricing*, *FAQ*, *About*, modeli, vodiči (*Gate Design Software*, *Shop Drawing Software*) | cene, način dela, omejitve, filozofija izdelka |

Opomba o kakovosti podatkov: CAD60 je mlad izdelek (na trgu od marca 2026) in številke po straneh
niso usklajene — katalog navaja 152, 181 in 182 modelov, število izdelanih risb 2.200+ in 19.000+,
cena 66/79/81/97/105 $ glede na stran in akcijo. V dokumentu navajam razpon in to označim. Cene so
javno objavljene, a se spreminjajo; vsi zneski so informativni.

---

## 1. Profil A — Smart Glazier Business (steklarji)

**Kdo:** Cyncly, 25 let v steklarski industriji, globalno. **Model:** oblak, naročnina **po
uporabniku** (Design ~150 $, Business ~230 $, Connect ~250 $/mesec), **terenski uporabniki
brezplačni**. Sedem dni poskusa.

**Kaj pokriva:** povpraševanje → obisk → oblikovanje izdelka (moduli: tuš, ograja, pregrada,
ogledalo, pult, bazenska ograja, vhod) → **3D spletna ponudba** → **spletni sprejem s podpisom/imenom
in zapisom datuma, ure, IP** → spletno plačilo → **planer s povleci-in-spusti** → **dnevnik posla**
(fotografije, opombe, SMS) → **beleženje časa** → **naročila dobaviteljem** → račun →
**KPI poročila** → povezave Xero/QuickBooks/MYBOK/Stripe/Twilio/Dropbox/Google.

**Kje je močan:** komerciala in pisarna. Vse, kar se v prodaji lahko »izgubi«, je zabeleženo z
datumom, uro in sledjo. Cena je posledično visoka (3 pisarniški uporabniki ≈ 690 $/mesec ≈ 7.700
€/leto).

**Kje je šibek:** meritve so ročni vnos; ni delavniških risb; ni delovanja brez spleta; vse v
angleščini; za WPC izdelke ni ničesar vgrajenega (generično steklo).

---

## 2. Profil B — CAD60 (izdelovalci ograj, vrat, fasadnih panelov)

To je za nas **najbolj soroden konkurent**, ker dela natanko isto družino izdelkov kot Roksal:
ograje, vrata/paneli, fasadne in zasebnostne pregrade, balustrade, panelne ograje za bazene.

**Kdo:** Mark Tolley (Sanctum Screens, Queensland) in njegov sin Harry — oče s problema v delavnici,
sin s programske strani. Samofinancirano, brez vlagateljev, Brisbane, od marca 2026.

**Kaj je:** *parametric fabrication drawing generator* — ne CAD, ne CRM. Izbereš model iz kataloga
(ok. 180 vrat, ograj, panelov, balustrad), **vpišeš mere** (odprtina, višina levo/desno, profili,
razmiki letvic, okovje, beton) in **v 60 sekundah** dobiš **paket A4 delavniških risb** + **razrezno
listo** + maso + oceno stroškov + **3D predogled**.

**Kako deluje (tehnično):** strežniški Python + **CadQuery**; iz vpisanih mer se **vsakič znova
zgradi pravi 3D model** in vse kote na risbi se **izmeri z modela**. Trdijo pod-milimetrsko
natančnost in da »nič ni raztegnjeno iz predloge«. Izhod: A4 PDF (tloris, pogled, stranski pogled,
izometrija, detajli, naslovni blok), **STEP** za CAD, živa 3D povezava za stranko. Enote mm in cole.

**Poslovni model (zelo poučen):**

| Plan | Cena | Kaj da |
| --- | --- | --- |
| Explorer | **0 $** trajno | vsi modeli, vpis lastnih mer, 3D predogled, **vodna oznaka** na risbi, en čist primer risbe na model, vzorec razrezne liste |
| Fabricator | **81 $/mesec** (letno 790 $/leto) ali **97 $/mesec** mesečno; akcijsko 79 $ → redno 105 $ | čiste risbe za lastne mere, **polna razrezna lista + material + stroški**, logotip in podatki stranke v naslovnem bloku, shranjevanje vseh risb, **3D povezava za stranko**, STEP, podpora v 4 h |

**Genialna poteza:** *»Pošlji nam, kar izdeluješ — fotografija je dovolj — in v 48 urah ti to
vgradimo v CAD60 brezplačno, do 3 izdelke, zasebno za tvojo delavnico.«* Stranka torej ne kupuje
programa, kupuje **svoje izdelke v programu**. Nadaljnje spremembe modelov so brezplačne, dokler je
naročnina aktivna. Ena naročnina na **delavnico**, ne na uporabnika.

**Kaj sami priznavajo kot omejitev** (pomembno, da ne idealiziramo): rišejo **samo modele iz
kataloga**; niso splošni CAD; **ne zajemajo meritev na terenu** (mere vpišeš); **nimajo** CRM,
ponudb, planiranja, evidenc montaže, računov; za nestandardne izdelke mora njihova ekipa zgraditi
model.

**Kaj dobro vejo o risbi** (iz njihovih vodičev — uporabno kot kontrolni seznam za našo risbo):
pogled spredaj/od strani/od zgoraj + izometrija; skupne mere **in čiste odprtine**; naslovni blok s
**poslom, revizijo in datumom**; razrezna lista z dolžinami in količinami; opombe o okovju, varjenju
in obdelavi; datoteke, ki jih potrebujejo stroj, monter in stranka.

---

## 3. Tritočkovna primerjava

Legenda: **✔** ima in je dobro · **◐** delno · **—** nima.

### 3.1 Zajem in obdelava meritev

| | Smart Glazier | CAD60 | Roksal v1.9 |
| --- | --- | --- | --- |
| Zajem na terenu | ◐ obrazec v aplikaciji | — (vpišeš mere) | **✔ fotografija + kalibracija** |
| Perspektivna korekcija | — | — | **✔ 4 točke + pripenjanje na robove** |
| Iz mere nastane risba | ◐ modul nariše izdelek | ✔ iz parametrov | **✔ A4 meritveni list iz orisa** |
| Natančnost | odvisna od vnosa | **✔ pod-mm iz pravega 3D modela** | ◐ 1 cm iz kalibracije |

### 3.2 Risba in proizvodnja

| | Smart Glazier | CAD60 | Roksal v1.9 |
| --- | --- | --- | --- |
| Risba za stranko | ✔ 3D interaktivna | ✔ 3D povezava | ◐ shematski tloris/pogled/prerez |
| **Delavniška risba** | ◐ (steklo: mere, brez go meritev) | **✔ več listov, vsi pogledi, detajli** | — |
| **Razrezna lista** | — | **✔ dolžine, količine, masa, stroški** | ◐ količine po m²/m in ocena |
| Izvoz za stroj | ◐ DXF/PDF | ✔ STEP, DXF, PDF | — |
| Naslovni blok z revizijo | ✔ | ✔ | ◐ (posel, datum, kalibracija) |

### 3.3 Prodaja in pisarna

| | Smart Glazier | CAD60 | Roksal v1.9 |
| --- | --- | --- | --- |
| Ponudba | ✔ predloge, revizije, 3D | — | ✔ postavke, PDF |
| **Spletni sprejem ponudbe** | **✔ podpis/ime + datum/ura/IP** | — | — |
| Spletno plačilo | ✔ avans/delno | — | ◐ oznaka »plačano« |
| Planer | ✔ povleci-in-spusti | — | ◐ seznam po ekipah |
| Dnevnik posla, SMS | ✔ | — | ◐ aktivnostni tok |
| Naročila dobaviteljem | ✔ | — | — |
| Račun | ✔ + računovodstvo | — | ✔ samodejno iz ponudbe |
| Poročila/KPI | ✔ marže, produktivnost | ◐ stroški na risbo | ◐ 4 ploščice + lijak |

### 3.4 Teren in dokumentacija

| | Smart Glazier | CAD60 | Roksal v1.9 |
| --- | --- | --- | --- |
| Delovni nalog za ekipo | ✔ v aplikaciji | ◐ risba + razrez | **✔ A4 + QR, deluje brez spleta** |
| Evidenca montaže | ✔ dnevnik, foto, čas | — | **✔ checklista, foto pred/po, podpis** |
| Poročilo za garancijo | — | — | **✔ A4 PDF** |
| Pravice po vlogah | ✔ | ◐ (1 naročnina) | ◐ vloga brez omejitev |

### 3.5 Cena in okolje

| | Smart Glazier | CAD60 | Roksal |
| --- | --- | --- | --- |
| Model | **na uporabnika** | **na delavnico** | lastna namestitev |
| Cena | 150–250 $/uporabnik/mesec | 0 $ (vodna oznaka) ali 81–105 $/mesec | 0 € |
| 3 osebe, leto | **≈ 8.300 $** (Business) | ≈ 970 $ | 0 € |
| Delo brez spleta | — | — (brskalnik + strežnik) | ✔ samostojna datoteka |
| Jezik / dokumenti | angleščina | angleščina, $ | ✔ slovenščina, €, SI obrazci |
| Vgradnja lastnih izdelkov | ◐ moduli za steklo | **✔ brezplačno, 48 h, 3 modeli** | ✔ vgrajeni Roksalovi sistemi |

---

## 4. Kaj se od vsakega naučimo

### Od CAD60 (najpomembnejše za nas)

1. **Parametrični model izdelka, ne risanje vsake risbe posebej.** Njihova risba ni narisana — je
   *izračunana*. Če Roksal dobi za vsak svoj sistem (ograja 180 × 110, ograja na teraso, terasa,
   fasada, pregradna stena, napušč) **parametrični model z razmiki letvic, profili, stebri in
   okovjem**, potem iz treh mer (dolžina, višina, naklon) nastane cela risba + razrezna lista.
2. **Razrezna lista je tisto, kar delavnica res potrebuje.** Ne le m² in cena — dolžine desk,
   število nosilcev, stebrov, vijakov, masa, odpad. To je most med pisarno in žago.
3. **Naslovni blok z revizijo in datumom.** Revizije niso le stvar ponudbe; vsaka sprememba risbe
   mora imeti oznako (R1, R2), sicer delavnica izdela staro verzijo.
4. **»Tvoj izdelek vgrajen v 48 urah, brezplačno.«** Najboljša prodajna poteza v panogi: stranka
   takoj vidi *svoj* izdelek, ne demo. Pri nas to pomeni: ko dodamo nov Roksalov sistem, ga
   vgradimo kot predlogo, ne da bi uporabnik risal.
5. **3D povezava za stranko** (brez prijave, v brskalniku) — stranka si vrti izdelek in reče »da«.
6. **Cenovna lestvica z vodno oznako na brezplačnem planu** — pogumno in učinkovito; za interno
   aplikacijo manj relevantno, a ideja »brezplačno gledanje, plačano tiskanje« je uporabna za
   morebitno širitev na monterje/partnerje.

### Od Smart Glazier

1. **Spletni sprejem ponudbe s sledjo** (ime/podpis, datum, ura, IP) — najcenejši dokaz soglasja.
2. **Revizije ponudbe** druga ob drugi (stranka izbira barvo/izvedbo).
3. **Planer s povleci-in-spusti** in **dnevnik posla** kot en zapis.
4. **Prosti terenski uporabniki** — monterji ne smejo biti strošek; omejuješ pisarno.
5. **KPI** (marža po poslu, produktivnost ekipe) — pri nas že imamo podatke, manjka izračun.
6. **Povezava z računovodstvom** namesto dvojnega vnosa.

### Česa ne kopiramo

- Naročnine po glavi in odvisnosti od oblaka (pri 3 osebah ≈ 8.300 $/leto).
- Njihove generičnosti: Roksalov adut je, da sistem **pozna WPC in Roksalove cene**.
- Ločenih aplikacij (meritev + Business + Connect): pri nas je vse v enem toku.

---

## 5. Predlog razvoja v2.0 (združen in prioritiziran)

| # | Izboljšava | Od koga | Učinek | Trud |
| --- | --- | --- | --- | --- |
| 1 | ~~**Delavniška risba + razrezna lista po sistemu izdelka**~~ **✔ narejeno v v2.0** (29. 11. 2026) — glej [`DELAVNICA-v2.0.md`](DELAVNICA-v2.0.md) | CAD60 | delavnica dobi izvedljiv načrt; manj napak in odpadka | L |
| 2 | ~~**Spletna potrditev ponudbe** (javni link + QR, podpis/ime, datum/ura, zapis v ponudbo)~~ **✔ narejeno v v2.1** (29. 11. 2026) — glej [`POTRDITEV-PONUDBE-v2.1.md`](POTRDITEV-PONUDBE-v2.1.md) | SG | hitrejši in dokazljiv »da« | M |
| 3 | ~~**Revizije ponudbe in risbe** (A/B/C, R1/R2 v naslovnem bloku)~~ **✔ narejeno v v2.2** (29. 11. 2026) — glej [`REVIZIJE-PONUDBE-v2.2.md`](REVIZIJE-PONUDBE-v2.2.md) | oba | manj zmede v delavnici in pri stranki | M |
| 4 | ~~**3D/živa povezava za stranko** (vrtljiv model iz istih parametrov)~~ **✔ narejeno v v2.3** (29. 11. 2026) — glej [`3D-ZIVA-POVEZAVA-v2.3.md`](3D-ZIVA-POVEZAVA-v2.3.md) | oba | višja konverzija | L |
| 5 | ~~**Planer s povleci-in-spusti** (teden, ekipe, barve)~~ **✔ narejeno v v2.4** (29. 11. 2026) — glej [`PLANER-v2.4.md`](PLANER-v2.4.md) | SG | dnevna logistika | M |
| 6 | ~~**Obveščanje stranke iz termina** (SMS/e-pošta)~~ **✔ narejeno v v2.5** (29. 11. 2026) — glej [`NOTIFIKACIJE-v2.5.md`](NOTIFIKACIJE-v2.5.md) | SG | manj klicev | S |
| 7 | ~~**Beleženje časa montaže** in **marža po poslu**~~ **✔ narejeno v v2.6** (29. 11. 2026) — glej [`CAS-MARZA-v2.6.md`](CAS-MARZA-v2.6.md) | SG | resnična dobičkonosnost | S |
| 8 | ~~**Naročilnice dobaviteljem** iz razrezne liste~~ **✔ narejeno v v2.7** (29. 11. 2026) — glej [`NAROCILNICE-v2.7.md`](NAROCILNICE-v2.7.md) | SG | sledenje materiala | M |
| 9 | ~~**Pravice po vlogah** (monter brez cen) + **izvoz v računovodstvo**~~ **✔ narejeno v v2.8** (29. 11. 2026) — glej [`VLOGE-IN-IZVOZ-v2.8.md`](VLOGE-IN-IZVOZ-v2.8.md) | SG | zaščita marže, manj vnosa | S |
| 10 | ~~**Zajem s terena za monterja** — fotografija + meri → plan, material, vijaki, montaža~~ **✔ narejeno v v2.9** (29. 11. 2026) — glej [`ZAJEM-TERENA-v2.9.md`](ZAJEM-TERENA-v2.9.md) | ImageMeter, Hover, WPC standardi | monter ne rabi več skic in preračunavanja; manj napak pri naročilu | L |

**Stanje (29. 11. 2026):** točki **1 in 2 sta narejeni**. Točka 1 (v2.0): vsi štirje osnovni
sistemi (ograja, terasa/napušč, fasada, pregradna stena) z revizijami R1/R2, razrezno listo z
odpadkom, maso in prenosom količin v ponudbo. Točka 2 (v2.1): javni link + QR, podpis stranke,
zapis imena/datuma/ure/IP, samodejni prehod ponudbe v »Sprejeto« in naročila v »Naročeno«.
Točka 3 (v2.2): različice ponudbe A/B/C — skupna matična številka, vsaka različica s svojimi
postavkami in ceno, stranka na javni povezavi preklika zavihke in potrdi eno; ostale se samodejno
označijo »Ni izbrana«. Točka 4 (v2.3): stranka na isti povezavi vrti konstrukcijo v 3D — model nastane iz parametrov
delavniške risbe, zato se število stebrov in desk ujema z razrezno listo. Točka 5 (v2.4): planer tedna po ekipah s povleci-in-spusti, optimističnim shranjevanjem in pasom
neplaniranih naročil. Točka 6 (v2.5): obveščanje stranke iz termina — SMS ali e-pošta s slovenskimi
predlogami, predogledom in števcem znakov; vsako obvestilo se zabeleži in termin dobi zvonec,
množični opomnik pa pokrije ves teden. Točka 7 (v2.6): štoparica na terminu ali ročni vnos ur, urne postavke ekip in marža po poslu
(prihodek − material po nabavni ceni − delo − drugi stroški) na novi strani *Čas in marža*.
Točka 8 (v2.7): naročilnice iz razrezne liste — neto potreba (potreba − zaloga − odprta naročila),
združevanje po dobavitelju, stanja od osnutka do zaključka, delni prevzem z osvežitvijo zaloge in A4
dokument. Točka 9 (v2.8): štiri vloge (administrator, prodaja, računovodstvo, monter) z matriko pravic,
ki se preverja **na strežniku** (403) in zrcali v UI; monter vidi le svoje termine in material **brez cen**,
računovodstvo račune izda in popravi (briše le admin), prodaja računov ne piše; izvoz računov v CSV
(osnova / DDV 22 % / skupaj, `;`, decimalna vejica, UTF-8 BOM) za uvoz v računovodski program.


**Vseh 10 točk iz tabele je narejenih.** Točka 10 (v2.9): zajem s terena — monter s telefona slika površino, vpiše dve meri in dobi plan narisan
na fotografiji, razrezno listo, **vijačni načrt s tipi vijakov, razmiki in količinami**, korake montaže,
preverjanje zaloge in kontrolo točnosti (vir mere, zaupanje, občutljivost pri +2 %). Vzorec: ImageMeter
(kalibracija s 4 točkami) + Hover (voden zajem → popis) + navodila proizvajalcev WPC (20–22 spon/m²,
reža 5–7 mm, razmik stebrov ≤ 175,9 cm, 4 sidra na steber).

**Dodatek k v2.9 (v3.0):** *Skica s terena* — monter riše **s prstom po praznem mrežastem listu**, orodja pa
**vstavljajo** elemente (steber, deska, dimenzija, simbol, opomba), vključno z »Vstavi po merah« (dolžina + kot,
vrsta stebrov z razmikom) in **kalibracijo z znano mero** (dvojni klik na dimenzijo). Vzorec: ArcSite
(»digitalni milimetrski papir«: merilo → risanje → mere → knjižnica elementov → popis) in MagicPlan
(brez mere ni ponudbe). Glej [`SKICA-v3.0.md`](SKICA-v3.0.md).

**Dodatek k v3.0 (v3.1):** *Iz skice v delavnico in ponudbo* — iz narisane skice se izpeljejo mere (z virom:
dimenzija → risba → privzeto), preverijo meje razmika, nato pa z enim klikom nastaneta **delavniška risba
z razrezno listo** in **ponudba iz razreza**; skica ostane povezana (risba #, ponudba #). Vzorec: ArcSite
(»risba je popis materiala« — risba → takeoff → ponudba v enem toku). Glej
[`IZ-SKICE-V-DELAVNICO-v3.1.md`](IZ-SKICE-V-DELAVNICO-v3.1.md).

**Dodatek k v3.1 (v3.2):** *Iz zajema v risbo in ponudbo + pošiljanje ponudbe + meritveni listi za tisk.*
Zajem s terena ima zdaj isto kartico kot skica (»Iz zajema naprej«: material, montaža, **Ustvari risbo**,
**Ustvari ponudbo**, povezavi risba #/ponudba #). Ponudbo je mogoče **poslati stranki po e-pošti** s
povezavo za potrditev (žeton, obvestilo v `notifications`, `status = poslano`) in jo **natisniti ali
shraniti kot PDF v A4**. Za monterja **brez telefona** so na voljo **natisljivi meritveni listi** (fasada,
ograja, terasa) z glavo naročila, polji, enakimi poljem v aplikaciji, mrežo za skico 5 × 5 mm, kontrolnim
seznamom in podpisom — izpolnjen list se vnese v zajem ali skico. Vzorec: **paper-first** terenski obrazci
(Hover/ArcSite »zajem brez naprave«) in CAD60 (ponudba kot dokument iz meritve, ne iz tipkanja). Glej
[`IZ-ZAJEMA-V-PONUDBO-v3.2.md`](IZ-ZAJEMA-V-PONUDBO-v3.2.md) in [`MERITVENI-LISTI-v3.2.md`](MERITVENI-LISTI-v3.2.md).

**Dodatek k v3.2 (v3.3):** *Moj dan — monterjev zaslon.* Terenska orodja so bila na voljo, manjkal pa je
**en zaslon za monterja**: kaj ga čaka, s katerim naslovom in kdaj, klic in navigacija z eno potezo,
štart ure, kaj peljem, evidenca in **sporočilo v pisarno** (manjka material, ovira, dodatno delo) z
zaključenim krogom Novo → V prevzemu → Rešeno. Ob tem: **veliki gumbi** za rokavice in sonce ter
**pošteno vedenje brez signala** (rdeča vrstica, jasno opozorilo, obrazec ostane izpolnjen) namesto tihega
preklopa na demo podatke. Vzorec: mobilno-najprej terenska orodja (Hover, ArcSite) in »feedback loop«
med terenom in pisarno, ki ga pri nas prej ni bilo. Glej [`MOJ-DAN-v3.3.md`](MOJ-DAN-v3.3.md).

Predlogi za naslednji krog (po istem vzorcu — najprej raziskava, nato implementacija):
(11) merjenje po fotografiji z referenco (±3 %, brez metra), (12) ~~gumb »Ustvari risbo in ponudbo iz
zajema/skice«~~ **✔ v3.1 (skica) in v3.2 (zajem)**, (13) e-račun in pošiljanje računa po
e-pošti s prilogo PDF, (14) admin zaslon za urejanje pravic po vlogi brez posega v kodo,
(15) QR koda na natisnjenem meritvenem listu, ki na telefonu odpre isti zajem s prednastavljenim sistemom,
(16) ~~**offline čakalna vrsta** za sporočila in evidence~~ — **izvedeno v v3.4** (sporočilo s terena in
evidenca se shranita v telefon in se pošljeta ob signalu; glej [`BREZ-SIGNALA-v3.4.md`](BREZ-SIGNALA-v3.4.md));
ostaja še offline zajem/meritve in ure.

---

## 6. Kaj ostaja naša prednost

Noben od obeh sistemov ne zna **fotografije s terase spremeniti v izmerjen, podpisan in na papir
natisnjen dokument**. Smart Glazier zajame podatke, a meritev vpišeš; CAD60 nariše izdelavo, a
meritev vpišeš. Roksalova veriga — *fotografija → perspektiva → A4 meritveni list → terenski paket
z QR → podpis kupca → račun* — ostaja edinstvena. Z v3.2 je ta veriga sklenjena tudi v obratni smeri:
**brez naprave** (natisnjen meritveni list → ročni vpis → zajem → risba → ponudba → e-pošta s povezavo za
potrditev). Noben od obeh sistemov ne podpira dela **na papirju** kot enakovredne poti.

---

### Viri
- smartglazier.com (2026): *Software for Glass Installers*, *Smart Glazier Business*, *Glass Field
  Management Software*, *Quoting & Estimating*, *Shower Measurement App*, *Pricing*
- cad60.com (2026): naslovnica, *Pricing*, *FAQ*, *About*, *Catalogue*, modeli (Glass Balustrade
  Run, Glass Pool Fence, Slatted Window Screen), vodiči *Gate Design Software*, *Shop Drawing
  Software for Fabricators*, *How to Make Fabrication Drawings Without CAD*
- Capterra, GetApp, ContractorSoftwareHub, QuoteIQ — cene Smart Glazier (2026)
