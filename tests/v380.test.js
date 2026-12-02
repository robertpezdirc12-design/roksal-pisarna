// v3.80: SOMA ni več samo pogled — v pisarni so zavihki z vsemi funkcijami, ki
// jih brskalnik zmore: Model (3D + mere + prerezi), Preveri (kot `soma inspect`),
// Kosovnica, Risbe (trije pogledi z merami), Izvozi (DXF/STL/3MF/SVG/model.py/
// parts.csv/paket) in Agent (navodilo + kaj teče kje). STEP ostane namizni SOMA.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

function unzip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert(eocd >= 0, 'zip ima EOCD');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.slice(off + 46, off + 46 + nameLen).toString('utf8');
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const size = buf.readUInt32LE(off + 20);
    const start = localOff + 30 + lNameLen + lExtraLen;
    out[name] = buf.slice(start, start + size).toString('utf8');
    off += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1500, height: 1000 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

    // prenos vedno počakamo V ISTEM koraku kot klik (sicer se zgodi pred poslušalcem)
    const withDl = async (selector) => {
      const [d] = await Promise.all([
        page.waitForEvent('download', { timeout: 20000 }),
        page.click(selector),
      ]);
      return d;
    };
    const readDl = async (d) => fs.readFileSync(await d.path());

    await page.goto(BASE);
    await page.fill('#email', 'rok@roksal.si');
    await page.fill('#password', 'demo123');
    await page.click('#login-btn');
    await page.waitForSelector('#sidebar');
    await page.click('[data-nav="soma"]');
    await page.waitForSelector('#soma-canvas');
    await page.waitForTimeout(800);
    await page.selectOption('#soma-ws-drawing', '1');
    await page.waitForTimeout(700);

    // ── 1. zavihki ───────────────────────────────────────────────────────
    const tabs = await page.locator('.soma-tab').allInnerTexts();
    assert.deepEqual(tabs.map((t) => t.trim()), ['Model', 'Preveri', 'Kosovnica', 'Risbe', 'Izvozi', 'Agent'], 'zavihki: ' + tabs.join(','));
    assert(await page.locator('.soma-panel[data-panel="model"]').isVisible(), 'Model je privzeto odprt');
    assert(await page.locator('#soma-canvas').isVisible(), '3D pogled je v zavihku Model');
    console.log('  zavihki: ' + tabs.map((t) => t.trim()).join(' · '));

    // ── 2. Preveri (kot `soma inspect`) ──────────────────────────────────
    await page.click('.soma-tab[data-tab="inspect"]');
    await page.waitForTimeout(500);
    const insp = await page.locator('#soma-inspect').innerText();
    assert(/\d+ \/ \d+ preverjanj velja/.test(insp), 'povzetek preverjanj: ' + insp.slice(0, 80));
    assert(/Dolžina sestava/.test(insp) && /Višina sestava/.test(insp), 'preveri gabarite');
    assert(/Izkoristek materiala/.test(insp) && /Pravila izračuna/.test(insp), 'preveri izkoristek in pravila');
    assert(/Izmerjene mere/.test(insp), 'opozori na neizmerjene mere');
    const checks = await page.locator('#soma-inspect tbody tr').count();
    assert(checks >= 6, 'preverjanj je vsaj 6: ' + checks);
    console.log('  preveri: ' + checks + ' preverjanj · ' + insp.split('\n')[0].slice(0, 40));

    // ── 3. Kosovnica ─────────────────────────────────────────────────────
    await page.click('.soma-tab[data-tab="bom"]');
    await page.waitForTimeout(400);
    const bomRows = await page.locator('#soma-ws-bom tbody tr').count();
    assert(bomRows > 0, 'kosovnica ima vrstice: ' + bomRows);
    const csv = (await readDl(await withDl('#soma-ws-csv'))).toString('utf8');
    assert(/^profil;kod;dolzina_mm;kos/m.test(csv), 'parts.csv ima glavo');
    assert(csv.split('\n').length > 2, 'parts.csv ima kose');
    console.log('  kosovnica: ' + bomRows + ' postavk · parts.csv ' + (csv.split('\n').length - 1) + ' vrstic');

    // ── 4. Risbe: trije pogledi z merami ─────────────────────────────────
    await page.click('.soma-tab[data-tab="draw"]');
    await page.waitForTimeout(600);
    assert.equal(await page.locator('#soma-draw svg').count(), 1, 'risba je SVG');
    const svgInline = await page.locator('#soma-draw').innerHTML();
    assert((svgInline.match(/<g>/g) || []).length === 3, 'trije pogledi: ' + (svgInline.match(/<g>/g) || []).length);
    assert(/Nariv/.test(svgInline) && /Tloris/.test(svgInline) && /Stran/.test(svgInline), 'pogledi so poimenovani');
    const dims = (svgInline.match(/(\d+) mm/g) || []).map((x) => Number(x.split(' ')[0]));
    assert(dims.length >= 6, 'vsak pogled ima obe meri v mm: ' + dims.join(','));
    assert(dims.every((v) => v >= 40 && v < 20000), 'mere so v mm in v obsegu načrta: ' + dims.join(','));
    assert(dims[0] >= 18000 && dims[0] <= 18150, 'dolžina sestava je ~18 m: ' + dims[0]);
    const svgFile = (await readDl(await withDl('#soma-ws-svg'))).toString('utf8');
    assert(/^<svg/.test(svgFile) && /viewBox/.test(svgFile), 'SVG datoteka je veljavna oblika');
    console.log('  risbe: 3 pogledi · SVG ' + Math.round(svgFile.length / 1024) + ' kB');

    // ── 5. Izvozi ────────────────────────────────────────────────────────
    await page.click('.soma-tab[data-tab="export"]');
    await page.waitForTimeout(400);
    const expCount = await page.locator('[data-exp]').count();
    assert.equal(expCount, 7, 'izvozov je 7: ' + expCount);
    const expText = await page.locator('#soma-export').innerText();
    assert(/STEP/.test(expText) && /CadQuery/.test(expText), 'pove, da STEP izdela namizna SOMA');

    const m3 = await readDl(await withDl('[data-exp="3mf"]'));
    const files = unzip(m3);
    assert(files['[Content_Types].xml'], '3MF ima [Content_Types].xml');
    assert(files['_rels/.rels'], '3MF ima rels');
    const model = files['3D/3dmodel.model'];
    assert(model && /<vertices>/.test(model) && /<triangles>/.test(model), '3MF ima mrežo');
    const vcount = (model.match(/<vertex /g) || []).length;
    const tcount = (model.match(/<triangle /g) || []).length;
    assert(vcount > 100 && tcount > 100, 'mreža ni prazna: ' + vcount + ' točk, ' + tcount + ' trikotnikov');
    assert(/unit="millimeter"/.test(model), '3MF je v milimetrih');
    console.log('  3MF: ' + vcount + ' točk · ' + tcount + ' trikotnikov · ' + Math.round(m3.length / 1024) + ' kB');

    const py = (await readDl(await withDl('[data-exp="py"]'))).toString('utf8');
    assert(/^# Roksal → SOMA/m.test(py), 'model.py ima uvod');
    assert(/import cadquery as cq/.test(py), 'model.py je CadQuery');
    assert(/POST_W = 68/.test(py) && /BOARD_W = 150/.test(py), 'model.py ima prereze iz knjižnice: ' + (py.match(/POST_W = \d+/) || [''])[0]);
    assert(/def build\(\)/.test(py) && /soma export --format step/.test(py), 'model.py ima build in navodilo');
    console.log('  model.py: ' + py.split('\n').length + ' vrstic · CadQuery');

    const stl = await readDl(await withDl('[data-exp="stl"]'));
    assert.equal(stl.length, 84 + stl.readUInt32LE(80) * 50, 'STL je binarni in cel');

    const dxf = (await readDl(await withDl('[data-exp="dxf"]'))).toString('utf8');
    assert(/AC1009/.test(dxf) && /\r\nEOF\r\n$/.test(dxf), 'DXF je R12 in zaključen');

    // ── 6. Agent ─────────────────────────────────────────────────────────
    await page.click('.soma-tab[data-tab="agent"]');
    await page.waitForTimeout(400);
    const prompt = await page.locator('#soma-agent').inputValue();
    assert(/izdelaj model/.test(prompt), 'navodilo opisuje nalogo');
    assert(/steber 68×68/.test(prompt), 'navodilo vsebuje prereze: ' + prompt.slice(0, 100));
    assert(/Ne spreminjaj količin ali razreza/.test(prompt), 'navodilo varuje razrez');
    const note = await page.locator('.soma-panel[data-panel="agent"]').innerText();
    assert(/B-rep jedro/.test(note) && /CAD|CadQuery/.test(note), 'pove, kaj teče v pisarni in kaj v namizni SOMA');
    console.log('  agent: navodilo ' + prompt.length + ' znakov');

    // ── 7. model nazaj in obstoječe strani ───────────────────────────────
    await page.click('.soma-tab[data-tab="model"]');
    await page.waitForTimeout(900);
    assert(await page.locator('#soma-canvas').isVisible(), 'vrnitev na 3D');
    assert.equal(await page.locator('[data-grp]').count(), 4, 'sestav je še tu');
    await page.evaluate(() => { location.hash = '#/workshop'; });
    await page.waitForSelector('#ws-list');
    assert(/Delavnica/.test(await page.locator('#view').innerText()), 'Delavnica dela');
    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join('; '));
    console.log('✅ v3.80: zavihki Model · Preveri · Kosovnica · Risbe · Izvozi · Agent — vse teče v Roksalu, STEP ostane namizni SOMA.');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
