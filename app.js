const params = new URLSearchParams(location.search);
const requestedSession = params.get('s');
const familySession = ['A', 'B', 'C'].includes(requestedSession) ? requestedSession : null;
const sessionSuffix = familySession ? '-' + familySession : '';
const testMode = params.get('test') === '1';
const key = testMode ? 'fair-play-family-demo-v1' + sessionSuffix : 'fair-play-prototype-v1';
const storageKey = key + (testMode ? '-state-v3' : '-state-v2');
const themes = { portal: 'Portal', dusk: 'Zmierzch', dawn: 'Świt' };
const root = document.querySelector('#fair-play');
const roles = { teen: 'Dziecko', parent: 'Opiekun' };
const labels = { agreement: 'Do uzgodnienia', ready: 'Gotowe do startu', started: 'W trakcie', review: 'Do sprawdzenia', revision: 'Do poprawki', done: 'Zaliczone' };
const statusIcons = { agreement: 'parent', ready: 'start', started: 'clock', review: 'checklist', revision: 'note', done: 'agree' };
const currency = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' });
const clock = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' });
const app = document.querySelector('#app');
const statusLine = document.querySelector('#status');
const roleBar = document.querySelector('.roles');
const screenTitle = document.querySelector('#screen-title');
const screenBack = document.querySelector('#screen-back');
const phoneRole = document.querySelector('#phone-role');
let screen = 'start';
let screenTask = null;
let editingRevision = null;
let folder = null;
let activeBonus = null;
let missionFromChooser = false;

function focusVisible(element) {
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: 'nearest' });
}

function announce(message, focus = false) {
  statusLine.textContent = message;
  if (focus) focusVisible(statusLine);
}

function writeLocal(storageKey, value, message, focusError = true) {
  try {
    localStorage.setItem(storageKey, value);
    return true;
  } catch (err) {
    announce(err.name === 'QuotaExceededError' ? message + ' Brak miejsca w pamięci przeglądarki.' : message, focusError);
    return false;
  }
}

function syncRoleBarHeight() {
  document.documentElement.style.setProperty('--role-bar-height', roleBar.offsetHeight + 'px');
}

new ResizeObserver(syncRoleBarHeight).observe(roleBar);
syncRoleBarHeight();

let state;

const pictograms = {
  teen: '<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  parent: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-14 5h4"/>',
  checklist: '<path d="M9 5h12M9 12h12M9 19h12M3 5l1 1 2-2m-3 8 1 1 2-2m-3 8 1 1 2-2"/>',
  note: '<path d="M20 16a3 3 0 0 0 2-3V6a3 3 0 0 0-3-3H5a3 3 0 0 0-3 3v13l4-3h14ZM7 8h10M7 12h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  path: '<circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18h8a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h8"/>',
  room: '<path d="m3 10 9-7 9 7v11H3V10Z"/><path d="M8 21v-7h8v7m-6-3h4"/>',
  movement: '<path d="M4 13h4m-2-3v6m12-6v6m-2-3h4M8 13h8m-8-4v8m8-8v8"/>',
  special: '<path d="m12 2 2.8 6.5 7.2.7-5.4 4.7 1.6 7.1-6.2-3.7L5.8 21l1.6-7.1L2 9.2l7.2-.7L12 2Z"/>',
  equation: '<path d="M3 9h6M6 6v6m8-3h7m-7 6h7M3 18h6"/>',
  coins: '<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v4c0 2 3 3 6 3m-6-3v4c0 2 3 3 6 3"/><ellipse cx="16" cy="13" rx="5" ry="3"/><path d="M11 13v5c0 2 2 3 5 3s5-1 5-3v-5"/>',
  study: '<path d="M12 6C8 3 5 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-2-1-5-2-9 1Zm0 0v14"/>',
  extra: '<path d="M4 8h16l-1 13H5L4 8Zm4 0V6a4 4 0 0 1 8 0v2"/>',
  wallet: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M21 10h-6a2 2 0 0 0 0 4h6"/>',
  agree: '<path d="m5 12 4 4L19 6"/>',
  start: '<path d="m8 5 12 7-12 7V5Z"/>',
  submit: '<path d="m3 11 18-8-8 18-2-8-8-2Zm8 2L21 3"/>',
  change: '<path d="M3 8h17m-4-4 4 4-4 4M21 16H4m4-4-4 4 4 4"/>',
};

function icon(name) {
  return `<svg class="pictogram" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${pictograms[name]}</svg>`;
}

const categories = {
  room: { label: 'Sprzątanie', rate: 10, icon: 'room', title: 'Uporządkuj pokój', step: 'Odłóż trzy rzeczy na miejsce.', criterion: 'Podłoga i biurko są uporządkowane.' },
  school: { label: 'Lekcje', rate: 10, icon: 'study', title: 'Lekcje po szkole', step: 'Przygotuj zeszyty i wybierz pierwszy przedmiot.', criterion: 'Odhacz wszystkie przedmioty po skończeniu nauki.' },
  movement: { label: 'Treningi', rate: 15, icon: 'movement', title: 'Czas na ruch', step: 'Wybierz ćwiczenie i zacznij rozgrzewkę.', criterion: 'Zrób 15 minut wybranego ruchu.' },
  home: { label: 'Kuchnia', rate: 10, icon: 'extra', title: 'Porządek w kuchni', step: 'Zacznij od blatu.', criterion: 'Blat jest czysty, a rzeczy odłożone na miejsce.' },
  shopping: { label: 'Zakupy', rate: 10, icon: 'extra', title: 'Dodatkowe zakupy', step: 'Zabierz listę zakupów i torbę.', criterion: 'Kup produkty z listy i odłóż je na miejsce.' },
  special: { label: 'Specjalne', rate: 20, icon: 'special', title: 'Misja specjalna', step: 'Sprawdźcie razem, od czego zacząć.', criterion: 'Pokaż opiekunowi efekt ustalonej misji.' },
};
const rates = [0, 5, 10, 15, 20];
const timeOptions = [['16:00', '16:00', 'clock'], ['17:30', '17:30', 'clock'], ['19:00', '19:00', 'clock']];
const isTime = value => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const toMinutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const fromMinutes = minutes => [Math.floor(minutes / 60), minutes % 60].map(part => String(part).padStart(2, '0')).join(':');

const subjects = ['Matematyka', 'Polski', 'Angielski'];
const folderOrder = ['school', 'room', 'movement', 'home', 'shopping', 'special'];
const bonusAmounts = [500, 1000];

function newTask(task) {
  return { ...task, version: 1, previousStart: task.start, approvals: { parent: true, teen: false }, status: 'agreement', completedSubjects: [], startedAt: null, feedback: '' };
}

function initialTasks() {
  const fromCategory = (id, category, start, end) => {
    const { title, step, criterion, rate } = categories[category];
    return { id, category, title, step, criterion, start, end, cents: rate * 100 };
  };
  return [
    fromCategory('study', 'school', '16:30', '17:00'),
    fromCategory('extra', 'shopping', '17:30', '18:30'),
    ...['room', 'movement', 'home'].map((category, index) => fromCategory('mission-' + (index + 2), category, '18:00', '18:45'))
  ].map(newTask);
}

function defaultState() {
  return { role: 'teen', theme: 'portal', activeProfile: 'teen', avatars: { teen: null, parent: null }, tasks: initialTasks(), bonuses: [], survey: null };
}

function loadState() {
  const fallback = defaultState();
  try {
    const raw = localStorage.getItem(storageKey);
    const savedState = raw === null ? null : JSON.parse(raw);
    if (testMode && raw === null) return { value: fallback, recovered: false };
    const legacy = raw === null ? localStorage.getItem(key) : null;
    const saved = raw === null ? (legacy === null ? fallback.tasks : JSON.parse(legacy)) : savedState?.tasks;
    if (!Array.isArray(saved) || saved.length < 2 || saved.length > 24) return { value: fallback, recovered: true };
    const tasks = saved.map(task => {
      const restored = { previousStart: null, category: task?.id === 'study' ? 'school' : 'home', ...task };
      if (restored.id === 'extra' && restored.category === 'home') restored.category = 'shopping';
      restored.completedSubjects = Array.isArray(task?.completedSubjects)
        ? subjects.filter(subject => task.completedSubjects.includes(subject))
        : ['review', 'done'].includes(restored.status) ? [...subjects] : [];
      return restored;
    });
    const ids = new Set(tasks.map(task => task.id));
    const valid = ids.size === tasks.length && ids.has('study') && ids.has('extra') && tasks.every(task =>
      /^(?:study|extra|mission-\d+)$/.test(task.id) && Object.hasOwn(categories, task.category) &&
      Object.hasOwn(labels, task.status) && isTime(task.start) && isTime(task.end) && task.start < task.end &&
      typeof task.approvals?.parent === 'boolean' && typeof task.approvals?.teen === 'boolean' &&
      (task.status !== 'agreement') === (task.approvals.parent && task.approvals.teen) &&
      ['title', 'step', 'criterion', 'feedback'].every(field => typeof task[field] === 'string') &&
      (task.previousStart === null || isTime(task.previousStart)) &&
      Number.isSafeInteger(task.cents) && task.cents >= 0 && Number.isSafeInteger(task.version) &&
      (!task.startedAt || Number.isFinite(Date.parse(task.startedAt))));
    if (!valid) return { value: fallback, recovered: true };

    const role = Object.hasOwn(roles, savedState?.role) ? savedState.role : fallback.role;
    const candidateTheme = raw === null ? localStorage.getItem('fair-play-theme') : savedState?.theme;
    const profiles = Object.fromEntries(Object.keys(roles).map(profile => {
      const avatar = raw === null ? localStorage.getItem(key + '-profile-' + profile) : savedState?.avatars?.[profile];
      return [profile, Object.hasOwn(avatars, avatar) ? avatar : null];
    }));
    const bonuses = Array.isArray(savedState?.bonuses) ? savedState.bonuses.filter(bonus =>
      typeof bonus?.title === 'string' && bonus.title.length <= 70 &&
      ['pending', 'rejected', 'paid'].includes(bonus.status) &&
      (bonus.status === 'paid' ? bonusAmounts.includes(bonus.cents) && Number.isFinite(Date.parse(bonus.settledAt)) : bonus.cents === 0)) : [];
    return { value: { ...fallback, bonuses, role, activeProfile: role,
      theme: Object.hasOwn(themes, candidateTheme) ? candidateTheme : fallback.theme,
      avatars: profiles, tasks, selectedMission: ids.has(savedState?.selectedMission) ? savedState.selectedMission : null, survey: savedState?.survey ?? null }, recovered: false };
  } catch {
    return { value: fallback, recovered: true };
  }
}

function persist(next, error, focusError = true) {
  if (!writeLocal(storageKey, JSON.stringify(next), error, focusError)) return false;
  state = next;
  return true;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function quickChoices(field, label, options, selected = '') {
  return `<div class="quick-choices" role="group" aria-label="${escapeHtml(label)}">${options.map(([value, name, symbol]) =>
    `<button type="button" data-chip="${field}" data-choice-value="${escapeHtml(value)}" aria-pressed="${value === selected}">${icon(symbol)}${escapeHtml(name)}</button>`
  ).join('')}</div>`;
}

function suggestedTimes(task) {
  const start = toMinutes(task.start);
  return [-15, 5, 15].map(offset => start + offset)
    .filter(time => time >= 0 && time < 1440)
    .map(fromMinutes)
    .filter(time => time < task.end)
    .map(time => [time, time, 'clock']);
}

const feedbackChoices = [
  ['Dokończ brakujący element.', 'Dokończ', 'path'],
  ['Popraw porządek po zadaniu.', 'Porządek', 'room'],
  ['Sprawdź szczegóły ustalonego zadania.', 'Dokładniej', 'checklist'],
];

function renderSubjects(task, role) {
  const editable = role === 'teen' && (task.status === 'started' ||
    (task.status === 'revision' && editingRevision === task.id));
  const checked = task.completedSubjects;
  return `<fieldset class="subject-list"><legend>${role === 'parent' ? 'Sprawdź przedmioty' : 'Przedmioty'}</legend>
    <p class="muted">Bez liczenia zadań</p>
    ${subjects.map(subject => editable
      ? `<label><input type="checkbox" data-subject="${subject}" ${checked.includes(subject) ? 'checked' : ''}>${subject}</label>`
      : `<p>${icon(checked.includes(subject) ? 'agree' : 'study')}${subject}${checked.includes(subject) ? '<span class="muted">Gotowe</span>' : ''}</p>`).join('')}
  </fieldset>`;
}

function card(task, role, celebratedTask) {
  const { id, status, approvals } = task;
  const category = categories[task.category];
  const otherRole = role === 'teen' ? 'parent' : 'teen';
  const nextStep = approvals[role] ? `Czeka na zgodę: ${roles[otherRole]}` : 'Twoja kolej: potwierdź warunki';
  const actions = [];
  if (status === 'agreement' && !approvals[role]) actions.push(['agree', role === 'teen' ? 'Potwierdzam warunki' : 'Zgadzam się na warunki']);
  if (role === 'teen' && status === 'ready') actions.push(['start', 'Rozpocznij misję']);
  if (role === 'teen' && status === 'started') actions.push(['submit', 'Zgłoś wykonanie']);
  if (role === 'teen' && status === 'revision') actions.push(editingRevision === id
    ? ['submit', 'Zgłoś poprawkę'] : ['begin-revision', 'Poprawiam misję']);
  if (role === 'teen' && status === 'review') actions.push(['handoff', 'Podaj telefon']);
  if (role === 'parent' && status === 'revision') actions.push(['return-phone', 'Oddaj telefon dziecku']);
  if (role === 'parent' && status === 'review') actions.push(['accept', task.cents ? `Akceptuj i wypłać ${currency.format(task.cents / 100)}` : 'Akceptuj misję']);
  return `<article class="card${status === 'started' ? ' mission-active' : ''}" id="task-${id}" data-task="${id}" data-version="${task.version}" data-state="${status}">
    ${celebratedTask === id ? `<p class="task-celebration">${icon('agree')}Brawo!</p>` : ''}
    <div class="card-head"><span class="category-label">${icon(category.icon)}${category.label}</span><span class="tag">${icon(statusIcons[status])}${status === 'review' && role === 'teen' ? 'Zgłoszone ✓' : labels[status]}</span></div>
    <div class="mission-title"><h2 class="task-title">${escapeHtml(task.title)}</h2><strong class="mission-reward">${icon('coins')}${currency.format(task.cents / 100)}</strong></div>
    <p class="muted">Stawka ustalona przed startem</p>
    ${status === 'review' && role === 'teen' ? `<div class="submitted-mark">${icon('agree')} Zgłoszone!</div>` : `
      ${role === 'teen' ? missionArt(category.icon) : ''}
      <p class="mission-goal">${icon('checklist')}<strong>Cel</strong> ${escapeHtml(task.criterion)}</p>
      ${role === 'teen' && (status === 'started' || (status === 'revision' && editingRevision === id)) ? `<p class="status-line">${icon('path')}${escapeHtml(task.step)}</p>` : ''}
      ${['agreement', 'ready'].includes(status) ? `<dl><dt>${icon('clock')}Pora startu</dt><dd>${escapeHtml(task.start)}</dd><dt>${icon('path')}Pierwszy krok</dt><dd>${escapeHtml(task.step)}</dd></dl>
      <p class="consent">Opiekun: ${approvals.parent ? 'potwierdzono' : 'oczekuje'} · Dziecko: ${approvals.teen ? 'potwierdzono' : 'oczekuje'}</p>` : ''}`}
    ${task.category === 'school' ? renderSubjects(task, role) : ''}
    ${payoutPath(status === 'review' && role === 'teen' ? 'started' : status)}
    ${status === 'agreement' ? `<p class="status-line">${icon(approvals[role] ? 'clock' : 'agree')}<strong>${nextStep}</strong></p>
      ${task.previousStart && task.previousStart !== task.start ? `<p class="status-line">${icon('change')}<span>Zmieniono porę: ${escapeHtml(task.previousStart)} → ${escapeHtml(task.start)}</span></p>` : ''}` : ''}
    ${status === 'ready' ? `<p class="status-line">${icon(role === 'teen' ? 'start' : 'clock')}<strong>${role === 'teen' ? 'Można zacząć' : 'Czeka na start dziecka'}</strong></p>` : ''}
    ${task.startedAt ? `<p class="status-line">${icon('clock')}<span>Faktyczny start <strong>${clock.format(new Date(task.startedAt))}</strong></span></p>` : ''}
    ${status !== 'done' && task.feedback && !(status === 'review' && role === 'teen') ? `<p class="status-line">${icon('note')}<span>${status === 'review' ? 'Poprzednia uwaga' : 'Opiekun pisze'}: ${escapeHtml(task.feedback)}</span></p>` : ''}
    ${status === 'done' ? `<p class="status-line">${icon('agree')}<strong>${task.cents ? 'Kwota doliczona do kieszonkowego' : 'Misja zaliczona'}</strong></p>` : ''}
    <div class="actions">${actions.map(([action, label]) => `<button class="primary" data-action="${action}"${action === 'submit' && task.category === 'school' && task.completedSubjects.length !== subjects.length ? ' disabled aria-describedby="hint-' + id + '"' : ''}>${icon(action === 'accept' ? 'agree' : action)}${label}</button>`).join('')}</div>
    ${actions.some(([action]) => action === 'submit') && task.category === 'school' ? `<p id="hint-${id}" class="muted">Odhacz wszystkie przedmioty, aby zgłosić wykonanie.</p>` : ''}
    ${['agreement', 'ready'].includes(status) ? `<details><summary>Zaproponuj zmianę godziny</summary><form data-action="change">${quickChoices('start', 'Szybki wybór godziny', suggestedTimes(task))}<label>Nowa pora rozpoczęcia<input name="start" type="time" value="${escapeHtml(task.start)}" required></label><button>Zaproponuj i potwierdź swoją zgodę</button></form></details>` : ''}
    ${role === 'parent' && status === 'review' ? `<button class="return-action" type="button" data-action="show-return">${icon('note')} Do poprawki</button>
    <p class="muted">Kwota = stawka misji. Trafi do kieszonkowego po akceptacji.</p>` : ''}
  </article>`;
}

const avatars = { spark: ['⚡', 'Błyskawica'], comet: ['☄️', 'Kometa'], fox: ['🦊', 'Lis'], owl: ['🦉', 'Sowa'] };

function profilePicker({ activeProfile, avatars: profiles }) {
  const saved = profiles[activeProfile];
  const selected = Object.hasOwn(avatars, saved) ? saved : activeProfile === 'teen' ? 'spark' : 'owl';
  return `<details class="profile-picker"><summary><span>${avatars[selected][0]} Wybierz awatar</span></summary>
    <div class="avatar-options">${Object.entries(avatars).map(([id, [emoji, label]]) =>
      `<button type="button" data-avatar="${id}" aria-pressed="${selected === id}">${emoji} ${label}</button>`).join('')}</div>
  </details>`;
}

function renderQuickAllocation(taskCount) {
  if (taskCount >= 24) return '<p>Osiągnięto limit 24 misji.</p>';
  return `<details class="card mission-creator"><summary>${icon('special')}Szybkie przydzielenie zadania</summary>
    <form data-action="create">
      <input type="hidden" name="category" value="room"><input type="hidden" name="rate" value="5">
      <fieldset><legend>Kategoria</legend>${quickChoices('category', 'Kategoria', Object.entries(categories).map(([id, entry]) => [id, entry.label, entry.icon]), 'room')}</fieldset>
      <fieldset><legend>Stawka</legend>${quickChoices('rate', 'Stawka', rates.map(rate => [String(rate), rate + ' zł', 'coins']), '5')}</fieldset>
      <fieldset><legend>Pora dnia</legend>${quickChoices('start', 'Pora dnia', timeOptions, '16:00')}
        <label>Własna godzina<input type="time" name="start" value="16:00" max="23:58" required></label></fieldset>
      <label>Nazwa misji (opcjonalna)<input name="title" maxlength="70"></label>
      <button class="primary">${icon('agree')}Przydziel misję jednym kliknięciem</button>
    </form>
  </details>`;
}

function missionInProgress(tasks) {
  return tasks.some(task => ['started', 'review', 'revision'].includes(task.status));
}

function createMission(data, preset = null) {
  const { role, tasks } = state;
  if (preset && missionInProgress(tasks)) return;
  if (tasks.length >= 24) { announce('Osiągnięto limit 24 misji.'); return; }
  const category = preset ?? data.get('category');
  if (!Object.hasOwn(categories, category) || role !== (preset ? 'teen' : 'parent')) return;
  const entry = categories[category];
  const rate = preset ? entry.rate : Number(data.get('rate'));
  const start = preset ? '16:00' : data.get('start');
  if (!rates.includes(rate) || !isTime(start) || start >= '23:59') return;
  const id = 'mission-' + (1 + Math.max(1, ...tasks.map(task => Number(task.id.replace('mission-', ''))).filter(Number.isInteger)));
  const mission = newTask({ id, category, title: data?.get('title')?.trim() || entry.title, step: entry.step, criterion: entry.criterion, start,
    end: fromMinutes(Math.min(toMinutes(start) + 45, 1439)), cents: rate * 100 });
  if (preset) mission.approvals = { teen: true, parent: false };
  if (!persist({ ...state, tasks: [...tasks, mission], selectedMission: preset ? id : state.selectedMission }, 'Nie udało się dodać misji. Spróbuj ponownie.')) return;
  missionFromChooser = Boolean(preset);
  screen = 'mission';
  screenTask = id;
  render(preset ? 'Misja czeka na zgodę rodzica.' : 'Misja czeka na zgodę dziecka.');
  focusTaskHeading(id);
}

function focusTaskHeading(id) {
  const heading = document.querySelector('#task-' + id + ' h2') || app.querySelector('.mission-path article h2, .task-grid h2') || app.querySelector('h1');
  if (!heading) return;
  heading.tabIndex = -1;
  focusVisible(heading);
}

function renderKPIs({ tasks, bonuses }) {
  const total = totals(tasks).earned + bonuses.filter(bonus => bonus.status === 'paid').reduce((sum, bonus) => sum + bonus.cents, 0);
  const pending = tasks.reduce((sum, task) => sum +
    (['review', 'revision'].includes(task.status) ? task.cents : 0), 0);
  return `<section class="card wallet" aria-label="Kieszonkowe">
    <div class="wallet-row wallet-settled"><div class="coin-badge" aria-hidden="true">${icon('coins')}</div>
      <div><span>Rozliczone kieszonkowe</span><strong>${currency.format(total / 100)}</strong></div></div>
    <div class="wallet-row wallet-pending"><div class="coin-badge" aria-hidden="true">${icon('clock')}</div>
      <div><span>Oczekuje na rozliczenie</span><b>${currency.format(pending / 100)}</b></div></div>
  </section>`;
}

const missionCheckpoint = { agreement: 1, ready: 2, started: 3, revision: 3, review: 4, done: 4 };

function orderedTasks(tasks, order) {
  return [...tasks].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
}

function renderTaskList({ role, tasks }, celebratedTask) {
  const ordered = orderedTasks(tasks, ['review', 'agreement', 'revision', 'ready', 'started', 'done']);
  return [...ordered.filter(task => task.status === 'agreement' && !task.approvals.parent),
    ...ordered.filter(task => task.status !== 'agreement' || task.approvals.parent)]
    .map(task => card(task, role, celebratedTask)).join('');
}

function activeMissions(view) {
  const available = orderedTasks(view.tasks.filter(task => task.status !== 'done'),
    ['started', 'revision', 'review', 'ready', 'agreement']);
  const preferred = available.find(task => task.id === view.selectedMission);
  if (!preferred || (missionInProgress(view.tasks) && !['started', 'review', 'revision'].includes(preferred.status))) return available;
  return [preferred, ...available.filter(task => task !== preferred)];
}

function missionArt(symbol) {
  return `<div class="mission-art" aria-hidden="true"><div class="portal-art"></div>${icon(symbol)}</div>`;
}

function payoutPath(status) {
  const active = { started: 0, review: 1, revision: 1, done: 2 }[status];
  const labels = ['Zgłoś', status === 'revision' ? 'Popraw' : 'Sprawdź', 'Wypłać'];
  return `<ol class="payout-path" aria-label="Etapy misji">${labels.map((label, index) =>
    `<li${index === active ? ' aria-current="step"' : ''}>${icon(['note', 'checklist', 'coins'][index])}${label}</li>`
  ).join('')}</ol>`;
}

function missionTile(task) {
  if (!task) return '<p>Wszystkie misje zaliczone.</p>';
  return `<div class="card mission-preview">${icon(categories[task.category].icon)}<div>
    <strong>${escapeHtml(task.title)}</strong><small>Stawka ustalona przed startem</small></div>
    <b>${currency.format(task.cents / 100)}</b></div>`;
}

function inCurrentWeek(timestamp) {
  if (!timestamp) return false;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const date = new Date(timestamp);
  return date >= start && date < end;
}

function weekTasks(tasks) {
  return tasks.filter(task => task.status !== 'done' || inCurrentWeek(task.settledAt || task.startedAt));
}

function totals(tasks) {
  return tasks.reduce((sum, task) => {
    sum[task.status === 'done' ? 'earned' : 'available'] += task.cents;
    return sum;
  }, { earned: 0, available: 0 });
}

function folderIds(tasks) {
  return folderOrder.filter((id, index) => index < 4 || tasks.some(task => task.category === id));
}

function renderStart(view) {
  const tasks = weekTasks(view.tasks);
  const sums = totals(tasks);
  const bonus = view.bonuses.filter(item => item.status === 'paid' && inCurrentWeek(item.settledAt))
    .reduce((sum, item) => sum + item.cents, 0);
  const groups = folderIds(view.tasks).map(id => ({
    id, items: tasks.filter(task => task.category === id),
  }));
  const revision = groups.find(group => group.items.some(task => task.status === 'revision'));
  const weakest = revision ?? (tasks.some(task => task.status === 'done')
    ? groups.reduce((worst, group) => {
        if (!group.items.length) return worst;
        const rate = group.items.filter(task => task.status === 'done').length / group.items.length;
        return rate < (worst?.rate ?? 1) ? { id: group.id, rate } : worst;
      }, null)
    : null);
  const pending = view.bonuses.filter(item => item.status === 'pending').length;
  const bonusNotices = view.role === 'teen' ? view.bonuses.map((item, index) =>
    item.status === 'rejected' && item.dismissed !== true
      ? `<div class="card bonus-notice">
        <p>Opiekun nie przyznał premii za: <strong>${escapeHtml(item.title)}</strong></p>
        <button type="button" data-dismiss-bonus="${index}">Zamknij</button>
      </div>` : '').join('') : '';
  return `<section class="v3-stage week-stage">
    <section class="card week-totals" aria-label="Podsumowanie tygodnia">
      <div>${icon('coins')}<span>Zarobione</span><strong>${currency.format((sums.earned + bonus) / 100)}</strong></div>
      <div>${icon('path')}<span>Do zarobienia</span><strong>${currency.format(sums.available / 100)}</strong></div>
      ${bonus ? `<p class="muted">W tym bonusy: ${currency.format(bonus / 100)}</p>` : ''}
    </section>
    ${bonusNotices}
    <div class="week-folders">${groups.map(({ id, items }) => {
      const done = items.filter(task => task.status === 'done').length;
      return `<button type="button" class="week-folder" data-folder="${id}">
        <span class="folder-heading">${icon(categories[id].icon)}<strong>${categories[id].label}</strong><b>${done}/${items.length}</b></span>
        ${items.length ? `<span class="week-segments" aria-hidden="true">${items.map(task =>
          `<i class="${task.status === 'done' ? 'done' : ['started', 'review', 'revision'].includes(task.status) ? 'partial' : 'missing'}"></i>`).join('')}</span>` : ''}
        ${weakest?.id === id ? '<span class="week-warning">DO POPRAWY</span>' : ''}
      </button>`;
    }).join('')}</div>
    <ul class="week-legend"><li class="done">Zrobione</li><li class="partial">W toku</li><li class="missing">Brak</li></ul>
    <button class="primary stage-button" data-action="open-chooser">Wybierz misję</button>
    ${view.role === 'parent' && pending ? `<button data-action="review-bonus">Premia za inicjatywę (${pending})</button>` : ''}
  </section>`;
}

function renderFolder(view, category) {
  const tasks = weekTasks(view.tasks).filter(task => task.category === category);
  const sums = totals(tasks);
  const done = tasks.filter(task => task.status === 'done').length;
  return `<section class="v3-stage">
    <p class="card"><strong>${done} z ${tasks.length} misji</strong> · ${currency.format(sums.earned / 100)} zarobione · ${currency.format(sums.available / 100)} dostępne</p>
    <ul class="folder-missions">${tasks.map(task => `<li class="card">
      <div><strong>${escapeHtml(task.title)}</strong><span>${task.status === 'done' ? 'Zrobiona' :
        task.status === 'review' ? 'Czeka na akceptację' : task.status === 'revision' ? 'Do poprawki' : 'Do zrobienia'}</span></div>
      <b>${currency.format(task.cents / 100)}</b>
      <button type="button" data-mission="${task.id}" aria-label="Otwórz: ${escapeHtml(task.title)}">Otwórz</button>
    </li>`).join('')}</ul>
    ${view.role === 'teen' ? `
      ${!tasks.length && !missionInProgress(view.tasks) ? `<button class="primary" data-preset="${category}">Wybierz: ${escapeHtml(categories[category].title)}</button>` : ''}
      <button data-action="open-bonus">+ Zadanie dodatkowe</button>` :
      `<button class="primary" data-action="open-reviews">Sprawdź zgłoszenia</button>${renderQuickAllocation(view.tasks.length)}`}
  </section>`;
}

function renderBonus(view) {
  if (view.role === 'teen') {
    const bonus = view.bonuses[activeBonus];
    if (bonus?.status === 'pending') return `<section class="card v3-stage">
      <h2>Zadanie zgłoszone</h2><p>${escapeHtml(bonus.title)}</p>
      <button class="primary" data-action="handoff-bonus">Podaj telefon</button>
    </section>`;
    return `<section class="card v3-stage"><h2>Zadanie dodatkowe</h2>
      <form data-action="create-bonus">
        <label>Co udało Ci się zrobić?<input name="title" maxlength="70" required placeholder="Wyniesienie śmieci"></label>
        <p class="muted">Wpisz samą nazwę zadania, bez danych osobowych.</p>
        <p>Bonus do 10 zł, kwotę ustala opiekun.</p>
        <button class="primary">Zgłoś zadanie</button>
      </form></section>`;
  }
  const bonus = view.bonuses[activeBonus];
  return `<section class="card v3-stage"><h2>Premia za inicjatywę</h2>${bonus?.status === 'pending' ? `
    <p>${escapeHtml(bonus.title)}</p>
    <form data-action="award-bonus">
      <fieldset><legend>Wybierz bonus</legend>${bonusAmounts.map((cents, index) =>
        `<label><input required type="radio" name="cents" value="${cents}" ${index ? '' : 'checked'}>${cents / 100} zł</label>`).join('')}</fieldset>
      <button class="primary" type="submit">Przyznaj 5 zł</button>
      <button type="button" class="return-action" data-action="reject-bonus">Odrzuć</button>
    </form>` : '<p>Brak zadań dodatkowych do sprawdzenia.</p>'}
    <button type="button" data-action="bonus-return-phone">Oddaj telefon dziecku</button>
  </section>`;
}

function saveBonus(data) {
  const title = data.get('title').trim();
  if (state.role !== 'teen' || !title) return announce('Wpisz krótką nazwę zadania.', true);
  const duplicate = [...state.tasks, ...state.bonuses.filter(item => item.status !== 'rejected')]
    .some(item => item.title.trim().toLocaleLowerCase('pl') === title.toLocaleLowerCase('pl'));
  if (duplicate) return announce('Wpisz inne zadanie, którego nie ma jeszcze na liście.', true);
  const bonuses = [...state.bonuses, { title, status: 'pending', cents: 0 }];
  if (!persist({ ...state, bonuses }, 'Nie udało się zapisać zadania dodatkowego.')) return;
  activeBonus = bonuses.length - 1;
  openScreen('bonus');
}

function settleBonus(cents) {
  if (state.role !== 'parent' || state.bonuses[activeBonus]?.status !== 'pending') return;
  const bonuses = state.bonuses.map((bonus, index) => index !== activeBonus ? bonus : {
    ...bonus, status: cents ? 'paid' : 'rejected', cents, settledAt: new Date().toISOString(),
  });
  if (!persist({ ...state, bonuses }, 'Nie udało się zapisać decyzji o bonusie.')) return;
  activeBonus = null;
  openScreen('start');
  announce(cents ? `Bonus ${currency.format(cents / 100)} doliczony do zarobionych.` : 'Zadanie dodatkowe odrzucone.');
}

function renderReturn(task) {
  return `<article class="card v3-stage" data-task="${task.id}" data-version="${task.version}" data-state="${task.status}">
    <h2 tabindex="-1">Do poprawki</h2>${missionTile(task)}${payoutPath('revision')}
    <form data-action="return">
      ${quickChoices('feedback', 'Wybierz powód', feedbackChoices)}
      <input type="hidden" name="feedback">
      <label>Komentarz opiekuna<textarea name="comment" maxlength="160" placeholder="Co dokładnie poprawić?"></textarea></label>
      <p data-return-error role="status"></p>
      <button class="primary return-action">Wyślij do poprawki</button>
    </form>
  </article>`;
}

function renderWallet(view, task) {
  const rewards = view.tasks.filter(item => item.status === 'done' && item.cents > 0).reverse()
    .sort((a, b) => String(b.settledAt ?? '').localeCompare(String(a.settledAt ?? ''))).slice(0, 3);
  const next = activeMissions(view)[0];
  return `<section class="v3-stage wallet-stage" aria-label="Kieszonkowe">
    ${missionArt('coins')}
    ${task ? `<p class="wallet-reward">${task.cents ? '+' + currency.format(task.cents / 100) : 'Misja zaliczona'}</p>
      <p class="stage-caption">${escapeHtml(task.title)}</p>` : ''}
    ${renderKPIs(view)}
    ${rewards.length ? `<section aria-label="Ostatnie nagrody" class="reward-grid">${rewards.map(missionTile).join('')}</section>` : ''}
    <button class="primary stage-button" data-action="${next ? 'open-mission' : 'open-chooser'}">${next ? 'Następna: ' + escapeHtml(next.title) : 'Wybierz misję'}</button>
  </section>`;
}

function renderMissionPath(view, task) {
  if (!task || task.status === 'done') return renderWallet(view, task);
  return `<section class="v3-stage mission-path" aria-label="Bieżąca misja">
    <div class="current-mission">${card(task, view.role)}</div>
    ${missionInProgress(view.tasks) ? '' : '<button type="button" class="stage-button" data-action="open-chooser">Wybierz misję</button>'}
  </section>`;
}

function renderChooser(view) {
  return `<section class="v3-stage"><div class="preset-grid">${folderIds(view.tasks).map(id =>
    `<button type="button" class="preset-tile" data-folder="${id}">${icon(categories[id].icon)}${categories[id].label}</button>`).join('')}
  </div></section>`;
}

function openScreen(next, id = null, focus = true) {
  screen = next;
  screenTask = id;
  render();
  if (focus) {
    focusVisible(screenTitle);
    window.scrollTo({ top: 0 });
  }
}

function returnPhoneToChild() {
  return state.role === 'teen' || persist({ ...state, role: 'teen', activeProfile: 'teen' }, 'Nie udało się przełączyć na dziecko.');
}

function backScreen() {
  const missionBack = missionFromChooser && state.role === 'teen' && !missionInProgress(state.tasks) ? 'chooser' : 'start';
  const previous = { chooser: 'start', folder: 'start', bonus: folder ? 'folder' : 'start', reviews: folder ? 'folder' : 'start', mission: folder ? 'folder' : missionBack, handoff: 'mission', 'return-handoff': 'mission', correction: 'mission', wallet: 'mission' }[screen];
  if (previous) openScreen(previous, screen === 'correction' || screen === 'handoff' ? screenTask : null);
}

function renderRoleDock({ role }) {
  return Object.entries(roles).map(([id, label]) =>
    `<button type="button" data-action="role" data-role="${id}" aria-pressed="${role === id}">${icon(id === 'teen' ? 'special' : id)}${label}</button>`
  ).join('');
}

function renderThemes(theme, thumbnails = false) {
  return `<div class="theme-options" role="group" aria-label="Motyw">${Object.entries(themes).map(([id, label]) =>
    `<button type="button" data-theme="${id}" aria-pressed="${theme === id}">${thumbnails ? `<span class="portal-art theme-swatch ${id}" aria-hidden="true"></span>` : ''}${label}</button>`
  ).join('')}</div>`;
}

function render(message = '', celebratedTask = null) {
  document.body.dataset.view = state.role;
  document.body.dataset.theme = state.theme;
  let task = state.tasks.find(item => item.id === screenTask);
  const review = state.tasks.find(item => item.status === 'review');
  if (screen === 'correction' && (state.role !== 'parent' || task?.status !== 'review')) screen = 'mission';
  if (screen === 'return-handoff' && (state.role !== 'parent' || task?.status !== 'revision')) screen = 'mission';
  if (!task) task = activeMissions(state)[0];
  const visibleTask = state.role === 'parent' && screen === 'mission' && !screenTask && review ? review : task;
  const titles = { start: state.role === 'teen' ? 'Twój tydzień' : 'Tydzień dziecka', folder: categories[folder]?.label, reviews: 'Zgłoszenia', bonus: 'Zadanie dodatkowe', chooser: 'Wybierz misję', mission: state.role === 'parent' ? 'Misje opiekuna' : 'Twoja misja',
    handoff: 'Przekazanie telefonu', 'return-handoff': 'Przekazanie telefonu', correction: 'Do poprawki', wallet: 'Kieszonkowe' };
  screenTitle.textContent = titles[screen];
  screenBack.hidden = screen === 'start';
  phoneRole.textContent = 'Telefon: ' + roles[state.role];
  roleBar.innerHTML = renderRoleDock(state);

  const settings = document.querySelector('#view-settings');
  settings.innerHTML = profilePicker(state) + renderThemes(state.theme);

  const views = {
    start: () => renderStart(state),
    folder: () => renderFolder(state, folder),
    bonus: () => renderBonus(state),
    reviews: () => `<section class="v3-stage">${state.tasks.some(item => item.status === 'review')
      ? state.tasks.filter(item => item.status === 'review').map(item =>
        `<button type="button" class="mission-switch" data-mission="${item.id}">${escapeHtml(item.title)}</button>`).join('')
      : '<p>Brak misji do sprawdzenia.</p>'}
      ${state.bonuses.some(item => item.status === 'pending') ? '<button data-action="review-bonus">Premia za inicjatywę</button>' : ''}
      </section>`,
    chooser: () => renderChooser(state),
    handoff: () => `<section class="v3-stage handoff-stage">
      ${missionArt('parent')}<h1>Teraz opiekun</h1><p>Telefon przekazany</p>
      <button class="primary stage-button" data-action="open-mission">Sprawdź misję</button>
    </section>`,
    'return-handoff': () => `<section class="v3-stage handoff-stage">
      ${missionArt('path')}<h1>Teraz dziecko</h1><p>Misja wróciła do poprawki.</p>
      <button class="primary stage-button" data-action="return-phone">Oddaj telefon dziecku</button>
    </section>`,
    correction: () => renderReturn(task),
    wallet: () => renderWallet(state, task),
    mission: () => state.role === 'parent'
      ? `<section class="v3-stage">${visibleTask && (screenTask || visibleTask.status === 'review') ? card(visibleTask, state.role) :
        `<section class="grid task-grid" aria-label="Misje">${renderTaskList(state)}</section>${renderQuickAllocation(state.tasks.length)}`}</section>`
      : renderMissionPath(state, visibleTask),
  };
  app.innerHTML = views[screen]();
  announce(message);
  app.dispatchEvent(new CustomEvent('fair-play-rendered', { detail: { celebratedTask } }));
}

function update(element, action, data) {
  const { role } = state;
  const tasks = state.tasks.map(task => ({ ...task, approvals: { ...task.approvals } }));
  const currentCard = element.closest('[data-task]');
  const task = tasks.find(item => item.id === currentCard?.dataset.task);
  if (!task || task.version !== Number(currentCard.dataset.version) || task.status !== currentCard.dataset.state) {
    render('Zadanie zostało zmienione. Sprawdź aktualne ustalenia.');
    return;
  }
  const { status } = task;
  let message;
  switch (action) {
    case 'agree':
      if (status !== 'agreement' || task.approvals[role]) return;
      task.approvals[role] = true;
      if (Object.values(task.approvals).every(Boolean)) {
        task.previousStart = task.start;
        task.status = 'ready';
      }
      message = task.status === 'ready' ? 'Obie strony potwierdziły. Można zacząć.' : 'Zapisano Twoją zgodę.';
      break;
    case 'change': {
      if (!['agreement', 'ready'].includes(status)) return;
      const start = data.get('start');
      if (!isTime(start) || start >= task.end || start === task.start) {
        const input = element.elements.start;
        input.setCustomValidity('Wybierz inną godzinę wcześniejszą niż termin zakończenia.');
        input.reportValidity();
        return;
      }
      if (status === 'ready') task.previousStart = task.start;
      task.start = start;
      task.version += 1;
      task.approvals = { parent: role === 'parent', teen: role === 'teen' };
      task.status = 'agreement';
      message = 'Druga strona musi potwierdzić nową godzinę.';
      break;
    }
    case 'start':
      if (role !== 'teen' || status !== 'ready') return;
      task.startedAt = new Date().toISOString();
      task.status = 'started';
      message = 'Zapisano godzinę startu.';
      break;
    case 'submit':
      if (role !== 'teen' || !['started', 'revision'].includes(status)) return;
      if (task.category === 'school' && task.completedSubjects.length !== subjects.length) return;
      task.status = 'review';
      message = 'Zgłoszone. Teraz opiekun sprawdzi misję.';
      break;
    case 'return': {
      if (role !== 'parent' || status !== 'review') return;
      const feedback = data.get('feedback').trim();
      if (!feedback) {
        element.querySelector('[data-return-error]').textContent = 'Wybierz krótki powód poprawki.';
        element.querySelector('[data-chip="feedback"]').focus();
        return;
      }
      task.feedback = [feedback, data.get('comment')?.trim()].filter(Boolean).join(' — ');
      task.status = 'revision';
      message = 'Misja wróciła do dziecka. Kieszonkowe rozliczycie po akceptacji.';
      break;
    }
    case 'accept':
      if (role !== 'parent' || status !== 'review') return;
      task.status = 'done';
      task.settledAt = new Date().toISOString();
      message = task.cents ? 'Zaliczono. Kwota trafiła do rozliczonego kieszonkowego.' : 'Misja zaliczona.';
      break;
    default:
      return;
  }
  if (!persist({ ...state, tasks }, 'Nie udało się zapisać zmiany. Poprzedni stan zadania został zachowany. Spróbuj ponownie.')) return;
  const id = task.id;
  if (action === 'submit') editingRevision = null;
  screen = action === 'accept' ? 'wallet' : action === 'return' ? 'return-handoff' : 'mission';
  screenTask = id;
  render(message, action === 'accept' ? id : null);
  if (action === 'accept' || action === 'return') focusVisible(screenTitle);
  else focusTaskHeading(id);
}

root.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { action, mission, avatar, chip, choiceValue, preset, theme, role: nextRole } = button.dataset;
  if (action === 'screen-back') backScreen();
  else if (button.dataset.dismissBonus !== undefined && state.role === 'teen') {
    const index = Number(button.dataset.dismissBonus);
    if (state.bonuses[index]?.status !== 'rejected') return;
    const bonuses = state.bonuses.map((item, position) => position === index ? { ...item, dismissed: true } : item);
    if (persist({ ...state, bonuses }, 'Nie udało się zamknąć informacji o premii.')) {
      render();
      focusVisible(screenTitle);
    }
  } else if (button.dataset.folder && Object.hasOwn(categories, button.dataset.folder)) {
    folder = button.dataset.folder;
    openScreen('folder');
  } else if (action === 'open-bonus' && state.role === 'teen') {
    activeBonus = null;
    openScreen('bonus');
  } else if (action === 'handoff-bonus' && state.role === 'teen' && state.bonuses[activeBonus]?.status === 'pending') {
    if (persist({ ...state, role: 'parent', activeProfile: 'parent' }, 'Nie udało się przełączyć na opiekuna.')) openScreen('bonus');
  } else if (action === 'review-bonus' && state.role === 'parent') {
    activeBonus = state.bonuses.findIndex(item => item.status === 'pending');
    openScreen('bonus');
  } else if (action === 'bonus-return-phone' && state.role === 'parent') {
    if (returnPhoneToChild()) openScreen('start');
  } else if (action === 'reject-bonus') {
    settleBonus(0);
  } else if (action === 'open-reviews' && state.role === 'parent') openScreen('reviews');
  else if (action === 'open-mission') {
    if (screen === 'wallet' && !returnPhoneToChild()) return;
    missionFromChooser = false;
    openScreen('mission', screen === 'handoff' ? screenTask : null);
  } else if (action === 'open-wallet') openScreen('wallet');
  else if (action === 'open-chooser') {
    if (screen === 'wallet' && !returnPhoneToChild()) return;
    openScreen('chooser');
  } else if (action === 'return-phone') {
    const id = button.closest('[data-task]')?.dataset.task ?? screenTask;
    if (state.role !== 'parent' || !state.tasks.some(task => task.id === id && task.status === 'revision')) return;
    if (returnPhoneToChild()) openScreen('mission', id);
  } else if (action === 'begin-revision') {
    const id = button.closest('[data-task]')?.dataset.task;
    if (state.role !== 'teen' || !state.tasks.some(task => task.id === id && task.status === 'revision')) return;
    editingRevision = id;
    openScreen('mission', id);
    focusTaskHeading(id);
  } else if (action === 'show-return') {
    const task = state.tasks.find(item => item.id === button.closest('[data-task]')?.dataset.task);
    if (state.role === 'parent' && task?.status === 'review') openScreen('correction', task.id);
  } else if (action === 'role' && Object.hasOwn(roles, nextRole)) {
    if (!persist({ ...state, role: nextRole, activeProfile: nextRole }, 'Nie udało się zapisać zmiany widoku.')) return;
    const selected = state.tasks.find(item => item.id === screenTask);
    if (!selected || ['start', 'folder', 'chooser', 'bonus'].includes(screen)) {
      screen = 'start';
      screenTask = null;
    } else {
      screen = 'mission';
    }
    render();
    roleBar.querySelector(`[data-role="${nextRole}"]`).focus({ preventScroll: true });
  } else if (action === 'handoff') {
    const id = button.closest('[data-task]')?.dataset.task;
    if (state.role !== 'teen' || !state.tasks.some(task => task.id === id && task.status === 'review')) return;
    if (!persist({ ...state, role: 'parent', activeProfile: 'parent' }, 'Nie udało się przełączyć na opiekuna.')) return;
    openScreen('handoff', id);
  } else if (mission) {
    if (!state.tasks.some(task => task.id === mission)) return;
    if (!persist({ ...state, selectedMission: mission }, 'Nie udało się zapisać wyboru misji.')) return;
    missionFromChooser = true;
    openScreen('mission', mission);
    focusTaskHeading(mission);
  } else if (avatar && Object.hasOwn(avatars, avatar)) {
    if (!persist({ ...state, avatars: { ...state.avatars, [state.activeProfile]: avatar } }, 'Nie udało się zapisać awatara.')) return;
    render('Zmieniono awatar.');
    document.querySelector('.screen-menu').open = true;
    root.querySelector('.profile-picker').open = true;
    focusVisible(root.querySelector(`[data-avatar="${avatar}"]`));
  } else if (chip) {
    const input = button.form.elements[chip];
    input.value = choiceValue;
    if (chip === 'feedback') button.form.querySelector('[data-return-error]').textContent = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  } else if (preset) {
    createMission(null, preset);
  } else if (theme && Object.hasOwn(themes, theme)) {
    if (!persist({ ...state, theme }, 'Nie udało się zapisać motywu.')) return;
    document.body.dataset.theme = state.theme;
    root.querySelectorAll('button[data-theme]').forEach(option => {
      option.setAttribute('aria-pressed', String(option.dataset.theme === state.theme));
    });
    announce('');
  } else if (action && button.closest('[data-task]')) {
    update(button, action);
  }
});
root.addEventListener('input', event => {
  const input = event.target;
  input.form?.querySelectorAll('[data-chip]').forEach(button => {
    if (button.dataset.chip === input.name) button.setAttribute('aria-pressed', String(button.dataset.choiceValue === input.value));
  });
});
root.addEventListener('change', event => {
  const input = event.target;
  const subject = input.dataset.subject;
  if (subject && subjects.includes(subject) && state.role === 'teen') {
    const id = input.closest('[data-task]')?.dataset.task;
    const task = state.tasks.find(item => item.id === id);
    if (task?.category !== 'school' || !(task.status === 'started' || (task.status === 'revision' && editingRevision === id))) return;
    const checked = new Set(task.completedSubjects);
    if (input.checked) checked.add(subject);
    else checked.delete(subject);
    const tasks = state.tasks.map(item => item === task ? { ...task, completedSubjects: [...checked] } : item);
    if (!persist({ ...state, tasks }, 'Nie udało się zapisać przedmiotu.')) {
      input.checked = !input.checked;
      return;
    }
    input.closest('[data-task]').querySelector('[data-action="submit"]').disabled = checked.size !== subjects.length;
  }
  if (input.matches('[name="cents"]') && input.form?.dataset.action === 'award-bonus') {
    input.form.querySelector('[type="submit"]').textContent = 'Przyznaj ' + Number(input.value) / 100 + ' zł';
  }
});
app.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.target);
  if (event.target.dataset.action === 'create') createMission(data);
  else if (event.target.dataset.action === 'create-bonus') saveBonus(data);
  else if (event.target.dataset.action === 'award-bonus' && bonusAmounts.includes(Number(data.get('cents')))) settleBonus(Number(data.get('cents')));
  else update(event.target, event.target.dataset.action, data);
});
app.addEventListener('input', event => {
  const input = event.target;
  if (input.matches('[data-action="change"] input[name="start"], [data-action="return"] textarea[name="feedback"]')) {
    input.setCustomValidity('');
  }
});
document.querySelector('#reset').addEventListener('click', () => {
  if (!confirm('Przywrócić początkowe zadania i saldo?')) return;
  try {
    if (!persist({ ...defaultState(), role: state.role, activeProfile: state.role, theme: state.theme }, 'Nie udało się przywrócić demonstracji.')) return;
    document.querySelector('.screen-menu').open = false;
    screen = 'start';
    screenTask = null;
    editingRevision = null;
    activeBonus = null;
    folder = null;
    render('Przywrócono dane demonstracyjne.');
  } catch {
    announce('Przeglądarka nie pozwoliła wyczyścić zapisu.', true);
  }
});
window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key === null) {
    const loaded = loadState();
    state = loaded.value;
    render(loaded.recovered ? 'Przywrócono dane demonstracyjne.' : '');
  }
});
const loaded = loadState();
state = loaded.value;
render(loaded.recovered ? 'Przywrócono dane demonstracyjne.' : '');

// Remove the previous test round only after a round-three state is available on disk.
if (testMode) {
  try {
    const previousKey = key + '-state-v2';
    if (localStorage.getItem(previousKey) !== null &&
        ((!loaded.recovered && localStorage.getItem(storageKey) !== null) ||
          writeLocal(storageKey, JSON.stringify(state), 'Nie udało się zapisać stanu nowej rundy.', false))) {
      localStorage.removeItem(previousKey);
    }
  } catch {
    // The test can still start from the demonstration state if storage is unavailable.
  }
}
