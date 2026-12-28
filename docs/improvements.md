# Improving the revised games

**Status: proposed on 2026-12-28. Nothing here is built yet.** It covers the eight games on the `revised-games` branch.

Four audits (performance, play, visual design, accessibility) made 38 claims. A different agent then tried to disprove each one, and the
orchestrator played all eight games and settled the open questions. **22 claims held up, 12 were partly right or overstated, and 4 were matters of taste.**
None was invented, but several suggested fixes would have done harm. They are listed under "Left out".

The main finding: the games work, but they often hide what you just learned. That comes first.

## Decisions for you

1. **Should statistics stop opening by themselves after a daily game?** Recommended: yes. They cover the map and the facts 1.3 seconds after the round ends.
   Your streak would appear on the result itself, and the Statistics button stays. Challenge results between friends would still open.
2. **Should a finished daily game offer the next one you haven't played?** Recommended: yes, as one button such as "Next: Routes". Today you have to go back to the home page.
3. **When should the revised games replace the live site?** Recommended: after parts 1 to 3, which fix what every player meets. Parts 4 and 5 can follow on the live site.

## Part 1: Show what the round taught

| Change | Why |
|---|---|
| Statistics no longer open by themselves after a daily round; the result shows the streak (decision 1) | In all eight games the panel hid the answer. `docs/design.md` says a round ends with the answer on a map and something worth remembering. |
| Name the places on the final map in Pinpoint, Capitals, Population and Landmarks | The maps show coloured shapes with no names. In a trial of 16 rounds, 80 of the 83 places in view could be named without overlap. |
| Tapping a row in those four games turns the globe to that place and names it | 13 of the 96 places in the trial were on the far side of the globe. |
| Pinpoint's result names the place: "Germany: 5,589 km away, 6 points" | The name now moves to a list below the button. |
| "I don't know" is answered "It is Abuja", not "Wrong, it is Abuja" | The list already says "Skipped". |
| After a shortest win in Routes, say "Another shortest route", or nothing if it is the same one | The example reads like a correction. |
| "Your seven capitals" instead of "All seven capitals"; "1 point" instead of "1 points" | The heading appears above scores such as 1 of 7. |
| A button for the next unplayed daily game (decision 2) | It keeps a short session going. |

**Done when:** every daily game, won and lost, ends with the answer visible and nothing over it; every place asked about can be found by name on the map; no result gives away another unfinished daily game.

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
