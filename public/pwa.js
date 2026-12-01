// PWA (v3.43): registracija service workerja + pas »Na voljo je nova različica«.
//
// Namen: monter ima ikono na zaslonu, aplikacija pa se ne more »zatakniti« na stari
// različici, ne da bi to kdo opazil. Nova različica NIKOLI ne zamenja stare sama —
// pokaže se pas, človek pritisne »Osveži« (ali »Pozneje« in nadaljuje z delom).
(function () {
  if (typeof window === 'undefined') return;
  if (!('serviceWorker' in navigator)) return;
  // file:// (samostojna različica) in predogledi brez omrežja service workerja ne poznajo
  if (!/^https?:$/.test(location.protocol)) return;

  var bar = null;
  var reloading = false;

  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt) n.textContent = txt;
    return n;
  }

  function hideUpdate() {
    if (bar) { bar.remove(); bar = null; }
  }

  // Pas je mogoče prikazati tudi ročno (npr. iz konzole pri preizkusu) — zato je na window.
  function showUpdate(hint) {
    if (bar || reloading) return bar;
    bar = el('div', 'pwa-bar');
    bar.id = 'pwa-bar';
    bar.setAttribute('role', 'status');
    var icon = el('div', 'pwa-bar-ic');
    icon.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>';
    var txt = el('div', 'pwa-bar-t');
    txt.innerHTML = '<b>Na voljo je nova različica</b><span></span>';
    txt.querySelector('span').textContent = hint || 'Osveži, ko končaš s tem korakom — ničesar ne izgubiš.';
    var later = el('button', 'btn btn-ghost', 'Pozneje');
    later.type = 'button';
    later.addEventListener('click', hideUpdate);
    var go = el('button', 'btn btn-primary', 'Osveži');
    go.type = 'button';
    go.addEventListener('click', function () {
      if (reloading) return;
      reloading = true;
      go.disabled = true;
      go.textContent = 'Osvežujem …';
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (reg && reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        else location.reload();
      }).catch(function () { location.reload(); });
    });
    bar.appendChild(icon);
    bar.appendChild(txt);
    bar.appendChild(later);
    bar.appendChild(go);
    document.body.appendChild(bar);
    return bar;
  }

  window.pwaShowUpdate = showUpdate;
  window.pwaHideUpdate = hideUpdate;

  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (reloading) location.reload();
  });

  function watch(reg) {
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate();
    reg.addEventListener('updatefound', function () {
      var nw = reg.installing;
      if (!nw) return;
      nw.addEventListener('statechange', function () {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdate();
      });
    });
  }

  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js', { scope: './' }).then(function (reg) {
      watch(reg);
      // preverjanje ob vrnitvi na stran (telefon pogosto oživi iz ozadja)
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') reg.update().catch(function () {});
      });
    }).catch(function () {
      // brez service workerja aplikacija dela naprej — samo ikone na zaslonu ne bo
    });
  });
})();
