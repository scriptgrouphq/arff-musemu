import json, subprocess, os, sys
from PIL import Image
c=json.load(open('work/candidatesB.json'))
sel=sys.argv[1].split()
os.makedirs('work/hiB',exist_ok=True); os.makedirs('work/capB',exist_ok=True)
out={}
for s in sel:
    g,k=s.split('.'); v=c[g]; b=v['boxes'][int(k)]
    pg='work/hiB/page_%03d.png'%int(g)
    if not os.path.exists(pg):
        subprocess.run(['pdftoppm','-r','300','-f',str(v['p']),'-l',str(v['p']),'-png','-singlefile','pdfB/'+v['file'],pg[:-4]],check=True)
    im=Image.open(pg); W,H=im.size
    x0,y0,x1,y1=int(b[0]*W),int(b[1]*H),int(b[2]*W),int(b[3]*H)
    im.crop((x0,y0,x1,y1)).save('work/hiB/%s_%s.png'%(g,k))
    caps=[]
    for name,box in [('in',(x0,y0+int((y1-y0)*.78),x1,y1)),('below',(max(0,x0-40),y1,min(W,x1+40),min(H,y1+int(H*.09)))),('right',(x1,y0,min(W,x1+int(W*.32)),y1)),('left',(max(0,x0-int(W*.32)),y0,x0,y1))]:
        if box[2]-box[0]<40 or box[3]-box[1]<30: continue
        f='work/capB/%s_%s_%s.png'%(g,k,name); im.crop(box).save(f)
        t=subprocess.run(['tesseract',f,'-','-l','hye','--psm','6'],capture_output=True,text=True).stdout
        t=' '.join(x for x in t.split() )
        caps.append('%s: %s'%(name,t[:260]))
    out[s]={'g':int(g),'file':v['file'],'p':v['p'],'box':b,'px':[x1-x0,y1-y0],'caps':caps}
    print(s, out[s]['px']); [print('   ',x) for x in caps]
json.dump(out,open('work/selB_%s.json'%sys.argv[2],'w'),ensure_ascii=False,indent=1)
