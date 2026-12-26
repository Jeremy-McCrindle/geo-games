# Design

One look and one set of functions for every game. The user rejected five prototypes that each had
their own style, and asked for common theming and functionality based on how the popular daily games
look. "They don't have to be ever so unique."

## What the popular games share

Seen at iPhone size on 2026-12-26, at the start and mid-round where they allowed it: Wordle,
Connections, Contexto, Worldle, Globle, Travle and Flagle.

| Convention | Seen in | Ours |
|---|---|---|
| Plain page, mostly white | Wordle, Worldle, Flagle, Contexto (cream) | White; near-black in dark mode |
| Slim header, title or menu, small icons on the right | All | Back, title, then How to play, Statistics, Settings |
| One puzzle object, large and undecorated | Worldle's outline, Flagle's flag, Globle's globe | Same |
| Text box with a button beside it | Worldle, Globle, Travle, Flagle | Same, with suggestions |
| Guesses as tidy rows: name, distance, direction | Worldle | Same |
| Empty slots when guesses are limited | Wordle, Worldle, Flagle | Same |
| Colour kept for feedback | Wordle, Globle | Heat colours, and green for correct |
| How to play in a panel, with examples | Wordle, Globle | Same, opens on the first visit |
| Start list: icon, name, one line, Play | Wordle, Connections, Contexto | Home page |
| Sans-serif, bold titles, dark round-ended buttons | Wordle, Connections | Libre Franklin |

What we leave out: advertisements, accounts, upsells, tips that interrupt, and Globle's coloured
background.

## Tokens

Defined once at the top of `site/app.css`, for light, dark and high contrast.

- **Type:** Libre Franklin, 400 to 800. 16px body, 20px title, 24px home heading. Numbers are tabular.
- **Shape:** 8px corners on boxes, fully round buttons, 1px borders, no shadows except under a panel.
- **Heat:** six steps from pale yellow to dark red. Each step is darker than the last, so the order
  survives without seeing hue. High contrast runs from pale to dark blue.
- **Points:** in Pinpoint, green that deepens with the score. Heat would make a good score look like a bad one.
- **Correct:** green, always with the word or a tick.

## Shared functions

Every game has: a daily puzzle that changes at the player's midnight, unlimited play at any time from the continents you choose,
suggestions while typing, How to play, statistics with streaks, sharing without spoilers, km or miles,
light or dark, high contrast, giving up, challenging a friend by link, moving streaks by link, and a round that survives closing the page.

Distance is always the gap between the nearest borders, or between cities when the answer is a city.

## Games

The home page has two groups, Countries and Capitals, and shows one at a time; it reopens on the last one used.
The user asked for this on 2026-12-26 because the list was getting long. A game that exists in both groups keeps
its name, and the header says which group it is.

| Game | Find | Limit | Feedback |
|---|---|---|---|
| Hot and cold (Countries) | the hidden country | none | heat on the globe, distance; closest first |
| Hot and cold (Capitals) | the hidden capital | none | the same, between cities |
| Shapes | the country from its outline | 6 | distance, direction, closeness |
| Routes | the countries that join two others by land | the shortest, and 4 more | on a shortest route, one country longer, or off the route |
| Pinpoint (both) | five countries, or five capitals, on a map with only coasts | 5 pins | distance and up to 100 points each |
| Clues | the capital, from the outline of its country | 6 | distance, direction, closeness, and an easier clue |
| Quiz | seven capitals, one at a time | one answer each | right or wrong with the answer, then the next |
| Higher or lower | whether the next country has more people | until a miss, or 20 | right or wrong with the figure |
| Flags | the country from its flag, a sixth at a time | 6 | the same, and another piece of the flag |

Pinpoint and Higher or lower have no typing. In Pinpoint the pin stays in the middle and the map moves under it, so a finger
never hides the spot. More points win there, and in Quiz and Higher or
lower; fewer guesses win everywhere else.

A new game must fit the shell. Add it here first.
