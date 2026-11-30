# Analiza in predlog — monter, meritve, skice in tehnične risbe
### Roksal d.o.o. · WPC WoodCore · stanje 30. 11. 2026 (aplikacija v3.21.0)

Namen dokumenta: pogledati firmo in njen program skozi oči **monterja na terenu**, ugotoviti, kaj mu
danes dela največje težave (meritve, skice, risanje — vse ročno), in predlagati konkreten načrt, da
tehnična risba postane **profesionalna, a dovolj preprosta za nekoga, ki ni računalničar**.

---

## 0. Povzetek za lastnika — 6 stvari, ki jih vidim

1. **Risba danes pove, kaj izrezati, ne pa še, kako pritrditi.** Na risbi so palice, kosi in kote,
   manjkajo pa pritrdila: kateri vijak, s katerim svedrom, na kolikšnem razmaku in kje točno.
   Monter si to še vedno razlaga po spominu — tam nastanejo napake in reklamacije.
2. **Katalog v aplikaciji se ne ujema s programom, ki ga prodajate.** Aplikacija računa z desko
   140 × 25 in palicami 3000/6000 mm; na vaši strani so deske **150 × 25 × 4000 / 2200 mm**,
   podložna letev **40 × 30 × 2200**, zaključna letev **45 × 55 × 4000 / 2200**, ročaj **92 × 45 × 5800**.
   To pomeni napačno razrezno listo in napačne količine v ponudbi. To je najbolj nujen popravek.
3. **Manjkajo trije izdelki, ki jih stran omenja in jih monter dela:** stopnice, klopi in letna
   kuhinja/pergola. Za stopnice in klopi danes ni ne risbe ne izračuna.
4. **Meritev je še vedno ročna.** Aplikacija ima izmero iz fotografije, ne pa vodenega meritvenega
   postopka »korak 1–7« z risbo, ki pokaže, kje se meri (to smo v v3.21.0 začeli na papirnatem listu).
5. **Skica s terena se začne s prazno mrežo.** Monter, ki ni risar, ne ve, kje začeti. Rešitev so
   šablone: »terasa 4 × 3 m«, »ograja 8 m«, »stopnice 5 stopnic« — en klik, obris je na risbi.
6. **Vse to gre v eno smer:** risba za monterja mora biti *slika z velikimi oznakami in tremi
   koraki*, ne tehnični list, ki ga bere inženir. Podrobno v poglavjih 7–9.

---

## 1. Kaj sem pregledal

**Spletna stran roksal.com** (javno dostopno):

| Stran | Kaj sem vzel iz nje |
|---|---|
| [roksal.com](https://roksal.com/) | program: terase, prečne in pokončne ograje, fasade; 15 let garancije; reference (terase, bazeni, letna kuhinja) |
| [Deske za teraso](https://roksal.com/woodcore-wpc-deske/wpc-deske-za-teraso/) | deske 150 × 25 × 4000 / 2200, letve 40 × 30 × 2200, alu cev 6 m, zaključna letev 45 × 55, začetni distančnik, distančnik, inox vijak; višina sestave 5,5 / 6,5 cm; padec ≥ 1 cm/m |
| [Navodila za montažo (PDF)](https://roksal.com/wp-content/uploads/WOODCORE_navodila_za_montazo-sl.pdf) | razmik letev 33–38 cm (oz. 30–35 cm), turbo vijak 6,7 × 80, reža 5–6 mm, raztezek po temperaturah, 5° rez + luknje ⌀4,2 mm, zaključna letev 2 m / 30 cm |
| [Prečna ograja](https://roksal.com/woodcore-wpc-deske/balkonske-ograje-in-dvoriscne-ograje/wpc-precna-ograja/) | romb 67 × 26 × 5800 (max steber 145 cm), polna 128 × 16,5 × 2200 (110 cm), deska 150 (130 cm); spoj na stebru 3 cm od reza; ročaj 50 cm |
| [Pokončna ograja](https://roksal.com/woodcore-wpc-deske/balkonske-ograje-in-dvoriscne-ograje/wpc-ograja-pokoncna/) | polna 57/32 (max steber 150 cm), polna 100 (nosilci 80 cm), polna 128 (100 cm), romb 67 (110 cm); odmiki vijaka 3 / 10 / 15 cm |
| [Fasada](https://roksal.com/woodcore-wpc-deske/wpc-deske-za-fasado/) | morale 4 × 6 / 4 × 7 cm na 70–80 cm, romb s fasadnim klipom, kubo 80 × 42 × 5800 (alu 20 × 60 × 2), polna 100 × 12 × 5800 |

**Aplikacija Roksal (v3.21.0):** modeli `wsDeckModel`, `wsFenceModel`, `wsWallModel`, katalog `WS_P`,
risba A4 `buildWorkshopSvg`, razrezna lista, liste razreza + nalepke, meritveni listi, skica s terena.

Kar sem posebej preveril na strani: **vsi podatki o pritrditvi so tam že zapisani** — v besedilu
navodil in na produktnih straneh. Težava ni pomanjkanje podatkov v firmi, ampak to, da v risbi niso
zbrani na enem mestu, kjer jih monter potrebuje.

---

## 2. Kaj firma prodaja (in kaj monter vgrajuje)

| Skupina | Profili / elementi | Dimenzije | Kje se uporablja |
|---|---|---|---|
| Terasne deske | KLASIK, RUSTIC | 150 × 25 × **4000 / 2200** mm | terase, balkoni, pohodne površine |
| Prečna ograja | ROMB-67 | 67 × 26 × 5800 (z alu cevjo v sredini) | ograje z nevidnim vijačenjem |
| | POLNA-128 | 128 × 16,5 × 2200 | ograje z vidnim vijačenjem |
| | DESKA-150 | 150 × 25 × 4000 / 2200 | cenejša prečna ograja |
| Pokončna ograja | POLNA-57-32 | 57 × 32 × 5800 | gosta pokončna ograja, skrito vijačenje |
| | POLNA-100 | 100 × 12 × 5800 | pokončna ograja, vidno vijačenje |
| | POLNA-128 | 128 × 16 × 2200 | pokončna ali prečna |
| | ROMB-67 | 67 × 26 × 5800 | pokončna s kotniki |
| Fasada | ROMB-67, KUBO | 67 × 26 × 5800; 80 × 42 × 5800 / 5000 | fasadne obloge, prezračevane |
| | POLNA-100 | 100 × 12 × 5800 | polna fasadna obloga |
| Podkonstrukcija | podložna letev WPC | 40 × 30 × 2200 | terase |
| | alu podložna cev | 6 m, različne višine | terase na neravni podlagi |
| | macesnove morale | 4 × 6 / 4 × 7 cm | fasade |
| | alu cevi | 20 × 60 × 2, 25 × 25 × 2, 20 × 20 × 2 | kubo, pokončne ograje |
| Zaključki | zaključna letev | 45 × 55 × 4000 / 2200 | robovi terase in ograje |
| | ročaj | 92 × 45 × 5800 (notranji 55 × 30) | ograje, stopnice |
| | čepi, kotniki, distančniki, začetni distančnik | — | zaključki in pritrditev |

**Nedoslednosti na sami strani** (za uskladitev, ne kritika — a monter jih opazi):

- polna deska: ponekod **128 × 16,5**, drugje **128 × 16** mm;
- deska 150 pri prečni ograji: **130 cm** v enem odstavku, **133–140 cm** v drugem;
- ročaj: **92 × 45** in **95 × 45** mm (dva različna profila, oba navedena).

Predlog: v aplikaciji imejmo **en register profilov** (en vir resnice), ki ga potrdi lastnik; stran se
potem uskladi z njim.

---

## 3. Monter — kdo je in kje ga »boli«

**Persona (povprečen dan):** Igor/Viktor/Tine, 8–17 h na objektu, telefon v roki, rokavice, sonce ali
dež. Nima prenosnika, ne piše v Excel. Rad naredi dobro in hitro — stran je polna pohval strankam
točno o monterjih (»natančnost«, »skrb za detajle«, »držal se je vseh rokov«). Njegovo delo se meri v
tem, ali se vrne na objekt zaradi napake.

| # | Bolečina danes (monter) | Kako je zdaj rešeno v aplikaciji |
|---|---|---|
| 1 | Mere si zapiše na papir/roko, potem jih prepisuje v pisarno | meritveni listi ✔ (papir + app), a brez vodenja »kje meriti« — delno |
| 2 | Skico nariše na papir, pisarna je ne razume | skica s terena ✔, a začne s prazno mrežo — delno |
| 3 | Ne ve, kje je vijak in kateri vijak | **✘ ni na risbi** |
| 4 | Ne ve, na kolikšnem razmaku so nosilci oz. morale | ✔ v opombah risbe (besedilo) |
| 5 | Pozabi na dilatacijo/režo ob zidu → reklamacija | ✘ (podatek je v navodilih, ne v risbi) |
| 6 | Na terenu ugotovi, da razmik stebrov ne ustreza profilu | ✘ (meje so le v navodilih na strani) |
| 7 | Stopnice in klopi nima s čim izračunati | **✘ ni modela** |
| 8 | Kliče v pisarno za vsako podrobnost (»koliko spon?«) | delno: razrezna lista ✔, pritrdila ✘ |
| 9 | Na terenu brez signala | ✔ offline naročila/sporočila; risba ✘ |

Sklep: aplikacija monterju **že pomaga pri merjenju in skici**, a **pri pritrditvi in pri izdelkih,
ki jih dela največ (stopnice, klopi), ga pušča samega**.

---

## 4. Kaj mora biti na risbi, ki jo monter dobi v roke

Kontrolni seznam (ocena obstoječe risbe v3.21.0):

| # | Zahteva | Stanje |
|---|---|---|
| 1 | Mere v mm, vse glavne kote | ✔ |
| 2 | Kotna veriga razmikov (nosilci, profili, stebri) | ✔ (dodano v3.21.0) |
| 3 | Oznake kosov, ki se ujemajo z nalepkami in razrezno listo | ✔ (K‑kode, D140 …) |
| 4 | Reža med deskami + reža ob zidu | ✔ reža / ✘ reža ob zidu |
| 5 | Smer desk in smer padca | ✘ |
| 6 | **Kateri vijak, kje, s katerim svedrom, na kolikšnem razmaku** | **✘** |
| 7 | Detajl pritrditve v povečavi (A, B, C) | delno (shematski prerez) |
| 8 | Dilatacije in raztezek (mm pri določeni dolžini) | ✘ |
| 9 | Tabela pritrdil s količinami (koliko spon, vijakov, svedrov) | ✔ v razrezni listi, ✘ na risbi kot »vijačenje« |
| 10 | Opozorila, ki izničijo garancijo (temp. < +5 °C, brez podlage) | ✘ |
| 11 | Povezava na navodila (QR) | ✔ QR za revizijo; ✘ za navodila |
| 12 | Koraki montaže 1–2–3–4 v slikah | ✘ |
| 13 | Jezik brez žargonа (»pritrdi«, ne »fiksiraj s pritrdilnim elementom«) | ✔ večinoma |
| 14 | Berljivo na telefonu in na A4 v delavnici | ✔ A4, telefon ✘ |

---

## 5. Pritrdila in vijačenje po sistemih — zbrano z vaše strani

> Vse spodnje številke so **iz vaših navodil in produktnih strani** (povezave v pogl. 1). Predlagam,
> da jih vpišemo v aplikacijo kot »pravila pritrditve« — enkrat, in od takrat so na vsaki risbi.

### 5.1 Terasa

| Element | Pritrdilo | Sveder / luknja | Razmak | Opombe |
|---|---|---|---|---|
| Podložna letev → beton | turbo vijak za beton **6,7 × 80** | luknja manjša od vijaka + grezilo za glavo | po letvi, na vsakem stiku | beton ≥ 6 cm, tampon 100 mm; glava ne sme štrleti |
| Podložne letve med sabo | — | — | **33–38 cm** center (30–35 cm med letvami) | alu cev: točkovno podlaganje do 60 cm |
| Deska → letev (skrito) | inox **RF/spona**, vijak skozi spono | — | **na vsakem križišču deska × letev** | distančnik na vsako letev; reža med deskami **5–6 mm** |
| Prva deska / zadnja | začetni distančnik + vijak skozi desko | grezilo za glavo | na vsaki letvi | rob zaključi z letvijo |
| Zaključna letev L | inox vijak | — | **na vsakih 30 cm**, na vsaki drugi deski | letev max **2 m**; ob steni se ne montira |
| Reža ob steni | — | — | min **6 mm** (po tabeli raztezka) | 4 m deska se razteza 4–11 mm glede na T |
| Padec | — | — | **≥ 1 cm / m** | obvezen; če deske prečno na padec: rez 5° + luknje **⌀4,2 mm** ~5 cm od roba v vsak prekat |

**Raztezek desk (iz tabele v navodilih, Zahodna/Vzhodna Evropa):**

| T ob montaži | 1 m | 2 m | 3 m | 4 m |
|---|---|---|---|---|
| −25 °C | 2,3 mm | 5,5 mm | 8,3 mm | 11 mm |
| 0 °C | 1,8 mm | 3,5 mm | 5,3 mm | 7 mm |
| +10 °C | 1,5 mm | 3 mm | 4,5 mm | 6 mm |
| +25 °C | 1 mm | 2 mm | 3 mm | 4 mm |

### 5.2 Prečna ograja

| Profil | Max razmik stebrov | Vijačenje | Sveder | Posebnost |
|---|---|---|---|---|
| **ROMB-67** | **145 cm** | skrito, iz zadnje strani skozi L-kotnik v alu cev | **3,2 mm** skozi romb in alu, nato romb **4,2–4,5 mm** | brez alu cevi montaža **ni mogoča**; razmik > 145 cm → vmesna povezava (do 180 cm), ≥ 180 cm → dodatni steber |
| **POLNA-128** | **110 cm** | vidno, od spredaj skozi desko | luknja **1 mm večja** od vijaka | vijak na sredini deske |
| **DESKA-150** | **130 cm** (133–140 cm) | vidno, od spredaj | luknja **1 mm večja** od vijaka | vijak na sredini deske, kjer je rebro |
| Spoj desk na stebru | — | vijak **3 cm od roba reza** | — | velja za vse profile |
| Ročaj | — | vidno, od zgoraj skozi ročaj v nosilno cev | luknja **1 mm večja** | vijaki na **50 cm**; ročaj max **4 m**; v kotih **1 mm** reža, na sredini dilatacija |

### 5.3 Pokončna ograja

| Profil | Max razmik stebrov | Max razmik vodoravnih nosilcev | Vijačenje | Opombe |
|---|---|---|---|---|
| POLNA-57-32 | **150 cm** | **100 cm** | skrito, iz zadnje strani skozi cev | luknja v WPC **manjša** od vijaka, v konstrukcijo **večja** (raztezanje); vijak ~2/3 globine profila |
| POLNA-100 | 180 cm (do 150 cm višine), sicer 150 cm | **80 cm** | vidno iz lica | luknja v deski **1 mm večja** |
| POLNA-128 | enako | **100 cm** | vidno iz lica | reža med deskami **0,5–3 cm** |
| ROMB-67 | 145 cm | **110 cm** | skrito, prek kotnikov | enako kot prečni romb |

**Odmiki vijaka od roba reza (velja za pokončne ograje):**
minimalno **3 cm**; maksimalno **15 cm** pri konstrukciji na plošči; maksimalno **10 cm** pri bočni
montaži na ploščo (balkon).

### 5.4 Fasada

| Sistem | Podkonstrukcija | Razmak morál | Pritrditev deske | Opombe |
|---|---|---|---|---|
| **ROMB-67** | macesnove morale 4 × 6 cm | **70–80 cm** | fasadni klip na morale (skrito) | skupna debelina na izolaciji **7,1 cm**; prva letev spodaj + zgoraj, vsaka naslednja samo zgoraj (gibljivo); okoli oken alu pločevina 2 mm |
| **KUBO** | alu cev 20 × 60 × 2 (ali 25 × 25, 20 × 20) | po projektu | klip / cev | podlaga pod letvami pobarvana **črno** |
| **POLNA-100** | macesnove letve 4 × 7 cm; pri pokončni še 2 × 7 cm do 50 cm | **70–80 cm** | vidni RF vijaki s sprednje strani | izolacija obdelana z mrežico in pobarvana črno; okoli oken/vrat pločevina 2 mm |
| Vse | — | — | luknja v WPC vedno **večja** od vijaka | romb: 3,2 mm skozi romb+alu, nato romb 4,2–4,5 mm |

### 5.5 Stopnice (predlog — ni na strani, potrditi z izvedbo)

| Parameter | Predlagana vrednost |
|---|---|
| Višina stopnice (riz) | 16–18 cm (načrtovati 17) |
| Globina gazi | 30–32 cm, previs 2–3 cm |
| Širina | 100–120 cm |
| Naklon | 30–35° |
| Nosilci pod gazi | ≤ 40 cm med nosilci, 2 nosilca na gaz |
| Pritrditev gaz | spona + inox vijak na vsakem križišču; pri odprtih stopnicah skrit L-kotnik |
| Ročaj | višina 90–100 cm, vijaki na 50 cm |
| Reže | 5–6 mm med deskami gazi in med čeli |

### 5.6 Klop / klopca (predlog — ni na strani, potrditi)

| Parameter | Predlagana vrednost |
|---|---|
| Višina sedenja | 43–46 cm |
| Globina sedišča | 40–45 cm, 3 deske z režo 5–6 mm |
| Naslon | 15–20° naklona, 2–3 deske |
| Nosilci | ≤ 40 cm; vijaki skozi spono na vsak nosilec |
| Noge / sidranje | 2 nosilca, sidro 2 × na nogo |

---

## 6. Največja najdba: katalog v aplikaciji ≠ dejanski program

Aplikacija računa razrez in ponudbo iz svojega registra profilov. Primerjava z vašo stranjo:

| V aplikaciji (WS_P) | Dejansko (stran) | Posledica |
|---|---|---|
| Deska **140 × 25**, palica **3000 mm** | Deska **150 × 25**, palica **4000 / 2200 mm** | napačno število kosov in palic, napačna masa in cena |
| Nosilec **50 × 30**, palica **6000 mm** | Podložna letev **40 × 30 × 2200** | razrezna lista predvideva dolžine, ki jih ni na zalogi |
| Zaključna letev **60 × 25**, 4000 mm | Zaključna letev **45 × 55**, 4000 / 2200 | napačna količina materiala |
| Vijak **5 × 60 + sidro** kot »podkonstrukcija« | **Turbo vijak 6,7 × 80** za beton + ločeno inox RF za deske | monter ne ve, kaj vzeti; v ponudbi manjka postavka |
| — (ni profila) | **Ročaj 92 × 45 × 5800** | ročaj se ne izračuna in ne naroči |
| — (ni profila) | ROMB-67, POLNA-128, POLNA-100, POLNA-57-32, KUBO | ograje in fasade se računajo iz »terase« — napačne količine |
| — (ni modela) | **stopnice, klopi, letna kuhinja** | ni risbe, ni kalkulacije, ni pritrdil |

To je hkrati **priložnost**: ko je register enkrat pravi, lahko iz njega nastanejo vse risbe, razrezne
liste, ponudbe in naročilnice — brez podvajanja.

---

## 7. Predlog: risba 3.0 za monterja

**Načelo:** risba ostane A4 (delavnica jo natisne), a ima **tri sloje**, ki jih monter lahko vklopi:

1. **KONSTRUKCIJA** — kosi, palice, kote, nalepke (to imamo danes).
2. **PRITRDILA** *(novo)* — simboli vijakov na risbi:
   - `●` skriti vijak (spona/RF) — majhen polni krog,
   - `○` vidni vijak — krog s piko,
   - `▲` sidro / turbo vijak v beton,
   - `◧` L-kotnik,
   - vsak simbol ima **kodo V1 … V5** (npr. V1 = spona + inox vijak 4,5 × 40).
3. **MERE IN DILATACIJE** — reža ob zidu, raztezek, padec, temperature.

**Kar mora risba dobiti (konkretno):**

| Dodatek | Kako izgleda na listu |
|---|---|
| **Tabela pritrdil** | stolpci: koda · opis (vijak + sveder) · kje · razmak · količina · opomba |
| **Detajl A/B/C** | povečan prikaz 1:2 — npr. »A: stik deska × letev«, »B: zaključna letev«, »C: steber + kotnik« |
| **Oznake na risbi** | puščica z »V1 × na vsaki letvi«, ob robu pa ista koda kot v tabeli |
| **Opozorila** | rdeč pas: »Montaža pod +5 °C ni dovoljena«, »brez podlage ≥ 6 cm betona ni garancije« |
| **Dilatacijski trak** | »reža ob zidu 6 mm · 4 m deska se razteza 4–11 mm« |
| **Smer padca** | puščica z »padec 1 cm/m« |
| **QR** | do navodil za montažo (PDF) in do kratkega videa za ta sistem |
| **Preveri pred montažo** | 4 kljukice: podlaga · razmik · dilatacije · temperatura |

**Jezik:** imperativi, kratke povedi, brez tujk. Primer namesto »fiksacija distančnika« →
**»Vstavi distančnik in ga privij na vsako letvico.«**

---

## 8. Način »Monter« v aplikaciji (za nekoga, ki ni računalničar)

6 pravil, ki jih predlagam:

1. **Veliki gumbi in 3 koraki.** Na telefonu: `1. Izmeri → 2. Nariši → 3. Naredi risbo`. Nič
   skritih menijev; vsak korak ima eno veliko dejanje (min. 56 px višine).
2. **Slike namesto besed.** Vsak korak ima sličico (kje meriti, kako vijačiti) — ista slika kot na
   meritvenem listu (shema »kako meriti« iz v3.21.0).
3. **»Pokaži mi« na risbi.** Klik na vrstico v tabeli pritrdil osvetli vse vijake te vrste na risbi.
4. **Offline prvi.** Risba in pritrdila se prenesejo na telefon pred odhodom; na objektu brez signala
   vse deluje (že imamo offline queue za naročila).
5. **Glas in ena roka.** Glasovni vnos mer (»dolžina 480«) in veliki drsniki; telefon v eni roki,
   rokavice na drugi.
6. **Kljukice, ne besedila.** Monter potrjuje korake s kljukicami (podlaga ✔, razmik ✔, dilatacija ✔);
   na koncu »fotografiraj in zaključi« — fotografija gre v dokumentacijo objekta.

---

## 9. Šablone — najhitrejši način, da skica ni prazna

Skica s terena naj ob odprtju ponudi **katalog šablon** (en klik, obris + kote + pritrdila):

| Šablona | Kaj vstavi | Kaj prinese s seboj |
|---|---|---|
| **Terasa 4 × 3 m** | obris, deske, nosilci, zaključna letev | kote 400/300, razmik nosilcev 35 cm, V1/V2, reža 6 mm ob zidu |
| **Terasa 6 × 4 m (vzdolž)** | obris z dvema poljema desk | dolžinski spoj po navodilih, alu cev +3 cm |
| **Ograja 8 m ravna** | linija, stebri na 130 cm, deske | V3 (skriti) ali V4 (vidni), ročaj na 50 cm |
| **Ograja z lomom 90°** | dve liniji + vogalni steber | opozorilo »skupni steber«, 1 mm reža v kotu |
| **Stopnice 5 stopnic** | rise/gazi, 2 nosilca | višina 17 / gaz 30, V1 na vsakem nosilcu, ročaj |
| **Klop 2 m** | sedišče + naslon + noge | 3 deske, reža 5 mm, V1 |
| **Fasada z odprtino** | stena + okno | morale 70–80 cm, klip, odštevanje odprtine |
| **Napušč / pergola** | strop + nosilci | razmik 40 cm, kapnica |
| **Prazna mreža** | — | za posebne primere |

Šablona ni »risba«, ampak **izhodišče**: monter jo naloži, popravi 2–3 mere in ima skico, ki je
skladna z navodili — zato tudi pisarna dobi prave številke.

---

## 10. Kaj dodati v model (stopnice, klopi, letna kuhinja)

| Model | Vhodi (kar monter izmeri) | Risba | Pritrdila |
|---|---|---|---|
| **Stopnice** | št. stopnic, višina skupaj, širina, material gazi | pogled s strani (rise/gazi) + tloris + kote | V1 na vsak nosilec, ročaj 50 cm, reže 5–6 mm |
| **Klop** | dolžina, višina sedenja, z naslonom (da/ne) | pogled spredaj + prerez | V1 skozi spono, noge sidrane |
| **Letna kuhinja / pergola** | tloris, višina, odprtine | tloris + pogled + prerez strehe | pritrdila po elementih (kasneje) |

---

## 11. Načrt izvedbe (predlog)

**Stanje 30. 11. 2026: vse štiri izdaje so narejene in v produkciji** (v3.22.0 + v3.23.0/1,
v3.24.0, v3.25.0) — vsaka s testi, tagom in preverjanjem v produkciji.

| Verzija | Obseg | Kriterij »dokončano« | Stanje |
|---|---|---|---|
| **v3.22.0** | Register profilov usklajen z resnico (150, 40 × 30 × 2200, 45 × 55, ročaj 92 × 45, romb/polna/kubo); **sloj pritrdil** na obstoječih risbah (terasa, ograja, fasada) + tabela pritrdil + detajl A/B; QR do navodil | risba za teraso 6 × 4 ima 4 kode V1–V4 s količinami, ki se ujemajo s kalkulacijo; test | **✔ v3.22.0** |
| **v3.23.0** | **6 šablon skic** (terasa, ograja ravna, lom, stopnice, klop, fasada z odprtino) + veliki gumbi v načinu Monter | monter v 3 klikih do skice z kotami; test na telefonu | **✔ v3.23.0 / v3.23.1** |
| **v3.24.0** | **Model stopnic in klopi** (risba + razrezna lista + pritrdila) | risba stopnic z 2 nosilcema in količinami vijakov | **✔ v3.24.0** |
| **v3.25.0** | **Vodeni meritev** (korak 1–7 z slikami) + glasovni vnos + »pokaži mi« na risbi | meritev v 3 korakih brez papirja; 0 napak pri testu | **✔ v3.25.0** (3 koraki, kljukice, »pokaži mi«, prenos SVG) |

---

## 12. Vprašanja, ki jih mora potrditi lastnik

1. **Dimenzije izdelkov:** naj register sledi zdajšnjemu ceniku (150 × 25, 40 × 30 × 2200)? Imate
   še kak profil (npr. deska 140), ki ga stran ne omenja, a ga prodajate?
2. **Stopnice in klopi:** katere izvedbe delate najpogosteje (odprte/zaprte stopnice, klop z naslonom)?
   Predlagane vrednosti v 5.5 in 5.6 potrdite ali popravite.
3. **Ročaj:** kateri profil je aktualen — 92 × 45 ali 95 × 45? (na strani sta oba)
4. **Pritrdila na risbi:** želite, da so vidna že na A4, ki gre v delavnico, ali le v »monter« pogledu
   na telefonu? (predlagam oboje: na A4 tabela + simboli, na telefon »pokaži mi«)

---

*Dokument pripravljen za Roksal d.o.o. · podlaga: javna spletna stran roksal.com in navodila za
montažo WoodCore ter stanje aplikacije v3.21.0. Vse mere pritrditve izhajajo iz vaših objavljenih
navodil; kjer jih ni (stopnice, klopi), so predlagane vrednosti označene kot predlog za potrditev.*

---

## Izdano po tem dokumentu (stanje 29. 11. 2026, v3.28.0)

| Načrtovana točka | Izdaja | Kaj je v aplikaciji |
|---|---|---|
| Vodeni trije koraki | **v3.25.0** | `#/monter`: sistem → mere → preveri; kljukice, »pokaži mi«, risba/specifikacija |
| Pravila WoodCore (R1–R6) | **v3.26.0** | kartica pravil, vezana na profil + postavitev + uporabo + pritrditev |
| Naročilo po pakiranjih + masa | **v3.26.0** | `wsPacks` (440 → 2 × 200 + 1 × 100), tabela »Naročilo materiala«, masa pošiljke |
| Predlog razmikov | **v3.26.1** | terasa 35 cm (33/35/38/40), ograja 133, fasada 50 — predlog + opozorilo nad mejo |
| Specifikacija A4 (2 strani) | **v3.27.0** | `wsSpecHtml`, gumb »Specifikacija — natisni / shrani PDF«, ista številka kot na risbi |
| Shrani in nadaljuj s kodo | **v3.28.0** | koda `XXX-XXX` (brez I/O/0/1), pisarna jo vpiše v 1. koraku, tabela `monter_resume` |

Še odprto za lastnika (nespremenjeno): potrditev pakiranj pri dobavitelju, profil ročaja 92 × 45
ali 95 × 45, privzeti razmik nosilcev pri terasi (zdaj predlog 35 cm).
