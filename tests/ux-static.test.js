// Iteracija 4 · terenski UX (dotik, dostopnost, jasnost) — statični pregled datotek.
// Preveri, da so v CSS/HTML/JS res prisotna pravila in atributi iz UX naloge,
// brez zagona brskalnika. Zagon: node tests/ux-static.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const css = read('public/styles.css');
const html = read('public/index.html');
const app = read('public/app.js');
const sw = read('public/sw.js');
const pkg = JSON.parse(read('package.json'));

// 1) CSS: dotik, fokus, gibanje, varni robovi, drsenje modalov
const cssChecks = [
  ['focus-visible', 'vidna sled fokusa za tipkovnico/bralnik'],
  ['prefers-reduced-motion', 'zmanjšano gibanje za uporabnike s sistemsko nastavitvijo'],
  ['overscroll-behavior: contain', 'modale ne povlečejo ozadja'],
  ['pointer: coarse', 'večji cilji na zaslonu na dotik (rokavice)'],
  ['safe-area-inset-bottom', 'varni rob telefona za toast in offline pas'],
  ['touch-action: manipulation', 'brez zakasnitve dvojnega povečanja ob pritisku'],
];
for (const [needle, desc] of cssChecks) {
  assert.ok(css.includes(needle), `CSS manjka: ${needle} (${desc})`);
}
assert.ok(!/transition:\s*all/.test(css), 'CSS ne sme uporabljati transition: all (nepredvidljive animacije)');
console.log('  ✔ CSS: fokus, dotik, varni robovi, zmanjšano gibanje, brez transition: all');

// 2) HTML: obvestila za bralnik zaslona, prost zoom, osvežena različica sloga
assert.ok(/id="toasts"[^>]*aria-live="polite"/.test(html), '#toasts mora imeti aria-live="polite"');
assert.ok(html.includes('role="status"'), 'obvestila imajo role="status"');
assert.ok(!/user-scalable=no/.test(html), 'zoom ne sme biti onemogočen (dostopnost)');
assert.ok(html.includes('styles.css?v=43'), 'cache različica slogov je osvežena');
console.log('  ✔ HTML: toast je aria-live, zoom prost, slog v43');

// 3) JS: decimalna tipkovnica za mere, offline pas je statusna regija, različica
assert.ok(app.includes("setAttribute('inputmode', 'decimal')"), 'številčna polja dobijo inputmode=decimal');
assert.ok(app.includes('id="offline-bar" class="offline-bar hidden" role="status" aria-live="polite"'), 'offline pas je statusna regija');
assert.ok(app.includes("const APP_VERSION = 'v3.97.0'"), 'APP_VERSION je v3.97.0');
console.log('  ✔ JS: decimalna tipkovnica mer, status offline pasu, APP_VERSION v3.97.0');

// 4) Različice predpomnilnika in paketa
assert.ok(sw.includes("const CACHE = 'roksal-v3.97.0'"), 'service worker cache je v3.97.0');
assert.strictEqual(pkg.version, '3.97.0', 'package.json različica je 3.97.0');
console.log('  ✔ SW cache in package.json: 3.97.0');

// 5) Terenski moduli ostanejo brez računovodskih cen (UX ne sme vnesti cen v monter zaslon)
const monter = read('public/monter.js');
const capture = read('public/capture.js');
const measure = read('public/measure.js');
for (const [name, src] of [['monter.js', monter], ['capture.js', capture], ['measure.js', measure]]) {
  assert.ok(!/\b(cen[aeiou]|ddv|marža|avans|znesek)\b/i.test(src), `${name} ne sme vsebovati računovodskih pojmov (cena/DDV/marža/avans)`);
}
console.log('  ✔ terenski moduli (monter/capture/measure) ostajajo brez cen in DDV');

console.log('OK: UX statični pregled je zelen.');
