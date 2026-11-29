# v2.7 — Naročilnice dobaviteljem iz razrezne liste

Točka 8 iz [`ANALIZA-konkurenca.md`](ANALIZA-konkurenca.md). Do zdaj je razrezna lista povedala,
**kaj je treba odrezati**; od v2.7 pove tudi, **kaj je treba kupiti, pri kom in koliko**.

## Kaj smo prevzeli od profesionalnih rešitev

Preden sem se lotil kode, sem pogledal, kako to delajo ERP-ji in lesarski/proizvodni sistemi
(Purchase-order SOP-i, MRP/BOM orodja, CutList Plus / Woodwize / PlanSwift). Povzetek v praksi
uveljavljenih pravil in kaj od tega je v Roksalu:

| Profesionalna praksa | Kako je pri nas |
| --- | --- |
| **Neto potreba = bruto potreba − zaloga − odprta dobava** (MRP netting) | Razrezna lista da bruto potrebo (palice/kosi), odštejemo zalogo v skladišču in količine na odprtih naročilnicah; rezultat je predlagana količina, ki jo kupec lahko popravi |
| **Naročilo gre dobavitelju, ki ta material res dobavlja** | Material ima `supplier_id`; čarovnik združi postavke **po dobavitelju** in ustvari toliko naročilnic, kolikor dobaviteljev je potrebnih |
| **Številka naročilnice je sistemska in unikatna** | `NAR-2026-019` — samodejno, zaporedno po letu |
| **Stanja: osnutek → poslano → delno prejeto → prejeto → zaključeno / preklicano** | Enako; številka in datum pošiljanja se zapišeta ob prehodu v *Poslano* |
| **Delna dobava je normalno stanje, ne izjema** | Prevzem gre po postavkah; če prevzamete manj, naročilnica ostane *Delno prejeto*, ostanek pa je viden in ga lahko prekličete |
| **Prevzem je trenutek, ko pričakovano blago postane zaloga** | Vsaka prevzeta količina se prišteje `materials.stock` in se zapiše na postavko (`received_qty`) |
| **Naročilnica je dokument, ne samo zapis** | Gumb *Natisni* odpre A4 naročilnico (glava Roksala, dobavitelj, postavke, skupaj, podpis) — natis ali shrani kot PDF |
| **Sledljivost in revizija** | Vsak korak (priprava, pošiljanje, prevzem, preklic, zaključek) gre v activity feed z imenom uporabnika |
| **Opozorilo na zamudo** | Če je pričakovani datum mimo in blago ni prejeto, vrstica dobi rdečo oznako *zamuja*, KPI pa šteje zamujene dobave |
| **Preverjanje “PO ↔ prevzem ↔ račun” (three-way match)** | Za zdaj ročno: naročilnica in prevzem sta povezana, račun dobavitelja še ni; to je naravni naslednji korak skupaj s točko 9 |

## Podatkovni model

```sql
CREATE TABLE suppliers (id, name, contact, email, phone, address, city, tax_no, lead_days, notes, created_at);

CREATE TABLE purchase_orders (
  id, number, supplier_id, project_id, drawing_id,
  status,            -- osnutek | poslano | delno_prejeto | prejeto | zakljuceno | preklicano
  expected_date, ordered_at, received_at, note, created_at
);

CREATE TABLE purchase_order_items (
  id, po_id, material_id, name, sku, unit, qty, price, received_qty, note
);

ALTER TABLE materials ADD COLUMN supplier_id INTEGER;   -- kdo dobavlja
ALTER TABLE materials ADD COLUMN cost REAL;            -- nabavna cena
ALTER TABLE materials ADD COLUMN bar_mm REAL;          -- dolžina palice
```

V skladišču so zdaj tudi **nabavni materiali po kodah razrezne liste** (palice 3/4/6 m, vijaki v
paketih, spone, distančniki, pritrdilni kompleti), zato se razrezna lista in zaloga pogovorita v
istem jeziku: *164 palic D140, 5 paketov V50, 164 kosov DS*.

## Zaslon »Naročilnice« (`#/orders`)

* **KPI:** odprte naročilnice · vrednost odprtega · zamujene dobave · prejeto ta mesec.
* **Tabela:** številka, dobavitelj + naročilo/risba, vrednost, odprta količina, pričakovani datum,
  status. Filtri *Odprte / Zaprte / Vse*.
* **Nova naročilnica:** izberete delavniško risbo → potreba iz razrezne liste → po dobaviteljih
  združene postavke s potrebo, zalogo, količino na odprtih naročilnicah, količino za naročilo in
  ceno. Skupina, ki je v celoti pokrita z zalogo, je označena *vse na zalogi* in se ne naroči.
* **Podrobnosti:** glava (status, pričakovano, poslano, prevzem), postavke z naročeno/prejeto/odprto,
  skupaj/prejeto/odprto, gumbi *Natisni*, *Pošlji dobavitelju*, *Prevzem blaga*, *Zaključi*,
  *Prekliči ostanek*.
* **Dobavitelji:** kontakt, dobavni rok v dneh, število materialov in koliko je pri kom odprtega.

## API

| Metoda | Pot | Opis |
| --- | --- | --- |
| `GET` | `/api/purchase_orders` | seznam z postavkami, dobaviteljem, naročilom in risbo |
| `GET` | `/api/purchase_orders/:id` | ena naročilnica |
| `POST` | `/api/purchase_orders` | nova (`items[]`), številka se dodeli sama |
| `PUT` | `/api/purchase_orders/:id` | glava (in po potrebi postavke) |
| `DELETE` | `/api/purchase_orders/:id` | brisanje — zavrnjeno, če je kaj že prevzeto |
| `POST` | `/api/purchase_orders/:id/issue` | osnutek → poslano + datum pošiljanja |
| `POST` | `/api/purchase_orders/:id/receive` | `{lines:[{id,qty}]}` → prejeto/delno prejeto + poveča zalogo |
| `POST` | `/api/purchase_orders/:id/close` | prejeto → zaključeno |
| `POST` | `/api/purchase_orders/:id/cancel` | preklic ostanka |
| `GET/POST/PUT/DELETE` | `/api/suppliers[/:id]` | dobavitelji |

## Preverjeno (29. 11. 2026)

* **Čarovnik iz razrezne liste** (fasada 120 m² – Hotel Ribno): potreba 164 palic D140 (zaloga 42,
  naročeno 14 → **naročiti 108**), 25 palic A40 (zaloga 14 → 11), vijaki in distančniki *vse na
  zalogi*. Skupaj **5 059,20 €**, **2 naročilnici** (WoodCore, AluTrade) — natanko toliko, kolikor je
  dobaviteljev z mankom.
* **Ograja 18 m – Hočevar**: potreba je v celoti pokrita z odprtima naročilnicama NAR-2026-016 in
  NAR-2026-017 → sistem javi *ni potrebe po naročilu*.
* **Potek:** ustvarjeno (osnutek) → *Pošlji dobavitelju* → `poslano` → prevzem **5 od 11** →
  `delno_prejeto`, zaloga A40-BAR **14 → 19** → *Prekliči ostanek* → `preklicano`.
* Zamujena dobava (NAR-2026-017, pričakovano 26. 11.) je označena rdeče in šteje v KPI.
* **Regresija 12 strani** (nadzorna plošča, naročila, kupci, ponudbe, izmere, delavnica, dobave in
  montaže, planer, čas in marža, skladišče, **naročilnice**, računi) — 0 napak v konzoli.
* Mobilno 412 px: brez vodoravnega prelivanja, tabele se drsijo, glava naročilnice gre v dva stolpca.
* Samostojna različica: čarovnik in ustvarjanje naročilnic delujeta prek vgrajenega demo API-ja.

Posnetki: `shots/120-narocilnice.png`, `121-narocilnica-nova.png`, `122-narocilnica-podrobno.png`,
`123-prevzem.png`, `124-delni-prevzem.png`, `125-dobavitelji.png`, `127-narocilnice-mobilno.png`,
`128-samostojno-narocilnice.png`.

## Kaj ostaja

* **Three-way match**: povezava računa dobavitelja z naročilnico in prevzemom (razlike v ceni in
  količini) — smiselno skupaj s točko 9 (vloge + računovodstvo).
* **Pošiljanje po e-pošti** neposredno iz naročilnice (zdaj *Natisni → PDF → pošlji*); za to bi
  potrebovali SMTP ali webhook, enako kot pri obvestilih strank.
* **Cene po dobavitelju** (`supplier_prices`): zdaj je nabavna cena ena, na materialu.
