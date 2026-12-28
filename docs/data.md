# Map and country data

| What | Source | Licence |
|---|---|---|
| Borders, territories, continents, population | [Natural Earth](https://www.naturalearthdata.com/) 5.x, `ne_10m_admin_0_countries_iso` (ISO point of view) and `ne_10m_admin_0_countries`, from [nvkelso/natural-earth-vector](https://github.com/nvkelso/natural-earth-vector) | Public domain |
| Capitals | Natural Earth `ne_10m_populated_places_simple`, corrected by hand in the build script | Public domain |
| Flags | [hampusborgos/country-flags](https://github.com/hampusborgos/country-flags) at `c09927e`, from Wikimedia Commons; shrunk by `tools/build-flags.mjs` | Public domain |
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

- Ukraine, Morocco, India and Pakistan are never the answer in Shapes or Pinpoint, because their outlines
  depend on whose claim is drawn. They are ordinary answers in the other games.
- Chad and Afghanistan are never the answer in Flags: Chad's flag is all but identical to Romania's, and
  Afghanistan has two in use. Guessing Chad for Romania, or Monaco for Indonesia, costs nothing.
- Small countries, those under 3 million people or 12,000 km², are answers only in unlimited rounds that let them in.
  Nineteen of them are never answers in Shapes or Clues, because their outlines are blobs or specks (`shapeless` in
  `site/app.js`), and Monaco never is in Flags, where it looks like Indonesia.
  Guyana is not asked for in Pinpoint, because the map leaves half of it neutral, and Equatorial Guinea is left out
  of the capital games while its capital is moving from Malabo.
- Clues leaves out the same six countries as Shapes and Flags together, and Higher or lower leaves out Ukraine,
  Chad and Afghanistan, and also Eritrea and Somalia, whose figures are far from other estimates. Its populations are Natural Earth's estimates, mostly for 2019.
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
