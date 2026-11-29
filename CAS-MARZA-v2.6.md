# v2.6 — Čas montaže in marža po poslu

Točka 7 iz [`ANALIZA-konkurenca.md`](ANALIZA-konkurenca.md). Do zdaj je aplikacija vedela, **koliko**
je posel vreden (ponudba, račun); od v2.6 ve tudi, **koliko ur ekipe požre in kaj od njega ostane**.

## Kako se meri čas

Dve poti, obe na istem zapisu (tabela `time_entries`), zato se ure seštevajo ne glede na to, kdo jih
je vnesel:

| Pot | Kje | Kdaj |
| --- | --- | --- |
| **Štoparica** | kartica v **Planerju** (gumb `zaženi uro`) in vrstica v **Dobave in montaže** (ikona ⏱ v akcijah) | monter ali pisarna ob prihodu na teren |
| **Ročni vnos** | **Čas in marža** → klik na naročilo → *Vnesi ure ročno* | ko se ure vpišejo za nazaj (papirnati delovni nalog) |

Štoparica zapiše `started_at`, ob ustavitvi še `ended_at` in `minutes` (najmanj 1 minuta, da vnos ne
izgine). Termin med merjenjem dobi status **V teku**, po ustavitvi se vrne v *Planirano* — oznaka
*Opravljeno* ostane stvar človeka, ne štoparice. Kartica v planerju ves čas kaže `● teče · ustavi`
oziroma `3,5 h · dodaj`.

Ure veljajo za **ekipo kot celoto**: dva monterja pomenita dve urni postavki na vsako uro.

## Kako se računa marža

```
prihodek   = zadnja sprejeta ponudba naročila  (sicer zadnja poslana, sicer predračun naročila)
material   = Σ količina × nabavna cena postavke      (novo polje items[].cost)
delo       = Σ zabeležene ure × vsota urnih postavk članov ekipe
drugi      = prevoz, najem odra, drobni material     (tabela project_costs)
marža      = prihodek − material − delo − drugi
marža %    = marža / prihodek
```

Zato je v ponudbi poleg prodajne cene postavke zdaj še **nabavna cena** (`items[].cost`); pri
postavkah tipa *Montaža* ostane prazna, ker je delo obračunano po urah. Urne postavke se urejajo v
**Čas in marža → Urne postavke** (demo: Igor Lozar 24 €/h, Marko Vidmar 21 €/h, Nina Zupan 25 €/h,
Skladišče Kranj 18 €/h, Tilen Štrukelj 22 €/h).

Če naročilo še **nima ponudbe**, prihodek vzamemo iz predračuna naročila, material pa ostane
nezajet — vrstica to pove z *»brez nabavnih cen«*, marža % pa dobi predznak **≈**.

## Stran »Čas in marža«

* Štiri številke: **prihodek**, **material (nabavno)**, **delo (ure)** in **marža** z odstotkom.
* Tabela po naročilih: prihodek · material · delo (ure) · drugi stroški · marža € · marža %, z
  barvnim odtenkom (zelena ≥ 30 %, oranžna 15–30 %, rdeča < 15 %). Filtri *Vsa / V teku / Zaključena*.
* Klik na vrstico odpre **razčlenitev**: postavke ponudbe s prodajno in nabavno ceno, vsi vnosi časa
  (kdaj, ekipa, trajanje, postavka, strošek dela) in drugi stroški — vse z brisanjem posamezne
  vrstice in gumboma *Dodaj strošek* ter *Vnesi ure ročno*.
* Urne postavke in drugi stroški so navadni CRUD zapisi, torej jih lahko ureja vsak, ki ima prijavo —
  vloge pridejo na vrsto v točki 9.

## Podatkovni model

```sql
CREATE TABLE time_entries (
  id INTEGER PRIMARY KEY, schedule_id INTEGER, project_id INTEGER, crew TEXT,
  started_at TEXT NOT NULL, ended_at TEXT DEFAULT '', minutes REAL DEFAULT 0, note TEXT DEFAULT '', created_at TEXT);
CREATE TABLE crew_rates ( id INTEGER PRIMARY KEY, name TEXT UNIQUE, rate REAL DEFAULT 22, active INTEGER DEFAULT 1, created_at TEXT );
CREATE TABLE project_costs ( id INTEGER PRIMARY KEY, project_id INTEGER, kind TEXT, label TEXT, amount REAL, date TEXT, created_at TEXT );
-- quotes.items[] dobi polje "cost" (nabavna cena na enoto)
```

## API

| Metoda | Pot | Opis |
| --- | --- | --- |
| `GET/POST/PUT/DELETE` | `/api/time_entries[/:id]` | vnosi časa (tudi ročni) |
| `GET/PUT` | `/api/crew_rates[/:id]` | urne postavke ekip |
| `GET/POST/PUT/DELETE` | `/api/project_costs[/:id]` | drugi stroški naročila |
| `POST` | `/api/schedule/:id/start` | zažene štoparico (če že teče, vrne obstoječi vnos) |
| `POST` | `/api/schedule/:id/stop` | ustavi, izračuna minute in vrne skupni čas termina |

Začetek in konec merjenja se zapišeta tudi v **activity feed**.

## Preverjeno (29. 11. 2026)

* **Marže (demo):** prihodek **30.667,00 €**, material **11.786,18 €**, delo **25,0 h → 789,50 €**,
  marža **17.599,32 € = 57,4 %**; 8 naročil v izboru.
* Primer razčlenitve — *Ograja 18 m – Hočevar*: 3 794,00 € − 1 730,72 € (material) − 50,00 € (2,0 h) −
  62,00 € (prevoz) = **1 951,28 € (51,4 %)**.
* Štoparica iz planerja: `zaženi uro` → `● teče · ustavi` → `0,0 h · dodaj`; v bazi nov `time_entries`
  zapis, termin med merjenjem `v_teku`, po ustavitvi spet `planirano`.
* Štoparica iz seznama terminov: v stolpcu **Čas** se pojavi `● teče`, po ustavitvi ure.
* Ročni vnos ur, dodajanje in brisanje stroška, urejanje urnih postavk — brez napak v konzoli.
* Regresija **11 strani** (nadzorna plošča, naročila, kupci, ponudbe, izmere, delavnica, dobave in
  montaže, planer, **čas in marža**, skladišče, računi) — 0 napak.
* Mobilno 412 px: marže in planer brez vodoravnega prelivanja.
* Samostojna različica: enaki KPI-ji, štoparica deluje prek vgrajenega demo API-ja (1 vnos, 1 min).

Posnetki: `shots/110-marze.png`, `111-marza-razclenitev.png`, `112-urne-postavke.png`,
`113-planer-stoparica.png`, `114-termini-cas.png`, `115-strosek.png`, `116-marze-mobilno.png`,
`117-planer-mobilno-cas.png`, `118-samostojno-marze.png`.

## Odločitve, ki jih lahko še obrnete

Uporabnik je rekel »odlično nadaljuj« brez odgovorov na dve vprašanji, zato so izbrane varne
privzete vrednosti:

1. **Kdo vnaša čas?** Oboje — štoparica (monter ali pisarna) *in* ročni vnos za nazaj. Če želite
   samo ročni vnos, se štoparica skrije z eno vrstico CSS.
2. **Iz česa marža?** Iz **nabavne cene po postavki** (polje `cost`) in **urne postavke ekipe** — brez
   ločenega šifranta dobaviteljev. Če želite cene po dobavitelju, je naslednji korak tabela
   `supplier_prices` in izračun nabavne cene iz nje.
