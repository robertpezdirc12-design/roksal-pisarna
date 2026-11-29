# v3.0 — Skica s terena: ročno risanje na praznem listu z orodji, ki vstavljajo

**Datum:** 29. 11. 2026 · **Verzija:** v3.0 · Monterju ni treba več nositi bloka in svinčnika.
Na telefonu ali tablici riše **s prstom po praznem mrežastem listu**, a ne »na pamet«: orodja
**vstavljajo prave elemente** — stebre, deske, dimenzije, simbole, opombe — in iz risbe nastane
popis, ki ga pisarna lahko uporabi. Zajem s terena (v2.9) ostaja za primere, ko ima monter
fotografijo; skica je za tisto, kar je treba **narisati od začetka** (tloris, razpored, potek ograje,
kaj je na levi in kaj na desni).

---

## 1. Kako to delajo profesionalci (raziskava pred implementacijo)

| Vir | Kaj smo vzeli |
| --- | --- |
| [ArcSite — risanje na terenu](https://www.arcsite.com/features/drawing) | Vzorec »digitalni milimetrski papir«: **najprej merilo**, nato risanje s prstom, dimenzije in **vstavljanje elementov iz knjižnice**, na koncu popis in ponudba — vse na tablici, brez CAD znanja. |
| [ArcSite — koraki risanja tlorisa](https://www.arcsite.com/blog/site-plan-drawing-examples) | 6 korakov: 1) nastavi merilo, 2) nariši osnovne oblike, 3) **dodaj mere**, 4) **vstavi elemente iz knjižnice**, 5) opombe/fotografije, 6) shrani in deli. |
| [ArcSite — lastnosti orodij (AECCafe)](https://www10.aeccafe.com/blogs/aeccafevoice/2015/09/23/arcsite-converts-freehand-drawing-into-perfect-geometry/) | Prosta risba se sproti »poravna«, elemente se da **vstaviti in urediti po merah** (»smart dimension editing«), knjižnica simbolov, **umerjanje risbe z znano mero**. |
| [MagicPlan](https://apps.apple.com/us/app/magicplan/id427424432) | Merilo in mere so temelj; risba brez mere ni uporabna za ponudbo — zato je vsaka dimenzija v naši skici **vrednost, ki jo je mogoče popraviti z mero z metra**. |

**Vzorec v eni vrstici:** merilo → risanje s prstom → **dimenzije** → **vstavljanje elementov**
(steber, deska, simbol) → opombe → shrani/natisni/deli. Naša različica doda še **vstavljanje po merah**
(vpišeš dolžino in kot, element se postavi točno) in **kalibracijo z znano mero**.

---

## 2. Kaj monter dobi

### Orodja (levo zgoraj, prst)

| Orodje | Kaj naredi |
| --- | --- |
| **Pero** | prosta črta s prstom (za obrise, obstoječe stanje) |
| **Črta** | ravna črta od točke do točke |
| **Pravokotnik** | površina (terasa, stena); sproti izpiše mere × |
| **Dimenzija** | potegneš med dvema točkama → puščici in **mera v cm** |
| **Steber** | klikneš, kam pride steber (temni kvadrat, oznaka S) |
| **Deska** | potegneš po dolžini — nariše se **debela črta v debelini deske (14 cm)**, z dolžino |
| **Opomba** | klikneš in vpišeš besedilo na risbo |
| **Simbol** | knjižnica: žleb, luč, odtok/peskolov, prehod/vrata, jašek, drevo, klima, snežna ovira |
| **Briši** | klikneš element in ga odstrani |
| ↶ ↷ 🗑 | razveljavi, ponovi, počisti |

### Nastavitve lista

* **Mreža** 25 cm / 50 cm / 1 m ali brez, **pripenjanje na mrežo** (da črte niso »migajoče«),
* **merilo** 30–140 px/m in **merilna palica** spodaj levo (veš, koliko je 1 m na zaslonu),
* velikost lista ≈ 13 × 7 m pri 60 px/m (izpiše se sproti).

### »Vstavi po merah« — funkcije, ki vstavljajo

Namesto risanja na oko:

| Vstavi | Vnos | Rezultat |
| --- | --- | --- |
| **Desko** | dolžina (cm) + kot | deska točne dolžine |
| **Dimenzijo** | mera (cm) + kot | dimenzija s pravo mero z metra |
| **Vrsto stebrov** | skupna dolžina + želeni razmik | stebri, enakomerno razporejeni; izpiše dejanski razmik (npr. 5 stebrov na 100 cm) |

### Popravek mere (kalibracija)

**Dvakrat klikni na dimenzijo** in vpiši pravo mero z metra — po njej se **premeri cela risba**
(vsi elementi se proporcionalno povečajo/skrajšajo), dimenzija pa dobi oznako, da je preverjena.
Tako merilo nastavijo tudi ImageMeter in podobni pripomočki; risba brez preverjene mere nosi opozorilo.

### Povzetek in izhod

* **Koliko je narisanega**: stebri, deske (+ skupna dolžina), dimenzije (+ najdaljša), simboli, opombe, proste risbe.
* **Preveri**: opozorila (brez naziva, prazna risba, samo en steber, ni dimenzije, dimenzija ni preverjena z metrom).
* **Shrani skico** → *Moje skice* (status »Oddano v pisarno«), pozneje jo odpreš in dopolniš.
* **Natisni A4** — risba + popis + mere + na terenu + merilo + narisal + datum, glava Roksal.
* **Kopiraj povzetek** (SMS/Viber), **Shrani kot sliko (SVG)**.

---

## 3. Pravice (zrcali v2.8/v2.9)

| Vloga | Skice |
| --- | --- |
| **Monter** | bere in piše **samo svoje** (`created_by`), tuje → 403 pri odpiranju, urejanju in brisanju |
| **Prodaja / admin** | vidita in urejata vse skice |
| **Računovodstvo** | **403** (skice niso računovodski dokument) |

Preverjeno na strežniku (`POLICY`, `scopeRows`, `ownOnly`) **in** v vmesniku (`POLICY` v `app.js`),
ter v samostojni različici (`build-local-api.js`).

---

## 4. Preverjeno (29. 11. 2026)

| Preizkus | Rezultat |
| --- | --- |
| Pero, črta, pravokotnik, deska, steber, dimenzija, simbol, opomba | vsi vnosi nastanejo ✔ |
| Pripenjanje na mrežo 25 cm | koordinate zaokrožene ✔ |
| Vstavi desko 240 cm / vrsto stebrov 400 cm na 100 cm | 5 stebrov na 100 cm ✔, povzetek se ujema |
| Dimenzija 240 px pri 60 px/m | izpiše **400 cm** ✔ |
| Kalibracija: dvojni klik → vpiši 300 cm | dolžina 240 → **180 px**, oznaka **300 cm** ✔ (merilo lista ostane) |
| Razveljavi / ponovi | 13 → 12 → 13 elementov ✔ |
| Shrani + odpri iz *Mojih skic* | naziv in **13 elementov** obnovljenih ✔ |
| A4 tisk | risba + popis (8 stebrov, 3 deske, 1 dimenzija, 1 simbol) ✔ |
| Kopiraj povzetek | besedilo v odložišču ✔ |
| Izvoz SVG | datoteka se prenese ✔ |
| Mobilno 412 px, dotik | risanje s prstom ✔, **brez vodoravnega drsenja** ✔ |
| Pravice (API) | monter 2 svoji, prodaja 3 vse, računovodstvo **403**, tuje urejanje/brisanje **403** ✔ |
| Demo brez strežnika | skica se odpre in shrani v pomnilnik brskalnika ✔ |

---

## 5. Posnetki

| Datoteka | Kaj kaže |
| --- | --- |
| `shots/185-skica-prazen-list.png` | prazen mrežast list, orodja, merilna palica |
| `shots/186-skica-narisano.png` | deske, stebri, dimenzija, simbol — risano s prstom |
| `shots/187-skica-vstavljanje-po-merah.png` | »Vstavi po merah«: vrsta stebrov 450 cm na 150 cm |
| `shots/188-skica-kalibracija-mere.png` | popravek mere z metrom (1200 cm) po dvojnem kliku |
| `shots/189-skica-mobilno.png` | telefon 412 px: orodja, list, povzetek pod risbo |
| `shots/190-skica-tisk-a4.png` | natisnjen A4 list s popisom |

---

## 6. Omejitve in naslednji koraki

* Risba je **terenski pripomoček**, ne delavniška risba: mere se pred izdelavo preverijo z metrom
  (zato opozorila in kalibracija). Za izdelavo se uporabi **Delavnica** (v2.0) ali **Zajem** (v2.9).
* Ni še **prenosa skice v delavnico/ponudbo** z enim gumbom (naslednji korak: »Ustvari risbo iz skice«).
* Fotografija kot ozadje lista (risanje čez sliko) ni del te različice — to je domena *Zajema s terena*.
* Slogi: na telefonu se skrijejo napisi orodij (ostanejo ikone), seznam skic se drsi vodoravno znotraj
  svojega okvirja (stran se ne premika).
