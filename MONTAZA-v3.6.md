# Montaža — kaj monter potrebuje na objektu (v3.6)

Nova stran **Montaža** (`#/montaza`) je monterjev priročnik za objekt. Vsebina ni izmišljena:
prepisana je iz uradnih virov Roksala — [navodil za montažo WPC terasnih desk](https://roksal.com/wp-content/uploads/WOODCORE_navodila_za_montazo-sl.pdf)
in strani izdelkov na [roksal.com](https://roksal.com/) (terasa, prečna ograja, fasada).

Stran je v meniju monterja takoj za *Meritvenimi listi*, na **Moj dan** pa je med hitrimi gumbi
»Pogoji in izračun«. Deluje tudi brez povezave (vse se računa v telefonu).

---

## 1. Pogoji pred začetkom

Monter vpiše, kar izmeri na objektu; aplikacija takoj pokaže, ali se sme začeti.

| Preverjanje | Pravilo (vir) | Kaj naredi aplikacija |
| --- | --- | --- |
| Temperatura zraka | montaža pod **+5 °C ni dovoljena** (navodila) | rdeče opozorilo in »Še ni za začetek« |
| Padec podlage | najmanj **1 cm/m**; sicer padec naredi s podkonstrukcijo; zastajanje vode + zmrzovanje poka deske in **garancija tega ne krije** | opozorilo z razlago |
| Podlaga | beton **≥ 6 cm**; gramoz/tampon → zgornjih 100 mm zamenjaj z betonom; ravna plošča → padec z letvami | opomba glede na izbiro |
| Skladiščenje | suho, zračno, ravna podlaga po celotni dolžini — **drugače ni reklamacije** | kontrolna kljukica |
| Reža med deskami | **5–6 mm**, ob zidu vsaj **6 mm** | kontrolna kljukica |
| Letve | **30–35 cm** (sredina 33–38 cm), podložene za odtok | kontrolna kljukica |
| Zaključna letev | ne ob zidu / betonskem robniku (voda mora odteči) | kontrolna kljukica |

Gumb **Zapiši v evidenco** shrani celoten seznam (in izračun) kot poročilo s terena —
pisarna ga vidi v *Evidencah*, vključno s kontrolnim seznamom v JSON obliki. Brez povezave gre
zapis v čakalno vrsto in se pošlje sam (kot pri sporočilih).

Gumb **Natisni A4** pripravi en list: pogoji, izračun in podpisi (monter / vodja montaže).

## 2. Terasa — izračun

Vneseš **dolžino, širino, dolžino deske (4 m / 2,2 m), razmik letev (30/33/35 cm), temperaturo
ob montaži in smer desk glede na padec**. Aplikacija izračuna:

* **deske** (vrste prek širine × kosi po dolžini, z režo 5,5 mm),
* **letve 2,2 m** (število letev po razmiku, kosi po dolžini),
* **distančnike** (med dvema deskama na vsaki letvi) in **vijake** (+ začetni),
* **zaključno letev** (dve strani, kosi največ 2 m),
* **rezervo za raztezek** po tabeli iz navodil glede na temperaturo ob montaži
  (npr. deska 4 m: pri −5 °C **8 mm**, pri 0 °C **7 mm**, pri 20 °C **5 mm**).

Opomniki, ki jih izračun doda sam:

* če deska ne pokrije dolžine → dolžinskim spojem se izogni; če se ne moreš, dve deski v nasprotni
  smeri in alu cev **3 cm daljša** na vsaki strani,
* če so deske **prečno na padec** → vsako desko odreži pod kotom **5°** in **5 cm od roba** z
  spodnje strani zvrtaj **fi 4,2 mm** v vsak prekat,
* letve točkovno podlagaj samo z **alu cevjo**, v razmaku do **60 cm**.

## 3. Ograja — izračun

Vneseš **dolžino, višino, profil** (ROMB-67 / POLNA-128 / DESKA-150) in ali je ročaj.
Stebri se izračunajo tako, da razmik **nikoli ne preseže** dovoljenega:

| Profil | Največji razmik stebrov | Posebnost |
| --- | --- | --- |
| ROMB-67 (67 × 26 × 5800) | **145 cm** | alu cev v sredini **obvezna**; vrtanje 3,2 mm skozi romb in alu, nato romb 4,2–4,5 mm |
| POLNA-128 (128 × 16,5 × 2200) | **110 cm** | vidno vijačenje, predvrtaj 1 mm več |
| DESKA-150 (150 × 25 × 4000) | **133 cm** | vidno vijačenje po sredini rebra |

Doda še število desk (višina / širina profila + 5 mm reže, ročaj zasede 45 mm) in kose ročaja
(največ 4 m). Opomniki: spoj na stebru → vijak **3 cm od roba reza**; ročaj na **50 cm**, luknja
1 mm več, v kotih 1 mm reže, na sredini dilatacijska reža.

## 4. Fasada — referenca

Kratke kartice s pravili za montažo, da monterju ni treba iskati po spletu:

* **Romb:** macesnove letve **4 × 6 cm na 70–80 cm**, romb 2,6 + 0,5 = **7,1 cm** skupne debeline,
  okoli oken alu pločevina 2 mm, vsaka deska pritrjena **samo zgoraj**.
* **Polna deska 100:** letve **4 × 7 cm na 70–80 cm**, pri pokončni postavitvi še **2 × 7 cm na ≤ 50 cm**.
* **Kubo:** alu cevi 20 × 60 × 2 (ali 25 × 25 × 2 / 20 × 20 × 2), podlaga pobarvana črno.
* **Vedno:** fasada mora dihati, deske niso nosilni element, luknja vedno večja od vijaka.

---

## Zakaj ravno to

Monter na objektu potrebuje tri stvari, ki jih doslej ni imel na enem mestu:

1. **ali sme začeti** (temperatura, padec, podlaga) — najpogostejši vzrok reklamacij,
2. **koliko materiala** (deske, letve, distančniki, stebri) — brez računanja na papirju,
3. **kaj pri tej meri velja** (5° rez, alu cev, 3 cm od roba) — da se izogne napaki, ki bi
   izničila garancijo.

Vse troje je zdaj v enem zaslonu, ki dela tudi brez signala, rezultat pa gre v pisarno z enim gumbom.
