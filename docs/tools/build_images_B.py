# Folder B archival images -> site/assets/images/archive/B + images.json + docs/research/B/image-register.json
import json, os
from PIL import Image
os.chdir('/home/claude')
sel = json.load(open('work/selB_all.json'))
A = 'Դաշնակցական պատանիին գիրքը, Բ. հատոր'
SEC = {1: "Սասունի երկրորդ ապստամբութիւնը (1904)", 2: "Սուլթան Համիտի մահափորձը (1905)", 3: "Եկեղեցական կալուածներու պաշտպանութիւնը (1903)",
       4: "Հայ-թաթարական կռիւները (1905–1906)", 5: "Ազատագրական շարժումներու հետ գործակցութիւն", 6: "Սուլուխի կռիւը (1907)",
       7: "Հայկական Ցեղասպանութիւնը", 8: "Հայաստանի Հանրապետութիւնը", 9: "Սփիւռքը", 10: "Արցախ"}
def chap(g):
    for lim, ch in ((34, 1), (62, 2), (82, 3), (111, 4), (137, 5), (170, 6), (204, 7), (237, 8), (268, 9)):
        if g < lim: return ch
    return 10
# key, id, kind, title, caption, links, basis, portrait, crop(top,bottom fraction)
S = [
 ("29.0", "sepuh-portrait-01", "person", "Սեպուհ (Արշակ Ներսէսեան)", "Սեպուհ՝ փամփշտակալներով, գիրքի իրեն նուիրուած կենսագրական էջէն։", {"person": ["sepuh"]}, "bio", True, None),
 ("68.0", "khrimian-hayrik", "person", "Խրիմեան Հայրիկ", "Մկրտիչ Ա. Խրիմեան՝ Հայրիկ, որ 1903-ին մերժեց եկեղեցական կալուածներու բռնագրաւումը։", {"event": ["e2_2"]}, "caption", False, None),
 ("71.0", "khecho-portrait-01", "person", "Դաշնակցական Խեչօ", "Դաշնակցական Խեչօ (Խաչատուր Ամիրեան)։", {"person": ["khecho"], "event": ["e2_5"]}, "caption", True, None),
 ("70.1", "keri-khecho-group-b", "military", "Քեռի, Դաշնակցական Խեչօ եւ զինակից մը", "Զինեալ խմբապետներ. մակագրութիւնը կը յիշէ Քեռին եւ Դաշնակցական Խեչոն. դիրքերը աղբիւրին մէջ ընթեռնելի չեն։", {"person": ["khecho", "keri"], "event": ["b_persia"]}, "caption", False, None),
 ("115.0", "koms-ishkhan", "group", "Կոմս եւ Իշխան", "Կոմս (Վահան Փափազեան) եւ Իշխան՝ Վասպուրականի մէջ քիւրտերու հետ համերաշխութեան աշխատանք տանող գործիչներ։", {"person": ["papazian", "ishkhan"]}, "caption", False, None),
 ("47.0", "areshian-group", "group", "Ռուբինա Արէշեանի կենսագրութեան լուսանկարը", "Լուսանկար Ռուբինա Արէշեան-Օհանջանեանի կենսագրական էջէն. անուանումները աղբիւրին մէջ ընթեռնելի չեն։", {"person": ["areshian"]}, "bio", False, None),
 ("161.0", "ruben-portrait-01", "person", "Ռուբէն Տէր Մինասեան", "Ռուբէն Տէր Մինասեան՝ իր կենսագրական էջին պատկերը։", {"person": ["ruben"], "event": ["e2_6"]}, "bio", True, (0, .60)),
 ("224.1", "kajaznuni-portrait-b", "person", "Յովհաննէս Քաջազնունի", "Յովհաննէս Քաջազնունի, Հայաստանի Հանրապետութեան առաջին վարչապետը։", {"person": ["kajaznuni"]}, "caption", False, (.13, 1)),
 ("226.0", "ohanjanian-portrait-01", "person", "Համօ Օհանջանեան", "Համօ Օհանջանեան, Հանրապետութեան երրորդ վարչապետը՝ իր կենսագրական էջին պատկերը։", {"person": ["ohanj"]}, "bio", True, None),
 ("228.0", "vratsian-portrait-01", "person", "Սիմոն Վրացեան", "Սիմոն Վրացեան, Հանրապետութեան վերջին վարչապետը՝ իր կենսագրական էջին պատկերը։", {"person": ["vratsian"], "event": ["e4_12"]}, "bio", True, None),
 ("245.0", "nzhdeh-portrait-b", "person", "Գարեգին Նժդեհ", "Գարեգին Նժդեհ՝ զինուորական համազգեստով, գիրքի իրեն նուիրուած բաժնէն։", {"person": ["nzhdeh"]}, "bio", False, None),
 ("241.0", "hambik-sassounian", "person", "Համբիկ Սասունեան", "Համբիկ Սասունեան, որ 1975–1985 շրջանի զինեալ պայքարի դէմքերէն կը յիշուի։", {"event": ["e6_12"]}, "caption", False, None),
 ("272.0", "krpeyan-portrait-b", "person", "Թաթուլ Կրպէեան", "Թաթուլ Կրպէեան՝ իր կենսագրական էջին պատկերը։", {"person": ["krpeyan"], "event": ["e7_2"]}, "bio", True, None),
 ("273.0", "bakhshian-portrait-01", "person", "Վարդան Բախշեան", "Վարդան Բախշեան՝ իր կենսագրական էջին պատկերը։", {"person": ["bakhshian"]}, "bio", True, None),
 ("275.0", "mosiyan-portrait-01", "person", "Մերուժան Մոսիյեան", "Մերուժան Մոսիյեան՝ իր կենսագրական էջին պատկերը։", {"person": ["mosiyan"]}, "bio", True, None),
 ("276.0", "ghoulyan-portrait-b", "person", "Աշոտ «Բեկոր» Ղուլեան", "Աշոտ «Բեկոր» Ղուլեան՝ իր կենսագրական էջին պատկերը։", {"person": ["ghoulyan"]}, "bio", True, None),
 ("278.0", "gharibian-portrait-01", "person", "Արթուր Ղարիպեան", "Արթուր Ղարիպեան՝ իր կենսագրական էջին պատկերը։", {"person": ["gharibian"]}, "bio", True, None),
 ("279.1", "ghevondian-portrait-01", "person", "Պետօ Ղեւոնդեան", "Պետօ Ղեւոնդեան՝ իր կենսագրական էջին պատկերը։", {"person": ["ghevondian"], "event": ["e7_3"]}, "bio", True, (.07, 1)),
]
out = 'site/assets/images/archive/B'
for d in ('full', 'web', 'thumb'): os.makedirs(f'{out}/{d}', exist_ok=True)
imgs = json.load(open('site/images.json'))
have = {r['id'] for r in imgs['images']}
recs, reg = [], []
for key, iid, kind, title, cap, links, basis, portrait, crop in S:
    assert iid not in have, iid
    m = sel[key]; g, k = key.split('.')
    im = Image.open(f'work/hiB/{g}_{k}.png').convert('RGB')
    if crop: im = im.crop((0, int(crop[0] * im.height), im.width, int(crop[1] * im.height)))
    full = im.copy(); full.thumbnail((2200, 2200)); full.save(f'{out}/full/{iid}.jpg', quality=90)
    web = im.copy(); web.thumbnail((1400, 1400)); web.save(f'{out}/web/{iid}.webp', quality=82, method=5)
    th = im.copy(); th.thumbnail((480, 480)); th.save(f'{out}/thumb/{iid}.webp', quality=78, method=5)
    src = {'w': 'DPG-B', 'file': m['file'], 'p': m['p'], 'g': m['g'], 'sec': SEC[chap(m['g'])]}
    r = {'id': iid, 'kind': kind, 'title': title, 'caption': cap, 'alt': cap, 'src': f'assets/images/archive/B/web/{iid}.webp',
         'thumb': f'assets/images/archive/B/thumb/{iid}.webp', 'full': f'assets/images/archive/B/full/{iid}.jpg',
         'w': web.size[0], 'h': web.size[1], 'sw': web.size[0], 'links': links, 'source': src,
         'attribution': f'«{A}» (Հ.Յ.Դ. Լիբանանի Պատանեկան Միութիւններու Ընդհանուր Վարիչ Մարմին)։ Բնօրինակ լուսանկարչի անունը աղբիւրին մէջ նշուած չէ։'}
    if portrait: r['portrait'] = True
    recs.append(r)
    reg.append({'id': iid, 'pdf': m['file'], 'pdfPage': m['p'], 'globalPage': m['g'], 'section': SEC[chap(m['g'])], 'cropFraction': m['box'][:4],
                'extraCrop': crop, 'kind': kind, 'title': title, 'caption': cap,
                'identification': {'caption': 'printed caption in the source', 'bio': "placed on the subject's biography page in the source; no separate legible caption"}[basis],
                'identityVerified': basis == 'caption', 'destinations': links, 'derivatives': [r['full'], r['src'], r['thumb']]})
# Folder A photo already shows Khecho: link it to the new record too
for r in imgs['images']:
    if r['id'] == 'keri-khecho':
        r['links'].setdefault('person', [])
        if 'khecho' not in r['links']['person']: r['links']['person'].append('khecho')
imgs['images'].extend(recs)
json.dump(imgs, open('site/images.json', 'w'), ensure_ascii=False, indent=1)
os.makedirs('site/docs/research/B', exist_ok=True)
json.dump({'folder': 'B', 'generated': '2026-12-13', 'method': 'Page scans rasterised at 300 dpi; photo regions detected automatically and curated by hand; identities taken only from printed captions or the biography page the image illustrates. Unidentifiable images (no legible caption, not on a biography page) were not used.', 'images': reg},
          open('site/docs/research/B/image-register.json', 'w'), ensure_ascii=False, indent=1)
print(len(recs), len(imgs['images']))
