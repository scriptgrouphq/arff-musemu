import asyncio, json, re, sys
from playwright.async_api import async_playwright
BASE = 'http://localhost:8080/'
CH = '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'
VP = {'desktop': (1440, 900), 'laptop': (1280, 760), 'tablet': (820, 1180), 'mobile': (390, 844)}
ROUTES = ['#/people/sepuh', '#/people/vratsian', '#/archive/khrimian-hayrik', '#/home', '#/library', '#/library/e2_4', '#/library/b_persia', '#/people', '#/people/ruben', '#/people/manukian',
          '#/people/areshian', '#/places', '#/places/van', '#/map', '#/archive', '#/about', '#e2_6', '#p3']
results, fails = [], []
def ok(name, cond, info=''):
    results.append((name, bool(cond)))
    if not cond: fails.append(f'{name} {info}')

LATIN_JS = r"""() => {
  const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode; const el = n.parentElement; if (!el) continue;
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('[hidden],script,style,code')) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const m = n.textContent.match(/[A-Za-z]{2,}/g); if (m) out.push(m.join(' ') + ' @' + el.tagName + '.' + el.className); }
  ['title','aria-label','placeholder','alt'].forEach(a => document.querySelectorAll('['+a+']').forEach(e => { if (/[A-Za-z]{3,}/.test(e.getAttribute(a)) && !e.closest('[hidden]')) out.push(a + ':' + e.getAttribute(a)); }));
  return out.slice(0, 15); }"""

async def run():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CH, args=['--no-sandbox'])
        for vn, (w, h) in VP.items():
            ctx = await b.new_context(viewport={'width': w, 'height': h})
            pg = await ctx.new_page()
            errs, bad = [], []
            pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('response', lambda r: r.status >= 400 and bad.append(f'{r.status} {r.url}'))
            await pg.goto(BASE + '?skip'); await pg.wait_for_function('window.__ready===true', timeout=60000)
            for r in ROUTES:
                await pg.evaluate(f'location.hash="{r}"'); await pg.wait_for_timeout(900)
                lat = await pg.evaluate(LATIN_JS)
                ok(f'{vn} {r} no-latin', not lat, lat)
                bt = await pg.evaluate('document.getElementById("brand").getBoundingClientRect().bottom')
                ok(f'{vn} {r} header intact', bt <= 56, bt)
                ow = await pg.evaluate('document.documentElement.scrollWidth - innerWidth')
                ok(f'{vn} {r} no-hscroll', ow <= 1, ow)
                if vn == 'desktop' or vn == 'mobile':
                    await pg.screenshot(path=f'/tmp/qa_{vn}_{ROUTES.index(r)}.png')
            body = await pg.evaluate('document.body.innerText')
            ok(f'{vn} no chronology', 'Ժամանակագրութիւն' not in body)
            ok(f'{vn} console clean', not errs, errs[:5])
            ok(f'{vn} assets ok', not bad, bad[:5])
            await ctx.close()
        # functional checks (desktop)
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}); pg = await ctx.new_page()
        await pg.goto(BASE + '?skip'); await pg.wait_for_function('window.__ready===true', timeout=60000)
        ok('nav has 7 items', await pg.locator('nav a, nav button').count() >= 7)
        ok('no theme toggle', await pg.locator('#bTheme').count() == 0)
        await pg.evaluate('location.hash="#/library"'); await pg.wait_for_timeout(800)
        n0 = await pg.locator('.book').count(); ok('library 92 stories', n0 == 92, n0)
        ok('archive has 68 images', await pg.evaluate('__arf.state.archive.length') == 68)
        await pg.fill('.fbar input[type=search]', 'Սուլուխ'); await pg.wait_for_timeout(500)
        n1 = await pg.locator('.book:visible').count(); ok('library search filters', 0 < n1 < n0, n1)
        await pg.evaluate('location.hash="#/people"'); await pg.wait_for_timeout(800)
        names = await pg.locator('.profile b, .profile h3').all_inner_texts()
        ok('people no Aram duplicate', sum('Արամ Մանուկեան' in x for x in names) == 1, sum('Արամ Մանուկեան' in x for x in names))
        ok('people no Kajaznuni duplicate', sum('Քաջազնունի' in x for x in names) == 1)
        await pg.evaluate('location.hash="#/people/manukian"'); await pg.wait_for_timeout(700)
        ok('alias route resolves', 'Արամ Մանուկեան' in await pg.evaluate('document.body.innerText'))
        await pg.evaluate('location.hash="#/library/e2_6"'); await pg.wait_for_timeout(800)
        t = await pg.evaluate('document.body.innerText')
        ok('story shows Folder B narrative', 'Մեսրոպ' in t and 'Մաուզեր' in t); ok('story has DPG-B citation', await pg.evaluate('document.querySelector(".story .refs").textContent.includes("Բ.")'))
        await pg.evaluate('location.hash="#/map"'); await pg.wait_for_timeout(1500)
        await pg.click('#mlToggle'); await pg.wait_for_timeout(300)
        ok('map layers panel opens', await pg.locator('#mlPanel').is_visible())
        await pg.click('[data-ml="all-off"]'); await pg.wait_for_timeout(300)
        hidden = await pg.evaluate('__arf.atlas.placeVisible ? __arf.state.places.filter(p=>!__arf.atlas.placeVisible(p)).length : 0')
        ok('hide all cities works', hidden > 0, hidden)
        await pg.click('[data-ml="all-on"]')
        await pg.screenshot(path='/tmp/qa_map.png')
        await pg.evaluate('location.hash="#/archive/khrimian-hayrik"'); await pg.wait_for_timeout(800)
        ok('viewer opens on archive deep link', await pg.evaluate('__arf.viewer.isOpen'))
        await pg.evaluate('location.hash="#/people"'); await pg.wait_for_timeout(800)
        ok('viewer closes when leaving archive', not await pg.evaluate('__arf.viewer.isOpen'))
        await ctx.close()
        ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce'); pg = await ctx.new_page()
        await pg.goto(BASE + '?skip'); await pg.wait_for_function('window.__ready===true', timeout=60000)
        ok('reduced motion: no motion-ok', not await pg.evaluate('document.documentElement.classList.contains("motion-ok")'))
        await b.close()
    print(f'{sum(r for _, r in results)}/{len(results)} passed')
    for f in fails: print('FAIL', f)
asyncio.run(run())
