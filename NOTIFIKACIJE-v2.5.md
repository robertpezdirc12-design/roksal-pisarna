# v2.5 — Obveščanje stranke iz termina (SMS / e-pošta)

Nadgradnja točke 6 iz [`ANALIZA-konkurenca.md`](ANALIZA-konkurenca.md): stranka mora o terminu
izvedeti **sama**, brez klica iz pisarne. Namen ni pošiljanje »na veliko«, ampak da vsak termin
(dobava, montaža, ogled) nosi dokaz, **kdaj in kaj** je stranka prejela.

## Kje je v aplikaciji

| Vstopna točka | Kaj omogoča |
| --- | --- |
| **Dobave in montaže** → ikona 🔔 v vrstici termina | Obvesti stranko o tem terminu |
| **Planer** → ikona 🔔 na kartici termina | Isto, ne da bi zapustili teden |
| **Planer** → pas pod tednom (»*N* terminov brez obvestila« + gumb **Obvesti**) | Opomnik za vse še neobveščene termine izbranega tedna |
| **Dobave in montaže** → stolpec *Datum* | Čas zadnjega obvestila (npr. `30. 11. 2026 07:00 · 16:20`) |
| **Planer** → kartica **Zadnja obvestila** | Zgodovina: kanal, prejemnik, predloga, čas, status |

## Dialog »Obvesti stranko«

* **Kanal:** SMS ↔ e-pošta (gumb se preklopi, predloga se prilagodi).
* **Prejemnik:** izpolnjen iz kartoteke stranke (`client.phone` / `client.email`), a **vedno urejljiv** —
  pogosto je treba pisati na drugo številko (skladišče, recepcija, vodja lokala).
* **Predloge (slovensko, polja se vstavijo sama):** `Opomnik pred montažo`, `Potrditev termina`,
  `Prestavitev termina`, `Zaključek del`, `Prosto sporočilo`.
* **Polja predlog:** `{ime}` `{naziv}` `{naslov}` `{datum}` `{datumKratk}` `{ura}` `{ekipa}`
  `{podjetje}` `{telefon}`. Naslov in ura se bereta iz termina oziroma iz projekta/stranke.
* **Predogled:** levo obrazec, desno »telefon« z mehurčkom SMS ali e-poštni obrazec z zadevo.
* **Števec SMS:** `143 / 160 znakov · 1 sporočilo`; nad 160 znakov opozori, koliko sporočil bo
  (153 znakov na nadaljevanje).
* **Kopiraj besedilo** — za primer, ko pisarna sporočilo pošlje iz svojega telefona.

Tipičen SMS (Pizzeria Olivia, montaža 30. 11.):

> Roksal: Pizzeria, 30. 11. 2026 ob 07:00 prihajamo na Glavni trg 8, Kranj. Ekipa: Igor Lozar,
> Marko Vidmar. Za spremembo pokličite 04 201 55 20.  ← 143 znakov

## Demo način in resnično pošiljanje

V namestitvi **ni povezanega ponudnika** SMS/e-pošte. Zato se vsako obvestilo **zabeleži v evidenco**
(`notifications`) s statusom `Zabeleženo` in pripne na termin — kar je za pisarno enako uporabno
(dokaz + zgodovina), le dostave ni.

Za resnično pošiljanje zadoščata dve okoljski spremenljivki ob zagonu strežnika:

```bash
SMS_WEBHOOK_URL="https://ponudnik.si/sms" \
MAIL_WEBHOOK_URL="https://ponudnik.si/mail" \
node server.js
```

Strežnik ob pošiljanju pokliče webhook s telesom
`{ to, subject, body, channel, from: "Roksal d.o.o." }`; uspeh zapiše status `poslano`, napako pa
`napaka` skupaj z besedilom v polju `error` (zato je obvestilo v zgodovini vidno tudi takrat, ko
dostava spodleti).

## Podatkovni model

```sql
CREATE TABLE notifications (
  id INTEGER PRIMARY KEY, schedule_id INTEGER, project_id INTEGER, client_id INTEGER,
  channel TEXT,            -- 'sms' | 'email'
  template TEXT,           -- opomnik | potrditev | prestavitev | zakljucek | prosto
  recipient TEXT, subject TEXT, body TEXT,
  status TEXT,             -- demo | poslano | napaka
  error TEXT, sent_at TEXT, sent_by TEXT, created_at TEXT
);
ALTER TABLE schedule ADD COLUMN notified_at TEXT;      -- čas zadnjega obvestila
ALTER TABLE schedule ADD COLUMN notify_channel TEXT;   -- sms | email
```

Migracija je idempotentna (tudi na obstoječi bazi), demo zapisi se dodajo samo, če je tabela prazna.

## API

| Metoda | Pot | Opis |
| --- | --- | --- |
| `GET` | `/api/notifications` | zgodovina (najnovejša prva; združena tudi s terminom/stranko) |
| `POST` | `/api/schedule/:id/notify` | `{channel, recipient, subject, body, template}` → `201` z zapisom, `delivered` (`demo`/`poslano`/`napaka`) in posodobljenim terminom |

Validacija: prazen prejemnik → `400` (»Vnesite telefonsko številko.«), besedilo krajše od 5 znakov
→ `400` (»Sporočilo je prazno.«). Vsako obvestilo doda vrstico v **activity feed**
(»obvesti stranko (SMS) o terminu …«).

## Množično »Obvesti«

Gumb v planerju pripravi opomnik za **vse termine izbranega tedna, ki še niso obveščeni** in niso v
preteklosti. Kanal se izbere sam (SMS, če ima stranka telefon, sicer e-pošta). Najprej se pokaže
potrditveno okno s številom sporočil, šele nato se pošlje — in vsak termin dobi svojo vrstico v
evidenci, tako da je rezultat enak kot pri ročnem pošiljanju.

## Preverjeno (29. 11. 2026)

* Modal iz seznama **in** s kartice planerja: predogled, števec `120 / 160 · 1 sporočilo`, menjava
  SMS ↔ e-pošta, menjava predloge — brez napak v konzoli.
* Pošiljanje: `POST /api/schedule/7/notify` → `201`, `status: demo`, `notified_at` zapisan, zvonec
  se obarva, stolpec *Datum* pokaže uro obvestila, zgodovina dobi vrstico.
* Množično: »1 termin brez obvestila« → **Obvesti** → »vsi termini tega tedna so obveščeni«.
* Mobilno 412 px: brez vodoravnega prelivanja, dialog se zloži v en stolpec (predogled zgoraj).
* Samostojna različica (`standalone/Roksal-demo.html`): enak tok deluje prek vgrajenega demo API-ja;
  obvestilo se zabeleži, zvonec in zgodovina se posodobita.
* Regresija: 10 strani (nadzorna plošča, naročila, kupci, ponudbe, izmere, delavnica, dobave in
  montaže, planer, skladišče, računi) — 0 napak v konzoli.

Posnetki: `shots/97-planer-obvestila.png`, `98-obvesti-modal.png`, `99-obvesti-email.png`,
`100-planer-obvestila-mobilno.png`, `101-termini-obvesceni.png`, `103-samostojno-obvestilo.png`,
`104-samostojno-po-obvestilu.png`.

## Kaj ostaja odprto

* Predloge se za zdaj urejajo v kodi (`public/notify.js`, objekt `TEMPLATES`); urejanje v
  nastavitvah bi bilo naslednji korak, ko se pokaže, katere besede pisarna res spreminja.
* Opomniki se ne pošiljajo samodejno (ni cron opravila) — gumb **Obvesti** je namensko ročen, da
  pisarna ostane gospodar zgodbe.
