// 実物の server/Code.gs を擬似スプレッドシート上で動かし、2 台の端末をつないで確かめる
const {chromium}=require('playwright'),vm=require('vm'),fs=require('fs'),http=require('http'),crypto=require('crypto'),assert=require('assert');
const O='/tmp/kakeru/shots/';let data={},down=false,hits=0;
const ctx=vm.createContext({PropertiesService:{getScriptProperties:()=>({getProperties:()=>({...data}),setProperties:o=>{for(const k in o){assert(Buffer.byteLength(o[k])<=9000);data[k]=o[k]}},deleteProperty:k=>{delete data[k]}})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},Utilities:{DigestAlgorithm:{SHA_256:1},computeDigest:(_,s)=>crypto.createHash('sha256').update(s).digest(),base64EncodeWebSafe:b=>b.toString('base64url')},ContentService:{MimeType:{JSON:1},createTextOutput:s=>({setMimeType:()=>s})}});
vm.runInContext(fs.readFileSync(__dirname+'/../server/Code.gs','utf8'),ctx);
http.createServer((q,r)=>{let b='';q.on('data',d=>b+=d).on('end',()=>{hits++;if(down)return q.socket.destroy();r.setHeader('Access-Control-Allow-Origin','*');r.end(ctx.doPost({postData:{contents:b}}))})}).listen(8124);
const post=o=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(o)}}));
(async()=>{const br=await chromium.launch();
const dev=async(w,h)=>{const c=await br.newContext({viewport:{width:w,height:h},serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});await c.route(/config\.js/,r=>r.fulfill({contentType:'text/javascript',body:'const SYNC_URL="http://localhost:8124/exec";'}));await c.route(/googleapis|gstatic/,r=>r.abort());const p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>console.log('ERR',e.message));await p.goto('http://localhost:8123/index.html');return p};
const st=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('kakeru.v1'))),set=p=>p.click('nav a[href="#setup"]');
const one=async(p,q,ok)=>{await p.click('nav a[href="#words"]');await p.fill('#find',q);await p.click('#list button[data-w="'+q+'"]');await p.click('#c-write');await p.click('#t-check');if(ok)await p.click('[data-ok="1"]');for(;;){await p.click('#t-next');if(await p.locator('#result').isVisible())break;await p.click('#t-check')}await p.click('#r-home')};
const synced=async p=>{await set(p);await p.click('#sync-now');await p.waitForFunction(()=>/最後の同期/.test(document.querySelector('#syncstate').textContent))};
const A=await dev(1180,820),B=await dev(390,760);
// 旧版のコード(時刻なし)を A に取り込む
await set(A);await A.fill('#code',JSON.stringify({kakeru:1,rec:{端末:{s:1,n:3,k:2,d:20814},契約:{s:0,n:1,k:0,d:20813}},days:{'2026-12-24':3},start:2,first:'2026-12-20',entry:'2027-04-05'}));await A.click('#restore');console.log(await A.textContent('#movemsg'));
await A.click('#sync-new');await A.waitForFunction(()=>/最後/.test(document.querySelector('#syncstate').textContent));const code=await A.textContent('#synccode');console.log('code',code,'chunks',Object.keys(data).length);await A.screenshot({path:O+'s-on.png'});
await one(B,'承諾',true);await set(B);await B.screenshot({path:O+'s-off.png'});
await B.fill('#joincode','2222-2222-2222-2222');await B.click('#sync-join');await B.waitForFunction(()=>/見つかりません/.test(document.querySelector('#joinmsg').textContent));assert(!(await st(B)).key);
await B.fill('#joincode','abc');await B.click('#sync-join');await B.waitForFunction(()=>/16文字/.test(document.querySelector('#joinmsg').textContent));
await B.fill('#joincode',code.toLowerCase());await B.click('#sync-join');await B.waitForFunction(()=>/最後の同期/.test(document.querySelector('#syncstate').textContent));
let b=await st(B);assert.deepEqual(Object.keys(b.rec).sort(),['契約','承諾','端末'].sort());assert.equal(b.set.entry,'2027-04-05');assert.equal(b.start,2);assert.equal(b.rec.端末.n,3);console.log('B merged ok');
await synced(A);let a=await st(A);assert(a.rec.承諾);console.log('A got B ok');
// 圏外で練習 → 復帰
down=true;await one(B,'端末',true);await set(B);await B.click('#sync-now');await B.waitForFunction(()=>/通信できません/.test(document.querySelector('#syncstate').textContent));assert(Object.keys((await st(B)).dirty).length>0);
await one(A,'契約',true).catch(e=>{throw e});down=false;await synced(B);await synced(A);await synced(B);a=await st(A);b=await st(B);assert.deepEqual(a.rec,b.rec);assert.equal(a.rec.端末.n,4);assert.equal(a.rec.契約.n,2);assert.equal(Object.keys(a.dirty).length+Object.keys(b.dirty).length,0);console.log('offline merge ok');
// 書いた字の共有
await B.evaluate(()=>location.hash='home');await B.waitForTimeout(200);console.log('home note:',await B.textContent('#syncnote'),'/',await B.textContent('#count'));
// 消去は全端末へ、その後の練習は残る
await set(A);await A.click('#wipe');await A.click('#wipe');await A.waitForTimeout(3300);await synced(A);await synced(B);assert.deepEqual((await st(B)).rec,{});await one(B,'契約',true);await synced(B);await synced(A);assert.deepEqual(Object.keys((await st(A)).rec),['契約']);console.log('wipe ok');
await A.reload();await A.waitForTimeout(500);assert.equal(Object.keys((await st(A)).rec).length,1);
await set(B);await B.click('#sync-leave');assert(!(await st(B)).key&&(await st(B)).rec.契約);console.log('leave ok');
// 不正な入力
console.log(post({key:'x'}).error,post({key:'2'.repeat(16),items:{'__proto__x':{t:1},'w:<b>':{t:0},'zz':{t:5}}}),ctx.doPost({postData:{contents:'{'}}));
// 全 369 語
data={};const big={};for(let i=0;i<200;i++)big['w:'+String.fromCharCode(0x4e00+i)]={t:5+i,s:1,d:20814,n:3,k:2};let r=post({key:'A'.repeat(16),since:0,items:big});assert.equal(r.rev,1);r=post({key:'A'.repeat(16),since:0,items:{}});assert.equal(Object.keys(r.items).length,200);r=post({key:'B'.repeat(16),since:0,items:{}});assert.equal(Object.keys(r.items).length,0);{const m={};for(let i=0;i<400;i++)m['w:'+String.fromCharCode(0x4e00+i)+'字字字']={t:Date.now(),s:1,d:20814,n:33,k:22};r=post({key:'C'.repeat(16),items:m});assert(r.ok);const sz=Object.values(data).join('').length;let users=2,q=0;for(const c of 'DEFGHJKLMNPQRSTUVW'){const z=post({key:c.repeat(16),items:m});if(z.ok)users++;else{q=z.error;break}}console.log('full-user bytes',sz,'users until full',users,q);r=post({key:'C'.repeat(16),since:r.rev,items:{'w:一':{t:1}}});assert(r.ok)}
console.log('isolation ok, requests',hits);
await br.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,600));process.exit(1)});
