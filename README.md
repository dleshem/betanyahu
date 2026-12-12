# betanyahu

A Hebrew, static election-odds page for betanyahu.com. A native dropdown lets
visitors choose one role market at a time, with prime minister selected by
default:

| Role | Polymarket event |
| --- | --- |
| ראש הממשלה | [Next PM](https://polymarket.com/event/who-will-be-the-next-prime-minister-of-israel-after-the-next-election) |
| שר הביטחון | [Defense](https://polymarket.com/event/next-israeli-minister-of-defense) |
| שר החוץ | [Foreign affairs](https://polymarket.com/event/next-israeli-minister-of-foreign-affairs) |
| שר האוצר | [Finance](https://polymarket.com/event/next-israeli-minister-of-finance) |
| שר המשפטים | [Justice](https://polymarket.com/event/next-israeli-minister-of-justice) |
| השר לביטחון לאומי | [National security](https://polymarket.com/event/next-israeli-minister-of-national-security) |
| שר הפנים | [Interior](https://polymarket.com/event/next-israeli-minister-of-interior) |
| יו״ר הכנסת | [Knesset speaker](https://polymarket.com/event/who-will-be-the-next-speaker-of-the-knesset-20261019103128390) |

Every live market's probability uses the bid–ask midpoint, calculated directly as
`(bestBid + bestAsk) / 2` from the Gamma event response. When the bid–ask spread is
**5 percentage points or more**, the page displays the bid–ask range instead of
the midpoint alone. Ranges emphasize the midpoint with a smaller, muted margin
in parentheses, rounded to the nearest whole percentage point (for example, bids
and asks of `14%` and `30%` display as `22% (±8%)`). Smaller spreads display the midpoint.
The cutoff uses unrounded quotes and includes exactly 5 percentage points.
This applies to all sections. Quotes apply to the first outcome. The other outcome
uses `1 - midpoint` with range bounds `1 - ask` and `1 - bid`.
When Polymarket marks a market resolved, the final payout from `outcomePrices`
is displayed with zero spread. A missing live bid
uses the lower price bound of 0; a missing ask uses the upper bound of 1.
An empty book, invalid quotes, or a bid above the ask fails the refresh and
retains the previous data. All filtering, ranking, and period differences use
these unrounded midpoint probabilities. Calculated periods use the later deadline's lower bound minus the
earlier deadline's upper bound, and the later upper bound minus the earlier
lower bound, with negative endpoints clamped to zero. These derived bounds
use the same 5-point display cutoff. The displayed midpoint and margin are
calculated from the final bounds before display rounding; their center can differ
from the probability used for ranking and calculations.

All eight role markets are loaded into memory together, so changing roles updates
the 📊 source link beside the dropdown and results immediately without fetching.
Closed role markets stay selectable and show their settled result when available.
The section title stays “הממשלה הבאה”. The PM choice reads “ראש הממשלה”; minister and speaker choices include
“(עד 28 לפברואר 2027)”. The selection stays in place during refreshes. The minister
and speaker lists show the no-appointment outcome if it settles with a positive
**Yes** payout. Every other live outcome above 1% and every settled outcome with
a positive **Yes** payout is ranked by its unrounded probability.

The first section, “ממשלה חדשה”, shows non-cumulative probabilities from
[the next government formed market](https://polymarket.com/event/next-israeli-government-formed-by).
The 📊 source link beside the section title opens the event. The section shows
deadlines from today onward in chronological order, using the date in Israel.
It picks up new deadlines on refresh. The earliest market deadline uses its
cumulative **Yes** odds. Each later period runs from the day after the previous
deadline through the current deadline and uses the difference in their cumulative
**Yes** odds, even when the previous deadline has passed. For example, December
7–15 uses the December 15 odds minus the December 6 odds.

Period differences use unrounded midpoint probabilities and combine quote bounds.
Negative differences and bounds are clamped to zero. The values keep their
original scale. Every deadline in the event must validate before any section updates.

Immediately after “ממשלה חדשה”, “פיזור הכנסת” shows non-cumulative probabilities from
[the next election called market](https://polymarket.com/event/next-israeli-election-called-by).
The trigger is the formal dissolution of the Knesset or official scheduling of a
snap election. The 📊 source link beside the section title opens the event.
The first period starts at market creation on October 30, 2026. As in “ממשלה חדשה”,
each refresh calculates the odds for every period and shows only those ending
today or later in Israel. For example, the June 30, 2027 deadline
splits April–December into two periods. April–June uses the June 30 odds minus
the March 31 odds. July–December uses the December 31 odds minus the June 30 odds.

Directly below “פיזור הכנסת”, “מלחמה עם איראן” shows the probability that the
[Israel–Iran ceasefire](https://polymarket.com/event/israel-x-iran-ceasefire-continues-throughptptpt-20261126)
first breaks in each period under Polymarket's rules. The market asks whether
the ceasefire continues, so this section uses **No** for each deadline.
For example, if the cumulative **No** odds are 16% through January and 22.5%
through February, the February row shows 6.5%. The section uses the same
date filtering and bid–ask calculations as “פיזור הכנסת”.

After “מלחמה עם איראן”, “קואליציה” lists the active outcomes from
[the next government coalition market](https://polymarket.com/event/next-israeli-government-coalition).
Its short description explains that the first government must be approved by the
current, 26th Knesset, without another election. Party codes expand to Hebrew
names; “Other” is shown as “הרכב אחר”. “No government formed” appears if it
settles with a positive **Yes** payout. All other live and settled outcomes are
shown, including those at or below 1%, ordered by their unrounded **Yes**
probabilities. The probabilities are not renormalized after excluding an
outcome. The 📊 link beside the heading opens the coalition market.

The browser fetches all 12 events in a single HTTP request to the
[Gamma `/events` endpoint](https://gamma-api.polymarket.com/events) with repeated
`slug` query parameters and `limit=50`, on page load, every minute, and when the page becomes
visible again. Events are matched by slug, regardless of response order.
The Hebrew status card links to Polymarket, shows the last successful pull time in
the visitor's local time (today, yesterday, or a full date), and counts down to the
next pull. “עדכון עכשיו” fetches immediately and restarts the one-minute countdown
after the request finishes. Concurrent requests are prevented, and failed pulls
retain the previous data and timestamp with a visible error message. All events
must load before any section updates. Available odds and settled payouts must
validate, keeping the shared timestamp accurate.

Under “הממשלה הבאה”, the page displays candidate
portraits, names, and percentages. Portraits use
each market's `image` URL, falling back to its `icon` URL. Known candidate names
are displayed in Hebrew; new names from the event are still included. There is no
server-side fetch, generated data file, or deployment schedule.

The page automatically follows the device's light or dark color-scheme preference.
The role dropdown retains an accessible name without a visible label. Long role
choices wrap within the native select control, and coalition names wrap within
their rows. The footer credits Danny Leshem, links his
name to https://dannyleshem.com, and links “github” to the source repository.

## Local development

No packages or build step are required. Serve `docs/` over HTTP:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

The browser needs HTTPS access to `gamma-api.polymarket.com` and the API must allow
cross-origin requests from the site. Portraits load directly from the image hosts
in the API response. No API key is required. Loading uses a spinner; failed
requests can be retried with the refresh button. Missing or
failed portraits leave a neutral placeholder without hiding the candidate.

Deploy `docs/` through the existing GitHub Pages setup. All candidate data is loaded
at runtime.

Run the probability regression tests with `node --test`.
