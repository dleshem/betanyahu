import assert from 'node:assert/strict';
import test from 'node:test';
import {
    API_URL, ROLE_MARKETS, CANDIDATES_SLUG, DEFENSE_SLUG, SPEAKER_SLUG,
    GOVERNMENT_SLUG, DISSOLUTION_SLUG, IRAN_WAR_SLUG, COALITION_SLUG, COALITION_NO_GOVERNMENT_SLUG,
    getCandidates, getRoleCandidates, getGovernmentOutcomes, getDissolutionOutcomes,
    getIranWarOutcomes, getCoalitionOutcomes, formatProbability, isProbabilityRange,
} from '../docs/polymarket.mjs';

const beforeDeadlines = new Date('2026-11-29T12:00:00Z');
const ceasefirePrefix = 'israel-x-iran-ceasefire-continues-through';

function market(overrides = {}) {
    return {
        outcomes: '["Yes", "No"]',
        // Deliberately disagree with the book so using reported prices fails tests.
        outcomePrices: '["0.99", "0.01"]',
        bestBid: 0.1,
        bestAsk: 0.5,
        groupItemTitle: 'Candidate',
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
    const roles = ROLE_MARKETS.map(role => event(role.slug, [market()]));
    return [
        ...roles,
        event(GOVERNMENT_SLUG, [
            market({ slug: `${GOVERNMENT_SLUG}-june-30-2027`, bestBid: 0.8, bestAsk: 0.9 }),
            market({ slug: `${GOVERNMENT_SLUG}-november-30-2026`, bestBid: 0.1, bestAsk: 0.3 }),
            market({ slug: `${GOVERNMENT_SLUG}-february-28-2027`, bestBid: 0.7, bestAsk: 0.9 }),
            market({ slug: `${GOVERNMENT_SLUG}-december-31-2026`, bestBid: 0.2, bestAsk: 0.6 }),
        ]),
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
        event(COALITION_SLUG, [
            market({ groupItemTitle: 'L + Y', bestBid: 0.1, bestAsk: 0.7 }),
            market({ groupItemTitle: 'Y + T + B + D', bestBid: 0.5, bestAsk: 0.9 }),
            // Ignored entirely, even when its quotes are missing.
            market({ slug: COALITION_NO_GOVERNMENT_SLUG, groupItemTitle: 'No government formed', bestBid: null, bestAsk: null }),
            market({ groupItemTitle: 'Other', bestBid: 0.004, bestAsk: 0.006 }),
        ]),
    ];
}

test('one request loads all 12 events used by the displayed sections', () => {
    const events = snapshot();
    assert.equal(events.length, 12);
    assert.deepEqual(new URL(API_URL).searchParams.getAll('slug').sort(), events.map(event => event.slug).sort());
    const roles = getRoleCandidates(events);
    assert.equal(roles.size, ROLE_MARKETS.length);
    for (const candidates of roles.values()) {
        assert.equal(candidates.length, 1);
        near(candidates[0].probability, 0.3);
    }
    const government = getGovernmentOutcomes(events, beforeDeadlines);
    assert.equal(government.length, 4);
    near(government[0].probability, 0.2);
    near(government[1].probability, 0.2);
    near(government[2].probability, 0.4);
    near(government[3].probability, 0.05);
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
    const coalitions = getCoalitionOutcomes(events);
    assert.deepEqual(coalitions.map(coalition => coalition.name), [
        'ישר! + ביחד + ישראל ביתנו + הדמוקרטים', 'הליכוד + ישר!', 'הרכב אחר',
    ]);
    near(coalitions[0].probability, 0.7);
    near(coalitions[1].probability, 0.4);
    near(coalitions[2].probability, 0.005);
});

test('government periods include newly listed deadlines in calendar order', () => {
    const events = snapshot();
    const government = events.find(event => event.slug === GOVERNMENT_SLUG);
    government.markets.push(
        market({ slug: `${GOVERNMENT_SLUG}-december-15-2026`, bestBid: 0.28, bestAsk: 0.32 }),
        market({ slug: `${GOVERNMENT_SLUG}-december-6-2026`, bestBid: 0.23, bestAsk: 0.27, endDate: '2027-07-01T03:59:00Z' }),
    );

    const periods = getGovernmentOutcomes(events, beforeDeadlines);
    assert.deepEqual(periods.map(dateRange), [
        [null, '2026-11-30'],
        ['2026-12-01', '2026-12-06'],
        ['2026-12-07', '2026-12-15'],
        ['2026-12-16', '2026-12-31'],
        ['2027-01-01', '2027-02-28'],
        ['2027-03-01', '2027-06-30'],
    ]);
    const expected = [0.2, 0.05, 0.05, 0.1, 0.4, 0.05];
    periods.forEach((period, index) => near(period.probability, expected[index]));
    near(periods[2].lower, 0.01);
    near(periods[2].upper, 0.09);
});

test('government deadlines stay visible through their stated date in Israel', () => {
    const events = snapshot();
    const novemberMarket = events.find(event => event.slug === GOVERNMENT_SLUG)
        .markets.find(market => market.slug.endsWith('november-30-2026'));
    novemberMarket.endDate = '2027-07-01T03:59:00Z';

    const periods = getGovernmentOutcomes(events, new Date('2026-11-30T21:59:59Z'));
    assert.equal(periods.length, 4);
    assert.equal(periods[0].end.toISOString(), '2026-11-30T00:00:00.000Z');
    assert.deepEqual(getGovernmentOutcomes(events, new Date('2026-11-30T22:00:00Z')), periods.slice(1));
    assert.deepEqual(getGovernmentOutcomes(events, new Date('2027-07-01T12:00:00Z')), []);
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

test('candidate ranking and the strict 1% cutoff use unrounded midpoints', () => {
    const candidates = getCandidates(event(CANDIDATES_SLUG, [
        market({ groupItemTitle: 'Lower', bestBid: 0.1, bestAsk: 0.7 }),
        market({ groupItemTitle: 'At cutoff', bestBid: 0.004, bestAsk: 0.016 }),
        market({ groupItemTitle: 'Above cutoff', bestBid: 0.004, bestAsk: 0.0162 }),
        market({ groupItemTitle: 'Higher', bestBid: 0.5, bestAsk: 0.9 }),
    ]));
    assert.deepEqual(candidates.map(candidate => candidate.name), ['Higher', 'Lower', 'Above cutoff']);
    near(candidates[0].probability, 0.7);
    near(candidates[1].probability, 0.4);
    near(candidates[2].probability, 0.0101);
});

test('speaker candidates exclude missing-election outcomes and inactive placeholders while retaining candidate names and odds', () => {
    const events = snapshot();
    events.find(event => event.slug === SPEAKER_SLUG).markets = [
        market({ groupItemTitle: 'Amir Ohana', bestBid: 0.1, bestAsk: 0.3 }),
        market({ groupItemTitle: undefined, question: 'Will Ofir Katz be the next Speaker of the Knesset?', bestBid: 0.4, bestAsk: 0.6 }),
        market({ slug: 'will-no-speaker-of-the-knesset-be-elected-by-february-28-20261019103128390', groupItemTitle: undefined, bestBid: null, bestAsk: null }),
        market({ groupItemTitle: ' No speaker by Feb 28 ', bestBid: null, bestAsk: null }),
        market({ groupItemTitle: 'Person 1', active: false, bestBid: null, bestAsk: null }),
        market({ groupItemTitle: 'At cutoff', bestBid: 0.004, bestAsk: 0.016 }),
    ];
    const candidates = getRoleCandidates(events).get(SPEAKER_SLUG);
    assert.deepEqual(candidates.map(candidate => candidate.name), ['Ofir Katz', 'Amir Ohana']);
    near(candidates[0].probability, 0.5);
    near(candidates[1].probability, 0.2);
    assert.equal(formatProbability(candidates[0]), '50% (±10%)');
});

test('a closed role uses its settled winner and the other roles retain their odds', () => {
    const events = snapshot();
    const speaker = events.find(event => event.slug === SPEAKER_SLUG);
    speaker.closed = true;
    speaker.active = false;
    speaker.markets = [
        settledMarket({ groupItemTitle: 'Matan Kahana', bestBid: 0.2, bestAsk: 0.4 }),
        settledMarket({ groupItemTitle: 'Amir Ohana', outcomes: ['No', 'Yes'] }),
        settledMarket({ groupItemTitle: 'No speaker by Feb 28', outcomePrices: [0, 1] }),
    ];

    const roles = getRoleCandidates(events);
    assert.equal(roles.size, ROLE_MARKETS.length);
    assert.deepEqual(roles.get(SPEAKER_SLUG), [{ name: 'Matan Kahana', probability: 1, lower: 1, upper: 1 }]);
    for (const { slug } of ROLE_MARKETS.filter(role => role.slug !== SPEAKER_SLUG)) {
        const candidates = roles.get(slug);
        assert.equal(candidates.length, 1);
        near(candidates[0].probability, 0.3);
    }
});

test('a closed role awaiting settlement has no available odds', () => {
    const events = snapshot();
    const speaker = events.find(event => event.slug === SPEAKER_SLUG);
    speaker.closed = true;
    speaker.markets = [market({ closed: true, umaResolutionStatus: 'proposed', outcomePrices: '["1", "0"]' })];

    const roles = getRoleCandidates(events);
    assert.equal(roles.get(SPEAKER_SLUG), null);
    assert.equal(roles.get(CANDIDATES_SLUG).length, 1);
});

test('a settled role can report that no appointment was made', () => {
    const events = snapshot();
    const speaker = events.find(event => event.slug === SPEAKER_SLUG);
    speaker.closed = true;
    speaker.markets = [settledMarket({ groupItemTitle: 'No speaker by Feb 28' })];

    assert.deepEqual(getRoleCandidates(events).get(SPEAKER_SLUG), [
        { name: 'ללא מינוי עד המועד', probability: 1, lower: 1, upper: 1 },
    ]);
});

test('a missing role event or invalid open role market fails validation', () => {
    const events = snapshot();
    assert.throws(() => getRoleCandidates(events.filter(event => event.slug !== SPEAKER_SLUG)), /Event has no markets/);

    const speaker = events.find(event => event.slug === SPEAKER_SLUG);
    speaker.markets = [market({ bestBid: null, bestAsk: null })];
    assert.throws(() => getRoleCandidates(events), /Market has no bid or ask/);
});

test('period differences use final payouts for settled deadlines', () => {
    const events = snapshot();
    const governmentMarket = events.find(event => event.slug === GOVERNMENT_SLUG)
        .markets.find(market => market.slug.endsWith('november-30-2026'));
    Object.assign(governmentMarket, settledMarket({ outcomes: ['No', 'Yes'] }));
    const [{ probability, lower, upper }, december] = getGovernmentOutcomes(events, beforeDeadlines);
    assert.equal(probability, 0);
    assert.equal(lower, 0);
    assert.equal(upper, 0);
    assert.equal(december.probability, 0.4);
    assert.equal(december.lower, 0.2);
    assert.equal(december.upper, 0.6);

    const dissolutionMarket = events.find(event => event.slug === DISSOLUTION_SLUG)
        .markets.find(market => market.slug.endsWith('december-31-2026'));
    Object.assign(dissolutionMarket, settledMarket());
    const [first, second] = getDissolutionOutcomes(events, beforeDeadlines);
    assert.deepEqual([first.probability, first.lower, first.upper], [1, 1, 1]);
    assert.deepEqual([second.probability, second.lower, second.upper], [0, 0, 0]);
});

test('inconsistent deadline midpoints still clamp negative period differences to zero', () => {
    const events = snapshot();
    Object.assign(events.find(event => event.slug === GOVERNMENT_SLUG).markets.find(market => market.slug.endsWith('december-31-2026')), { bestBid: 0.8, bestAsk: 0.9 });
    Object.assign(events.find(event => event.slug === GOVERNMENT_SLUG).markets.find(market => market.slug.endsWith('february-28-2027')), { bestBid: 0.3, bestAsk: 0.5 });
    Object.assign(events.find(event => event.slug === GOVERNMENT_SLUG).markets.find(market => market.slug.endsWith('june-30-2027')), { bestBid: 0.1, bestAsk: 0.2 });
    const government = getGovernmentOutcomes(events, beforeDeadlines);
    assert.equal(government[2].probability, 0);
    assert.equal(government[3].probability, 0);
});

function quoteOdds(overrides) {
    return getCoalitionOutcomes([
        event(COALITION_SLUG, [market(overrides)]),
    ])[0];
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
    assert.deepEqual(quoteOdds(settledMarket({ outcomePrices: [0.5, 0.5] })), {
        name: 'Candidate', probability: 0.5, lower: 0.5, upper: 0.5,
    });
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

test('all display sections carry the appropriate bid–ask bounds', () => {
    const events = snapshot();
    for (const candidates of getRoleCandidates(events).values()) {
        assert.equal(formatProbability(candidates[0]), '30% (±20%)');
    }
    const coalitions = getCoalitionOutcomes(events);
    assert.equal(formatProbability(coalitions[0]), '70% (±20%)');
    assert.equal(formatProbability(coalitions[1]), '40% (±30%)');
    assert.equal(formatProbability(coalitions[2]), '0.5%');
    assert.deepEqual(getGovernmentOutcomes(events, beforeDeadlines).map(odds => formatProbability(odds)), [
        '20% (±10%)', '25% (±25%)', '40% (±30%)', '10% (±10%)',
    ]);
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
        { slug: `${GOVERNMENT_SLUG}-june-30-2027` },
    ]) {
        const events = snapshot();
        const markets = events.find(event => event.slug === DISSOLUTION_SLUG).markets;
        Object.assign(markets.find(market => market.slug.endsWith('june-30-2027')), overrides);
        assert.throws(() => getDissolutionOutcomes(events));
    }
});

test('period ranges combine deadline bounds and clamp negative endpoints to zero', () => {
    const events = snapshot();
    Object.assign(events.find(event => event.slug === GOVERNMENT_SLUG).markets.find(market => market.slug.endsWith('december-31-2026')), { bestBid: 0.4, bestAsk: 0.43 });
    Object.assign(events.find(event => event.slug === GOVERNMENT_SLUG).markets.find(market => market.slug.endsWith('february-28-2027')), { bestBid: 0.57, bestAsk: 0.6 });
    const government = getGovernmentOutcomes(events, beforeDeadlines);
    // Both source spreads are below 5%, but their difference spans six points.
    assert.equal(formatProbability(government[2]), '17% (±3%)');
    Object.assign(events.find(event => event.slug === GOVERNMENT_SLUG).markets.find(market => market.slug.endsWith('december-31-2026')), { bestBid: 0.7, bestAsk: 0.9 });
    const { probability, lower, upper } = getGovernmentOutcomes(events, beforeDeadlines)[2];
    assert.deepEqual([probability, lower, upper], [0, 0, 0]);
});

test('coalitions omit no-government outcomes by slug or label and skip inactive outcomes', () => {
    const events = snapshot();
    const coalition = events.find(event => event.slug === COALITION_SLUG);
    coalition.markets.push(
        market({ slug: COALITION_NO_GOVERNMENT_SLUG, groupItemTitle: undefined, bestBid: null, bestAsk: null }),
        market({ slug: 'renamed-no-government-market', groupItemTitle: ' NO GOVERNMENT FORMED ', bestBid: null, bestAsk: null }),
        market({ groupItemTitle: 'Closed', closed: true, bestBid: null, bestAsk: null }),
        market({ groupItemTitle: 'Archived', archived: true, bestBid: null, bestAsk: null }),
        market({ groupItemTitle: 'Inactive', active: false, bestBid: null, bestAsk: null }),
    );
    assert.equal(getCoalitionOutcomes(events).length, 3);
});

test('a settled coalition can report that no government was formed', () => {
    const coalition = event(COALITION_SLUG, [
        settledMarket({ slug: COALITION_NO_GOVERNMENT_SLUG, groupItemTitle: undefined }),
        settledMarket({ groupItemTitle: 'L + Y', outcomePrices: '["0", "1"]' }),
    ]);
    coalition.closed = true;

    assert.deepEqual(getCoalitionOutcomes([coalition]), [
        { name: 'לא הוקמה ממשלה', probability: 1, lower: 1, upper: 1 },
        { name: 'הליכוד + ישר!', probability: 0, lower: 0, upper: 0 },
    ]);
});

test('missing or invalid coalition data fails validation so refresh can retain the previous snapshot', () => {
    for (const events of [null, {}, [], [event(COALITION_SLUG, [])],
        [{ ...event(COALITION_SLUG, [market()]), closed: true }],
        [{ ...event(COALITION_SLUG, [market()]), active: false }],
        [event(COALITION_SLUG, [null])],
        [event(COALITION_SLUG, [market({ groupItemTitle: ' ' })])],
        [event(COALITION_SLUG, [market({ groupItemTitle: 'No government formed' })])],
    ]) {
        assert.throws(() => getCoalitionOutcomes(events));
    }
});

test('missing government markets and invalid deadlines or quotes reject a partial refresh', () => {
    for (const overrides of [
        { active: false }, { archived: true }, { bestBid: null, bestAsk: null },
        { slug: `${GOVERNMENT_SLUG}-february-30-2027` },
        { slug: `${GOVERNMENT_SLUG}-november-30-2026` },
    ]) {
        const events = snapshot();
        Object.assign(events.find(event => event.slug === GOVERNMENT_SLUG).markets[0], overrides);
        assert.throws(() => getGovernmentOutcomes(events));
    }
    const events = snapshot();
    events.find(event => event.slug === GOVERNMENT_SLUG).markets = [];
    assert.throws(() => getGovernmentOutcomes(events), /Event has no markets/);
});
