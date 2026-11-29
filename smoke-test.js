// Preverjanje UI-ja v jsdom: prijava → vse strani → obrazci
const { JSDOM } = require('jsdom');
const fs = require('fs');

const BASE = 'http://localhost:3000';

(async () => {
  const dom = new JSDOM(fs.readFileSync('public/index.html', 'utf8'), {
    url: BASE + '/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  window.fetch = (url, opts) => fetch(new URL(url, BASE).toString(), opts);
  window.scrollTo = () => {};
  window.Intl = Intl;
  const errors = [];
  window.addEventListener('error', (e) => errors.push('window.error: ' + e.message));
  const origErr = console.error;

  // naloži vse skripte iz index.html ročno (ker resources: usable ne čaka)
  const html = fs.readFileSync('public/index.html', 'utf8');
  const srcs = [...html.matchAll(/<script src="([^"?]+)(?:\?[^"]*)?"><\/script>/g)].map((m) => m[1]);
  for (const src of srcs) {
    const code = fs.readFileSync('public/' + src, 'utf8');
    const s = window.document.createElement('script');
    s.textContent = code;
    window.document.body.appendChild(s);
  }
  // boot() naredi health-check in šele nato izriše prijavo — počakaj nanjo
  for (let i = 0; i < 40 && !window.document.querySelector('#login-form'); i++) {
    await new Promise((r) => setTimeout(r, 100));
  }

  const $ = (sel) => window.document.querySelector(sel);
  const text = () => window.document.body.textContent.replace(/\s+/g, ' ');

  console.log('1) prijavna stran:', $('#login-form') ? 'OK' : 'FAIL', '| naslov:', $('.auth-card h3')?.textContent);
  $('#email').value = 'rok@roksal.si';
  $('#password').value = 'demo123';
  $('#login-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 1500));

  console.log('2) prijava →', $('#view') ? 'OK' : 'FAIL', '| hash:', window.location.hash);
  console.log('   sidebar povezav:', window.document.querySelectorAll('[data-nav]').length);
  console.log('   statistike:', [...window.document.querySelectorAll('.stat .value')].map((e) => e.textContent.trim()).join(' / '));
  console.log('   prihajajoči termini:', window.document.querySelectorAll('.tl-item').length);
  console.log('   aktivnost:', window.document.querySelectorAll('.feed-item').length);

  for (const route of ['projects', 'clients', 'quotes', 'schedule', 'materials', 'invoices']) {
    window.location.hash = '#/' + route;
    await new Promise((r) => setTimeout(r, 700));
    const rows = window.document.querySelectorAll('table.tbl tbody tr').length;
    const cards = window.document.querySelectorAll('.client-card').length;
    const title = $('#view h2')?.textContent;
    console.log(`3) ${route.padEnd(10)} → h2="${title}" vrstic=${rows} kartic=${cards} prazno=${!!$('#view .empty')}`);
  }

  // obrazec: nov projekt
  window.location.hash = '#/projects';
  await new Promise((r) => setTimeout(r, 600));
  $('#add-projects').click();
  await new Promise((r) => setTimeout(r, 250));
  console.log('4) modal odprt:', !!$('.modal'), '| polj:', window.document.querySelectorAll('.modal .input, .modal select').length);
  console.log('   modal naslov:', $('.modal-head h3')?.textContent);
  window.document.querySelector('.modal [data-close]').click();
  await new Promise((r) => setTimeout(r, 150));

  // obrazec ponudbe z postavkami
  window.location.hash = '#/quotes';
  await new Promise((r) => setTimeout(r, 600));
  $('#add-quotes').click();
  await new Promise((r) => setTimeout(r, 250));
  console.log('5) ponudba: postavk v editorju:', window.document.querySelectorAll('.item-row').length, '| skupaj:', $('#items-total')?.textContent);
  // dodaj postavko in preveri izračun
  $('#add-item').click();
  const rows = window.document.querySelectorAll('.item-row');
  const last = rows[rows.length - 1];
  last.querySelector('[data-k="qty"]').value = '2';
  last.querySelector('[data-k="price"]').value = '50';
  last.querySelector('[data-k="price"]').dispatchEvent(new window.Event('input', { bubbles: true }));
  console.log('   po vnosu 2×50 € → skupaj:', $('#items-total')?.textContent, '| vrstic:', window.document.querySelectorAll('.item-row').length);
  window.document.querySelector('.modal [data-close]').click();
  await new Promise((r) => setTimeout(r, 150));

  // material +/- optimistično
  window.location.hash = '#/materials';
  await new Promise((r) => setTimeout(r, 700));
  const before = window.document.querySelector('tr[data-row] .num b')?.textContent;
  window.document.querySelector('[data-stock="1"]').click();
  await new Promise((r) => setTimeout(r, 60));
  const after = window.document.querySelector('tr[data-row] .num b')?.textContent;
  console.log('6) zaloga +1:', before, '→', after);
  await new Promise((r) => setTimeout(r, 600));

  // globalno iskanje
  $('#global-search').value = 'zupan';
  $('#global-search').dispatchEvent(new window.Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 700));
  console.log('7) iskanje zadetkov:', window.document.querySelectorAll('#search-results .sr-item').length);

  // mobilni meni
  $('#menu-btn').click();
  console.log('8) mobilni meni odprt:', $('#sidebar').classList.contains('open'));

  console.log('\nNapake JS:', errors.length ? errors : 'brez');
  console.log('console.error klici:', origErr === console.error ? 'n/a' : '');
  process.exit(0);
})().catch((e) => { console.error('TEST FAIL:', e); process.exit(1); });
