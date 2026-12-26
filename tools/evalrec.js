const R=require('../recog.js'),fs=require('fs');R.load(JSON.parse(fs.readFileSync('../strokes.json')));
const S=JSON.parse(fs.readFileSync('/tmp/kakeru/samples.json'));
const only=process.argv[2],part=+process.argv[3]||0;for(const k in S){if(k!==only)continue;let L=S[k].filter(([c])=>R.has(c));if(k==='tomoe')L=L.filter((_,i)=>i%6===part);let ok=0,t5=0,sc=0,t=Date.now(),bad=[],ratios=[];
 for(const [c,s] of L){const r=R.rank(s,2,6);if(r[0]&&r[0][0]===c)ok++;else bad.push(c+(r[0]?r[0][0]:'-')+(s.length-R.DB.get(c).n||''));if(r.some(x=>x[0]===c))t5++;if(s.length===R.DB.get(c).n)sc++;const m=R.match(R.prep(s),R.template(c).k);ratios.push(m.cost)}
 ratios.sort((a,b)=>a-b);const q=p=>ratios[Math.floor(ratios.length*p)]?.toFixed(3);
 console.log(k,L.length,'top1',(ok/L.length).toFixed(3),'top6',(t5/L.length).toFixed(3),'samecount',(sc/L.length).toFixed(3),'cost q50/90/97',q(.5),q(.9),q(.97),((Date.now()-t)/L.length).toFixed(1)+'ms',bad.slice(0,40).join(' '))}
