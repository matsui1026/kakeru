// アイコン: 水色の地に白いマス、紺の「書」
const {chromium}=require('playwright');const rows=JSON.parse(require('fs').readFileSync(__dirname+'/../strokes.json'));
const p=rows.find(r=>r[0]==='書')[1].split('|').map(d=>`<path d="${d}"/>`).join('');
(async()=>{const b=await chromium.launch();for(const [f,s] of [['icon-512',512],['icon-192',192],['apple-touch-icon',180]]){const g=await b.newPage({viewport:{width:s,height:s}});
await g.setContent(`<body style="margin:0"><svg width="${s}" height="${s}" viewBox="0 0 512 512" style="display:block"><rect width="512" height="512" fill="#a3d8e0"/><rect x="82" y="82" width="348" height="348" fill="#fff" stroke="#5fb2c2" stroke-width="8"/><path d="M256 86V426M86 256H426" stroke="#86c5d1" stroke-width="4" stroke-dasharray="14 12"/><g transform="translate(98 94) scale(.965)" fill="none" stroke="#10263b" stroke-width="17" stroke-linecap="round" stroke-linejoin="round">${p}</g></svg>`);await g.screenshot({path:__dirname+'/../icons/'+f+'.png'});}await b.close()})()
