# What the games do

The user approved the look, friend challenges, and "Geo Games" as the name for now, on 2026-12-26, and the set of games
below on 2026-12-27. `docs/design.md` holds the look and the functions every game shares. The first set of ten games is
the branch `checkpoint-one`; `docs/adr/0006` says what changed.

## In it

- **Map:** Hot and cold, Routes, Neighbours and Pinpoint.
- **Facts:** Capitals, Population, Flags and Landmarks.
- Each game has a daily puzzle, its own streak, and unlimited play at any time.
- **Alone:** statistics, streaks and spoiler-free sharing, saved on the device.
- **Your map:** every country you get right is found; right again a week later, known; right once more a month after that, by heart.
  A few milestones mark the way. The user approved it on 2026-12-28 (`docs/improvements.md`).
- **Unlimited rounds** can be kept to some continents, and can let small countries in. The choice is remembered.
  Pinpoint can be kept to countries or capitals. Landmarks has its own choice: made by nature, by people or both, and how many of the best known, in steps of 50 (25 in a short list, 100 in the far part of a long one) up to all.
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
- Your map (`site/atlas.js`) counts unlimited rounds too, and lost ones for what was right in them. It counts to 193: no game asks about Israel or Palestine.
  The waits are `GAPS`; an excellent round counts only when it is the daily one. The progress link carries the map, and joining keeps the further step.
- A Routes puzzle needs three to six countries and has more than one shortest route. It follows the borders
  in `docs/data.md`, so a border the map leaves neutral, such as Morocco and Mauritania's, cannot be crossed.
- Typing a country in Capitals does not bring up its capital, unless the capital starts with the country's name, as Kuwait City
  does.
- No game gives away what another asks the same day. The daily Capitals and Population leave out what Pinpoint asks for, and Capitals
  also what Landmarks mentions, so one may return sooner. The facts at the end of a round leave out what an unfinished daily game asks (`secret`).
- Challenge links are version 2. A version 1 link to Capitals or Pinpoint, which ask other things now, says that it is too old.
- Landmarks draws the daily seven from the best known, never two in one country: five with a photo, from the first 100, and since 2026-12-31 also a river and a
  mountain range, from the first 35 of each, which do not come back within ten days. Those two avoid countries that the day's Pinpoint and Neighbours ask for. They were first tried as a game of their own; the user chose
  to have them here, as part of "Made by: Nature". A feature whose name gives a country away, such as the Niger, is left out.
- An unlimited Landmarks seed ends in `-50w` for the 50 best known made by nature, `-50b` by people, `-100a` for both. Seeds ending in `n` or in no letter are from before rivers
  and ranges, and still give the same rounds. A landmark on a border has two right answers. A river or range has all its countries; one it only touches, or that some
  sources count, is accepted (`also`), and shown only to a player who gave it.
- Population gives 100 points within a tenth of the figure, 50 for twice or half, 8 for ten times.
- Neighbours needs at least three neighbours. Borders through overseas or disputed parts are neither right nor wrong (`special` in `site/app.js`).
- In a challenge the first result stands. Your own score comes from your phone, never from a link, and the
  last 100 finished rounds are remembered.
- A challenge for a day that has not started where you are waits until it does.
- Hot and cold and Flags walk one shuffled list from different starting points, so for years they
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
