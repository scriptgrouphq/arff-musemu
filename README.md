# ՀՅԴ — Թուանշային պատմական թանգարան

Digital historical museum of the Armenian Revolutionary Federation. Static site, vanilla ES modules, no build step.

```
npm start            # http://localhost:8080
```

- `index.html`, `assets/` — application (see `docs/audit/site-audit.md` for the module map)
- `content.json`, `places.json`, `eras.json` — historical data; `about.json` — institutional page; `sources.json` — cited works; `images.json` — archive manifest (v2)
- `assets/images/archive/A/` — archival images from Folder A (full / web / thumb)
- `docs/` — audit, Folder A research (source register, coverage map, notes, image register, OCR), project status, tools and tests
- `legacy/` — the original application, untouched
