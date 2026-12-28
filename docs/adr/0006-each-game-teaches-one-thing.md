# 6. Each game teaches one thing

Accepted 2026-12-27: the user asked for more meaningful games, and approved this set.

Ten games had grown out of what popular daily games do, and several tested the same thing. Now each of eight games teaches one
part of geography: where countries are, how they connect, regions, placing things on a map, capitals, population, flags, and
landmarks. Shapes, Hot and cold with capitals, Clues and Higher or lower are gone, and the two kinds of Pinpoint are one.

What follows from that:

- The first set stays on the branch `checkpoint-one`.
- Old links to a game that has gone lead to the one in its place. Results of those games stay in the saved log, unused.
- Capitals keeps the name `quiz` inside, so its streak goes on. It and Pinpoint now ask other things on a given day, so
  rounds of theirs saved by the first set are cleared once (`edition` in `site/app.js`). Their results stay.
- Photos are not part of the saved set that works offline. Like flags, each is saved once seen; without it the name is enough to play.
- The new set can be tried at `/geo-games/revised/` before it replaces the live one. It saves apart from the live games (`geo-trial.`) and has no offline copy.
