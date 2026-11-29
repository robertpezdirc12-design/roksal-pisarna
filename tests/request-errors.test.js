const assert = require('assert');
const base = process.env.BASE || 'http://127.0.0.1:3000';
async function send(body) {
  const r = await fetch(base + '/api/auth/login', { method:'POST', headers:{'Content-Type':'application/json'}, body });
  return {status:r.status, data:await r.json()};
}
(async()=>{
  const malformed=await send('{"password":"sensitive-value",');
  assert.equal(malformed.status,400);assert.equal(malformed.data.error,'Neveljaven zapis JSON.');
  assert(!JSON.stringify(malformed.data).includes('sensitive-value'));
  const large=await send(JSON.stringify({email:'x',password:'x'.repeat(15*1024*1024+1)}));
  assert.equal(large.status,413);assert.equal(large.data.error,'Zahtevek je prevelik.');
  const login=await send(JSON.stringify({email:'neobstojeci@example.invalid',password:'x'}));
  assert.equal(login.status,401);
  const health=await fetch(base+'/api/health');assert.equal(health.status,200);assert.equal((await health.json()).ok,true);
  console.log('✅ Napačen JSON: 400; prevelik zahtevek: 413; strežnik nadaljuje z delovanjem.');
})().catch(e=>{console.error(e);process.exit(1)});
