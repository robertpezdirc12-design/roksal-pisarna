const assert=require('assert');const makeQueue=require('../admission');
(async()=>{
 let release;const gate=new Promise(resolve=>release=resolve);const queue=makeQueue(1,40);const first=queue(async()=>{await gate;throw Error('napaka opravila');});let ran=false;
 const timed=queue(async()=>{ran=true;}).then(()=>null,e=>e);
 const overflow=await queue(async()=>{}).then(()=>null,e=>e);assert.equal(overflow.status,503);
 const err=await timed;assert.equal(err.status,503);release();await assert.rejects(first,/napaka opravila/);assert.equal(ran,false,'zavrnjeno opravilo se ne izvede pozneje');
 assert.equal(await queue(async()=>42),42,'vrsta se po napaki sprosti');
 let unblock;const gate2=new Promise(resolve=>unblock=resolve);const a=queue(async()=>{await gate2;return 1});const b=queue(async()=>2);unblock();assert.equal(await a,1);assert.equal(await b,2);
 console.log('✅ Vrsta: omejitev, potek čakanja, brez pozne izvedbe in sprostitev ob napaki.');
})().catch(e=>{console.error(e);process.exitCode=1});
