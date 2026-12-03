// Zgradi samostojno HTML različico: CSS + JS + vgrajeno demo zaledje v eni datoteki.
const fs = require('fs');
const path = require('path');

const root = __dirname;
const readRaw = (f) => fs.readFileSync(path.join(root, 'public', f), 'utf8');
// Vgradnja v <script>: zaporedja, ki bi lahko predčasno zaključila blok, zapišemo pobegnjeno.
const read = (f) => readRaw(f)
  .replace(/<\/(script|style)/gi, '<\\/$1')
  .replace(/<!--/g, '<\\!--');

const css = read('styles.css');
const localApi = read('local-api.js');
const qrjs = read('vendor-qr.js');
const qjs = read('measure-quality.js');
const measurejs = read('measure.js');
const laserjs = read('laser.js');
const fieldpack = read('fieldpack.js');
const workshop = read('workshop.js');
const tehnikajs = read('tehnika.js');
const soma = read('soma.js');
const cadtools = read('cadtools.js');
const paketjs = read('paket.js');
const quote3d = read('quote3d.js');
const settingsdefs = read('settings-defs.js');
const settingsjs = read('settings.js');
const appjs = read('app.js');
const notifyjs = read('notify.js');
const marginsjs = read('margins.js');
const ordersjs = read('orders.js');
const accountingjs = read('accounting.js');
const capturejs = read('capture.js');
const sketchjs = read('sketch.js');
const monterjs = read('monter.js');
const formsjs = read('forms.js');
const montazajs = read('montaza.js');
const garancijajs = read('garancija.js');
const vracilajs = read('vracila.js');
const garancijejs = read('garancije.js');
const obvestilajs = read('obvestila.js');
const dayjs = read('day.js');
const offlineq = read('offline-queue.js');
const offrules = read('offline-rules.js');
const evphoto = read('evidence-photo.js');
const fieldchecks = read('field-checks.js');
const fascards = read('fastener-cards.js');
const catalogaudit = read('catalog-audit.js');
const reserveplan = read('reserve-plan.js');

const html = `<!DOCTYPE html>
<html lang="sl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Roksal · Balkonske ograje WPC, Kranj (samostojna različica)</title>
<style>
${css}
</style>
</head>
<body>
  <div id="root"></div>
  <div id="modal-root"></div>
  <div class="toasts" id="toasts"></div>
  <script>
${localApi}
  </script>
  <script>
${qrjs}
  </script>
  <script>
${qjs}
${measurejs}
${laserjs}
  </script>
  <script>
${fieldpack}
  </script>
  <script>
${workshop}
  </script>
  <script>
${tehnikajs}
${soma}
  </script>
  <script>
${cadtools}
  </script>
  <script>
${paketjs}
  </script>
  <script>
${quote3d}
  </script>
  <script>
${settingsdefs}
${settingsjs}
${appjs}
  </script>
  <script>
${notifyjs}
${marginsjs}
${ordersjs}
${accountingjs}
${evphoto}
${fieldchecks}
${catalogaudit}
${reserveplan}
${capturejs}
${sketchjs}
${fascards}
${monterjs}
${formsjs}
${montazajs}
${garancijajs}
${vracilajs}
${garancijejs}
${obvestilajs}
  </script>
  <script>
${offrules}
${offlineq}
${dayjs}
  </script>
</body>
</html>
`;

const outDir = path.join(root, 'standalone');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'Roksal-demo.html'), html);
console.log('✓ standalone/Roksal-demo.html (' + Math.round(html.length / 1024) + ' kB)');
