# Research

Gathered on 2026-12-26 from web pages; nothing was tested on a device. "(S)" marks a claim seen only
in a search summary, often of a third-party site, so check it before relying on it. Kept here is what
shapes a decision.

## How the popular games work

| Game | Round and limit | Feedback | Rollover |
|---|---|---|---|
| [Worldle](https://worldle.teuteuf.fr/) | Outline of a country, 6 guesses, then bonus rounds | Centre-to-centre distance, 8-way arrow, closeness % | Device midnight |
| Globle ([FAQ](https://globle-game.com/faq), S) | Hidden country on a globe, no limit | Heat colour, by nearest land borders | Local midnight (S) |
| Globle: Capitals ([directory](https://www.alldle.net/game/globle-capitals), S) | Hidden capital, no limit | Colour and kilometres between cities | Local midnight |
| [Travle](https://playtravle.com/how-to-play) | Link two countries by typing; at least 6 guesses, more on long routes | Marks for on the shortest route, one longer, a bigger detour, no help | Local midnight |
| GeoGuessr daily ([help](https://www.geoguessr.support/support/solutions/articles/206000090800-daily-challenge-reset-time-streak), S) | 5 locations, 3 minutes each | Distance and score | One time zone for everyone |
| Contexto and Semantle ([1](https://dailydles.com/games/contexto), [2](https://contexto-game.io/games/semantle/), S) | Hidden word, no limit | Rank or similarity, sorted by closeness | Not found |
| Flagle, WhereTaken, Countryle (S) | 6 guesses, or varies | Distance, arrow, and facts such as continent and population | Not found |

- **Sharing.** Worldle shares five squares; an early Globle share had the date, guesses, streak and
  average ([example](https://groups.google.com/g/rec.sport.football.college/c/0EiyUJNN97o)).
- **Country lists.** Worldle uses [ISO 3166-1](https://worldle.teuteuf.fr/), so territories count.
  Globle follows [a quiz site's list](https://github.com/the-abe-train/globle).
- **Small countries and names.** Globle zooms to a tiny country when it is chosen, and accepts old and
  alternative names ([changelog](https://github.com/the-abe-train/globle/blob/master/CHANGELOG.md)).
- **Colour.** Globle has a high-contrast option (same changelog). Nothing found for the others.
- **Multiplayer.** GeoGuessr has [challenge links](https://www.geoguessr.com/organizations) and live
  duels (S). No friend mode was confirmed in any other original game.

## What players complain about

Several date from 2022 and may be fixed.

1. Heat colours [read backwards](https://groups.google.com/g/rec.sport.football.college/c/0EiyUJNN97o): red taken to mean a bad guess.
2. Averages [lost](https://groups.google.com/g/rec.sport.football.college/c/0EiyUJNN97o) on changing browser.
3. Centre-to-centre distance called ["extremely deceptive"](https://news.ycombinator.com/item?id=30368705), and arrows [read backwards](https://news.ycombinator.com/item?id=30367906).
4. Tiny islands [waste the remaining guesses](https://buttondown.com/egholliday/archive/worldle/).
5. Unclear what counts as a "country", and [valid names rejected](https://apps.apple.com/us/app/worldle-geography-daily-guess/id1609883502?see-all=reviews).
6. Overseas territories make [baffling routes](https://apps.apple.com/us/app/travle-country-border-puzzle/id6760892359?see-all=reviews&platform=iphone), such as French Guiana joining France to Brazil.
7. [Crimea shown as Russian](https://apps.apple.com/gb/app/travle-country-border-puzzle/id6760892359) (S).
8. Long streaks [lost to one missed day](https://geoguessr.canny.io/feature-requests/p/daily-challenge-streak-freeze).
9. [Ads and forced sign-up](https://apps.apple.com/us/app/worldle-learn-geography-daily/id1610830002?see-all=reviews&platform=iphone), [subscription cost](https://apps.apple.com/us/app/geoguessr/id1049876497?see-all=reviews&platform=iphone), and [ticket limits](https://apps.apple.com/us/app/travle-country-border-puzzle/id6760892359?see-all=reviews&platform=iphone).

## What that means for us

- Measure hot and cold between nearest borders, say so, and treat "touching" as its own result.
- Never signal by colour alone: add a number, a word or a position.
- Accept aliases, old names, missing accents and near spellings. A rejected entry costs nothing.
- Keep tiny countries out of the normal daily answer; offer them in a harder mode.
- Publish the country list ([data.md](data.md)); overseas territories never count.
- Roll over at the player's local midnight, and let a round begun before midnight count for its day.
- Forgive a missed day in a streak, and let players export and import their history: Safari
  [deletes script-written storage after 7 days without interaction](https://webkit.org/tracking-prevention/)
  unless it is on the Home Screen.
- No ads, no sign-up, spoiler-free sharing.
- Copy no code: Globle's is [CC BY-NC-SA](https://github.com/the-abe-train/globle).

## Multiplayer on a static site

| Option | Cost | Depends on | How it fails |
|---|---|---|---|
| **One phone, passed around** | Free | Nothing | Only works in the same room |
| **Challenge link** carrying the puzzle and the sender's result | Free | Nothing but the players' messaging app | Results return only when a friend sends a link back; easy to cheat |
| Live, phone to phone, with public matchmaking ([PeerJS](https://peerjs.com/), [Trystero](https://github.com/dmotz/trystero)) | Free | Volunteer or shared servers with no uptime promise found | Trystero's docs [estimate 10-15% of connections](https://raw.githubusercontent.com/dmotz/trystero/main/docs/troubleshooting.md) cannot be made directly; locking the host's phone can stall the room; players' IP addresses are exposed to each other |
| Live, through [Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) | Free allowance, then from $5 a month | A Cloudflare account and a small program we deploy | Stops until the daily reset if the free allowance runs out |
| Live, through [Supabase Realtime](https://supabase.com/pricing) | Free: 200 connections, 2 million messages a month; then from $25 a month | A Supabase account | [Free projects pause](https://supabase.com/docs/guides/platform/free-project-pausing) after a quiet week and are resumed by hand |
| Live, through [Firebase Realtime Database](https://firebase.google.com/pricing) | Free: 100 connections, 10 GB a month | A Google account | Needs correct access rules, since its key is public |

[Ably](https://ably.com/docs/auth) needs a token server. PartyKit's hosted service
[closed in October 2026](https://blog.partykit.io/posts/hosted-platform-shutdown).

**Conclusion.** Passing the phone and challenge links need no service and suit a daily game, where
friends play hours apart. Dependable live play needs an outside service, which is the user's decision.
If they want it, Durable Objects fits best: the room's state lives in one place, so a phone that was
locked reconnects and reads it. iOS closes connections when a phone locks
([developer reports](https://developer.apple.com/forums/thread/696310)), so any live mode must expect
that. Nothing stops cheating while the page holds the answers.
