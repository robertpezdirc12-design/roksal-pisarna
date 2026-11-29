// SAMO izolirana demo baza; začasni trigger simulira napako zapisa aktivnosti.
const assert=require('assert'); const crypto=require('crypto');
const BASE=process.env.BASE||'http://127.0.0.1:3000';
if(!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) throw Error('Test sme teči samo na lokalnem strežniku.');
async function call(path,token,method='GET',body){const r=await fetch(BASE+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
(async()=>{
 let close, install, remove;
 if(process.env.TEST_PG_URL){
  const u=new URL(process.env.TEST_PG_URL); if(!['localhost','127.0.0.1'].includes(u.hostname)) throw Error('Samo lokalni PostgreSQL.');
  const {Pool}=require('pg');const pool=new Pool({connectionString:process.env.TEST_PG_URL});close=()=>pool.end();
  install=async()=>{await pool.query(`CREATE OR REPLACE FUNCTION test_quote_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.user_name = 'Rollback Test' THEN RAISE EXCEPTION 'test failure'; END IF; RETURN NEW; END $$`);await pool.query('CREATE TRIGGER test_quote_failure BEFORE INSERT ON activity FOR EACH ROW EXECUTE FUNCTION test_quote_failure()');};
  remove=async()=>{await pool.query('DROP TRIGGER IF EXISTS test_quote_failure ON activity');await pool.query('DROP FUNCTION IF EXISTS test_quote_failure()');};
 } else {
  if(!process.env.TEST_SQLITE_DB)throw Error('Nastavite TEST_SQLITE_DB na izolirano bazo.');
  const db=require('better-sqlite3')(process.env.TEST_SQLITE_DB); close=()=>db.close();
  install=async()=>db.exec("CREATE TRIGGER test_quote_failure BEFORE INSERT ON activity WHEN NEW.user_name = 'Rollback Test' BEGIN SELECT RAISE(ABORT, 'test failure'); END");
  remove=async()=>db.exec('DROP TRIGGER IF EXISTS test_quote_failure');
 }
 try {
  const token=(await call('/auth/login',null,'POST',{email:'rok@roksal.si',password:'demo123'})).data.token;
  const project=(await call('/projects',token,'POST',{title:'TEST ROLLBACK',status:'ponudba'})).data;
  const q=(await call('/quotes',token,'POST',{project_id:project.id,number:'ROLLBACK-'+crypto.randomBytes(8).toString('hex'),status:'poslano',items:[]})).data;
  const sh=(await call(`/quotes/${q.id}/share`,token,'POST',{})).data;
  const hash=(await call(`/public/quote/${sh.token}`)).data.terms_hash;
  await install();
  const fail=await call(`/public/quote/${sh.token}/accept`,null,'POST',{name:'Rollback Test',confirm_typed:true,terms_hash:hash});assert.equal(fail.status,500);
  assert(!(await call(`/quotes/${q.id}`,token)).data.accepted_at);assert.equal((await call(`/projects/${project.id}`,token)).data.status,'ponudba');
  await remove();
  assert.equal((await call(`/public/quote/${sh.token}/accept`,null,'POST',{name:'Rollback Test',confirm_typed:true,terms_hash:hash})).status,200);
  console.log('✅ Potrditev ponudbe: napaka zapisa aktivnosti povrne celotno transakcijo.');
 } finally {await remove();await close();}
})().catch(e=>{console.error(e);process.exitCode=1});
