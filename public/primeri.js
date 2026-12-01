/* Samodejno ustvarjeno — ne urejaj ročno.
   Vir: node scripts/primeri.js (model v Delavnici, demo načrti).
   Preveri: node tests/primeri.test.js  */
window.ROKSAL_PRIMERI = {
  "version": "v3.51.0",
  "source": "demo načrti v aplikaciji · izračun wsCompute",
  "note": "Številke so izračunane v aplikaciji iz demo načrtov; ob vsaki izdaji jih test primerja z modelom.",
  "cases": [
    {
      "id": "terasa-34",
      "title": "Terasa 34 m² – Zupan",
      "system": "Terasa",
      "dimens": "24,0 m² · deska 150 mm",
      "lead": {
        "value": "82 → 68",
        "unit": "palic",
        "label": "s polico odrezkov namesto novih palic"
      },
      "facts": [
        [
          "Površina",
          "24,0 m²"
        ],
        [
          "Izkoristek",
          "80,0 %"
        ],
        [
          "Uporabni ostanki",
          "50,0 m v 50 kosih"
        ],
        [
          "Masa in material",
          "814 kg · 2.845,42 €"
        ]
      ],
      "profiles": [
        {
          "code": "D150",
          "name": "Deska WoodCore 150×25",
          "pieces": 50,
          "bars": 50,
          "used": "150,0",
          "yieldPct": 75,
          "remnant": "50,0 m / 50",
          "fromShelf": "—"
        },
        {
          "code": "P40",
          "name": "Podložna letev 40×30 (2200 mm)",
          "pieces": 32,
          "bars": 18,
          "used": "64,0",
          "yieldPct": 94.7,
          "remnant": "0,0 m / 0",
          "fromShelf": "28,0 m (14 odrezkov)"
        }
      ],
      "learn": [
        "Terasa se reže iz 68 palic namesto 82 — 14 palic prihranijo odrezki s police (14 odrezkov, 28,0 m).",
        "D150: 50 desk po 3 000 mm iz 50 palic po 4 000 mm — na vsaki palici ostane 1 m, skupaj 50,0 v 50 kosih, ki gredo nazaj na polico.",
        "P40: 32 podložnih letvic po 2 000 mm iz 18 palic in 14 odrezkov s police — izkoristek 94,7 %.",
        "Izkoristek celote je 80,0 %: 18,7 % ostane kot uporabni ostanki (≥ 400 mm), v odpadek pade 1,5 %.",
        "Material 2.845,42 € za 24,0 m² = 118,56 €/m² — brez montaže."
      ],
      "workshop": [
        "Razrezna lista z rezom 3,2 mm in kodami kosov K-01 …",
        "Etikete s QR kodo za vsako dolžino deske",
        "Excel s formulami, če kupec želi svojo tabelo"
      ]
    },
    {
      "id": "ograja-18",
      "title": "Ograja 18 m – Hočevar",
      "system": "Ograja",
      "dimens": "18,00 m · 130 cm · steber 120 cm",
      "lead": {
        "value": "53 → 49",
        "unit": "palic",
        "label": "s polico odrezkov namesto novih palic"
      },
      "facts": [
        [
          "Dolžina",
          "18,00 m"
        ],
        [
          "Izkoristek",
          "87,1 %"
        ],
        [
          "Uporabni ostanki",
          "22,5 m v 41 kosih"
        ],
        [
          "Masa in material",
          "733 kg · 2.526,20 €"
        ]
      ],
      "profiles": [
        {
          "code": "D150",
          "name": "Deska WoodCore 150×25",
          "pieces": 105,
          "bars": 31,
          "used": "118,9",
          "yieldPct": 86.4,
          "remnant": "18,5 m / 31",
          "fromShelf": "13,6 m (12 odrezkov)"
        },
        {
          "code": "Z45",
          "name": "Zaključna letev 45×55",
          "pieces": 10,
          "bars": 10,
          "used": "36,0",
          "yieldPct": 90,
          "remnant": "4,0 m / 10",
          "fromShelf": "—"
        },
        {
          "code": "S68",
          "name": "Alu steber 68×68 (barvan)",
          "pieces": 16,
          "bars": 8,
          "used": "20,8",
          "yieldPct": 86.7,
          "remnant": "0,0 m / 0",
          "fromShelf": "—"
        }
      ],
      "learn": [
        "18,00 m ograje se reže iz 49 palic; brez odrezkov s police bi jih bilo 53 (12 odrezkov, 13,6 m).",
        "Deske D150: 105 kosov iz 31 palic — izkoristek 86,4 %, 18,5 m ostankov gre naprej v razrez.",
        "Letev Z45: 10 kosov po 3 600 mm — vsak kos je krajši od palice, zato spojev ni; spoj bi bil potreben šele pri daljši ograji.",
        "Izkoristek celote je 87,1 %: 11,2 % ostane kot uporabni ostanki (≥ 400 mm), v odpadek pade 1,7 %.",
        "Masa 733 kg in 2.526,20 € materiala: pri 18,00 m je to 140,34 €/m brez montaže."
      ],
      "workshop": [
        "Razrezna lista po profilih (deska, letev, steber) z izkoristkom na profil",
        "Detajl pritrditve A in razpored stebrov na risbi A4",
        "Spoji S1–S4 narisani, če se dolžina podaljša čez palico"
      ]
    }
  ]
};
