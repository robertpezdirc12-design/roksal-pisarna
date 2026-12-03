/* ─── Roksal · pravila čakalne vrste brez signala (Iteracija 2, B08) ─────────
   Kaj gre v telefon, ko ni povezave; oznaka vrste in ključ za preprečevanje
   dvojnih vnosov. Brez DOM-a, da se pravila testirajo v Node.js.               */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OQR = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const RULES = [
    { test: (p, m) => m === 'POST' && p === '/field_messages', kind: 'sporocilo', label: 'Sporočilo s terena' },
    { test: (p, m) => p === '/field_reports', kind: 'evidenca', label: 'Evidenca montaže' },
    { test: (p, m) => m === 'PUT' && /^\/field_reports\/\d+$/.test(p), kind: 'evidenca', label: 'Posodobitev evidence' },
    { test: (p, m) => m === 'POST' && p === '/measurements', kind: 'zajem', label: 'Zajem ali izmera s terena' },
  ];

  function ruleFor(path, method) {
    return RULES.find((r) => r.test(path, method)) || null;
  }
  function canQueue(path, method) {
    if (!path || method === 'GET' || method === 'DELETE') return false;
    if (path.startsWith('/auth/')) return false;
    return !!ruleFor(path, method);
  }

  // enak ključ ponovnega klika ne sme ustvariti druge vrste v vrsti
  function clientKey(prefix) {
    return (prefix || 'r') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function queueLabel(body, rule) {
    if (!rule) return 'Vnos s terena';
    if (rule.kind === 'zajem' && body && body.title) return 'Zajem: ' + String(body.title).slice(0, 60);
    return rule.label;
  }

  const KIND_LABEL = {
    sporocilo: 'sporočilo',
    evidenca: 'evidenca montaže',
    zajem: 'zajem / izmera',
  };

  return { RULES, canQueue, ruleFor, clientKey, queueLabel, KIND_LABEL };
});
