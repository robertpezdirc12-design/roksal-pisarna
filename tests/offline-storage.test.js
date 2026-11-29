// Izolirani strežnik: ne potrdi offline vnosa pred trajnim zapisom.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
(async () => {
 const browser = await chromium.launch();
 try {
  const ctx = await browser.newContext(); const p = await ctx.newPage(); await p.goto(BASE);
  const result = await p.evaluate(async () => {
   await OQ.clear(); await OQ.add({path:'/old', owner_id:1});
   const original = IDBObjectStore.prototype.add;
   IDBObjectStore.prototype.add = function (...args) { const r = original.apply(this,args); this.transaction.abort(); return r; };
   let error = ''; try { await OQ.add({path:'/new',owner_id:1}); } catch(e) { error=e.message; }
   IDBObjectStore.prototype.add = original;
   return {error,rows:await OQ.all()};
  });
  assert.match(result.error,/ni bilo mogoče shraniti/); assert.deepStrictEqual(result.rows.map(r=>r.path),['/old']);
  await p.reload(); assert.deepStrictEqual(await p.evaluate(async()=> (await OQ.all()).map(r=>r.path)),['/old']);
  await p.fill('#email','igor@roksal.si'); await p.fill('#password','demo123'); await p.click('#login-btn'); await p.waitForSelector('#day-msg-quick');
  await p.route('**/api/**', route => route.abort());
  await p.evaluate(() => { const original=IDBObjectStore.prototype.add; IDBObjectStore.prototype.add=function(...args){const r=original.apply(this,args);this.transaction.abort();return r;}; });
  await p.click('#day-msg-quick'); await p.fill('#fmsg-text','Test ohranitve besedila ob napaki shrambe'); await p.click('#fmsg-send');
  await p.getByText('Vnosa ni bilo mogoče shraniti v telefon.',{exact:false}).waitFor();
  assert.strictEqual(await p.inputValue('#fmsg-text'),'Test ohranitve besedila ob napaki shrambe');
  assert.strictEqual(await p.locator('#fmsg-send').isEnabled(),true);
  await ctx.close();
  const fallback = await browser.newContext();
  await fallback.addInitScript(() => Object.defineProperty(window,'indexedDB',{value:undefined,configurable:true}));
  const q = await fallback.newPage(); await q.goto(BASE);
  await q.evaluate(async()=> { await OQ.clear(); await OQ.add({path:'/old',owner_id:1}); });
  await q.reload();
  const fallbackResult = await q.evaluate(async()=>{
   const original=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){if(key==='roksal.outbox.fallback') throw new DOMException('full','QuotaExceededError');return original.call(this,key,value);};
   let error=''; try{await OQ.add({path:'/new',owner_id:1});}catch(e){error=e.message;}
   Storage.prototype.setItem=original; return {error,rows:await OQ.all()};
  });
  assert.match(fallbackResult.error,/ni bilo mogoče shraniti/);assert.deepStrictEqual(fallbackResult.rows.map(r=>r.path),['/old']);
  await q.reload();assert.deepStrictEqual(await q.evaluate(async()=> (await OQ.all()).map(r=>r.path)),['/old']);
  await fallback.close(); console.log('✅ Offline shramba: preklic transakcije, polna shramba in ponovni zagon.');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
