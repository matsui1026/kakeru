import json,re,sys,collections
D='/tmp/kakeru/dl/'
lv={}
for l in json.load(open(D+'hoffmannjp_kanken-json/kanken.json')):
    n={'5':0,'4':1,'3':2,'pre-2':3,'2':4,'pre-1':5,'1':6}.get(l['level'],0)
    for k in l['kanjiList']: lv.setdefault(k,n)
words=[];seen={};bad=[]
for i,line in enumerate(open('words.txt',encoding='utf8'),1):
    line=line.strip()
    if not line or line[0]=='#': continue
    p=line.split('|')
    if len(p)!=5: bad.append((i,'cols',line));continue
    a,y,s,n,g=p
    if g=='skip': continue
    m=re.findall(r'\[(.+?)\]',s)
    if m!=[a]: bad.append((i,'mark',line))
    if any(c in s.replace('['+a+']','') for c in a): bad.append((i,'leak',a,s))
    if a in seen: bad.append((i,'dup',a))
    seen[a]=1
    m=re.match(r'^(.+?)(?:\((.+)\))?$',y); yomi,oku=m.group(1),m.group(2) or ''
    if oku and not s.split(']')[1]: bad.append((i,'oku',a))
    L=min(5,max(4 if c=='填' else lv.get(c,9) for c in a))
    words.append(dict(a=a,y=yomi,o=oku,s=s,n=n,g=g,l=L))
if __name__=='__main__':
    for b in bad: print(b)
    print(len(words),sorted(collections.Counter(w['l'] for w in words).items()),collections.Counter(w['g'] for w in words))
    for k in range(10):
        r=[w['a'] for w in words if w['l']==k]
        if r: print(k,' '.join(r))
