// Preizkus izključno na izolirani demo bazi; ustvari terenske zapise in testne projekte.
const assert=require('assert'),crypto=require('crypto');const BASE=process.env.BASE||'http://127.0.0.1:3000';
async function call(path,token,method='GET',body){const r=await fetch(BASE+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
(async()=>{
 const login=async email=>(await call('/auth/login',null,'POST',{email,password:'demo123'})).data.token;
 const admin=await login('rok@roksal.si'),monter=await login('igor@roksal.si');assert(admin&&monter);
 const n=crypto.randomBytes(5).toString('hex');const make=async(path,b,t=admin)=>{const r=await call(path,t,'POST',b);assert.equal(r.status,201,JSON.stringify(r));return r.data};
 const c1=await make('/clients',{name:'Moj '+n}),c2=await make('/clients',{name:'Tuj '+n});
 const own=await make('/projects',{title:'Moj '+n,client_id:c1.id}),other=await make('/projects',{title:'Tuj '+n,client_id:c2.id});
 const ev=await make('/schedule',{title:'Moj termin',date:'2026-12-01',project_id:own.id,crew:'Igor Lozar'});
 const ev2=await make('/schedule',{title:'Tuj termin',date:'2026-12-01',project_id:other.id,crew:'Marko Vidmar'});
 const blank=await make('/measurements',{title:'Brez avtorja',project_id:other.id});
 const foreignReport=await make('/field_reports',{number:'FOREIGN-'+n,project_id:other.id,schedule_id:ev2.id,crew:'Marko Vidmar'});
 for(const [path,body] of [
  ['/field_messages',{message:'Test',schedule_id:ev2.id}],['/field_messages',{message:'Test',project_id:other.id}],
  ['/field_messages',{message:'Test',schedule_id:ev.id,project_id:other.id}],
  ['/field_reports',{number:'F1',schedule_id:ev2.id}],['/field_reports',{number:'F2',project_id:other.id}],
  ['/material_returns',{name:'Test',qty:1,project_id:other.id}],['/material_returns',{name:'Test',qty:1,report_id:foreignReport.id}],
  ['/warranty_claims',{description:'Test',project_id:other.id}],['/warranty_claims',{description:'Test',project_id:own.id,client_id:c2.id}],
  ['/warranty_claims',{description:'Test',client_id:c2.id}],['/measurements',{title:'Test',project_id:other.id}],['/sketches',{title:'Test',project_id:other.id}],
  ['/measurements',{title:'Test',drawing_id:123}],['/field_reports',{number:'F3',invoice_id:123}],
 ]) assert.equal((await call(path,monter,'POST',body)).status,403,path+' '+JSON.stringify(body));
 assert.equal((await call('/time_entries',monter,'POST',{started_at:'2026-12-01 08:00',crew:'Igor Lozar'})).status,403);
 for(const method of ['PUT','DELETE']) {assert.equal((await call('/measurements/'+blank.id,monter,method,{title:'poseg'})).status,404);assert.equal((await call('/field_reports/'+foreignReport.id,monter,method,{notes:'poseg'})).status,method==='DELETE'?403:404);}
 const m=await make('/measurements',{title:'Moj zajem',project_id:own.id,created_by:'Marko Vidmar'},monter);assert.equal(m.created_by,'Igor Lozar');
 assert.equal((await call('/measurements/'+m.id,monter,'PUT',{created_by:'Marko Vidmar',title:'Popravek'})).data.created_by,'Igor Lozar');
 assert.equal((await call('/measurements/'+m.id,monter,'PUT',{project_id:other.id})).status,403);
 const message=await make('/field_messages',{message:'Moje sporočilo',schedule_id:ev.id,user_name:'Marko',user_id:999,status:'reseno'},monter);
 assert.equal(Number(message.project_id),own.id);assert.equal(message.user_name,'Igor Lozar');assert.equal(message.status,'novo');
 const report=await make('/field_reports',{number:'MOJ-'+n,schedule_id:ev.id,crew:'Marko Vidmar'},monter);assert.equal(report.crew,'Igor Lozar');assert.equal(Number(report.project_id),own.id);
 assert.equal((await call('/field_reports/'+report.id,monter,'PUT',{notes:'v redu'})).status,200);
 assert.equal((await call('/field_reports/'+report.id,monter,'PUT',{invoice_id:123})).status,403);
 const ret=await make('/material_returns',{name:'Test',qty:1,report_id:report.id},monter);assert.equal(Number(ret.project_id),own.id);
 const claim=await make('/warranty_claims',{description:'test',project_id:own.id,client_id:c1.id},monter);assert.equal(claim.status,'nova');
 const loose=await make('/field_messages',{message:'brez povezave'},monter);assert(!loose.project_id);
 console.log('✅ Terenski vnosi: tuje povezave, pripis avtorja, lastništvo in dovoljeni tokovi.');
})().catch(e=>{console.error(e);process.exitCode=1});
