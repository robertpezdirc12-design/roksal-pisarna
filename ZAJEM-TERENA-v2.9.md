# v2.9 — Zajem s terena: iz fotografije do materiala, vijakov in montaže

**Datum:** 29. 11. 2026 · **Verzija:** v2.9 · Monter dobi svoj del aplikacije, kjer se začne vse:
pride s terena, ima sliko in dve meri z metra — in v minuti dobi **plan, material, vijake in korake montaže**.

> Monterju ni treba več risati skic, pisati mer na liste, računati desk in vijakov ter si v glavi
> predstavljati, kako se stvar zmontira. Vpiše, kar je izmeril — vse ostalo izračuna program,
> pokaže formulo in opozori, kaj je treba preveriti. On potrdi, pisarna dobi popoln zajem.

---

## 1. Kako to delajo profesionalci (raziskava pred implementacijo)

| Vir | Kaj smo vzeli |
| --- | --- |
| [ImageMeter — FAQ](https://imagemeter.com/manual/faq/) | Iz ene slike ni mogoče ugotoviti merila: potrebna je **referenca znane velikosti** in mere v **isti ravnini**, s popravkom perspektive. Natančnost je v teoriji 100 %, v praksi jo določi natančnost označenih točk in popačenje objektiva — zato večja referenca pomeni boljši rezultat. |
| [Kako do mer iz fotografije](https://techdrawai.com/blog/get-dimensions-from-a-photo) | Realna natančnost kalibrirane fotografije je **1–4 %**; najbolje je slikati pravokotno na površino, s čim večjo referenco v kadru. |
| [Hover — produkt](https://hover.to/product/) in [ocena](https://us.fitgap.com/products/021351/hover) | Vzorec celotnega toka: **vodeno fotografiranje → model → meritve → materialni popis**; »kakovost zajema določa kakovost izračuna«, zato je treba zajem voditi in ga predati v pregled. Hover obljublja ~1 % natančnosti pri pravilnem zajemu. |
| [WPC terasa — skrite spone](https://greenplank.eu/blog/installing-composite-decking-with-hidden-fasteners-the-professional-guide) · [MexyTech](https://www.mexytech.com/Composite-Decking-Installation-and-Spacing-A-Complete-WPC-Deck-Beginner-s-Guide-id40705575.html) · [WPC Supplies](https://www.wpcsupplies.ie/decking-accessories) | **20–22 spon na m²** pri nosilcih na 40–60 cm; reža med deskami **5–7 mm**, obod **10–12 mm**; nosilci za WPC na **30–40 cm**; vijaki iz **nerjavnega jekla**; začetne spone ~3/m. |
| [Deckorators — navodila za ograjo](https://www.deckorators.com/cdn/shop/files/deckorators-composite-rail-installation-en.pdf) · [Inspire Railing](https://images.thdstatic.com/catalog/pdfImages/83/8303781f-56ff-459a-849b-afd15684e059.pdf) | Razmik stebrov **največ 1759 mm (6′), za 8′ panel 2369 mm**; **4 vijaki/sidra na podstavek stebra** (M10), prepoved uporabe lag vijakov v beton; nosilci ograje **2 vijaka na nosilec**, oporni blok na sredini vsake letve; predvrtanje je obvezno. |

**Vzorec v eni vrstici:** voden zajem na terenu (fotografija + referenca + znane mere) → izračun po
standardih proizvajalca → materialni popis in vijačni načrt s številkami → dokument, ki gre s terena v pisarno.

---

## 2. Kaj monter dobi — 5 korakov

| Korak | Kaj naredi | Kaj dobi |
| --- | --- | --- |
| **1 · Fotografija** | slika s telefona (kamera), izbere sistem (ograja, terasa, fasada, pregradna stena, napušč), podlago (beton, opeka, les, ploščice, kovina, zemlja) in naročilo | — |
| **2 · Mere** | vpiše **dolžino in višino z metra**, razmik stebrov/nosilcev, širino deske, režo, smer desk | sproti preračunane **polja, stebre, vrste, površino, razmik osi** + opozorila (npr. polje pod 2 deski) |
| **3 · Plan** | označi 4 vogale površine na sliki | **plan narisan na fotografiji** v pravi perspektivi: stebri (temno) in deske (oranžno) — namesto ročne skice; brez fotografije dobi shematski načrt z merami |
| **4 · Material in vijaki** | — | **razrezna lista** (isti motor kot delavnica), **vijačni načrt**: kaj, kam, na koliko cm, koliko kosov + formula, potrošni material, **zaloga iz skladišča** in opozorilo, kaj manjka |
| **5 · Montaža** | — | **koraki montaže s številkami** (koliko stebrov, kje, s čim, na koliko se privija), **kontrolni seznam**, seznam orodja, opombe; **shrani / odda v pisarno**, **natisne A4**, **kopira povzetek** za SMS/Viber |

Vse skupaj je ena stran, ki deluje tudi na telefonu (412 px), brez vodoravnega drsenja — monter jo
odpre takoj, ko pride s terena.

## 3. Pravila izračuna (od koder pridejo številke)

Geometrija in razrez nista nova: uporabljata **isti model kot delavnica** (`wsCompute`), zato se
številke na zajemu, risbi in ponudbi **vedno ujemajo**. Nova so pravila pritrditve:

### Vijaki in sidra po elementih

| Sistem | Element | Pritrditev | Razmik / pravilo |
| --- | --- | --- | --- |
| Ograja | steber → podlaga | sidro glede na podlago (M10×110 beton, 10×120 opeka, 8×80 les, kemično sidro ploščice, M8 kovina, temeljček zemlja) | **4 na steber**, ≥ 10 cm od roba |
| Ograja | steber | pritrdilni komplet (PK) | 1 na steber |
| Ograja | deska → steber | vijak A2 **5×50**, predvrtanje Ø4 | **2 na konec** (vodoravno) / **3 na desko** (pokončno) |
| Ograja | zaključna letev | vijak A2 5×50 | 2 na stik z vsakim stebrom |
| Terasa | nosilec → podlaga | sidro + distančnik (zračni sloj ≥ 15 mm) | 2 na točko, nosilci **na 40 cm** |
| Terasa | deska → nosilec | **spona** + vijak iz kompleta | spona na vsakem stičišču; reža 5–7 mm |
| Terasa | prva/zadnja deska | začetna spona | 2 na nosilec |
| Terasa | obod | zaključna letev 60×25 | obodna reža 10–12 mm |
| Fasada / pregradna | alu profil → podlaga | sidro + tesnilni trak | **3 na profil**, profili na 50 cm |
| Fasada / pregradna | deska → profil | vijak A2 5×50 | **3 na stik**, v sredino profila |
| Fasada / pregradna | distančnik | DS | 2 na profil (zračni sloj ≥ 20 mm) |

K vsaki vrstici je zapisana **formula** (npr. `4 × 5 stebrov`, `27 vrst × 10 stičišč × 2`), da monter
in pisarna vidita, od kod številka — ne glede na to, ali ji zaupata.

## 4. Kako je poskrbljeno za točnost

1. **Vir vsake mere je viden.** Ob polju piše *izmerjeno*, *s fotografije* ali *privzeto*; skupno
   **zaupanje** (visoko / srednje / nizko) se zniža za vsako meritev, ki ni izmerjena z metrom.
2. **Kontrola občutljivosti.** Program izračun preračuna še pri meri **+2 %** in pove: »potreboval bi
   4 enote materiala več (med njimi 2 deski)«. Tako monter vidi, ali je izračun na robu zaokroževanja.
3. **Zaloga se preverja v pravi enoti.** Palice primerja s palicami, vijake s paketi po 100 — in izpiše,
   kaj manjka (`manjka 12 palic`). Če šifre v skladišču ni, to pove namesto da bi tiho privzel »0«.
4. **Opozorila po standardu.** Razmik stebrov nad 150 cm, polje ožje od 2 desk, temelj v zemlji —
   vsako opozorilo je izpisano in vpliva na zaupanje.
5. **Kontrolni seznam pred odhodom** (mere preverjene z metrom, podlaga, razmiki v mejah, material,
   ovire na terenu) — monter ga potrdi, preden odda zajem.
6. **Pisarna vidi isto.** Zajem se shrani s celotnim izračunom (mere, postavke, vijaki, koraki,
   zaupanje, vir mere, oznake na sliki), zato v pisarni ni drugega izračuna in ni »dveh resnic«.

## 5. Preizkus številk proti standardom (29. 11. 2026)

| Preizkus | Izračun | Standard | Ujemanje |
| --- | --- | --- | --- |
| Terasa 600 × 400 cm (24 m²), nosilci 40 cm | 11 nosilcev, **540 spon** = **22,5 spon/m²** | 20–22 spon/m² pri 40–60 cm | ✔ (na zgornji meji, ker je 40 cm) |
| Terasa: začetne spone | 22 kosov (2 × 11 nosilcev) | starter clip ~3/m | ✔ (2 na nosilec po navodilih proizvajalca) |
| Ograja 425 × 110 cm | 4 polja, **5 stebrov**, osi 106 cm; 96 vijakov desk + 20 sider + 5 kompletov + 20 vijakov letve = **141** | razmik ≤ 175,9 cm; 4 sidra/steber | ✔ |
| Ograja 1800 × 110 cm | 15 polj, **16 stebrov**, 64 sider, 360 vijakov desk | 4 sidra/steber | ✔ |
| Ograja, pokončne deske 430 × 110 cm | 29 desk × 3 vijaki = 87; skupaj 132 | 3 na desko | ✔ |
| Fasada 800 × 300 cm (24 m²), profili 50 cm | 17 profilov, 51 sider, 54 desk × 3 = 162 vijakov | 3 na profil, profili ≤ 60 cm | ✔ |
| Zaloga: terasa 600 × 400 | D140: 42 palic na zalogi / 54 potrebnih → **manjka 12** | — | ✔ opozorilo |
| Zaloga: ograja 425 × 110 | vse palice in sponе na zalogi; V50: 26 paketov, potreben 1 | — | ✔ »material lahko vzameš takoj« |

## 6. Pravice in zveza z drugimi deli aplikacije

* **Zajem s terena** (`#/capture`) vidijo admin, prodaja in **monter**; računovodstvo ne.
* Monter **bere in piše meritve**, a vidi **samo svoje zajeme**; tuje lahko odpre, ne more pa jih
  urejati ali brisati (strežnik vrne 403, UI skrije gumbe).
* Zajem se shrani v `measurements` z novimi polji `system`, `substrate`, `length_cm`, `payload`
  (cel izračun), `status` (`osnutek` → `oddano` → `pregled`), `created_by`.
* Če materiala ni na zalogi, zajem ponudi povezavo na **Naročilnice** (v2.7), kjer pisarna naroči.
* Material se v zajemu izračuna z istim motorjem kot **Delavnica** (v2.0), zato so razrez, masa in
  količine identični risbi.

## 7. Preverjeno (Playwright + API)

| Preizkus | Rezultat |
| --- | --- |
| Monter: `GET /api/measurements` | 200 — vidi le svoje (1 zapis) |
| Prodaja / admin: `GET /api/measurements` | 200 — vidita vse (2) |
| Računovodstvo: `GET` in `POST /api/measurements` | **403 / 403** |
| Monter: `POST /api/measurements` | 201 |
| Monter: urejanje/brisanje tujega zajema | 403 (novo: `ownOnly`) |
| Čarovnik: 5 korakov, prehod naprej/nazaj, hitre mere | ✔ brez napak v konzoli |
| Fotografija 1100 × 733, 4 vogali | plan se **nariše takoj po četrtem vogalu** (brez preklapljanja korakov) ✔ — pri vodoravni ograji 5 stebrov + 5 vrst, pri pokončni 5 stebrov + 28 desk (33 črt) ✔ |
| Tisk A4 | material, vijačenje, montaža, opozorila ✔ (preverjeno v odprtem oknu) |
| Shranjevanje + ponovno odpiranje iz »Moji zajemi« | ✔ mere se povrnejo (430 × 110) |
| Mobilno 412 px | brez vodoravnega drsenja, povzetek pod delom ✔ |
| Demo brez strežnika (`standalone/Roksal-demo.html`) | prijava kot monter, zajem deluje, **brez napak** ✔ |
| Vse strani v vseh 4 vlogah (13 poti) | brez 403 in brez JS napak ✔ |
| `node e2e.js` (7 korakov: ustvari/uredi/išči/izbriši, ponudba, plačilo računa, zaloga) | vseh 7 ✔, »Napake JS: brez«; preizkus po v2.9 preveri tudi stanje v bazi (plačilo → `placan`, zaloga `DS-KOS: 900 → 901`) |

## 8. Posnetki

| Datoteka | Kaj kaže |
| --- | --- |
| `shots/184-monter-dashboard-zajem.png` | monterjeva plošča: »Prišel si s terena? Naredi zajem.« |
| `shots/170-zajem-1-fotografija.png` | 1. korak z označenimi 4 vogali na fotografiji |
| `shots/171-zajem-2-mere.png` | 2. korak: mere, vir mere, zaupanje, takojšnji preračun |
| `shots/172-zajem-3-plan-na-fotografiji.png` | **plan narisan na fotografiji** v perspektivi |
| `shots/173-zajem-4-material-vijaki.png` | material + vijačni načrt + zaloga + kontrola mer |
| `shots/174-zajem-5-montaza.png` | koraki montaže, orodje, kontrolni seznam |
| `shots/175-zajem-tisk-a4.png` | natisnjen A4 terenski list |
| `shots/176-zajem-shranjeno.png` | shranjeno + zgodovina »Moji zajemi« |
| `shots/177-zajem-terasa-mere.png` · `178-zajem-terasa-plan-shema.png` · `179-zajem-terasa-material.png` | terasa 600 × 400 cm: shematski plan in material |
| `shots/181-zajem-mobilno-oznacevanje.png` · `182-zajem-mobilno-plan.png` · `183-zajem-mobilno-montaza.png` | na telefonu (412 px) |

## 9. Omejitve in naslednji koraki

* **Fotografija ni merilo.** Mere se vedno vpisujejo z metra; slika služi za plan in dokaz. Kalibrirano
  merjenje po sliki (referenca + homografija, kot ImageMeter) je naslednji korak — takrat bo aplikacija
  lahko predlagala mere tudi sama in jih označila kot *s fotografije ±3 %*.
* **Ena ravnina.** Zajem pokriva eno površino (eno ograjo, eno teraso). Več polj v različnih ravninah
  se zajame kot več zajemov ali z ročnim vnosom skupne dolžine.
* **Ni še samodejnega prenosa v ponudbo/risbo** — zajem je vir resnice, iz njega pa pisarna odpre
  delavnico ali ponudbo ročno (naslednji korak: gumb »Ustvari risbo iz zajema«).
* **Prepoznavanje objektov na sliki** (barva, material, obstoječa podkonstrukcija) ni del te različice:
  to zahteva model strojnega vida; za zdaj to ostaja monterjeva izbira v 1. koraku.
