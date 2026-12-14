import json, os, sys
sys.path.insert(0,'scripts'); from images_spec import S
from PIL import Image
sel={}
for f in ['work/selected_a.json','work/selected_b.json','work/selected_c.json']: sel.update(json.load(open(f)))
CH=[(13,'Գլուխ 1 · Հայաստանն ու հայ ժողովուրդը'),(35,'Գլուխ 2 · Հ.Յ.Դ.-ի ծնունդն ու կազմաւորումը'),(57,'Գլուխ 3 · Հիմնադիր սերունդը'),(87,'Գլուխ 4 · Ֆետայական շարժումը'),(113,'Գլուխ 5 · Կուկունեանի արշաւանքը'),(135,'Գլուխ 6 · Կազմակերպական կառոյցը (Կարս)'),(151,'Գլուխ 7 · Պանք Օթոմանի գրաւումը'),(175,'Գլուխ 8 · Խանասորի արշաւանքը'),(201,'Գլուխ 9 · Խաթաւինի եւ Ջաղացքի կռիւները'),(221,'Գլուխ 10 · Պշարէ Խալիլի ահաբեկումը'),(245,'Գլուխ 11 · Առաքելոց վանքի կռիւը'),(263,'Գլուխ 12 · Նեւրուզի եւ Խանի խումբերը')]
def sec(g):
    s=''
    for a,t in CH:
        if g>=a: s=t
    return s
out='site/assets/images/archive/A'; os.makedirs(out+'/full',exist_ok=True); os.makedirs(out+'/web',exist_ok=True); os.makedirs(out+'/thumb',exist_ok=True)
recs=[]; reg=[]
for row in S:
    key,iid,kind,title,cap,links,basis=row[:7]; portrait=len(row)>7 and row[7]
    m=sel[key]; g,k=key.split('.')
    im=Image.open('work/hi/%s_%s.png'%(g,k)).convert('RGB')
    W,H=im.size
    full=im.copy(); full.thumbnail((2200,2200)); full.save(f'{out}/full/{iid}.jpg',quality=90,optimize=True)
    web=im.copy(); web.thumbnail((1400,1400)); web.save(f'{out}/web/{iid}.webp',quality=82,method=5)
    th=im.copy(); th.thumbnail((480,480)); th.save(f'{out}/thumb/{iid}.webp',quality=78,method=5)
    src={'w':'DPG-A','file':m['file'],'p':m['p'],'g':m['g'],'pr':m['g']-1,'sec':sec(m['g'])}
    r={'id':iid,'kind':kind,'title':title,'caption':cap,'alt':cap,'src':f'assets/images/archive/A/web/{iid}.webp','thumb':f'assets/images/archive/A/thumb/{iid}.webp','full':f'assets/images/archive/A/full/{iid}.jpg','w':web.size[0],'h':web.size[1],'sw':web.size[0],'links':links,'source':src,'attribution':'«Դաշնակցական պատանիին գիրքը», Ա. հատոր (Հ.Յ.Դ. Լիբանանի Պատանեկան Միութիւններու Ընդհանուր Վարիչ Մարմին, 2003/2005)։ Բնօրինակ լուսանկարչի անունը աղբիւրին մէջ նշուած չէ։'}
    if portrait: r['portrait']=True
    recs.append(r)
    reg.append({'id':iid,'pdf':m['file'],'pdfPage':m['p'],'globalPage':m['g'],'printedPage':m['g']-1,'section':sec(m['g']),'cropFraction':m['box'][:4],'sourcePixels':[W,H],'kind':kind,'title':title,'caption':cap,'identification':{'caption':'printed caption in the source','bio':'placed on the subject\'s biography page in the source; no separate caption','section':'context of the source section'}[basis],'identityVerified': basis=='caption','destinations':links,'colorized_in_source': iid in ('aramian-painting',),'derivatives':[r['full'],r['src'],r['thumb']]})
json.dump({'version':2,'images':recs},open('site/images.json','w'),ensure_ascii=False,indent=1)
os.makedirs('site/docs/research/A',exist_ok=True)
json.dump({'folder':'A','generated':'2026-12-08','method':'Page scans rasterised at 300 dpi; photo regions detected automatically (scripts) and curated by hand; identities taken only from printed captions or the biography page they illustrate.','images':reg},open('site/docs/research/A/image-register.json','w'),ensure_ascii=False,indent=1)
print(len(recs))
