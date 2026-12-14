import subprocess, json, os
starts=[(1,'input_part001_p1-29.pdf'),(30,'input_part002_p30-58.pdf'),(59,'input_part003_p59-87.pdf'),(88,'input_part004_p88-116.pdf'),(117,'input_part005_p117-145.pdf'),(146,'input_part006_p146-174.pdf'),(175,'input_part007_p175-203.pdf'),(204,'input_part008_p204-232.pdf'),(233,'input_part009_p233-261.pdf'),(262,'input_part010_p262-285.pdf')]
res={}
for i,(s,f) in enumerate(starts):
    e = starts[i+1][0]-1 if i+1<len(starts) else 285
    for g in range(s,e+1):
        p=g-s+1
        out=subprocess.run(['python3','scripts/detect.py','pdfA/'+f,str(p)],capture_output=True,text=True).stdout
        res[g]={'file':f,'p':p,'boxes':json.loads(out or '[]')}
json.dump(res,open('work/candidates.json','w'))
print(sum(len(v['boxes']) for v in res.values()))
