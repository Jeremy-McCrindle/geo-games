# Brief

What the user asked for on 2026-12-26. Change this file only when the user changes the ask;
choices made along the way go in `docs/adr/`.

## The product

- A web app of geography guessing games, following the patterns of the popular daily games.
  The user named Worldle, globe-based games, and hot-and-cold country guessing, where you try to
  find the country in as few guesses as possible. Hot and cold is the one they find most fun.
- Subjects: countries, continents and capitals.
- The user wants to be offered other games of this kind, and a proposal for what players can
  configure or customize.
- Every game has a daily puzzle and always allows more than one round a day. The daily puzzle is the same
  on every device, from a seed, without an external server (added 2026-12-26).
- Two groups to switch between, Countries and Capitals, that filter the list of games. Capitals will need new
  games (added 2026-12-26). The user chose Clues, starting from one clue and winnable in one go, and a set of five or
  seven questions that marks each answer before the next. They turned down a letter game, and asked for a popular
  kind of game in Countries.
- **Revised on 2026-12-27.** The user saved the first set as the branch `checkpoint-one` and asked for games that are more
  meaningful: each somewhat unique, and each helping people understand the geography of the world. The site is to be
  fun, quick games that teach geography. They kept country to country and hot-and-cold countries, asked for capitals from a
  country and for guessing populations, and accepted Neighbours. They turned down comparing true sizes. They added
  Landmarks: name the country of seven famous landmarks, with natural and built ones switched on or off, and a pool ordered by
  fame, so that a smaller pool keeps only the best known. The groups Countries and Capitals became Map and Facts.
- **Added on 2026-12-28:** achievements, done tastefully, with the rate at which they come over time and with use taken into account. Showing what
  a round taught must feel right, not lazily added on. `docs/improvements.md` holds the approved plan.
- Single player and multiplayer.
- Phones first: usually an iPhone, sometimes Android. It must also work on iPad and laptop.

## The look (added 2026-12-26, after the first prototypes)

- The user found the overall style and choices of the five prototypes "horrible".
- They asked for UI skills for the project first, then common theming and functionality across the
  games, from understanding the art style of the popular daily games. The games "don't have to be
  ever so unique".

## Constraints

- A hosted front end on something like GitHub Pages. The user does not think a back end is needed.
- The GitHub repo is public, under the MIT licence (changed 2026-12-27; it began private). So is the Pages site.
- Architecture is delegated to the agents.

## How the user wants to work

- The whole software development lifecycle, run by an orchestrator agent, starting with
  planning and research.
- Prototype-driven: settle the look and the interaction by choosing between things they can see,
  such as five screenshots or five HTML screens.
- They have little time and only a phone. Ask a few questions at once, in one batch.
