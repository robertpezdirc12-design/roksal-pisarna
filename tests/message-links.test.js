// SAMO izolirana demo baza in brez nastavljenega poštnega ponudnika.
const assert = require('assert'), crypto = require('crypto');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
async function call(path, token, method='GET', body) {
  const r = await fetch(BASE+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {status:r.status, data:await r.json()};
}
(async()=>{
 const token=(await call('/auth/login',null,'POST',{email:'rok@roksal.si',password:'demo123'})).data.token; assert(token);
 const make=async(path,body)=>{const r=await call(path,token,'POST',body);assert.equal(r.status,201,JSON.stringify(r.data));return r.data};
 const name='TEST-LINK-'+crypto.randomBytes(5).toString('hex');
 const client=await make('/clients',{name}); const project=await make('/projects',{client_id:client.id,title:name,status:'ponudba'});
 const quote=await make('/quotes',{number:name,client_id:client.id,project_id:project.id,status:'osnutek',items:[]});
 const recipient='test@example.com';
 const sent=await make(`/quotes/${quote.id}/send`,{recipient,body:'Ponudba za vas. (povezava se ustvari ob pošiljanju)'});
 assert.equal(sent.delivered,'demo'); assert.equal(sent.quote.status,'osnutek'); assert(!sent.quote.sent_at); assert.match(sent.notification.body,/https?:\/\/[^\s]+\/potrditev\.html\?t=/); assert(!sent.notification.body.includes('povezava se ustvari'));
 const remind=await make(`/quotes/${quote.id}/remind`,{recipient,body:'Prosim preglejte TU-BO-POVEZAVA'});
 assert.equal(remind.delivered,'demo'); assert.equal(remind.reminder_count,0); assert(!remind.reminded_at); assert(remind.body.includes(remind.url)); assert(!remind.body.includes('TU-BO-POVEZAVA'));
 const appended=await make(`/quotes/${quote.id}/remind`,{recipient,body:'Lastno besedilo brez oznake'}); assert(appended.body.includes(appended.url));
 const claim=await make('/warranty_claims',{project_id:project.id,client_id:client.id,number:name,status:'nova',description:'Test',date:'2026-11-01'});
 const notice=await make(`/warranty_claims/${claim.id}/notify`,{recipient,body:'Prijava TU-BO-POVEZAVA'});
 assert.equal(notice.delivered,'demo'); assert(!notice.notified_at); assert(notice.body.includes(notice.url)); assert(!notice.body.includes('TU-BO-POVEZAVA'));
 const tooLong=await call(`/quotes/${quote.id}/remind`,token,'POST',{recipient,body:'x'.repeat(2000)});assert.equal(tooLong.status,400);
 console.log('✅ Sporočila vsebujejo pravo povezavo tudi pri urejenem besedilu; brez pošiljanja.');
})().catch(e=>{console.error(e);process.exit(1)});
