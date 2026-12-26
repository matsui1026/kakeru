const {chromium}=require('playwright');const O='/tmp/kakeru/shots/';
const R=require('../recog.js');R.load(JSON.parse(require('fs').readFileSync(__dirname+'/../strokes.json')));
(async()=>{const b=await chromium.launch({proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'localhost'}:undefined});
const c=await b.newContext({viewport:{width:1180,height:820},ignoreHTTPSErrors:true,permissions:['clipboard-read','clipboard-write']});const p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>console.log('ERR',e.message));
const write=async(sel,cell,ch)=>{const box=await p.locator(sel+' .cell').nth(cell).boundingBox(),k=box.width/327;for(const d of R.DB.get(ch).paths){const q=R.resample(R.flatten(d),9);await p.mouse.move(box.x+q[0][0]*k,box.y+q[0][1]*k);await p.mouse.down();for(const [x,y] of q)await p.mouse.move(box.x+x*k,box.y+y*k);await p.mouse.up();}};
await p.goto('http://localhost:8123/index.html');await p.waitForTimeout(1500);
await write('#tryboard',1,'諾');await p.click('#trycheck');await p.waitForTimeout(1200);console.log('hero:',await p.textContent('#trymsg'),'/',await p.textContent('#trycheck'));await p.screenshot({path:O+'hero.png'});
// 単語帳 → 1語練習、似た字
const one=async(q,wr)=>{await p.click('nav a[href="#words"]');await p.fill('#find',q);await p.locator('#list button').first().click();await p.click('#c-write');for(let i=0;i<wr.length;i++)await write('#board',i,wr[i]);await p.click('#t-check');await p.waitForTimeout(900);console.log(q,'←',wr,await p.textContent('.verdict strong'),(await p.textContent('.note')).trim());};
await one('端末','端未');await p.screenshot({path:O+'look.png'});
await p.click('[data-ok="1"]');console.log('next label after override:',await p.textContent('#t-next'));
await p.click('#t-trace');await p.waitForTimeout(200);await p.screenshot({path:O+'trace.png'});await p.click('#t-next');console.log('result',await p.textContent('#result h1'));await p.click('#r-home');
await one('切磋琢磨','切磋琢磨');await p.screenshot({path:O+'four.png'});await p.click('#quit');console.log('view after quit',await p.evaluate(()=>location.hash));if(await p.locator('#r-home').isVisible())await p.click('#r-home');
// 中断と再開・ヒント・ペン使用中の手のひら
await p.click('#today');await p.click('#t-hint');await p.waitForTimeout(100);await p.screenshot({path:O+'hint.png'});
console.log('strokes',await p.evaluate(()=>{const c=document.querySelector('#board canvas'),r=c.getBoundingClientRect(),f=(t,type,id,x)=>c.dispatchEvent(new PointerEvent(t,{pointerType:type,pointerId:id,clientX:r.left+x,clientY:r.top+90,pressure:.5,bubbles:true,button:0}));
 const n=()=>!document.querySelector('#t-undo').disabled; f('pointerdown','pen',7,60);f('pointermove','pen',7,120);f('pointerup','pen',7,120);const a=n();document.querySelector('#t-undo').click();const z=n();f('pointerdown','touch',8,60);f('pointermove','touch',8,120);f('pointerup','touch',8,120);return [a,z,n()]}),'(pen draws / undone / palm ignored)');
await p.click('#quit');console.log('resume visible',await p.locator('#resume').isVisible());await p.click('#resume');console.log('drill',await p.locator('#drill').isVisible());await p.click('#quit');
await p.click('nav a[href="#setup"]');await p.click('#copy');console.log(await p.textContent('#movemsg'));const code=await p.inputValue('#code');console.log(code.slice(0,160));
await p.click('#wipe');await p.click('#wipe');await p.fill('#code',code);await p.click('#restore');console.log(await p.textContent('#movemsg'));
await p.reload();await p.waitForTimeout(800);await p.click('nav a[href="#home"]');console.log('persist',await p.evaluate(()=>document.querySelectorAll('.map i.b').length));
// 実力診断を白紙で通す
await p.click('#diag');for(let i=0;i<12;i++){await p.click('#t-check');await p.click('#t-next');}console.log('diag',await p.textContent('#result h1'));await p.screenshot({path:O+'diag.png'});
for(const w of [360,700]){await p.setViewportSize({width:w,height:740});for(const h of ['home','words','setup']){await p.evaluate(h=>location.hash=h,h);await p.waitForTimeout(150);const r=await p.evaluate(()=>document.documentElement.scrollWidth);if(r>w)console.log('OVERFLOW',w,h,r)}}
await b.close()})().catch(e=>{console.log(e.message);process.exit(1)});
