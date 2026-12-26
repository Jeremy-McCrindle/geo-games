---
name: daily-game-ui
description: The look, layout and shared behaviour of every game here, taken from the conventions of popular daily games. Use before designing, building or changing any screen, style, copy or game flow in this repo.
---

# Daily game UI

The user wants these games to feel like the daily games people already play. Familiar beats unique:
when a popular daily game has a usual way to do something, do that. Read `docs/design.md` for the
reasons, tokens and components; this is the working checklist.

## Before you build

1. Look at the real thing. Open the closest existing game at phone size, mid-round, and note where the
   input, the puzzle and the guesses sit. Take the pattern, never the name, artwork or code.
2. Reuse `site/app.css` tokens and the shared shell in `site/app.js`. A new game supplies its puzzle, its feedback and
   its example; it gets the header, input, guess rows, panels, stats and sharing for free.
3. If a game seems to need its own colours, font, button or layout, stop: change the shared one or
   do without.

## Rules

- **Quiet page.** Plain white, or near-black in dark mode. No textures, gradients, glows, themed
  scenery, display lettering or decorative motion.
- **Colour is feedback.** Heat colours and green mean something about a guess. Each game also has one
  flat colour for its icon tile, and that colour appears nowhere else.
- **One screen, one order:** header, input, puzzle, guesses. All games, all sizes.
- **Never colour alone:** a distance, word or position always says the same thing.
- **Few words.** One line at the start; the rest is in How to play.
- **Quick motion:** 100 to 250 ms, only in answer to the player, off under reduced motion.
- **Free mistakes:** unknown, repeated or misspelt guesses never cost a turn.

## Before you hand over

- Play a round by script at phone, keyboard, iPad and laptop sizes, in light and dark, and look at
  every screenshot next to a real daily game. Ask: would this look out of place beside it?
- Check the changed files with the `web-design-guidelines` skill. This repo differs on one point:
  buttons and headings use sentence case.
