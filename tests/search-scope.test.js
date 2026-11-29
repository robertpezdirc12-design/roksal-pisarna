// Samo izolirana demo baza: testira obseg iskanja in omejitev pred LIMIT.
const assert = require('assert');
const { randomBytes } = require('crypto');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
async function call(path, token, method='GET', body) {
  const r = await fetch(BASE+'/api'+path, {method, headers:{'Content-Type':'application/json', ...(token?{Authorization:'Bearer '+token}:{})}, ...(body ? {body:JSON.stringify(body)} : {})});
  return {status:r.status, data:await r.json()};
}
(async () => {
  const login=async email => (await call('/auth/login', null, 'POST', {email,password:'demo123'})).data.token;
  const office=await login('rok@roksal.si'), monter=await login('igor@roksal.si'), accountant=await login('petra@roksal.si');
  assert(office && monter && accountant);
  const prefix='scope'+randomBytes(6).toString('hex');
  const make=async (path,body)=>{const r=await call(path,office,'POST',body); assert.equal(r.status,201,JSON.stringify(r)); return r.data;};
  const client=await make('/clients',{name:prefix+' dodeljena stranka',notes:'zaupno'});
  const project=await make('/projects',{title:prefix+' dodeljeni projekt',client_id:client.id,budget:1200});
  const schedule=await make('/schedule',{title:'Test',date:'2026-12-01',project_id:project.id,crew:'Igor Lozar'});
  const hidden=[];
  for(let i=0;i<8;i++) {
    const c=await make('/clients',{name:prefix+' druga stranka '+i});
    const p=await make('/projects',{title:prefix+' tuj projekt '+i,client_id:c.id});
    hidden.push({c,p});
  }
  const quote=await make('/quotes',{number:prefix+' PON',items:[{desc:'Zaupno',qty:2,price:20}]});
  try {
    assert.deepEqual((await call('/dashboard',monter)).data.activity, [], 'globalni dnevnik ni viden monterju');
    const mine=await call('/search?q='+prefix,monter); assert.equal(mine.status,200);
    assert.deepEqual(mine.data.projects.map(p=>p.id),[project.id]);
    assert.deepEqual(mine.data.clients.map(c=>c.id),[client.id]);
    assert.deepEqual(mine.data.quotes,[]);
    assert(!('budget' in mine.data.projects[0]) && !('notes' in mine.data.clients[0]));
    const full=(await call('/search?q='+prefix,office)).data;
    assert.equal(full.projects.length,6); assert(full.quotes.some(q=>q.id===quote.id && q.total===40));
    assert(!('items' in full.quotes[0]));
    const acc=(await call('/search?q='+prefix,accountant)).data; assert(acc.quotes.some(q=>q.id===quote.id));
    assert.equal((await call('/search?q='+prefix,null)).status,401);
    assert.equal((await call('/search?q='+('x'.repeat(201)),office)).status,400);
    assert.deepEqual((await call('/search?q=',office)).data,{projects:[],clients:[],quotes:[]});
    console.log('✅ Iskanje: vloge, dodelitve pred LIMIT, minimalni podatki.');
  } finally {
    await call('/quotes/'+quote.id,office,'DELETE'); await call('/schedule/'+schedule.id,office,'DELETE');
    for(const {c,p} of hidden){await call('/projects/'+p.id,office,'DELETE');await call('/clients/'+c.id,office,'DELETE');}
    await call('/projects/'+project.id,office,'DELETE'); await call('/clients/'+client.id,office,'DELETE');
  }
})().catch(e=>{console.error(e);process.exitCode=1});
