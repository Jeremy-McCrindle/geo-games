# 3. An offline copy that never holds back an update

Accepted 2026-12-26, revised the same day after an audit. Architecture is delegated to the agents (`docs/brief.md`).

`site/sw.js` saves the games on the device so they open without a connection. **A page and all its files come from one
complete saved set.** Opening the page first asks the network for `files.json`, which lists every file and
its fingerprint. If it has changed, a new set is made from the files that differ and used at once. If anything fails, the
list takes over 1.5 seconds, or all of it over four, the page opens from the set it had; a set that arrives later is used the next time.

- The first version saved file by file. An update cut off part way then left a new file beside an old one, and the
  games did not start, online or off.
- The 1.5 seconds were added on 2026-12-28. On a connection that hangs, the saved games used to wait the full four. One second would
  have given more players an old version on a day the puzzles change.
- A cache-first copy would open faster, but players would keep seeing an old version, and the daily puzzles must
  match on every device.
- Files are saved as `no-cache`, because a browser may otherwise reuse an old one from memory without asking.
- Run `node tools/list-files.mjs` after changing anything in `site/`; a test checks this. A file that does not match its
  fingerprint is refused, so a server part way through a release cannot leave a mixture.
- Any fault in the saved copy, a full device included, falls back to the older set and then to the network. "Try again"
  on the loading page fetches everything afresh and drops the saved sets.
- The set before the current one is kept for pages still open.
- No `modulepreload`: WebKit then ran modules of two versions together, whatever the worker answered.
- Other sites share the github.io address, so the worker touches only caches whose names start with `geo-games-`.
- Flags are saved as they are seen, so a flag not seen before needs a connection.
- It is registered only over https, so local servers and most tests run without it.
