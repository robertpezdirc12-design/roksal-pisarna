# v3.1 — Iz skice v delavnico in ponudbo (skica → risba → ponudba)

**Datum:** 29. 11. 2026 · **Verzija:** v3.1 · Skica s terena (v3.0) in Zajem s terena (v2.9) se zdaj
**nadaljujeta v delavnico in ponudbo**. Monter nariše ali vpiše mere, pisarna pa z enim klikom dobi
**delavniško risbo z razrezno listo** in iz nje **postavke ponudbe** — brez prepisovanja mer in
brez drugega izračuna.

> „Risba **je** popis materiala: vsaka črta potegne prave izdelke, cene in količine, popis pa se
> izvozi v ponudbo, ki jo stranka podpiše.“ — ArcSite, po katerem je narejen ta korak.

---

## 1. Vzorec (raziskava pred implementacijo)

| Vir | Kaj smo vzeli |
| --- | --- |
| [ArcSite — drawing/features](https://www.arcsite.com/features/drawing) | Risba je vir resnice: iz nje nastane **takeoff (popis materiala)** in iz popisa **ponudba**; količine se ob spremembi risbe posodobijo. |
| [ArcSite — pregled (MakerStack)](https://makerstack.co/reviews/arcsite-review/) | Risba in ponudba sta **en tok**: „drawings auto-generate material takeoffs, so measuring and quoting happen in one pass“; brez prenašanja v drugo orodje. |
| [ArcSite — tlorisi v 6 korakih](https://www.arcsite.com/blog/site-plan-drawing-examples) | Risba mora biti **v merilu** — sicer popis ne velja. Zato se pri nas mere izpeljejo iz dimenzij (preverjenih z metrom) in jih je mogoče popraviti pred prenosom. |

**Vzorec v eni vrstici:** skica/risba → **izpeljane mere** (z virom) → **delavniška risba + razrez**
(isti motor kot v2.0) → **postavke ponudbe** → povezava nazaj na skico, da se ve, od kod so mere.

---

## 2. Kaj se zgodi s klikom

V stranskem stolpcu skice je kartica **„Iz skice naprej“**:

1. **Izpeljane mere** — program prebere risbo:
   | Mera | Od kod (po prednosti) |
   | --- | --- |
   | **dolžina** | največja vodoravna **dimenzija** (preverjena z metrom) → širina risbe → privzeto |
   | **višina** | navpična dimenzija → privzeta višina sistema (ograja 110 cm) |
   | **razmik stebrov** | povprečje razmikov **narisane vrste stebrov** → privzeto |
   Ob vsaki meri piše **vir**, in vse tri je mogoče popraviti pred prenosom.
2. **Material po risbi** — vrstice iz razrezne liste (deske, letve, stebri, vijaki, pritrdilni kompleti, montaža),
   kos/palice/kg in znesek; **monterju brez cen**, pisarni s cenami (pravice v2.8).
3. **Opozorila** — če je razmik stebrov nad mejo (ograja 150 cm, nosilci terase 40 cm, profili 60 cm),
   opozori **preden** nastane napačna risba.
4. **Ustvari delavniško risbo** — nastane načrt v Delavnici (R1), z razrezno listo, maso in odpadkom;
   gumb se spremeni v **Posodobi delavniško risbo** (nova revizija R2, če se mere spremenijo).
5. **Ustvari ponudbo iz razreza** — iz istega popisa nastanejo postavke ponudbe (`PON-2026-xxx`, osnutek),
   povezane z naročilom/stranko, če je skica vezana na naročilo.
6. **Povezava** — v kartici in v seznamu skic sta vidna **„risba #9“** in **„ponudba #22“**; gumb
   **Odpri risbo** pokaže delavniško risbo v oknu, od tam pa naprej v tisk/PDF, razrez CSV ali ponudbo.

**Monter** v tej kartici nima gumbov za risbo/ponudbo (pravice v2.8): vidi mere, material **brez cen** in
gumb **„Oddaj skico v pisarno“**; skica se shrani s statusom *Oddano v pisarno* in povezavami, če jih je
pisarna že ustvarila.

---

## 3. Zakaj so številke prave

* Prenos ne računa ničesar na novo: uporablja **isti model kot Delavnica (v2.0)** — `wsCompute` —
  zato so količine v skici, risbi, razrezu in ponudbi **identične**. Skica in risba se ne moreta razhajati.
* Mere se **nikoli ne ugibajo tiho**: vsaka ima zapisan vir, dvomljive so označene, razmiki nad mejo
  pa so blokirani z opozorilom.
* Skica ostane **povezana** (`drawing_id`, `quote_id`), zato je sledljivo: *ta ponudba je nastala iz te
  risbe, ta risba iz te skice z dne X*.

---

## 4. Preverjeno (29. 11. 2026)

| Preizkus | Rezultat |
| --- | --- |
| Izpeljava mer iz demo skice (12 m, 11 stebrov, dimenziji 1200 × 110) | dolžina **1200 cm** (vir: dimenzija), višina **110 cm** (vir: dimenzija), razmik **120 cm** (vir: razpored stebrov) ✔ |
| Opozorilo pri preširokem razmiku (400 cm) | izpisano pred ustvarjanjem risbe ✔ |
| Ustvari delavniško risbo (prodaja) | načrt **#9**, 1200 × 110 cm, razmik 120 cm, R1 ✔ |
| Ustvari ponudbo iz razreza | **PON-2026-046**, **6 postavk**, 1.998,66 € ✔ |
| Povezava skica → risba → ponudba | `drawing_id = 9`, `quote_id = 22`, v seznamu znački „risba #9“ in „ponudba #22“ ✔ |
| Odpri risbo iz skice | delavniška risba se odpre v oknu ✔ |
| Nova skica 600 cm, 6 stebrov (prodaja) | material **741,01 €** + montaža **270,00 €**, 40 kosov / 22 palic / 205 kg ✔ |
| Monter | vidi mere in popis **brez cen**, gumba za risbo ni, **Oddaj skico v pisarno** → status `oddano` ✔ |
| Monter prek API ustvari risbo | **403** („Za to vlogo ni dovoljenja.“) ✔ |
| Računovodstvo | skice **403** ✔ |
| Brez napak v konzoli med celotnim tokom | ✔ |

---

## 5. Posnetki

| Datoteka | Kaj kaže |
| --- | --- |
| `shots/191-iz-skice-mere-in-material.png` | izpeljane mere z virom + material po risbi + gumb za risbo |
| `shots/192-iz-skice-risba-ustvarjena.png` | po kliku: „Posodobi delavniško risbo“, povezava **risba #13**, ponudba |
| `shots/193-iz-skice-monter-oddaja.png` | monterjev pogled: brez cen, samo **Oddaj skico v pisarno** |
| `shots/194-skica-odpre-risbo.png` | delavniška risba, odprta neposredno iz skice |

---

## 6. Omejitve in naslednji koraki

* Prenos uporabi **eno površino** (eno ograjo/teraso). Za več polj se naredi več skic ali risb.
* Barve in materiali se ne izberejo samodejno: sistem določi monter/pisarna, model pa vzame profile iz
  Delavnice (WPC deska 140, letev 60, steber 68 …).
* Naslednji korak: **prenos iz zajema s terena (v2.9)** po istem gumbu (meritve so že v `payload`),
  nato **e-pošta s ponudbo v prilogi PDF** in **portal za stranko**.
