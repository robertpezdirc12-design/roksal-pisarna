# Smart Glazier Business vs. Roksal (v1.9) — analiza in primerjava

*Analiza opravljena 29. 11. 2026 na podlagi javnih strani ponudnika (smartglazier.com), opisov v
katalogih programske opreme (Capterra, GetApp) in neodvisnih pregledov za leto 2026.*

> Ta dokument je podrobni profil Smart Glazierja. **Nadrejeni dokument s primerjavo dveh
> konkurentov (Smart Glazier + CAD60) in združenim načrtom razvoja v2.0 je
> [`ANALIZA-konkurenca.md`](ANALIZA-konkurenca.md).**

> **Opomba (29. 11. 2026):** ta profil je nastal v času **v1.9** in je v tabelah zastarel —
> revizije ponudbe, javno potrditev z IP, opomnike, planer s povleci-in-spusti, marže po poslu in
> izvoz v računovodstvo smo medtem že izdelali. Aktualni pregled njihovih strani in seznam tega,
> kar nam še manjka (P1–P8), je v [`ANALIZA-smart-glazier-v3.53.md`](ANALIZA-smart-glazier-v3.53.md).

---

## 1. Povzetek v treh vrsticah

Smart Glazier Business je **zrel, globalen sistem za steklarske monterje in proizvajalce** (družba
Cyncly, 25 let na trgu): ponudbe s 3D prikazom, spletno sprejemanje ponudb s podpisom, vozna knjiga
(»job diary«), planer s povleci-in-spusti, naročanje pri dobaviteljih, spletna plačila, KPI
poročila. Naša aplikacija je **ožja, a na ključnem mestu globlja**: meritve iz fotografije (s
perspektivno korekcijo), samodejni meritveni list A4 in terenski paket z QR kodo, ki jih Smart
Glazier v tej obliki ne ponuja. Oni so močnejši v **komerciali in pisarni**, mi v **terenskem
zajemu meritev in dokumentaciji za WPC izdelke**.

---

## 2. Kaj je Smart Glazier Business

| | |
| --- | --- |
| Ponudnik | Smart Glazier Software (Cyncly), Irska/ZDA, 25 let v steklarski industriji |
| Produkti | **Design** (risanje + ponudbe), **Business** (celotno poslovanje), **Connect** (portal za proizvajalce), **Web Configurator**, mobilna aplikacija (iOS/Android), **Shower Measure App** |
| Model | naročnina po uporabniku; **terenski uporabniki so brezplačni** |
| Cena (javno, 2026) | Design od **150 $**, Business od **230 $**, Connect od **250 $** na uporabnika/mesec (nekatere strani navajajo 150/230/250 $, v VB 100/150/200 £) |
| Namen | monterji stekla, steklarne, proizvajalci — od povpraševanja do montaže in računa |
| Posebnost | moduli po izdelku: tuš kabine, steklene ograje, pregrade, ogledala, pulti, bazenske ograje, vhodna vrata |

**Kdo dela v sistemu:** pisarna (plačljive licence: estimator, admin, vodja projektov, dispečer) in
teren (brezplačni uporabniki: fotografije, meritve, opombe, SMS strankam, zaključevanje obiskov).

---

## 3. Njihov proces (od povpraševanja do denarja)

1. **Povpraševanje / CRM** — stranka, kontakt, opombe; vse komunikacije (tudi SMS/e-pošta) se
   shranjujejo v kartoteko.
2. **Obisk pri stranki** — terenska aplikacija: razpored, naloge, fotografije, **zapis meritev**,
   potrjevanje merilne opreme, opombe.
3. **Oblikovanje izdelka** — modul glede na vrsto (tuš, ograja, pregrada …): risanje, 3D pogled,
   **samodejno dodajanje okovja**, **pametni odbitki** (debeline, reže), izračun cen v realnem času.
4. **Ponudba** — blagovna znamka, pogoji, predloge; **spletna interaktivna ponudba s 3D prikazom** in
   deljivo povezavo ali **QR kodo**; več različic (revizije) za primerjavo.
5. **Sprejem ponudbe** — stranka potrdi na spletu: **podpis ali vpisano ime**, zabeleženi so
   **ime, datum, ura in IP naslov**; potrditev se zapiše v dnevnik posla.
6. **Plačilo** — avans/delna plačila/celoten znesek prek spleta (Cyncly Payments, Stripe), potrdila.
7. **Planiranje** — **povleci-in-spusti koledar**, dodeljevanje ekip, osvetlitev obiskov,
   samodejna opozorila in spremembe statusov.
8. **Naročanje pri dobavitelju** — naročila stekla/okovja, sledenje dobav, dokumentacija.
9. **Montaža in teren** — dnevnik posla, fotografije, opombe, **beleženje porabljenega časa**,
   SMS obvestila stranki, zaključevanje nalog.
10. **Račun in poročila** — računi, povezava z računovodstvom (Xero, QuickBooks, MYOB), **KPI
    poročila** (marže, produktivnost, ozka grla, prodajni lijak).

---

## 4. Naš proces (Roksal v1.9)

1. **Povpraševanje / kupec / naročilo** — kupec, projekt (naročilo) s statusi in vrednostjo.
2. **Meritev** — fotografija s terena → kalibracija (ena znana mera) **ali perspektiva s 4 točkami**
   → oris s pripenjanjem na robove/točke → **A4 meritveni list** (tloris, pogled, prerez, količine,
   ocena vrednosti) → »V ponudbo«.
3. **Ponudba** — postavke, cene, status (osnutek/poslano/sprejeto/zavrnjeno), PDF.
4. **Naročilo** — potrjen projekt, materiali, terminski plan (dobave in montaže po ekipah).
5. **Terenski paket** — A4 za ekipo: glava + **QR koda**, meritveni list iz resnične izmere, pakirna
   lista, checklista 10 točk, primopredajni zapisnik s podpisi.
6. **Evidenca montaže** — kljukice, fotografije pred/po, **podpis kupca**, pomanjkljivosti, opombe.
7. **Zaključek** — termin »opravljeno«, naročilo zaključeno, **samodejni račun iz sprejete ponudbe**,
   »Poročilo o montaži« A4.
8. **Skladišče in računi** — zaloge materialov (novi/prodani/minimum), računi, oznaka plačano;
   nadzorna plošča: aktivna naročila, odprte ponudbe, prihodki v mesecu, zapadli računi, lijak po
   statusih.

---

## 5. Primerjava po korakih

| Korak | Smart Glazier Business | Roksal v1.9 | Kdo je boljši |
| --- | --- | --- | --- |
| CRM / povpraševanje | ✔ + shranjeni SMS/e-pošta | ✔ kupec + projekt + iskanje | oni (komunikacija) |
| Zajem meritev na terenu | ✔ ročni vnos v aplikaciji, Shower Measure App | ✔ **iz fotografije**, kalibracija, perspektiva, pripenjanje, lupa | **mi** |
| Iz meritve v risbo | delno (modul nariše izdelek iz vnesenih mer) | ✔ **samodejni A4 meritveni list** iz orisa | **mi** |
| Oblikovanje izdelka | ✔ 3D, okovje, pametni odbitki | ✔ shematski tloris/pogled/prerez + količine po vrsti izdelka | oni (3D, okovje) |
| Ponudba | ✔ predloge, več različic, spletna s 3D | ✔ postavke, cene, PDF | oni (revizije, 3D) |
| Sprejem ponudbe | ✔ spletno, podpis/ime, **datum+ura+IP** | – | **oni** |
| Plačila | ✔ avans/delno/celotno, kartice | delno (oznaka »plačano«) | oni |
| Planiranje | ✔ povleci-in-spusti koledar, opozorila | ✔ seznam terminov po ekipah in datumih | oni (interakcija) |
| Delovni nalog za ekipo | ✔ v aplikaciji (tablica/telefon) | ✔ **A4 + QR** (tiskana različica, deluje brez spleta) | neodločeno — oni digitalno, mi robustno |
| Evidenca montaže | ✔ dnevnik, fotografije, opombe, čas | ✔ checklista, foto pred/po, podpis, PDF poročilo | mi (podpis + poročilo za garancijo), oni (čas) |
| Naročanje pri dobavitelju | ✔ naročila, sledenje | – | **oni** |
| Račun | ✔ + povezava z računovodstvom | ✔ samodejno iz ponudbe pri zaključku | podobno |
| Poročila / KPI | ✔ marže, produktivnost, ozka grla | ✔ 4 ploščice + lijak po statusih | oni |
| Pravice uporabnikov | ✔ po vlogah | delno (vloga v prijavi, brez omejitev) | oni |
| Povezave | Xero, QuickBooks, MYOB, Stripe, Twilio, Dropbox, Google | – | oni |
| Delo brez spleta | – (cloud) | ✔ samostojna datoteka `standalone/Roksal-demo.html` | **mi** |
| Jezik / DDV / cene | angleščina, tuje valute | ✔ slovenščina, €, slovenski obrazci | **mi** |

---

## 6. Kjer smo dejansko boljši

1. **Fotografija → meritveni list v enem koraku.** Pri njih monter vpiše mere v obrazec, risbo
   naredi modul. Pri nas se risba **nariše iz orisa na fotografiji**, s perspektivno korekcijo
   (homografija iz 4 točk) in pripenjanjem na točke — tega v njihovem opisu ni.
2. **Terenski paket A4 + QR.** Tiskana različica za ekipo (meritve, pakirna lista, checklista,
   primopredajni zapisnik) deluje tudi tam, kjer telefon nima signala ali je umazan od prahu.
3. **Evidenca montaže s podpisom in poročilom A4** — dokument za 15-letno garancijo, ki nastane
   istočasno z računom.
4. **Količine in cene so vgrajene v izdelek** (WPC ograja/terasa/fasada/pregradna/napušč): njihov
   sistem je generičen za steklo, naš pozna Roksalove materiale in cene.
5. **Brez naročnine po uporabniku, brez odvisnosti od oblaka** — pomembno za majhno ekipo
   (3 pisarniški uporabniki pri njih ≈ 230 $ × 3 ≈ 690 $/mesec ≈ 7.700 €/leto).
6. **Slovenščina in slovenski dokumenti** (meritveni list, primopredajni zapisnik, račun).

## 7. Kjer so oni boljši — in kaj to pomeni

| Njihova prednost | Zakaj šteje | Naša rešitev |
| --- | --- | --- |
| **Spletni sprejem ponudbe** (podpis/ime + datum/ura/IP) | stranki ni treba tiskati; dokaz o soglasju | PDF + ročni podpis; **manjka spletna stran za potrditev** |
| **Revizije ponudbe** (različice druga ob drugi) | stranka izbira med variantami (npr. hrast/antracit) | ena ponudba na projekt |
| **Planer s povleci-in-spusti** | hitro preurejanje ekip ob dežju/odpovedih | seznam terminov (urejanje v obrazcu) |
| **Dnevnik posla + SMS** | stranka ve, kdaj pride ekipa | ni obveščanja |
| **Beleženje časa na terenu** | osnova za maržo po poslu | ni |
| **Naročanje pri dobavitelju (PO)** | sledenje dobavam materiala | ročno v skladišču |
| **Spletna plačila** | avans pred montažo | oznaka »plačano« |
| **KPI poročila** (marže, produktivnost) | vodenje podjetja | 4 ploščice + lijak |
| **Pravice po vlogah** | monter ne vidi cen | vloga obstaja, omejitev ni |
| **Povezave z računovodstvom** | brez dvojnega vnosa | izvoz ni |

---

## 8. Predlog: 8 izboljšav, po vrsti donosa

| # | Izboljšava | Učinek | Trud |
| --- | --- | --- | --- |
| 1 | **Spletna stran za potrditev ponudbe** (javni link + QR, podpis/ime, datum/ura, zapis v ponudbo) | stranka potrdi v minuti; dokaz za reklamacije | M |
| 2 | **Revizije ponudbe** (različica A/B/C, primerjava skupaj, izbrana postane naročilo) | višja konverzija, manj "najpremislil se bom" | M |
| 3 | **Planer s povleci-in-spusti** (teden po ekipah, barve po tipu) | hitro preurejanje ob spremembah | M |
| 4 | **SMS/e-pošta stranki iz termina** (potrditev + »ekipa prihaja jutri«) | manj klicev, manj nepripravljenih strank | S |
| 5 | **Beleženje časa montaže** (start/stop v evidenci, ure v poročilu) | dejanska marža po poslu | S |
| 6 | **Naročilnice dobaviteljem** (iz pakirne liste, status naročeno/dobavljeno) | manj telefonskih naročil | M |
| 7 | **Pravice po vlogah** (monter brez cen, kupec brez notranjih opomb) | zaščita marže | S |
| 8 | **Izvoz v računovodstvo** (CSV/XML za e-račune) | brez dvojnega vnosa | S |

**Priporočilo:** 1 → 2 → 3. Prva dva prinašata denar (hitrejši in dokazljiv »da«), tretji rešuje
vsakodnevno logistiko. Ostalo je nadgradnja, ko bo osnova v uporabi.

---

## 9. Kaj ostaja naša posebnost (ne zapraviti je)

Smart Glazier je generičen sistem za steklo. Roksalov adut je **pot od fotografije do papirja**:
monter na terasi fotografira, aplikacija izmeri in nariše, kupec podpiše, ekipa dobi A4 z QR kodo,
pisarna pa račun — vse v enem dnevu in brez risanja. Tega noben od pregledanih sistemov ne
kombinira na enem mestu.

---

### Viri
- smartglazier.com — *Software for Glass Installers*, *Smart Glazier Business*, *Glass Field
  Management*, *Quoting & Estimating*, *Pricing*, *Shower Measurement App* (2026)
- Capterra, GetApp — profili in cene Smart Glazier Software (2026)
- ContractorSoftwareHub, QuoteIQ — neodvisne primerjave cen Design/Business/Connect (2026)
- GlassBuild America — predstavitev ponudnika (2026)
