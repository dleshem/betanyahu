import assert from 'node:assert/strict';
import test from 'node:test';
import {
    API_URL, DISSOLUTION_SLUG, IRAN_WAR_SLUG, AIRSPACE_SLUG,
    getDissolutionOutcomes, getIranWarOutcomes, getAirspaceOutcomes, formatProbability, isProbabilityRange,
} from '../docs/polymarket.mjs';

const beforeDeadlines = new Date('2026-09-29T12:00:00Z');
const ceasefirePrefix = 'israel-x-iran-ceasefire-continues-through';

function market(overrides = {}) {
    return {
        outcomes: '["Yes", "No"]',
        // Deliberately disagree with the book so using reported prices fails tests.
        outcomePrices: '["0.99", "0.01"]',
        bestBid: 0.1,
        bestAsk: 0.5,
        ...overrides,
    };
}

function event(slug, markets) {
    return { slug, markets };
}

function settledMarket(overrides = {}) {
    return market({
        closed: true,
        active: false,
        umaResolutionStatus: 'resolved',
        outcomePrices: '["1", "0"]',
        bestBid: null,
        bestAsk: null,
        ...overrides,
    });
}

function near(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 1e-12, `Expected ${expected}, got ${actual}`);
}

function dateRange({ start, end }) {
    return [start?.toISOString().slice(0, 10) ?? null, end.toISOString().slice(0, 10)];
}

function snapshot() {
    return [
        // Deadlines deliberately arrive out of order; match their market slugs.
        event(DISSOLUTION_SLUG, [
            market({ slug: `${DISSOLUTION_SLUG}-december-31-2027`, bestBid: 0.59, bestAsk: 0.61 }),
            market({ slug: `${DISSOLUTION_SLUG}-december-31-2026`, bestBid: 0.1, bestAsk: 0.14 }),
            market({ slug: `${DISSOLUTION_SLUG}-march-31-2027`, bestBid: 0.3, bestAsk: 0.34 }),
            market({ slug: `${DISSOLUTION_SLUG}-june-30-2027`, bestBid: 0.42, bestAsk: 0.46, endDate: '2027-07-01T03:59:00Z' }),
        ]),
        event(IRAN_WAR_SLUG, [
            market({ slug: `${ceasefirePrefix}-january-31-2027`, bestBid: 0.83, bestAsk: 0.85, endDate: '2027-02-01T04:59:00Z' }),
            market({ slug: `${ceasefirePrefix}-march-31-2027`, bestBid: 0.72, bestAsk: 0.75 }),
            market({ slug: `${ceasefirePrefix}-december-31-2027`, bestBid: 0.37, bestAsk: 0.39 }),
            market({ slug: `${ceasefirePrefix}-september-30-2027`, bestBid: 0.45, bestAsk: 0.46 }),
            market({ slug: `${ceasefirePrefix}-june-30-2027`, bestBid: 0.62, bestAsk: 0.63 }),
            market({ slug: `${ceasefirePrefix}-february-28-2027`, bestBid: 0.77, bestAsk: 0.78 }),
        ]),
        event(AIRSPACE_SLUG, [
            settledMarket({ slug: `${AIRSPACE_SLUG}-september-30-2026`, outcomePrices: [0, 1] }),
            settledMarket({ slug: `${AIRSPACE_SLUG}-october-31-2026`, outcomePrices: [0, 1] }),
            market({ slug: `${AIRSPACE_SLUG}-december-31-2026`, bestBid: 0.07, bestAsk: 0.08, endDate: '2027-01-01T04:59:00Z' }),
            settledMarket({ slug: `${AIRSPACE_SLUG}-november-30-2026`, outcomePrices: [0, 1], bestAsk: 0.001 }),
            market({ slug: `${AIRSPACE_SLUG}-march-31-2027`, bestBid: 0.27, bestAsk: 0.32 }),
            market({ slug: `${AIRSPACE_SLUG}-june-30-2027`, bestBid: 0.28, bestAsk: 0.39 }),
            market({ slug: `${AIRSPACE_SLUG}-january-31-2027`, bestBid: 0.18, bestAsk: 0.2 }),
            market({ slug: `${AIRSPACE_SLUG}-december-31-2027`, bestBid: 0.38, bestAsk: 0.61 }),
        ]),
    ];
}

test('one request loads the Knesset dissolution, Israel–Iran ceasefire and airspace events', () => {
    const events = snapshot().reverse();
    assert.deepEqual(new URL(API_URL).searchParams.getAll('slug').sort(), [DISSOLUTION_SLUG, IRAN_WAR_SLUG, AIRSPACE_SLUG].sort());
    const dissolution = getDissolutionOutcomes(events, beforeDeadlines);
    assert.deepEqual(dissolution.map(dateRange), [
        [null, '2026-12-31'],
        ['2027-01-01', '2027-03-31'],
        ['2027-04-01', '2027-06-30'],
        ['2027-07-01', '2027-12-31'],
    ]);
    near(dissolution[0].probability, 0.12);
    near(dissolution[1].probability, 0.2);
    near(dissolution[2].probability, 0.12);
    near(dissolution[3].probability, 0.16);
    const iranWar = getIranWarOutcomes(events, beforeDeadlines);
    assert.deepEqual(iranWar.map(dateRange), [
        [null, '2027-01-31'],
        ['2027-02-01', '2027-02-28'],
        ['2027-03-01', '2027-03-31'],
        ['2027-04-01', '2027-06-30'],
        ['2027-07-01', '2027-09-30'],
        ['2027-10-01', '2027-12-31'],
    ]);
    assert.deepEqual(iranWar.map(odds => formatProbability(odds)), ['16%', '6.5%', '4%', '11%', '17%', '7.5%']);
    near(iranWar.reduce((total, period) => total + period.probability, 0), 0.62);
    assert.equal(getAirspaceOutcomes(events, beforeDeadlines).length, 8);
});

test('all sections keep their final deadline through the last day in Israel', () => {
    const events = snapshot();
    for (const getOutcomes of [getDissolutionOutcomes, getIranWarOutcomes, getAirspaceOutcomes]) {
        const periods = getOutcomes(events, new Date('2027-12-31T21:59:59Z'));
        assert.equal(periods.length, 1);
        assert.equal(periods[0].end.toISOString(), '2027-12-31T00:00:00.000Z');
        assert.deepEqual(getOutcomes(events, new Date('2027-12-31T22:00:00Z')), []);
    }
});

test('airspace periods use Yes odds and retain the last settled deadline when hiding past dates', () => {
    const periods = getAirspaceOutcomes(snapshot(), new Date('2026-12-12T12:00:00Z'));
    assert.deepEqual(periods.map(dateRange), [
        ['2026-12-01', '2026-12-31'],
        ['2027-01-01', '2027-01-31'],
        ['2027-02-01', '2027-03-31'],
        ['2027-04-01', '2027-06-30'],
        ['2027-07-01', '2027-12-31'],
    ]);
    const expected = [0.075, 0.115, 0.105, 0.04, 0.16];
    periods.forEach((period, index) => near(period.probability, expected[index]));
    assert.deepEqual(periods.map(period => formatProbability(period)), [
        '7.5%', '11.5%', '10.5% (±4%)', '6% (±6%)', '16.5% (±17%)',
    ]);
});

test('missing or invalid airspace markets reject the refresh', () => {
    assert.throws(() => getAirspaceOutcomes([]), /Event has no markets/);
    for (const overrides of [
        { slug: `${AIRSPACE_SLUG}-june-31-2027` },
        { slug: `${AIRSPACE_SLUG}-march-31-2027` },
        { bestBid: null, bestAsk: null },
    ]) {
        const events = snapshot();
        const airspace = events.find(event => event.slug === AIRSPACE_SLUG);
        Object.assign(airspace.markets.find(market => market.slug.endsWith('june-30-2027')), overrides);
        assert.throws(() => getAirspaceOutcomes(events, beforeDeadlines));
    }
});

test('a new dissolution deadline splits the surrounding period, even as earlier dates pass in Israel', () => {
    const events = snapshot();
    const dissolution = events.find(event => event.slug === DISSOLUTION_SLUG);
    dissolution.markets.push(market({ slug: `${DISSOLUTION_SLUG}-september-15-2027`, bestBid: 0.49, bestAsk: 0.51 }));

    const periods = getDissolutionOutcomes(events, new Date('2027-06-30T20:59:59Z'));
    assert.deepEqual(periods.map(dateRange), [
        ['2027-04-01', '2027-06-30'],
        ['2027-07-01', '2027-09-15'],
        ['2027-09-16', '2027-12-31'],
    ]);
    near(periods[0].probability, 0.12);
    near(periods[1].probability, 0.06);
    near(periods[2].probability, 0.1);
    assert.deepEqual(getDissolutionOutcomes(events, new Date('2027-06-30T21:00:00Z')), periods.slice(1));
});

test('Iran war periods subtract cumulative No odds and reverse Yes quote bounds before subtraction', () => {
    const events = [event(IRAN_WAR_SLUG, [
        market({ slug: `${ceasefirePrefix}-december-31-2026`, bestBid: 0.8, bestAsk: 0.9 }),
        market({ slug: `${ceasefirePrefix}-january-15-2027`, outcomes: ['No', 'Yes'], bestBid: 0.32, bestAsk: 0.36 }),
    ])];
    const [december, january] = getIranWarOutcomes(events, beforeDeadlines);
    near(december.probability, 0.15);
    near(december.lower, 0.1);
    near(december.upper, 0.2);
    near(january.probability, 0.19);
    near(january.lower, 0.12);
    near(january.upper, 0.26);
    assert.equal(formatProbability(january), '19% (±7%)');
    assert.deepEqual(getIranWarOutcomes(events, new Date('2026-12-31T22:00:00Z')), [january]);
});

test('a settled ceasefire break counts only in the first period that resolves No', () => {
    const ceasefire = event(IRAN_WAR_SLUG, [
        settledMarket({ slug: `${ceasefirePrefix}-january-31-2027` }),
        settledMarket({ slug: `${ceasefirePrefix}-february-28-2027`, outcomes: ['No', 'Yes'] }),
        settledMarket({ slug: `${ceasefirePrefix}-march-31-2027`, outcomePrices: [0, 1] }),
    ]);
    ceasefire.closed = true;
    const periods = getIranWarOutcomes([ceasefire], beforeDeadlines);
    assert.deepEqual(periods.map(odds => formatProbability(odds)), ['0%', '100%', '0%']);
});

test('missing or invalid ceasefire data rejects the refresh', () => {
    assert.throws(() => getIranWarOutcomes([]), /Event has no markets/);
    for (const overrides of [
        { slug: `${IRAN_WAR_SLUG}-january-31-2027` },
        { slug: `${ceasefirePrefix}-march-31-2027` },
        { outcomes: ['Yes', 'Maybe'] },
        { bestBid: null, bestAsk: null },
    ]) {
        const events = snapshot();
        Object.assign(events.find(event => event.slug === IRAN_WAR_SLUG).markets[0], overrides);
        assert.throws(() => getIranWarOutcomes(events, beforeDeadlines));
    }
});

test('period differences use final payouts for settled deadlines', () => {
    const events = snapshot();
    const dissolutionMarket = events.find(event => event.slug === DISSOLUTION_SLUG)
        .markets.find(market => market.slug.endsWith('december-31-2026'));
    Object.assign(dissolutionMarket, settledMarket());
    const [first, second] = getDissolutionOutcomes(events, beforeDeadlines);
    assert.deepEqual([first.probability, first.lower, first.upper], [1, 1, 1]);
    assert.deepEqual([second.probability, second.lower, second.upper], [0, 0, 0]);
});

function quoteOdds(overrides) {
    const deadline = market({ slug: `${DISSOLUTION_SLUG}-december-31-2026`, ...overrides });
    return getDissolutionOutcomes([event(DISSOLUTION_SLUG, [deadline])], beforeDeadlines)[0];
}

function quoteProbability(overrides) {
    return quoteOdds(overrides).probability;
}

test('one-sided books use price bounds, preserving genuine zero and one quotes', () => {
    near(quoteProbability({ bestBid: undefined, bestAsk: 0.002 }), 0.001);
    near(quoteProbability({ bestBid: null, bestAsk: 0.2 }), 0.1);
    near(quoteProbability({ bestBid: 0.8, bestAsk: undefined }), 0.9);
    near(quoteProbability({ bestBid: 0.8, bestAsk: null }), 0.9);
    assert.equal(quoteProbability({ bestBid: 0, bestAsk: 0 }), 0);
    assert.equal(quoteProbability({ bestBid: 1, bestAsk: 1 }), 1);
    assert.equal(quoteProbability({ bestBid: 0, bestAsk: 1 }), 0.5);
});

test('numeric string quotes and reversed outcome order retain the quote-to-outcome mapping', () => {
    near(quoteProbability({ bestBid: '0.2', bestAsk: '0.8', outcomePrices: undefined }), 0.5);
    near(quoteProbability({ outcomes: [' No ', ' YES '], bestBid: '0.1', bestAsk: '0.3' }), 0.8);
});

test('settled odds support split payouts and validate both final prices', () => {
    const { probability, lower, upper } = quoteOdds(settledMarket({ outcomePrices: [0.5, 0.5] }));
    assert.deepEqual([probability, lower, upper], [0.5, 0.5, 0.5]);
    for (const outcomePrices of [undefined, [1], [1, 1], [1, 0, 0], ['', 1], [-1, 2]]) {
        assert.throws(() => quoteOdds(settledMarket({ outcomePrices })));
    }
});

test('empty books and malformed quotes fail validation instead of falling back to trade prices', () => {
    for (const [bestBid, bestAsk] of [
        [undefined, undefined], [null, null], [false, 0.5], ['', 0.5], [' ', 0.5],
        [[], 0.5], [{}, 0.5], [-0.1, 0.5], [0.1, 1.1], [NaN, 0.5],
        [0.1, Infinity], [0.1, 'invalid'], [0.7, 0.2],
    ]) {
        assert.throws(() => quoteProbability({ bestBid, bestAsk }));
    }
    assert.throws(() => quoteProbability({ outcomes: ['Yes', 'Maybe'] }));
});

test('display uses midpoint with a rounded margin at or above five percentage points and midpoints below it', () => {
    for (const [lower, upper, expected] of [
        [0.3, 0.3499, '32.495%'],
        [0.3, 0.35, '32.5% (±3%)'],
        [0.1, 0.15, '12.5% (±3%)'],
        [0.94, 0.99, '96.5% (±3%)'],
        [0.1, 0.7, '40% (±30%)'],
        [0.14, 0.3, '22% (±8%)'],
        [0, 0, '0%'],
        [1, 1, '100%'],
        [0, 1, '50% (±50%)'],
    ]) {
        const odds = quoteOdds({ bestBid: lower, bestAsk: upper });
        assert.equal(formatProbability(odds), expected);
    }
    assert.equal(isProbabilityRange({ lower: 0.3, upper: 0.349999 }), false);
});

test('reversed outcomes and one-sided books preserve display bounds', () => {
    const reversed = quoteOdds({ outcomes: ['No', 'Yes'], bestBid: 0.1, bestAsk: 0.3 });
    near(reversed.lower, 0.7);
    near(reversed.upper, 0.9);
    assert.equal(formatProbability(reversed), '80% (±10%)');
    assert.equal(formatProbability(quoteOdds({ bestBid: null, bestAsk: 0.2 })), '10% (±10%)');
    assert.equal(formatProbability(quoteOdds({ bestBid: 0.8, bestAsk: null })), '90% (±10%)');
});

test('dissolution periods display their derived bid–ask margins', () => {
    const events = snapshot();
    assert.deepEqual(getDissolutionOutcomes(events, beforeDeadlines).map(odds => formatProbability(odds)), [
        '12%', '20% (±4%)', '12% (±4%)', '16% (±3%)',
    ]);
});

test('dissolution periods subtract unrounded cumulative odds and retain their derived bounds without normalization', () => {
    const events = snapshot();
    const dissolution = getDissolutionOutcomes(events, beforeDeadlines);
    near(dissolution[1].lower, 0.16);
    near(dissolution[1].upper, 0.24);
    near(dissolution[2].lower, 0.08);
    near(dissolution[2].upper, 0.16);
    near(dissolution[3].lower, 0.13);
    near(dissolution[3].upper, 0.19);
    near(dissolution.reduce((total, period) => total + period.probability, 0), 0.6);
    const markets = events.find(event => event.slug === DISSOLUTION_SLUG).markets;
    Object.assign(markets.find(market => market.slug.endsWith('december-31-2026')), { bestBid: 0.11111, bestAsk: 0.11111 });
    Object.assign(markets.find(market => market.slug.endsWith('march-31-2027')), { bestBid: 0.23456, bestAsk: 0.23456 });
    const period = getDissolutionOutcomes(events, beforeDeadlines)[1];
    near(period.probability, 0.12345);
    assert.equal(formatProbability(period), '12.345%');
});

test('inconsistent dissolution deadlines clamp negative differences and range endpoints to zero', () => {
    const events = snapshot();
    const markets = events.find(event => event.slug === DISSOLUTION_SLUG).markets;
    Object.assign(markets.find(market => market.slug.endsWith('december-31-2026')), { bestBid: 0.6, bestAsk: 0.7 });
    Object.assign(markets.find(market => market.slug.endsWith('march-31-2027')), { bestBid: 0.2, bestAsk: 0.3 });
    Object.assign(markets.find(market => market.slug.endsWith('june-30-2027')), { bestBid: 0.25, bestAsk: 0.4 });
    const [, march, june] = getDissolutionOutcomes(events, beforeDeadlines);
    assert.deepEqual([march.probability, march.lower, march.upper], [0, 0, 0]);
    near(june.probability, 0.075);
    assert.equal(june.lower, 0);
    near(june.upper, 0.2);
});

test('missing or invalid dissolution deadlines fail validation before a refresh can replace the snapshot', () => {
    for (const events of [null, {}, [], [event(DISSOLUTION_SLUG, [])]]) {
        assert.throws(() => getDissolutionOutcomes(events));
    }
    for (const overrides of [
        { active: false }, { archived: true }, { bestBid: null, bestAsk: null }, { bestBid: 0.8, bestAsk: 0.2 },
        { slug: `${DISSOLUTION_SLUG}-june-31-2027` },
        { slug: `${DISSOLUTION_SLUG}-march-31-2027` },
        { slug: `${ceasefirePrefix}-june-30-2027` },
    ]) {
        const events = snapshot();
        const markets = events.find(event => event.slug === DISSOLUTION_SLUG).markets;
        Object.assign(markets.find(market => market.slug.endsWith('june-30-2027')), overrides);
        assert.throws(() => getDissolutionOutcomes(events));
    }
});

test('period ranges combine deadline bounds and clamp negative endpoints to zero', () => {
    const december = market({ slug: `${DISSOLUTION_SLUG}-december-31-2026`, bestBid: 0.4, bestAsk: 0.43 });
    const march = market({ slug: `${DISSOLUTION_SLUG}-march-31-2027`, bestBid: 0.57, bestAsk: 0.6 });
    const events = [event(DISSOLUTION_SLUG, [december, march])];
    // Both source spreads are below 5%, but their difference spans six points.
    assert.equal(formatProbability(getDissolutionOutcomes(events, beforeDeadlines)[1]), '17% (±3%)');
    Object.assign(december, { bestBid: 0.7, bestAsk: 0.9 });
    const { probability, lower, upper } = getDissolutionOutcomes(events, beforeDeadlines)[1];
    assert.deepEqual([probability, lower, upper], [0, 0, 0]);
});
