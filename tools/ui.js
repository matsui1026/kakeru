const {chromium}=require('playwright');const O='/tmp/kakeru/shots/';
const R=require('../recog.js');R.load(JSON.parse(require('fs').readFileSync(__dirname+'/../strokes.json')));
(async()=>{const b=await chromium.launch({proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'localhost'}:undefined});
const mk=async(w,h,o={})=>{const c=await b.newContext({viewport:{width:w,height:h},ignoreHTTPSErrors:true,...o});const p=await c.newPage();p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>m.type()==='error'&&console.log('CON',m.text()));await p.goto('http://localhost:8123/index.html');await p.waitForTimeout(2600);return p};
const write=async(p,sel,cell,ch,skip=-1,jit=5)=>{const box=await p.locator(sel+' .cell').nth(cell).boundingBox();const k=box.width/327;const ps=R.DB.get(ch).paths;
 for(let i=0;i<ps.length;i++){if(i===skip)continue;const q=R.resample(R.flatten(ps[i]),9),dx=(Math.random()-.5)*jit*2,dy=(Math.random()-.5)*jit*2;await p.mouse.move(box.x+(q[0][0]+dx)*k,box.y+(q[0][1]+dy)*k);await p.mouse.down();for(const [x,y] of q)await p.mouse.move(box.x+(x+dx)*k,box.y+(y+dy)*k);await p.mouse.up();}};
const over=async(p,n)=>{const r=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);if(r[0]>r[1])console.log('OVERFLOW',n,r)};
module.exports={};
const ans=async p=>p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('kakeru.v1')).ses;return s.q[s.i].a});
const T=process.argv[2];let p,a;if(T==='main'){p=await mk(1180,820);await p.waitForTimeout(2500);await p.screenshot({path:O+'home.png'});await p.screenshot({path:O+'homefull.png',fullPage:true});await over(p,'home');
const tw=await p.evaluate(()=>document.querySelector('#tryq b').textContent);console.log('try',tw);
await p.click('#today');await p.waitForTimeout(400);
for(let i=0;i<20;i++){ if(await p.locator('#result').isVisible())break; const a=[...await ans(p)];
 const mode=i<4?i:0; for(let c=0;c<a.length;c++){ if(mode===3&&c===a.length-1)continue; await write(p,'#board',c,a[c],mode===1&&c===0?3:-1);}
 if(i===0)await p.screenshot({path:O+'write.png'});
 await p.click('#t-check');await p.waitForTimeout(i<4?1500:80);
 console.log(i,mode,a.join(''),await p.locator('.verdict strong').textContent(),(await p.locator('.note').textContent()).trim());
 if(i<4)await p.screenshot({path:O+'mark'+i+'.png'});
 await p.click('#t-next');await p.waitForTimeout(150);}
await p.waitForTimeout(1500);await p.screenshot({path:O+'result.png'});
await p.click('#r-home');await p.waitForTimeout(500);await p.screenshot({path:O+'home2.png',fullPage:true});
await p.click('nav a[href="#words"]');await p.waitForTimeout(400);await p.screenshot({path:O+'words.png'});await over(p,'words');
await p.locator('#list button').nth(3).click();await p.waitForTimeout(400);await p.screenshot({path:O+'card.png'});await p.click('#c-close');
await p.click('nav a[href="#setup"]');await p.waitForTimeout(300);await p.screenshot({path:O+'setup.png',fullPage:true});
}if(T==='mob'){p=await mk(390,760,{colorScheme:'dark'});await p.waitForTimeout(2000);await p.screenshot({path:O+'m-home.png'});await over(p,'mhome');
await p.click('#today');await p.waitForTimeout(400);a=[...await ans(p)];for(let c=0;c<a.length;c++)await write(p,'#board',c,a[c],c?-1:2);await p.click('#t-check');await p.waitForTimeout(1500);await p.screenshot({path:O+'m-mark.png'});await over(p,'mdrill');
}if(T==='port'){p=await mk(820,1180);await p.click('#diag');await p.waitForTimeout(400);a=[...await ans(p)];await write(p,'#board',0,a[0]);await p.screenshot({path:O+'port.png'});await over(p,'port');}
await b.close()})();
