// Izolirana demo baza: zastareli pogoji in shranjeni posnetek.
const assert=require('assert'); const crypto=require('crypto');
const BASE=process.env.BASE||'http://127.0.0.1:3000';
async function call(path,token,method='GET',body){const r=await fetch(BASE+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
(async()=>{
 const token=(await call('/auth/login',null,'POST',{email:'rok@roksal.si',password:'demo123'})).data.token;
 const create=async(path,body)=>{const r=await call(path,token,'POST',body);assert.equal(r.status,201,JSON.stringify(r));return r.data;};
 const uid=crypto.randomBytes(8).toString('hex'); const client=await create('/clients',{name:'Kupec '+uid}); const project=await create('/projects',{title:'Projekt '+uid,client_id:client.id,status:'ponudba'});
 const drawing=await create('/drawings',{title:'Načrt '+uid,project_id:project.id,system:'ograja',status:'osnutek',length_cm:350,height_cm:110,rev:1});
 const q=await create('/quotes',{number:'TERMS-'+uid,project_id:project.id,client_id:client.id,drawing_id:drawing.id,status:'poslano',items:[{desc:'Deska',qty:2,unit:'kos',price:10}],notes:'Pogoji A'});
 const sh=(await call(`/quotes/${q.id}/share`,token,'POST',{})).data;const url=`/public/quote/${sh.token}`;
 const view=async()=>{const x=await call(url);assert.equal(x.status,200);return x.data;};
 const accept=hash=>call(url+'/accept',null,'POST',{name:'Test Stranka',confirm_typed:true,terms_hash:hash});
 let first=await view();assert.equal((await call(url+'/accept',null,'POST',{name:'Test Stranka',confirm_typed:true})).status,400);
 assert.equal((await call(`/quotes/${q.id}`,token,'PUT',{notes:'Pogoji B',items:[{desc:'Deska',qty:2,unit:'kos',price:15}]})).status,200);
 assert.equal((await accept(first.terms_hash)).status,409);assert(!(await view()).accepted);
 let second=await view();assert.equal(second.total,30);assert.equal(second.notes,'Pogoji B');assert.notEqual(first.terms_hash,second.terms_hash);
 assert.equal((await call(`/clients/${client.id}`,token,'PUT',{name:'Spremenjeni kupec'})).status,200);
 assert.equal((await accept(second.terms_hash)).status,409);
 let third=await view();assert.equal((await call(`/projects/${project.id}`,token,'PUT',{address:'Nova lokacija'})).status,200);
 assert.equal((await accept(third.terms_hash)).status,409);
 let fourth=await view(); assert.equal((await call(`/drawings/${drawing.id}`,token,'PUT',{length_cm:450})).status,200);
 assert.equal((await accept(fourth.terms_hash)).status,409);
 const final=await view(); assert.equal(final.model.length_cm,450); assert.equal((await accept(final.terms_hash)).status,200);
 assert.equal((await call(`/clients/${client.id}`,token,'PUT',{name:'Pozneje spremenjeni kupec'})).status,200);
 assert.equal((await call(`/projects/${project.id}`,token,'PUT',{address:'Poznejša lokacija'})).status,200);
 assert.equal((await call(`/drawings/${drawing.id}`,token,'PUT',{length_cm:500})).status,200);
 const snapshot=await call(`/quotes/${q.id}/acceptance-snapshot`,token); assert.equal(snapshot.status,200); assert.equal(snapshot.data.terms_hash,final.terms_hash); assert.equal(snapshot.data.terms.client.name,'Spremenjeni kupec');
 assert.equal((await call(`/quotes/${q.id}/acceptance-snapshot`)).status,401);
 const monter=(await call('/auth/login',null,'POST',{email:'igor@roksal.si',password:'demo123'})).data.token; assert.equal((await call(`/quotes/${q.id}/acceptance-snapshot`,monter)).status,403);
 const stored=await view();assert.equal(stored.model.length_cm,450);assert.equal(stored.snapshot_recorded,true);assert.equal(stored.terms_hash,final.terms_hash);assert.equal(stored.client.name,'Spremenjeni kupec');assert.equal(stored.project.address,'Nova lokacija');assert.equal(stored.total,30);
 for(let i=0;i<5;i++) {
  const race=await create('/quotes',{number:'RACE-'+uid+'-'+i,status:'poslano',items:[{desc:'prvotni pogoji',qty:1,price:1}]});
  const rt=(await call(`/quotes/${race.id}/share`,token,'POST',{})).data.token;
  const old=(await call('/public/quote/'+rt)).data.terms_hash;
  const [a,b]=await Promise.all([call('/public/quote/'+rt+'/accept',null,'POST',{name:'Test Stranka',confirm_typed:true,terms_hash:old}),call(`/quotes/${race.id}`,token,'PUT',{notes:'spremenjeno'})]);
  assert((a.status===200 && b.status===409)||(a.status===409 && b.status===200),`tekma potrditev/urejanje: ${a.status}/${b.status}`);
 }
 // čiščenje: demo baza se ne sme polniti s testnimi načrti in projekti
 await call('/drawings/'+drawing.id,token,'DELETE');
 await call('/projects/'+project.id,token,'DELETE');
 await call('/clients/'+client.id,token,'DELETE');
 console.log('✅ Ponudba: zastarela vsebina, kupec in projekt zavrnjeni; posnetek ostane nespremenjen.');
})().catch(e=>{console.error(e);process.exitCode=1});
