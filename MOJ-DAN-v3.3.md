# v3.3 — Moj dan: zaslon, napisan s perspektive monterja

Do zdaj je imel monter **orodja** (zajem, skica, meritveni listi, štoparica, evidenca), ni pa imel
**enega zaslona, ki bi mu ob 6.40 v kombiju povedal, kaj ga čaka**. v3.3 to zapre: ob prijavi monter ne
pristane na statistiki prodaje, ampak na **Moj dan** — kartice današnjih in jutrišnjih objektov z gumbi,
ki jih na terenu res uporabi.

---

## 1. Kako je bilo mišljeno

Zaslon je napisan tako, kot bi ga opisal monter:

> »V kombiju hočem videti, **kam grem in kdaj**, ne pa grafe prodaje. Roke imam v rokavicah in telefon
> v eni roki — gumbe moram zadeti brez branja. Ko sem na objektu, nočem iskati: **navigacija**, **klic
> stranke**, **kaj sem pripeljal**, **štart ure**, **fotografije** in — ko nekaj manjka — **ena stvar:
> sporočilo v pisarno**, da ne kličem trikrat. In ko v garaži ni signala, mi mora telefon to **povedati**,
> ne pa se pretvarjati, da je vse v redu.«

Iz tega so pravila oblikovanja:

| Pravilo | Kako je narejeno |
|---|---|
| **Ena kartica = en objekt** | ura, naziv dela, naslov, stranka, ekipa, opombe — vse na enem bloku |
| **Največ 6 velikih gumbov** | Navigiraj · Pokliči · Začni/Ustavi · Kaj peljem · Evidenca · Sporoči |
| **Ni tabel, ni cen** | monter ne bere tabel in ne vidi marž; količine so v terenskem paketu (A4) |
| **Deluje z rokavicami** | gumb *roka* v zgornji vrstici poveča gumbe in vrstice (izbira se zapomni) |
| **Naslednji termin je očiten** | oznaka *NASLEDNJI* in obroba kartice |
| **Pisarna sliši teren** | sporočilo iz kartice gre takoj na nadzorno ploščo pisarne |
| **Brez signala ni laži** | rdeča vrstica »Ni povezave s pisarno« + jasno opozorilo, da vnos ni shranjen |

---

## 2. Zaslon `#/dan`

Za monterja je to **domača stran** (po prijavi ga aplikacija pelje sem; nadzorna plošča s statistiko mu
v meniju ni prikazana, ostane pa dostopna prek povezave).

```
┌ NEDELJA, 29. NOVEMBER ─────────────────────────────── [Planer] ┐
│ Igor, danes ni planiranega dela                                │
│ Naslednji termin: 30. 11. 2026 ob 07:00 · Glavni trg 8, Kranj   │
│ [ Nov zajem ] [ Skica ] [ Meritveni listi ] [ Sporoči ]        │
└────────────────────────────────────────────────────────────────┘
⚠ 2 sporočil pisarna še ni prevzela
DANES 0 → »Današnji dan je prost — naslednje delo je 30. 11. 2026 ob 07:00.«
JUTRI 1
┌ 07:00  Montaža terase – dan 1 (Pizzeria Olivia)   NASLEDNJI ┐
│        ⌖ Glavni trg 8, Kranj · Pizzeria Olivia              │
│ [Navigiraj] [Pokliči] [Začni] [Kaj peljem] [Evidenca] [Sporoči] │
│ Igor Lozar, Marko Vidmar · 04 201 88 12 · Začetek pred odprtjem │
└────────────────────────────────────────────────────────────┘
TA TEDEN 2 · MOJA SPOROČILA PISARNI 3
```

* **Navigiraj** — odpre Google Maps z naslovom objekta (»Kranj« se doda, če manjka).
* **Pokliči** — `tel:` na številko stranke iz termina.
* **Začni / Ustavi** — ista štoparica kot v *Čas in marža* (ure gredo v maržo posla), na kartici piše,
  koliko je že natečenega.
* **Kaj peljem** — odpre **terenski paket A4** (pakirna lista iz izmere, checklista, QR, primopredaja).
* **Evidenca** — evidenca montaže (fotografije pred/po, kljukice, podpis stranke).
* **Sporoči** — sporočilo v pisarno (spodaj).

Posnetki: mobilno `shots/208-moj-dan-mobilno.png`, namizje `shots/215-moj-dan-namizje.png`,
štoparica `shots/214-moj-dan-stoperica.png`, veliki gumbi `shots/211-veliki-gumbi.png`.

---

## 3. »Sporoči v pisarno« — zaključen krog teren ↔ pisarna

Do zdaj je monter lahko le poklical. Zdaj v dveh dotikih odda sporočilo s kontekstom (kateri termin,
kateri objekt), po potrebi s **fotografijo iz kamere** (pomanjšana na 1100 px, da baza ne raste).

Vrste: **manjka material**, **dodatno delo / mera**, **ovira na terenu**, **stranka / dostop**, **opomba**.

```
monter (telefon)                         pisarna (nadzorna plošča)
┌ Manjka material ──────────────┐         ┌ Sporočila s terena ──────────────┐
│ Manjkata 2 deski 140 × 25 …   │  ────►  │ [Prevzemi] [Rešeno]              │
│ [fotografija]   [Pošlji]      │         │ Igor Lozar · Prevzem napušča     │
└───────────────────────────────┘         └──────────────────────────────────┘
        ▲                                              │
        └──── stanje (Novo → V prevzemu → Rešeno) ─────┘
```

* Pisarna dobi kartico **Sporočila s terena** na nadzorni plošči (najnovejša prva), v meniju pa števec
  novih sporočil pri *Moj dan*.
* Monter vidi **svoja sporočila in njihovo stanje** — ve, da je pisarna prebrala in kdo je rešil.
* Tehnično: nova tabela `field_messages` (avtorja in začetno stanje vedno določi strežnik), REST
  `/api/field_messages` s pravicami — monter sporočilo **odda**, stanja pa ne spreminja (to je delo
  pisarne), brisanje je dovoljeno le pisarni.

Posnetka: `shots/209-sporoci-v-pisarno.png` (obrazec na telefonu),
`shots/212-pisarna-sporocila-s-terena.png` (kartica v pisarni).

---

## 4. Ko ni signala — pošteno, ne tiho

Prej je aplikacija ob omrežni napaki **tiho preklopila na vgrajene demo podatke**. Na terenu je to past:
monter bi lahko vpisal zajem in mislil, da je shranjen.

Zdaj velja: če je seja enkrat že govorila s strežnikom, ob izgubi povezave **ni pretvarjanja** —

* prikaže se rdeča vrstica **»Ni povezave s pisarno. Kar vpišeš, se ne shrani.«**,
* vsak poskus shranjevanja vrne jasno opozorilo *»Vnos ni bil shranjen — poskusi znova, ko boš imel
  signal.«*, obrazec pa ostane odprt z vnosom, da ga po vrnitvi signala pošlješ brez ponovnega tipkanja,
* ko se povezava vrne, se vrstica skrije in aplikacija to pove.

Posnetek: `shots/213-ni-povezave.png`.

---

## 5. Veliki gumbi (rokavice, sonce, ena roka)

Gumb **roka** v zgornji vrstici vklopi `touch-big`: višji gumbi (76 px), večje vrstice tabel, večja
pisava v meniju. Izbira se shrani v brskalnik, zato ostane vklopljena tudi po zaprtju aplikacije.

---

## 6. Preverjeno (Playwright, 29. 11. 2026)

| Preizkus | Rezultat |
|---|---|
| Prijava kot monter (390 × 844, mobilno) | pristane na **`#/dan`**; meni: Moj dan · Zajem · Skica · Meritveni listi · Dobave in montaže · Planer · Skladišče |
| Kartica termina | 6 gumbov; **Navigiraj** → `google.com/maps/dir/?…Glavni trg 8, Kranj`, **Pokliči** → `tel:042018812` |
| Naslednji termin | oznaka *NASLEDNJI* na pravem terminu (30. 11. 07:00), tudi ko danes ni dela |
| Štoparica s kartice | *Začni* → *Ustavi* (teče), po ustavitvi *Nadaljuj / 0,0 h* — zapis v `time_entries` |
| Sporočilo s terena | obrazec (vrsta + besedilo + fotografija) → `POST /api/field_messages` → 201; monter vidi svoje sporočilo s stanjem |
| Pisarna | kartica *Sporočila s terena* z 2 odprtima; **Prevzemi** → *V prevzemu*, **Rešeno** → izgine s seznama; števec v meniju = 1 |
| Brez povezave | blokada `/api/**` → rdeča vrstica + opozorilo, **obrazec ostane odprt**, brez tihega preklopa na demo |
| Veliki gumbi | višina gumba 58 → **76 px**, stanje se zapomni |
| Vse vloge × vse strani | rok 16/16, nina 16/16, petra 10/10, igor 7 v meniju + nadzorna plošča — **brez napak konzole, brez 4xx** |
| Samostojna različica | `file://…/Roksal-demo.html` → `#/dan`, kartice in sporočila delujejo brez strežnika |

---

## 7. Kaj bi monter prosil še (naslednji krog)

1. **Offline čakalna vrsta** — zdaj vemo, da vnos ni shranjen; naslednji korak je, da se zajem in
   sporočilo **shranita v telefon** in se sama pošljeta, ko pride signal.
2. **Fotografije objekta na kartici** — da pred odhodom vidi, kaj ga čaka (že obstaja v evidenci).
3. **Skeniranje QR s terenskega paketa** — da se termin odpre s telefona brez iskanja po seznamu.
4. **Glasovno sporočilo** namesto tipkanja (rokavice, dež).
5. **Dnevni povzetek za pisarno** — iz sporočil in ur samodejno »kaj se je zgodilo danes«.
