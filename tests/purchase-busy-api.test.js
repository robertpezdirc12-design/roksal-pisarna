// Simulacija čakalne vrste brez poseganja v strežnik ali katerokoli pravo bazo.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),crypto=require('crypto');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'roksal-busy-test-'));process.env.DATA_DIR=dir;process.env.VERCEL='1';delete process.env.DATABASE_URL;process.env.JWT_SECRET='isolated-test';
const modulePath=require.resolve('../admission'),makeQueue=require(modulePath),queue=makeQueue(4,50);let release;const gate=new Promise(r=>release=r);const holding=queue(()=>gate);
require.cache[modulePath].exports=()=>queue;
const app=require('../server'),db=require('../db-sqlite-async');
const http=app.listen(0,'127.0.0.1',async()=>{
 try{
  const base='http://127.0.0.1:'+http.address().port+'/api';
  async function call(path,token,body){let r=await fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {status:r.status,body:await r.json(),retry:r.headers.get('retry-after')}}
  const login=await call('/auth/login',null,{email:'rok@roksal.si',password:'demo123'});const token=login.body.token;assert.ok(token);
  const body={request_key:crypto.randomBytes(16).toString('hex'),items:[{name:'Test zasedenosti',qty:1,price:1}]};
  const busy=await call('/purchase_orders',token,body);assert.equal(busy.status,503);assert.equal(busy.body.code,'PURCHASE_CREATE_BUSY');assert.equal(busy.retry,'2');
  assert.equal(db.raw.prepare('SELECT COUNT(*) c FROM purchase_creation_requests WHERE request_key=?').get(body.request_key).c,0);
  release();await holding;
  const created=await call('/purchase_orders',token,body);assert.equal(created.status,201);
  const replay=await call('/purchase_orders',token,body);assert.equal(replay.status,201);assert.equal(replay.body.id,created.body.id);
  console.log('✅ API: 503 pred transakcijo, Retry-After in varna ponovitev iste zahteve.');
 }catch(e){console.error(e);process.exitCode=1;}finally{release();http.close(()=>{db.raw.close();fs.rmSync(dir,{recursive:true,force:true})});}
});
