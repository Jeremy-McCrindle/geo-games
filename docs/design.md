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
- **Shape:** 8px corners on boxes and panels, fully round buttons (Guess matches the box it stands beside), 1px borders, no shadows except under a panel.
- **Heat:** six steps from pale yellow to dark red. Each step is darker than the last, so the order
  survives without seeing hue. High contrast runs from pale to dark blue.
- **Points:** in Pinpoint, green that deepens with the score. Heat would make a good score look like a bad one.
- **Correct:** green, always with the word or a tick. `--right` is for maps and lines, `--good` for fills that carry white text.
- **Missed on the map:** grey (`--miss`) for a wrong guess in Neighbours; orange for an answer you missed, because that is the one to look at.

## Shared functions

Every game has: a daily puzzle that changes at the player's midnight, unlimited play at any time from the continents you choose,
suggestions while typing, How to play, statistics with streaks, sharing without spoilers, km or miles,
light or dark, high contrast, giving up, challenging a friend by link, moving streaks by link, and a round that survives closing the page.

Distance is always the gap between the nearest borders, or between cities when the answer is a city.

## Options

From the user's notes on 2026-12-28. Every group of options has a heading that says what it decides. Choices are named so that they read as a set ("Made by: Both, Nature,
People"). A number is a bar of a few clear steps with the labels inside it, never a continuous slider, and the line below gives an example of what
the choice means. No combination of options should be impossible to play without saying why.

## Without seeing the screen

Every game can be played by keyboard and followed by a screen reader. `speak()` says what the page shows only as a picture: the verdict on
a guess, where Pinpoint's pin rests, the piece of flag just uncovered, and how the round ended. Flags describes the main colours of each piece shown,
read from the picture itself, and never symbols, which could give more away than the picture does. A friend's squares are also put in words.

## Games

Each game teaches one thing that no other game here does, and a round ends with the answer on a map and something worth
remembering about it. The user asked for this on 2026-12-27. Nothing opens over it: the globe names the answer, then come the result, the fact, one row for what was
added to your map, and one main button for what is next. A milestone is a bold line in that row, never a pop-up. The home page has two groups, Map and Facts, and shows one at a time; it reopens on the last one used.

| Game | Find | Limit | Feedback |
|---|---|---|---|
| Hot and cold | the hidden country | none | heat on the globe, distance; closest first |
| Routes | the countries that join two others by land | the shortest, and 4 more | on a shortest route, one country longer, or off the route |
| Neighbours | every country that borders this one | 4 misses | borders it, or how far away it is |
| Pinpoint | five places, some countries and some capitals, on a map with only coasts | 5 pins | distance and up to 100 points each |
| Capitals | seven capitals, one at a time | one answer each | right or wrong with the answer, then the next |
| Population | how many people live in five countries, on a slider | one answer each | the figure, up to 100 points, and the two countries closest in size |
| Flags | the country from its flag, a sixth at a time | 6 | distance, direction, closeness, and another piece of the flag |
| Rivers and mountains (on trial at `#nature`, not on the home page) | five rivers and ranges: place some, name a country of the others | one answer each | up to 100 points each, the whole feature, its countries and a fact |
| Landmarks | the country of seven landmarks, from name and photo | one answer each | right or wrong, where it is, and a fact |

Pinpoint and Population have no typing. In Pinpoint the pin stays in the middle and the map moves under it, so a finger
never hides the spot. In Population the slider moves in equal ratios, because twice too many is as wrong as half. More points win
in games of a few questions, fewer misses in Neighbours, and fewer guesses in the rest.

A new game must fit the shell. Add it here first.
