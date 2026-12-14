# Renders map covers for every story (event) and place with the site's own atlas.
import asyncio, base64, json, os, sys
from playwright.async_api import async_playwright
OUT = '/home/claude/site/assets/images/covers'
JS = r'''
async ({kind, ids, w, h}) => {
  const { Atlas } = await import('/assets/js/atlas.js');
  const S = window.__arf.state, app = window.__arf.app;
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;z-index:9999`;
  const cv = document.createElement('canvas'); host.appendChild(cv); document.body.appendChild(host);
  const out = {};
  for (const id of ids) {
    const a = new Atlas(cv, { geoLo: app.geoLo, geoHi: app.geoHi, interactive: false, labels: true, compact: false, minZoom: 2, maxZoom: 11 });
    a.dpr = 1.5; a.active = true; a.resize();
    a.setPlaces(S.places);
    a.setShowModern(false);
    if (kind === 'ev') {
      const e = S.events.find((x) => x.id === id);
      a.setYear(e.y, true);
      a.setEvents([e], 0);
      a.setFlag(false);
      a.setView({ lon: e.lon, lat: e.lat, zoom: Math.min(8.2, Math.max(5.4, (e.z || 7) - 0.4)) });
    } else {
      const p = S.placeById[id];
      a.setYear(1900, true);
      a.setEvents([], -1);
      a.selPlace = p.id;
      a.placeZoomShift = 2;
      a.setView({ lon: p.lon, lat: p.lat, zoom: 7.6 });
    }
    for (let k = 0; k < 4; k++) { a.dirty = true; a.draw(performance.now() + k * 400); }
    out[id] = cv.toDataURL('image/webp', 0.82);
    a.destroy();
  }
  host.remove();
  return out;
}
'''
async def run():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1200, 'height': 900})
        await pg.goto('http://localhost:8080/?skip'); await pg.wait_for_function('window.__ready===true', timeout=60000)
        await pg.wait_for_timeout(800)
        evs = await pg.evaluate('__arf.state.events.map(e=>e.id)')
        pls = await pg.evaluate('__arf.state.places.map(p=>p.id)')
        only = sys.argv[1:] 
        if only: evs = [e for e in evs if e in only]; pls = [x for x in pls if x in only]
        for kind, ids, w, h in [('ev', evs, 600, 820), ('pl', pls, 900, 600)]:
            for i in range(0, len(ids), 10):
                res = await pg.evaluate(JS, {'kind': kind, 'ids': ids[i:i+10], 'w': w, 'h': h})
                for k, v in res.items():
                    open(f'{OUT}/{kind}-{k}.webp', 'wb').write(base64.b64decode(v.split(',')[1]))
        await b.close()
    print(len(os.listdir(OUT)))
asyncio.run(run())
