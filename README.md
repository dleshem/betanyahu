# betanyahu

A static Hebrew page for betanyahu.com showing the probability of three events
by period. The 📊 link next to each heading opens the source on Polymarket.

- **פיזור הכנסת** uses **Yes** from the [next election called market](https://polymarket.com/event/next-israeli-election-called-by).
  The event is the formal dissolution of the Knesset or official scheduling
  of a snap election.
- **מלחמה עם איראן** uses **No** from the [Israel–Iran ceasefire market](https://polymarket.com/event/israel-x-iran-ceasefire-continues-throughptptpt-20261126).
  The market asks whether the ceasefire continues, so **No** means it breaks
  under Polymarket's rules.
- **המרחב האווירי נסגר** uses **Yes** from the [Israeli airspace closure market](https://polymarket.com/event/israeli-airspace-closed-by).
  The market covers a general closure of Israeli airspace to commercial
  flights. Holiday closures are excluded.

## Periods and probabilities

Each refresh picks up new deadlines and shows those ending today or later
in Israel, in chronological order. The earliest deadline uses its cumulative
odds. Each later period starts the day after the previous deadline and uses
the difference between the two cumulative probabilities, even if the previous
deadline has passed. For example, if the cumulative **No** odds are 16% through
January and 22.5% through February, the February row shows 6.5%.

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
is displayed with zero spread. A missing live bid uses the lower price bound
of 0. A missing ask uses the upper bound of 1.
An empty book, invalid quotes, or a bid above the ask fails the refresh and
retains the previous data.

Period differences use unrounded probabilities. The lower bound is the later
deadline's bid minus the earlier deadline's ask. The upper bound is the later
ask minus the earlier bid. Negative differences and bounds are clamped to zero.
These derived bounds use the same 5-point display cutoff. The displayed
midpoint and margin use the final bounds before rounding, so clamping can
shift the displayed midpoint.

## Updates

The browser fetches all three events in a single HTTP request to the
[Gamma `/events` endpoint](https://gamma-api.polymarket.com/events) with repeated
`slug` query parameters and `limit=50`, on page load, every minute, and when the page becomes
visible again. Events are matched by slug, regardless of response order.
The Hebrew status card links to Polymarket, shows the last successful pull time in
the visitor's local time (today, yesterday, or a full date), and counts down to the
next pull. “עדכון עכשיו” fetches immediately and restarts the one-minute countdown
after the request finishes. Concurrent requests are prevented, and failed pulls
retain the previous data and timestamp with a visible error message. All events
and their deadlines must validate before any section updates.

The page automatically follows the device's light or dark color-scheme preference.
The footer credits Danny Leshem, links his name to https://dannyleshem.com,
and links “github” to the source repository.

## Local development

No packages or build step are required. Serve `docs/` over HTTP:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

The browser needs HTTPS access to `gamma-api.polymarket.com` and the API must allow
cross-origin requests from the site. No API key is required. Loading uses a
spinner, and failed requests can be retried with the refresh button.

Deploy `docs/` through the existing GitHub Pages setup. All odds load at runtime.

Run the probability regression tests with `node --test`.
