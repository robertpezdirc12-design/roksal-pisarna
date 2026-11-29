# Kako meritve iz fotografije delajo najboljši — in kaj smo prevzeli (v1.7)

Cilj: monter na fotografiji označi le nekaj točk, aplikacija pa iz tega naredi berljivo
tehnično risbo. Spodaj je povzetek, kaj delajo vodilne rešitve, in kaj smo zaradi tega
spremenili v `public/measure.js`.

## 1. Kaj delajo najboljši

### ImageMeter (najbližji sorodnik naši nalogi)
- Ena **referenca znane dolžine** kalibrira fotografijo; vse ostale mere se izračunajo iz nje.
- Orodja: dolžine, površine, koti, krogi in pravokotniki, **merilne verige in polilinije**.
- **Risanje kot na risbi**: črte z puščicami, debeline, barve, velikosti pisave.
- **Kazalec (cursor) se pripne** na bližnje elemente, vrednosti se **samodejno dopolnjujejo**.
- Za slabše fotografije svetlost/kontrast/nasičenost, da so oznake berljive.
- Izvoz v PDF/JPEG/PNG; povezava z laserskim merilnikom prek Bluetootha.
Vir: App Store opis in recenzije (2026), ImageMeter manual.

### Photo Measures (najbolj razširjen »mere na fotografiji«)
- Puščice za dimenzije, **pinch-zoom** in **lupa (magnifier)** za natančnost,
  preprosto urejanje obstoječih mer, tekstovne opombe, izvoz v JPEG/PDF.
Vir: App Store opisi.

### CompanyCam (fotografije z gradbišč)
- Označevanje s **puščicami, krogi in besedilom**, oznake meritev; poudarek na tem, da je
  iz fotografije razvidno *kje* in *kaj* — brez odvečnih oznak.
- Lekcija: **ena fotografija = eno sporočilo**; čiščenje odvečnih oznak pred pošiljanjem.
Vir: pregledi 2026.

### Pravila dimenzioniranja na gradbenih risbah (ISO/arhitekturna praksa)
- **Podaljški** (extension lines) se začnejo z majhno režo od objekta in gredo malo čez kotno črto.
- **Kotna črta** ima na konceh **puščici**; besedilo stoji **vodoravno**, sredi črte.
- Dimenzije se praviloma postavljajo **izven obrisa**; črte se ne smejo križati.
- **Nikoli dvakrat iste mere** (over-dimensioning = šum).
Vir: LibreCAD »Annotating a Drawing«, učni viri o principih dimenzioniranja.

## 2. Kaj je bilo pri nas narobe (v1.6)

Na posnetku izdelave: 9 meritev je pomenilo 9 barvnih ploščic, ki so se prekrivale
(»M6 · 100 cm« čez »… na ograji · 1,01 m«, »Razmik stebrov · 1,53 m« čez kotno mero),
kode M4–M9 niso povedale nič, enote pa so bile mešane (cm/m).

## 3. Kaj smo spremenili (v1.7)

| Vzorec iz najboljših | Naša izvedba |
| --- | --- |
| Kotne črte s puščicami in podaljški | Vsaka meritev je narisana kot prava kóta: tanka črta, podaljška, puščici na konceh, bela obroba točk |
| Besedilo vodoravno, izven objekta | Oznake stranic orisa so potisnjene **navzven** od središča; besedilo ima belo obrobo (berljivo na vsaki fotografiji) |
| Brez prekrivanja oznak | Samodejno **razbremenjevanje**: kandidatne lege (nad/pod/levo/desno), prva prosta zmaga; če ni prostora, ostane **oštevilčena značka**, vrednost pa je v seznamu |
| Prioriteta informacij | Vrstni red: hover → referenca → najdaljša vodoravna (širina) → najdaljša navpična (višina) → ostale |
| Lupa za natančnost (Photo Measures) | **Lupa 2,6×** v zgornjem desnem kotu med postavljanjem točke ali ob približevanju obstoječi točki, z nitnim križem |
| Jasen povzetek meritev | Ploščice **Širina / Višina / Površina / Obseg**, pod njimi povprečje in razpon ter opozorilo, kadar se **vzporedne meritve** (npr. razmiki stebrov) razlikujejo za več kot 5 cm |
| Poudarek izbrane meritve | Prehod miške po vrstici v seznamu **poudari kóto** na fotografiji (in obratno: oštevilčenje 1, 2, 3 …) |
| Dosledne enote | Do 100 cm v cm, nad 100 cm v m z **decimalno vejico** (sl-SI) |
| Stikalo za vse | »vse oznake« pokaže vse hkrati, ko uporabnik to želi |

Dodano je tudi opozorilo pod povzetkom: *»Mere iz fotografije so dobre za ponudbo
(±2–3 cm). Pred razrezom preveri z metrom.«* — skladno z raziskavo o natančnosti
AR/foto meritev (laser ±1–2 mm, telefon ±2–5 cm).

## 4. Posnetki

- `shots/47-izmere-novo.png` — preurejen urejevalnik (kóte, povzetek, seznam)
- `shots/48-izmere-lupa.png` — lupa med postavljanjem točke
- `shots/49-izmere-vse-oznake.png` — stikalo »vse oznake« (brez prekrivanja)
- `shots/50-izmere-postopek.png` — celoten postopek do shranjene izmere

## 5. Drugi krog raziskave (v1.8): urejanje, verige, preverjanje

Kaj smo pogledali tokrat: sodobni 2D CAD v brskalniku (BenCAD), QElectroTech PR za kotiranje
(verižne kote, vleka ročic, undo/redo), nanoCAD in LibreCAD pravila urejanja kot ter prakse
gradbenih estimatorjev (ročni popravki z revizijsko sledjo, ločeno »izmerjeno« od »ocenjenega«).

**Kaj iz tega sledi in smo dodali:**

| Praksa v orodjih | Kaj imamo zdaj |
| --- | --- |
| Ročice (grips) za popravljanje obstoječih kot | **Vleka točk** na fotografiji: vogali orisa in konci meritev, s pripenjanjem in lupo |
| Undo/redo za vsako potezo | **Razveljavi / Ponovi** (Ctrl+Z, Ctrl+Shift+Z), do 50 korakov |
| Verižno kotiranje (DCO / chain dimension) | **5 · Veriga**: klikajte po stebrih, vsak razmik se izmeri sam (Polje 1, 2, 3 …), Esc zaključi |
| Zaklep na os (ortho) | **Shift** med drugim klikom = vodoravno/navpično |
| Ročni popravek z revizijsko sledjo | **Vnos točne mere s terena**: polje ob vsaki meritvi, značka *foto* → *teren*, na listu ✓ in opomba, da ima prednost pred fotografijo |
| Kotirati je treba brati brez računanja | **Merilo (scale bar)** v pogledu in tlorisu + **trak meritev** (oznaka · vrednost · vir) na listu |

Posnetki: `shots/51-izmere-veriga-teren.png`, `shots/52-meritveni-list-v18.png`, `shots/53-izmere-orodja.png`.

**Naslednje smiselne izboljšave (predlog):** perspektivna korekcija za poševne fotografije,
kotna mera za stopnice/naklone terase, izvoz meritev v CSV za razrez in povezava z laserskim
merilnikom prek Bluetootha (kot ImageMeter).

## 6. Tretji krog (v1.9): perspektiva — kot v profesionalnih orodjih

**Kaj delajo profesionalna orodja**
- **ImageMeter Pro**: merjenje po eni znani referenci *s perspektivno korekcijo* — aplikacija
  upošteva foreshortening in ne obravnava fotografije kot ravnega tlorisa.
- **Bluebeam / Revit / CAD**: »calibrate« z dvema točkama za enotno merilo; kadar ravnina ni
  pravokotna na kamero, se uporabi preslikava ravnine (homografija) iz štirih parov točk.
- **Fotogrametrija (single-view metrology)**: ena slika + znana ravnina = mere do nekaj % napake;
  brez korekcije se poševne fotografije sistematično precenijo.

**Kaj smo naredili**
| Korak | Izvedba |
| --- | --- |
| Kalibracija ravnine | način **6 · Perspektiva**: 4 vogali znanega pravokotnika (npr. celotna ograja) + vpis širine in višine v cm |
| Matematika | homografija 3×3 iz 4 parov točk (DLT + Gaussova eliminacija z delnim pivotiranjem) |
| Meritve | vsaka dolžina = razdalja med preslikanima točkama v ravnini; referenčno merilo ostane kot rezerva |
| Tloris na listu | obris se preslika v pravo ravnino → **ortografski tloris**, ne fotografska projekcija |
| Sled | kalibracija je zapisana v izmeri (`persp`) in izpisana v naslovnem bloku lista ter pod povzetkom |

**Preverjeno:** sintetični test — trapez (100,100) (500,160) (470,320) (130,300) preslikan v
408 × 101 cm vrne natanko (0,0) (408,0) (408,101) (0,101); diagonala 420,3 cm = √(408²+101²).
Na fotografiji: meritev zgornjega roba ograje da **408 cm**, celoten oris v perspektivi pa
**4,08 × 1,01 m** oziroma **3,85 m²** (razlika proti 4,12 m² je posledica klikov znotraj roba).

Posnetki: `shots/54-perspektiva.png`, `shots/55-list-perspektiva.png`.

**Dodano po testu:** pripenjanje točk (»endpoint snap«) — ko je perspektiva nastavljena, se kliki v
orisu in meritvah pripnejo na vogale kalibracijskega pravokotnika in na obstoječe točke. Tako oris
sledi ravnini natančno: v preizkusu 4,08 × 1,01 m, 4,1 m², tloris pa popolnoma pravokoten
(408 / 101 / 408 / 100 cm).

**Omejitev, ki jo je treba poznati:** vse točke morajo ležati v isti ravnini kot kalibracijski
pravokotnik (ograja = ravnina). Za teraso se kalibrira tla, za fasado steno.
