# Priklop zunanjega modela (F3b) — kaj je treba odločiti in kaj se zgodi

Ta dokument je za tisti trenutek, ko se odločite za ponudnika jezikovnega modela.
Do takrat v izdelku **ni nobenega plačanega klica**: vgrajeni preizkuševalnik
(deterministična pravila) opravlja isto pot — predlog → predogled → človeška
potrditev — in vse skupaj je merjeno.

## 1. Kaj morate odločiti (tri stvari)

| Odločitev | Zakaj je potrebna | Priporočilo |
|---|---|---|
| **Ponudnik in model** | določi ceno na žeton in kakovost predlogov | **še odprto** — majhen/hiter model za ta opravila (`cad.edit` je kratek stavek → eno orodje); velik model tu ne prinese nič |
| **Mesečna meja** | meja se preveri pred vsakim klicem; brez nje ni zaščite | **50 € / mesec** (vaša odločitev, privzeto v kodi in v Nastavitvah); dvigne se kadarkoli |
| **Kdo sme porabljati** | zdaj to lahko admin in prodaja, monter ne | pustite tako; po potrebi se zoži |

Cene v €/1k žetonov se vpišejo v **Nastavitve → AI proračun** (polji *Cena vhod*
in *Cena izhod*). Dokler sta 0, je poraba v denarju 0,00 € in štejejo opravila.

## 2. Kaj se vklopi in kako — manjka SAMO ključ

Osnovni naslov in ime modela imata privzete vrednosti (`https://api.openai.com/v1`,
`gpt-4o-mini`), zato je do priklopa potrebna **ena sama nastavitev**:

```
AI_API_KEY=…          # ključ ponudnika (nikoli v git)
```

Kako se vpiše: **Vercel → projekt `roksal-pisarna` → Settings → Environment Variables**
(Production), nato Redeploy. Vrednost se nikoli ne izpiše v odgovorih API-ja in ne v
dnevniku; status pokaže le ime modela in kaj manjka.

Ko je ključ vpisan, se ponudnik vklopi sam (`AI_PROVIDER` je privzeto
`openai-compatible`). **Stikalo za izklop** je `AI_ENABLED=0` — ugasne tudi ob
prisotnem ključu, brez brisanja ključa.

Preverjanje, da ključ res dela: **Nastavitve → AI proračun in poraba → Preveri ključ**.
To naredi en majhen klic (porabi se iz proračuna in se zabeleži). Brez ključa gumb
ni na voljo in v kartici piše, kaj manjka — nič se ne pošlje.

Za **evropskega ponudnika** (npr. Mistral, EU-hosting) dodajte še:

```
AI_BASE_URL=https://api.mistral.ai/v1
AI_MODEL=mistral-small-latest
```

Vse ostalo je enako — klic gre na `<AI_BASE_URL>/chat/completions`, temperatura 0,
odgovor mora biti JSON. Adapter je preizkušen proti lokalnemu posnemovalniku
(`tests/v353.test.js`): naslov, glava `Authorization`, ime modela in branje žetonov —
zato pri zamenjavi ponudnika ni treba spreminjati kode.

## 3. Kaj model vidi (in kaj ne)

- **Brez imena stranke.** Naslov načrta se odreže na ločilu: »Ograja 18 m – Hočevar« →
  »Ograja 18 m« (`cad/ai/prompt.js`, `stripClient`). Priimek za predlog mere ni potreben.
- **Brez denarja in davčnih podatkov:** v navodilu ni cen, IBAN-ov, davčnih številk,
  e-pošte ali česar koli iz drugih tabel.
- **Pogled pred pošiljanjem:** v oknu modela je razdelek *Kaj bi šlo k ponudniku
  (pregled)*, ki pokaže **celotno besedilo**; dostopen je tudi kot
  `GET /api/ai/prompt?construction_id=…&request=…` (admin/prodaja; monter 403).

## 4. Kaj ostane nespremenjeno (in to je smisel)

- **Meja pred klicem.** Vsak predlog gre skozi gateway; prekoračitev = 402, poskus
  se zabeleži in **ne porabi opravila**.
- **Shema.** Model lahko predlaga le `set_parameter`, `add_segment` in
  `remove_segment`, z dovoljenimi polji iz `cad/tools.js`. Izmišljeno orodje ali
  polje se zavrže v celoti.
- **Obvezni predogled in človeška potrditev.** Model nikoli ne zapiše v risbo.
  Zapis gre prek `POST /api/cad/:id/apply` z `base_rev` iz predogleda — torej
  tuje spremembe ne more prepisati.
- **Privatnost.** Model dobi le povzetek načrta (naslov, sistem, revizija, mere,
  odseki) in človekovo zahtevo. Brez strank, cen, naslovov, IBAN-ov.
- **Merjenje.** Vsak klic pusti vrstico v `ai_runs` (ponudnik, model, žetoni,
  cena po ceniku tistega trenutka, kdo, kdaj).

## 5. Kaj se mora preveriti, preden gre na produkcijo

1. `node tests/ai-kakovost.test.js` na **novem** ponudniku: 20 stavkov, isti
   pričakovani izidi. Vsak odklon je viden takoj — datoteka se ne spreminja.
2. En ročni klic z nizko mejo (npr. 0,10 €) in pogled v Nastavitve → AI proračun,
   da se poraba in cena ujemata s ponudnikovim izpisom.
3. Preveriti, da `AI_API_KEY` ni v gitu, v dnevnikih in ne v odgovorih API-ja
   (v odgovorih se nikoli ne izpiše; `providerStatus()` vrača le ime modela).
4. Šele nato dvigniti mejo in vklopiti za celo pisarno.

## 6. Če se izkaže, da je predrago ali slabše od pravil

Dovolj je vrniti `AI_ENABLED=0` (ali zbrisati `AI_PROVIDER`). Gateway se vrne na
lokalni preizkuševalnik, meje, merjenje in vmesnik ostanejo — izkušnja za človeka
je ista, le predlogi so drugačni. Nobene migracije nazaj ni treba.
