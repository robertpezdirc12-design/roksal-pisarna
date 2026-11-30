// Lastna začasna SQLite baza in izključno lokalni lažni poštni ponudnik.
const assert=require('assert'),http=require('http'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function listen(server){return new Promise(r=>server.listen(0,'127.0.0.1',()=>r(server.address().port)));}
(async()=>{
 let mode='fail';let requests=0;const webhook=http.createServer((req,res)=>{requests++;req.resume();res.writeHead(mode==='ok'?200:503);res.end('test');});
 const wp=await listen(webhook),reserve=http.createServer(),port=await listen(reserve);await new Promise(r=>reserve.close(r));
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'roksal-delivery-test-'));
 const env={...process.env,PORT:String(port),DATA_DIR:dir,MAIL_WEBHOOK_URL:`http://127.0.0.1:${wp}`};delete env.DATABASE_URL;delete env.RESEND_API_KEY;delete env.SMS_WEBHOOK_URL;
 const child=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env,stdio:'ignore'}); const base=`http://127.0.0.1:${port}/api`;
 async function call(url,token,method='GET',body){const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json()};}
 try{
  let ready=false;for(let i=0;i<80;i++){try{if((await fetch(base+'/health')).ok){ready=true;break}}catch(e){} await sleep(100)}assert(ready,'strežnik se ni zagnal');
  const tok=(await call('/auth/login',null,'POST',{email:'rok@roksal.si',password:'demo123'})).data.token;assert(tok);
  async function make(url,body){const r=await call(url,tok,'POST',body);assert.equal(r.status,201,JSON.stringify(r.data));return r.data}
  const id=Date.now(),client=await make('/clients',{name:'test '+id}),project=await make('/projects',{client_id:client.id,title:'test '+id});
  const q=await make('/quotes',{number:'TEST-'+id,project_id:project.id,client_id:client.id,status:'osnutek',items:[]});
  const claim=await make('/warranty_claims',{project_id:project.id,client_id:client.id,number:'GP-TEST-'+id,status:'nova',date:'2026-11-01',description:'test'});
  const payload={recipient:'test@example.com',body:'Testno sporočilo'};
  let send=await make(`/quotes/${q.id}/send`,payload);assert.equal(send.delivered,'napaka');assert.equal(send.quote.status,'osnutek');assert(!send.quote.sent_at);
  let rem=await make(`/quotes/${q.id}/remind`,payload);assert.equal(rem.delivered,'napaka');assert.equal(rem.reminder_count,0);assert(!rem.reminded_at);
  let notice=await make(`/warranty_claims/${claim.id}/notify`,{...payload,kind:'opomnik'});assert.equal(notice.delivered,'napaka');assert.equal(notice.reminder_count,0);assert(!notice.notified_at&&!notice.reminded_at);
  mode='ok';send=await make(`/quotes/${q.id}/send`,payload);assert.equal(send.delivered,'poslano');assert.equal(send.quote.status,'poslano');assert(send.quote.sent_at);
  rem=await make(`/quotes/${q.id}/remind`,payload);assert.equal(rem.delivered,'poslano');assert.equal(rem.reminder_count,1);assert(rem.reminded_at);
  notice=await make(`/warranty_claims/${claim.id}/notify`,{...payload,kind:'opomnik'});assert.equal(notice.delivered,'poslano');assert.equal(notice.reminder_count,1);assert(notice.notified_at&&notice.reminded_at);
  mode='fail';send=await make(`/quotes/${q.id}/send`,payload);assert.equal(send.delivered,'napaka');assert.equal(send.quote.status,'poslano');assert(send.quote.sent_at);
  rem=await make(`/quotes/${q.id}/remind`,payload);assert.equal(rem.reminder_count,1);
  notice=await make(`/warranty_claims/${claim.id}/notify`,{...payload,kind:'opomnik'});assert.equal(notice.reminder_count,1);
  assert.equal(requests,9);console.log('✅ Statusi in števci: napaka, uspeh ter napaka po prejšnjem uspehu; lažni lokalni ponudnik.');
 }finally{child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));await new Promise(r=>webhook.close(r));fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
