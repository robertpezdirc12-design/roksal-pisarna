# Namizna različica (Windows .exe)

Aplikacija Roksal deluje tudi kot **namizni program za Windows**, brez nameščanja Node.js:
v istem procesu se zažene obstoječi strežnik (`server.js` + SQLite) in se pokaže v oknu (Electron).

```
Roksal.exe
 ├─ Electron 31.7.7 (Chromium + Node)
 ├─ resources/app.asar        ← server.js, db.js, public/ (celotna aplikacija)
 └─ resources/app.asar.unpacked/…/better_sqlite3.node   ← baza SQLite (win32-x64, ABI 125)
```

## Kje so podatki

| Kaj | Pot |
|---|---|
| Baza | `%APPDATA%\Roksal\data\roksal.db` |
| Podpis sej | `%APPDATA%\Roksal\secret.key` (ustvari se ob prvem zagonu) |
| Kopija baze | meni **Datoteka → Varnostna kopija baze …** |

Ob prvem zagonu se baza ustvari in napolni z **demo podatki** (uporabniki `rok@roksal.si / demo123`,
naročila, ponudbe, materiali). Posodobitev programa podatkov ne izbriše — mapa `%APPDATA%\Roksal` ostane.
Za popolnoma svežo bazo izbriši mapo `%APPDATA%\Roksal\data`.

## Prenos in zagon (za uporabnika)

1. Z GitHub izdaje prenesi `Roksal-3.2.0-win-x64-portable.zip`.
2. Razširi (desni klik → *Extract All*) v mapo, npr. `C:\Roksal`.
3. Zaženi **`Roksal.exe`**. Prvi zagon traja nekaj sekund (ustvari se baza).

> Windows bo ob prvem zagonu pokazal opozorilo **SmartScreen** (»Windows protected your PC«), ker
> datoteka ni digitalno podpisana. Klikni *More info* → *Run anyway*. Za poslovno uporabo priporočamo
> podpis s certifikatom (code signing), ki ga je mogoče dodati v `build/win.signExecutable` konfiguracijo.

## Ponovna gradnja (razvijalec)

```bash
cd desktop
npm install --omit=dev            # strežniške odvisnosti
npm install --save-dev electron@31.7.7 electron-builder

# 1) zamenjaj SQLite z binarno datoteko za Windows + Electron (ABI 125)
curl -L -o /tmp/bs3.tgz https://github.com/WiseLibs/better-sqlite3/releases/download/v11.10.0/better-sqlite3-v11.10.0-electron-v125-win32-x64.tar.gz
tar -xzf /tmp/bs3.tgz -C /tmp/bs3 2>/dev/null || (mkdir -p /tmp/bs3 && tar -xzf /tmp/bs3.tgz -C /tmp/bs3)
cp /tmp/bs3/build/Release/better_sqlite3.node node_modules/better-sqlite3/build/Release/better_sqlite3.node

# 2) zgradi mapo (ne potrebuje wine)
npx electron-builder --win --x64 --dir      # → dist/win-unpacked/Roksal.exe

# 3) spakiraj v prenosljivo zip datoteko
cd dist && zip -r ../../Roksal-3.2.0-win-x64-portable.zip win-unpacked
```

Za **enotno .exe** (namestitveni program NSIS) uporabi `npx electron-builder --win nsis` — na Linuxu
potrebuje več pomnilnika in (za ikono v datoteki) `wine`. Če to ni na voljo, ostane prenosljiva mapa:
razširi in zaženi `Roksal.exe`.

## Preverjeno / omejitve

* Paket vsebuje `Roksal.exe` (**PE32+ Windows GUI x86-64**), `resources/app.asar` s celotno aplikacijo in
  `better_sqlite3.node` (**PE32+ Windows DLL x86-64**, Electron ABI 125) — preverjeno z `file` in `asar list`.
* Namizna lupina zažene isti `server.js` kot strežniška različica (isti API, ista baza, iste pravice),
  zato se podatki v .exe in na VPS **ne sinhronizirajo** — vsaka namestitev ima svojo bazo.
* Ikona v datoteki `.exe` je privzeta (Electron), ker je za vdelavo ikone v Windows binarno datoteko
  potreben `wine`; ikona okna in opravilne vrstice je Roksalova.
* Brskalnik za tiskanje/PDF v namizni različici ni potreben — uporabi `Ctrl+P` ali gumba *Natisni / PDF*.
