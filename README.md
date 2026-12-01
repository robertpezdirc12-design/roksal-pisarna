# Roksal · prodajna pisarna (WPC WoodCore, Kranj)

Poslovna aplikacija za **prodajno pisarno in vodstvo Roksala** — od povpraševanja prek
ponudbe in naročila do dobave, montaže in plačanega računa. Namenjena je izključno
zaposlenim v prodaji, računovodstvu in na terenu; **kupci** v aplikacijo ne vstopajo, **monterji** pa
dobijo svojo, zoženo vlogo (svoji termini, material brez cen, svoje ure) — glej v2.8.

## Pregled in varna uvedba

Aplikacija podpira pisarniške postopke in delo na terenu. Poslovni in varnostni popravki v tej veji vključujejo preverjanje terenskih dostopov, zaščito spletnih potrditev, ter bolj zanesljivo knjiženje vračil, prevzemov in popravkov zaloge. Razpoložljivost teh sprememb v produkciji je odvisna od izvedene migracije in objavljenega commita; veja GitHub sama po sebi še ni produkcijski deployment.

**Pred objavo:** zagotovite obnovljivo varnostno kopijo in preizkus obnove, izvedite migracije PostgreSQL na izolirani kopiji ter preverite poslovne postopke. Produkcijsko migracijo in prehod odjemalcev uskladite v vzdrževalnem oknu. Preview mora uporabljati ločeno podatkovno bazo; testov, ki ustvarjajo ali spreminjajo zapise, ne zaganjajte na produkcijskih podatkih. Skripta `scripts/pg-import.js` prepisuje podatke in ni produkcijska migracija.

Pri offline vnosih lahko izguba odgovora povzroči ponovni zapis; stare vnose brez potrjenega ID avtorja je treba ročno uskladiti. Čakalna vrsta in njeni podatki so lokalni v posameznem brskalniku, zato izbris podatkov brskalnika lahko vnose odstrani. Demo prijave in podatki so samo za razvoj in predstavitve — niso primerni za produkcijo. Preverite in zamenjajte morebitna privzeta gesla v produkcijski bazi. Nastavite močan `JWT_SECRET` in upravljajte skrivnosti zunaj repozitorija. Prijava še nima porazdeljene omejitve števila poskusov; pred javno uporabo nastavite zaščito pred ugibanjem gesel na robu omrežja in nadzor dostopa.

## Dostava

* **Alternativna namestitev** — VPS z Ubuntu, systemd + Caddy (HTTPS), SQLite v
  `/var/lib/roksal`, nočne kopije. Koraki po vrstnem redu: [`deploy/README-DEPLOY.md`](deploy/README-DEPLOY.md)
  (`deploy/` vsebuje `roksal.service`, `Caddyfile`, `deploy.sh`, `backup.sh`, `ecosystem.config.js` za pm2).
* **Namizna različica za Windows (.exe)** — `desktop/`: Electron lupina okoli istega strežnika in baze;
  prenosljiva mapa z `Roksal.exe`, podatki v `%APPDATA%\Roksal`. Navodila za uporabo in ponovno gradnjo:
  [`desktop/README.md`](desktop/README.md).
* **Oblak (priporočena pot za pisarno in teren)** — Vercel (regija fra1) + PostgreSQL pri Neonu;
  podatki so v bazi, do njih se pride s telefonom od kjerkoli. Postavitev, prenos podatkov in
  preizkusi: [`NEON-VERCEL.md`](NEON-VERCEL.md). Koda je ista — `store.js` izbere bazo glede na
  `DATABASE_URL` (v oblaku PostgreSQL, lokalno SQLite).
* **Samostojna predstavitev brez interneta** — `standalone/Roksal-demo.html` (ena datoteka,
  odpira se z dvoklikom; demo podatki v brskalniku).
* **Zgodovina različic** — [`CHANGELOG.md`](CHANGELOG.md) (v3.2.0, v3.1.0, v3.0.0, v2.9.0 …).
* **CI** — `.github/workflows/ci.yml`: sintaksa, zagon strežnika, preverjanje `/api/health`, `e2e.js`
  in gradnja samostojne različice ob vsakem pushu v `main`.

## Zagon

```bash
cd roksal
npm ci             # Node.js 22; namestitev iz zaklenjenih različic
npm start          # http://localhost:3000
```

Ob prvem zagonu se baza samodejno ustvari v `data/roksal.db` in napolni z demo podatki.
Za delo v oblaku ali na strežniku z PostgreSQL nastavite `DATABASE_URL` (glej [`NEON-VERCEL.md`](NEON-VERCEL.md)) —
takrat SQLite ni potreben.
**Pozor:** brisanje `data/` trajno odstrani lokalne podatke. To uporabite samo za izolirano demo bazo, nikoli za produkcijo.

### Demo prijava

| Vloga | E-pošta | Geslo |
| --- | --- | --- |
| Vodja prodaje (admin) | `rok@roksal.si` | `demo123` |
| Prodaja | `nina@roksal.si` | `demo123` |
| Računovodstvo | `petra@roksal.si` | `demo123` |
| Monter | `igor@roksal.si` | `demo123` |

Vsaka vloga vidi svoj del aplikacije — monter na terenu dobi svoje termine in material **brez cen in marž**,
računovodstvo račune (izda, popravi, izvozi), prodaja vse prodajno, a računov ne piše. Pravila se preverjajo
na strežniku (403), UI pa gumbe le skrije — glej v2.8 spodaj.

## Kaj vsebuje

**Delo brez signala** — sporočilo s terena in evidenca se lahko shranita v brskalnik in ob vrnitvi povezave pošljeta iz računa avtorja. Vrsta je vidna na »Moj dan«; zavrnjeni vnosi ostanejo za pregled. Lokalna hramba ni varnostna kopija, pri izgubljenem odgovoru pa se vnos lahko podvoji.

**Ponudbe in opomniki** — v sporočilo se doda povezava, PDF ni samodejno pripet. Izid loči oddajo ponudniku, evidenco in napako; dostava ni potrjena. Status ponudbe in števec opomnikov se spremenita le po uspešni oddaji ponudniku, ne ob napaki ali zgolj zabeleženem poskusu. Ponovna oddaja iz Obvestil ne posodobi statusa ponudbe ali števca; po ročnem pošiljanju status preverite. Obstoječi stari zapisi niso samodejno popravljeni.

**Pošiljanje dnevnega povzetka** — aplikacija loči oddajo ponudniku od zgolj zabeleženega povzetka in napake; oddaja ne dokazuje dostave. Ob nejasnem odgovoru opozori na preverjanje pred ponovnim pošiljanjem.

**Pregled za pisarno** — dnevne postavke so na vrhu nadzorne plošče in povezave upoštevajo dostop do strani. Če dnevnega povzetka ni mogoče naložiti, se prikaže opozorilo in možnost ponovnega poskusa; prazni pregled ne pomeni, da je vse delo zaključeno.

**Čakalna vrsta na terenu** — prazna vrsta ne dokazuje, da je vse poslano; vidna so opozorila o lokalni shrambi, pravilnem računu in možnosti podvojenega vnosa ob izgubljenem odgovoru. Zavržek zahteva potrditev. Brez povezave je mogoče v vrsto shraniti samo sporočila in evidence, če lokalna shramba deluje; zajem in meritve potrebujejo povezavo.

**Skladišče na telefonu** — materiali so prikazani kot kartice z zalogo, enoto in minimumom brez vodoravnega pomikanja. Cena in upravljalne akcije sledijo pravicam vloge; ob izgubljenem odgovoru ostane na kartici možnost varnega preverjanja popravka.

**Naročilnice in obvestila** — naročilnico je treba poslati dobavitelju ločeno; gumb le po potrditvi spremeni status. Status obvestila ni dokaz dostave ali branja, »zabeleženo« ni poslano; neuspešen ponovni poskus pokaže napako.

**Delavnica** — izdani načrti in načrti v izdelavi so ločeni od osnutkov in ostalih. Na risbi in razrezni listi je opozorilo, naj monter in pisarna preverita mere in zadnjo izdano revizijo. Status izdaje in kontrolna mera ne pomenita ločene odobritve; aplikacija izdelave ne blokira.

**Moj dan** — naslednji prihajajoči termin je pred terenskimi orodji, tudi če je več kot teden dni oddaljen. Ob neuspešni osvežitvi urnika ali sporočil opozori na morebitne zastarele podatke in ponudi ponovni poskus. Monterjev domači zaslon: kaj ga danes čaka, navigacija in klic z eno potezo, štoparica,
kaj peljem (A4 paket), evidenca in sporočilo v pisarno; veliki gumbi in pošteno opozorilo brez signala (glej v3.3).

**Zajem s terena** — monter s telefona vnese fotografijo in mere za plan, material in montažo. Začetne vrednosti so primer, ročni vnos ni dokaz izmere: pred naročilom in izdelavo morata mere preveriti monter in pisarna. Aplikacija še ne beleži njune ločene odobritve in ne blokira nepreverjenih mer. Zajem zahteva povezavo (glej v2.9).

**Skica s terena** — monter riše s prstom po praznem listu, orodja pa vstavljajo stebre, deske, dimenzije
in simbole; shrani, natisne A4 ali kopira povzetek (glej v3.0).

**Montaža** — monterjev priročnik za objekt: pogoji pred začetkom (temperatura pod +5 °C ni dovoljena,
padec ≥ 1 cm/m, beton ≥ 6 cm), izračun desk, letev, distančnikov in stebrov po profilih ter opomniki,
ki jih narekujejo uradna navodila (5° rez, alu cev, 3 cm od roba); rezultat se zapiše v evidenco ali natisne A4 (glej v3.6).

**Garancijski list** — stranka ob prevzemu prejme dve strani A4: garancijski list (15 let na WoodCore
WPC deske, pogoji, kaj krije in česa ne, podpisa) in navodila za vzdrževanje (čiščenje, filci, praske,
zima, QR na uradna navodila); natisneš iz pisarne ali s terena, podatki se potegnejo iz naročila (glej v3.7).

**Vračilo materiala** — monter ob zaključku vpiše ostanek (material, količina), pisarna ga na strani
Skladišče s klikom *Knjiži* doda nazaj v zalogo; kartica *Zaloga pod minimumom* v enem kliku pripravi
osnutek naročilnice (glej v3.8 in v3.9).

**Garancijske prijave** — prijava stranke z GL- številko lista, fotografijami, številko `GP-letnik-zaporedna`,
statusom in rešitvijo; A4 zapisnik za stranko. Ko je prijava rešena, pisarna s klikom **Obvesti stranko**
pošlje sporočilo s povezavo do javne strani `/prijava.html?t=…`, kjer stranka brez prijave vidi opis,
potek in odgovor Roksala ter si zapisnik natisne ali shrani v PDF. Če prijava nima odgovora 7 dni,
pisarna to vidi na nadzorni plošči in v enem kliku pošlje **opomnik**; pošta gre prek Resenda
(`RESEND_API_KEY`), povezavo pa lahko pošlješ tudi kot SMS (glej v3.8, v3.9 in v3.10).

**Meritveni listi** — natisljivi A4 listi za **fasado, ograjo in teraso** za monterja brez telefona:
mere, skica v mreži 5 mm, kontrolni seznam in podpis; izpolnjen list se vnese v zajem ali skico (glej v3.2).

**Ponudbe** — pošiljanje stranki po e-pošti s povezavo za potrditev, tisk/PDF ponudbe A4 (glej v3.2).
Ponudba, ki ostane brez odgovora 7 dni, dobi v seznamu stolpec **Odgovor** in gumb **Pošlji opomnik**
(povezava do ponudbe + besedilo za SMS); vsa sporočila so na strani **Obvestila**, kjer jih lahko
znova pošlješ (glej v3.11).

**Ocena stranke** — ko je prijava rešena, stranka na svoji povezavi odda oceno 1–5 zvezdic in
neobvezen komentar; pisarna vidi zvezdice na seznamu, v podrobnostih in v KPI kartici *Ocena strank*
(glej v3.12).

**Planer** — tedenski pregled montaž po ekipah s povleci-in-spusti (glej v2.4).

**Nadzorna plošča** — aktivna naročila, odprte ponudbe z vrednostjo, mesečni prihodki, zapadli računi,
prihajajoče dobave in montaže, prodajni lijak po statusih, opozorila o nizki zalogi in kronologija aktivnosti.
Kartica **Dnevni povzetek** na enem mestu pokaže, kaj danes čaka pisarno (ponudbe, prijave, vračila,
zapadli računi, sporočila s terena, termini, ocene) in ga zna poslati po e-pošti (glej v3.12).

**Naročila** — celoten prodajni tok (povpraševanje → ponudba poslana → naročeno → dobava/montaža →
zaključeno), kupec, vrsta izdelka (terasa, ograja, fasada, pregradna stena, napušč), naslov, termin in vrednost.

**Kupci** — kartice fizičnih oseb in podjetij (B2B) z davčno številko, kontakti, naslovi,
številom naročil in skupno vrednostjo posla.

**Ponudbe** — samodejno številčenje (`PON-2026-0xx`), urejevalnik postavk (opis, količina, enota, cena)
z živim izračunom skupnega zneska, veljavnost in status (osnutek / poslano / sprejeto / zavrnjeno).

**Dobave in montaže** — planirane dobave materiala, montaže in ogledi z datumom, uro, ekipo
in statusom; prihajajoči termini so vedno na vrhu.

**Skladišče** — zaloga WoodCore desk, profilov, podkonstrukcije in pribora z enotami (m², m, kos),
ceno, minimalno zalogo in hitrim prilagajanjem zaloge (±) neposredno v tabeli.

**Opomniki in izkaz** — zapadli računi dobijo opomnik po lestvici (3 dni pred rokom, 3 in 14 dni po roku),
vsaka stopnja enkrat, plačilo pa jih ustavi; izkaz stranke pokaže odprto, zapadlo, povprečne dni do plačila
in delež pravočasnih plačil, natisne se A4 ali izvozi v CSV (glej v3.37).

**Računi** — račun je dokument, ne le številka: **postavke** z lastno stopnjo DDV, **popust na cel dokument**,
osnova in DDV se izračunata sami (nikoli se ne prepisujeta ročno). Iz **sprejete ponudbe** nastane račun v
enem kliku (**V račun**), iz nje tudi **avansni račun 30 %** — plačan avans se odšteje na končnem računu in
ostane povezan s ponudbo. Vsak račun ima **predogled in tisk/PDF** z glavo podjetja, kupcem, DDV po stopnjah
in zneskom za plačilo; **izvoz za računovodstvo** (CSV) bere DDV iz postavk, pri starih računih brez postavk
pa pojasni zasilni izračun 22 % (glej v3.36).

**Izmere iz fotografije → meritveni list** — prodajnik naloži fotografijo balkona, terase ali fasade,
označi eno znano mero (npr. višina ograje 100 cm), nato pa z **Orisom** klikne po vogalih (ali z
**Pravokotnikom** v dveh klikih). Klik se sam pripne na najbližji rob na fotografiji. Iz obrisa se
samodejno sestavi **meritveni list A4** v merilu z:
- **tlorisom** — obris z merami po stranicah, smerjo desk, nosilci in stebri, površino v m²,
- **pogledom** — dolžina, višina, število stebrov in polj z razmiki,
- **prerezom konstrukcije** — deska 140×25, nosilec 50×30, razmik in višina od tal,
- **fotografijo z meritvami**, količinami za ponudbo in oceno vrednosti.

List se izvozi v SVG, natisne ali shrani kot PDF, količine pa se z enim klikom pretvorijo v **ponudbo**
(postavke v m² / m / kos). Monterju tako ni treba več ročno skicirati tehnične risbe — dobi jo iz fotografije.
Vrste izdelkov: ograja, terasa, fasada, pregradna stena, napušč.

**Izmere iz fotografije (v1.7)** — ena referenca znane mere kalibrira fotografijo, oris
(vogali ali pravokotnik v dveh klikih) pa se spremeni v meritveni list A4. Oznake so narisane kot
prave kóte s puščicami in podaljški, razbremenjene prekrivanja (prioriteta: referenca → širina →
višina → ostalo), z **lupo 2,6×** za natančno postavljanje točk in povzetkom Širina / Višina /
Površina / Obseg. **Perspektiva (v1.9)** — poševna fotografija ni več ovira: s klikom na **štiri vogale znanega
pravokotnika** in vpisom njegove širine ter višine se izračuna homografija ravnine. Vse nadaljnje
mere (in celoten tloris na listu) se računajo v pravi ravnini, ne v pikslih — tako kot pri
ImageMeter Pro ali »calibrate« v Bluebeam. Nastavitev se shrani skupaj z izmero (`persp`),
kalibracija je izpisana tudi v naslovnem bloku meritvenega lista.

V urejevalniku (v1.8) so še: **vleka obstoječih točk** (z lupo in pripenjanjem), **razveljavi/ponovi**
(Ctrl+Z / Ctrl+Shift+Z), **veriga meritev** (klikajte po stebrih — vsak razmik se izmeri sam),
**Shift** za vodoravno/navpično zaklepanje in **vnos točne mere s terena** (fotografija da postavitev,
meter ali laser da številko; takšna mera dobi prednost in na listu oznako ✓). Meritveni list ima
merilo in trak meritev. Podrobnosti in kaj smo prevzeli od ImageMeter, Photo Measures in pravil
dimenzioniranja: `RAZISKAVA-meritve-UI.md`.

### v3.43 — PWA: ikona na zaslonu in delo brez povezave

* `manifest.webmanifest` + ikone (192/512, maskabilna): aplikacijo se doda na začetni zaslon in odpre
  brez naslovne vrstice brskalnika.
* `sw.js` predpomni lupino in vse datoteke iz `index.html` (skupaj z `?v=`); navigacija gre vedno najprej
  na omrežje, `/api/` se ne predpomnilni nikoli. Brez povezave se stran naloži, podatki pa ne lažejo.
* Nova različica **nikoli ne zamenja stare tiho**: pas »Na voljo je nova različica · Osveži / Pozneje«.
* Ob izdaji je treba dvigniti `CACHE` v `public/sw.js` — to preveri `tests/v343.test.js` (primerja z
  `APP_VERSION`), da se predpomnilnik ne »zatakne«.

### v3.44 — kanonični model konstrukcije (F0)

Risba ostane, kakršna je; ob njej nastane model, iz katerega bodo računani 3D, BOM in razrez:

* **`constructions` → `runs` → `parts`.** Vsak element ima berljiv stabilen ID (`P-A-3` steber, `deska140:K-01`
  kos razreza, `FX-V2` pritrdilo). Nizi nosijo dolžino, višino in — kjer je zabeležen — kot.
* **Model se gradi iz istega generatorja kot risba.** `cad/workshop-node.js` naloži `public/workshop.js`
  v peskovnik in kliče `wsFenceModel`/`wsDeckModel`; če bi model računal po svoje, bi migracija lahko
  tiho spremenila risbo.
* **Migracija** `node scripts/cad-migrate.js` je idempotentna; obstoječi elementi obdržijo ID in `created_at`.
* **Zastarelost:** sprememba načrta označi model (`stale: true`), `POST /api/cad/:id/rebuild` ga obnovi.
  Zastareli model ne kaže novih mer.
* Preizkus: `node tests/v344.test.js` (primerja model z generatorjem v brskalniku), `scripts/pg-smoke.js` (+8 preizkusov).

### v3.54 — 3D tam, kjer ga stranka vidi

3D predogled na **strani za potrditev ponudbe** in **slika v A4 ponudbi** zdaj nastaneta iz *iste
scene* kot 3D v Delavnici — iz modela iste revizije, po kateri se reže. Stranka na povezavi vidi
`model R15 · 16 stebrov · 90 desk`, v natisnjeni ponudbi pa je vektorska slika s podpisom revizije.
Če modela ni, stran pokaže približek in to pove; ponudba se natisne brez slike (brez izmišljene
risbe). Javni odgovor s sceno ne vsebuje nobene cene.

### v3.53 — vse pripravljeno do ključa

Do priklopa zunanjega modela manjka **samo `AI_API_KEY`**: osnovni naslov in ime modela
imata privzete vrednosti, ponudnik pa se ob ključu vklopi sam. `AI_ENABLED=0` je stikalo
za izklop (tudi ob prisotnem ključu).

* **`POST /api/ai/probe`** (admin) — en majhen klic, ki preveri, ali ključ dela; gre skozi
  proračun in se zabeleži. Brez ključa se **nič ne pošlje** in odgovor pove, kaj manjka
  (`ai_not_configured`). V Nastavitvah je gumb **Preveri ključ**.
* **Kartica »Ponudnik modela«** v Nastavitvah → AI proračun: kaj je pripravljeno, kaj manjka,
  kateri model in naslov bi se uporabila, kako se ponudnik izklopi.
* **Preizkus brez enega samega plačanega klica:** `tests/v353.test.js` požene adapter proti
  **lokalnemu posnemovalniku** (preveri naslov, `Authorization`, model, `response_format`,
  branje žetonov in 401) in **celo pot** na drugem strežniku z lastno bazo: model → shema →
  predogled, s ceno po ceniku (925 žetonov = 0,925 € pri 1 €/1k).
* `scripts/pg-smoke.js` **149 ✔ / 0 ✘** (+2).

### v3.52 — kaj model vidi: brez imena stranke, s pregledom pred pošiljanjem

Odločitev uporabnika: model ne potrebuje priimka stranke, mesečna meja naj bo **50 €**.

* **Naslov načrta se odreže** na ločilu (»Ograja 18 m – Hočevar« → »Ograja 18 m«).
  Model dobi sistem, revizijo, mere in odseke — brez strank, cen, IBAN-ov, e-pošte.
* **`GET /api/ai/prompt`** vrne točno besedilo, ki bi šlo k ponudniku (admin/prodaja; monter 403).
  V oknu modela je razdelek *Kaj bi šlo k ponudniku (pregled)* — človek vidi, preden pošlje.
* **Privzeta mesečna meja je 50 €** (bilo 10 €), v kodi in v Nastavitvah; cene na žeton
  ostanejo 0, dokler ponudnik ni priključen.
* Preizkus: `node tests/v352.test.js` (odrez imena v 4 primerih, pregled brez priimka in
  brez denarja, privzete meje brez baze, pravice, pregled v vmesniku), `scripts/pg-smoke.js`
  **147 ✔ / 0 ✘** (+4).

### v3.51 — predlog iz zahteve, potrditev ostane človekova (F3b, prvi del)

Človek v oknu modela vpiše, kaj bi spremenil (»naredi ograjo višjo na 130 cm«), dobi
**predlog + predogled razlike** in ga potrdi ali ne. Zunanji model še ni priključen —
in se ne vključi sam.

* **`cad/ai/schema.js`** — edina vrata med besedilom in orodjem: dovoljena orodja
  (`set_parameter`, `add_segment`, `remove_segment`), dovoljena polja iz `cad/tools.js`,
  tipi in oznake odsekov. Izmišljeno orodje, izmišljeno polje, »približno 130« ali odvečen
  argument se zavržejo **v celoti** in z razlogom.
* **`cad/ai/prompt.js`** — model dobi le povzetek načrta (naslov, sistem, revizijo, mere,
  odseke) in zahtevo; ne strank, cen, naslovov ali česar koli drugega iz baze.
* **`cad/ai/provider-external.js`** — edini kraj, od koder bi lahko šel plačan klic. Vklopi
  se šele ob **vseh štirih** nastavitvah (`AI_ENABLED=1`, `AI_API_KEY`, `AI_BASE_URL`,
  `AI_MODEL`) in ob `AI_PROVIDER=openai-compatible`; sicer ostane lokalni preizkuševalnik in
  status pove, kaj manjka. Brez tega noben razvojni zagon ne more porabiti denarja.
* **V oknu „Uredi model“** je polje *Povej, kaj bi spremenil*: predlog izpolni polje in
  vrednost, pokaže razliko, porabo (žetoni, €) in ostane pri tem — **Potrdi** pritisne človek.
  Nejasna zahteva počisti razliko in zaklene gumb; izčrpan proračun (402) pove, kje se meja dvigne.
* **`tests/ai-kakovost.test.js` (R11)** — 20 stavkov, kot jih napiše človek, z
  pričakovanimi izidi (15 jasnih · 4 nejasni · 1 zavrnjen zaradi mej). Test preveri tudi, da
  20 predlogov ne spremeni risbe: ista revizija, isti kosi, isti ID-ji. Ko se zamenja ponudnik,
  ta datoteka ostane ista — razlika v kakovosti je vidna takoj.
* Preizkus: `node tests/v351.test.js` (ponudnik privzeto ugasnjen, shema zavrača, privatnost
  navodila, predlog ne spremeni risbe, potrditev z `base_rev`, vmesnik), `scripts/pg-smoke.js`
  **143 ✔ / 0 ✘**.

### v3.50 — proračun in merjenje porabe (F4)

Vsak »pameten« klic gre skozi gateway, ki **pred** klicem preveri mesečno mejo in **po** njem
zabeleži porabo. Zunanjega ponudnika še ni — in brez odobritve modela tudi ne bo.

* **`cad/ai/gateway.js`** — meja (opravila in €), merjenje (žetoni, cena po ceniku tistega
  trenutka), `blocked` vrstica za zavrnjen poskus (ne porabi opravila). Privzeto **200 opravil
  in 10 € na mesec**; meja **0** pomeni izklopljeno.
* **`POST /api/ai/run`** — opravila `ping` (preizkus merjenja) in `cad.edit` (predlog spremembe
  modela). Za `cad.edit` je predlogu **vedno priložen predogled** z `base_rev`; predlog ne
  spremeni risbe, uporabo potrdi človek. Vrstica v `ai_runs` pove opravilo, ponudnika, žetone,
  ceno, kdo in kdaj.
* **`GET /api/ai/budget`, `GET /api/ai/usage`, `PUT /api/ai/budget`** (meje piše le admin).
  Odgovor vsebuje `external: false`, dokler ponudnik ni priključen — vmesnik torej ne more
  lagati o porabi.
* **Zunanjega klica ni.** Ponudnik je deterministični razčlenjevalnik
  (`cad/ai/rules.js`: »naredi ograjo višjo na 130 cm« → `set_parameter height_cm 130`), zato je
  merjenje ponovljivo in brez mreže. Cene so privzeto **0 €/1k žetonov**; ko bo v F3b priključen
  pravi model, se vpišejo cene in poraba se začne šteti v denarju.
* **Nastavitve → „AI proračun in poraba“** — obdobje, opravila, žetoni, poraba, meje (admin),
  gumb **Preizkusi merjenje**, zgodovina zadnjih opravil. Ob izčrpani meji vmesnik pove, kaj
  storiti, ne tihe napake.
* Preizkus: `node tests/v350.test.js` (meja pred klicem, 402, zavrnjen poskus ne porabi
  opravila, cena po ceniku, predlog ne spremeni risbe, pravice, vmesnik), `scripts/pg-smoke.js`
  **143 ✔ / 0 ✘** (+8, samo branje).

### v3.49 — vmesnik za orodja nad modelom (R9)

Orodja iz v3.47 so bila dostopna le prek API-ja. Zdaj imajo obraz: človek izbere, kaj bi
spremenil, **vidi razliko** (mere, elementi, kosi, material) in šele nato potrdi.

* **Gumb „Model“ na kartici načrta v Delavnici** odpre okno z izbiro polja in novo vrednostjo,
  gumboma **Predoglej** in **Potrdi spremembo**, razliko po poljih in zgodovino korakov na tem načrtu.
* **Predogled nič ne zapiše**; „Potrdi“ je do predogleda zaklenjen. Potrditev gre vedno z
  `base_rev`, ki ga vrne predogled — tuje spremembe se ne prepišejo.
* **Zastarela podlaga (409)** je v vmesniku povedana z besedilom („risba je bila medtem
  spremenjena — predoglejte znova“), gumb pa se znova zaklene; nobene slepe ponovitve.
* **Razveljavitev iz zgodovine** je nova revizija z razlogom, nikoli prepis; drugi klik istega
  koraka vrne 409.
* Imena polj se ravnajo po sistemu (pri terasi je „višina“ **globina**, pri fasadi razmik
  podkonstrukcije) — napačno ime bi človeka zavedlo pri vnosu.
* Monter gumba ne vidi (orodja so zanj 403); v samostojni različici brez strežnika okno pošteno
  pove, da ni na voljo.
* Preizkus: `node tests/v349.test.js` (predogled ne zapiše ničesar; razlika vidna v brskalniku;
  potrditev dvigne revizijo z razlogom „vmesnik Delavnice“; razveljavitev skozi gumb = nova
  revizija, druga 409; tuja sprememba med predogledom = 409 z razumljivim sporočilom; monter brez
  gumba). `scripts/pg-smoke.js` ostaja **135 ✔ / 0 ✘** (bere samo).

### v3.48 — DXF razrezni list (F5)

Žaga dobi datoteko, ki jo odpre neposredno, namesto prepisovanja mer z risbe.

* **`GET /api/cad/:id/dxf`** — DXF R12 (AC1009) v milimetrih; vsak kos je pravokotnik prave dolžine
  z oznako (profil, dolžina, ID elementa). Plasti `KOSI`, `OZNAKE`, `GLAVA`; vsebina v celoti ASCII.
* **Dolžine kosov se ujemajo z modelom na ± 1 mm** (preizkus to preveri za vsak kos posebej).
* **Zastarel model se ne izvozi** (409) — žaga ne sme dobiti starega razreza; po `rebuild` izvoz deluje.
* **Brez optimizacije razporeditve** — kosi so v vrstah po vrstnem redu modela; razrez ostane v Delavnici.
* V 3D predogledu ponudbe je gumb **DXF za žago**.
* Preizkus: `node tests/v348.test.js`, `scripts/pg-smoke.js` (+5 preizkusov).

### v3.47 — orodja nad modelom (F3a)

Vsaka sprememba modela gre skozi tri korake: **predogled → uporaba → razveljavitev**. Vse tri dela strežnik,
risba pa ostane vir resnice.

* **`POST /api/cad/:id/preview`** — razlika po poljih, število elementov in kosov ter cena pred/po; nič ne
  zapiše. **`POST /api/cad/:id/apply`** — nova revizija z razlogom, `base_rev` varuje pred tujo spremembo,
  model se zgradi znova. **`POST /api/cad/:id/tool/:runId/undo`** — povrne prejšnje mere kot novo revizijo.
* **`GET /api/cad/:id/bom`** — kosovnica iz modela: dolžine iz razreza, palice iz oznake palice, cene iz
  profilov, pritrdila prek tabele `WS_FXL`.
* **Nova tabela `tool_runs`** (predlog, prej, potem, kdo, kdaj, razveljavljeno); vsak korak gre tudi v dnevnik.
* **Brez klica na jezikovni model** — F3a je deterministična; AI bo v F3b le predlagal klic teh orodij, meje in
  zapis ostanejo v `cad/tools.js`. Brez proračuna (F4) ni samodejnih klicev.
* Uporabniškega vmesnika še ni (načrt R9); orodja so dostopna prek API-ja, monterju 403.
* Preizkus: `node tests/v347.test.js`, `scripts/pg-smoke.js` (+7 preizkusov, brez pisanja v podatke).

### v3.46 — 3D iz modela (F2)

3D predogled ni več svoja geometrija: scena pride iz modela, torej iz iste revizije kot 2D risba.

* **`GET /api/cad/:id/scene`** (admin/prodaja) vrne škatle v metrih, števila (`stebri`, `deske`,
  `letve`, `nosilci`), razpon, revizijo in oznako zastarelosti. Sceno sestavi isti generator, po katerem
  se riše (`wsFenceModel`/`wsDeckModel`), zato se števila **ne morejo** razlikovati od risbe in razreza.
* **Zastarel model ostane pri starih merah** in to pove; po `POST /api/cad/:id/rebuild` se scena premakne
  na novo revizijo skupaj z risbo.
* **Brskalnik samo riše:** `Quote3D.mountBoxes(canvas, boxes)`; brez strežnika (samostojna različica,
  izpad) ostane dosedanji `Quote3D.mount` iz parametrov risbe.
* Opomba v sceni pove, česa 3D ne prikaže (pritrdila) in da so nizi L-balkona postavljeni v ravno vrsto,
  ker risba kota med nizi še ne hrani.
* Preizkus: `node tests/v346.test.js` (3D = model = razrez za vsako konstrukcijo, zastarelost, pravice,
  izris v brskalniku), `scripts/pg-smoke.js` (+5 preizkusov).

### v3.45 — profili in palice iz baze (F1)

Doslej so bile širine desk, dolžine palic, cene in pakiranja v `public/workshop.js`; vsaka sprememba
dobaviteljeve cene je zahtevala novo izdajo. Zdaj so v tabeli `profiles` in jih pisarna popravi sama
(Nastavitve → **Profili in palice**). Risba se ne spremeni.

* **Preliv, ne prepis.** `public/profiles.js` vrednosti iz baze prelije v `WS_P`/`WS_W`/`WS_BARPACK`/`WS_PACK`.
  `workshop.js` bere profile na 26 mestih; prepis teh mest bi pomenil, da lahko eno ostane staro in risba
  kaže drugo ceno kot BOM. Tako je koda ista, resnica pa je v bazi.
* **Konstante ostanejo seme** in edini vir brez strežnika (samostojna različica, monter) — tam preliv tiho
  odpove in risba uporabi kodo, kot doslej.
* **`GET /api/profiles`, `PUT /api/profiles/:key`** (admin/prodaja; monter 403, ker so cene denar).
  Meje: palica 300–12.000 mm, širina 10–600 mm, pakiranje 1–1000, cena ≤ 5000; vsak prepis gre v dnevnik.
* **Sejanje** `node scripts/profiles-seed.js` je idempotentno, seme pa je izvoženo iz konstant prek
  `value()` (`cad/workshop-node.js`) — seme in risba se ne moreta razhajati. V novem okolju teče za
  `scripts/pg-migrate.js` (tabela je prazna, dokler je ne napolni seme); obstoječih vrstic ne prepisuje.
* **Neaktiven profil** ostane v obstoječih risbah, le za nova dela se ne ponudi.
* Preizkus: `node tests/v345.test.js` (baza == koda po vseh poljih, idempotentno sejanje, sprememba palice
  spremeni razrez v brskalniku in vrnitev ga vrne, meje/pravice), `scripts/pg-smoke.js` (+7 preizkusov).

### v3.42 — Soll–Ist ure (proračun ur proti zabeleženemu času)

* **Iz ponudbe, ne iz kataloga.** Vrednost montažnih postavk (cena − nabavno, če je vpisano) ÷ urna postavka =
  **proračun ur**: koliko ur cena dela še pokrije. Z vpisano prodajno ceno ure (Nastavitve) so to
  **načrtovane ure** in prikaz pokaže razliko v odstotkih. Kjer ponudba montažne postavke nima, piše
  *»ocena ni na voljo«* — številke si ne izmišljujemo.
* **Razlog pri urah** se prepiše iz opomb, ki so jih ljudje vpisali ob vnosu časa.
* Vidi se v *Času in marži*: karta s seštevkom, stolpec **Ure** po naročilih in blok v razčlenitvi posla
  z izračunom (`1.440,00 € montaže ÷ 31,58 €/h`) ter odstotkom porabljenega proračuna.
* **Enote so ekipne ure**, enako kot pri »Delu«: ura je ura ekipe (dva monterja = dve postavki na uro).
  Postavka za proračun: nastavitev `money.labor_rate_eur` → povprečje ekip iz zabeleženih ur → »privzeto:
  dva monterja«; blok vedno pove, od koder je.

### v3.41 — en zaslon Nastavitve in prag donosnosti

* **Nastavitve v bazi, ne v kodi.** `#/nastavitve`: podatki podjetja in banke (gredo na vsak dokument in v
  UPN QR kodo), številčenje dokumentov (predpona, cifre, letni števec) in prag donosnosti naročila.
  Veljavnost: nastavitve → okolje (`COMPANY_*`) → privzeto; pri vsakem polju piše, od kod je vrednost.
  IBAN se preveri s kontrolno številko (mod 97), spremembe pa gredo v dejavnost s staro in novo vrednostjo.
  Piše lahko le administrator.
* **Prag donosnosti pri ponudbi** (`money.min_order_eur`, `money.travel_cost_eur`, 0 = izklopljeno):
  pod pragom se pod seštevkom postavk pokaže **opozorilo, ne blokada** — priprava in pot pobereta dobiček.
  Ista meja je označena na seznamu ponudb in v Času in marži.

### v3.40 — žig stanja na papirju in posnetek ob potrditvi

* **Kdor dobi list v roke, vidi, ali sme rezati.** Risba, lista razreza, nalepke, Excel in CSV nosijo
  stanje iz kontrolnega seznama: `OSNUTEK — NI POTRJENO ZA IZDELAVO`, `POTRJENO Z IZJEMAMI · Rn`
  ali `POTRJENO ZA IZDELAVO · Rn` (z datumom, imenom in virom podatkov).
* **Potrjeno je le potrjeno.** Izpolnjene točke seznama niso potrditev — načrt, ki ga pisarna ni
  potrdila, ostane osnutek in to piše tudi na papirju.
* **Posnetek izračuna ob potrditvi** (`drawings.snapshot`): izvozi za delavnico se delajo iz modela v
  trenutku potrditve, ne iz živih podatkov. Če se cene ali količine medtem spremenijo, list to izpiše
  (`Material (€) 2.810 → 2.930`), izvoz pa ostane pri izdanem stanju; za novo stanje je treba izdati
  novo revizijo. Revizija ali sprememba mere počisti potrditev **in** posnetek.

### v3.39 — UPN QR na računu in opominu, »pripravljeno za izdelavo«, meritveni list

* **UPN QR po standardu ZBS (`public/upn.js`).** Račun ima pod podatki o plačilu kodo, ki jo stranka
  poskenira v mobilni banki: znesek, sklic `SI00 + zadnjih 8 cifer` in IBAN se vpišejo sami. Koda ima
  **20 polj, ločenih z LF**, znesek v centih (11 cifer), rok `DD.MM.LLLL` in **kontrolno vsoto dolžin**
  (3 cifre); zapisana je v **ISO-8859-2**, zato č/š/ž ostanejo en bajt in ime »Hočevar« pride pravilno.
  Podatke prejemnika (ime, ulica, kraj, IBAN, banka, koda namena) vrne `GET /api/finance/config` iz okolja
  (`COMPANY_STREET`, `COMPANY_CITY`, `COMPANY_IBAN`, `COMPANY_PURPOSE_CODE`) — nič ni trdo zapisano.
  Dokler `COMPANY_IBAN` ni nastavljen, je v demu **preizkusni IBAN** (prestane mod 97), zato dokument nosi
  opozorilo *»Preizkusni IBAN — koda ni za pravo plačilo.«*
* **Znesek v kodi se ujema z zneskom na papirju.** S postavkami se koda izdela iz seštevka postavk, pri
  avansu iz »za plačilo«, pri uvoženem računu brez postavk iz shranjenega zneska — tak dokument zdaj tudi
  izpiše ta znesek z opombo, da razčlenitev DDV ni znana (prej je kazal 0,00 €).
* **Opomin s QR.** V opomniku je gumb **Natisni opomin s QR**: A4 z besedilom stopnje, tabelo plačila in
  kodo. Opomin še vedno **ne obračuna obresti** — to na dokumentu piše.
* **Kontrolni seznam »Pripravljeno za izdelavo«.** Pred razrezom načrt dobi sedem točk: mere linije in
  višine, pravila programa (R1–R6), kosi s kodami, povezava z naročilom in stranko, izmera ali kontrolna
  mera, **vsota odsekov = skupna dolžina (±1 cm)** in izdana revizija. **Lista razreza, Excel in CSV so
  zaklenjeni**, dokler seznam ni potrjen; točko, ki je ni mogoče izpolniti, je treba označiti **z razlogom**
  (vsaj 5 znakov) — strežnik to preveri, zapiše kdo/kdaj in doda v dejavnost. Potrditev velja za eno izdajo:
  sprememba mere, sistema ali nova revizija jo razveljavi (`POST`/`DELETE /api/drawings/:id/ready`).
* **Meritveni list za ograjo** ima nove vrstice: način pritrditve (od zgoraj / na čelo plošče / stenska
  konzola), **debeline slojev pri bočni montaži**, okapnica/žleb in kam se steka voda, **padec poda**,
  **vagres / referenčna linija** in tabelo **fotografij detajlov, kjer je pri sliki zapisano, katero mero
  potrjuje**; v kontrolnem seznamu lista so dodane štiri postavke (vsota odsekov, debeline slojev, padec,
  fotografija ↔ mera).
* **Preizkus, ki kodo res prebere:** `tests/upn-qr.test.js` in `tests/v339.test.js` dekodirata kodo s
  **posnetka natisnjenega dokumenta** (jsQR) in primerjata znesek v kodi z zneskom na papirju; test
  preveri tudi zaklep izvozov, izjemo brez razloga in razveljavitev ob novi reviziji.
* **Omejitev:** oznake **ECI 4** v kodi ni (knjižnica qrcode-generator je ne zna zapisati) — bajti so
  pravilni. Pred trditvijo »deluje v vseh bankah« je treba kodo preizkusiti v NLB Klik, OTP in Delavski
  hranilnici; v seznamu stanja je zato funkcija označena kot **delno**.

### v3.38.1 — Popravek za PostgreSQL

* **Ustvarjanje ponudbe v oblaku.** Na Neonu je `POST /api/quotes` vrnil 500
  (*invalid input syntax for type integer: ""*), ker `normalize()` ni poznal novih celoštevilskih polj
  `code_required` in `code_attempts`. Obe sta dodani v `NUM_FIELDS`, zato gresta v bazo kot 0/1 tudi v
  PostgreSQL. Preverjeno lokalno (SQLite) in v oblaku (`scripts/pg-smoke.js`: 83/83).
* **Oblak.** Shema v Neonu je dopolnjena (`node scripts/pg-migrate.js`), ponudba PON-2026-043 ima v
  demu dva razdelka in vklopljeno kodo, iz baze so pobrisane preizkusne ponudbe.

### v3.38 — Razdelki v ponudbi, fotografija računa, potrditev s kodo

* **Razdelki v ponudbi (P1-5).** Urejevalnik postavk ima gumb **Dodaj razdelek**: vrstica z nazivom
  (»1. Material in dobava«, »2. Izvedba na objektu«) samo razdeli postavke. Razdelek **ni postavka** —
  ne šteje v skupni znesek, ne pride v račun iz ponudbe, pri seštevanju količin in pri marži se
  preskoči, oštevilčenje postavk pa teče naprej samo po dejanskih postavkah. V seznamu ponudb stolpec
  *Postavk* pokaže še število razdelkov (»5 · 2 razdelka«), na potrditveni strani in v tiskanem PDF pa
  je razdelek naslov skupine. V pogojih potrditve (`terms_hash`) je razdelek zapisan z zastavico
  `section: true`, zato se hash ob potrditvi ne spremeni.
* **Fotografija računa pri drugih stroških (P2-2).** V marži naročila je gumb **Skeniraj račun**:
  fotografirate račun (kamera telefona ali datoteka), vpišete znesek, dobavitelja in datum. Slika se pred
  pošiljanjem **pomanjša v brskalniku** (do 1000 px, JPEG), strežnik sprejme le PNG/JPG/WEBP do ~500 kB
  (`COST_PHOTO_MAX`) in ob preveliki ali napačni datoteki vrne razlago (413/400), ne splošne napake.
  Strošek dobi vir `racun` in ikono dokumenta; fotografija se odpre v povečavi. **OCR ni vgrajen** —
  znesek prepiše človek, aplikacija tega ne skriva.
* **Potrditev ponudbe s kodo po e-pošti (P2-3).** Gumb z **ključavnico** na ponudbi vklopi zahtevo po
  kodi. Kupec na potrditveni strani vpiše ime, se podpiše in vnese **šestmestno kodo**, ki jo prejme po
  e-pošti (`POST /api/public/quote/:token/code`). Koda velja `QUOTE_CODE_TTL_MIN` (10 min), shranjena je
  kot sha256 od `žeton:koda`, uporabi se **enkrat**, po **5 napačnih poskusih** je potrditev blokirana,
  ponovno pošiljanje pa ima 45-sekundni premor (429). Naslov kupca je v odgovoru zamaskan
  (`fr***@siol.net`). Brez nastavljene pošte se v demu koda pokaže na strani z jasno oznako; v pravi
  namestitvi gre po e-pošti. Po potrditvi se zabeleži `verified_by: email_code` in stran pove, da je bila
  potrditev zavarovana s kodo. Zavrnitev zaradi napačne kode pusti gumb aktiven — kupec popravi vnos in
  poskusi znova brez osvežitve strani.
* **Demo.** Ponudba PON-2026-043 ima dva razdelka in vklopljeno kodo (v demu se koda izpiše na strani);
  različici B in C dobita razdelka skupaj s postavkami, razdelek brez postavk pa se pri različici »samo
  dobava« ne prikaže.
* **Test `tests/v338.test.js`**: razdelka se shranita in ne štejejo v vsoto (250 €), pogled in
  `terms_hash` ostaneta enaka, fotografija računa (shranjena, vir, 400 za GIF, 413 za preveliko,
  ohranjena pri urejanju), koda (201 ob pošiljanju, 429 premor, 400 brez kode, 403 napačna koda s
  številom poskusov, 200 s pravilno kodo in `verified_by`, 409 ob drugem poskusu), UI (razdelek v
  urejevalniku ne spremeni vsote, stran za potrditev s kodo in razdelkom).

### v3.37 — Opomniki, izkaz stranke in prošnja za oceno

* **Opomniki po lestvici (P1-3).** Tri stopnje: **3 dni pred rokom** (prijazen opomnik),
  **3 dni po roku** (prvi opomnik) in **14 dni po roku** (drugo opozorilo z opozorilom o zamudnih
  obrestih in možni prekinitvi del). Vsaka stopnja se pošlje **enkrat**; ponoven poskus iste stopnje
  strežnik zavrne (409). **Plačilo ustavi vse nadaljnje opomnike.** Sporočilo ima znesek, sklic, IBAN,
  rok in številko računa; besedilo lahko pred pošiljanjem uredite, aplikacija pa **ne obračuna obresti
  sama** — to pove tudi v namigu. Opomnik se zabeleži ob uspešni oddaji ponudniku pošte in tudi v
  namestitvi brez pošte (takrat je pripravljeno za ročno pošiljanje).
* **Nadzorna plošča in seznam.** Kartica *Računi za opomnik* pove, koliko računov je na vrsti in kako
  stara je najdaljša zamuda; v seznamu računov stolpec **Zapade** pokaže zamudo, število in stopnjo
  opomnikov ter gumb **Opomnik**.
* **Izkaz stranke (P1-4).** Iz kartice kupca: izdano / plačano / odprto / zapadlo, **povprečni dnevi do
  plačila**, **delež pravočasno plačanih** in najdaljša zamuda. Izkaz se natisne kot A4 (»Izkaz odprtih
  postavk«) ali izvozi v CSV. Kartica kupca opozori tudi na zapadle račune. Datum plačila se zapiše ob
  označitvi »plačano« in se kasneje ne prepiše.
* **Prošnja za oceno (P2-8).** Gumb na plačanem računu pripravi kratko sporočilo s povezavo do ocen;
  brez povezave (nastavitev `GOOGLE_REVIEW_URL` ali ročni vnos) sporočila ni mogoče poslati, pred
  plačilom pa strežnik vrne 409. Ocene se v aplikaciji ne zbirajo — prošnja je samo sporočilo.
* **Pošteno označeno:** *prošnja za oceno* je v javnem seznamu funkcij označena kot **delno**, ker
  povezavo in pošiljanje pripravi pisarna, aplikacija pa odziva strank ne meri.
* **Test `tests/racuni-opomini.test.js`**: lestvica 1–3, enkratna stopnja (409), plačilo ustavi opomnike,
  izkaz (izdano 2 020 € · plačano 1 440 € · odprto 580 € · pravočasno 33 % · povprečno 20 dni),
  prošnja za oceno le po plačilu in le s povezavo, UI (gumb, čipi stopenj, kazalniki in natisljiv izkaz).

### v3.36 — Denar: račun iz ponudbe, avans, DDV po postavki

* **Račun kot dokument.** Račun ima postavke (`items`), vsaka s svojo stopnjo DDV (22 %, 9,5 %, 5 %, 0 %),
  popust na cel dokument in opombo. Osnova, DDV in skupni znesek se izračunajo na strežniku iz postavk —
  enak izračun teče v brskalniku, zato seštevek v urejevalniku in na dokumentu ne moreta razhajati.
* **V račun iz ponudbe.** Na ponudbi s statusom *Sprejeto* je gumb **V račun**: postavke se prepišejo,
  številka računa se dodeli sama (`RAČ-letnik-zaporedna`), rok plačila izbereš v modalnem oknu.
  Iz nesprejete ponudbe računa ni mogoče izdati (strežnik vrne 409 s pojasnilom).
* **Avans 30 % (P1-2).** Isti gumb zna izdati **avansni račun** za izbrani odstotek ponudbe; znesek je
  točno zaokrožen (osnova + DDV = avans, brez centnih razlik), dokument ostane povezan s ponudbo.
  Ko je avans **plačan**, se na končnem računu odšteje in v opombi pove, po katerem dokumentu.
* **DDV po postavki (P2-1).** DDV se ne računa več pavšalno po 22 % od zneska: vsaka postavka nosi svojo
  stopnjo, dokument prikaže **DDV po stopnjah** (osnova in DDV za vsako), popust pa kot ločeno vrstico
  vmesnega seštevka. Izvoz za računovodstvo ima stolpce *DDV 22 %*, *DDV druge stopnje*, *DDV skupaj*,
  *odštet avans* in *stopnje DDV*; stari računi brez postavk se izračunajo po 22 % in so v vrstici označeni.
* **Tisk/PDF računa.** Predogled v novem oknu (gumb **Predogled** v urejevalniku ali ikona na seznamu):
  glava Roksala, kupec z ID za DDV, projekt, plačilni podatki s sklicem, postavke, seštevek z DDV po stopnjah,
  odšteti avans, opomba in noga z garancijo; »Natisni / shrani kot PDF« uporabi natisni slog.
* **Demo podatki** imajo postavke (tudi en račun namenoma brez njih in en avansni račun), da je razlika
  med dokumentom in starim zapisom vidna takoj.
* **Test `tests/racun-dokument.test.js`**: avans 30 % = 124,35 € od ponudbe 414,50 €, končni račun 290,15 €;
  DDV po stopnjah (22 % + 9,5 %) in 10 % popust (416,70 € brez avansa); 409 pri nesprejeti ponudbi;
  UI (gumb V račun, urejevalnik z živim seštevkom, dokument s kupcem in obema stopnjama DDV).

### v3.4 — Delo brez signala

* **Čakalna vrsta v telefonu** (IndexedDB): sporočilo s terena in evidenca montaže se brez povezave
  shranita lokalno in se **sama pošljeta**, ko se signal vrne. Fotografija gre zraven.
* **Vidno in pošteno**: rdeča vrstica z »N vnosov v telefonu čaka na pošiljanje« in gumbom *Pošlji zdaj*,
  rumena vrstica na »Moj dan«, ikona ure s števcem v zgornji vrstici in zaslon **Čakalna vrsta**
  (kaj je, kdaj, zavrzi/pošlji, razlog zavrnitve).
* **Zagon brez povezave** ne pokaže več vgrajenih demo podatkov: prikaže »Ni povezave s pisarno« s
  številom vnosov, ki čakajo, in gumbom *Poskusi znova* (prijava ostane).
* Zajem, meritve in skica v vrsto **ne** gredo — ti vnosi potrebujejo odgovor strežnika, zato tam ostane
  jasno opozorilo »počakaj na signal«.

Podrobnosti: [`BREZ-SIGNALA-v3.4.md`](BREZ-SIGNALA-v3.4.md).

### v3.3 — Moj dan: zaslon, napisan s perspektive monterja

Monter ob prijavi ne pristane več na statistiki prodaje, ampak na **`#/dan`** — enem zaslonu za teren:

* **Kartica = objekt**: ura, delo, naslov, stranka, ekipa, opombe in največ šest velikih gumbov —
  **Navigiraj** (Google Maps), **Pokliči** (`tel:`), **Začni/Ustavi** (ista štoparica kot v *Čas in marža*),
  **Kaj peljem** (terenski paket A4), **Evidenca** (fotografije pred/po, podpis), **Sporoči**.
* **Naslednji termin** je označen, dan je razdeljen na *Danes / Jutri / Ta teden*, dnevi brez dela pa so
  povedani v eni vrstici (»naslednje delo je 30. 11. ob 07:00«), ne s praznim zaslonom.
* **Sporoči v pisarno** — manjka material, dodatno delo, ovira, stranka/dostop, opomba; po želji s
  fotografijo iz kamere. Pisarna dobi kartico **Sporočila s terena** na nadzorni plošči (Prevzemi / Rešeno),
  monter vidi stanje svojih sporočil (Novo → V prevzemu → Rešeno).
* **Veliki gumbi** (gumb *roka*) za delo z rokavicami in na soncu — izbira se zapomni.
* **Brez signala ni tihega preklopa na demo podatke**: rdeča vrstica *»Ni povezave s pisarno«*, jasno
  opozorilo, da vnos ni shranjen, in obrazec ostane izpolnjen.
* Postavka v bazi: `field_messages`; API `/api/field_messages` (monter odda sporočilo, pisarna ga prevzame
  in reši; monter stanja ne more spreminjati).

Podrobnosti: [`MOJ-DAN-v3.3.md`](MOJ-DAN-v3.3.md).

### v3.2 — Iz zajema v risbo in ponudbo, pošiljanje ponudbe, meritveni listi za tisk

Trije koraki, ki jih je manjkalo med terenom in pisarno:

* **Iz zajema naprej** — v zajemu s terena je pod planom kartica s povzetkom materiala in montaže
  (isti motor `wsCompute` kot Delavnica) ter gumbi **Ustvari delavniško risbo** in **Ustvari ponudbo**
  (`PON-2026-xxx`). Zajem ostane povezan — kartica izpiše »Risba #N« in »Ponudba #N«, v seznamu izmer pa
  sta povezavi shranjeni (`measurements.drawing_id / quote_id`). Ponoven klik = nova revizija risbe.
* **Pošlji ponudbo** — gumb ✉ v seznamu ponudb: prejemnik, zadeva, sporočilo in povezava za potrditev;
  strežnik ustvari `accept_token`, zapiše obvestilo (`notifications`, e-pošta/ponudba), označi ponudbo kot
  **poslano** (`sent_at`, `sent_to`) in vrne povezavo. V istem oknu **Natisni / PDF** — ponudba A4 z glavo,
  kupecem, objektom, postavkami, DDV 22 %, opombami in nogo (veljavnost, TRR, sklic).
* **Meritveni listi** (`#/forms`) — za monterja, ki **nima telefona ali tablice**: doma natisne prazen list
  A4 za **fasado, ograjo ali teraso**, na objektu meri z metrom in piše vanj. List ima **glavo s podatki
  naročila in stranke**, polja, **enaka poljem v aplikaciji** (dolžina, višina, razmik stebrov/nosilcev,
  širina deske in reža, podlaga, sidra), tabelo odsekov/odprtin, **mrežo za skico 5 × 5 mm**, opombe,
  **kontrolni seznam**, polje »za pisarno — vneseno v aplikacijo« in podpisa. Trije listi se natisnejo
  skupaj (vsak na svoji strani) ali posamezno, s predogledom. Izpolnjen list se vnese v **Zajem s terena**
  ali **Skico** — mere so iste, zato ni prevajanja in izgube.

Podrobnosti: [`IZ-ZAJEMA-V-PONUDBO-v3.2.md`](IZ-ZAJEMA-V-PONUDBO-v3.2.md),
[`MERITVENI-LISTI-v3.2.md`](MERITVENI-LISTI-v3.2.md).

### v3.1 — Iz skice v delavnico in ponudbo

Skica ni več slepa ulica: v stranskem stolpcu je kartica **»Iz skice naprej«**.

* **Izpeljane mere** — dolžina, višina in razmik stebrov se preberejo iz risbe (dimenzije imajo prednost,
  sicer širina risbe in razpored stebrov); pri vsaki piše **vir**, vse tri je mogoče popraviti.
* **Material po risbi** — vrstice iz razrezne liste z kosi, palicami, maso in zneskom (monter vidi brez cen).
* **Opozorila** — razmik nad dovoljeno mejo (ograja 150 cm, nosilci terase 40 cm) opozori pred prenosom.
* **Ustvari delavniško risbo** (R1; ponoven klik = nova revizija) in **Ustvari ponudbo iz razreza**
  (`PON-2026-xxx` kot osnutek). Skica ostane povezana — v seznamu sta znački **„risba #“** in **„ponudba #“**,
  risbo pa odpreš kar iz skice.
* **Monter** vidi mere in popis **brez cen**; namesto risbe ima **»Oddaj skico v pisarno«**.

Ker prenos uporabi isti model kot Delavnica (`wsCompute`), so količine v skici, risbi, razrezu in ponudbi
identične. Podrobnosti: [`IZ-SKICE-V-DELAVNICO-v3.1.md`](IZ-SKICE-V-DELAVNICO-v3.1.md).

### v3.0 — Skica s terena: ročno risanje na praznem listu, z orodji, ki vstavljajo

Monter ne potrebuje več bloka in svinčnika (`#/sketch`): na telefonu riše **s prstom po mrežastem listu**,
a z orodji, ki **vstavljajo prave elemente** — stebre, deske, dimenzije, simbole in opombe.

* **Risanje**: pero, črta, pravokotnik, deska (debela črta v debelini deske), steber, simbol, opomba, brisanje,
  razveljavi/ponovi; mreža 25/50/100 cm, pripenjanje, merilo 30–140 px/m in merilna palica.
* **Vstavi po merah**: vpišeš dolžino in kot → deska, dimenzija ali **cela vrsta stebrov z izbranim razmikom**.
* **Kalibracija**: dvakrat klikni na dimenzijo in vpiši pravo mero z metra — po njej se premeri vsa risba.
* **Povzetek**: stebri, deske (+ skupna dolžina), dimenzije (+ najdaljša), simboli, opombe in opozorila
  (npr. »dimenzija ni preverjena z metrom«).
* **Izhod**: *Moje skice* (monter vidi svoje), **tisk A4** s popisom, **kopija povzetka** za SMS/Viber, izvoz SVG.

Podrobnosti in vzorec po ArcSite/MagicPlan: [`SKICA-v3.0.md`](SKICA-v3.0.md); prenos naprej v risbo in ponudbo: [`IZ-SKICE-V-DELAVNICO-v3.1.md`](IZ-SKICE-V-DELAVNICO-v3.1.md).

### v2.9 — Zajem s terena: iz fotografije do materiala, vijakov in montaže

Monterjev del aplikacije (`#/capture`): **slika + dve meri z metra → plan, material, vijaki in koraki
montaže**. V petih korakih (fotografija, mere, plan, material in vijaki, montaža) monter dobi:

* **plan narisan na fotografiji** v pravi perspektivi (stebri, deske) — namesto ročne skice,
* **razrezno listo** z istim motorjem kot delavnica (kosi, palice, odpadek, masa, vrednost),
* **vijačni načrt**: kateri vijak ali sidro, kam, na koliko cm, koliko kosov — s formulo pri vsaki vrstici,
  sidra glede na podlago (beton, opeka, les, ploščice, kovina, zemlja),
* **korake montaže** s številkami in kontrolnim seznamom ter seznam orodja,
* **preverjanje zaloge** v pravi enoti (palice, paketi) in opozorilo, kaj manjka,
* **zaupanje v izračun** (vir vsake mere, kontrola pri meri +2 %), **tisk A4** in **kopijo povzetka** za SMS/Viber.

Zajem se shrani v meritve, monter vidi svoje, pisarna vse; postopek in pravila:
[`ZAJEM-TERENA-v2.9.md`](ZAJEM-TERENA-v2.9.md).

### v2.8 — Pravice po vlogah in izvoz v računovodstvo

**Štiri vloge** (administrator, prodaja, računovodstvo, monter) z matriko pravic, ki se preverja na
strežniku — vsaka zahteva brez pravice vrne **403**, UI pa strani in gumbe zrcali (zaklenjena stran
pokaže ključavnico z razlago). Monter vidi **samo svoje termine** in material **brez cen**, štoparico
lahko zažene le na svojem terminu; računovodstvo račune izda in popravi (briše jih le administrator);
prodaja računov ne piše. Na strani **Računi** je gumb **Izvoz za računovodstvo**: obdobje in status,
predogled, seštevki ter CSV z osnovo, **DDV 22 %** in skupaj — podpičje, decimalna vejica in UTF-8 BOM,
da se v slovenskem Excelu odpre brez preoblikovanja. Podrobnosti, matrika in preizkusi:
[`VLOGE-IN-IZVOZ-v2.8.md`](VLOGE-IN-IZVOZ-v2.8.md).

### v2.7 — Naročilnice dobaviteljem iz razrezne liste

**Naročilnice** (`#/orders`) naredijo iz razrezne liste nakupovalni seznam: potreba po posameznem
profilu, zmanjšana za **zalogo** in **odprta naročila**, združena **po dobavitelju**. Naročilnica gre
skozi stanja *osnutek → poslano → delno prejeto → prejeto → zaključeno / preklicano*, ob prevzemu pa
se količina zapiše na postavko in **poveča zalogo** v skladišču. Vsaka naročilnica se natisne kot A4
dokument. Podrobnosti (in kaj smo prevzeli od ERP praks): [`NAROCILNICE-v2.7.md`](NAROCILNICE-v2.7.md).

### v2.6 — Čas montaže in marža po poslu

Na terminu zaženete **štoparico** (kartica v Planerju ali ikona ⏱ v vrstici *Dobav in montaž*), ure pa
lahko vpišete tudi **ročno** za nazaj. Nova stran **Čas in marža** (`#/margins`) pokaže po naročilih:
prihodek (zadnja sprejeta ponudba), material po **nabavni ceni postavk**, strošek dela (ure × urne
postavke ekip), druge stroške (prevoz, oder …) in **maržo** v evrih in odstotkih. Klik na vrstico
odpre razčlenitev s postavkami, vsemi vnosi časa in stroški. Podrobnosti in formule:
[`CAS-MARZA-v2.6.md`](CAS-MARZA-v2.6.md).

### v2.5 — Obveščanje stranke iz termina (SMS / e-pošta)

Iz vsakega termina (v seznamu **Dobave in montaže** ali na kartici v **Planerju**) odprete dialog
**Obvesti stranko**: SMS ali e-pošta, prejemnik iz kartoteke (in urejljiv), slovenske predloge
(opomnik, potrditev, prestavitev, zaključek, prosto sporočilo) s polji `{ime}`, `{datum}`, `{ura}`,
`{naslov}`, `{ekipa}`, predogled sporočila in števec dolžine SMS. Gumb **Obvesti** v planerju
pripravi opomnik za vse še neobveščene termine izbranega tedna. Vsako obvestilo se zabeleži
(status `Zabeleženo`, ker v demo namestitvi ni ponudnika) in termin dobi **zvonec**; kartica
*Zadnja obvestila* hrani zgodovino. Resnično pošiljanje se vklopi z `SMS_WEBHOOK_URL` /
`MAIL_WEBHOOK_URL`. Podrobnosti: [`NOTIFIKACIJE-v2.5.md`](NOTIFIKACIJE-v2.5.md).

### v2.4 — Planer montaž (teden, ekipe, vlečenje)

Nova stran **Planer** (`#/planer`): mreža *ekipe × dnevi* za izbrani teden, kartice terminov z uro,
vrsto (dobava / montaža / ogled) in člani ekipe. Kartice **povlečete** v drug dan ali k drugi ekipi —
sprememba se takoj shrani (ob napaki se vrne). Naročila brez termina so v pasu **Neplanirano**;
povlecite jih v teden in termin se ustvari. Klik na kartico odpre obrazec, prazna celica pa ponudi
**+** z prednastavljenim datumom in ekipo. Deluje z miško in s prstom, mobilno mreža drsi.
Podrobnosti: [`PLANER-v2.4.md`](PLANER-v2.4.md).

### v2.3 — 3D / živa povezava za stranko

Na strani za potrditev je nova kartica **Predogled v živo**: stranka vrti svojo konstrukcijo v 3D
(miška ali prst), izbere izvedbo (teak / rjava / antracit) in vidi mere ter število kosov. Model se
sestavi **iz istih parametrov kot delavniška risba** — ograja 18 m pokaže 16 stebrov in 90 desk,
terasa 27 desk in 11 nosilcev. V pisarni je isti predogled v *Ponudbe → Različice → 3D predogled*,
risbo pa ponudbi dodelite v obrazcu (*Delavniška risba*). Brez zunanjih knjižnic, deluje tudi v
samostojni različici. Podrobnosti: [`3D-ZIVA-POVEZAVA-v2.3.md`](3D-ZIVA-POVEZAVA-v2.3.md).

### v2.2 — Revizije ponudbe A/B/C

Ena ponudba, več izvedb: pri ponudbi kliknete ikono **Različice** in dobite pregled **A / B / C** z
opisom »kaj je drugače«, zneskom in **razliko proti osnovni** (`+225,00 €`). Gumb *Ustvari* naredi
novo različico s kopijo postavk (do F). V seznamu ponudb je pri skupini prikazana najnovejša (ali
potrjena) različica z oznako `A/B/C`; stranka na isti javni povezavi dobi **zavihke različic** in
potrdi točno eno — ostale se samodejno označijo **»Ni izbrana«**. Podrobnosti:
[`REVIZIJE-PONUDBE-v2.2.md`](REVIZIJE-PONUDBE-v2.2.md).

### v2.1 — Spletna potrditev ponudbe (link + QR + podpis)

Stranka potrdi ponudbo **brez prijave**: prodajalec v seznamu ponudb klikne ikono **QR**, dobi
povezavo `…/potrditev.html?t=<token>` in QR kodo za telefon. Stranka vidi ponudbo s postavkami,
vpiše ime, se **podpiše s prstom** in potrdi. Roksal dobi sled soglasja — **ime, datum, uro in IP**,
podpis pa ostane v ponudbi; status se samodejno prestavi na **Sprejeto**, naročilo pa v
**Naročeno**. V tabeli ponudb je nov stolpec **Potrditev**. Podrobnosti:
[`POTRDITEV-PONUDBE-v2.1.md`](POTRDITEV-PONUDBE-v2.1.md).

### v2.0 — Delavnica: delavniška risba in razrezna lista

Nova stran **Delavnica** (`#/workshop`) iz nekaj mer izdela **delavniško risbo A4**: pogled/tloris z
razporedom stebrov in desk, prerez sestave, **razrezno listo** z dolžinami in kosi, številom palic,
**odpadkom v %**, maso ter oceno materiala in montaže. Risba ni narisana, ampak izračunana iz
parametričnega modela petih sistemov (ograja, terasa, napušč, fasada, pregradna stena) — enako
načelo, kot ga uporablja CAD60.

- Gumb **Delavniška risba** v urejevalniku izmere prenese dolžino iz orisa in višino;
- urejevalnik kaže **izračun v živo** (polja, stebri, kosi, palice, odpadek, masa, cena) in mini risbo;
- vsaka sprememba mer dvigne **revizijo** (R1 → R2) in se zapiše v risbo;
- izvoz: **Natisni / PDF** (A4 ležeče), **SVG**, **razrez CSV** za Excel, **V ponudbo** s količinami.

Podrobnosti (modeli, algoritem razreza, preverjene številke, omejitve): `DELAVNICA-v2.0.md`.

### Konkurenca

Dva pregledana sistema in primerjava z nami (29. 11. 2026):

- `ANALIZA-konkurenca.md` — **glavni dokument**: Smart Glazier Business in CAD60, tritočkovna
  primerjava po sklopih, kaj se naučimo, združen načrt razvoja v2.0 (delavniška risba + razrezna
  lista, spletna potrditev ponudbe, revizije, 3D povezava, planer).
- `PRIMERJAVA-smart-glazier.md` — podrobni profil Smart Glazierja in njegovega procesa.
- `DELAVNICA-v2.0.md` — delavniška risba, parametrični modeli, razrez, revizije (v2.0).

**Terenski paket** — gumb pri vsakem naročilu in terminu sestavi **A4 paket za ekipo**: podatki o
kupcu, naslovu in terminu, QR koda, pomanjšan meritveni list, **pakirna lista** iz izmere, **checklista
montaže** (10 točk s prostorom za fotografijo) in **primopredajni zapisnik** s podpisi. Natisne se kot
PDF ali prenese kot SVG.

**Evidenca montaže** — pri terminu: kljukice po checklisti (vsaka točka lahko dobi fotografijo),
fotografije **pred in po** montaži, **podpis kupca** na zaslonu, opombe in pomanjkljivosti. Ob zaključku
se termin označi kot opravljen, po potrebi zaključi naročilo in **pripravi račun iz sprejete ponudbe**;
iz vsega nastane **Poročilo o montaži** (A4) s fotografijami, podpisom in številko računa —
dokumentacija za 15-letno garancijo.

**Iskanje** — globalno iskanje po naročilih, kupcih in ponudbah (tudi s `Ctrl`/`Cmd` + `K`).

## Tehnična zasnova

| Sloj | Tehnologija |
| --- | --- |
| Vmesnik | Vanilla JS SPA (brez ogrodja), ročno pisana CSS, brez zunanjih odvisnosti |
| Strežnik | Node.js + Express, REST API |
| Baza | SQLite (`better-sqlite3`) lokalno ali PostgreSQL (`pg`) prek `DATABASE_URL` |
| Avtentikacija | JWT (12 h seja) + `bcrypt` zgostitev gesel |
| Podatki | Lokalni SQLite v `data/roksal.db` ali konfigurirana PostgreSQL baza |

### API

```
POST   /api/auth/login          prijava → JWT
GET    /api/auth/me             trenutni uporabnik
GET    /api/dashboard           statistika, lijak, termini, nizka zaloga, aktivnost
GET    /api/search?q=           globalno iskanje

GET    /api/:resource           seznam  (clients, projects, quotes, schedule, materials, invoices,
                                 drawings, measurements, field_reports, notifications, time_entries,
                                 crew_rates, project_costs, suppliers, activity)
                                 ↳ meritve vsebujejo tudi zajeme s terena (system, substrate, payload, status)
GET    /api/purchase_orders     naročilnice s postavkami, dobaviteljem in naročilom
POST   /api/purchase_orders                    nova naročilnica (številka se dodeli sama)
POST   /api/purchase_orders/:id/issue          osnutek → poslano
POST   /api/purchase_orders/:id/receive        prevzem po postavkah → poveča zalogo
POST   /api/purchase_orders/:id/close|cancel   zaključek ali preklic ostanka
GET    /api/:resource/:id       posamezen zapis
POST   /api/:resource           ustvari
PUT    /api/:resource/:id       posodobi
DELETE /api/:resource/:id       izbriši

POST   /api/invoices/:id/pay    označi račun kot plačan
POST   /api/materials/:id/adjust  prilagodi zalogo ({ delta })

POST   /api/quotes/:id/share    ustvari/vrne javno povezavo za potrditev ponudbe
POST   /api/quotes/:id/revision nova različica ponudbe (A→B→C) s kopijo postavk
POST   /api/schedule/:id/notify obvesti stranko o terminu (SMS/e-pošta) → zapis v evidenco
POST   /api/schedule/:id/start  zažene štoparico na terminu → vnos v time_entries
POST   /api/schedule/:id/stop   ustavi štoparico, izračuna minute
GET    /api/public/quote/:token            (javno, brez prijave) ponudba + model za 3D
POST   /api/public/quote/:token/accept     (javno) potrditev s podpisom → ime, datum, IP
```

Za zaščitene `/api/*` končne točke je praviloma potrebna glava
`Authorization: Bearer <token>`. Vsaka pot je vezana na **matriko pravic po vlogah** (`POLICY` +
`NARROW` v `server.js`): klic brez pravice vrne `403`, monter pa v seznamih dobi le svoje zapise in
brez cen (`scopeRows`). Javni poti vrneta samo podatke ene ponudbe (brez seznamov in notranjih opomb),
dostop pa omogoča 96-bitni naključni token. Podrobnosti o pravicah:
[`VLOGE-IN-IZVOZ-v2.8.md`](VLOGE-IN-IZVOZ-v2.8.md).

## Uporabniška izkušnja

- **Optimistične posodobitve** — brisanje vrstice, sprememba zaloge in označevanje računa kot
  plačanega se v vmesniku zgodijo takoj, ob napaki pa se stanje samodejno povrne.
- **Stanja nalaganja** — skeleti tabel in nadzorne plošče med pridobivanjem podatkov.
- **Prazna stanja** — jasna sporočila in gumb za prvi vnos, ločeno od »ni zadetkov« pri iskanju.
- **Obvestila** — toast sporočila o uspehu in napakah, potrditvena okna pred brisanjem.
- **Odziven dizajn** — namizje, tablica in telefon (drsni meni, prilagojene tabele in obrazci).
- **Vdelani predogled** — seja se ob blokiranem `localStorage` lahko hrani v pomnilniku. Odjemalec pošilja prijavni žeton v glavi `Authorization`, ne v URL-ju. Predogled ali posrednik mora to glavo ohraniti. Strežnik prijavnih žetonov v poizvedbi ali telesu ne sprejme. Na Vercelu in pri `NODE_ENV=production` mora biti `JWT_SECRET` nastavljen in drugačen od razvojne privzete vrednosti; nastavite dolgo naključno skrivnost.

**Napake zahtevkov:** napačen JSON vrne HTTP 400, preveliko telo pa HTTP 413 (lokalni Express dovoljuje do 15 MB). Na Vercelu lahko omejitev velikosti uveljavi že sama platforma, zato sta lahko omejitev in oblika njenega odgovora drugačni. Podrobnosti notranjih napak niso del odgovora.

## Struktura

```
roksal/
├── server.js         REST API, avtentikacija, CRUD, statistika
├── db.js             shema SQLite + demo podatki
├── public/
│   ├── index.html
│   ├── styles.css    oblikovanje in odzivnost
│   ├── app.js        SPA: usmerjanje, pogledi, obrazci, optimistične akcije
│   ├── notify.js     obveščanje stranke (SMS/e-pošta): predloge, dialog, zgodovina
│   ├── margins.js    čas montaže, urne postavke, marža po poslu
│   ├── orders.js     naročilnice: neto potreba, prevzem, A4 dokument
│   ├── capture.js    zajem s terena (fotografija, mere, plan, material, montaža)
│   ├── sketch.js     skica s terena (ročno risanje z orodji) in prenos v risbo/ponudbo
│   ├── forms.js      meritveni listi za tisk (fasada, ograja, terasa)
│   ├── day.js        Moj dan — terenski zaslon monterja in sporočila v pisarno
│   ├── offline-queue.js  čakalna vrsta za brez signala (IndexedDB outbox)
│   ├── workshop.js   delavniška risba in razrezna lista
│   ├── quote3d.js    predogled konstrukcije v 3D
│   ├── measure.js    izmere iz fotografije
│   └── fieldpack.js  terenski paket (A4 + QR)
├── standalone/
│   └── Roksal-demo.html   samostojna različica brez strežnika (ena datoteka)
├── build-standalone.js    gradnja samostojne različice
├── data/roksal.db    trajna baza (nastane ob prvem zagonu)
└── shots/            posnetki zaslona za pregled
```

## Če strežnik ni dosegljiv

Aplikacija se **samodejno preklopi na vgrajene demo podatke** (`public/local-api.js`), kadar:
- predogled teče brez omrežja (datoteka `file://`, vdelan dokument),
- posrednik odstrani glave ali vrne HTML namesto JSON-a,
- strežnik ne teče.

Prijava v tem načinu vedno uspe (`rok@roksal.si` / `demo123`), na prijavni strani pa je tudi
gumb **»Vstopi brez strežnika (demo)«**. Spremembe se hranijo v pomnilniku do osvežitve strani.

## Samostojna različica (za predogled datoteke)

`standalone/Roksal-demo.html` je **ena sama datoteka**, ki vsebuje oblikovanje,
logiko in demo bazo. Deluje brez strežnika in brez omrežja, zato jo lahko odprete neposredno
v predogledovalniku datotek ali dvokliknete lokalno.

```bash
node build-local-api.js      # osveži vgrajene demo podatke iz baze
node build-standalone.js     # zgradi samostojno datoteko iz public/
```

Razlika: v samostojni različici se spremembe hranijo v pomnilniku brskalnika (ob osvežitvi
se povrne začetno stanje), medtem ko prava aplikacija (`npm start`) shranjuje v SQLite.

## Razvojni pripomočki

V mapi sta tudi dva preizkusna pripomočka (ne vplivata na delovanje aplikacije):

```bash
node e2e.js      # celotni tokovi prek brskalnika (Playwright): ustvari / uredi / izbriši, plačilo, zaloga
                 # (od v2.9 preverja tudi monterjev pogled na zajem s terena)
node shots.js    # posnetki zaslona v mapo shots/
```

Za njuno delovanje mora teči strežnik; Playwright je že med razvojnimi odvisnostmi.

## Demo podatki

10 strank, 11 naročil v vseh statusih, **10 ponudb** s postavkami (dve potrjeni na spletu — glej
*Potrditev* v seznamu; `PON-2026-043` ima tri različice A/B/C in je povezana z risbo
»Ograja 18 m – Hočevar« za 3D predogled), 5 delavniških risb z revizijami, 8 terminov, 12 materialov (trije pod
minimumom), 6 računov (eden zapadel), **2 zajema s terena** in **1 ročno skico** (monterjev oddan zajem balkona
425 × 110 cm in zajem s fotografijo stranke 425 × 100 cm, ki je povezan z risbo #16 in ponudbo
`PON-2026-047` — ta je tudi zgled *poslane* ponudbe s povezavo za potrditev) — dovolj, da aplikacija ob prvem obisku deluje kot živa
delavnica. Primer javne povezave iz dema:
`/potrditev.html?t=95d2fa8e151034ffdbf41ce0` (ponudba `PON-2026-045`, potrjena).
