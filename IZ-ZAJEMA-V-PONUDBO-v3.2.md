# v3.2 — Iz zajema s terena v risbo in ponudbo, ter pošiljanje ponudbe

Nadaljevanje v3.1 (skica → delavnica): zdaj ima **enak prehod tudi zajem s terena** — fotografija in
dve meri z metra nista več samo plan in razrezna lista, ampak se z enim klikom pretvorita v
**delavniško risbo** in **ponudbo**. Ponudbo je nato mogoče **poslati stranki po e-pošti** (s povezavo za
potrditev) in **natisniti / shraniti kot PDF v A4**.

---

## 1. Kaj je novega

| # | Zmogljivost | Kje v aplikaciji |
|---|---|---|
| 1 | Kartica **»Iz zajema naprej«** s povzetkom materiala in montaže | `#/capture`, korak 3 (Plan) ali povzetek |
| 2 | **Ustvari delavniško risbo** iz zajema (R1; ponoven klik = nova revizija) | gumb v kartici |
| 3 | **Ustvari ponudbo iz zajema** (`PON-2026-xxx`, osnutek, postavke iz razreza) | gumb v kartici |
| 4 | Zajem ostane **povezan** z risbo in ponudbo (`drawings.measurement_id`, `measurements.drawing_id/quote_id`) | kartica izpiše »Risba #N / Odpri risbo« in »Ponudba #N / Pojdi na ponudbe« |
| 5 | **Pošlji ponudbo** — e-pošta stranki, povezava za potrditev, žeton, oznaka `poslano` | gumb ✉ v seznamu ponudb |
| 6 | **Natisni / PDF** — ponudba A4 z glavo, kupcem, postavkami, DDV in nogo | isto okno, gumb *Natisni / PDF* |

Vsebina kartice se računa z **istim motorjem kot Delavnica** (`wsCompute`), zato so količine v zajemu,
risbi, razrezu in ponudbi identične — ni več ročnega prepisovanja.

---

## 2. Potek: zajem → risba → ponudba

1. Monter (ali prodaja) v `#/capture` naloži fotografijo, označi znano mero in vpiše mere z metra
   (npr. dolžina 600 cm, višina 110 cm, razmik stebrov 120 cm).
2. V koraku **Plan** se pod povzetkom izriše kartica **»Iz zajema naprej«**:

   ```
   IZ ZAJEMA NAPREJ
   mere so izmerjene z metrom: 425 × 100 cm, razmik 120 cm · material 536,79 €
   Deska WoodCore 140×25 (m)        23,88 m    327,16 €
   Zaključna / ročna letev 60×25     8,50 m     72,25 €
   Steber 68×68×1,5 (inox/alu)       5,00 m     63,00 €
   Vijak inox A2 5×50 (kos)            96 kos   26,88 €
   Pritrdilni komplet za steber         5 kos   47,50 €
   33 kosov · 14 palic · 145 kg · montaža 191,25 €
   [ Ustvari delavniško risbo ]  [ Ustvari ponudbo iz razreza ]
   Risba: načrt #16  [ Odpri risbo ]     Ponudba: #26  [ Pojdi na ponudbe ]
   ```

3. **Ustvari delavniško risbo** → `POST /drawings` z polji načrta (`system, length_cm, height_cm,
   post_spacing, post_size, board_w, board_gap, board_dir`), revizijski dnevnik dobi vrstico
   *»iz zajema s terena«*; zajem se takoj zapiše z `drawing_id`.
4. **Ustvari ponudbo iz razreza** → `POST /quotes` s postavkami iz `model.bom` (količina, enota, cena), številka iz
   `nextNumber`; zajem dobi `quote_id`. Ponoven klik ustvari **novo revizijo** risbe oziroma novo ponudbo.
5. Kartica po tem izpiše povezavi in gumba **Odpri risbo** (odpre delavniški list) in **Pojdi na ponudbe**.
6. Shranjevanje zajema (`Shrani zajem`) zapiše tudi `drawing_id` in `quote_id`, zato je povezava vidna
   tudi pri naslednjem odprtju zajema in v seznamu **Izmere**.

**Monter** v zajemu ne vidi gumbov za risbo in ponudbo (nima pravic `drawings:write` / `quotes:write`) —
namesto tega dobi opombo *»Risbo in ponudbo pripravi pisarna — zajem le oddaj«* in gumb **Oddaj v pisarno**.

---

## 3. Pošiljanje ponudbe po e-pošti

V seznamu **Ponudbe** ima vsaka vrstica gumb ✉. Odpre se okno **»Pošlji ponudbo PON-2026-xxx«**:

* **Prejemnik** (privzeto e-pošta kupca), **zadeva**, **sporočilo** (predizpolnjeno s številko ponudbe,
  zneskom in veljavnostjo),
* **povezava za potrditev** — ustvari se ob pošiljanju (`crypto.randomBytes(12)` → `/potrditev.html?t=…`),
* gumba **Natisni / PDF** in **Pošlji**.

Ob pošiljanju `POST /api/quotes/:id/send`:

1. preveri pravico `quotes:write` in veljavnost e-pošte,
2. ustvari `accept_token`, če ga ponudba še nima,
3. doda zapis v `notifications` (`channel: email`, `template: ponudba`, prejemnik, zadeva, telo s povezavo)
   in ga dostavi prek `deliverNotification()` — brez `MAIL_WEBHOOK_URL` je dostava `demo` (zapis ostane v
   obvestilih, v aplikaciji vidno kot »demo«),
4. nastavi `status = 'poslano'`, `sent_at`, `sent_to`, doda vrstico v dnevnik aktivnosti,
5. vrne `{ quote, notification, delivered, link, token }`.

Stranka odpre povezavo → stran **Potrditev ponudbe** (v2.1): povzetek postavk, skupni znesek, podpis s
prstom/miško, shranjeni `accepted_at / accepted_by / accepted_ip / accepted_sig / viewed_at`.

### Ponudba A4 (tisk / PDF)

`quotePdfHtml()` sestavi enostranski A4 dokument: glava **ROKSAL** (naslov, telefon, davčna), naslov
*Ponudba PON-2026-xxx* s podnaslovom (objekt · veljavnost · *poslano …*), bloka **Kupec** in **Objekt**
(z navedbo delavniške risbe), tabela postavk (#, postavka, količina, cena, skupaj), **Skupaj brez DDV**,
**DDV 22 %**, **Za plačilo**, opombe in noga (veljavnost, TRR, sklic, reklamacije). Isti dokument se odpre
v novem oknu in se natisne; brskalnik ponudi tudi *Shrani kot PDF*.

---

## 4. Preverjeno (Playwright, 29. 11. 2026)

| Preizkus | Rezultat |
|---|---|
| Zajem `425 × 100`, razmik 120 cm (uporabnik *nina*, prodaja) | kartica izpiše material **536,79 €**, montažo **191,25 €**, 5 vrstic BOM + 96 vijakov |
| Ustvari risbo iz zajema | risba **#16** (`Ograja – Hočevar (foto stranke)`), revizijski dnevnik »iz zajema s terena« |
| Ustvari ponudbo iz zajema | **PON-2026-047** (6 postavk, 728,04 € brez DDV = 536,79 € materiala + 191,25 € montaže; 888,20 € z DDV) |
| Shrani zajem | `measurements #10` → `drawing_id 16`, `quote_id 26`, `status oddano` ✔ v bazi |
| Pošlji ponudbo (`rok`, admin) | `201`, `delivered: demo`, `link /potrditev.html?t=7ca7…`, `status poslano`, `sent_to stranka@primer.si`, `sent_at` ✔, zapis v `notifications` (#8, email/ponudba) |
| Potrditvena stran | izpiše *Ponudba PON-2026-047 · Ograja 18 m – Hočevar · Čaka na potrditev* s kupcem in naslovom |
| PDF ponudbe | 1 stran A4, vse postavke, DDV in noga ✔ (`shots/205-ponudba-A4.pdf`) |
| Vse vloge × vse strani | rok 15/15, nina 15/15, petra 10/10, igor 7/7 — **brez napak konzole in brez 4xx** |
| Samostojna različica (`standalone/Roksal-demo.html`) | meritveni listi in prenos v risbo/ponudbo delujejo tudi brez strežnika |

Posnetki: `shots/206-iz-zajema-kartica.png` (kartica v zajemu), `shots/207-iz-zajema-plan.png`,
`shots/201-posiljanje-ponudbe.png`, `202-posiljanje-ponudbe-modal.png`,
`203-ponudba-poslana.png`, `204-potrditev-ponudbe.png`, `205-ponudba-A4.pdf` (+ `.png`).

---

## 5. Kaj se je naučiti iz konkurence (in kaj smo vzeli)

* **CAD60 / Smart Glazier** — ponudba se ne tipka, ampak *nastane iz meritve*; vsaka postavka ima količino,
  enoto in ceno, ki izhaja iz razreza. Naša kartica »Iz zajema naprej« je to na enem zaslonu.
* **ArcSite** — pošiljanje izdelka stranki iz istega orodja (PDF + povezava), brez izvoza v drug program in
  pošte iz drugega okna.
* **Ponudba kot dokument** — glava, bloki kupec/objekt, DDV, pogoji in TRR so pri nas standard, ne ročni
  Word; zato je PDF vedno enak in ga ni treba popravljati pred vsakim pošiljanjem.

Česa **ne** kopiramo: e-pošte ne pošiljamo neposredno iz brskalnika — gre skozi strežnik (`/send`) in
`notifications`, da ostane sled in da je mogoče isti tok povezati s SMS/Viber opomniki (v2.5).
