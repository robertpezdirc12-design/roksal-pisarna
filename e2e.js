const { chromium } = require('playwright');

const api = async (path, opts = {}) => {
  const r = await fetch('http://localhost:3000/api' + path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: 'Bearer ' + opts.token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  return r.json();
};

(async () => {
  const login = await api('/auth/login', { method: 'POST', body: { email: 'rok@roksal.si', password: 'demo123' } });
  const token = login.token;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('http://localhost:3000/');
  await page.fill('#email', 'rok@roksal.si');
  await page.fill('#password', 'demo123');
  await page.click('#login-btn');
  await page.waitForSelector('.stat-grid');

  // ── ustvari projekt prek obrazca
  await page.click('[data-nav="projects"]');
  await page.waitForSelector('table.tbl tbody tr');
  await page.click('#add-projects');
  await page.waitForSelector('.modal');
  await page.fill('[name="title"]', 'E2E test – ograja Vič');
  await page.selectOption('[name="client_id"]', { label: 'Maja Šinkovec' });
  await page.selectOption('[name="status"]', 'dobava');
  await page.fill('[name="address"]', 'Vič 12, Kranj');
  await page.fill('[name="budget"]', '3450');
  await page.click('#save-btn');
  await page.waitForTimeout(900);
  const created = await page.locator('table.tbl tbody tr', { hasText: 'E2E test – ograja Vič' }).count();
  const toastText = await page.locator('.toast').first().textContent().catch(() => '');
  console.log('1) ustvari projekt prek UI → vrstica:', created === 1, '| toast:', toastText.trim());
  const fromApi = (await api('/projects', { token })).find((p) => p.title === 'E2E test – ograja Vič');
  console.log('   shranjeno v bazo:', !!fromApi, '| stranka:', fromApi?.client_name, '| €:', fromApi?.budget);

  // ── uredi
  const row = page.locator('table.tbl tbody tr', { hasText: 'E2E test – ograja Vič' });
  await row.locator('[data-edit]').click();
  await page.waitForSelector('.modal');
  await page.fill('[name="budget"]', '3990');
  await page.click('#save-btn');
  await page.waitForTimeout(900);
  const afterEdit = (await api('/projects', { token })).find((p) => p.id === fromApi.id);
  console.log('2) uredi prek UI → nova vrednost v bazi:', afterEdit.budget);

  // ── iskanje/filter
  await page.fill('#list-q', 'E2E');
  await page.waitForTimeout(250);
  console.log('3) iskanje v tabeli → vrstic:', await page.locator('table.tbl tbody tr').count());
  await page.fill('#list-q', '');
  await page.waitForTimeout(200);

  // ── izbriši (optimistično)
  await page.locator('table.tbl tbody tr', { hasText: 'E2E test – ograja Vič' }).locator('[data-del]').click();
  await page.waitForSelector('.modal [data-confirm]');
  await page.click('[data-confirm]');
  await page.waitForTimeout(900);
  const stillThere = await page.locator('table.tbl tbody tr', { hasText: 'E2E test – ograja Vič' }).count();
  const inApi = (await api('/projects', { token })).some((p) => p.id === fromApi.id);
  console.log('4) izbriši prek UI → v vmesniku:', stillThere === 0, '| v bazi:', !inApi);

  // ── ponudba z postavkami
  await page.click('[data-nav="quotes"]');
  await page.waitForSelector('table.tbl tbody tr');
  await page.click('#add-quotes');
  await page.waitForSelector('.items-editor');
  await page.fill('[name="number"]', 'PON-E2E-001');
  await page.selectOption('[name="status"]', 'poslano');
  await page.fill('.item-row [data-k="desc"]', 'WPC ograja hrast');
  await page.fill('.item-row [data-k="qty"]', '10');
  await page.fill('.item-row [data-k="price"]', '189');
  await page.dispatchEvent('.item-row [data-k="price"]', 'input');
  const total = await page.textContent('#items-total');
  await page.click('#save-btn');
  await page.waitForTimeout(1000);
  const q = (await api('/quotes', { token })).find((x) => x.number === 'PON-E2E-001');
  console.log('5) ponudba prek UI → skupaj v obrazcu:', total.trim(), '| v bazi:', q?.total, '€ | postavk:', q?.items.length);

  // ── plačilo računa (optimistično)
  await page.click('[data-nav="invoices"]');
  await page.waitForSelector('table.tbl tbody tr');
  const unpaid = page.locator('tr[data-row]').filter({ has: page.locator('[data-pay]') }).first();
  const rowId = await unpaid.getAttribute('data-row');
  const unpaidNo = ((await unpaid.locator('td').first().textContent()).match(/RAČ-\d{4}-\d{3}/) || [''])[0].trim();
  await unpaid.locator('[data-pay]').click();
  await page.waitForTimeout(120);
  const badgeNow = await page.locator(`tr[data-row="${rowId}"]`).locator('.badge').first().textContent();
  await page.waitForTimeout(800);
  console.log('6) plačilo računa', unpaidNo, '→ takoj v UI:', badgeNow.trim(), '| v bazi:',
    (await api('/invoices', { token })).find((i) => i.number === unpaidNo)?.status);

  // ── zaloga (optimistično)
  await page.click('[data-nav="materials"]');
  await page.waitForSelector('table.tbl tbody tr');
  const snap = async () => Object.fromEntries((await api('/materials', { token })).map((m) => [m.sku, m.stock]));
  const beforeMap = await snap();
  const firstStock = page.locator('tr[data-row]').first();
  const before = (await firstStock.locator('.num b').textContent()).trim();
  await firstStock.locator('[data-stock="1"]').click();
  await page.waitForTimeout(60);
  const optimistic = (await firstStock.locator('.num b').textContent()).trim();
  await page.waitForTimeout(900);
  const afterMap = await snap();
  const changed = Object.keys(afterMap).filter((k) => afterMap[k] !== beforeMap[k]).map((k) => `${k}: ${beforeMap[k]} → ${afterMap[k]}`);
  console.log('7) zaloga:', before, '→ takoj v UI:', optimistic, '| v bazi:', changed.join(', ') || 'brez spremembe');

  // ── pospravi testne zapise
  if (q) await api('/quotes/' + q.id, { method: 'DELETE', token });

  console.log('\nNapake JS:', errors.length ? errors : 'brez');
  await browser.close();
})();
