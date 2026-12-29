# Map and country data

| What | Source | Licence |
|---|---|---|
| Borders, territories, continents, population | [Natural Earth](https://www.naturalearthdata.com/) 5.x, `ne_10m_admin_0_countries_iso` (ISO point of view) and `ne_10m_admin_0_countries`, from [nvkelso/natural-earth-vector](https://github.com/nvkelso/natural-earth-vector) | Public domain |
| Capitals | Natural Earth `ne_10m_populated_places_simple`, corrected by hand in the build script | Public domain |
| Flags | [hampusborgos/country-flags](https://github.com/hampusborgos/country-flags) at `c09927e`, from Wikimedia Commons; shrunk by `tools/build-flags.mjs` | Public domain |
| Populations shown and guessed (`site/population.js`) | World Bank, indicator SP.POP.TOTL for 2025, through `tools/build-population.mjs`. Vatican City keeps Natural Earth's | CC BY 4.0 |
| Landmark photos (`site/landmarks/`) | Wikimedia Commons, shrunk by `tools/build-landmarks.mjs`; `tools/landmarks.txt` names each | Free licences only. The author, licence and page of each are in `site/landmarks.js` and shown under the photo |
| Fame and place of landmarks | Readers and languages of the Wikipedia article, and Wikidata | CC0 |
| Rivers and mountain ranges (`site/nature.js`) | Natural Earth `ne_10m_rivers_lake_centerlines` and `ne_10m_geography_regions_polys`, thinned by `tools/build-nature.mjs`. Countries and facts are written by hand in `tools/nature.txt`, compared with the map by that tool, and were checked against sources on 2026-12-28 | Public domain, and ours |
| Landmark facts | Written by hand in `tools/landmarks.txt` | Ours |
| Names people type (aliases) | Written by hand in the build script | Ours |
| Libre Franklin 6.0.0 (`site/fonts/`) | npm `@fontsource-variable/libre-franklin` | OFL 1.1, in `site/fonts/OFL.txt` |
| `web-design-guidelines` skill, commit `434b7f9` | [vercel-labs/web-interface-guidelines](https://github.com/vercel-labs/web-interface-guidelines) | MIT |
| `d3-geo` 3.1.1, `d3-array` 3.2.4, `topojson-client` 3.1.0 | npm | ISC, and MIT for a part of `d3-geo`, in `site/licences.txt` |

`node tools/build-data.mjs <folder with those three .geojson files>` rebuilds
`site/world.json`: simplified shapes, 195 countries with neighbours and capitals,
and the distance between the nearest borders of every pair.

## What counts as a country

The 193 member states of the United Nations and its two observer states, the Holy See and
Palestine: 195 in all. Everything else is drawn in a neutral colour and is never an answer or a
guess. This is the working rule; the spec confirms it.

Consequences worth knowing:

- Taiwan and Kosovo are not playable. Kosovo is drawn inside Serbia, as in the ISO view.
- Overseas parts with their own ISO code, such as French Guiana and Greenland, are separate neutral
  shapes, so France does not border Brazil.
- Land the ISO view assigns to nobody (Crimea, Kashmir, Golan, Abyei, Essequibo and others) is one
  neutral shape with the id `XXX`.

- Ukraine, Morocco, India and Pakistan are never the answer in Neighbours or Pinpoint, because their outlines
  depend on whose claim is drawn. They are ordinary answers in the other games.
- Neighbours also leaves out Egypt, Jordan, Lebanon and Syria, which border Israel, and Serbia and Albania, whose border the map draws through Kosovo.
- Chad and Afghanistan are never the answer in Flags: Chad's flag is all but identical to Romania's, and
  Afghanistan has two in use. Guessing Chad for Romania, or Monaco for Indonesia, costs nothing.
- Small countries, those under 3 million people or 12,000 km², are answers only in unlimited rounds that let them in, and in Landmarks.
  Monaco never is in Flags, where it looks like Indonesia. Guyana is not asked for in Pinpoint, because the map leaves half of it
  neutral, and Equatorial Guinea is left out of the games with capitals while its capital is moving from Malabo.
- Population leaves out countries whose figures are far from other estimates or changing fast (`unfair` in `site/app.js`).
- The population in `world.json` is Natural Earth's, mostly for 2019. It only decides which countries are small and the order of daily
  puzzles, so it stays as it is; the figures players see are in `site/population.js`.
- Landmarks leaves out places whose country is disputed, and modern works that the local law does not let people photograph freely.
- Israel and Palestine can be guessed, and are never answers for now. No Routes puzzle needs them, which
  leaves out routes between Africa and the rest of the world.

## Known faults to fix before release

- Natural Earth draws Western Sahara only east of the berm, and gives the rest to Morocco.
- Essequibo is neutral in this view, which cuts Guyana to a fraction of its size.
- Distances sample the full-detail borders every 6 km or so, so expect errors of up to about 6 km.
  In large countries, small islands more than 200 km from
  the rest are ignored.
- Spain and Morocco read as 1 km apart, not touching, because Ceuta and Melilla are lost when shapes
  are simplified. The build script lists by hand the land borders that blank disputed areas hide, such
  as Korea's.
