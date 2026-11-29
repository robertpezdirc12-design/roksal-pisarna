// Izključno izolirana baza: preveri povezane zapise in sočasnost z ustvarjanjem ponudb.
const assert=require('assert'), crypto=require('crypto');
const BASE=process.env.BASE||'http://127.0.0.1:3000';
async function call(path,token,method='GET',body){const r=await fetch(BASE+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
(async()=>{
 const token=(await call('/auth/login',null,'POST',{email:'rok@roksal.si',password:'demo123'})).data.token;
 const n=crypto.randomBytes(6).toString('hex');
 const create=async(path,body)=>{const r=await call(path,token,'POST',body);assert.equal(r.status,201,JSON.stringify(r));return r.data;};
 const p=await create('/projects',{title:'Povezani '+n});const q=await create('/quotes',{number:'DEL-'+n,project_id:p.id,status:'poslano',items:[]});
 const d=await call(`/projects/${p.id}`,token,'DELETE');assert.equal(d.status,409);assert.match(d.data.error,/ponudbe/);assert.equal((await call(`/quotes/${q.id}`,token)).status,200);
 const sh=(await call(`/quotes/${q.id}/share`,token,'POST',{})).data;const pub=(await call('/public/quote/'+sh.token)).data;
 const accepted=await call('/public/quote/'+sh.token+'/accept',null,'POST',{name:'Test Stranka',confirm_typed:true,terms_hash:pub.terms_hash});assert.equal(accepted.status,200);
 assert.equal((await call(`/projects/${p.id}`,token,'DELETE')).status,409);
 assert.equal((await call(`/quotes/${q.id}/acceptance-snapshot`,token)).status,200);
 assert.equal((await call(`/quotes/${q.id}/revision`,token,'POST',{})).status,409);
 const empty=await create('/projects',{title:'Prazen '+n});assert.equal((await call(`/projects/${empty.id}`,token,'DELETE')).status,200);
 const scp=await create('/projects',{title:'Termin '+n});await create('/schedule',{title:'Termin test',date:'2026-12-01',project_id:scp.id});const sd=await call(`/projects/${scp.id}`,token,'DELETE');assert.equal(sd.status,409);assert.match(sd.data.error,/termini/);
 for(let i=0;i<8;i++){
  const pr=await create('/projects',{title:'Tekma '+n+'-'+i});
  const [del,newq]=await Promise.all([call(`/projects/${pr.id}`,token,'DELETE'),call('/quotes',token,'POST',{number:'RACE-'+n+'-'+i,project_id:pr.id,items:[]})]);
  assert((del.status===200&&newq.status===409)||(del.status===409&&newq.status===201),`DELETE/POST ${del.status}/${newq.status}`);
 }
 for(let i=0;i<5;i++) {
  const pr=await create('/projects',{title:'Premik '+n+'-'+i}); const quote=await create('/quotes',{number:'MOVE-'+n+'-'+i,items:[]});
  const [del,move]=await Promise.all([call(`/projects/${pr.id}`,token,'DELETE'),call(`/quotes/${quote.id}`,token,'PUT',{project_id:pr.id})]);
  assert((del.status===200&&move.status===409)||(del.status===409&&move.status===200),`DELETE/PUT ${del.status}/${move.status}`);
 }
 const orig=await create('/quotes',{number:'REVS-'+n,items:[]});
 const revs=await Promise.all(Array.from({length:4},()=>call(`/quotes/${orig.id}/revision`,token,'POST',{})));
 assert(revs.every(x=>x.status===201),JSON.stringify(revs));assert.equal(new Set(revs.map(x=>x.data.rev)).size,4);
 assert.equal((await call(`/quotes/${orig.id}`,token,'DELETE')).status,409,'korena različnih ponudb ni mogoče izbrisati');
 assert.equal((await call(`/quotes/${revs[0].data.id}`,token,'DELETE')).status,200,'nepotrjeno končno različico je mogoče izbrisati');
 console.log('✅ Projekt: povezani zapisi, potrditve in tekme z ustvarjanjem ponudb ter različic.');
})().catch(e=>{console.error(e);process.exitCode=1});
