
const R=require('../recog.js'),fs=require('fs');R.load(JSON.parse(fs.readFileSync('../strokes.json')));
const S=JSON.parse(fs.readFileSync('/tmp/kakeru/samples.json'));
const [,,set,part]=process.argv;const strict=process.argv[4]==='s';
let L=S[set].filter(([c])=>R.has(c));if(set==='tomoe')L=L.filter((_,i)=>i%6==part);
const by={};for(const [c,s] of S.tomoe)by[c]=s;
const cnt=()=>({ok:0,near:0,ng:0});const A=cnt(),D=cnt(),X=cnt(),W=cnt();let t=0,nt=0,ord=0;const rej=[],pass=[];
L.forEach(([c,s],i)=>{let t0=performance.now();const j=R.judge(c,s,strict);t+=performance.now()-t0;nt++;A[j.verdict]++;if(j.order)ord++;if(j.verdict!='ok')rej.push(c+j.verdict[1]+(j.look||'')+'m'+j.missing.length+'e'+j.extra.length+'o'+j.off.length+'c'+j.cost.toFixed(2));
 if(j.verdict==='ok'&&s.length>3){const k=(i*7)%s.length;const d=R.judge(c,s.filter((_,q)=>q!==k),strict);D[d.verdict]++;if(d.verdict=='ok')pass.push(c+(k+1));}
 // 無関係の字
 const o=L[(i+37)%L.length];if(o[0]!==c)W[R.judge(o[0],s,strict).verdict]++;});
const P=['未末','土士','侍待','綱網','径経','微徴','複復','衡衝','貧貪','璧壁','幣弊','偏遍','撤徹','倒到','積績','職織','険検','検験','巨臣','専恵','矛予','己已','大太','問間','粉紛','抱泡','遂逐','輪輸','哀衷','享亨','捕補','抑仰','陪賠','嬢譲','慨概','堀掘','逮建','拘抱','摘滴','裁栽','載戴','侯候','殻穀','帥師','斉斎','薄簿','隠穏','環還','卸御','弔弟'];
const bad=[];if(part==0||set!=='tomoe')for(const [a,b] of P)for(const [x,y] of [[a,b],[b,a]])if(by[x]&&R.has(y)){const j=R.judge(y,by[x],strict);X[j.verdict]++;if(j.verdict=='ok')bad.push(x+'→'+y)}
console.log(set,part||'',nt,'correct',JSON.stringify(A),'1画抜き',JSON.stringify(D),'似た字',JSON.stringify(X),'別の字',JSON.stringify(W),'order',ord,(t/nt).toFixed(1)+'ms\n  rej',rej.slice(0,14).join(' '),'\n  抜き素通り',pass.slice(0,14).join(' '),'\n  似字素通り',bad.join(' '));
