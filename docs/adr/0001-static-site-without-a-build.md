# 1. A static site without a build step

Accepted 2026-12-26. Architecture is delegated to the agents (`docs/brief.md`).

The site is plain HTML, CSS and JavaScript modules in `site/`, with `d3-geo`, `d3-array` and `topojson-client` copied into
`site/vendor/`. GitHub Pages publishes the folder as it is.

One page of shared shell and a few hundred lines of game code do not need a framework, and leaving out
the build means what is tested is what is served. The cost is no type checking and copies of whole libraries,
most of it unused. Revisit when the game code outgrows one readable file, or when loading feels slow on a phone.
