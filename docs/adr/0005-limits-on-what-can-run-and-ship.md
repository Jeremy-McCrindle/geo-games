# 5. Limits on what can run and what can ship

Accepted 2026-12-26, after an audit of security, reliability and speed.

- **A content security policy** in `index.html` lets only this site's own files run and load. The one inline script is
  allowed by its hash; after changing it, put in the hash that the failing test prints. Inline styles and `onclick`
  attributes do not work.
- **Every deploy runs the tests first.** `pages.yml` calls `test.yml`. GitHub does not offer branch protection for this
  private repo, so a push straight to `main` would otherwise go live untested.
- **Anything saved or linked can be damaged or forged.** Read saved rounds with `saved()`, look names up with
  `Object.hasOwn`, and let `route()` fail back to the home page.
- **Settings are read again before one is saved**, since another tab may have changed them.
- **The site loads `d3-geo` and `d3-array`, not all of `d3`**, and makes each map when it is first needed. On a slow
  phone that, with asking for every file at once, took the first opening from about 3.4 to 2.5 seconds.

Accepted risks: GitHub Pages cannot send headers, so the site cannot forbid being framed. Any other site published at
the same github.io address can read and change what this one has saved.
