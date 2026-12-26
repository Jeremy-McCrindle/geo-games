# 2. Challenges live in the link

Accepted 2026-12-26: the user agreed to challenge links as the first multiplayer feature.

A link holds the game, the puzzle's seed and each player's name, guess count and colour trail, after the `#`,
where browsers do not send it to a server. There is no account, service or cost. `site/challenge.js` is the format.

What follows from that:

- Scores travel only when someone sends a link back. Two people replying separately make two tables,
  which merge when either opens the other's link.
- Each phone keeps its own finished rounds, and ignores a link's claim about its own player.
- A result can be forged, and the puzzle can be tried first in a private window. Among friends that is fine.
- Links come from strangers too, so `decode()` accepts only known shapes and the page shows names as text.
- Old links must keep working: change the version number in the format, and keep reading version 1.
