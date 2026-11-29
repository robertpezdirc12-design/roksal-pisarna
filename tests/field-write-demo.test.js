// Preverjanje terenskega obsega v samostojni demo datoteki.
const {chromium}=require('playwright');const path=require('path');const assert=require('assert');
(async()=>{const browser=await chromium.launch();try{
 const page=await browser.newPage();await page.goto('file://'+path.resolve(__dirname,'../standalone/Roksal-demo.html'));
 const result=await page.evaluate(()=>{
  const L=window.RoksalLocal;L.handle('POST','/api/auth/login',{email:'rok@roksal.si',password:'demo123'});
  const all=L.handle('GET','/api/projects')[1];const schedules=L.handle('GET','/api/schedule')[1];
  L.handle('POST','/api/auth/login',{email:'igor@roksal.si',password:'demo123'});
  const mine=L.handle('GET','/api/projects')[1];const myIds=new Set(mine.map(p=>p.id));
  const own=schedules.find(s=>String(s.crew).includes('Igor Lozar')&&s.project_id);const other=all.find(p=>!myIds.has(p.id));
  if(!own||!other)return {error:'manjka testni primer'};
  const fail=L.handle('POST','/api/field_messages',{message:'test',project_id:other.id});
  const ok=L.handle('POST','/api/field_messages',{message:'test',schedule_id:own.id,user_name:'drug',status:'reseno'});
  const foreignMeasurement=L.handle('GET','/api/measurements')[1];
  const created=L.handle('POST','/api/measurements',{title:'test',created_by:'drug'});
  return {fail:fail[0], ok, created, protectedTime:L.handle('POST','/api/time_entries',{started_at:'2026-12-01'})[0]};
 });
 assert(!result.error,result.error);assert.equal(result.fail,403);assert.equal(result.ok[0],201);assert.equal(result.ok[1].user_name,'Igor Lozar');assert.equal(result.ok[1].status,'novo');assert.equal(result.created[1].created_by,'Igor Lozar');assert.equal(result.protectedTime,403);
 console.log('✅ Demo: terenske povezave, avtor in omejitve ročnega časa.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
