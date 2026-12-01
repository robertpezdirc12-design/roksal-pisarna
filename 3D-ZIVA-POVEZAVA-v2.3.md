# 3D / živa povezava za stranko — v2.3

_Cilj: stranka si na isti povezavi, kjer potrjuje ponudbo, vrti svojo konstrukcijo v 3D — iz istih
mer, po katerih bo delavnica rezala. Brez vtičnikov, brez zunanjih knjižnic._

Zgrajeno 29. 11. 2026. Točka **4** iz načrta v [`ANALIZA-konkurenca.md`](ANALIZA-konkurenca.md).

![3D predogled na strani za stranko](shots/81-3d-ograja.png)

## 0. Kaj se je zgodilo v v3.54 (29. 11. 2026)

Do v3.53 je stran za stranko risala iz **parametrov** (`quote3d.build`), Delavnica pa iz **modela**.
Za ograjo in teraso se je ujemalo, za fasado in pregradno pa se število desk lahko razlikovalo.
Od v3.54 velja:

* **stranka** bere `GET /api/public/quote/:token/scene` — sceno iz modela (`cad/scene.js`), brez cen;
* **A4 ponudba** dobi **SVG** iz `cad/scene-svg.js` (`GET /api/cad/scene.svg?drawing=…`), z revizijo modela;
* približek iz parametrov ostane le kot rezerva, ko modela ni — in je tako tudi označen.

Dokaz: `node tests/v354.test.js` (slika = scena = risba, determinizem, pravice, javna scena brez €).

---

## 1. Od kod geometrija

3D ni ločen model — parametri so **isti kot v Delavnici** (`drawings`):

```
system, length_cm, height_cm, post_spacing, post_size, board_w, board_gap, board_dir
```

Ponudba dobi stolpec **`drawing_id`** (v obrazcu: *Delavniška risba (3D predogled)*). Če povezave
ni, strežnik vzame najnovejšo risbo istega naročila; če tudi te ni, stran 3D kartice ne prikaže —
nič se ne pokvari.

Zato se številke ujemajo z delavniško risbo in razrezno listo:

| Model | 3D predogled | Delavnica |
| --- | --- | --- |
| Ograja 18 m / 110 cm, stebri /120, deska 140, reža 8 | 16 stebrov · 90 desk | 16 stebrov · 90 desk · 45 palic |
| Terasa 600 × 400, nosilci /40 | 27 desk · 11 nosilcev | 27 vrst · 11 nosilcev |
| Fasada 1200 × 400 pokončno /50 | 82 desk · 25 profilov | 164 kos × 2000 mm (2 kosa na polje) |

## 2. Kako je narisan (`public/quote3d.js`, ~330 vrstic)

- **Telo iz škatel**: vsak element (steber, letev, deska, nosilec, profil) je kvader v metrih;
  sistem jih sestavi: ograja (stebri + letve + deske), terasa/napušč (nosilci + deske + noge),
  fasada/pregradna stena (profili + deske + osnovni/zaključni profil).
- **Projekcija**: vrtenje okoli Z (yaw) in nagib (pitch), rahla perspektiva (`focal = 3,2 × R`),
  samodejno **prilagajanje platna** (fit), da model vedno zapolni okvir.
- **Risanje**: platno (canvas 2D), obrazložitev po plasteh (podkonstrukcija → letve → deske), znotraj
  plasti po globini, odrivanje zadnjih ploskev in senčenje po normalah (`0,62 + 0,42 · N·L`).
  Zaradi plasti deske vedno prekrijejo nosilce (klasična napaka »z-bufferja« pri risanju s
  plastmi je s tem odpravljena).
- **Interakcija**: povleci za vrtenje (miš/prst), kolešček za približevanje, gumba *Ustavi vrtenje*
  in *Ponastavi pogled*, tri izvedbe (teak, rjava, antracit).
- **Zmogljivost**: 18-metrska ograja = 124 kvadrov ≈ 700 ploskev; risanje je gladko, samodejno
  vrtenje se ustavi ob dotiku in nadaljuje po 1,6 s mirovanja; ko platno ni več v dokumentu, se
  zanka ustavi (brez puščanja pomnilnika ob preklopu različic).

## 3. Kje vse se prikaže

| Kje | Kaj |
| --- | --- |
| **Stran za stranko** (`potrditev.html`) | kartica **Predogled v živo** med ponudbo in potrditvijo: 3D, izbira izvedbe, pod napisom pa mere in število kosov (`dolžina 18,00 m · višina 1,10 m · 16 stebrov · 90 desk · risba R2`) |
| **Pisarna** (`Ponudbe → Različice → 3D predogled`) | isto okno, da prodajalec vidi, kaj stranka gleda; gumb *Povezava za stranko* vodi naravnost v QR/link |
| **Samostojna različica** | 3D deluje brez omrežja (vgrajen v `standalone/Roksal-demo.html`) |

![3D v pisarni](shots/85-3d-v-pisarni.png)

## 4. Vsi sistemi v istem pogledu

| Ograja, vodoravne deske | Ograja, pokončne deske | Terasa |
| --- | --- | --- |
| ![ograja](shots/3d-ograja.png) | ![ograja pokončno](shots/3d-ograja-pokoncno.png) | ![terasa](shots/3d-terasa.png) |

| Fasada | Pregradna stena | Napušč |
| --- | --- | --- |
| ![fasada](shots/3d-fasada.png) | ![pregradna stena](shots/3d-pregradna.png) | ![napušč](shots/3d-napusc.png) |

## 5. Preverjeno (29. 11. 2026)

- stranka: 3D se izriše, meta vrstica pravilna, vrtenje z miško in prstom deluje, izbira izvedbe
  prebarva deske, **0 napak** v konzoli;
- mobilno 412 px: 0 px vodoravnega prelivanja, platno 340 × 320, gumbi se prelomijo v drugo vrsto;
- preklop različice A → B: 3D se ponovno izriše (isti model, nova cena), brez napak;
- pisarna: modal se odpre iz različic, mere se ujemajo z risbo (`16 stebrov · 90 desk · risba R2`),
  izbira risbe v obrazcu ponudbe se shrani (`drawing_id: 2` → `Terasa 34 m² – Zupan`), po preklicu
  nazaj na `null`;
- vsi štirje modeli (ograja vodoravno/pokončno, terasa, fasada, pregradna stena, napušč) se izrišejo
  s pravilnimi števili kosov;
- samostojna različica: 59 040 narisanih pikslov, brez napak.

## 6. Omejitve

- 3D je **ilustracija iz parametrov**, ne CAD: ni spojev, vijakov, detajlov pritrditve; obrisi so
  poravnani, brez realnih toleranc (za to ostaja delavniška risba A4).
- Ni **barv po posameznih elementih** (npr. rjava deska + antracit okvir) — predlog za v2.4.
- Ni **mer v 3D** (kote, oznake dolžin) — stranka jih vidi v tabeli in na risbi.
- Teren ni modeliran (nagib, stopnice, ograja na rob bazena) — predlog: »teren« kot parameter.
- 3D se ne izvaža (GLB/STEP); če bi ga potrebovali za CNC, gre to prek Delavnice.

## 7. Naslednji korak

Točka **5** iz načrta — **planer s povleci-in-spusti** (teden, ekipe, barve, termini montaže), kar
poveže termine iz `schedule` s pogledom, ki ga vodja montaže uporablja vsak dan.

## 8. Datoteke

| Datoteka | Kaj je notri |
| --- | --- |
| `public/quote3d.js` | parametrični model, projekcija, risanje na platno, interakcija |
| `public/potrditev.html` | kartica *Predogled v živo*, izbira izvedbe, meta vrstica |
| `public/app.js` | `openQuote3D()`, polje *Delavniška risba*, `drawingOptions()`, gumb v modalu različic |
| `server.js` | `drawing_id` v ponudbah, `model` v javnem odgovoru |
| `db.js` | stolpec `drawing_id`, demo povezave ponudb z risbami |
| `build-standalone.js` | vgradi `quote3d.js` v samostojno datoteko |
