# First release

The user approved the look, the first three games, friend challenges as the next piece, and "Geo Games"
as the name for now, on 2026-12-26. `docs/design.md` holds the look and the functions every game shares.

## In it

- **Countries:** Hot and cold, Shapes, Flags, Routes, Higher or lower and Pinpoint.
- **Capitals:** Hot and cold, Clues, Quiz and Pinpoint.
- Each game has a daily puzzle, its own streak, and unlimited play at any time. The two kinds of Pinpoint never use
  the same country on the same day.
- **Alone:** statistics, streaks and spoiler-free sharing, saved on the device.
- **Unlimited rounds** can be kept to some continents, and can let small countries in. The choice is remembered.
- **On several devices:** a link carries your daily results to another device, where the two histories are joined.
- **With friends:** a challenge link gives a friend the same puzzle and your score to beat. Their reply
  adds their score, so a group of up to twelve builds one table by passing the link on.
- **Settings:** theme, km or miles, high contrast, your name.

## Rules worth stating

- The day changes at the player's midnight. A round begun before midnight counts for its own day. If it is reopened
  the next day, the player is asked whether to finish it.
- Everyone gets the same daily puzzle on every device, with no server: it is worked out from the date.
- Each device keeps the result of every daily puzzle, and works out statistics from those. A day played on two devices
  counts once, with the result of the device that adds the other's. A round finished
  today on the other device replaces an unfinished one here, after asking.
- The daily puzzle ignores the choice of continents. An unlimited round carries it in its seed, as `k3j9x2-fex` for
  Africa, Europe and small countries, so a challenge asks both players the same. Seeds without it keep their puzzle.
- Only daily rounds count in statistics. A challenge on today's puzzle is today's puzzle; any other
  challenge is not counted.
- A Routes puzzle needs three to six countries and has more than one shortest route. It follows the borders
  in `docs/data.md`, so a border the map leaves neutral, such as Morocco and Mauritania's, cannot be crossed.
- Clues starts with one clue, the outline, which is enough to win in one. Typing a country does not bring up its
  capital in Clues or Quiz, unless the capital starts with the country's name, as Kuwait City does. The daily Quiz
  leaves out the capitals of that day's other games, and may ask for a country again sooner to do so.
- Higher or lower only compares countries that differ by at least 30%, because its figures are from 2019.
- In a challenge the first result stands. Your own score comes from your phone, never from a link, and the
  last 100 finished rounds are remembered.
- A challenge for a day that has not started where you are waits until it does.
- Both kinds of Hot and cold, Shapes, Flags and Clues walk one shuffled list from different starting points, so for years they
  do not share an answer on the same day. Days before 2026-12-31 keep their first order.
- Unfinished unlimited rounds and challenges are each remembered.
- iOS keeps a Home Screen app's data apart from Safari's, and opens links in Safari, so the home page has a place to
  paste a challenge or progress link.
- Every daily answer appears once before any returns. **Adding or removing a country, or its place
  in the answer list, reshuffles the days**, so do it knowingly.
- What counts as a country, and which countries are never answers, is in `docs/data.md`.

## Later

In GitHub issues. Live play between phones needs an outside service (`docs/research.md`), so it waits for the
user to ask.
