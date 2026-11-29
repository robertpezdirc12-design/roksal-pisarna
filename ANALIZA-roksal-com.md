# Analiza roksal.com in predlog, kaj naredimo

*Pregled: domača stran, stran povpraševanj in obrazci po tipih izdelkov (terasa, ograja, fasada, pregradna stena, napušč).*

---

## 1. Kdo so in kaj prodajajo

| | |
| --- | --- |
| Dejavnost | WPC deske in montaža: **terase, ograje (prečne/pokončne), fasade, pregradne stene, napušči in stropi** |
| Blagovna znamka materiala | **WoodCore WPC** — poudarjena **15-letna garancija** |
| Trgi | Slovenija + Hrvaška (del mnenj je v hrvaščini) |
| Dokazila | 443+ strank, 19.820+ prodanih desk, obsežen nabor mnenj + Google mnenja |
| Pot do stranke | telefon + obrazec za povpraševanje (po tipu izdelka) → ponudba → montaža |

Njihov poslovni model je **svetovanje + dobava + montaža**, ne spletna trgovina. To pomeni, da je
denar v **hitrosti in kakovosti odgovora na povpraševanje** — in točno tu naš sistem najbolj pomaga.

---

## 2. Kaj na strani deluje dobro

1. **Jasna specializacija in znamka** — WoodCore + 15 let garancije je močno, ponovljivo sporočilo.
2. **Dokazila (social proof)** — veliko število konkretnih mnenj z imeni; Google mnenja vključena.
3. **Ločeni obrazci po tipu izdelka** — terasa, ograja, fasada, pregradna stena, napušč. To je dobra
   osnova za kvalificirana povpraševanja.
4. **Vidni CTA-ji** — »Pokliči« in »Pošlji povpraševanje« sta prisotna na več mestih.
5. **SEO usmerjeni naslovi strani** — npr. »Povpraševanje WPC ograje – brezplačna informativna ponudba«.

---

## 3. Kje izgubljajo (in kaj to pomeni za nas)

### 3.1 Obrazec za povpraševanje je previsoka ovira
- Obrazec ima **zelo veliko polj s pogojno logiko** (način dobave, obstoječa konstrukcija, smer desk,
  profili, razmaki stebrov/nosilcev, razrez …). Za obiskovalca na telefonu je to dolg in negotov korak.
- V izvorni kodi strani se **izpiše nastavitveni JSON pogojne logike** (`field_nazivpodjetja`, `logic_data` …)
  — to je tehnična napaka, ki je vidna v HTML-ju in kvari zaupanje (in dodatno povečuje težo strani).
- V spustnem seznamu za telefonsko številko se naloži **244 držav** — nepotrebno za slovenski trg.
- **Posledica:** manj oddanih povpraševanj, več nedokončanih obrazcev.
- **Za nas:** vsako povpraševanje, ki le pride, mora pristati v CRM takoj in z vsemi podatki — brez
  ročnega prepisovanja. To je prvi modul, ki ga povežemo.

### 3.2 Ni cen, ni kalkulatorja, ni roka odgovora
- Nikjer ni orientacijske cene (€/m², €/m ograje), niti kalkulatorja površine.
- Ni obljube »odgovorimo v 24 h« ali »brezplačen ogled v X dneh«.
- Stranka mora za občutek cene poklicati — to je izgubljeni kontakt za tiste, ki ne kličejo.
- **Za nas:** kalkulator na spletu → povpraševanje z izračunom → v aplikaciji takoj nastane osnutek
  ponudbe z vrsticami. Naš modul **Izmere** in izračun materiala sta že pripravljena za to.

### 3.3 Števci se začnejo pri ničli
- V HTML-ju so vrednosti **»0 let«** pri »Obstoja na trgu« in »Garancije na material«. Če se animacija
  ne izvede (počasna povezava, blokiran JS, predogled v brskalniku), obiskovalec vidi **0 let garancije**
  — obratno od sporočila. Popravek: v HTML zapisati končne vrednosti in animirati navzgor.

### 3.4 Ni jasnega »kako poteka« in ni zaupanja v rok
- Manjka preprosta pot: *povpraševanje → ogled/izmere → ponudba → montaža → garancija*, z roki.
- Mnenja so v slovenščini in hrvaščini pomešana, nekatera brez imena → deluje manj urejeno.
- Ni vidnega bloka s kontaktom podjetja (naslov, davčna, delovni čas) na domači strani.

### 3.5 Tehnično
- WordPress s plugini (mnenja, obrazci), velike slike (2048 px) → počasnejše nalaganje na mobilnem.
- Priporočilo: preveriti hitrost (PageSpeed), stisniti slike v WebP, odstraniti izpis JSON-a obrazca,
  združiti obrazce v en pameten obrazec s 3 koraki.

---

## 4. Kje se naš sistem usede na njihov proces

Njihova pot danes (ročno): **obrazec/e-pošta → Excel/beleske → telefon → ogled → ponudba v Wordu → račun**.

Naš sistem to pokrije takole:

| Korak pri njih | V naši aplikaciji |
| --- | --- |
| Povpraševanje s spleta | **nov projekt** (status: *Novo povpraševanje*) s podatki obrazca |
| Klic / ogled | **termin** (ogled) + zapiski na projektu |
| Izmere na objektu | **Izmere iz fotografije** → mere + tehnična risba |
| Ponudba | **ponudba** z vrsticami (WPC m, stebri, montaža) in PDF |
| Potrditev | status ponudbe *sprejeto* → projekt *v izdelavi* |
| Montaža | **termini** z ekipo, materiali iz **zaloge** |
| Račun | **račun** + opomnik zapadlosti |

Manjka le **vstopna točka**: da povpraševanje s spleta pade neposredno v aplikacijo (danes ga ni).

---

## 5. Predlog: kaj naredimo (po prioriteti)

### Faza 1 — 1 do 2 tedna (največji učinek za najmanj dela)
1. **Spletni obrazec → CRM**: en kratek obrazec (3 koraki) na roksal.com, ki prek API-ja ustvari
   projekt + stranko v naši aplikaciji, stranki pa samodejno pošlje potrditev.
2. **Popravki strani**: števci (15 let, 443+), odstranitev JSON-a iz HTML-ja, telefonski seznam samo SI/HR,
   viden kontaktni blok + »odgovor v 24 h«.
3. **PDF ponudba** iz naše aplikacije z logotipom in pogoji (da ni več dela v Wordu).

### Faza 2 — 3 do 6 tednov
4. **Kalkulator na spletu** (m² terase / m ograje → orientacijska cena) z »nadaljuj na povpraševanje«.
5. **Povezava izmere → ponudba** (že deluje) + izvoz risbe v PDF za stranko.
6. **Koledar montaž** z razporeditvijo ekip in opomniki.

### Faza 3 — 2 do 3 mesece
7. **Portal za stranke**: status projekta, dokumenti, garancijski list.
8. **Analitika**: od povpraševanja do plačila (koliko ponudb dobimo/naredimo, povprečna vrednost).
9. **Hrvaški trg**: dvojezični obrazec in ponudbe (mnenja že kažejo na ta trg).

---

## 6. Kaj merimo (da se splača)

- št. povpraševanj / mesec in **delež oddanih obrazcev**
- **odzivni čas** do prve ponudbe (cilj: < 24 h)
- **konverzija ponudba → naročilo** (%)
- povprečna vrednost projekta (€)
- zapadli računi (€) in povprečna doba plačila

---

## 7. Kaj že imamo in lahko pokažemo takoj

Aplikacija Roksal (ta projekt) že vsebuje: nadzorno ploščo, projekte, stranke, ponudbe z izračunom,
termine, zalogo materialov, račune, **izmere iz fotografije s tehnično risbo** in pretvorbo v ponudbo.

Manjka torej le **povezava s spletno stranjo** — in to je najbolj donosen naslednji korak.
