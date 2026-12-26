import re,json,os
from parse import words,lv,D
need=[k for k,n in lv.items() if n<=4 and len(k)==1]
need=sorted(set(need)|set('填')|{c for w in words for c in w['a']})
num=re.compile(r'[MmCcSsLlHhVvZzQqTt]|-?\d*\.?\d+(?:e-?\d+)?')
def parse(d):
    t=num.findall(d);i=0;x=y=0;cmd='';px=py=None;out=[]
    def n():
        nonlocal i; v=float(t[i]);i+=1;return v
    while i<len(t):
        if t[i].isalpha(): cmd=t[i];i+=1
        r=cmd.islower();c=cmd.upper();ox,oy=(x,y) if r else (0,0)
        if c=='M': x,y=n()+ox,n()+oy;out.append(('M',x,y));cmd='l' if r else 'L';px=None
        elif c=='C':
            a=[n() for _ in range(6)];a=[v+(ox if k%2==0 else oy) for k,v in enumerate(a)]
            out.append(('C',*a));px,py=a[2],a[3];x,y=a[4],a[5]
        elif c=='S':
            a=[n() for _ in range(4)];a=[v+(ox if k%2==0 else oy) for k,v in enumerate(a)]
            c1=(2*x-px,2*y-py) if px is not None else (x,y)
            out.append(('C',*c1,*a));px,py=a[0],a[1];x,y=a[2],a[3]
        elif c=='L': 
            a=n()+ox,n()+oy; out.append(('C',x,y,*a,*a));x,y=a;px=None
        else: raise Exception(cmd+d)
    return out
S=3
def enc(d):
    o='';X=Y=0
    for c in parse(d):
        v=[round(k*S) for k in c[1:]]
        if c[0]=='M': o+='M%d,%d'%(v[0],v[1]);X,Y=v
        else:
            r=[v[k]-(X if k%2==0 else Y) for k in range(6)]
            o+=('c' if 'c' not in o else ' ')+' '.join(map(str,r)); X,Y=v[4],v[5]
    return o.replace(' -','-')
rows=[]
for k in need:
    f=D+'kvg/kanji/%05x.svg'%ord(k)
    if not os.path.exists(f): print('missing',k);continue
    s=open(f,encoding='utf8').read()
    rows.append([k,'|'.join(enc(d) for d in re.findall(r'<path[^>]* d="([^"]+)"',s))])
open('../strokes.json','w',encoding='utf8').write('[\n'+',\n'.join(json.dumps(r,ensure_ascii=False) for r in rows)+'\n]\n')
print(len(rows),os.path.getsize('../strokes.json'), rows[0])
for c in '捗牙瓦遜謙填餌箋彙塞':
    r=[x for x in rows if x[0]==c]; print(c,r[0][1].count('|')+1 if r else None,end=' ')
