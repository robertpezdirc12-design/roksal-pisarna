// Zaženite samo proti izolirani bazi z razvojnimi računi.
const assert = require('assert');
const base = process.env.BASE || 'http://127.0.0.1:3000';
async function login(data) {
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify(data) });
  return { status:r.status, body:await r.json() };
}
(async () => {
  const wrong = await login({email:'rok@roksal.si', password:'napačno'});
  const unknown = await login({email:'neobstojeci@example.invalid', password:'napačno'});
  assert.equal(wrong.status,401); assert.deepEqual(unknown,wrong);
  for (const data of [{}, {email:{x:1},password:'x'}, {email:'x',password:{x:1}},
    {email:'x'.repeat(321),password:'x'}, {email:'x',password:'x'.repeat(1025)},
    {email:'x',password:'ž'.repeat(513)}, {email:'x',password:null}]) {
    const result=await login(data); assert.equal(result.status,401); assert.deepEqual(result.body,wrong.body);
  }
  const good=await login({email:'  ROK@ROKSAL.SI ',password:'demo123'});
  assert.equal(good.status,200); assert.ok(good.body.token); assert.equal(good.body.user.email,'rok@roksal.si');
  const r=await fetch(base+'/api/auth/me',{headers:{Authorization:'Bearer '+good.body.token}});assert.equal(r.status,200);
  console.log('✅ Prijava: napačni tipi in preveliki vnosi zavrnjeni; neznan račun in normalna prijava preverjeni.');
})().catch(e=>{console.error(e);process.exit(1)});
