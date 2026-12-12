export const DISSOLUTION_SLUG = 'next-israeli-election-called-by';
export const IRAN_WAR_SLUG = 'israel-x-iran-ceasefire-continues-throughptptpt-20261126';
export const AIRSPACE_SLUG = 'israeli-airspace-closed-by';
export const API_URL = `https://gamma-api.polymarket.com/events?${new URLSearchParams([
    ['limit', '50'],
    ['slug', DISSOLUTION_SLUG],
    ['slug', IRAN_WAR_SLUG],
    ['slug', AIRSPACE_SLUG],
])}`;

function asArray(value) {
    const result = typeof value === 'string' ? JSON.parse(value) : value;
    if (!Array.isArray(result)) throw new Error('Expected an array');
    return result;
}

export function isProbabilityRange({ lower, upper }) {
    // Allow for subtraction error at the inclusive five-percentage-point boundary.
    return upper - lower >= 0.05 - Number.EPSILON;
}

const percent = new Intl.NumberFormat('he-IL', { style: 'percent', maximumFractionDigits: 4 });
const marginPercent = new Intl.NumberFormat('he-IL', { style: 'percent', maximumFractionDigits: 0 });

export function getProbabilityDisplay(odds, formatter = percent) {
    if (!isProbabilityRange(odds)) return { value: formatter.format(odds.probability), margin: null };
    // Center on the displayed bounds, which may have been clamped or capped.
    const midpoint = (odds.lower + odds.upper) / 2;
    const margin = (odds.upper - odds.lower) / 2;
    return {
        value: formatter.format(midpoint),
        // Avoid rounding an exact half point down because of subtraction error.
        margin: marginPercent.format(margin + Number.EPSILON),
    };
}

export function formatProbability(odds, formatter = percent) {
    const { value, margin } = getProbabilityDisplay(odds, formatter);
    return margin === null ? value : `${value} (±${margin})`;
}

function isResolved(market) {
    return market.umaResolutionStatus === 'resolved';
}

function hasMarketOdds(event, market) {
    return isResolved(market) || (!event.closed && !market.closed && !market.archived && market.active !== false);
}

function parsePrice(value) {
    if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') {
        throw new Error('Invalid market price');
    }
    const price = Number(value);
    if (!Number.isFinite(price) || price < 0 || price > 1) throw new Error('Invalid market price');
    return price;
}

function getBinaryProbabilities(market) {
    const outcomes = asArray(market.outcomes).map(outcome => String(outcome).trim().toLowerCase());
    if (outcomes.length !== 2 || !outcomes.includes('yes') || !outcomes.includes('no')) {
        throw new Error('Expected Yes/No outcomes');
    }

    if (isResolved(market)) {
        const payouts = asArray(market.outcomePrices).map(parsePrice);
        if (payouts.length !== 2 || Math.abs(payouts[0] + payouts[1] - 1) > Number.EPSILON) {
            throw new Error('Invalid settlement payouts');
        }
        return Object.fromEntries(outcomes.map((outcome, index) => {
            const probability = payouts[index];
            return [outcome, { probability, lower: probability, upper: probability }];
        }));
    }

    if (market.bestBid == null && market.bestAsk == null) throw new Error('Market has no bid or ask');
    const [bid, ask] = [market.bestBid ?? 0, market.bestAsk ?? 1].map(parsePrice);
    if (bid > ask) throw new Error('Market bid exceeds ask');

    // Gamma quotes the first outcome; complement and reverse its bounds for the other.
    const midpoint = (bid + ask) / 2;
    return {
        [outcomes[0]]: { probability: midpoint, lower: bid, upper: ask },
        [outcomes[1]]: { probability: 1 - midpoint, lower: 1 - ask, upper: 1 - bid },
    };
}

const marketMonths = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december',
];
const israelDateFormat = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Jerusalem', year: 'numeric', month: 'numeric', day: 'numeric',
});

function getMarketDeadline(slug, pattern) {
    // Gamma's endDate can differ from the deadline stated in the market slug.
    const [, monthName, day, year] = pattern.exec(slug) ?? [];
    const month = marketMonths.indexOf(monthName);
    const deadline = new Date(Date.UTC(Number(year), month, Number(day)));
    if (deadline.getUTCFullYear() !== Number(year) || deadline.getUTCMonth() !== month || deadline.getUTCDate() !== Number(day)) {
        throw new Error(`Invalid market deadline: ${slug}`);
    }
    return deadline;
}

function getPeriodOutcomes(events, eventSlug, now = new Date(), { marketPrefix = eventSlug, outcome = 'yes' } = {}) {
    if (!Array.isArray(events)) throw new Error('Expected an array of events');
    const event = events.find(event => event?.slug === eventSlug);
    if (!Array.isArray(event?.markets) || !event.markets.length) {
        throw new Error(`Event has no markets: ${eventSlug}`);
    }
    const deadlinePattern = new RegExp(`^${marketPrefix}-([a-z]+)-(\\d{1,2})-(\\d{4})$`);
    const deadlines = event.markets.map(market => {
        if (!market || !hasMarketOdds(event, market)) throw new Error(`Market is unavailable: ${market?.slug}`);
        return { end: getMarketDeadline(market.slug, deadlinePattern), odds: getBinaryProbabilities(market)[outcome] };
    }).sort((a, b) => a.end - b.end);

    const periods = deadlines.map(({ end, odds }, index) => {
        const previous = deadlines[index - 1];
        if (!previous) return { start: null, end, ...odds };
        if (end.getTime() === previous.end.getTime()) throw new Error(`Duplicate deadline: ${eventSlug}`);
        const start = new Date(previous.end);
        start.setUTCDate(start.getUTCDate() + 1);
        return { start, end, ...subtractProbabilities(odds, previous.odds) };
    });

    const { year, month, day } = Object.fromEntries(
        israelDateFormat.formatToParts(now).map(({ type, value }) => [type, value]),
    );
    const today = Date.UTC(Number(year), Number(month) - 1, Number(day));
    return periods.filter(({ end }) => end.getTime() >= today);
}

export function getDissolutionOutcomes(events, now) {
    return getPeriodOutcomes(events, DISSOLUTION_SLUG, now);
}

export function getIranWarOutcomes(events, now) {
    // The event asks whether the ceasefire holds. Its dated markets omit the event suffix.
    return getPeriodOutcomes(events, IRAN_WAR_SLUG, now, {
        marketPrefix: 'israel-x-iran-ceasefire-continues-through',
        outcome: 'no',
    });
}

export function getAirspaceOutcomes(events, now) {
    return getPeriodOutcomes(events, AIRSPACE_SLUG, now);
}

function subtractProbabilities(later, earlier) {
    // Independently priced deadlines can disagree; a period cannot have negative odds.
    return {
        probability: Math.max(0, later.probability - earlier.probability),
        lower: Math.max(0, later.lower - earlier.upper),
        upper: Math.max(0, later.upper - earlier.lower),
    };
}
