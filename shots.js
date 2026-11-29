const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
  await page.screenshot({ path: 'shots/01-login.png' });

  await page.fill('#email', 'rok@roksal.si');
  await page.fill('#password', 'demo123');
  await page.click('#login-btn');
  await page.waitForSelector('.stat-grid', { timeout: 8000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'shots/02-dashboard.png', fullPage: true });

  await page.click('[data-nav="projects"]');
  await page.waitForSelector('table.tbl tbody tr');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'shots/03-projects.png', fullPage: true });

  // modal za nov projekt
  await page.click('#add-projects');
  await page.waitForSelector('.modal');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'shots/04-modal.png' });
  await page.keyboard.press('Escape');

  await page.click('[data-nav="clients"]');
  await page.waitForSelector('.client-card');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'shots/05-clients.png', fullPage: true });

  await page.click('[data-nav="quotes"]');
  await page.waitForSelector('table.tbl tbody tr');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'shots/06-quotes.png', fullPage: true });

  // urejevalnik postavk
  await page.click('#add-quotes');
  await page.waitForSelector('.items-editor');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'shots/07-quote-form.png' });
  await page.keyboard.press('Escape');

  await page.click('[data-nav="materials"]');
  await page.waitForSelector('table.tbl tbody tr');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'shots/08-materials.png', fullPage: true });

  await page.click('[data-nav="invoices"]');
  await page.waitForSelector('table.tbl tbody tr');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'shots/09-invoices.png', fullPage: true });

  await page.click('[data-nav="schedule"]');
  await page.waitForSelector('table.tbl tbody tr');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'shots/10-schedule.png', fullPage: true });

  // iskanje
  await page.fill('#global-search', 'ble');
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'shots/11-search.png' });

  // mobilni pogled
  const mob = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await mob.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
  await mob.evaluate(() => localStorage.setItem('roksal_token', ''));
  await mob.fill('#email', 'rok@roksal.si');
  await mob.fill('#password', 'demo123');
  await mob.click('#login-btn');
  await mob.waitForSelector('.stat-grid', { timeout: 8000 });
  await mob.waitForTimeout(600);
  await mob.screenshot({ path: 'shots/12-mobile-dash.png', fullPage: true });
  await mob.click('#menu-btn');
  await mob.waitForTimeout(400);
  await mob.screenshot({ path: 'shots/13-mobile-menu.png' });

  console.log('Napake:', errors.length ? errors : 'brez');
  await browser.close();
})();
