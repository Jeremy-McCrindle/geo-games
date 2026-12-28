# geo-games

A web app of daily geography guessing games: hot-and-cold country hunts and others like them,
alone or with friends. Built for phones first, and for iPad and laptop too. "geo-games" is a
working title.

- Live site: https://jeremy-mccrindle.github.io/geo-games/
- What it should be: [docs/brief.md](docs/brief.md)
- How agents work here: [AGENTS.md](AGENTS.md)

- What we learned from other games: [docs/research.md](docs/research.md)
- Map and country data, licences, and what counts as a country: [docs/data.md](docs/data.md)
- What the first release holds: [docs/spec.md](docs/spec.md), and why, in [docs/adr/](docs/adr/)
- How it looks and behaves, and why: [docs/design.md](docs/design.md)

`site/` is published by `.github/workflows/pages.yml` on every push to `main`: plain HTML, CSS and
JavaScript, with no build step.

## Licence

The code is under the [MIT licence](LICENSE). Data, flags, fonts, photos and libraries by others keep their own licences, listed in
[docs/data.md](docs/data.md).
