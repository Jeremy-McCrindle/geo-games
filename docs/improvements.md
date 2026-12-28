# Improving the revised games

**Status: approved by the user on 2026-12-28, with Part 1 on trial: it stays only if it feels right.** It covers the eight games on the `revised-games` branch.

Four audits (performance, play, visual design, accessibility) made 38 claims. A different agent then tried to disprove each one, and the
orchestrator played all eight games and settled the open questions. **22 claims held up, 12 were partly right or overstated, and 4 were matters of taste.**
None was invented, but several suggested fixes would have done harm. They are listed under "Left out".

The main finding: the games work, but they often hide what you just learned. That comes first.

## Decided by the user

1. Statistics stop opening by themselves after a daily game.
2. A finished daily game offers the next one not yet played.
3. The revised games go live after parts 1 to 3. Parts 4 and 5 can follow.
4. **Part 1 is a maybe.** It "would have to feel right and not just make it feel like it's lazily added on". So it is built as one designed ending, tried at the
   trial address, and kept, changed or dropped on the user's word.
5. **Achievements are wanted**, done tastefully, with the rate at which they come over time and with use worked out first.

## Part 1: One ending, and your own map

The lesson and the reward are the same thing. Every country you get right is added to **your map**, a globe of your own that fills in over months. A round ends by
showing the answer on the globe, and then what it added: "New on your map: Kyrgyzstan. 34 of 193."

### The ending, the same in all eight games

1. The globe, with the answer named. Pinpoint, Capitals, Population and Landmarks now show shapes without names. In a trial, 80 of the 83 places in view could be named without overlap.
2. The result, the fact worth remembering, and the streak in one line.
3. What changed on your map, in one line. If nothing changed, nothing is said.
4. One main button: the next daily game not yet played. Share and Challenge a friend stay beside it, and Unlimited below.

Nothing opens by itself over it. Tapping a row turns the globe to that place, because some are on the far side. Wording is put right at the same time:
"It is Abuja" after "I don't know", "Another shortest route" after a shortest win, "Your seven capitals", "1 point", and the place's name in Pinpoint's result.

### Your map

| Step | How a country gets there |
|---|---|
| **Found** | You get it right once, in any game, daily or unlimited |
| **Known** | Right again, at least 7 days later |
| **By heart** | Right once more, at least 30 days after that |

Coming back to something after a gap is how it is remembered, and it means the map can't be rushed. A step is never taken away.

The map counts to 193: the 195 countries without Israel and Palestine, which the games never ask about (`docs/data.md`). A check confirmed that all 193 can come up.

"Right" means: the answer of a solved Hot and cold or Flags; each neighbour found; each country on a completed route; a right answer in Capitals or Landmarks;
50 points or more in Population or Pinpoint.

### Milestones

Few, and all about geography:

- **Found:** 10, 50, 100 and all 193 countries.
- **A whole continent found**, one for each of the six.
- **By heart:** the first, then 25, 100 and all 193.
- **An excellent daily round**, once for each game: Hot and cold in 3 guesses, Flags in 1, Routes with none to spare, Neighbours with no misses, 7 of 7 in
  Capitals and in Landmarks, and 450 points in Pinpoint and in Population. Daily only, because unlimited rounds can be made easier.

They appear as a line in the ending when they happen, at most one a round, and are kept on the map's page. There are no pop-ups, confetti, points, levels, sounds or
reminders, and nothing for merely opening the site. Milestones not yet reached are listed plainly, with how far along you are.

### How fast they come

Simulated over a year, using the real daily puzzles and a guess at how often each kind of player is right. Days until the middle player gets there:

| | Casual: 1 game, 4 days a week | Regular: 3 games, 6 days a week | Keen: all 8, and 3 unlimited | Extreme: all 8, and 30 unlimited |
|---|---|---|---|---|
| 10 found | 9 | 2 | 1 | 1 |
| 50 found | 54 | 11 | 3 | 1 |
| 100 found | 156 | 30 | 7 | 2 |
| First by heart | 68 | 42 | 38 | 38 |
| 25 by heart | 179 | 63 | 42 | 38 |
| 100 by heart | over a year | 112 | 51 | 41 |

So everyone meets something in the first two weeks, and playing a lot can't skip the wait. The usual questions draw on about 129 countries. Most of the rest only come up when small
countries are switched on, which leaves keen players something to look for. The figures are estimates; the gaps are two numbers in one place, easy to change.

**Data:** kept on the device and carried by the progress link, keeping the further step of the two devices. Past daily wins in Hot and cold and Flags are added at the
start, because their answers can be worked out from the date.

**Done when:** every round, won and lost, ends with the answer visible and nothing over it; no ending gives away another unfinished daily game; a year of made-up play matches
the table; an old progress link still works; and the user says it feels right.

## Part 2: Always know where you stand

| Change | Why |
|---|---|
| Neighbours keeps its country: "Kyrgyzstan: 1 of 4 found, 4 misses left" | The name disappears after the first guess in every round. On a normal phone the map doesn't label it either in 24 of the 88 puzzles. |
| Routes keeps its question and adds "3 guesses left", then "Not joined up yet" once you have named enough countries | Guesses left are shown only as empty rows. Losing with every guess green is rare: about 2% of simulated daily rounds. |
| "Not one of the 195 countries" appears below the box | It covers part of Guess and the name you typed. |
| Home: separate the tap areas of a game and its Unlimited link | They overlap by about 10 pixels, so a low tap opens the wrong one. |
| Home: one line explaining daily and unlimited play | Nothing explains "Unlimited". |
| "Change options" beside "Play another" | Changing continents now means going back to the home page. |
| A Play button on first-visit rules | The only ways out by touch are the X and tapping outside. |
| "Copy progress" instead of "Move"; no ", map" in shared results | Streaks are copied, not moved. |

**Done when:** reopening any unfinished round shows the full question and what is left, and no message covers a control.

## Part 3: Clear and tidy on every screen

| Change | Why |
|---|---|
| New score colours in Pinpoint and Population, with white text only from 95 points up | Text is hard to read for scores of 60 to 89 in light mode and 78 to 100 in dark. The tested colours reach at least 4.83:1 for every score; the standard is 4.5:1. |
| Laptop: fit Population's globe in the window | The bottom 23 pixels are cut off at 1440 by 800. |
| Laptop: keep the space of "I don't know" after it goes | The rows jump by 44 pixels after each answer. |
| Routes: names move clear of small-country markers | They overlap now and then, on phones and laptops. |
| Neighbours: wrong guesses are grey on the globe, in a shade that shows against land | They are bright yellow on the map and grey in the list. Missed answers in the other games stay orange, because they are what you should look at. |
| Settings wrap when space is short; the header fits at 200% zoom | On the smallest phones, or with enlarged text, options are cut off. |
| Even boxes in Unlimited, a border on dark panels, more room in Statistics and Population, tidier home rows after a win | Small polish, each confirmed. |
| Flags: remove the white line with borders inside the covers | A gap between covers would show the hidden colours. |
| High contrast: a darker coastline in light mode, a lighter one in dark | High contrast doesn't change it now. |
| Panels get 8px corners; `docs/design.md` records that Guess matches its box | The rules and the site disagree. |

**Done when:** every score from 0 to 100 passes in all four colour modes, and all eight games are checked at small phone, phone, iPad and laptop size.

## Part 4: Playable without seeing the screen

| Change | Why |
|---|---|
| Pinpoint speaks the pin's latitude and longitude when the map stops moving | A blind player can't tell where the pin is. |
| Routes speaks each result: "Algeria: off the route" | Nothing is announced after a guess. |
| Flags names the colours in each uncovered piece | The description only counts pieces. Colours alone give no more than the picture does. |
| Closing a panel after a round returns to the button you used | Focus jumps to the heading, with no outline. |
| Friends' results get a short text summary | They are only coloured squares, which breaks our rule on colour. |
| Suggestions scroll to the selected one, and close when focus moves elsewhere | They can be cut off or stay open. This affects hardware keyboards. |

**Done when:** each game can be finished by keyboard, and the browser's accessibility tree holds the question, each result and the ending.

## Part 5: Faster and smoother

| Change | Expected gain |
|---|---|
| Load the current landmark photo before the next one | Photo in 0.9 instead of 1.4 seconds on a slow connection |
| Reserve the flag's height | Rows no longer jump by 17 pixels on wide flags |
| Draw the resting globe in medium detail at normal zoom, always keeping every country | Redraw after a drag falls from 226 to 127 ms on a slowed processor. Without that rule, five tiny countries, Vatican City and Maldives among them, would vanish. |
| Lighter shapes for guessed countries while the globe moves | Helps mainly after many guesses: 86 to 53 ms at 45 |
| On a stalled connection, wait 1.5 seconds for the list of updates instead of 4; keep 4 for the files | A saved copy opens sooner. This changes ADR 0003, and the value needs testing. |

**Done when:** each gain is measured again, all 195 countries are still drawn, the offline tests pass, and daily puzzles are unchanged.

## Left out

| Suggestion | Why not |
|---|---|
| Split the map data so the home page opens sooner | It saves about 1 second, only on a first visit over a slow connection. It adds a build step and touches how daily answers are chosen. Look again if first visits feel slow. |
| Say which country a famous non-capital, such as Lagos, is in | A good idea, but it needs a new licensed city list. Kept for later. |
| Dark text on the green scores | It fails the same contrast test. |
| Grey tile colour for wrong guesses on the map | Almost invisible against land in dark mode. |
| A thicker coastline | It would blur small islands. |
| Stop preparing the map on the home page | It moves the wait to your first drag of the globe. |
| A one-second limit on all updates | More players would get an old version on a day the puzzles change. |
| Stop the idle animation loop | Its cost is under 1 ms a second, and a mistake would leave a frozen globe. |
| Convert flags to WebP | Little gain, and less sharp on an iPhone. |
| Game counts on Map and Facts, dividers in Settings, no bars beside laptop photos | Matters of taste. The agreed look stays. |

## How it will be built

- One pull request per part, into `revised-games`, reviewed by a fresh agent and published at the trial address.
- Each fault gets a test that fails before the fix. The full suite runs in Chromium and in Safari's engine.
- Streaks, saved rounds, challenge links and daily puzzles must not change.
- Going live is issue #25, with a check of a returning player's saved data.

## Not yet known

Nothing has been checked on a real iPhone. Safari's engine wouldn't run on this machine, so it is tested only on GitHub. Smoothness, battery use, VoiceOver and
the iPhone keyboard need a real phone (issue #3). Speed figures come from simulated slow connections and a slowed processor, so they compare versions rather than predict an iPhone.
