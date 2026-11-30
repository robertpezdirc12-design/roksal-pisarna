const { chromium } = require('playwright');
const fs=require('fs');
const B='http://127.0.0.1:3000';
(async()=>{
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1500,height:1000},deviceScaleFactor:1.5});
 await p.goto(B); await p.fill('#email','rok@roksal.si'); await p.fill('#password','demo123'); await p.click('#login-btn'); await p.waitForTimeout(2500);
 await p.goto(B+'/#/invoices'); await p.waitForTimeout(2000);
 await p.screenshot({path:'/home/user/slike-v336/01-racuni-seznam.png', fullPage:false});
 const inv=await p.evaluate(()=>S.data.invoices.find(i=>i.number==='RAČ-2026-074'));
 await p.locator(`[data-invedit="${inv.id}"]`).click();
 await p.waitForTimeout(800);
 await p.screenshot({path:'/home/user/slike-v336/02-postavke-racuna.png'});
 await p.locator('[data-close]').first().click(); await p.waitForTimeout(300);
 // natisljiv dokument
 const html=await p.evaluate((i)=>window.invSheetHtml(i), inv);
 const p2=await b.newPage({viewport:{width:860,height:1200}});
 await p2.setContent(html); await p2.waitForTimeout(400);
 await p2.screenshot({path:'/home/user/slike-v336/03-racun-tisk.png', fullPage:true});
 // avans iz ponudbe
 await p.goto(B+'/#/quotes'); await p.waitForTimeout(1800);
 const q=await p.evaluate(()=>S.data.quotes.find(x=>x.status==='sprejeto'));
 if(q){ await p.locator(`[data-invfrom="${q.id}"]`).click(); await p.waitForTimeout(700);
   await p.screenshot({path:'/home/user/slike-v336/04-racun-iz-ponudbe.png'});
   await p.locator('[data-close]').first().click(); }
 await b.close();
})();
