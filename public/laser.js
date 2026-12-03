/* ─── Roksal · laserski merilnik prek Web Serial (US-4, Iteracija 1) ────────
   Zunanja naprava (USB-CDC, npr. Bosch/Leica v načinu številk) pošlje vrstico
   z merilo; aplikacija jo prevede v cm in zapiše v mero s source=laser.
   Brez naprave ali brez podpore (iOS, Firefox) gumb le sporoči stanje — ročni
   vnos mere ostane popolnoma v funkciji. Web Bluetooth je ločena prihodnja
   zgodba (v tej iteraciji se ne obljublja).                                        */
(function (root) {
  'use strict';
  const state = { port: null, reader: null, status: 'off' };

  function supported() {
    return typeof navigator !== 'undefined' && !!navigator.serial;
  }

  async function release() {
    try { if (state.reader) { await state.reader.cancel().catch(() => {}); } } catch (e) { /* že zaprto */ }
    try { if (state.port && state.port.readable) await state.port.close(); } catch (e) { /* že zaprto */ }
    state.reader = null; state.port = null; state.status = 'off';
  }

  // Prebere eno veljavno številko iz toka (8 s čakanja na aktivno meritev).
  async function readNumber() {
    if (!supported()) {
      return { ok: false, reason: 'Brskalnik ne podpira laserja prek USB (poskusi Chromium/Edge na telefonu ali računalniku) — mero vnesi ročno.' };
    }
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 9600 });
      state.port = port; state.status = 'open';
      const decoder = new TextDecoder();
      const reader = port.readable.getReader();
      state.reader = reader;
      let text = '';
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        const { value, done } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        const lines = text.split(/\r?\n/);
        text = lines.pop() || '';
        for (const line of lines) {
          if (typeof root.MQ === 'undefined' || !root.MQ.laserParse) continue;
          const p = root.MQ.laserParse(line);
          if (p && p.ok) { await release(); return { ok: true, cm: p.cm, raw: p.raw, unit: p.unit }; }
        }
      }
      await release();
      return { ok: false, reason: 'Iz laserja ni prišla veljavna številka — aktiviraj meritev na napravi in poskusi znova.' };
    } catch (e) {
      await release().catch(() => {});
      const msg = String((e && e.message) || e);
      if (/No port selected|cancelled|NotFoundError|user cancel/i.test(msg)) {
        return { ok: false, reason: 'Izbira naprave preklicana — vnesi mero ročno.' };
      }
      return { ok: false, reason: 'Napaka pri povezavi z laserjem: ' + msg };
    }
  }

  // Zapiše rezultat neposredno v izbrano mero; po klicu osveži UI.
  async function readInto(seg, after) {
    const r = await readNumber();
    if (r.ok && seg) {
      seg.cm = r.cm;
      seg.source = 'laser';
      seg.raw = r.raw || '';
      seg.tolMm = 2;
    }
    if (typeof after === 'function') after(r);
    return r;
  }

  root.LaserMeter = {
    supported, readNumber, readInto, release,
    get status() { return state.status; },
  };
})(window);
