// Preveri zagonsko konfiguracijo samo v začasni SQLite bazi.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),{spawnSync}=require('child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'roksal-auth-config-'));
function run(env){
 const base={...process.env,DATA_DIR:dir};delete base.DATABASE_URL;delete base.JWT_SECRET;delete base.NODE_ENV;delete base.VERCEL;delete base.VERCEL_ENV;
 const result=spawnSync(process.execPath,['-e',"require('./server'); console.log('OK')"],{cwd:path.join(__dirname,'..'),env:{...base,...env},encoding:'utf8',timeout:15000});
 return result;
}
try{
 for(const opts of [{VERCEL:'1'},{NODE_ENV:'production',VERCEL:'1'},{VERCEL:'1',JWT_SECRET:'roksal-dev-secret-2026'},{VERCEL:'1',JWT_SECRET:'   '}]){
  const r=run(opts);assert.notEqual(r.status,0,'nevarna konfiguracija mora biti zavrnjena');assert.match(r.stderr,/JWT_SECRET mora biti nastavljen/);
 }
 const valid=run({VERCEL:'1',NODE_ENV:'production',JWT_SECRET:'testni-nakljucni-kljuc-ni-produkcijska-skrivnost'});assert.equal(valid.status,0,valid.stderr);assert.match(valid.stdout,/OK/);
 console.log('✅ Produkcijski zagon zavrne manjkajoč ali privzeti JWT_SECRET.');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
