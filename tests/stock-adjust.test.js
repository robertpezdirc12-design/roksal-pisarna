// Testiranje izključno na izolirani demo bazi.
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
async function call(path, token, method='GET', body) {
  const res = await fetch(BASE + '/api' + path, {method, headers:{'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {})}, ...(body ? {body:JSON.stringify(body)} : {})});
  return {status:res.status, data:await res.json()};
}
(async () => {
  const token = (await call('/auth/login', null, 'POST', {email:'rok@roksal.si', password:'demo123'})).data.token;
  assert(token);
  const item = (await call('/materials', token)).data.find(m => Number(m.stock) > 1);
  assert(item);
  const path = `/materials/${item.id}`;
  const key = 'stock_test_' + Date.now() + '_' + Math.random().toString(36).slice(2);
  const a = {delta:1, request_key:key};
  const concurrent = await Promise.all(Array.from({length:8}, () => call(path+'/adjust',token,'POST',a)));
  assert(concurrent.every(x => x.status === 200), JSON.stringify(concurrent));
  assert(concurrent.every(x => Number(x.data.stock) === Number(item.stock)+1));
  assert.equal(Number((await call(path,token)).data.stock),Number(item.stock)+1);
  assert.equal((await call(path+'/adjust',token,'POST',{...a,delta:2})).status,409);
  assert.equal((await call(path+'/adjust',token,'POST',{delta:-99999999,request_key:key+'negative'})).status,409);
  assert.equal((await call(path+'/adjust',token,'POST',{delta:1})).status,400);
  assert.equal((await call(path,token,'PUT',{stock:item.stock})).status,409);
  assert.equal((await call(path,token,'PUT',{name:item.name})).status,200);
  assert.equal(Number((await call(path,token)).data.stock),Number(item.stock)+1);
  assert.equal((await call(path+'/adjust',token,'POST',{delta:-1,request_key:key+'cleanup'})).status,200);
  console.log('✅ Popravki zaloge: sočasnost, idempotentnost, negativna zaloga in urejanje.');
})().catch(e=>{console.error(e);process.exitCode=1});
