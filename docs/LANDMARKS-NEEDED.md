# City cover photos — what is needed

The brief asks for city cards to use a real, recognisable landmark photo of each city, and never an unrelated image. The workspace cannot reach Wikimedia Commons (upload.wikimedia.org, commons.wikimedia.org and en.wikipedia.org are blocked by the network allowlist). No landmark photos have been downloaded, and none were guessed or substituted.

**Current state:** every city card uses a generated map cover of its own location (`assets/images/covers/pl-<id>.webp`), clearly styled as a map, not a photo. When a real photo is added, `placeCover()` in `rooms.js` uses it automatically.

**How to add a photo:** put the file in `assets/images/places/<id>.webp` and add to the place in `places.json`:
`"cover": {"src": "assets/images/places/<id>.webp", "credit": "<photographer / licence>"}`.
The card and the city page pick it up with no code change.

## Suggested landmark per place
Use a freely licensed photo (e.g. Wikimedia Commons, CC BY-SA). Do not use Turkish or Azerbaijani government or media sources.

| id | Place | Suggested landmark |
|---|---|---|
| aleppo | Հալէպ | Citadel of Aleppo |
| beirut | Պէյրութ (Պուրճ Համուտ) | Bourj Hammoud streets / Armenian Catholicosate area |
| antelias | Անթիլիաս | Catholicosate of Cilicia, Antelias |
| anjar | Անճար | Anjar Armenian village / Umayyad ruins |
| kessab | Քեսապ | Kessab village view |
| deir-ez-zor | Տէր Զօր | Armenian Genocide Memorial Church (destroyed 2014; archival photo) |
| jerusalem | Երուսաղէմ | St James Cathedral, Armenian Quarter |
| cairo | Գահիրէ | Armenian Church of St Gregory, Cairo |
| paris | Փարիզ | Komitas statue / Armenian Cathedral, rue Jean-Goujon |
| marseille | Մարսէյլ | Armenian Genocide memorial, Marseille |
| geneva | Ժընեւ | «Les Réverbères de la mémoire» memorial / old town |
| berlin | Պերլին | Hardenbergstrasse (Tehlirian trial site) / city view |
| boston | Պոսթըն | Armenian Heritage Park |
| los-angeles | Լոս Անճելըս | Montebello Armenian Genocide Martyrs Monument |
| montevideo | Մոնթեվիտէօ | Armenian Genocide memorial, Montevideo |
| buenos-aires | Պուէնոս Այրես | Armenian Cathedral of St Gregory |
| yerevan | Երեւան | Republic Square with Ararat |
| tsitsernakaberd | Ծիծեռնակաբերդ | Armenian Genocide Memorial |
| yerablur | Երաբլուր | Yerablur Military Pantheon |
| sardarapat | Սարդարապատ | Sardarapat Memorial |
| gyumri | Գիւմրի | Vardanants Square / Holy Saviour Church |
| etchmiadzin | Էջմիածին | Etchmiadzin Cathedral |
| khor-virap | Խոր Վիրապ | Khor Virap with Ararat |
| garni | Գառնի | Temple of Garni |
| geghard | Գեղարդ | Geghard Monastery |
| zvartnots | Զուարթնոց | Zvartnots ruins |
| tatev | Տաթեւ | Tatev Monastery |
| noravank | Նորավանք | Noravank Monastery |
| sevan | Սեւան | Sevanavank |
| lori | Լոռի | Haghpat / Sanahin monasteries |
| goris | Գորիս | Goris stone forest |
| shushi | Շուշի | Ghazanchetsots Cathedral |
| stepanakert | Ստեփանակերտ | «We Are Our Mountains» monument |
| gandzasar | Գանձասար | Gandzasar Monastery |
| dadivank | Դադիվանք | Dadivank Monastery |
| tiflis | Թիֆլիս | Old Tbilisi / St George Armenian Church |
| tabriz | Թաւրիզ | St Mary Armenian Church, Tabriz |
| van | Վան | Van Fortress (Tushpa) |
| aghtamar | Աղթամար | Holy Cross Church, Aghtamar |
| ani | Անի | Ani Cathedral |
| kars | Կարս | Kars Fortress / Holy Apostles church |
| karin | Կարին | Karin (Erzurum) citadel |
| mush | Մուշ | Mush plain / Surb Karapet (archival) |
| arakelots | Առաքելոց վանք | Arakelots Monastery, Mush (archival) |
| sasun | Սասուն | Sasun mountains (Antok) |
| constantinople | Կոստանդնուպոլիս | Kumkapı Armenian Patriarchate / Bosphorus |
| sis | Սիս | Sis fortress |
| zeitun | Զէյթուն | Zeitun (archival photograph) |
| musa-ler | Մուսա Լեռ | Musa Dagh memorial (Anjar) or mountain view |

Places not listed (Bitlis, Tigranakert, Kharberd, Sebastia, Kesaria, Trebizond, Smyrna, Adana, Hajin, Marash, Aintab, Urfa, Shabin Karahisar, Taron, Artashat, Baku, Nakhichevan, Julfa) need archival or freely licensed photographs. Contemporary photos from those locations would have to come from Turkish or Azerbaijani sources, which the brief excludes, so archival images are preferred.
