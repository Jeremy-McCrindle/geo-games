# 4. Progress moves by link

Accepted 2026-12-26. The user wants no external server, and iOS keeps a Home Screen app's data apart from Safari's.

Your daily results are packed into a link, compressed, after the `#`. Opening or pasting it on another device joins
the two histories. `site/progress.js` is the format.

- **Statistics come from a log of days**, not from running totals. Totals cannot be joined without counting some days
  twice; days can, and adding the same link again changes nothing.
- It is a copy, not a sync: each device is up to date only when someone moves a link across.
- Unfinished rounds, unlimited rounds and challenge tables stay where they are.
- A link can come from anyone, so it only ever adds missing days, shows whose it is and asks first, and lets through
  nothing a real one could not hold: days before the games opened or still to come, impossible scores, or a round
  that does not add up to its score.
- Versions before this kept totals. Those decide how many days there were and what they scored; saved rounds only say
  which days.
- Two years of all ten games make a link of some tens of thousands of characters. Copying that works; some messaging apps
  may cut it, and then the other device says the link is incomplete.
