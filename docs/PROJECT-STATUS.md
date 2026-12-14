# PROJECT STATUS — Milestone 2 (+ dark-atmosphere revision): redesign + Folder B

**Stage:** Milestone 2 complete (Folder A milestone 2026-12-08; this milestone 2026-12-13).
**Checkpoint before this milestone:** git tag `pre-redesign-v2`. **Backup of content before the Folder B merge:** `content.json` at that tag.

Constraints applied throughout (from the owner):
- The only UI language is **Western Armenian** (diaspora orthography). This is checked automatically: no Latin text is visible on any tested route.
- Opinions, positions and stories are presented from the **ARF (Dashnaktsutyun)** perspective. Where that is interpretation rather than established fact, an event `note` says so.
- The fonts are unchanged: AG, AMU and AMU Bold in `fonts/`.
- Folder A was not re-read. Its data was already in the site.
- **No Turkish or Azerbaijani sources.** One Azerbaijani-sourced claim found in the existing data (`saghatelian`) was removed.

## Design system
| Item | Status |
|---|---|
| **Revision 2026-12-13:** single fixed **dark atmosphere** palette from the owner: Obsidian Black #0D0F11 (background, sea), Graphite #202429 (cards, land), Scarlet Red #C32638, Pure White #F0F1F2 (text), Steel Gray #69737C (lines, coast). Lighter tints of red/steel (#E5566A, #8D969E) are used only for small text and canvas labels so they stay readable on black. No switch. | done (`main.css :root`, `theme.js`; checkpoint tag `pre-dark-v3`) |
| **Country borders** on every map: bold Scarlet Red (1.7–3.4 px by zoom); Armenia's outline brighter and thicker; coast in steel | done (`atlas.js`) |
| Dark/light mode | **removed completely**: toggle, `[data-theme]` CSS, persistence and inline script |
| Horizontal top nav with animated active indicator; mobile/tablet menu | done (mobile collapse bug fixed during QA) |
| Global Show/Hide filter pattern (compact bar, active count, reset) | done: Library, People, Places, Archive, Map layers |
| Motion system (reveal-on-scroll, card hover, image fade-in, timeline marker entrance, nav ink) | done (`motion.js`); fully disabled under `prefers-reduced-motion` |

## Structure and routes
`#/home` · `#/journey` (legacy `#e1_1`, `#p3`) · `#/library[/eventId]` · `#/people[/id]` · `#/places[/id]` · `#/map[/placeId]` · `#/archive[/imageId]` · `#/about[/section]`.
- **«Ժամանակագրութիւն» removed** from nav, links and routes. The timeline room and the chronicle/outline/facts/questions pages of the Journey are gone. All their data is still in `content.json`, and the facts are now a compact record at the end of each phase.
- **Library** (Գրադարան): 92 story cards in book style, with search, category and period filters, sorting, and Show/Hide. Each story page has a cover, introduction, full narrative with interleaved archival images, ARF perspective box, legend/uncertainty tags, sources, related people, places and stories, and previous/next.
- **People** (Դէմքեր): vertical portrait cards. Profile pages have portrait, biography, role and dates, events, associated people, places, stories and sources. Duplicate ids are merged (see below).
- **Places** (Քաղաքներ): image-cover cards and city pages. **Landmark photos are pending:** Wikimedia is blocked in this workspace, so cards use a generated map cover of the place, never an unrelated photo. See `docs/LANDMARKS-NEEDED.md`.
- **Map** (Քարտէզ): layer panel (show all / hide all cities, per category), location info panel, smooth zoom, progressive labels.
- **Journey**: lecture scaffolding removed; storytelling flow; Folder B enrichment tagged «արխիւ Բ».
- **ARF flag**: on the **map** the marker flag is back on a **pole** planted on the place. At the **start of every phase** a large free-waving flag (no pole, folds, light, shadow) sits above the phase map, outside both the text column and the map, and is also shown on mobile.
- **Timeline strip**: minimal style; progressive line; the major milestones (founding, independence, Genocide) are distinguished.

## Folder B integration
See `docs/research/B/` (`coverage-map.md`, `historical-notes.md`, `image-register.json`, `candidates.json`, `ocr/`).
- Work `DPG-B` added to `sources.json`. All new text is paraphrased Western Armenian with page-level citations.
- Events 89 → **92** (`b_edirne`, `b_persia`, `b_united`). 16 events enriched.
- Person records 122 → **132**; 11 enriched. `areshian` = Rubina (Sophie) Areshian-Ohanjanian (identity reasoning in `historical-notes.md`).
- Archive 50 → **68** images. The 18 from Folder B are identified only by printed caption (7) or by sitting on the subject's biography page (11, `identityVerified:false`).
- Calendar differences (Julian vs Gregorian) and source disagreements are recorded rather than resolved silently.

## Data fixes
- **Person aliases** (`PERSON_ALIAS` in `data.js`): `manukian→aram`, `aknuni→aknouni`, `kachaznuni`/`kajaz→kajaznuni`, `ohanjanyan→ohanj`, `vrats→vratsian`, `aharonyan→ahar`. Ids stay in the data; the directory, routes and image links resolve to one person.
- Places: added `cats` (map categories) and `curHy` (present-day name in Armenian). `cur` (Latin) is no longer displayed.
- Citation locator text is now Armenian (part, page in part, page in full copy) instead of file names.

## QA (Playwright + Chromium, `docs/tools/qa_v2.py`)
**243 / 243 passed** (re-run after the dark revision) at desktop 1440×900, laptop 1280×760, tablet 820×1180 and mobile 390×844.
- 18 routes per viewport: no visible Latin text; no horizontal overflow; header intact; no «Ժամանակագրութիւն».
- Zero console errors and zero 4xx/5xx responses at every viewport.
- Functional checks: navigation (7 items, no theme toggle); library count and search filtering; no duplicate Aram Manukian or Kajaznuni; alias deep link; Folder B narrative and citation on a story page; map layers panel and "hide all cities"; archive count; reduced motion turns the motion layer off.

Visual review of screenshots found and fixed:
- the mobile header/nav collapse (the logo and tools rendered over the content);
- the image viewer staying open after leaving `#/archive/<id>`;
- card link underlines;
- the map info panel overlapping the zoom tools;
- the atlas staying open after returning to the Journey.

## Outstanding / limitations
- **Landmark photographs** for city covers: blocked by the network allowlist. The list of suggested landmarks per city is in `docs/LANDMARKS-NEEDED.md`.
- **Portraits:** many people still show a monogram because no captioned portrait exists in Folders A or B.
- **OCR is noisy.** Facts were cross-read against the page text where they mattered, but the raw `ocr/` files are not proofread.
- **Accessibility:** no automated axe audit or screen-reader session was run. Reduced motion, focus states and labels are implemented.
- **Songbook:** unchanged, still empty.

## How to resume
1. `npm start` → http://localhost:8080 (falls back to the next free port).
2. Tests: `python3 docs/tools/qa_v2.py` (server on :8080; edit the Chromium path if needed).
3. New event covers: `python3 docs/tools/make_covers.py <eventId …>` with the server running.
