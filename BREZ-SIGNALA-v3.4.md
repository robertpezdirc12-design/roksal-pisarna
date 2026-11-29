# v3.4 — Brez signala: vnos ostane, nič se ne izgubi

Do v3.3 je monter brez signala dobil pošteno opozorilo *»Vnos ni bil shranjen«* — kar je bolje kot
laž, a še vedno pomeni, da mora **vse prepisati**, ko pride na signal. v3.4 to zapre: kar monter vpiše
brez povezave, gre **v telefon** in se pošlje samo, ko se povezava vrne.

---

## 1. Kje je bolelo

> »Klet, hrib, garaža — signala ni. Napišem »manjkata 2 deski«, pritisnem pošlji in dobim opozorilo, da
> ni povezave. Potem stojim na lestvi, si pišem na roko in zvečer prepisujem v telefon. To ni orodje,
> to je še ena stvar, ki jo moram imeti v glavi.«

Zato v3.4:

| Prej (v3.3) | Zdaj (v3.4) |
|---|---|
| »Vnos ni bil shranjen — poskusi znova, ko boš imel signal.« | **»Sporočilo je shranjeno v telefonu — poslano bo, ko pride signal.«** |
| vnos je treba prepisati | vnos se pošlje sam ob vrnitvi signala |
| brez pregleda, kaj čaka | **Čakalna vrsta**: seznam, ura, kaj je, možnost »Zavrzi« in »Pošlji zdaj« |
| ob zagonu brez signala so se prikazali demo podatki | **zaslon »Ni povezave s pisarno«** — brez lažnih številk, s številom vnosov v telefonu |

---

## 2. Kaj gre v čakalno vrsto (in kaj ne)

V vrsto gredo samo vnosi, ki jih strežnik **ne rabi potrditi z id-jem**:

| Vnos | Brez signala |
|---|---|
| **Sporočilo s terena** (manjka material, dodatno delo, ovira, stranka, opomba) — tudi s fotografijo | ✅ shrani se v telefon, pošlje se sam |
| **Evidenca montaže** (osnutek in zaključek s podpisom) | ✅ shrani se v telefon, pošlje se sam |
| Zajem / meritve / skica / ponudba | ⚠️ ne — ti vnosi potrebujejo odgovor strežnika (id), zato ostane jasno opozorilo »počakaj na signal« |

Zaključek evidence brez signala pove tudi, kaj sledi: *»Termin in račun uredi pisarna, ko prejme vnos.«*
Aplikacija ne obljublja korakov, ki jih v tistem trenutku ne more narediti.

---

## 3. Kako to vidi monter

1. **Vpiše sporočilo** → toast: *Sporočilo je shranjeno v telefonu — poslano bo, ko pride signal.*
2. **Rdeča vrstica** zgoraj: *Ni povezave s pisarno · 1 vnos v telefonu čaka na pošiljanje* + gumb
   **Pošlji zdaj**.
3. **Na »Moj dan«** rumena vrstica: *1 vnos v telefonu čaka na signal — [Poglej]*.
4. **Ikona ure** v zgornji vrstici ima števec; tapne → **Čakalna vrsta**: kaj je, kdaj, kdo, ali čaka ali
   jo je pisarna zavrnila (z razlogom), gumb **Zavrzi** in **Pošlji zdaj**.
5. **Povezava se vrne** → vse gre samo naprej, toast: *2 vnosa sta poslana v pisarno.* in pisarna
   sporočilo takoj vidi na nadzorni plošči.

Posnetki: `shots/216-moj-dan-cakalna-vrsta.png`, `shots/217-sporoci-brez-signala.png`,
`shots/218-cakalna-vrsta.png`, `shots/219-brez-povezave-zagon.png`.

---

## 4. Kaj se zgodi, ko aplikacijo zapre

Vrsta živi v **IndexedDB** (`roksal_outbox`), ne v pomnilniku strani. Preizkus: dva vnosa brez signala →
zaprt/znovan zagon → oba še vedno v vrsti → signal → oba poslana. Za fotografijo (base64, tudi 200 kB)
je IndexedDB nujen; `localStorage` s 5 MB bi bil premajhen (zasilno se uporabi, če IndexedDB ni na voljo).

---

## 5. Pošteno tudi ob zagonu

Prej: aplikacijo odpreš v kleti → seja je shranjena, strežnika ni → pokazali so se **vgrajeni demo
podatki** (9 naročil, 9950 € prihodkov …), kar je na terenu zavajajoče.

Zdaj: ob zagonu brez dosegljivega strežnika se prikaže zaslon **»Ni povezave s pisarno«** z:
* številom vnosov, ki čakajo v telefonu,
* gumbom **Poskusi znova** (prijava ostane, ničesar ni treba vnašati),
* gumbom **Odjava** in telefonsko številko pisarne za nujne primere.

Vgrajeni demo način (»Vstopi brez strežnika« in samostojna `Roksal-demo.html`) deluje naprej nespremenjen.

---

## 6. Preverjeno (Playwright, 29. 11. 2026)

| Preizkus | Rezultat |
|---|---|
| Monter (390 × 844), vsi `/api` klici prekinjeni | sporočilo → **v čakalno vrsto**; rdeča vrstica + »1 vnos čaka«; na Moj dan rumena vrstica |
| Evidenca brez signala | shranjena v telefon (2 v vrsti) |
| Ponovni zagon aplikacije (še vedno brez signala) | vrsta **preživi** (2 vnosa), prikaže se zaslon »brez povezave« z »2 vnosa v tem telefonu čakata« — **brez demo podatkov** |
| Vrnitev signala → »Poskusi znova« | odpre se `#/dan`, vrsta se **sama izprazni**, sporočilo in evidenca sta v pisarni |
| Pisarna | sporočilo s terena vidno na nadzorni plošči |
| Zavrnjen vnos (strežnik reče 400) | ostane v vrsti z razlogom (npr. »Polje Številka je obvezno«), da ga monter popravi ali zavrže |
| Samostojna datoteka (`file://`) | prijava brez strežnika, `#/dan`, **brez** opozoril o povezavi, 0 napak |
| Demo seja prek »Vstopi brez strežnika« + osvežitev | deluje naprej (ne pade v »ni povezave«) |
| Vloge × strani | rok 16/16, nina 16/16, petra 10/10, igor 7/7 — brez napak konzole |
| `node e2e.js` | 7/7 (baza po testu vrnjena: DS-KOS 900, račun `izdan`) |

---

## 7. Kaj ostaja odprto

1. **Ure brez signala** — štoparica trenutno zahteva strežnik (začetek/konec). Naslednji korak: shrani
   začetek v telefon in ga ob signalu pošlji s pravim časom.
2. **Zajem brez signala** — fotografija + mere bi se morale shraniti lokalno in se ob signalu spremeniti
   v izmero (zahteva lokalne id-je).
3. **Glasovno sporočilo** namesto tipkanja (rokavice, dež) — Web Speech, ko je na voljo.
