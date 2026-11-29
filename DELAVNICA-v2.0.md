# Delavnica (v2.0) — delavniška risba in razrezna lista

*Narejeno 29. 11. 2026 kot prva točka načrta v2.0 iz [`ANALIZA-konkurenca.md`](ANALIZA-konkurenca.md)
(lekcija CAD60: risba ni narisana, ampak izračunana iz modela izdelka).*

---

## 1. Kaj to je

V aplikaciji je nov modul **Delavnica** (`#/workshop`, `public/workshop.js`). Iz nekaj mer
(dolžina, višina/globina, razmik stebrov, širina deske, reža) nastane **delavniška risba A4** z
razporedom stebrov in desk, prerezom sestave, **razrezno listo** z dolžinami, številom kosov,
potrebnimi palicami in **odstotkom odpadka**, maso ter oceno materiala in montaže.

Risba se **ne riše ročno**: vsakič znova se izračuna iz parametrov, zato so vse kote in količine med
sabo skladne.

## 2. Potek

```
izmera (fotografija)  →  gumb »Delavniška risba«  →  urejevalnik z živim izračunom
                       →  shrani (R1)  →  sprememba mer = nova revizija (R2 …)
                       →  Natisni / PDF · Prenesi SVG · Razrez (CSV) · V ponudbo
```

V seznamu so kartice z mini risbo, revizijo (`R1`, `R2`), maso, številom palic in odpadkom; barva
odpadka je rdeča, ko preseže 25 %.

## 3. Parametrični modeli (5 sistemov)

| Sistem | Kaj izračuna |
| --- | --- |
| **Ograja** | število polj in stebrov iz razmika (zaokroženo navzgor, enakomerno porazdeljeno), svetla širina polja = razmik − steber, število vrst desk iz svetle višine (višina − zgornja letva 60 mm − spodnja 40 mm), deske po poljih, 2 letvi, vijaki (4 na desko), pritrdilni komplet na steber; podprte so vodoravne in pokončne deske |
| **Terasa** | vrste desk iz globine in reže, delitev daljših desk na palice 3 m, nosilci iz razmika (razdeljeni na palice 6 m), spone, vijaki, distančniki |
| **Napušč / strop** | enako kot terasa (druga cena montaže) |
| **Fasada** | pokončne deske iz širine in reže, alu profili iz razmika podkonstrukcije, vijaki, distančniki |
| **Pregradna stena** | enako kot fasada z alu profili in drugo ceno montaže |

Vsi modeli vračajo: geometrijo za risanje, **kose** (`{profil, dolžina, količina}`), **razrez po
palicah**, maso in ceno.

## 4. Razrez in odpadek (algoritem)

1. Kose razvrstimo po profilih; kos, daljši od palice, razdelimo na enake dele, ki se prilegajo
   palici (npr. letev 18 m → 10 kosov po 3,6 m iz palic 4 m).
2. Za vsak profil izvedemo **first-fit decreasing**: kose sortiramo padajoče in jih zlagamo v prvo
   palico, kjer je še prostor.
3. Rezultat: število palic, izkoristek, **odpadek v mm in %**, skupna dolžina, masa in cena.
4. Drobni material (vijaki, spone, pritrdila, distančniki) se šteje po kosih in ne obremenjuje
   razreza.

Register profilov (`WS_P`) vsebuje naziv, kodo, **kg/m**, **€/m ali €/kos** in **dolžino palice**.
Cene so demo vrednosti, ki jih je treba pred uporabo uskladiti z aktualnim cenikom.

## 5. Preverjene številke (test)

**Ograja 18 m × 1,10 m, stebri 68 mm na 120 cm, deska 140 mm, reža 8 mm:**

| Postavka | Rezultat |
| --- | --- |
| Polja / stebri | 15 / 16 |
| Svetla mera polja × višina desk | 1132 × 1000 mm |
| Vrst desk / kosov | 6 / 90 |
| Deske | 90 × 1132 mm → **45 palic (3 m), odpad 25 %** |
| Letve | 2 × 18 m → 10 × 3600 mm iz palic 4 m, odpad 10 % |
| Stebri | 16 × 1100 mm → 8 palic, odpad 27 % |
| Vijaki / pritrdila | 360 kos / 16 kos |
| Masa | **607 kg** |
| Material / montaža | 2.176 € / 18 m × 45 € = 810 € |
| **Skupaj ocena** | **2.986 €** |
| Skupni odpadek | 21,9 % |

**Terasa 6 × 4 m** (deska 140, reža 5, nosilci na 40 cm): 27 vrst desk, 54 × 3000 mm, 11 × 6000 mm
nosilcev, 24 m², 841 kg, odpad 0 %, ocena 3.796 €.
**Fasada 12 × 4 m** (pokončno, profili na 50 cm): 164 × 2000 mm desk, 25 × 4000 mm alu profilov,
48 m², 1.702 kg, ocena 7.096 €.

## 6. Revizije

- Nov načrt ima `R1`. Vsaka sprememba **mer, razmikov, profila ali sistema** ob shranjevanju dvigne
  revizijo (`R2`, `R3` …) in v `rev_log` zapiše datum in opombo.
- Revizija je vidna na kartici, v glavi risbe (`R2`), v naslovnem bloku (`Revizija R2 · datum`) in v
  opombah risbe (`Revizije: R1 … · R2 …`).
- Sprememba samo opomb ali statusa revizije **ne** dvigne — da revizije ostanejo smiselne.

## 7. Kaj risba vsebuje

| Območje | Vsebina |
| --- | --- |
| Glava | naziv, sistem, podjetje, številka revizije |
| Glavni pogled | ograja/pregrada/fasada: pogled z oznakami stebrov P1…Pn in kotno verigo polj; terasa/napušč: tloris z vrstami desk in nosilci N1…Nn |
| Prerez | sestava desk z režo, prerez nosilca/podkonstrukcije, pritrditev |
| Razrezna lista | koda, profil, dolžina, kosi, skupni metri, palice in odpadek po profilih |
| Povzetek | dolžina/površina, masa, material, montaža, skupaj |
| Opombe in tehnologija | opombe modela, opozorila, uporabljene palice, revizije |
| Naslovni blok | naročilo, kupec, sistem, mere, revizija, izdelal, list 1/1 |

Tisk je pripravljen na **A4 ležeče** (`@page{size:A4 landscape}`), izvoz SVG in CSV (razrezna lista
za Excel).

## 8. Povezave z drugimi moduli

- **Izmere → Delavnica:** gumb »Delavniška risba« v urejevalniku izmere prenese dolžino iz orisa
  (npr. 408 cm), višino in razmik stebrov; iz izmere lahko načrt ustvarite tudi prek »Iz izmere« na
  seznamu načrtov.
- **Delavnica → Ponudbe:** »V ponudbo« ustvari ponudbo s količinami iz razrezne liste (profili po
  metrih/kosih + montaža) in opombo, da je razrezna lista priložena.
- **Naročila:** načrt se veže na naročilo, zato se v naslovnem bloku izpišeta naročilo in kupec.

## 9. Omejitve (pošteno)

- Risba je **shematska in ni v merilu** — za izdelavo so merodajne kote in razrezna lista.
- Modeli so **pravokotni**; poševne in stopničaste izvedbe še niso parametrizirane (za zdaj jih
  opišete v opombah in merite ročno).
- **Cene in mase so demo** iz registra profilov; pred uporabo jih uskladite s cenikom.
- Ni še: izvoza DXF/STEP, večlistne risbe (detajli), 3D pogleda, povezave z zalogo v skladišču
  (rezervacija materiala), naročilnice dobavitelju iz razrezne liste.

## 10. Naslednji koraki (od tu)

1. **Rezervacija materiala iz skladišča** po razrezni listi (primerjava z `materials.stock`).
2. **Naročilnica dobavitelju** iz manjkajočih profilov.
3. **DXF** za CNC in **večlistna risba** (detajli spojev).
4. **3D pogled** za stranko (iz istega modela).
5. Uskladitev cen profilov z dejanskim cenikom in dolžin palic z dobaviteljevimi.
