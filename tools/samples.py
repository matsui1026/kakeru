import re,glob,json,gzip
D='/tmp/kakeru/dl/tegaki_tegaki/tegaki-lab/data/'
o={}
for name,g in dict(native=D+'*/japanese-native1/*/*.xml',learner=D+'*/japanese-learner1/*/*.xml',latin=D+'eval/latin-writer1/*/*.xml',tomoe=D+'train/tomoe-ja-kanji/s1/*.gz').items():
    r=[]
    for f in glob.glob(g):
        s=(gzip.open if f.endswith('gz') else open)(f,'rt',encoding='utf8').read(); c=re.search(r'<utf8>(.+?)</utf8>',s)
        if not c: continue
        st=[[ [int(x),int(y)] for x,y in re.findall(r'x="(-?\d+)" y="(-?\d+)"',q)] for q in s.split('<stroke>')[1:]]
        st=[q for q in st if q]
        if st: r.append([c.group(1),st])
    o[name]=r; print(name,len(r))
json.dump(o,open('/tmp/kakeru/samples.json','w'))
