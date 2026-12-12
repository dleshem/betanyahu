import {
    API_URL, getDissolutionOutcomes, getIranWarOutcomes, getAirspaceOutcomes, getProbabilityDisplay,
} from './polymarket.mjs';

const REFRESH_MS = 60_000;
const sections = [
    periodSection('dissolution', getDissolutionOutcomes),
    periodSection('iran-war', getIranWarOutcomes),
    periodSection('airspace', getAirspaceOutcomes),
];
const updates = document.querySelector('#updates');
const refresh = document.querySelector('#refresh');
const refreshLabel = document.querySelector('#refresh-label');
const initialStatus = document.querySelector('#initial-status');
const lastUpdated = document.querySelector('#last-updated');
const countdownLabel = document.querySelector('#countdown-label');
const countdown = document.querySelector('#countdown');
const updateError = document.querySelector('#update-error');
const timeFormat = new Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const dateFormat = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
const periodDateFormat = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
let loading = false;
let timer;
let lastFetchedAt;
let nextRefreshAt;

function periodSection(id, getOutcomes) {
    return {
        panel: document.getElementById(`${id}-panel`),
        outcomes: document.getElementById(`${id}-outcomes`),
        spinner: document.getElementById(`${id}-loading`),
        getOutcomes,
    };
}

function setSectionsLoading(busy) {
    for (const { panel, outcomes, spinner } of sections) {
        panel.setAttribute('aria-busy', String(busy));
        spinner.hidden = !busy || !outcomes.hidden;
    }
}

function updateTimestamp() {
    if (!lastFetchedAt) return;
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const day = lastFetchedAt.toDateString() === now.toDateString() ? 'היום'
        : lastFetchedAt.toDateString() === yesterday.toDateString() ? 'אתמול'
        : `ב־${dateFormat.format(lastFetchedAt)}`;
    const text = `עודכן ${day} ב־${timeFormat.format(lastFetchedAt)}`;
    if (lastUpdated.textContent !== text) lastUpdated.textContent = text;
}

function updateCountdown() {
    updateTimestamp();
    if (loading || !nextRefreshAt) return;
    const seconds = Math.max(0, Math.ceil((nextRefreshAt - Date.now()) / 1000));
    countdown.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function renderProbability(element, odds) {
    const { value, margin } = getProbabilityDisplay(odds);
    element.classList.toggle('probability-range', margin !== null);
    element.textContent = value;
    if (margin !== null) {
        const detail = document.createElement('span');
        detail.className = 'probability-margin';
        detail.textContent = `(±${margin})`;
        element.append(' ', detail);
    }
}

function createElectionOutcome(label, odds) {
    const row = document.createElement('div');
    row.className = 'election-outcome';
    const name = document.createElement('dt');
    name.textContent = label;
    const probability = document.createElement('dd');
    probability.className = 'probability';
    renderProbability(probability, odds);
    row.append(name, probability);
    return row;
}

function renderPeriods(outcomes, periods) {
    const rows = periods.map(period => {
        const label = period.start
            ? periodDateFormat.formatRange(period.start, period.end)
            : `עד ${periodDateFormat.format(period.end)}`;
        return createElectionOutcome(label, period);
    });
    outcomes.replaceChildren(...rows);
    outcomes.hidden = false;
}

async function loadOdds() {
    if (loading) return;
    loading = true;
    clearTimeout(timer);
    nextRefreshAt = null;
    updates.dataset.state = 'loading';
    refresh.disabled = true;
    refreshLabel.textContent = 'מעדכנים…';
    countdownLabel.textContent = 'מעדכנים נתונים…';
    countdown.hidden = true;
    updateError.hidden = true;
    if (!lastFetchedAt) initialStatus.textContent = 'טוענים את הנתונים…';
    setSectionsLoading(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
        const response = await fetch(API_URL, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const events = await response.json();
        if (!Array.isArray(events)) throw new Error('Expected an array of events');
        const now = new Date();
        // Validate every section before replacing any rows or the shared timestamp.
        const results = sections.map(({ outcomes, getOutcomes }) => ({
            outcomes,
            periods: getOutcomes(events, now),
        }));
        for (const { outcomes, periods } of results) renderPeriods(outcomes, periods);
        lastFetchedAt = now;
        lastUpdated.dateTime = lastFetchedAt.toISOString();
        lastUpdated.title = `${dateFormat.format(lastFetchedAt)}, ${timeFormat.format(lastFetchedAt)}`;
        updateTimestamp();
        initialStatus.hidden = true;
        lastUpdated.hidden = false;
        updates.dataset.state = 'success';
    } catch {
        controller.abort();
        updates.dataset.state = 'error';
        if (!lastFetchedAt) initialStatus.textContent = 'עדיין אין עדכון';
        updateError.textContent = lastFetchedAt
            ? 'העדכון לא הצליח. בינתיים מוצגים הנתונים הקודמים.'
            : 'לא הצלחנו לטעון את הנתונים. אפשר לנסות שוב.';
        updateError.hidden = false;
    } finally {
        clearTimeout(timeout);
        loading = false;
        setSectionsLoading(false);
        refresh.disabled = false;
        refreshLabel.textContent = 'עדכון עכשיו';
        countdownLabel.textContent = 'העדכון הבא בעוד';
        nextRefreshAt = Date.now() + REFRESH_MS;
        countdown.hidden = false;
        updateCountdown();
        timer = setTimeout(loadOdds, REFRESH_MS);
    }
}

refresh.addEventListener('click', loadOdds);
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) loadOdds();
});
setInterval(updateCountdown, 1000);
loadOdds();
