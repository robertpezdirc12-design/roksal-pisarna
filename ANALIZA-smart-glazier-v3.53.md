# Smart Glazier (Cyncly) — kaj lahko vzamemo, kaj nam manjka, kaj izboljšamo

*Temeljit pregled opravljen 29. 11. 2026 na podlagi strani **smartglazier.com/installers**
in njenih podstrani (Quoting, Scheduling, Job Diary, Job Statuses, Ordering, Invoicing & Accounting,
Reporting, Field Management, Web Configurator). Stanje naše aplikacije: **v3.53.0** (živo).
Nadrejeni dokument s strateško primerjavo je [`ANALIZA-konkurenca.md`](ANALIZA-konkurenca.md),
starejši profil ponudnika (v1.9) pa [`PRIMERJAVA-smart-glazier.md`](PRIMERJAVA-smart-glazier.md).*

---

## 1. Povzetek v petih vrsticah

1. **Smart Glazier je zrel, »poslovni« sistem za steklarje** — ne za nas: njihov izdelek je risanje
   + prodaja + vodenje posla + naročanje pri dobavitelju + račun. Naša prednost ostaja **teren**
   (fotografija → meritev → A4 paket → podpis → garancija), ki ga oni nimajo v tej obliki.
2. **Presenetljivo malo nam manjka iz njihovega seznama.** Od 46 funkcij, ki jih stran našteva,
   jih **imamo 26 v celoti, 7 delno, 13 ne**. To ni več v1.9 — v3.53 je marsikaj, kar je stara
   primerjava štela kot njihovo prednost, že pri nas (revizije ponudbe, javna potrditev z IP,
   opomniki, planer s povleci-in-spusti, marže, izvoz v računovodstvo, UPN QR).
3. **Prava vrzel ni v risanju, ampak v treh stvareh:** (a) **spletni konfigurator / obrazec na
   roksal.com**, ki sam prinese povpraševanje, (b) **opozorila in odobritve pri ceni** (marža,
   popust) — denar se izgubi pri ponudbi, ne pri risbi, (c) **enotna kartoteka posla**
   (dokumenti, dopisi, revizije) na enem mestu.
4. **Njihova stran je sama po sebi učna ura prodaje** — živi demo, javna cena, primeri strank z
   imeni in logotipi, »info pack«, razdelitev po velikosti podjetja. To lahko prenesemo na
   roksal.com brez ene vrstice kode.
5. **Ne kopirajmo njihovega modela** (naročnina na uporabnika, steklarski moduli, plačila s
   karticami, povezave na A+W/Lisec/Xero). Naša moč je **slovenščina, WPC, papir + QR, offline**.

---

## 2. Kaj stran dejansko prodaja (in kaj iz tega sledi)

| | |
| --- | --- |
| Dva izdelka | **Essentials** (risanje + ponudbe) in **Business** (celotno poslovanje). Business vsebuje Essentials. |
| Model | naročnina **na uporabnika**; terenski uporabniki naj bi bili brezplačni (iz prejšnje analize javnih cen 2026: Design od 150 $, Business od 230 $, Connect od 250 $/uporabnik/mesec) |
| Segmenti | ločene strani za **majhna / srednja / velika** podjetja (»ne zgubi se v administraciji« / »uskladi ekipo« / »več poslovnih enot«) |
| Dokazovanje | **živi demo** (`/demoglass/`), **interaktivna vzorčna ponudba** na javni povezavi, **case studies** z imeni podjetij (Moffat Glass, Glass Castle, Anderson Glass), »Book a 30-min tour«, »Download Info Pack« |
| Moduli po izdelku | tuš, steklene ograje, pregrade, vhodna vrata, pulti, ogledala, bazenske ograje — **vsak s svojo prodajno stranjo** |
| Integracije | Xero, QuickBooks, MYOB, Cyncly Payments, SMS/e-pošta, A+W, Lisec, Optima, Glasstrax, FeneVision, AutoCAD |
| Podpora | onboarding, telefon/e-pošta, »continuous updates« — poudarjeno kot prodajna prednost |

**Prva ugotovitev:** njihova stran ne prodaja funkcij, ampak **rezultat** (»win more work«,
»get paid faster«, »protect margins«, »fewer reworks«). Naša stran in predstavitev naj govori
isto: *manj ponovitev, hitrejši denar, dokaz za garancijo*.

---

## 3. Popoln seznam njihovih funkcij → kaj imamo

Legenda: **✔ imamo**, **◐ delno**, **✘ nimamo**. Ocena velja za v3.53.0.

### 3.1 Ponudba in prodaja

| Njihova funkcija | Pri nas | Opomba |
| --- | --- | --- |
| Predloge ponudbe, glava z logotipom, pogoji | ✔ | A4 ponudba, besedila, pogoji |
| Cene se računajo sproti med risanjem | ✔ | CAD → količine → cena iz cenika |
| **Revizije ponudbe in različice A/B/C** | ✔ | `rev`, `variant`, `group_no` (v2.2) |
| Interaktivna spletna ponudba s povezavo | ◐ | javna povezava + QR obstaja; **brez 3D pogleda v brskalniku stranke** |
| QR koda do ponudbe na telefonu stranke | ✔ | `potrditev.html` + QR |
| **Sprejem ponudbe na spletu + podpis/ime + datum/ura/IP** | ✔ | `accepted_by`, `accepted_at`, `accepted_ip`, podpis |
| **Sled »ponudba odprta« (viewed)** | ✔ | `viewed_at`, prikaz v seznamu |
| Samodejni opomniki (»quote chase rules«) | ✔ | 7 dni + opomini (v3.10/v3.11) |
| **Opozorilo o prenizki marži pred pošiljanjem** | ✘ | marže poznamo, a *po* poslu — glej P1 |
| **Dovoljenja: kdo sme spremeniti ceno / dati popust** | ◐ | vloge obstajajo (monter brez cen), **ni pravila za popust** |
| **Win/loss analiza po tipu posla, prodajalcu, lokaciji** | ◐ | lijak po statusih + KPI; brez razčlenitve po tipu/prodajalcu |
| **Plačilo s kartico takoj ob sprejemu** | ✘ | namerno: UPN QR + bančno nakazilo je v SI praksa |

### 3.2 Planiranje in teren

| Njihova funkcija | Pri nas | Opomba |
| --- | --- | --- |
| Planer s povleci-in-spusti | ✔ | v2.4, tedenski pogled po ekipah |
| Terenski uporabnik brezplačen, svoj razpored na telefonu | ✔ | vloga monter + »Moj dan« |
| **Zemljevid in potovalni časi med obiski** | ✘ | glej P5 (predlog poti brez zunanjih storitev) |
| Obvestila stranki (»ekipa prihaja jutri«) | ✔ | opomini + sporočila (v3.10) |
| Beleženje časa na terenu | ✔ | štoparica, `work_log`, ure v marži |
| Statusi iz terena (opravljeno / delno) | ✔ | evidenca montaže |
| Pripete fotografije pred/po | ✔ | evidenca; **oznaka »prikaži stranki« manjka** |
| **Nalaganje dokumentov (PDF, dovoljenja, navodila) na posel** | ✘ | imamo fotografije in dokumente, ki jih *generiramo*; **ne prostega nalaganja** |
| **AI-predlog sporočila/e-pošte stranki** | ✘ | naša AI je za CAD predloge; njihova za dopise — glej P6 |
| Delo brez povezave | ✔ | čakalna vrsta + `standalone` (oni: cloud-only) |
| Naloge/check-liste za ekipo | ✔ | A4 paket s 10 točkami + QR |

### 3.3 Naročanje materiala in dobavitelji

| Njihova funkcija | Pri nas | Opomba |
| --- | --- | --- |
| Razrezni list / naročilni list v PDF | ✔ | BOM iz CAD (F3b) + A4 |
| DXF izvoz | ✔ | F5, R12 v mm |
| **Naročilnica dobavitelju iz razreznega lista (z DXF prilogo)** | ◐ | naročilnice obstajajo, **povezava na razrez/DXF ni samodejna** — glej P4 |
| Sledenje statusov naročil + opozorila na zamudo | ✔ | `expected_date`, »dni zamude«, delno prejeto |
| **Primerjava cen med dobavitelji** | ✘ | ena cena na material; glej P7 |
| **Evidence reklamacij/ponovitev z vzrokom (dobavitelj / ekipa / mere)** | ◐ | garancijske prijave imajo vrsto (material/montaža), **brez statistike vzrokov** |
| Povezava na stroje/proizvodnjo (A+W, Lisec …) | ✘ | ne potrebujemo; mi smo monterji, ne steklarne |

### 3.4 Račun, denar, poročila

| Njihova funkcija | Pri nas | Opomba |
| --- | --- | --- |
| Račun iz ponudbe brez prepisovanja | ✔ | samodejni račun ob zaključku |
| Avans / delna plačila / popust / DDV po postavki | ✔ | `inv.js` (v3.36), avansni račun |
| Statusi računov, opomini, lestvica | ✔ | opomini v3.10, zamudne obresti v besedilu |
| **Javni pregled računa za stranko (s fotografijami pred/po)** | ✘ | javne strani imamo za ponudbo in prijavo; **račun je PDF** |
| Izvoz v računovodstvo | ✔ | CSV (podpičje, vejica, BOM) — za SI računovodstvo prava pot |
| Integracija Xero/QuickBooks/MYOB | ✘ | namerno; SI trojček je drugačen (e-račun, ERP) |
| Plačilni QR (UPN) | ✔ | v3.39, lastna koda po standardu ZBS |
| Poročila: dobiček, marža, produktivnost, lijak, cashflow | ◐ | marže po poslu, KPI ploščice, lijak; **brez cashflow napovedi** |
| **Prilagojeni statusi in pripomočki po vlogi** | ✘ | fiksna pot (povpraševanje → ponudba → naročilo → dobava → montaža → račun) |
| Pravice po vlogah | ✔ | strežnik 403, monter brez cen (v2.8) |

### 3.5 Trženje in stranka

| Njihova funkcija | Pri nas | Opomba |
| --- | --- | --- |
| **Spletni konfigurator na svoji strani (mere, barve, okvirna cena, 3D) → povpraševanje v sistem** | ✘ | **največja vrzel** — glej P1 |
| Obrazec za povpraševanje na spletni strani | ✘ | povpraševanja vnašamo ročno |
| Živi demo za stranko | ◐ | `predstavitev.html` + `standalone`; ni javnega »demo« naslova |
| Primer primera/računa za stranko (case study) | ✘ | nimamo pripravljenih |
| Ocena storitve po rešitvi | ✔ | 1–5 zvezdic (v3.12) |
| Garancijski list + navodila A4 | ✔ | 15 let, QR na uradna navodila (v3.7) |

**Skupaj:** ✔ 26 · ◐ 7 · ✘ 13 (od 46).

---

## 4. Kaj lahko vzamemo — po vrsti donosa

Vsak predlog je pripravljen tako, da ga lahko izvedemo **brez spremembe obstoječih risb**
(naše pravilo) in z lastnim dokazom (test + CHANGELOG).

### P1 — Spletni konfigurator »Izračunaj svojo ograjo/teraso« (največji donos)
**Kaj imajo oni:** na svoji strani stranka sama sestavi izdelek, vidi okvirno ceno in 3D, oddaja pa
povpraševanje, ki pade naravnost v sistem.
**Kaj imamo mi:** cenik, količine in CAD motor že v brskalniku (isto kodo poganja `standalone`).
**Predlog:** javna stran `izracun.html` (brez prijave): tip (ograja/terasa/fasada/napušč/pregradna),
mere, barva, oddaljenost dostave → **okvirna cena z razponom ±15 %** + opozorilo »ni ponudba« →
gumb »Pošlji povpraševanje« → v Pisarni se ustvari povpraševanje s priloženimi merami in izračunom.
**Zakaj šteje:** vsako povpraševanje, ki ga danes dobimo po telefonu in prepišemo ročno, gre skozi
dva človeka; tu pride z merami in oceno vrednosti.
**Trud:** M (~1 faza). **Dokaz:** test z nespremenjeno risbo, `primeri` se ujemajo, e2e: konfigurator →
povpraševanje → ponudba.

### P2 — Varovalka marže in popusta pri ponudbi
**Kaj imajo oni:** med sestavljanjem ponudbe vidijo maržo, sistem opozori pod mejо, popust in
sprememba cene sta pravici.
**Kaj imamo mi:** maržo izračunamo, ko je posel končan (`margins.js`).
**Predlog:** v obrazcu ponudbe (a) sproti prikaz marže v % (samo admin/prodaja), (b) **opozorilo pred
pošiljanjem**, če je marža pod 20 % ali cena pod nabavno, (c) popust > 10 % zahteva potrditev vodje
(zabeleženo v kronologiji, z imenom).
**Zakaj šteje:** to je edina funkcija s seznama, ki neposredno ščiti evre — in je poceni.
**Trud:** S–M. **Dokaz:** test (403 za prodajo pri popustu, opozorilo se pojavi, kronologija zapiše).

### P3 — Kartoteka posla: dokumenti in kronologija na enem mestu
**Kaj imajo oni:** dnevnik posla z dokumenti, pripetimi zapiski, fotografijami, sprejemom ponudbe.
**Kaj imamo mi:** kronologijo aktivnosti, fotografije v evidenci, PDF-je, ki jih generiramo.
**Predlog:** na strani posla zavihek **Dokumenti** (nalaganje PDF/JPG do 5 MB, oznaka
»za stranko / interno«), združeno z: ponudba, potrditev, naročilnica, razrez, pakirna lista,
evidenca, garancijski list, račun. En seznam, eno iskanje.
**Zakaj šteje:** pri reklamaciji po treh letih mora biti vse na enem mestu; danes je v mapah in pošti.
**Trud:** M. **Dokaz:** test nalaganja in pravic (monter vidi le »za stranko«), velikost/preverjanje tipa.

### P4 — Naročilnica z razreznim listom in DXF v enem koraku
**Kaj imajo oni:** iz ponudbe nastane naročilni list za dobavitelja, s priloženimi risbami in DXF.
**Kaj imamo mi:** BOM, DXF, naročilnice — a povezava je ročna.
**Predlog:** gumb **»Naroči po razrezu«** na risbi: ustvari naročilnico iz BOM (združeno po
dobavitelju iz `lead_days`), priloži DXF + razrezni list, opozori na količine pod minimumom.
**Trud:** S–M. **Dokaz:** test: ista revizija risbe → enaka količina v naročilnici kot v razrezu.

### P5 — Predlog poti za ekipo (brez zunanjih storitev)
**Kaj imajo oni:** zemljevid, potovalni časi, barvni dnevni plan.
**Kaj imamo mi:** naslove v poslih in teden po ekipah — a brez vrstnega reda obiskov.
**Predlog:** v Planerju gumb **»Predlagaj pot«**: razvrsti termine po razdalji od skladišča
(haversine iz naslovov, geokodiranje enkrat na posel, izven zahtevka), prikaže oceno km.
**Trud:** S. **Dokaz:** test z znanimi koordinatami (Kranj–Bled ≈ 20 km), brez spleta.

### P6 — AI-predlog dopisa stranki (v okviru obstoječe meje 50 €)
**Kaj imajo oni:** v dnevniku posla »AI-Assisted Communication« — osnutki SMS/e-pošte.
**Kaj imamo mi:** AI gateway s proračunom, merjenjem in shemami (v3.50–v3.53), a samo za CAD predloge.
**Predlog:** gumb **»Predlagaj besedilo«** pri opominu, obvestilu o zamudi, ob zaključku
(3 vrste: opomin / obvestilo / zahvala). Gre skozi isti gateway, ista meja, ista kartica porabe;
**brez imena stranke v pozivu** (pravilo v3.52); brez ključa gumb ne dela.
**Trud:** S. **Dokaz:** test s posnemovalnikom (kot v353): shema, poraba, 403 za monterja.

### P7 — Primerjava dobaviteljev in statistika ponovitev
**Kaj imajo oni:** cene dobaviteljev druga ob drugi, reklamacije z vzrokom in poročilom.
**Kaj imamo mi:** eno ceno na material, garancijske prijave z vrsto napake.
**Predlog:** (a) pri materialu več dobaviteljskih cen + pri naročilu »najcenejši, ki dobi pravočasno«,
(b) v garancijskih prijavah obvezen **vzrok** (dobava / montaža / mere / stranka) + mesečno
poročilo »kje se ponavlja«.
**Trud:** M. **Dokaz:** test izbire dobavitelja in poročila vzrokov.

### P8 — Javni pregled računa (kot pri ponudbi in prijavi)
**Kaj imajo oni:** stranka odpre račun na telefonu, s fotografijami pred/po.
**Predlog:** ista pot kot `potrditev.html` in `prijava.html`: žeton, brez prijave, PDF + status
plačila + UPN QR + fotografije z oznako »prikaži stranki«.
**Trud:** S–M. **Dokaz:** test žetona (napačen/ prepovedan), prikaz QR in zneska.

**Vrstni red po donosu:** **P1 → P2 → P3 → P4 → P8 → P6 → P5 → P7.**
Prva dva prineseta denar (več povpraševanj, manj razprodane marže), tretji reši reklamacije in
papirje, ostalo je red.

---

## 5. Česa NE vzamemo (in zakaj je to dobra novica)

| Njihovo | Zakaj ne |
| --- | --- |
| Moduli za steklo (tuš, ogledala, bazenske ograje …) | drug material, druga logika; naš BOM pozna WPC, profile in pritrdila |
| Naročnina na uporabnika | pri 3 pisarniških uporabnikih ≈ 7.000 €/leto; mi tečemo na svojem Vercelu/Neonu |
| Kartična plačila (Cyncly Payments) | v SI je UPN QR + nakazilo standard; kartice bi dodale provizijo in skrbništvo |
| Povezave na A+W, Lisec, Optima, FeneVision | to so sistemi steklarn, ne monterjev |
| Xero / QuickBooks / MYOB | naše računovodstvo bere CSV in e-račun |
| »Custom statuses & widgets« za vsako vlogo | fiksna pot je prednost za majhno ekipo; prilagajanje bi prineslo nastavitve brez uporabnikov |
| Spletna interaktivna 3D ponudba v brskalniku | drago (three.js + hosting); **naša 3D risba je v PDF/A4 in v Delavnici**; QR do strani + slika zadošča |

---

## 6. Kje smo danes boljši (posodobljeno na v3.53)

1. **Fotografija → meritev → A4 list** (kalibracija, perspektiva s 4 točkami, pripenjanje).
2. **Delavnica:** 2D/3D/BOM/DXF iz **ene revizije**, predogled brez pisanja, zastarelost poštena (F1–F5, R9).
3. **Terenski paket A4 + QR** — deluje brez signala, tudi ko je telefon umazan.
4. **Garancija 15 let kot dokument** + prijave s fotografijami, javna stran za stranko, ocena 1–5.
5. **Offline čakalna vrsta** in **samostojna datoteka** za predstavitev brez interneta.
6. **UPN QR** po standardu ZBS (njih tega ne potrebujejo; mi ga imamo vgrajenega).
7. **Slovenščina, €, DDV po postopkih, slovenski obrazci.**
8. **Brez naročnine in brez odvisnosti od tujega oblaka** — podatki so naši.

**Kar se je od stare primerjave (v1.9) spremenilo v našo korist:** revizije ponudbe ✔, javna
potrditev z IP in podpisom ✔, opomniki ✔, planer s povleci-in-spusti ✔, marže po poslu ✔, izvoz v
računovodstvo ✔, pravice po vlogah ✔. Stara tabela v `PRIMERJAVA-smart-glazier.md` je zato
zastarela — glej opombo na vrhu tega dokumenta.

---

## 7. Kaj se lahko naučimo od **strani same** (brez kode, za roksal.com)

| Njihova poteza | Naša izvedba |
| --- | --- |
| Živi demo na javnem naslovu | objaviti `standalone` kot `demo.roksal.com` (ena datoteka, brez baze) |
| Interaktivna vzorčna ponudba na povezavi | javna povezava do *primerne* demo ponudbe z vodoizvorno oznako »vzorec« |
| Cena javno (ali vsaj »od …«) | stran »Cene« z razponi po m²/m za ograjo, teraso, fasado |
| Primeri strank z imenom in fotografijo | 3 kratki zapisi (Bled, Ribno, Škofja Loka) + zvezdice iz ocen |
| Razdelitev po velikosti kupca | »za hišo« / »za podjetje« / »za izvajalce (B2B dobava)« |
| »Info pack« (PDF) | PDF s katalogom profilov, garancijo 15 let in primeri meritev |
| »Book a 30-min tour« | »Naroči ogled« → termin v Planer (obrazec → povpraševanje) |
| FAQ / learning centre | 10 vprašanj (razmik stebrov, pranje, zima, garancija, rok dobave) |

Teh osem je mogoče narediti **brez spremembe aplikacije** — le vsebina in tri javne strani.

---

## 8. Predlog naslednjih treh faz

| Faza | Vsebina | Dokaz ob izdaji |
| --- | --- | --- |
| **v3.54 — P1 spletni izračun** | `izracun.html` (javen), povpraševanje iz konfiguratorja, opozorilo »ni ponudba« | test: konfigurator → povpraševanje z merami; `primeri` nespremenjeni; pg-smoke |
| **v3.55 — P2 + P6** | marža in popust pri ponudbi (opozorilo, potrditev vodje), AI-predlog dopisa skozi obstoječi gateway | test 403/opozorilo/kronologija; test s posnemovalnikom za dopis (0 zunanjih klicev) |
| **v3.56 — P3 + P8** | dokumenti posla + javni pregled računa | test pravic in nalaganja; test žetona računa |

Vsaka faza po pravilu: **nobena obstoječa risba se ne spremeni** (dokazano s testom), lasten
CHANGELOG, `<x.y.z>`, CI, produkcijski `pg-smoke`.

---

## 9. Viri

- smartglazier.com/en/installers — *Software for Glass Installers* (29. 11. 2026)
- …/business/quoting — *Glass Quoting & Estimating* (revizije, spletni sprejem, IP, marže, opomniki)
- …/business/scheduling — *Scheduling* (povleci-in-spusti, poti, obvestila)
- …/business/job-diary — *Job Diary* (dokumenti, AI dopisi, pripete opombe, sprejem ponudbe)
- …/business/job-statuses — *Job Statuses* (pripravljeno za račun, delovna obremenitev, prilagojeni statusi)
- …/business/ordering — *Ordering* (naročilni listi, DXF, primerjava dobaviteljev, reklamacije)
- …/business/invoicing-and-accounting — *Invoicing* (avans, javni pregled, Xero/QuickBooks, kartice)
- …/business/reporting — *Reporting* (dobiček, marža, produktivnost, cashflow)
- …/field-management-software — *Field Management* (pisarna/teren, mobilno, naloge)
- …/smart-web — *Web Configurator* (spletni konfigurator, zajem povpraševanj, 3D)
- Prejšnja analiza: `PRIMERJAVA-smart-glazier.md` (v1.9) in `ANALIZA-konkurenca.md`
