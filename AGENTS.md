# geo-games

Daily geography guessing games, as a static web app on GitHub Pages. Read
[docs/brief.md](docs/brief.md) first: it holds what the user asked for and how they want to work.

## Rules

- **The repo and the live site are public**: every branch, commit, issue and pull request can be read by anyone, and stays
  in the history. Keep private notes, secrets, links to private tools and personal details out of all of them. The user's
  name is in `LICENSE`; keep it off the site.
- **Serve from a subpath.** The site lives at `/geo-games/`, so root-relative URLs such as
  `/app.js` break there.
- **Work on a branch** and reach `main` through a pull request. Every push to `main` deploys.
- **Decisions** worth defending later go in `docs/adr/NNNN-<slug>.md`. Work to do goes in GitHub
  Issues, through `gh`.
- **Data and assets** (borders, flags, city lists, fonts, sounds) need a licence that allows
  this use. Record each source and its licence in the repo.
- **Look and behaviour** follow [docs/design.md](docs/design.md) and the `daily-game-ui` skill: one shared
  style, close to the popular daily games. Check UI changes with the `web-design-guidelines` skill.

## Commands

- Test: `npm install` once, then `npm test`. It plays the games in Chromium, takes under a minute, and
  runs on every pull request.
- After changing anything in `site/`: `node tools/list-files.mjs`, which offline play relies on. A test checks it.
- Pull requests also run the tests in WebKit, the engine of Safari (`BROWSER=webkit`).
- Serve the site: `python3 -m http.server 8790 -d site`.
- Look at a page at phone, iPad or laptop size: import `open` from `tools/shot.mjs`, which says what
  it needs. It drives Chromium, which is not iOS Safari.
- Rebuild the country, population or landmark data: see [docs/data.md](docs/data.md).
