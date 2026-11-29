# Spletna potrditev ponudbe — v2.1

_Cilj: stranka potrdi ponudbo brez prijave, s podpisom, Roksal pa dobi dokazljivo sled (ime, datum, ura, IP)._

Zgrajeno 29. 11. 2026. Točka **2** iz načrta v [`ANALIZA-konkurenca.md`](ANALIZA-konkurenca.md) —
enaka rešitev, kot jo ima Smart Glazier (»online acceptance with signature + audit trail«), le
brez naročnine.

---

## 1. Kako teče pri prodaji

1. Na seznamu **Ponudbe** je pri vsaki vrstici nova ikona **QR** (»Spletna potrditev«).
2. Klik odpre okno z **veliko QR kodo**, povezavo za stranko in gumbom **Kopiraj**.
   Povezava je oblike `https://<strežnik>/potrditev.html?t=<token>`.
3. Prodajalec pošlje povezavo (e-pošta, SMS, Viber) ali stranki pokaže QR na telefonu/zaslonu.
4. Stranka na svojem telefonu vidi **ponudbo** (postavke, znesek, veljavnost, pogoje) — **brez
   prijave in brez aplikacije**.
5. Vpiše ime, se **podpiše s prstom** in pritisne **Potrjujem ponudbo**.
6. V aplikaciji se ponudba sama obarva **Sprejeto**, v stolpcu *Potrditev* se izpiše datum in ime,
   naročilo pa napreduje iz *Ponudba* v **Naročeno**. Dogodek se zapiše tudi v **aktivnost**.

## 2. Kaj se zabeleži (sled soglasja)

| Podatek | Stolpec | Primer |
| --- | --- | --- |
| Javni ključ povezave | `accept_token` | `95d2fa8e151034ffdbf41ce0` (24 znakov hex) |
| Kdaj je stranka odprla ponudbo | `viewed_at` | `2026-11-25 09:11:05` |
| Kdaj je potrdila | `accepted_at` | `2026-11-29 11:24:45` |
| Kdo je potrdil (vpisano ime) | `accepted_by` | `Nina Kos (recepcija)` |
| Od kod (IP naslov) | `accepted_ip` | `93.103.42.118` |
| Podpis | `accepted_sig` | PNG (data URL) iz polja za podpis |

Dodatno: **status ponudbe** → `sprejeto`, **status naročila** → `narocilo` (samo če je bilo v
`povprasevanje` ali `ponudba`), vnos v **aktivnost** (»… potrdi ponudbo PON-2026-045 na spletu …«).

## 3. Stran za stranko (`public/potrditev.html`)

- samostojna stran brez zunanjih virov (inline CSS/JS, sistemske pisave — deluje tudi v predogledu),
- glava z blagovno znamko Roksal in kontaktom, naslov ponudbe, kupec, naslov izvedbe, veljavnost,
- tabela postavk z količinami, cenami in zneski, **skupaj** in opomba o DDV ter pogojih,
- statusna značka: *Čaka na potrditev* / *✓ Potrjena 29. 11. 2026 ob 11:24*,
- polje za **podpis** (pointer events — prst, miška, pero), **Počisti podpis**, vnos imena,
- po potrditvi: zelen potrditveni blok s podpisom in gumbom **Natisni / shrani PDF**,
- napake so človeške: neveljavna povezava → »Povezava ni veljavna« + telefonska številka,
  prevelik/neveljaven vnos → jasno sporočilo; ponovna potrditev iste ponudbe je zavrnjena (409),
- mobilna postavitev: ena kolona, brez vodoravnega drsenja (preverjeno pri 412 px),
- tisk: skrije gumbe in polje za podpis, ponudba gre na A4.

## 4. API

```
POST /api/quotes/:id/share              (prijava) ustvari/vrne token + pot do strani
GET  /api/public/quote/:token           (javno)   ponudba + kupec + naročilo + podjetje
POST /api/public/quote/:token/accept    (javno)   { name, signature } → { ok, accepted_at, advanced }
```

- `share` je edini vmesnik, ki **ustvari** token; obstoječi token se ne menja (povezava ostane veljavna).
- Obe javni poti sta **brez prijave** in vrneta samo podatke ene ponudbe — brez seznama strank,
  brez cenika, brez notranjih opomb. Token je 96-bitni naključni niz; brez njega ni dostopa.
- `GET /api/public/quote/:token` ob prvem obisku zabeleži `viewed_at` (»odprta« v seznamu ponudb).
- Podpis je v bazi, v seznamu ponudb pa se **ne prenaša** (samo zastavica `has_sig`) — seznam
  ostaja majhen; polni podpis vrne `GET /api/quotes/:id`.
- Ob potrditvi se sproži vnos v aktivnost z imenom stranke (ne prodajalca) — sled ostane tudi, če
  se ponudba pozneje ureja.

## 5. Vmesnik pri prodaji

- nov stolpec **Potrditev** v tabeli ponudb: `✓ 29. nov` + ime stranke, `odprta` (samo ogled),
  `po dogovoru` (staro potrjeno brez sledi) ali `—`,
- modal z QR kodo, povezavo in tremi koraki; pri potrjeni ponudbi modal pokaže **potrditveni blok**,
  ime, datum/uro, IP in **sliko podpisa**,
- gumb **Preveri stanje** osveži ponudbo in ponovno odpre modal (prodajalec stoji ob stranki in
  takoj vidi, ali je »da« prišel),
- v obrazcu ponudbe je pri potrjeni ponudbi zeleno obvestilo s sledjo soglasja,
- v samostojni različici (`standalone/Roksal-demo.html`) modal deluje, QR se izriše, a opozori, da
  povezava za stranko zahteva strežnik.

## 6. Omejitve in kaj bi sledilo

- **Povezava ne poteče** sama — prekliče se z novim tokenom v bazi. Predlog: datum veljavnosti
  ponudbe naj po 30 dneh po `valid_until` javi »ponudba je potekla«.
- **Brez pošiljanja e-pošte/SMS** iz aplikacije (to je točka 6 načrta) — povezavo za zdaj kopiramo.
- **Brez ZIP/arhiva dokazil** (PDF + podpis) — stran lahko natisne ali shrani PDF; predlog: shrani
  potrditev kot prilogo k ponudbi.
- **GDPR**: podpis in IP sta osebna podatka; hranita se samo pri potrjeni ponudbi, dostop ima
  prijavljeno osebje. Predlog: čiščenje IP-jev po 5 letih in politika hrambe v `README`.
- Podpis je slika (ne kvalificirani elektronski podpis) — za Roksalovo poslovanje zadostuje kot
  dokaz volje; za pravno močnejši dokaz bi sledil e-podpis ponudnika (npr. SI-TRUST).

## 7. Testi (29. 11. 2026)

- `PON-2026-045` (osnutek, 3 postavke, 1 656,00 €): QR 690 modulov, stranka vidi 3 postavke in
  znesek → podpis z miško + ime → »✓ Hvala za zaupanje · 29. 11. 2026 ob 11:24«; v aplikaciji
  vrstica **Sprejeto · 29. nov**, API `accepted_at`, `accepted_by`, `accepted_ip`, `has_sig: true`,
  naročilo `narocilo`; **0 napak** v konzoli. (V demo podatkih je ista ponudba potrjena kot
  *Nina Kos (recepcija)* — posnetki 63–67.)
- Neveljaven token → »Povezava ni veljavna«; ponovna potrditev → 409.
- Mobilno 412 px: 0 px vodoravnega prelivanja.
- Samostojna različica: QR se izriše, opozorilo o strežniku, 0 napak.
- Regresija: vseh 9 strani se izriše, brez napak (dashboard 4, naročila 11, kupci 10, ponudbe 6,
  meritve, delavnica 3, termini 8, zaloga 12, računi 6).

## 8. Datoteke

| Datoteka | Kaj je notri |
| --- | --- |
| `public/potrditev.html` | stran za stranko (ponudba + podpis + potrditev + tisk) |
| `public/app.js` | `qrMarkup()`, `openQuoteShare()`, stolpec *Potrditev*, obvestilo v obrazcu |
| `server.js` | `POST /api/quotes/:id/share`, `GET/POST /api/public/quote/:token[/accept]` |
| `db.js` | 6 novih stolpcev na `quotes` + demo potrditev (enkratno) |
| `build-local-api.js` | `quotes/:id/share` za samostojno različico |
| `public/styles.css` | `.share-*`, `.modal.share` |

## 9. Naslednji korak

Točka **3** iz načrta — **revizije ponudbe A/B/C**: ista ponudba v več različicah (izvedba, barva),
stranka pa potrdi točno določeno revizijo; povezava iz te točke se potem veže na revizijo, ne na
celotno ponudbo.
