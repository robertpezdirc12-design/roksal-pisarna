// SAMO izolirana demo baza: ustvarja in potrjuje ponudbe.
const assert=require('assert'); const crypto=require('crypto');
const BASE=process.env.BASE||'http://127.0.0.1:3000';
async function call(path,token,method='GET',body){const r=await fetch(BASE+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
(async()=>{
 const office=(await call('/auth/login',null,'POST',{email:'rok@roksal.si',password:'demo123'})).data.token; assert(office);
 const make=async(path,b)=>{const r=await call(path,office,'POST',b);assert.equal(r.status,201,JSON.stringify(r));return r.data};
 const prefix='TEST-PON-'+crypto.randomBytes(6).toString('hex');
 const client=await make('/clients',{name:prefix}); const project=await make('/projects',{client_id:client.id,title:prefix,status:'ponudba'});
 const q=await make('/quotes',{number:prefix,client_id:client.id,project_id:project.id,status:'poslano',items:[{desc:'test',qty:1,price:20}]});
 const v=(await call(`/quotes/${q.id}/revision`,office,'POST',{})); assert.equal(v.status,201);
 const share=async id=>call(`/quotes/${id}/share`,office,'POST',{});
 const concurrent=await Promise.all(Array.from({length:12},()=>share(q.id))); assert(concurrent.every(r=>r.status===200)); assert.equal(new Set(concurrent.map(r=>r.data.token)).size,1,'isti žeton');
 const ta=concurrent[0].data.token, tb=(await share(v.data.id)).data.token;
 const hashes={}; for(const t of [ta,tb]) { const view=await call('/public/quote/'+t); assert.equal(view.status,200); hashes[t]=view.data.terms_hash; }
 const accept=token=>call(`/public/quote/${token}/accept`,null,'POST',{name:'Test Stranka',confirm_typed:true,terms_hash:hashes[token] || '0'.repeat(64)});
 assert.equal((await call(`/public/quote/${ta}/accept`,null,'POST',{name:'Test Stranka',signature:'data:image/png;base64,abc" onerror="x'})).status,400);
 const results=await Promise.all([accept(ta),accept(tb),accept(ta),accept(tb)]);
 assert.equal(results.filter(x=>x.status===200).length,1,JSON.stringify(results)); assert.equal(results.filter(x=>x.status===409).length,3);
 const rows=(await call('/quotes',office)).data.filter(x=>[q.id,v.data.id].includes(x.id));
 assert.equal(rows.filter(x=>x.accepted_at).length,1); assert.equal(rows.filter(x=>x.status==='ni_izbrana').length,1);
 const accepted=rows.find(x=>x.accepted_at); assert.equal((await call(`/quotes/${accepted.id}`,office,'PUT',{notes:'ponarejeno'})).status,409);
 assert.equal((await call(`/quotes/${accepted.id}`,office,'DELETE')).status,409);
 const notChosen=rows.find(x=>!x.accepted_at); assert.equal((await call(`/quotes/${notChosen.id}`,office,'DELETE')).status,409, 'skupina s potrditvijo je zaščitena'); assert.equal((await call(`/projects/${project.id}`,office)).data.status,'narocilo');
 const shown=await call('/public/quote/'+(accepted.id===q.id?ta:tb)); assert.equal(shown.status,200); assert.equal(shown.data.accepted,true); assert.equal(shown.data.snapshot_recorded,true);
 const changedClient=await call('/clients/'+client.id,office,'PUT',{name:prefix+' spremenjena stranka'}); assert.equal(changedClient.status,200);
 assert.equal((await call('/public/quote/'+(accepted.id===q.id?ta:tb))).data.client.name,client.name,'potrjena vsebina ostane nespremenjena');
 // Podvojena skupina z drugim kupcem: nobenih podatkov druge skupine.
 const c2=await make('/clients',{name:prefix+' tuji'}); const p2=await make('/projects',{client_id:c2.id,title:prefix+' tuji'});
 const q2=await make('/quotes',{number:prefix,client_id:c2.id,project_id:p2.id,status:'poslano',items:[]});
 const bad=(await share(q2.id)).data.token;
 const view=await call('/public/quote/'+bad);assert.equal(view.status,409);assert(!JSON.stringify(view.data).includes(ta));
 assert.equal((await accept(bad)).status,409);
 console.log('✅ Ponudbe: sočasne potrditve različnih različic, žeton, zaščita in neusklajena skupina.');
})().catch(e=>{console.error(e);process.exitCode=1});
