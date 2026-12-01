// ── Roksal · generator delavnice v Node ───────────────────────────────────
// `public/workshop.js` je pisan za brskalnik (klasični skript, brez modulov),
// a njegove funkcije so čiste: iz parametrov risbe izračunajo modele, pravila
// in razrez. Za migracijo v kanonični model jih potrebujemo v Node — in ne
// smemo jih prepisati, ker bi s tem nastala druga resnica od tiste, ki jo
// stranka vidi na risbi. Zato skript naložimo v peskovnik in kličemo ISTE
// funkcije, ki jih kliče brskalnik.
//
// Posledica: če se `workshop.js` spremeni, se model spremeni z njim — kar je
// natanko to, kar hočemo (ena resnica, ne dve).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FILE = path.join(__dirname, '..', 'public', 'workshop.js');

function stubEl() {
  return {
    appendChild() {}, addEventListener() {}, removeEventListener() {}, remove() {},
    setAttribute() {}, getAttribute: () => null, querySelector: () => null,
    querySelectorAll: () => [], focus() {}, click() {}, style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    innerHTML: '', textContent: '', value: '', files: [], children: [],
  };
}

let sandbox = null;
function load() {
  if (sandbox) return sandbox;
  const src = fs.readFileSync(FILE, 'utf8');
  const box = {
    console,
    Intl, Date, Math, JSON, Number, String, Boolean, Array, Object, RegExp, Error,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout, clearTimeout, setInterval, clearInterval,
    document: {
      getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
      createElement: () => stubEl(), addEventListener() {}, body: stubEl(),
      documentElement: stubEl(),
    },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { clipboard: { writeText: () => Promise.resolve() } },
    Blob: class Blob { constructor(parts) { this.parts = parts; } },
    URL: { createObjectURL: () => 'blob:', revokeObjectURL() {} },
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }),
  };
  box.window = box;
  box.globalThis = box;
  box.self = box;
  vm.createContext(box);
  vm.runInContext(src, box, { filename: 'public/workshop.js' });
  sandbox = box;
  return box;
}

// `const` na vrhu skripta ni lastnost peskovnika — zato jo preberemo iz konteksta.
// Brez tega bi `wsSys` tiho manjkal in bi fasado/teraso obravnavali kot ograjo
// (test v344 je natanko to ujel: 25 stebrov namesto 0).
function pick(name) {
  const box = load();
  if (typeof box[name] === 'function') return box[name];
  try {
    const v = vm.runInContext(name, box);
    return typeof v === 'function' ? v : null;
  } catch (e) { return null; }
}

// vrednost katerekoli `const` iz skripta (npr. WS_P, WS_W) — za izvoz semen
function value(name) {
  const box = load();
  try { return vm.runInContext(name, box); } catch (e) { return undefined; }
}

// model za risbo: ograja → wsFenceModel, ostalo → wsDeckModel (kot v workshop.js)
function modelFor(drawing) {
  const box = load();
  const d = Object.assign({}, drawing);
  if (Array.isArray(d.segments)) d.segments = d.segments; else {
    try { d.segments = JSON.parse(d.segments || '[]'); } catch (e) { d.segments = []; }
  }
  const wsSys = pick('wsSys');
  const sys = wsSys ? wsSys(d.system || 'ograja') : { kind: 'fence' };
  if (sys.kind === 'fence') return box.wsFenceModel(d);
  return box.wsDeckModel(d, sys);
}

function rulesFor(drawing, model) {
  const wsRules = pick('wsRules');
  return wsRules ? wsRules(drawing, model) : [];
}

module.exports = { modelFor, rulesFor, load, pick, value };
