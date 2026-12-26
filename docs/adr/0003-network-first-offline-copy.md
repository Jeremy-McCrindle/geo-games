# 3. An offline copy that never holds back an update

Accepted 2026-12-26. Architecture is delegated to the agents (`docs/brief.md`).

`site/sw.js` saves the games on the device so they open without a connection. It asks the network first, every
time, and uses the saved copy only when the network cannot answer. A cache-first copy would open faster, but
players would keep seeing an old version, and the daily puzzles must match on every device.

- A page that cannot be fetched within four seconds opens from the saved copy, and so do its other files, so
  versions are not mixed.
- GitHub Pages lets a browser reuse a file for ten minutes. The worker asks again regardless, but a browser may still
  reuse files it holds in memory when a page is reloaded within that time.
- Every new file in `site/` that the games need to start goes in the list in `sw.js`; a test checks this.
- Flags are saved as they are seen, so a flag not seen before needs a connection.
- It is registered only over https, so local servers and most tests run without it.
