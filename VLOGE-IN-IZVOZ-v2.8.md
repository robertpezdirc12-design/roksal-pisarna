# v2.8 — Pravice po vlogah in izvoz v računovodstvo

**Datum:** 29. 11. 2026 · **Verzija aplikacije:** v2.8 · Točka **9** iz [`ANALIZA-konkurenca.md`](ANALIZA-konkurenca.md)

Dve stvari v enem koraku:

1. **Vsaka vloga vidi svoj del aplikacije** — monter na terenu dobi termine, material in svoje ure,
   ne pa cen, marž, ponudb, računov in naročilnic. Pravila se preverjajo **na strežniku** (403), UI jih
   le zrcali (skrije gumbe in strani), da uporabnik ne klika v prazno.
2. **Izvoz računov v CSV za računovodstvo** — obdobje, status, osnova / DDV 22 % / skupaj, seštevki,
   datoteka, ki se v slovenskem Excelu odpre brez preoblikovanja.

---

## 1. Po katerem vzorcu je narejeno (raziskava pred implementacijo)

| Vir | Kaj smo vzeli |
| --- | --- |
| [FullyOps — 4 roles & permissions](https://fullyops.com/papeis-e-permissoes/) | Vloge po **delovni funkciji** (administrator, prodaja/vodja, računovodstvo, tehnik), **načelo najmanjših pravic**, tehnik dobi `work_orders:read/update` **le na svojih delih** in **nima dostopa do obračuna**; pravice se preverjajo **enako v UI, API in podatkih**. |
| [Makula — RBAC praktični vodič](https://www.makula.io/learning-center/what-is-role-based-access-control-rbac) | Matrika **funkcija × vloga**, brisanje dovoljeno le višji vlogi, »tehnik ne razporeja in ne briše«, redni pregledi pravic; začetno stanje = najmanj pravic. |
| [Hexnode — role design](https://www.hexnode.com/blogs/msp-technician-role-design/) | **Omejen obseg (scoping)** po uporabniku, ne le po modulu; ločevanje »vidi vse« (pisarna) od »vidi svoje« (teren). |
| [Rentvisie — CSV export invoices](https://rentvisie.com/en/wiki/deleting-and-exporting-invoices) | Izvoz iz **pogovornega okna** z obdobjem »od–do«, ena vrstica na račun, stolpci **osnova / DDV / skupaj / status**, **podpičje**, ime datoteke z obdobjem. |
| [Groomsome — invoice export](https://www.groomsome.app/en/blog/invoice-export-tax-reporting-groomers/) | **Seštevki in DDV** na koncu datoteke, status plačila v vsaki vrstici, predogled pred prenosom, »preveri, da se seštevek ujema z nadzorno ploščo«. |
| [Plumy PR #63 — export for accounting](https://github.com/chelomama-dev/plumy/pull/63) | Točna oblika za evropski Excel: **`;` + decimalna vejica + CRLF + UTF-8 BOM**, ime `…-<od>_<do>.csv`, izvoz je **samo za branje**. |
| [Easybankconvert — CSV spec](https://www.easybankconvert.com/articles/csv-format-bank-statements) | Zakaj podpičje: v evropskih nastavitvah je vejica decimalno ločilo; brez BOM Excela ne prebere šumnikov. |

**Vzorec v eni vrstici:** vloge po delovnih funkcijah + matrika pravic + preverjanje na strežniku +
zoženje na »svoje« za teren; izvoz = pogovorno okno z obdobjem, ena vrstica na račun, DDV razčlenjen,
`;` in decimalna vejica, UTF-8 BOM, seštevki na koncu.

---

## 2. Štiri vloge

| Vloga | Demo prijava | Geslo | Vidi | Ne vidi / ne more |
| --- | --- | --- | --- | --- |
| **Administrator** | `rok@roksal.si` | `demo123` | vse, tudi brisanje računov | — |
| **Prodaja** | `nina@roksal.si` | `demo123` | vse prodajno: naročila, kupci, ponudbe, izmere, delavnica, termini, planer, marže, skladišče, naročilnice, računi (branje) | **ne izda ali popravi računa** (to je računovodstvo) |
| **Računovodstvo** | `petra@roksal.si` | `demo123` | računi (izda, popravi, označi plačano), kupci, naročila, ponudbe (branje), termini (branje), skladišče (branje), naročilnice (branje), izvoz CSV | izmere, delavnica, obvestila strank, urejanje ponudb/naročilnic, brisanje računov |
| **Monter** | `igor@roksal.si` | `demo123` | **samo svoji termini**, material (zaloga, **brez cen**), svoje ure, terenski paket, evidenca montaže | ponudbe, marže, računi, naročilnice, dobavitelji, izmere, risbe, obvestila; **brez cen in proračunov** |

Vse štiri prijave so izpisane tudi na prijavnem zaslonu in v demu brez strežnika.

## 3. Matrika pravic (vir resnice: `server.js` → `POLICY`)

| Vir | Bere | Piše |
| --- | --- | --- |
| `clients` (kupci) | admin, prodaja, računovodstvo, monter | admin, prodaja |
| `projects` (naročila) | admin, prodaja, računovodstvo, monter | admin, prodaja |
| `quotes` (ponudbe) | admin, prodaja, računovodstvo | admin, prodaja |
| `schedule` (dobave in montaže) | admin, prodaja, računovodstvo, monter | admin, prodaja |
| `materials` (skladišče) | admin, prodaja, računovodstvo, monter | admin, prodaja, monter *(samo popravek zaloge)* |
| `invoices` (računi) | admin, prodaja, računovodstvo | admin, računovodstvo |
| `measurements`, `drawings` | admin, prodaja | admin, prodaja |
| `field_reports` (evidenca montaže) | admin, prodaja, monter | admin, prodaja, monter |
| `notifications` | admin, prodaja | admin, prodaja |
| `time_entries` (ure) | admin, prodaja, računovodstvo, monter | admin, prodaja, monter |
| `crew_rates`, `project_costs` | admin, prodaja, računovodstvo | admin, prodaja |
| `suppliers`, `purchase_orders` | admin, prodaja, računovodstvo | admin, prodaja |
| `activity` | vsi | nihče (samo sistem) |

**Zožitve (`NARROW`)** — kjer splošna pravica ni dovolj:

* `materials.create | update | delete` → **admin, prodaja** (monter zalogo popravi prek `…/adjust`, strukture materiala pa ne spreminja),
* `invoices.delete` → **samo admin** (revizijska sled: računovodstvo račun izda in popravi, briše ga le vodja).

## 4. Kako je narejeno

### Strežnik (`server.js`)
* `POLICY` + `can(role, resource, action)` + `guard(resource, action)` → **403** z jasnim sporočilom
  (»Za to vlogo ni dovoljenja.«). Preverjanje je na **22 mestih**: generični CRUD (branje ločeno od
  pisanja), `invoices/:id/pay`, `materials/:id/adjust`, `schedule/:id/notify`, `schedule/:id/start|stop`,
  `quotes/:id/share`, `quotes/:id/revision` in vse poti `purchase_orders`.
* `scopeRows(resource, rows, req)` — **zožitev na »svoje«** za monterja: termini (le njegova ekipa),
  naročila in kupci prek njegovih terminov, ure; odstranjena polja `price`, `cost`, `budget`, `notes`,
  `notify_channel`.
* `monterOwnEvent()` — štoparico lahko **začne in ustavi le na svojem terminu** (tuj termin → 403).
* `GET /api/dashboard` ima ločen **monterjev pogled**: `mojiTermini`, `taTeden`, `teče`, `opravljeni`,
  prihajajoči termini z naslovom in telefonom stranke, nizke zaloge **brez cen** + `role: 'monter'`.

### Odjemalec (`public/app.js`)
* Zrcalo `POLICY`/`NARROW`, `can()`, `ROLE_LABEL`, `NAV_ROLE`, `navForRole()`.
* `routeAllowed()` + `renderNoAccess()` — zaklenjena stran pokaže **ključavnico** in razlago
  (»Stran »Računi« ni na voljo za vlogo Monter«), drobtinica v glavi se vseeno nastavi.
* `renderMonterDashboard()` — svoja različica nadzorne plošče (»Dobri dan, Igor«).
* `rowActions()` po vlogi: monter v skladišču **le popravek zaloge**, pri terminih paket / evidenca / štoparica;
  računovodstvo pri računih **Uredi** in **Označi kot plačano**, brez brisanja; prodaja pri računih **brez akcij**.
  Gumbi »Dodaj« se skrijejo, kadar vloga ne sme ustvarjati (`can(resource, 'create')`).
* Skrita polja (`hideFor: ['monter']`): **cena materiala** v tabeli in obrazcu. Skrita polja se **ne pošiljajo**
  v `PUT`, zato daljinsko urejanje zaloge ne more prepisati cene na 0.
* `loadResource()` vloge brez pravice do branja **sploh ne kliče** → v konzoli ni več 403 pri običajnem delu.
* Stranska kartica in iskalnik se prilagodita vlogi (monter: »Vaši termini, ura in material — brez cen«,
  »Iskanje terminov, strank …«).

### Izvoz (`public/accounting.js`)
Gumb **Izvoz za računovodstvo** na strani *Računi* (viden vsem, ki račune berejo: admin, prodaja, računovodstvo).
Pogovorno okno: **od–do** (zapisi datumov tudi v obliki `1. 11. 2026`), **status**, **predogled prvih vrstic**,
seštevki, gumbi *Prenesi CSV* in *Kopiraj CSV*, ob blokiranem prenosu še `textarea` za ročni kopirati.

Stolpci datoteke:

```
"Številka računa";"Datum izdaje";"Rok plačila";"Kupec";"Davčna številka";"Projekt";
"Osnova (EUR)";"DDV 22 % (EUR)";"Skupaj (EUR)";"Status"
…
"Skupaj računov";"4";"Skupaj (EUR)";"12350,00";"Plačano (EUR)";"9950,00";"Odprto (EUR)";"2400,00"
```

* ločilo `;`, decimalna vejica, `CRLF`, **UTF-8 z BOM**, ime `racuni-2026-11-01_2026-11-29.csv`,
* osnova = skupaj / 1,22 zaokroženo na cent, DDV = skupaj − osnova (seštevek se vedno ujame na cent),
* datum v slovenskem zapisu, prazen davčna številka ostane prazna (fizične osebe),
* izvoz je **samo za branje** — nič ne označi ali spremeni.

Vzorec datoteke: [`shots/izvoz-racuni-vzorec.csv`](shots/izvoz-racuni-vzorec.csv).

## 5. Preverjeno (29. 11. 2026)

### API (strežnik na 3000, prijava z vsako vlogo)

| Preizkus | Rezultat |
| --- | --- |
| admin: quotes / invoices / materials / schedule / purchase_orders / suppliers | 200 / 200 / 200 / 200 / 200 / 200 |
| prodaja: isto | 200 (vsi) |
| računovodstvo: isto | 200 (vsi) |
| monter: quotes / invoices / purchase_orders / suppliers | **403 / 403 / 403 / 403** |
| monter: materials / schedule / dashboard | 200, `role: "monter"`, v materialih **ni** `price`/`cost`, v naročilih **ni** `budget` |
| monter termini | 4 (samo ekipe z Igorjem) |
| monter `POST /api/invoices`, `/api/quotes`, `/api/purchase_orders` | **403 / 403 / 403** |
| monter `POST /api/materials`, `PUT`, `DELETE` | **403 / 403 / 403** |
| monter `POST /api/materials/:id/adjust` | 200 (42 → 44 → 42) |
| monter `POST /api/schedule/7/start` (tuj termin, Nina Zupan) | **403** |
| monter `POST /api/schedule/:id/start` + `stop` (svoj termin) | 201 / 200 |
| računovodstvo `POST /api/invoices` | 201 |
| prodaja `POST /api/invoices` | **403** |
| računovodstvo `PUT /api/quotes/:id` | **403** |
| računovodstvo `DELETE /api/invoices/:id` | **403** (briše le admin) |
| računovodstvo `POST /api/purchase_orders` | **403** |

### UI (Playwright, 1440 px in 412 px)

| Preizkus | Rezultat |
| --- | --- |
| admin | 12 strani v meniju, vse odprte (tudi naročilnice) |
| prodaja | vse strani odprte, na računih **brez** gumbov »Nov račun« / »Označi kot plačano« |
| računovodstvo | meni brez Izmer, Delavnice, Obvestil; izmere → ključavnica; ponudbe se odprejo **brez** gumba za novo; izvoz CSV se prenese |
| monter | meni 4 postavke (Nadzorna plošča, Dobave in montaže, Planer, Skladišče); ponudbe/računi/naročilnice/izmere → **ključavnica** z razlago |
| monter skladišče | stolpci Material, Kategorija, Zaloga, Min. — **brez Cena**; gumb »Nov material« skrit; v vrstici le popravek zaloge |
| monter termini | 4 vrstice, vse z Igorjem; tuje ekipe se ne prikažejo; akcije paket / evidenca / štoparica |
| monter mobilno (412 px) | tabela berljiva, meni se odpre, ni vodoravnega drsenja |
| napake v konzoli pri sprehodu vseh strani | **brez** (prej: 403 za `/api/drawings` in `/api/notifications`) |
| demo brez strežnika (`standalone/Roksal-demo.html`) | prijava kot monter deluje, isti meni in iste ključavnice, **brez napak v konzoli** |

**Posnetki:** `shots/130`–`166` (glej seznam spodaj).

## 6. Znane omejitve

* Pravice so **fiksne po vlogi** — ni še zaslona, kjer bi admin vlogi dodal/odvzel posamezno pravico
  (`POLICY` je treba urediti v kodi). Naslednji korak, ko bo več zaposlenih.
* Monter vidi **svoje** termine po imenu ekipe (`crew` vsebuje njegovo ime). Če ekipo sestavljata dva
  monterja, vidita oba iste termine — to je namerno (ista ekipa, isti dan).
* Izvoz je **en račun = ena vrstica** (brez postavk). Za DDV obračun zadošča; če bo računovodstvo hotelo
  postavke, je treba dodati drug način izvoza (enostavno: `items` so že v podatkih).
* Ni še e-pošiljanja datoteke računovodstvu ali API-povezave na Pantheon/Minimax — dogovorjeno je bilo CSV.

## 7. Posnetki

| Datoteka | Kaj kaže |
| --- | --- |
| `shots/130-admin-dashboard.png` | admin — vsa stran široko odprta |
| `shots/131-admin-izvoz-racunovodstvo.png` | pogovorno okno izvoza |
| `shots/140-prodaja-dashboard.png` | prodaja |
| `shots/141-prodaja-racuni-brez-pisanja.png` | prodaja pri računih — brez gumbov za pisanje |
| `shots/150-racunovodja-dashboard.png` | računovodstvo |
| `shots/151-racunovodja-racuni.png` | računi z akcijama *Uredi* in *Označi kot plačano* |
| `shots/152-racunovodja-izvoz-modal.png` | izvoz: obdobje, status, predogled, seštevki |
| `shots/153-racunovodja-po-prenosu.png` | stanje po prenosu datoteke |
| `shots/154-racunovodja-ponudbe.png` | ponudbe za računovodstvo (samo branje) |
| `shots/160-monter-dashboard.png` | monterjeva nadzorna plošča |
| `shots/161-monter-skladisce-brez-cen.png` | skladišče brez cen |
| `shots/162-monter-termini.png` | samo njegovi termini |
| `shots/163-monter-zaklenjeno.png` | ključavnica na računih |
| `shots/164-monter-skladisce-mobilno.png` | monter na telefonu (412 px) |
| `shots/165-standalone-uporabniski-meni.png` | demo brez strežnika — uporabniški meni |
| `shots/166-standalone-monter.png` | demo brez strežnika — prijava kot monter |
| `shots/izvoz-racuni-vzorec.csv` | dejanska izvožena datoteka |
