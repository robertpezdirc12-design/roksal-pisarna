# Garancijski list in navodila za vzdrževanje — v3.7

Kaj dobi stranka ob prevzemu terase, ograje ali fasade — in kako to nastane v aplikaciji.

## Zakaj

Poročilo o montaži je doslej samo **trdilo**, da je stranka prejela navodila za vzdrževanje
(`»Stranka je prejela navodila za vzdrževanje. Garancija na material: 15 let.«`), samega lista pa ni bilo.
Stranka je ob predaji dobila podpisan zapisnik, ne pa papirja, na katerem piše, **kaj 15 let pomeni,
kdaj garancija velja in kako deske čistiti**. Zdaj monter natisne oboje z istim klikom, ko podpiše prevzem.

## Kje je v aplikaciji

| Pot | Kdo | Kako |
|---|---|---|
| `#/garancija` | prodaja (rok, nina), monter (igor) | meni → **Garancijski list** (za *Montažo*) |
| Evidenca montaže | monter | gumb **Garancijski list** v footerju evidence — odpre list za isto naročilo in prepiše ime podpisnika |
| Montaža zaključena | monter | isti gumb v pogledu po zaključku montaže (ime iz shranjene evidence) |
| `#/montaza` | monter | gumb **Garancijski list** v glavi strani |

Povezava `#/garancija?project=3` predizbere naročilo. Obrazec se zapomni v telefonu
(`localStorage` `roksal_garancija`), zato list sestaviš tudi brez povezave; v bazo se ne shranjuje —
natisneš ga in izročiš (ali shraniš tisk kot PDF).

## Kaj monter vpiše

Naročilo (kupec in naslov se potegneta sama), izdelek (terasa / prečna ograja / pokončna ograja /
fasada), odtenek ali profil, količino (m², m, kos), datum predaje, ime kupca, ki list prevzame,
in neobvezno opombo (npr. »terasa nad garažo, dostop skozi kuhinjo«). Vse ostalo je pripravljeno.

## 1. stran — GARANCIJSKI LIST

* glava **ROKSAL · WPC WOODCORE · KRANJ**, številka lista `GL-letoprojekta` (npr. `GL-2026-003`), datum;
* podatki: kupec, objekt, izdelek, odtenek/profil, količina, datum predaje;
* poudarek **15 LET** garancije na WoodCore WPC deske;
* **Pogoji, pod katerimi garancija velja** (5 alinej, vse iz uradnih navodil):
  padec podlage ≥ **1 cm/m**, letve na **30–35 cm** in točkovno podlaganje z alu cevjo do **60 cm**,
  reža med deskami **5–6 mm** in **6 mm** ob zidu, polaganje po navodilih (raztezek, smer glede na padec),
  montaža nad **+5 °C**;
* **Garancija krije** (zeleno): material 15 let, barvna obstojnost in odpornost na vlago/UV, napake materiala;
* **Garancija ne krije** (rdeče): zastajanje vode in pokanje ob zmrzovanju brez padca, mehanske poškodbe
  (udarci, praske, ozke nogice, kamenčki), neustrezno skladiščenje pred montažo, montaža pod +5 °C
  in uporaba desk kot nosilnega elementa;
* **Stranka ob prevzemu prejme**: ta list, navodila za vzdrževanje (2. stran), poročilo o montaži s podpisom;
* **Uveljavljanje garancije**: naslov, telefon, e-pošta, »navedite številko lista in priložite fotografije«;
* **podpisa** predaje (Roksal) in prevzema (kupec), kraj in datum, opomba.

## 2. stran — NAVODILA ZA VZDRŽEVANJE

Šest sklopov, napisanih tako, da jih stranka razume brez monterja:

1. **Čiščenje** — zadošča voda; umazanijo med deskami z visokotlačnim čistilcem, curek usmerjen v reže
   in pomikanje proti koncu terase; zaključna letev je namerno nekaj mm krajša, da voda odteče.
2. **Pohištvo** — filci na nogice stolov in miz, zaščitna podlaga pri premikanju.
3. **Praske in poškodbe** — manjše praske in robove pobrusimo z **brusnim papirjem granulacije 40**.
4. **Kamenčki in pesek** — ostanki na čevljih razejo površino.
5. **Zima** — deske ne smejo zadrževati vode; reže in odtoki morajo biti prosti, sicer voda v notranjosti
   ob zmrzovanju zamrzne in deske pokajo.
6. **Kaj ne uporabljati** — brez ostrih kovinskih orodij in močnih razredčil.

Naprej: **Vzdrževanje skozi leto** (pomlad / poletje / jesen / zima), **česa ne delati, da garancija
ostane veljavna** (nosilni element, barvanje in premazi, žičnate krtače, cvetlični koriti brez podstavkov),
**kdaj pokličite nas** (dvignjena deska, sproščena letev, voda, ki zastaja več kot en dan),
**QR koda** na uradna navodila WoodCore v PDF, kontakt in podpis prevzema navodil.

## Tisk

Gumb **Natisni A4 (2 strani)** odpre pojavno okno z obema listoma; `page-break-before` poskrbi,
da gre vsak list na svojo stran (`@page A4, margin 6 mm`). V pogovornem oknu za tisk izbereš
»Shrani kot PDF« in imaš dokument, ki ga lahko pošlješ po e-pošti.
Preverjeno: Chromium generira PDF z **2 stranema**, na vsaki en list.

## Testi

```bash
node tests/garancija-content.test.js     # vsebina obeh listov brez brskalnika (19 točk)
node tests/demo-vloge.test.js            # seznami strani po vlogah (rok 18, nina 18, petra 10, igor 9)
BASE=http://127.0.0.1:3001 node scripts/pg-smoke.js
```

Ročno (Playwright): `#/garancija?project=3` → 2 lista, vnos odtenka/količine/imena se takoj prepiše
na list, gumb **Natisni** odpre okno z 2 SVG in PDF z 2 stranema, mobilni pogled 414 px je urejen,
gumb v evidenci montaže odpre list za isto naročilo.
