import json
from parse import words
with open('../words.js','w',encoding='utf8') as f:
    f.write('// 出題データ: [答え, 読み, 送り仮名, 例文, 意味・使いどころ, 場面, 級(0=5級 … 5=準1級以上)]\nconst WORDS = [\n')
    for w in words: f.write(json.dumps([w['a'],w['y'],w['o'],w['s'],w['n'],w['g'],w['l']],ensure_ascii=False)+',\n')
    f.write('];\n')
print(len(words))
