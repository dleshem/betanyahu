import {
    API_URL, ROLE_MARKETS, getRoleCandidates, getGovernmentOutcomes, getDissolutionOutcomes,
    getIranWarOutcomes, getCoalitionOutcomes, getProbabilityDisplay,
} from './polymarket.mjs';

const REFRESH_MS = 60_000;
const names = new Map(Object.entries({
    "Benjamin Netanyahu": "בנימין נתניהו",
    "Bibi Netanyahu": "בנימין נתניהו",
    "Naftali Bennett": "נפתלי בנט",
    "Yair Lapid": "יאיר לפיד",
    "Benny Gantz": "בני גנץ",
    "Gadi Eisenkot": "גדי איזנקוט",
    "Gadi Eizenkot": "גדי איזנקוט",
    "Avigdor Lieberman": "אביגדור ליברמן",
    "Avigdor Liberman": "אביגדור ליברמן",
    "Yair Golan": "יאיר גולן",
    "Yossi Cohen": "יוסי כהן",
    "Nir Barkat": "ניר ברקת",
    "Itamar Ben-Gvir": "איתמר בן גביר",
    "Itamar Ben Gvir": "איתמר בן גביר",
    "Bezalel Smotrich": "בצלאל סמוטריץ׳",
    "Gideon Sa'ar": "גדעון סער",
    "Gideon Saar": "גדעון סער",
    "Gideon Sa’ar": "גדעון סער",
    "Yariv Levin": "יריב לוין",
    "Israel Katz": "ישראל כ״ץ",
    "Ofer Winter": "עופר וינטר",
    "Eli Cohen": "אלי כהן",
    "Matan Kahana": "מתן כהנא",
    "Elazar Stern": "אלעזר שטרן",
    "Moshe Feiglin": "משה פייגלין",
    "Yoram Cohen": "יורם כהן",
    "Amir Ohana": "אמיר אוחנה",
    "Shaul Meridor": "שאול מרידור",
    "Yaron Zelekha": "ירון זליכה",
    "Orit Farkash-Hacohen": "אורית פרקש הכהן",
    "Hili Tropper": "חילי טרופר",
    "Hili Tropper (Yechiel Tropper)": "חילי טרופר",
    "Ron Dermer": "רון דרמר",
    "Ayelet Shaked": "איילת שקד",
    "Simcha Rothman": "שמחה רוטמן",
    "Ofir Katz": "אופיר כץ",
    "Gilad Kariv": "גלעד קריב",
    "Oded Forer": "עודד פורר",
    "Tally Gotliv": "טלי גוטליב",
    "Avi Dichter": "אבי דיכטר",
    "Yoav Segalovich": "יואב סגלוביץ׳",
    "Meirav Ben-Ari": "מירב בן ארי",
    "Ram Ben-Barak": "רם בן ברק",
    "Talya Lankri": "טליה לנקרי",
    "Aryeh Deri": "אריה דרעי",
    "Moshe Arbel": "משה ארבל",
    "Miri Regev": "מירי רגב",
    "Keren Terner": "קרן טרנר",
    "Keren Terner Eyal": "קרן טרנר אייל",
    "Meirav Cohen": "מירב כהן",
    "Michael Malchieli": "מיכאל מלכיאלי",
    "Yoav Ben-Tzur": "יואב בן צור",
    "Eitan Ginzburg": "איתן גינזבורג",
    "Merav Ben Ari": "מירב בן ארי",
    "Ahmad Tibi": "אחמד טיבי",
    "Mickey Levy": "מיקי לוי",
    "Yuli Edelstein": "יולי אדלשטיין",
    "David Amsalem": "דוד אמסלם",
    "Miki Zohar": "מיקי זוהר",
    "Orna Barbivai": "אורנה ברביבאי",
    "Adi Altschuler": "עדי אלטשולר",
    "Aviv Kohavi": "אביב כוכבי",
    "Daniel Hagari": "דניאל הגרי",
    "Efrat Rayten": "אפרת רייטן",
    "Gilad Erdan": "גלעד ארדן",
    "Liran Avisar Ben Horin": "לירן אבישר בן חורין",
    "Ya'akov Asher": "יעקב אשר",
    "Yitzhak Goldknopf": "יצחק גולדקנופף",
    "Yoaz Hendel": "יועז הנדל",
}));

const panel = document.querySelector('#odds-panel');
const list = document.querySelector('#candidates');
const loadingIndicator = document.querySelector('#loading');
const roleSelect = document.querySelector('#role-select');
const roleSelectValue = document.querySelector('#role-select-value');
const roleSource = document.querySelector('#role-source');
const roleStatus = document.querySelector('#role-status');
const emptyState = document.querySelector('#empty-state');
const noCandidatesText = emptyState.textContent;
const governmentPanel = document.querySelector('#government-panel');
const governmentOutcomes = document.querySelector('#government-outcomes');
const governmentLoading = document.querySelector('#government-loading');
const dissolutionPanel = document.querySelector('#dissolution-panel');
const dissolutionOutcomes = document.querySelector('#dissolution-outcomes');
const dissolutionLoading = document.querySelector('#dissolution-loading');
const iranWarPanel = document.querySelector('#iran-war-panel');
const iranWarOutcomes = document.querySelector('#iran-war-outcomes');
const iranWarLoading = document.querySelector('#iran-war-loading');
const coalitionPanel = document.querySelector('#coalition-panel');
const coalitionOutcomes = document.querySelector('#coalition-outcomes');
const coalitionLoading = document.querySelector('#coalition-loading');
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
let selectedRole = ROLE_MARKETS[0];
let roleCandidates = new Map();

roleSelect.replaceChildren(...ROLE_MARKETS.map(role => {
    const option = document.createElement('option');
    option.value = role.slug;
    option.textContent = role.label;
    return option;
}));
roleSelect.value = selectedRole.slug;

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

function render(candidates) {
    const rows = document.createDocumentFragment();
    candidates.forEach(candidate => {
        const row = document.createElement('li');
        row.className = 'candidate';

        const portrait = document.createElement('span');
        portrait.className = 'portrait';
        portrait.setAttribute('aria-hidden', 'true');
        if (candidate.image) {
            const image = document.createElement('img');
            image.src = candidate.image;
            image.alt = '';
            image.width = 72;
            image.height = 72;
            image.loading = 'lazy';
            image.decoding = 'async';
            image.addEventListener('error', () => image.remove(), { once: true });
            portrait.append(image);
        }

        const name = document.createElement('bdi');
        name.className = 'candidate-name';
        name.textContent = names.get(candidate.name) || candidate.name;

        const probability = document.createElement('span');
        probability.className = 'probability';
        renderProbability(probability, candidate);

        row.append(portrait, name, probability);
        rows.append(row);
    });
    list.replaceChildren(rows);
}

function renderProbability(element, odds, formatter) {
    const { value, margin } = getProbabilityDisplay(odds, formatter);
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

function renderCoalitions(coalitions) {
    const rows = coalitions.map(coalition => {
        const row = createElectionOutcome(coalition.name, coalition);
        row.classList.add('coalition-outcome');
        return row;
    });
    coalitionOutcomes.replaceChildren(...rows);
    coalitionOutcomes.hidden = false;
}

function renderSelectedRole() {
    const result = roleCandidates.get(selectedRole.slug);
    if (result === undefined) return;
    roleSelectValue.textContent = selectedRole.label;
    const deadlineStart = selectedRole.label.indexOf(' (');
    if (deadlineStart >= 0) {
        const deadline = document.createElement('span');
        deadline.className = 'role-select-deadline';
        deadline.textContent = selectedRole.label.slice(deadlineStart + 1);
        roleSelectValue.replaceChildren(selectedRole.label.slice(0, deadlineStart), ' ', deadline);
    }
    roleSource.href = `https://polymarket.com/event/${selectedRole.slug}`;
    const sourceLabel = `שוק ${selectedRole.label} בפולימרקט`;
    roleSource.setAttribute('aria-label', sourceLabel);
    roleSource.title = sourceLabel;
    const marketClosed = result === null;
    const candidates = result ?? [];
    render(candidates);
    emptyState.textContent = marketClosed ? 'השוק נסגר בפולימרקט.' : noCandidatesText;
    emptyState.hidden = candidates.length > 0;
    loadingIndicator.hidden = true;
    roleStatus.textContent = marketClosed ? emptyState.textContent
        : `מוצגות ${candidates.length} תוצאות עבור ${selectedRole.label}`;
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
    loadingIndicator.hidden = roleCandidates.has(selectedRole.slug);
    governmentLoading.hidden = !governmentOutcomes.hidden;
    dissolutionLoading.hidden = !dissolutionOutcomes.hidden;
    iranWarLoading.hidden = !iranWarOutcomes.hidden;
    coalitionLoading.hidden = !coalitionOutcomes.hidden;
    panel.setAttribute('aria-busy', 'true');
    governmentPanel.setAttribute('aria-busy', 'true');
    dissolutionPanel.setAttribute('aria-busy', 'true');
    iranWarPanel.setAttribute('aria-busy', 'true');
    coalitionPanel.setAttribute('aria-busy', 'true');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
        const response = await fetch(API_URL, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const events = await response.json();
        if (!Array.isArray(events)) throw new Error('Expected an array of events');
        const candidatesByRole = getRoleCandidates(events);
        const now = new Date();
        const government = getGovernmentOutcomes(events, now);
        const dissolution = getDissolutionOutcomes(events, now);
        const iranWar = getIranWarOutcomes(events, now);
        const coalitions = getCoalitionOutcomes(events);
        roleCandidates = candidatesByRole;
        renderSelectedRole();
        renderPeriods(governmentOutcomes, government);
        renderPeriods(dissolutionOutcomes, dissolution);
        renderPeriods(iranWarOutcomes, iranWar);
        renderCoalitions(coalitions);
        roleSelect.disabled = false;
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
        loadingIndicator.hidden = true;
        governmentLoading.hidden = true;
        dissolutionLoading.hidden = true;
        iranWarLoading.hidden = true;
        coalitionLoading.hidden = true;
        panel.setAttribute('aria-busy', 'false');
        governmentPanel.setAttribute('aria-busy', 'false');
        dissolutionPanel.setAttribute('aria-busy', 'false');
        iranWarPanel.setAttribute('aria-busy', 'false');
        coalitionPanel.setAttribute('aria-busy', 'false');
        refresh.disabled = false;
        refreshLabel.textContent = 'עדכון עכשיו';
        countdownLabel.textContent = 'העדכון הבא בעוד';
        nextRefreshAt = Date.now() + REFRESH_MS;
        countdown.hidden = false;
        updateCountdown();
        timer = setTimeout(loadOdds, REFRESH_MS);
    }
}

roleSelect.addEventListener('change', () => {
    const role = ROLE_MARKETS.find(role => role.slug === roleSelect.value);
    if (!role || !roleCandidates.has(role.slug)) return;
    selectedRole = role;
    renderSelectedRole();
});
refresh.addEventListener('click', loadOdds);
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) loadOdds();
});
setInterval(updateCountdown, 1000);
loadOdds();
