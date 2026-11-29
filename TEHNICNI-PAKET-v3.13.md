# Tehnični paket objekta — meritve, skice, risbe, workflowi
> **Stanje 29. 11. 2026:** sklopi **1–4 so vgrajeni in izdani** — Sklop 1+2 v **v3.13.0**
> (`length_basis`, `accuracy_pct`, `checked_at`, `segments`, razviti pogled, razrez čez odseke),
> Sklop 3+4 v **v3.14.0** (revizija z razliko in zaklepom izdanega, obvestila v Obvestila,
> tehnična mapa z nogami strani, QR na papirju + javna stran `risba.html`).
> **Sklop 5** je v **v3.15.0** — stran »Potek objektov«, kartica osmih korakov s kontrolami,
> gumb v Naročilih in kartica na Moj dan za pisarno. **Serija v3.13–v3.15 je zaključena.**

Predlog za v3.13 · 29. 11. 2026 · vezano na analizo Contractor Foreman (`ANALIZA-CONTRACTOR-FOREMAN.md`)

> **Kratko:** v tem delu smo **že boljši od CF** (CF risb ne zna — uporablja Bluebeam/PDF označevanje). Naša luknja ni »manjkajoča funkcija«, ampak **disciplina**: količine se računajo z najdaljše stranice namesto z obsega, meritve nimajo kontrole natančnosti, revizije niso zaklenjene, risba ne potuje z oznako različice in noben zaslon ne pove »kaj še manjka do izdaje«. To je 5 sklopov, ~7 dni dela, in vsak od njih takoj vpliva na denar ali na riziko.

---

## 1. Kaj že imamo (inventory po kodi)

| Korak | Kje v aplikaciji | Kaj zna | Ocena |
| --- | --- | --- | --- |
| Zajem s terena | `capture.js` (1.130 vrstic) | fotografija + mere s terena, iz zajema nastane delavniška risba (`/drawings`, vrstica 1081) | ✅ močno |
| Izmere iz fotografije | `measure.js` (1.893) | kalibracija (homografija, perspektiva — `solveHomography`, `planeOf`), oris poljuben mnogokotnik, stranice v cm, obseg, površina, 5 sistemov (ograja/terasa/fasada/pregradna/napušč), A4 list s tlorisom, pogledom in prerezom | ✅ **močneje od CF** |
| Skica s terena | `sketch.js` (1.077) | elementi, umerjanje, štetje kosov, opozorila, povzetek; iz skice nastane risba **in** ponudba (`drawing_id` + `quote_id`) | ✅ močno |
| Delavnica / načrt | `workshop.js` (1.033) | parametrični model po sistemu → postavitev stebrov in desk, **razrez iz 5,8 m palic z izkoristkom in odpadkom**, masa, cena, kosovnica, A4 delavniška risba, revizije R1→R2, statusi (osnutek → izdan delavnici → izdelava → zaključen), izvoz CSV razreza + SVG, »V ponudbo« | ✅ **to CF nima** |
| Naročilnice | `orders.js` | naročilnica se veže na **risbo** (količine iz načrta) | ✅ močno |
| Montaža | `montaza.js` (525) | montažna shema in potek | 🟡 pregledati, ali vleče iz risbe |
| Meritveni listi A4 | `forms.js` | natisljivi listi za teren brez telefona | ✅ |
| Garancijski list | `garancija.js` | GL- številka, 15 let, A4 | ✅ |

Podatkovni model (obstoječi): `measurements` (image, scale, segments, outline, kind, board_dir, height_cm, post_spacing, persp, drawing_id, quote_id), `drawings` (system, length_cm, height_cm, post_spacing, post_size, board_w, board_gap, board_dir, status, **rev**, rev_note, **rev_log**), `sketches` (elements, setup, drawing_id, quote_id).

**Sklep:** tehnični steber je naš največji adut. Zato ga ne smemo »razširiti«, ampak **zaključiti** — da bo vsaka risba pravilna, vsaka sprememba sledljiva in vsak korak zaključen.

---

## 2. Dvanajst lukenj (z dokazom v kodi in vplivom)

| # | Luknja | Dokaz | Vpliv |
| --- | --- | --- | --- |
| 1 | **Količine ograje gledajo najdaljšo stranico, ne obsega** — pri L/U-obliki se dolžina podceni | `measure.js:1368` `const L = g.maxSideCm \|\| g.widthCm;` (isti vzorec še `:116`, `:1216`, `:1469`, `:1508`, `workshop.js:748`, `fieldpack.js:150`) | **neposredna izguba**: ograja 10 m + 6 m se ponudi kot 10 m (pri 132 €/m + 45 €/m montaže ≈ **−1.048 €** na objekt) |
| 2 | Obseg se izračuna in prikaže, a se v količine ne prenese | `measure.js:972` prikaz »Obseg«, `:1340` `perimCm` — uporabljen samo za prikaz | ista napaka kot #1, le da je podatek že na voljo |
| 3 | **Ni kontrole natančnosti meritve** — ni druge kontrolne mere, ni tolerance, ni opozorila | v `measure.js` ni `kontrol`/`toleranc`; kalibracija je ena referenca | napačna meritev gre neopazno do razreza in na teren |
| 4 | **Več pogledov istega objekta ni povezanih** — vsaka izmera je samostojen list | ena vrstica `measurements`, en `outline` | L-terasa + ograja + stopnice = 3 ločeni listi brez skupne kosovnice |
| 5 | **Revizija se dvigne, a nihče ni obveščen** — delavnica lahko izdela staro različico | `workshop.js:888–901` (rev + rev_log), brez zapisa v `notifications` | izdelan kos po stari risbi = odpad + zamuda |
| 6 | **Revizija nima »kaj se je spremenilo«** — v `rev_log` je le opomba | `workshop.js:357–358` izpis R1/R2 z opombo | delavnica in monter ne vidita Δ mere/Δ kosov/Δ cene |
| 7 | Izdana risba ni zaklenjena | status `izdan`, a urejanje je še vedno mogoče | risba se spremeni pod izdelavo |
| 8 | **Risba nima oznake različice na papirju/QR** | v `workshop.js`/`measure.js` ni QR | na terenu se uporablja natisnjena R1, ko velja že R2 |
| 9 | Ni **enega PDF-ja »tehnična mapa«** (izmera + načrt + prerez + kosovnica + razrez + montažna shema + garancijski list) | vsak dokument se tiska posebej | administracija, izgubljeni listi na gradbišču |
| 10 | Kosovnica iz izmere in kosovnica iz risbe sta **dva ločena izračuna** (`KIND_BOQ` vs `wsCompute`) | `measure.js:1366` + `workshop.js:261` | enkrat 8 % rezerve, drugič nesting iz palic → dve različni ceni za isti objekt |
| 11 | **Ni kontrolnega seznama mer po sistemu** (kaj moraš izmeriti, da ne hodiš dvakrat) | `forms.js` ima splošne liste, ne pa obveznih mer po sistemu | drugi obisk na terenu = 2–3 h + pot |
| 12 | **Ni enega zaslona »kaj manjka do izdaje«** — koraki so razpršeni po 6 straneh | — | pozabljena kontrola (npr. višina od tal) se odkrije pri montaži |

---

## 3. Predlog: v3.13 »Tehnični paket objekta« (5 sklopov)

### Sklop 1 — Odseki in obseg (popravi denar) · ~2 dni
**Cilj:** nobena oblika ni več podcenjena; razrez ostane optimalen.

* `measureGeo` vrne `sides[]` z oznakami **A, B, C …**, dolžinami in koti; `perimCm` postane vhod v količine.
* `KIND_BOQ.ograja` uporabi `perimCm` (z oznako po odsekih); pri terasi/fasadi ostane površina, doda se **obseg roba** (zaključne letve, robni profil).
* Stebri po odsekih: `ceil(odsek / razmik) + 1`, pri stiku dveh odsekov **en steber manj** (skupni vogal).
* Delavnica dobi **odseke** (`drawings.segments` JSON: `[{label:'A', length_cm:1000}, {label:'B', length_cm:600}]`) in razrez **čez vse odseke hkrati** — ostanki odseka A se porabijo za B (manj odpadka, manj palic).
* Na A4 listu in v delavniški risbi: mere po odsekih + skupna dolžina + obseg.

**Merilo:** za testno L-ograjo (10 m + 6 m) se v ponudbi, kosovnici in razrezu pojavi **16 m**; izkoristek palic se izpiše za celoto.

### Sklop 2 — Kontrolna mera in toleranca (popravi zaupanje) · ~1 dan
* V urejevalniku izmere druga znana mera (npr. višina ograje ali širina vrat) → aplikacija izračuna **odstopanje v cm in %**.
* Pravilo: do 1,5 % → zeleno; 1,5–3 % → rumeno opozorilo; nad 3 % → rdeče (»ponovi kalibracijo ali izmeri ročno«).
* Na meritvenem listu in v podatkih meritve se zapiše `accuracy_pct` + `checked_at` (dokaz, da je bila meritev kontrolirana).
* Vsa opozorila se prikažejo tudi v kosovnici (»količine iz meritve z odstopanjem 2,1 %«).

**Merilo:** meritve brez kontrolne mere se v delavnici označijo z »nekoliko preverjeno« in ne morejo v status *izdan* brez potrditve.

### Sklop 3 — Revizije z razliko in zaklepom (popravi riziko) · ~1–1,5 dneva
* `rev_log` dobi strukturo: `{rev, at, by, note, diff: {length_cm: +40, posts: +1, price: +62.40}}`.
* Na risbi (in v PDF) žig: **R2 · 29. 11. 2026 · spremenjeno: dolžina +40 cm, stebri +1**.
* Status `izdan` **zaklene** mere; sprememba je mogoča le z »Nova revizija« (z obveznim razlogom).
* Vsaka nova revizija zapiše obvestilo v **Obvestila** (prejemnika: delavnica + monter), z besedilom razlike — isti kanal kot v3.11, brez novih mehanizmov.

**Merilo:** po R2 v Obvestilih obstaja zapis »R2: +40 cm, +1 steber«, risba R1 je vidna kot pretekla in označena »ne velja«.

### Sklop 4 — Tehnična mapa in QR (popravi papir) · ~1,5 dneva
* **Eno PDF** na projekt (A4, lahko A3 za načrt): naslovnica z indeksom, izmera, načrt + prerez + detajli, kosovnica, razrez, montažna shema, garancijski list.
* Vsaka stranica ima nogo: projekt · objekt · **revizija** · datum · stran x/y.
* **QR** na risbi, kosovnici in montažni shemi → `risba.html?t=<žeton>`: na telefonu pokaže **trenutno** revizijo, razrez in opombe (brez prijave). QR že imamo (`vendor-qr.js`).
* Gumb »Natisni paket« na Naročilu in v Delavnici.

**Merilo:** na terenu s telefonom poskeniraš QR s papirja in vidiš, ali je list še veljaven (»R2 — veljavno«).

### Sklop 5 — Workflow »Tehnični paket« (popravi pregled) · ~1 dan
Kartica na Naročilu (in v Moj dan za pisarno) z 8 koraki in **kontrolami**:

| Korak | Kdo | Kontrola (zeleno/rdeče) |
| --- | --- | --- |
| 1. Izmera | Nina / Rok | obstaja izmera · kontrolna mera ✓ · odseki označeni |
| 2. Skica | monter | elementi in opozorila pregledani |
| 3. Načrt | pisarna | sistem, višina, razmik, smer desk · revizija ≥ 1 |
| 4. Kosovnica | pisarna | količine iz **risbe** (ne dvojno) · odpadek < 8 % |
| 5. Ponudba | prodaja | povezana na risbo · poslana · odgovor |
| 6. Naročilnica / razrez | delavnica | naročeno po R(n) · razrez izvezen |
| 7. Montaža | monter | shema + QR · poročilo s fotografijami |
| 8. Prevzem → garancija | pisarna | prevzemni seznam zaprt · garancijski list izdan |

Vsak korak ima **en gumb** za naslednje dejanje in povezavo na zaslon. Rdeč korak pomeni »tu se ustavi«. Kdor koli odpre naročilo, v 3 sekundah ve, kaj manjka.

---

## 4. Workflowi — kakšna naj bo logika (in kaj se avtomatizira)

```
teren (foto/skica) → izmera (kalibracija + kontrolna mera)
      → odseki A/B/C (obseg, stebri po odsekih)
      → načrt R1 (model: deske, stebri, prerez, detajli)
      → kosovnica iz načrta (ena cena, ne dve)
      → ponudba (postavke iz kosovnice) → potrditev stranke (obstoječi javni podpis)
      → naročilnica + razrez (nesting čez odseke, odpad)
      → montažna shema + QR → montaža → poročilo
      → prevzem (punchlist) → garancijski list (GL-) → morebitna prijava (GP-) → ocena
```

**Avtomatike (brez novih pojmov za uporabnika):**
* izmera → načrt: mere, višina, razmik, smer desk se prepišejo (že delno obstaja: »Iz izmere«);
* načrt → ponudba: postavke iz kosovnice (že obstaja: »V ponudbo«);
* načrt → naročilnica: količine iz risbe (že obstaja v `orders.js`);
* **novo:** revizija → obvestilo; kosovnica → opozorilo o odpadku in toleranci; koraki → rdeče/zeleno.

**Pravila:**
* ena resnica za količine = **načrt**; izmera služi meram, ne ceni;
* nobena sprememba ne prepiše izdanega — vedno nova revizija z razlogom;
* vsak dokument nosi revizijo in datum, sicer ni uporaben na terenu;
* stranka nikoli ne vidi internega razreza in marže.

---

## 5. Česa ne delamo

* **Ne delamo CAD-a.** Risba ostane parametrična (sistem + mere → risba), ne prosto risanje. To je naša prednost pred Bluebeam/PlanSwift.
* **Ne uvažamo PDF načrtov arhitekta** (merilo, sloji, oznake) — to je velik projekt in pri WPC ograji redko potreben.
* **Ne dodajamo 3D pregledovalnika** kot ločenega modula; če bo, naj bo to pogled na obstoječi model, ne novo orodje.
* **Ne silimo strankinega portala v ta val** — portala se lotimo naslednjič (dogovorjeno: en žeton na stranko, več objektov). Tehnični paket je notranji; ko bo trden, ga bo portal samo prikazal.

---

## 6. Trud, riziko, merilo uspeha

| Sklop | Trud | Riziko | Kaj tvegano |
| --- | --- | --- | --- |
| 1 Odseki + obseg | 2 dni | srednji — spremeni količine | stare ponudbe se ne smejo spremeniti same: izračun velja za nove dokumente, obstoječe ostanejo zapisane |
| 2 Kontrolna mera | 1 dan | nizek | — |
| 3 Revizije + zaklep | 1–1,5 dneva | nizek | zaklep mora imeti »odkleni z revizijo« |
| 4 Tehnična mapa + QR | 1,5 dneva | nizek | PDF mora ostati majhen (vektorska risba, ne slike) |
| 5 Workflow kartica | 1 dan | nizek | kontrole ne smejo blokirati, le opozarjati |
| **Skupaj** | **~6,5–7 dni** | | |

**Merilo uspeha po 30 dneh:**
1. nobena L/U-oblika ni več ponujena po najdaljši stranici (preverjeno s testom);
2. vsaka meritve, iz katere gre načrt v izdelavo, ima kontrolno mero in izpisano odstopanje;
3. delavnica ne izdela kosa po pretekli reviziji (v Obvestilih je sled);
4. na terenu se papir preveri s QR v 5 sekundah;
5. pisarna odpre naročilo in ve, kaj manjka — brez klicanja monterja.

---

## 7. Kaj predlagam, da naredimo prvo

Če gremo po korakih, bi začel z **1 + 2** (obseg in kontrolna mera): ~3 dni, takoj vpliva na ceno in na zaupanje v meritve, ne spreminja nobenega obstoječega zaslona razen izračunov in opozoril. Nato **3 + 4** (revizije in mapa), na koncu **5** (workflow kartica), ki vse skupaj poveže.

Alternativa, če vam je bližje »najprej vidno«: začnemo s **5** (workflow kartica), ki nič ne spremeni v izračunih, a takoj pokaže, kje se delo ustavi — in nato 1–4 po vrsti.
