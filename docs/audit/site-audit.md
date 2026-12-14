# Site audit — baseline before the Folder A milestone

Baseline commit: `baseline` (git, first commit in this repository).

## Architecture (unchanged in kind)
Static site, vanilla ES modules, no framework, served by `server.js` (zero-dependency Node static server, `npm start`).

| Module | Role |
|---|---|
| `data.js` | Loads `content.json`, `places.json`, `eras.json`, `world50/110.json`, `images.json`; assigns events to phases by year; builds person uids `p<phase>_<id>` |
| `pages.js` | Turns one phase into horizontally paged editorial spreads (opening, outline, essay, facts, questions, chronicle, events, cast, close) |
| `stage.js` | The horizontal book: track, pager segments, keyboard/touch/wheel, lazy map plates |
| `timeline.js` | Compact chronological strip; selecting a node opens the event |
| `atlas.js` | Canvas Web-Mercator atlas, historical territories, labels, flag marker |
| `borders.js` | Armenia's borders by year explorer |
| `sheets.js` | Reader sheet: person dossier, place notes, cast network, chapter index |
| `songs.js` | Songbook (empty `songs.json`, user-addable songs) |
| `flag.js`, `eiffel.js` | Waving ARF flag canvas; Eiffel landmark sprite |
| `legacy-data.js` | Phase table, categories, era flags, territory rings (verbatim from `legacy/app.js`) |
| `legacy/` | Original Three.js application, kept untouched |

## Content inventory (baseline)
- 7 phases, 82 events, 109 phase-person records, 67 places, `images.json` empty (`{}`), `songs.json` empty.
- People are stored per phase (the same person may appear in several phases).
- Many event texts cite Wikipedia/ANCA/Iranica inline; there was no structured source field.

## Features verified working at baseline
Horizontal reading, chapter navigation, previous/next, keyboard (←/→, Home/End, M, P, I, Esc), timeline navigation, atlas, border explorer, era badge, people and place sheets, cast map, presentation/fullscreen mode, deep links `#e1_1`, `#p3`.

## Design limitations found
- One permanent dark theme; colours hard-coded across CSS, canvas (`atlas.js`), SVG (`sheets.js`) and the flag pole.
- Saturated electric-blue accent; category colours in `legacy-data.js` very saturated.
- No global navigation beyond phases; no people/places/archive directories; no search.
- `images.json` foundation existed but nothing used it beyond an empty slot map.
- Brand and tools crowded on mid-width screens.

## Technical weaknesses found
- `server.js` lacked MIME types for `.webp`/`.avif`.
- `esc()` did not escape single quotes.
- Person records duplicated across phases with no merged view.
- No focus trap in dialogs; intro screen destroyed after first use (no way back to an entrance).

## Safe baseline
`git init` + commit of the untouched archive before any change. `legacy/` has not been modified.
