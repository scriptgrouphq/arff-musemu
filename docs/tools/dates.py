import sys,re,os
g1,g2=int(sys.argv[1]),int(sys.argv[2]); n=int(sys.argv[3]) if len(sys.argv)>3 else 18
txt=''
for g in range(g1,g2+1):
    f='/home/claude/ocrB/B_%03d.txt'%g
    if os.path.exists(f): txt+=' [B%d] '%g+' '.join(x.strip() for x in open(f).read().split('\n') if len(x.strip())>=20)
sents=re.split(r'(?<=[։:.])\s+',txt)
out=[]
pg='?'
for s in sents:
    m=re.findall(r'\[B(\d+)\]',s)
    if m: pg=m[-1]
    if re.search(r'\b(1[89]\d\d|20[0-2]\d)\b',s): out.append('B%s: %s'%(pg,re.sub(r'\[B\d+\]','',s)[:260]))
print('\n'.join(out[:n]))
