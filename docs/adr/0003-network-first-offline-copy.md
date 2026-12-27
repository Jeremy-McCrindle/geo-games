# 3. An offline copy that never holds back an update

Accepted 2026-12-26, revised the same day after an audit. Architecture is delegated to the agents (`docs/brief.md`).

`site/sw.js` saves the games on the device so they open without a connection. **A page and all its files come from one
complete saved set.** Opening the page first asks the network whether any file has changed. If so, the whole new set
is fetched and swapped in before the page is answered. If anything fails, or takes over four seconds, the page opens
from the set it had.

- The first version saved file by file. An update cut off part way then left a new file beside an old one, and the
  games did not start, online or off.
- A cache-first copy would open faster, but players would keep seeing an old version, and the daily puzzles must
  match on every device.
- Files are saved as `no-cache`, because a browser may otherwise reuse an old one from memory without asking.
- Every new file in `site/` that the games need to start goes in the list in `sw.js`; a test checks this. A file that
  is removed must leave the list in the same release.
- Other sites share the github.io address, so the worker touches only caches whose names start with `geo-games-`.
- Flags are saved as they are seen, so a flag not seen before needs a connection.
- It is registered only over https, so local servers and most tests run without it.
