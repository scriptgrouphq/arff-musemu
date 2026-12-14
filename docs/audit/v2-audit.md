# Audit — before the Red & Graphite redesign (milestone 2)

Checkpoint: git tag `pre-redesign-v2` (commit 7a83a47).

## Findings against the milestone-2 brief
| Area | State before | Action taken |
|---|---|---|
| Colour | Two themes (dark/light) with toggle and persistence | Replaced by one fixed Red & Graphite palette; all theme code removed |
| Navigation | Mixed top tools + room buttons; "timeline" room in nav | Horizontal nav of 7 sections with an active indicator; mobile menu |
| «Ժամանակագրութիւն» | Separate timeline room + chronicle index pages in every phase | Removed from nav, routes and pages; data kept, facts moved to the phase close record |
| Journey | Lecture structure: outline, TOC, key-point bullets, facts page, discussion questions | Removed from the reading flow (data retained in JSON) |
| Stories | Only as Journey pages | New Library with book-style cards and individual story pages |
| People | Directory list + reader sheet | Portrait cards + full profile pages; duplicate ids found (`aram`/`manukian` and 5 more) and merged |
| Places | List + sheet | Cover cards + city pages; landmark photos needed (blocked; map covers meanwhile) |
| Map | No category control; place click opened a sheet | Layer panel (show/hide all, per category) + location info panel |
| Flag | Flag on a pole | Pole removed; free-floating cloth with folds and lighting |
| Motion | Ad-hoc transitions | `motion.js` reveal system; reduced-motion respected |
| Language | Latin text visible in some places (alt names, present-day names, citation file names, acronyms) | Removed or translated; automated check added |
| Sources | One record relied on an Azerbaijani outlet | Claim removed |
