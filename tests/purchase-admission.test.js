// Za izolirano bazo: preveri odzivnost pod obremenitvijo in varno ponovitev.
const assert=require('assert'); const crypto=require('crypto');
const base=process.env.BASE||'http://127.0.0.1:3000';
async function call(path,token,method='GET',body,host=base){const r=await fetch(host+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json(),retry:r.headers.get('retry-after')};}
(async()=>{
 const login=await call('/auth/login',null,'POST',{email:'rok@roksal.si',password:'demo123'});assert.ok(login.body.token);const token=login.body.token;
 const data=Array.from({length:12},()=>({request_key:crypto.randomBytes(16).toString('hex'),items:[{name:'Test obremenitve',qty:1,price:1}]}));
 const hosts=[base,...(process.env.BASE2?[process.env.BASE2]:[])];
 const pending=data.map((b,i)=>call('/purchase_orders',token,'POST',b,hosts[i%hosts.length]));
 const read=call('/materials',token);
 const [results,readResult]=await Promise.all([Promise.all(pending),read]);
 assert.equal(readResult.status,200,'branje ostane dosegljivo');
 for(const r of results){assert.ok([201,503].includes(r.status),JSON.stringify(r));if(r.status===503){assert.equal(r.retry,'2');assert.equal(r.body.code,'PURCHASE_CREATE_BUSY');assert.match(r.body.error,/Poskusite znova/);}}
 const final=[];
 for(let i=0;i<data.length;i++){
  const retry=results[i].status===503?await call('/purchase_orders',token,'POST',data[i],hosts[i%hosts.length]):results[i];assert.equal(retry.status,201,JSON.stringify(retry));
  const repeated=await call('/purchase_orders',token,'POST',data[i],hosts[(i+1)%hosts.length]);assert.equal(repeated.status,201);assert.equal(repeated.body.id,retry.body.id);final.push(retry.body.id);
 }
 assert.equal(new Set(final).size,data.length);
 console.log('✅ Naročilnice: 12 sočasnih, branje, varna ponovitev in enoličnost; zavrnitev zaradi čakanja:',results.filter(x=>x.status===503).length);
})().catch(e=>{console.error(e);process.exitCode=1});
