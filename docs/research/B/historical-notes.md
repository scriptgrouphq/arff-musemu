# Folder B — historical notes, disagreements and uncertainty

Source: «Դաշնակցական պատանիին գիրքը, Բ. հատոր» (Folder B, 20 parts, 287 pages). All new text on the site is paraphrased in Western Armenian. Every enriched event and person carries `src` citations with work `DPG-B`, the part file, the page inside the part and the global page.

The volume is a partisan ARF educational text. Per the project brief the site presents events from the ARF perspective. The places where that perspective is an interpretation, not an established fact, are flagged in the event `note` fields.

## Calendar (Julian vs Gregorian)
Volume Բ sometimes uses the Old Style (Julian) calendar and sometimes the New Style. The difference is 13 days.
- Hrayr Dzhoghk's death: 13 April 1904 (OS, existing data) and 26 April 1904 (NS, Volume Բ). Both are recorded.
- Christapor Mikaelian and Vramshapuh Kendirian's death on Vitosha: 4 March 1905 (OS, existing data) and 17 March 1905 (NS, Volume Բ). Both are recorded.
- Yeprem Khan: Volume Բ gives 25 April 1912. Other accounts give May 1912, so the note marks it as a possible calendar difference.

## Recorded disagreements
| Topic | Volume Բ | Site's existing account | Handling |
|---|---|---|---|
| Musa Dagh | "forty days", ascent in September 1915, about 5,000 rescued | 53 days (21 July – 12 September 1915) | Both kept; note on `e3_6` |
| First Armenian university | founded August 1920 in Alexandropol, credited to minister Nikol Aghbalian | opened 31 January 1920 | Both kept; note on `e4_8` |
| Ashot "Bekor" Ghulian, birth year | 1961 | 1959 | Both kept; note on `e7_2` |
| Edirne raid (1901) | summer / July 1901, no exact day; total number of fighters unclear | — (new event `b_edirne`) | Uncertainty stated in the note |
| Golitsyn assassination attempt | date not given in the pages read | — | Stated in the note on `e2_2` |

## Interpretation flagged as perspective
- The 1905–1906 Armeno-Tatar clashes (`e2_5`): Volume Բ presents the ARF as a defending party with no expansionist aims. The site states that this is the ARF perspective and that Tatar/Azerbaijani sources are deliberately not used (project rule).
- Armed struggle 1975–1985 (`e6_12`): presented from Volume Բ's perspective, with a note that the period is the subject of differing assessments.

## Person-identity decisions
- **Sophie (Sofi) Areshian = Rubina Areshian-Ohanjanian.** Volume Բ's biography (born Tiflis 1881; "Rubina Fayn" in the Yildiz operation; co-founder of Hamazkayin; died in Canada aged 90) matches both existing `areshian` records (Yildiz timer; Hamazkayin co-founder). The existing id was enriched rather than duplicated.
- **Duplicate ids merged in the directory** (ids kept in the data, merged at load time by `PERSON_ALIAS` in `data.js`): `manukian→aram`, `aknuni→aknouni`, `kachaznuni`/`kajaz→kajaznuni`, `ohanjanyan→ohanj`, `vrats→vratsian`, `aharonyan→ahar`. Old URLs such as `#/people/manukian` still resolve.

## Source-policy corrections made in this milestone
- The `saghatelian` record ended with a claim sourced to an Azerbaijani outlet (via TASS). Because Azerbaijani sources are excluded, that sentence and claim were removed.
- Latin-script terms in visible text were replaced with Western Armenian equivalents (for example ANCA → Հայ Դատի Յանձնախումբ, JCAG → «Արդարութեան Մարտիկներ», Wikipedia → Վիքիփետիա, Roman-numeral centuries → Armenian numerals). The «Pro Armenia» newspaper title is written «Փրօ Արմենիա».

## Not used from Volume Բ
- Pages whose images lack a legible caption and do not sit on a biography page (e.g. Ch. 1 Sasun portraits on p. 14–15, Nemesis-section portraits on p. 189–195). Their identity could not be confirmed, so they were not published.
- Song and poem texts (e.g. the folk song on Gevorg Chavush, p. 159). They are referred to, not reproduced.
