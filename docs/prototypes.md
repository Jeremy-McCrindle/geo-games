# Stage 1 prototypes

Five throwaway, playable answers to "what is this game like to look at and play?". The user picks
from them on an iPhone and may mix parts. They live in `site/prototypes/<slug>/` and share only data
and helpers (`site/prototypes/shared/kit.js`), never a look.

| | Slug | Game | How you guess | How it says warmer or colder |
|---|---|---|---|---|
| A | `globe` | Hot and cold: find the country | Spin a 3D globe and tap | The country lights up on the globe, with kilometres |
| B | `ladder` | Hot and cold: find the country | Type | Each guess takes its place on a tall thermometer |
| C | `fog` | Hot and cold: find the capital | Tap anywhere on a flat chart | "Warmer" or "colder" only; fog covers the half ruled out |
| D | `crossing` | Different game: cross from one country to another by land | Tap a neighbour | Not hot and cold: steps used against the shortest route |
| E | `pinpoint` | Different game: pin the capital, 1 or 2 players on one phone | Drag a map under a fixed pin | Not hot and cold: closest pin wins the round |

## Rules for every prototype

- Everything is in `site/prototypes/<slug>/`: plain HTML, CSS and JavaScript, no build step. Use the
  shared kit and data; change nothing in `shared/`. No requests to other sites, so no web fonts:
  choose from fonts iOS already has, with fallbacks.
- One real daily puzzle, from `pick(list, '<slug>', seed)`, where `?seed=anything` overrides the
  date. After the round, "Play another" starts a random one.
- Answers come from countries people have heard of: `!c.tiny`, `c.pop > 3e6`, and not ISR or PSE.
  Any of the 195 can be a guess.
- iPhone Safari first: design at 393 x 659 (bars showing) and check 375 x 548. Then make iPad
  (820 x 1106) and laptop (1440 x 800) good, using the space and not just stretching.
  Mouse and keyboard work there too.
- Use `100dvh`, `viewport-fit=cover` and safe-area insets. Inputs are at least 16px, so iOS does
  not zoom in. Touch targets are at least 44px. The iOS keyboard covers the bottom of the page
  without resizing the layout, so put the text input and its suggestions at the top, or follow
  `visualViewport`. Prevent page scroll and pinch-zoom only on the map itself.
- Colour is never the only signal: pair it with a number, word, position or pattern.
- Say what is being measured, once, where the player sees it. One line of instruction at the start,
  not a tutorial.
- Unrecognised or repeated guesses never cost a turn.
- Include a "Give up" that reveals the answer, a satisfying end state, and a spoiler-free share text
  (`navigator.share`, falling back to the clipboard).
- Respect `prefers-reduced-motion`. Keep dragging smooth: draw to canvas, at most once a frame, with
  device pixel ratio capped at 2, and consider a coarser drawing while moving.
- `<meta name="robots" content="noindex">`, a title, and a small link back to `../`. Nothing
  personal, and no name for the product. Do not reuse another game's name, artwork or wording.
