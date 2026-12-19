// Fetches the API and renders the page. Plain DOM, no framework; every data string goes in via textContent.

// ---------- DOM helpers ----------
const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';

function build(node, props, children) {
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.setAttribute('class', value);
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}
const el = (tag, props = {}, ...children) => build(document.createElement(tag), props, children);
const svg = (tag, props = {}, ...children) => build(document.createElementNS(SVG_NS, tag), props, children);

// 16px line icons.
const ICONS = {
  search: 'M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM10.5 10.5 14 14',
  copy: 'M5.5 5.5V3a1 1 0 0 1 1-1H13a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-2.5M3 5.5h6.5a1 1 0 0 1 1 1V13a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1Z',
  download: 'M8 2.5v8m-3.5-3.5L8 10.5 11.5 7M2.5 13.5h11',
  sun: 'M8 10.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8 1.5V3M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1',
  moon: 'M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7Z',
  chevron: 'm4.5 6 3.5 3.5L11.5 6',
  check: 'm3.5 8.5 3 3 6-7',
  calendar: 'M2.5 4.5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-8ZM2.5 7h11M5.5 2v3M10.5 2v3',
  layers: 'M2.5 3.5h11v3.5h-11zM2.5 9h11v3.5h-11zM5 5.25h.01M5 10.75h.01',
  terminal: 'M2.5 3.5h11v9h-11zM5 6.5l2 1.5-2 1.5M8.5 10h2.5',
  chart: 'M2.5 13.5h11M4.5 11V8M8 11V4.5M11.5 11V7',
  arrow: 'M3 8h10M9 4l4 4-4 4',
  reset: 'M2.5 8a5.5 5.5 0 1 0 1.6-3.9M2.5 2.5v3h3',
  alert: 'M8 2.2 14.5 13.5h-13L8 2.2ZM8 6.5v3M8 11.5h.01',
  checkCircle: 'M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM5.5 8.2l1.8 1.8 3.4-3.9',
  clock: 'M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM8 4.5V8l2.5 1.5',
  gauge: 'M2.5 11a5.5 5.5 0 1 1 11 0M8 11l2.5-3.5',
  traffic: 'M2.5 12.5 6 8l3 2.5 4.5-6M10.5 4.5h3v3',
  table: 'M2.5 3.5h11v9h-11zM2.5 6.5h11M2.5 9.5h11M6.5 3.5v9',
  command:
    'M6 6V4.5A1.5 1.5 0 1 0 4.5 6H6Zm0 0h4M6 6v4m4-4V4.5A1.5 1.5 0 1 1 11.5 6H10Zm0 0v4m0 0h1.5a1.5 1.5 0 1 1-1.5 1.5V10Zm0 0H6m0 0v1.5A1.5 1.5 0 1 1 4.5 10H6Z',
};
const icon = (name, size = 16) =>
  svg(
    'svg',
    { class: 'icon', width: size, height: size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
    svg('path', { d: ICONS[name] }),
  );

// ---------- formatting ----------
const compactFormat = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const dayFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const longDayFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const asDate = (day) => new Date(`${day}T00:00:00Z`);
const fmtDay = (day) => dayFormat.format(asDate(day));
const fmtLongDay = (day) => longDayFormat.format(asDate(day));
const isNum = (x) => x !== null && x !== undefined;
const fmtPct = (x, digits = 2) => (isNum(x) ? `${(x * 100).toFixed(digits)}%` : '—');
const fmtCompact = (n) => (isNum(n) ? compactFormat.format(n) : '—');
const fmtMs = (n) => (isNum(n) ? `${Math.round(n).toLocaleString('en-US')} ms` : '—');
const fmtUsd = (n) => (isNum(n) ? `$${compactFormat.format(n)}` : '—');
const fmtUsdFull = (n) => (isNum(n) ? `$${Math.round(n).toLocaleString('en-US')}` : '—');
/** Same rounding as the server's brief, so "≈ 32K" reads the same everywhere. */
const fmtApprox = (n) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(Math.round(n));
const decimalsOf = (n) => (String(+n.toPrecision(6)).split('.')[1] ?? '').length;
const addDays = (day, n) => new Date(asDate(day).getTime() + n * 86_400_000).toISOString().slice(0, 10);
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

/** The metrics the chart and sparklines can show. upIsBad colors the deltas (null = neutral). */
const METRICS = {
  errorRate: {
    label: 'Error rate',
    icon: 'alert',
    needs: ['requests', 'errors'],
    format: (v) => fmtPct(v),
    axis: (v, step) => `${(v * 100).toFixed(decimalsOf(step * 100))}%`,
    note: 'Total errors ÷ total requests each day.',
  },
  requests: {
    label: 'Requests',
    icon: 'traffic',
    needs: ['requests'],
    format: fmtCompact,
    axis: (v) => fmtCompact(v),
    note: 'Requests per day.',
  },
  latencyMs: {
    label: 'p95 latency',
    icon: 'gauge',
    needs: ['latencyMs'],
    format: fmtMs,
    axis: (v) => `${v} ms`,
    note: 'Each service reports a daily p95; across services it is averaged, weighted by requests, so read it per service where you can.',
  },
  cost: {
    label: 'Cost',
    icon: 'chart',
    needs: ['cost'],
    format: fmtUsd,
    axis: (v) => fmtUsd(v),
    note: 'Spend per day (cost_usd).',
  },
};
const REASON_ICONS = { errorRate: 'alert', latencyMs: 'gauge', traffic: 'traffic', data: 'clock' };

const STATUS = {
  worse: { mark: '▲', label: 'Worse' },
  watch: { mark: '◆', label: 'Watch' },
  ok: { mark: '●', label: 'OK' },
  insufficient: { mark: '○', label: 'Not enough data' },
};
const statusPill = (status) =>
  el('span', { class: `pill pill-${status}` }, el('span', { class: 'pill-mark', 'aria-hidden': 'true', text: STATUS[status].mark }), STATUS[status].label);

const RANGE_PRESETS = [
  { value: 'all', label: 'All data', days: null },
  { value: '21', label: 'Last 21 days', days: 21 },
  { value: '14', label: 'Last 14 days', days: 14 },
];

// ---------- state ----------
const state = { service: 'all', from: '', to: '', q: '', metric: 'errorRate' };
let meta = null; // /api/services
let quality = null; // /api/data-quality
let summary = null; // /api/summary for the current filters
let overview = null; // /api/summary for the current range across all services (feeds the service menu)
let timeseries = null;
let requestId = 0;
let rangeDropdown;
let serviceDropdown;

function readUrl() {
  const params = new URLSearchParams(location.search);
  state.service = params.get('service') || 'all';
  state.from = params.get('from') || '';
  state.to = params.get('to') || '';
  state.q = params.get('q') || '';
  state.metric = params.get('metric') || 'errorRate';
}

function filterQuery({ withService = true } = {}) {
  const query = new URLSearchParams();
  if (withService && state.service !== 'all') query.set('service', state.service);
  if (state.from) query.set('from', state.from);
  if (state.to) query.set('to', state.to);
  return query;
}

function writeUrl() {
  const params = filterQuery();
  if (state.q) params.set('q', state.q);
  if (state.metric !== 'errorRate') params.set('metric', state.metric);
  const query = params.toString();
  history.replaceState(null, '', query ? `?${query}` : location.pathname);
}

const availableMetrics = () => Object.keys(METRICS).filter((key) => METRICS[key].needs.every((f) => meta.fields.includes(f)));

async function getJson(url) {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `${res.status} ${res.statusText}`);
  return body;
}

// ---------- small UI pieces: toast, clipboard, theme ----------
let toastTimer;
function showToast(text) {
  const node = $('toast');
  node.textContent = text;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 2400);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = el('textarea', { style: 'position:fixed;opacity:0' });
    area.value = text;
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

/** Shows the brief for this view and copies it. If the browser blocks the clipboard, the text is selected for ⌘C. */
async function copyBrief() {
  let text;
  try {
    const res = await fetch(`/api/brief?${filterQuery()}`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    text = await res.text();
  } catch (error) {
    showToast(`Couldn't build the brief: ${error.message}`);
    return;
  }
  const dialog = $('brief-dialog');
  $('brief-text').textContent = text;
  if (!dialog.open) dialog.showModal();
  await copyBriefText();
}

async function copyBriefText() {
  const text = $('brief-text').textContent;
  const button = $('brief-copy');
  const ok = await copyText(text);
  button.classList.toggle('copied', ok);
  button.replaceChildren(icon(ok ? 'check' : 'copy'), ok ? 'Copied' : 'Copy');
  $('brief-note').textContent = ok
    ? 'Copied to your clipboard. Paste it into chat or your standup doc.'
    : `Your browser blocked the clipboard. The text is selected: press ${isMac ? '⌘C' : 'Ctrl+C'} to copy it.`;
  if (!ok) {
    const range = document.createRange();
    range.selectNodeContents($('brief-text'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  }
}

const prefersDark = matchMedia('(prefers-color-scheme: dark)');
const effectiveTheme = () => document.documentElement.dataset.theme || (prefersDark.matches ? 'dark' : 'light');
function toggleTheme() {
  const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('theme', next);
  } catch {}
  renderThemeButton();
}
function renderThemeButton() {
  const dark = effectiveTheme() === 'dark';
  const button = $('theme-toggle');
  button.replaceChildren(icon(dark ? 'sun' : 'moon'));
  button.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  button.title = button.getAttribute('aria-label');
}

// ---------- dropdown (a button that opens a listbox panel) ----------
/**
 * items(query) -> [{ value, label, sub?, lead?, meta?, selected }]
 * Keyboard: ↑ ↓ to move, Enter to choose, Esc to close. Typing filters when `searchable`.
 */
function createDropdown(root, { label, leadIcon, valueLabel, items, onSelect, searchable = false, searchPlaceholder, footer }) {
  const value = el('span', { class: 'dd-value' });
  const trigger = el(
    'button',
    { type: 'button', class: 'dd-trigger', 'aria-haspopup': 'listbox', 'aria-expanded': 'false' },
    icon(leadIcon),
    el('span', { class: 'dd-label', text: label }),
    value,
    icon('chevron'),
  );
  const panel = el('div', { class: 'dd-panel', hidden: true });
  root.append(trigger, panel);

  let query = '';
  let active = 0;
  let current = [];
  let list;
  let search;
  const listId = `${root.id}-list`;

  const isOpen = () => !panel.hidden;
  function open() {
    query = '';
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    render();
    active = Math.max(0, current.findIndex((item) => item.selected));
    renderList();
    (search ?? list).focus();
  }
  function close({ focusTrigger = false } = {}) {
    if (!isOpen()) return;
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (focusTrigger) trigger.focus();
  }
  function choose(item) {
    close({ focusTrigger: true });
    onSelect(item.value);
  }
  function onKeys(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!current.length) return;
      active = (active + (event.key === 'ArrowDown' ? 1 : -1) + current.length) % current.length;
      renderList();
    } else if (event.key === 'Enter' && current[active]) {
      event.preventDefault();
      choose(current[active]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close({ focusTrigger: true });
    }
  }
  function render() {
    search = searchable
      ? el('input', {
          class: 'dd-search',
          placeholder: searchPlaceholder,
          'aria-controls': listId,
          oninput: (event) => {
            query = event.target.value.trim().toLowerCase();
            active = 0;
            renderList();
          },
          onkeydown: onKeys,
        })
      : null;
    list = el('ul', { class: 'dd-list', role: 'listbox', id: listId, tabindex: '-1', 'aria-label': label, onkeydown: onKeys });
    panel.replaceChildren(...[search, list, footer ? footer(close) : null].filter(Boolean));
    renderList();
  }
  function renderList() {
    current = items(query);
    list.replaceChildren(
      ...(current.length
        ? current.map((item, i) =>
            el(
              'li',
              {
                role: 'option',
                id: `${listId}-${i}`,
                class: `dd-option${i === active ? ' active' : ''}`,
                'aria-selected': String(Boolean(item.selected)),
                onclick: () => choose(item),
                onmousemove: () => {
                  if (active !== i) {
                    active = i;
                    renderList();
                  }
                },
              },
              el('span', { class: 'dd-check' }, item.selected ? icon('check') : null),
              item.lead ?? el('span'),
              el('span', { class: 'dd-text' }, el('span', { text: item.label }), item.sub ? el('span', { class: 'dd-sub', text: item.sub }) : null),
              item.meta ? el('span', { class: 'dd-meta' }, item.meta) : el('span'),
            ),
          )
        : [el('li', { class: 'dd-empty', text: 'No matches' })]),
    );
    list.setAttribute('aria-activedescendant', current.length ? `${listId}-${active}` : '');
    list.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
  }

  trigger.addEventListener('click', () => (isOpen() ? close() : open()));
  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && !isOpen()) {
      event.preventDefault();
      open();
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (isOpen() && !root.contains(event.target)) close();
  });

  return {
    update() {
      value.replaceChildren(...[valueLabel()].flat());
      if (isOpen()) renderList();
    },
    open,
  };
}

// ---------- the two filter menus ----------
function presetFor() {
  if (!state.from && !state.to) return 'all';
  const preset = RANGE_PRESETS.find(
    (p) => p.days && state.from === addDays(meta.span.to, -(p.days - 1)) && (!state.to || state.to === meta.span.to),
  );
  return preset ? preset.value : 'custom';
}

function setRange(value) {
  const preset = RANGE_PRESETS.find((p) => p.value === value);
  if (!preset) return;
  state.from = preset.days ? addDays(meta.span.to, -(preset.days - 1)) : '';
  state.to = '';
  refresh();
}

function rangeLabel() {
  const preset = RANGE_PRESETS.find((p) => p.value === presetFor());
  if (preset) return preset.label;
  return `${fmtDay(state.from || meta.span.from)} – ${fmtDay(state.to || meta.span.to)}`;
}

function customRangeFooter(close) {
  const from = el('input', { type: 'date', min: meta.span.from, max: meta.span.to, 'aria-label': 'From' });
  const to = el('input', { type: 'date', min: meta.span.from, max: meta.span.to, 'aria-label': 'To' });
  from.value = state.from || meta.span.from;
  to.value = state.to || meta.span.to;
  const message = el('div', { class: 'hint', text: `Data covers ${fmtLongDay(meta.span.from)} – ${fmtLongDay(meta.span.to)}.` });
  const apply = el('button', {
    type: 'button',
    class: 'btn',
    text: 'Apply',
    onclick: () => {
      if (!from.value || !to.value || from.value > to.value) {
        message.className = 'error';
        message.textContent = 'Pick a start date on or before the end date.';
        return;
      }
      state.from = from.value === meta.span.from ? '' : from.value;
      state.to = to.value === meta.span.to ? '' : to.value;
      close({ focusTrigger: true });
      refresh();
    },
  });
  return el('div', { class: 'dd-footer' }, el('strong', { text: 'Custom range' }), el('div', { class: 'row' }, from, el('span', { class: 'muted', text: '→' }), to, apply), message);
}

function setupDropdowns() {
  rangeDropdown = createDropdown($('range-dd'), {
    label: 'Range',
    leadIcon: 'calendar',
    valueLabel: rangeLabel,
    items: () =>
      RANGE_PRESETS.map((p) => ({
        value: p.value,
        label: p.label,
        sub: `${fmtDay(p.days ? addDays(meta.span.to, -(p.days - 1)) : meta.span.from)} – ${fmtDay(meta.span.to)}`,
        selected: presetFor() === p.value,
      })),
    onSelect: setRange,
    footer: customRangeFooter,
  });

  serviceDropdown = createDropdown($('service-dd'), {
    label: 'Service',
    leadIcon: 'layers',
    searchable: true,
    searchPlaceholder: 'Find a service…',
    valueLabel: () => {
      if (state.service === 'all') return 'All services';
      const status = overview?.services.find((s) => s.service === state.service)?.status;
      return [status ? el('span', { class: `dot dot-${status}`, 'aria-hidden': 'true' }) : null, state.service];
    },
    items: (query) => {
      const rows = (overview?.services ?? meta.services.map((service) => ({ service, status: null }))).filter(
        (s) => !query || s.service.includes(query) || (s.region ?? '').includes(query),
      );
      const all = { value: 'all', label: 'All services', meta: `${meta.services.length}`, selected: state.service === 'all' };
      return [
        ...(!query || 'all services'.includes(query) ? [all] : []),
        ...rows.map((s) => ({
          value: s.service,
          label: s.service,
          sub: s.region,
          lead: s.status ? el('span', { class: `dot dot-${s.status}`, 'aria-hidden': 'true' }) : null,
          meta: s.status ? STATUS[s.status].label : null,
          selected: state.service === s.service,
        })),
      ];
    },
    onSelect: (value) => {
      state.service = value;
      refresh();
    },
  });
}

// ---------- command palette (⌘K / Ctrl+K) ----------
const palette = { items: [], active: 0, returnFocus: null };

function commands() {
  const list = [];
  for (const s of overview?.services ?? []) {
    list.push({
      group: 'Services',
      label: `Focus on ${s.service}`,
      keywords: `${s.service} ${s.region ?? ''} ${STATUS[s.status].label}`,
      lead: el('span', { class: `dot dot-${s.status}`, 'aria-hidden': 'true' }),
      hint: STATUS[s.status].label,
      run: () => focusService(s.service),
    });
  }
  list.push({ group: 'Services', label: 'Show all services', icon: 'layers', run: () => focusService('all') });
  for (const p of RANGE_PRESETS) list.push({ group: 'Date range', label: `Range: ${p.label}`, icon: 'calendar', run: () => setRange(p.value) });
  list.push({ group: 'Date range', label: 'Range: custom…', icon: 'calendar', run: () => rangeDropdown.open() });
  for (const key of availableMetrics()) {
    list.push({ group: 'Chart', label: `Chart ${METRICS[key].label.toLowerCase()}`, icon: METRICS[key].icon, run: () => setMetric(key) });
  }
  list.push(
    { group: 'Actions', label: 'Copy the morning brief', icon: 'copy', keywords: 'summary slack standup share', run: copyBrief },
    { group: 'Actions', label: 'Download this view as CSV', icon: 'download', keywords: 'export spreadsheet', run: () => location.assign(`/api/export.csv?${filterQuery()}`) },
    { group: 'Actions', label: `Switch to ${effectiveTheme() === 'dark' ? 'light' : 'dark'} theme`, icon: effectiveTheme() === 'dark' ? 'sun' : 'moon', run: toggleTheme },
    { group: 'Actions', label: 'Search services and issues', icon: 'search', hint: '/', run: () => $('search').focus() },
    { group: 'Actions', label: 'Jump to data checks', icon: 'table', run: () => $('quality').scrollIntoView({ behavior: 'smooth' }) },
    { group: 'Actions', label: 'Reset all filters', icon: 'reset', run: resetFilters },
  );
  const terminal = [
    ['npm start', 'Run the dashboard'],
    ['npm start -- --open', 'Run it and open the browser'],
    ['npm start -- --port 4000', 'Run it on another port'],
    ['npm run brief', 'Print the morning brief in the terminal'],
    ['npm run dev', 'Run with auto-restart on code changes'],
    ['npm test', 'Run the tests'],
  ];
  for (const [command, what] of terminal) {
    list.push({
      group: 'Terminal commands (copies to clipboard)',
      label: what,
      code: command,
      icon: 'terminal',
      keywords: `${command} cli run command`,
      run: async () => showToast((await copyText(command)) ? `Copied: ${command}` : "Couldn't reach the clipboard."),
    });
  }
  return list;
}

function openPalette() {
  palette.returnFocus = document.activeElement;
  $('palette').hidden = false;
  $('palette-input').value = '';
  palette.active = 0;
  renderPalette();
  $('palette-input').focus();
}
function closePalette() {
  if ($('palette').hidden) return;
  $('palette').hidden = true;
  palette.returnFocus?.focus?.();
}
function runPaletteItem(item) {
  closePalette();
  item.run();
}

function renderPalette() {
  const tokens = $('palette-input').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  palette.items = commands().filter((c) => {
    const haystack = `${c.label} ${c.code ?? ''} ${c.keywords ?? ''} ${c.group}`.toLowerCase();
    return tokens.every((t) => haystack.includes(t));
  });
  palette.active = Math.min(palette.active, Math.max(0, palette.items.length - 1));
  const nodes = [];
  let group = null;
  palette.items.forEach((item, i) => {
    if (item.group !== group) {
      group = item.group;
      nodes.push(el('li', { class: 'palette-group', role: 'presentation', text: group }));
    }
    nodes.push(
      el(
        'li',
        {
          role: 'option',
          id: `palette-${i}`,
          class: `palette-item${i === palette.active ? ' active' : ''}`,
          'aria-selected': String(i === palette.active),
          onclick: () => runPaletteItem(item),
          onmousemove: () => {
            if (palette.active !== i) {
              palette.active = i;
              renderPalette();
            }
          },
        },
        item.lead ?? icon(item.icon ?? 'arrow'),
        el('span', { text: item.label }),
        item.code || item.hint ? el('span', { class: 'hint' }, item.code ? el('code', { text: item.code }) : el('span', { text: item.hint })) : null,
      ),
    );
  });
  if (!nodes.length) nodes.push(el('li', { class: 'palette-group', text: 'No matching commands' }));
  $('palette-list').replaceChildren(...nodes);
  $('palette-input').setAttribute('aria-activedescendant', palette.items.length ? `palette-${palette.active}` : '');
  $('palette-list').querySelector('.active')?.scrollIntoView({ block: 'nearest' });
}

function setupPalette() {
  $('palette-icon').append(icon('search', 18));
  $('palette-kbd').textContent = isMac ? '⌘K' : 'Ctrl K';
  $('open-palette').prepend(icon('command'));
  $('open-palette').addEventListener('click', openPalette);
  $('palette-input').addEventListener('input', () => {
    palette.active = 0;
    renderPalette();
  });
  $('palette-input').addEventListener('keydown', (event) => {
    const count = palette.items.length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (count) palette.active = (palette.active + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
      renderPalette();
    } else if (event.key === 'Enter' && palette.items[palette.active]) {
      event.preventDefault();
      runPaletteItem(palette.items[palette.active]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closePalette();
    } else if (event.key === 'Tab') {
      event.preventDefault(); // keep focus inside the dialog
    }
  });
  $('palette').addEventListener('pointerdown', (event) => {
    if (event.target === $('palette')) closePalette();
  });
  document.addEventListener('keydown', (event) => {
    if ($('brief-dialog').open) return; // the brief dialog is modal; leave its keys alone
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || event.target.isContentEditable;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      $('palette').hidden ? openPalette() : closePalette();
    } else if (event.key === '/' && !typing && $('palette').hidden) {
      event.preventDefault();
      $('search').focus();
    }
  });
}

// ---------- controls ----------
function setMetric(key) {
  state.metric = key;
  writeUrl();
  renderTabs();
  renderChart();
  renderTable();
}

function resetFilters() {
  Object.assign(state, { service: 'all', from: '', to: '', q: '', metric: 'errorRate' });
  renderTabs();
  refresh();
}

function focusService(name) {
  state.service = name;
  refresh();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function setupControls() {
  setupDropdowns();
  setupPalette();
  $('search-icon').append(icon('search'));
  $('copy-brief').append(icon('copy'), el('span', { class: 'btn-text', text: 'Copy brief' }));
  $('export-csv').append(icon('download'), el('span', { class: 'btn-text', text: 'Export CSV' }));
  $('copy-brief').addEventListener('click', copyBrief);
  $('brief-copy').addEventListener('click', copyBriefText);
  $('brief-close').addEventListener('click', () => $('brief-dialog').close());
  $('brief-dialog').addEventListener('click', (event) => {
    if (event.target === $('brief-dialog')) $('brief-dialog').close(); // click on the backdrop
  });
  $('theme-toggle').addEventListener('click', toggleTheme);
  prefersDark.addEventListener('change', renderThemeButton);
  renderThemeButton();

  $('search').addEventListener('input', (event) => {
    state.q = event.target.value.trim();
    writeUrl();
    renderAttention();
    renderTable();
  });
  $('search').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') event.target.blur();
  });
  $('reset').addEventListener('click', resetFilters);

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => summary && (renderChart(), renderTiles()), 120);
  });
}

function syncControls() {
  $('search').value = state.q;
  rangeDropdown.update();
  serviceDropdown.update();
  $('export-csv').href = `/api/export.csv?${filterQuery()}`;
}

const banner = { error: null };
function renderBanner() {
  const node = $('banner');
  node.textContent = banner.error ? `Couldn't load data: ${banner.error}` : '';
  node.hidden = !banner.error;
}

// ---------- data loading ----------
async function refresh() {
  writeUrl();
  syncControls();
  const id = ++requestId;
  $('main').classList.add('is-loading'); // keep the previous render visible while loading
  try {
    const [nextSummary, nextSeries, nextOverview] = await Promise.all([
      getJson(`/api/summary?${filterQuery()}`),
      getJson(`/api/timeseries?${filterQuery()}`),
      state.service === 'all' ? null : getJson(`/api/summary?${filterQuery({ withService: false })}`),
    ]);
    if (id !== requestId) return; // a newer request has started; drop this stale answer
    summary = nextSummary;
    timeseries = nextSeries;
    overview = nextOverview ?? nextSummary;
    banner.error = null;
    render();
  } catch (error) {
    if (id === requestId) {
      banner.error = error.message;
      if (!summary) $('subtitle').textContent = 'Nothing to show yet: adjust the filters above.';
    }
  } finally {
    if (id === requestId) {
      $('main').classList.remove('is-loading');
      renderBanner();
      syncControls();
    }
  }
}

// ---------- rendering ----------
const scopeLabel = () => (state.service === 'all' ? 'all services' : state.service);
const matchesSearch = (item) => {
  if (!state.q) return true;
  const q = state.q.toLowerCase();
  return item.service.includes(q) || (item.region ?? '').includes(q) || item.reasons.some((r) => r.text.toLowerCase().includes(q));
};

function render() {
  renderSubtitle();
  renderTiles();
  renderAttention();
  renderTabs();
  renderChart();
  renderTable();
  renderFootnote();
}

function renderSubtitle() {
  const parts = [];
  if (summary.range) parts.push(`${fmtLongDay(summary.range.from)} – ${fmtLongDay(summary.range.to)}`);
  parts.push(state.service === 'all' ? `${meta.services.length} services` : state.service);
  if (summary.windows) {
    const { current, previous } = summary.windows;
    parts.push(`last ${summary.windows.size} days (${fmtDay(current.from)}–${fmtDay(current.to)}) vs the ${summary.windows.size} before (${fmtDay(previous.from)}–${fmtDay(previous.to)})`);
  }
  $('subtitle').textContent = parts.join(' · ');
}

/** Arrow + words; colored only when the change is big enough to matter (`notable`), so noise stays gray. */
function deltaText(direction, words, upIsBad, className = 'tile-delta', notable = true) {
  const arrow = direction > 0 ? '▲' : direction < 0 ? '▼' : '–';
  let tone = '';
  if (upIsBad !== null && direction !== 0 && notable) tone = direction > 0 === upIsBad ? 'delta-bad' : 'delta-good';
  return el('span', { class: `${className} ${tone}` }, el('span', { 'aria-hidden': 'true', text: `${arrow} ` }), words);
}
const directionOf = (change, flat = 0.005) => (change === null ? 0 : Math.abs(change) < flat ? 0 : Math.sign(change));

/** A stretchy sparkline for tiles: the whole range in gray, the last-N-days window in the accent. */
function tileSpark(points, key, band, label) {
  const values = points.map((p) => p[key]);
  const present = values.filter(isNum);
  if (present.length < 2) return null;
  const W = 200;
  const H = 36;
  const max = Math.max(...present) || 1;
  const x = (i) => (i / (points.length - 1)) * W;
  const y = (v) => H - 2 - (v / max) * (H - 4);
  const path = (from) => {
    let d = '';
    let pen = false;
    values.forEach((v, i) => {
      if (i < from || !isNum(v)) return void (pen = false);
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const bandStart = band ? Math.max(0, points.findIndex((p) => p.date >= band.from) - 1) : points.length;
  return el(
    'div',
    { class: 'tile-spark' },
    svg(
      'svg',
      { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': `${label} per day across the range` },
      svg('path', { d: path(0), fill: 'none', stroke: 'var(--series-muted)', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }),
      svg('path', { d: path(bandStart), fill: 'none', stroke: 'var(--series-1)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }),
    ),
  );
}

function tile({ hero = false, label, labelIcon, value, delta, sub, extra, spark }) {
  return el(
    'div',
    { class: `tile${hero ? ' hero' : ''}` },
    el('div', { class: 'tile-label' }, labelIcon ? icon(labelIcon, 14) : null, label),
    el('div', { class: 'tile-value' }, value),
    delta ? el('div', {}, delta) : null,
    sub ? el('div', { class: 'tile-sub', text: sub }) : null,
    extra ?? null,
    spark ?? null,
  );
}

function renderTiles() {
  const box = $('tiles');
  box.replaceChildren();
  if (!summary.totals) {
    box.append(tile({ label: 'Nothing to compare', value: '—', sub: 'Pick a range of at least 2 days with data.' }));
    return;
  }
  const { current, previous, change } = summary.totals;
  const days = summary.windows.size;
  const band = summary.windows.current;
  const excess = summary.impact?.excessErrors ?? 0;
  const impactLine =
    excess > 0
      ? el('div', { class: 'tile-impact' }, icon('alert', 14), `≈ ${fmtApprox(excess)} more failed requests than usual in the last ${days} days`)
      : null;

  if (state.service === 'all') {
    const worse = summary.services.filter((s) => s.status === 'worse').length;
    const watch = summary.services.filter((s) => s.status === 'watch').length;
    box.append(
      tile({
        hero: true,
        label: 'Services getting worse',
        labelIcon: 'alert',
        value: String(worse),
        sub: worse || watch ? `${watch} more to watch · ${summary.services.length} services in view` : `All ${summary.services.length} services within normal range`,
        extra: impactLine,
      }),
    );
  } else {
    const s = summary.services[0];
    box.append(tile({ hero: true, label: `${s.service} status`, labelIcon: 'layers', value: statusPill(s.status), sub: s.reasons[0]?.text ?? 'No change past the thresholds', extra: impactLine }));
  }

  if (current.errorRate !== null) {
    const points = change.errorRatePoints;
    const direction = directionOf(points, 0.00005);
    const words =
      direction === 0
        ? `Flat vs ${fmtPct(previous.errorRate)} the ${days} days before`
        : `${direction > 0 ? 'Up' : 'Down'} ${Math.abs(points * 100).toFixed(2)} pts from ${fmtPct(previous.errorRate)} the ${days} days before`;
    box.append(
      tile({
        label: `Error rate · last ${days} days`,
        labelIcon: 'alert',
        value: fmtPct(current.errorRate),
        delta: deltaText(direction, words, true, 'tile-delta', Math.abs(points) >= 0.0005),
        spark: tileSpark(timeseries.points, 'errorRate', band, 'Error rate'),
      }),
    );
  }

  // Third number: spend if the data has it (a budget decision), otherwise traffic (a capacity one).
  const useCost = current.cost !== null;
  const key = useCost ? 'cost' : 'requests';
  const format = useCost ? fmtUsdFull : fmtCompact;
  if (current[key] !== null) {
    const direction = directionOf(change[key]);
    const words =
      direction === 0
        ? `Flat vs ${format(previous[key])} the ${days} days before`
        : `${direction > 0 ? 'Up' : 'Down'} ${Math.abs(Math.round(change[key] * 100))}% from ${format(previous[key])} the ${days} days before`;
    box.append(
      tile({
        label: `${useCost ? 'Spend' : 'Requests'} · last ${days} days`,
        labelIcon: useCost ? 'chart' : 'traffic',
        value: format(current[key]),
        delta: deltaText(direction, words, null),
        sub: useCost && current.requests !== null ? `${fmtCompact(current.requests)} requests` : null,
        spark: tileSpark(timeseries.points, key, band, useCost ? 'Spend' : 'Requests'),
      }),
    );
  }
}

function renderAttention() {
  const list = $('attention');
  list.replaceChildren();
  if (!summary) return;
  const worse = summary.attention.filter((a) => a.status === 'worse').length;
  const watch = summary.attention.length - worse;
  $('attention-note').textContent = summary.totals
    ? `${worse} getting worse, ${watch} to watch, comparing the last ${summary.windows.size} days with the ${summary.windows.size} before.`
    : '';

  const items = summary.attention.filter(matchesSearch);
  if (!items.length) {
    const text = !summary.totals
      ? 'Not enough data in this range to compare.'
      : state.q && summary.attention.length
        ? `No flagged services match "${state.q}".`
        : 'All clear: every service in view is within its normal range compared with the week before.';
    list.append(el('li', { class: 'alert clear' }, icon('checkCircle', 18), el('span', { text })));
    return;
  }
  for (const item of items) {
    const impact = item.reasons.find((r) => r.impactText);
    list.append(
      el(
        'li',
        { class: `alert alert-${item.status}` },
        el(
          'div',
          { class: 'alert-head' },
          el('span', { class: 'alert-name', text: item.service }),
          item.region ? el('span', { class: 'muted', text: item.region }) : null,
          statusPill(item.status),
          el('span', { class: 'spacer' }),
          state.service === item.service
            ? null
            : el('button', { type: 'button', class: 'btn ghost', onclick: () => focusService(item.service) }, 'Focus', icon('arrow', 14)),
        ),
        el('ul', { class: 'alert-reasons' }, item.reasons.map((r) => el('li', {}, icon(REASON_ICONS[r.metric] ?? 'arrow', 14), el('span', { text: r.text })))),
        impact ? el('p', { class: 'alert-impact' }, icon('alert', 14), impact.impactText) : null,
      ),
    );
  }
}

function renderTabs() {
  const tabs = $('metric-tabs');
  tabs.replaceChildren();
  for (const key of availableMetrics()) {
    tabs.append(
      el('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': String(key === state.metric),
        text: METRICS[key].label,
        onclick: () => setMetric(key),
      }),
    );
  }
}

// ---------- the main chart ----------
function niceScale(maxValue, count = 4) {
  const top = maxValue > 0 ? maxValue : 1;
  const rough = top / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough);
  const steps = Math.ceil(top / step);
  return { max: steps * step, step, ticks: Array.from({ length: steps + 1 }, (_, i) => i * step) };
}

function renderChart() {
  const metric = METRICS[state.metric];
  $('chart-title').textContent = `Daily ${metric.label.toLowerCase()} · ${scopeLabel()}`;
  $('chart-note').textContent = `${metric.note} The shaded band is the last ${summary.windows?.size ?? 7} days; dashed lines mark when a problem started.`;
  const totalServices = state.service === 'all' ? summary.services.length : 1;
  const points = timeseries.points.map((p) => ({ date: p.date, value: p[state.metric], services: p.services, outlier: p.outlier }));
  // Mark the day each flagged problem started, for the metric on screen.
  const markers = summary.attention.flatMap((a) =>
    a.reasons.filter((r) => r.since && r.metric === state.metric).map((r) => ({ date: r.since, label: `${a.service} above normal since ${fmtDay(r.since)}` })),
  );
  drawLineChart($('chart-plot'), points, { metric, band: summary.windows?.current, bandDays: summary.windows?.size, totalServices, markers });
  renderChartTable(points, metric, totalServices);
}

function drawLineChart(container, points, { metric, band, bandDays, totalServices, markers = [] }) {
  container.replaceChildren();
  const tooltip = $('tooltip');
  tooltip.hidden = true;
  const values = points.map((p) => p.value).filter(isNum);
  if (!values.length) {
    container.append(el('p', { class: 'card-note', text: 'No data for this metric in this range.' }));
    return;
  }

  const width = Math.max(320, container.clientWidth || 800);
  const height = 270;
  const margin = { top: 22, right: 70, bottom: 28, left: 56 };
  const w = width - margin.left - margin.right;
  const h = height - margin.top - margin.bottom;
  const { max, step, ticks } = niceScale(Math.max(...values));
  const x = (i) => (points.length === 1 ? w / 2 : (i / (points.length - 1)) * w);
  const y = (v) => h - (v / max) * h;
  const half = points.length > 1 ? w / (points.length - 1) / 2 : w / 2;

  const root = svg('svg', {
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    tabindex: '0',
    'aria-label': `${metric.label} per day for ${scopeLabel()}, ${fmtDay(points[0].date)} to ${fmtDay(points.at(-1).date)}. Use the arrow keys to read each day, or open the table below.`,
  });
  const g = svg('g', { transform: `translate(${margin.left},${margin.top})` });
  root.append(g);

  // Band for the "last N days" comparison window, under everything else.
  if (band) {
    const first = points.findIndex((p) => p.date >= band.from);
    const last = points.findLastIndex((p) => p.date <= band.to);
    if (first !== -1 && last >= first) {
      const left = Math.max(0, x(first) - half);
      const right = Math.min(w, x(last) + half);
      g.append(svg('rect', { x: left, y: 0, width: right - left, height: h, fill: 'var(--band)', rx: 4 }));
      g.append(svg('text', { x: left + 6, y: -8, class: 'band-label', text: `Last ${bandDays} days` }));
    }
  }

  // Recessive hairline grid; the zero line is the baseline.
  for (const t of ticks) {
    g.append(
      svg('line', { x1: 0, x2: w, y1: y(t), y2: y(t), stroke: t === 0 ? 'var(--axis)' : 'var(--grid)', 'stroke-width': 1, 'shape-rendering': 'crispEdges' }),
      svg('text', { x: -8, y: y(t), 'text-anchor': 'end', 'dominant-baseline': 'middle', class: 'axis-text', text: metric.axis(t, step) }),
    );
  }
  const every = Math.max(1, Math.ceil(points.length / 7));
  points.forEach((p, i) => {
    if (i % every === 0) g.append(svg('text', { x: x(i), y: h + 18, 'text-anchor': 'middle', class: 'axis-text', text: fmtDay(p.date) }));
  });

  // "Since" markers: dashed reference lines in the secondary ink, named where they stand.
  markers.forEach((m, k) => {
    const i = points.findIndex((p) => p.date === m.date);
    if (i === -1) return;
    const leftSide = x(i) > 240;
    g.append(
      svg('line', { x1: x(i), x2: x(i), y1: 0, y2: h, stroke: 'var(--text-secondary)', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }),
      svg('text', { x: x(i) + (leftSide ? -6 : 6), y: 14 + k * 16, 'text-anchor': leftSide ? 'end' : 'start', class: 'marker-label', text: m.label }),
    );
  });

  // The line breaks at missing days instead of drawing through them, over a soft area wash.
  let d = '';
  let penDown = false;
  const isolated = [];
  const segments = [];
  points.forEach((p, i) => {
    if (!isNum(p.value)) {
      penDown = false;
      return;
    }
    if (!penDown) segments.push([]);
    segments.at(-1).push(i);
    d += `${penDown ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`;
    const prevMissing = i === 0 || !isNum(points[i - 1].value);
    const nextMissing = i === points.length - 1 || !isNum(points[i + 1].value);
    if (prevMissing && nextMissing) isolated.push(i);
    penDown = true;
  });
  for (const seg of segments) {
    if (seg.length < 2) continue;
    const area = `M${x(seg[0])},${h}` + seg.map((i) => `L${x(i).toFixed(1)},${y(points[i].value).toFixed(1)}`).join('') + `L${x(seg.at(-1))},${h}Z`;
    g.append(svg('path', { d: area, fill: 'var(--series-1)', 'fill-opacity': 0.08, stroke: 'none' }));
  }
  g.append(svg('path', { d, fill: 'none', stroke: 'var(--series-1)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  for (const i of isolated) g.append(svg('circle', { cx: x(i), cy: y(points[i].value), r: 3, fill: 'var(--series-1)' }));

  // End marker and its value: the one direct label.
  const lastIndex = points.findLastIndex((p) => isNum(p.value));
  g.append(
    svg('circle', { cx: x(lastIndex), cy: y(points[lastIndex].value), r: 4, fill: 'var(--series-1)', stroke: 'var(--surface-1)', 'stroke-width': 2 }),
    svg('text', { x: x(lastIndex) + 8, y: y(points[lastIndex].value), 'dominant-baseline': 'middle', fill: 'var(--text-primary)', 'font-size': 12, 'font-weight': 600, text: metric.format(points[lastIndex].value) }),
  );

  // Hover layer: a crosshair snaps to the nearest day; arrow keys do the same.
  const cross = svg('line', { y1: 0, y2: h, stroke: 'var(--axis)', 'stroke-width': 1, visibility: 'hidden' });
  const dot = svg('circle', { r: 4, fill: 'var(--series-1)', stroke: 'var(--surface-1)', 'stroke-width': 2, visibility: 'hidden' });
  const overlay = svg('rect', { x: -half, y: 0, width: w + 2 * half, height: h, fill: 'transparent' });
  g.append(cross, dot, overlay);

  let active = lastIndex;
  const show = (i) => {
    active = i;
    const p = points[i];
    cross.setAttribute('x1', x(i));
    cross.setAttribute('x2', x(i));
    cross.setAttribute('visibility', 'visible');
    if (!isNum(p.value)) dot.setAttribute('visibility', 'hidden');
    else {
      dot.setAttribute('cx', x(i));
      dot.setAttribute('cy', y(p.value));
      dot.setAttribute('visibility', 'visible');
    }
    const lines = [el('strong', { text: isNum(p.value) ? metric.format(p.value) : 'No data' }), el('div', {}, el('span', { class: 'key' }), `${metric.label} · ${fmtLongDay(p.date)}`)];
    if (totalServices > 1 && p.services < totalServices) lines.push(el('div', { class: 'muted', text: `${p.services} of ${totalServices} services reported` }));
    if (p.outlier) lines.push(el('div', { class: 'muted', text: 'Includes a one-day spike (kept, marked)' }));
    for (const m of markers) if (m.date === p.date) lines.push(el('div', { class: 'muted', text: m.label }));
    tooltip.replaceChildren(...lines);
    tooltip.hidden = false;
    const anchor = margin.left + x(i);
    const left = anchor + 12 + tooltip.offsetWidth > container.clientWidth ? anchor - 12 - tooltip.offsetWidth : anchor + 12;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${margin.top}px`;
  };
  const hide = () => {
    cross.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
    tooltip.hidden = true;
  };
  overlay.addEventListener('pointermove', (event) => {
    const bounds = root.getBoundingClientRect();
    const px = ((event.clientX - bounds.left) / bounds.width) * width - margin.left;
    show(Math.min(points.length - 1, Math.max(0, Math.round((px / w) * (points.length - 1)))));
  });
  overlay.addEventListener('pointerleave', hide);
  root.addEventListener('focus', () => show(active));
  root.addEventListener('blur', hide);
  root.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(Math.max(0, active - 1));
    else if (event.key === 'ArrowRight') show(Math.min(points.length - 1, active + 1));
    else return;
    event.preventDefault();
  });

  container.append(root);
}

function renderChartTable(points, metric, totalServices) {
  const rows = points.map((p) =>
    el(
      'tr',
      {},
      el('td', { text: fmtLongDay(p.date) }),
      el('td', { class: 'num', text: isNum(p.value) ? metric.format(p.value) : 'No data' }),
      totalServices > 1 ? el('td', { class: 'num', text: `${p.services} of ${totalServices}` }) : null,
    ),
  );
  $('chart-table').replaceChildren(
    el(
      'table',
      {},
      el('thead', {}, el('tr', {}, el('th', { text: 'Date' }), el('th', { class: 'num', text: metric.label }), totalServices > 1 ? el('th', { class: 'num', text: 'Services reporting' }) : null)),
      el('tbody', {}, rows),
    ),
  );
}

// ---------- the services table ----------
function sparkline(series, key, band, label) {
  const W = 120;
  const H = 28;
  const pad = 3;
  const values = series.map((p) => p[key]);
  const present = values.filter(isNum);
  if (present.length < 2) return el('span', { class: 'data-notes', text: '—' });
  // Zero-based, so a stable service draws a calm line and a real climb (search) stands out.
  const max = Math.max(...present) || 1;
  const x = (i) => pad + (i / (series.length - 1)) * (W - 2 * pad);
  const y = (v) => H - pad - (v / max) * (H - 2 * pad);
  const path = (from) => {
    let d = '';
    let penDown = false;
    values.forEach((v, i) => {
      if (i < from || !isNum(v)) {
        penDown = false;
        return;
      }
      d += `${penDown ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      penDown = true;
    });
    return d;
  };
  // Whole range in the de-emphasis gray, the last-N-days window in the accent.
  const bandStart = band ? Math.max(0, series.findIndex((p) => p.date >= band.from) - 1) : series.length;
  const last = values.findLastIndex(isNum);
  return svg(
    'svg',
    { class: 'spark', width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${label} over the range, from ${METRICS[key].format(present[0])} to ${METRICS[key].format(present.at(-1))}` },
    svg('path', { d: path(0), fill: 'none', stroke: 'var(--series-muted)', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }),
    svg('path', { d: path(bandStart), fill: 'none', stroke: 'var(--series-1)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
    svg('circle', { cx: x(last), cy: y(values[last]), r: 2.5, fill: 'var(--series-1)' }),
  );
}

function cellDelta(change, upIsBad, words, notableAt = 0.05) {
  if (change === null) return null;
  const direction = directionOf(change);
  return deltaText(direction, words(direction), upIsBad, 'cell-delta', Math.abs(change) >= notableAt);
}

function renderTable() {
  if (!summary) return;
  const body = $('services-body');
  body.replaceChildren();
  $('services-title').textContent = state.service === 'all' ? 'All services' : 'Service detail';
  $('trend-head').textContent = `Trend · ${METRICS[state.metric].label.toLowerCase()}`;
  const rows = summary.services.filter(matchesSearch);
  if (!rows.length) {
    body.append(el('tr', {}, el('td', { colspan: 7, class: 'data-notes', text: state.q ? `No services match "${state.q}".` : 'No data in this range.' })));
    return;
  }
  const relWords = (change) => (direction) => (direction === 0 ? 'flat' : `${Math.abs(Math.round(change * 100))}%`);

  for (const s of rows) {
    const notes = [];
    if (s.missingDays) notes.push(`${s.missingDays} day${s.missingDays > 1 ? 's' : ''} missing`);
    if (s.outlierDays) notes.push(`${s.outlierDays} spike day${s.outlierDays > 1 ? 's' : ''} kept`);
    body.append(
      el(
        'tr',
        { onclick: () => focusService(s.service), title: s.reasons.map((r) => r.text).join('\n') || undefined },
        el(
          'td',
          {},
          el('button', { type: 'button', class: 'service-button', text: s.service, 'aria-label': `Focus the page on ${s.service}` }),
          s.region ? el('span', { class: 'cell-delta', text: s.region }) : null,
        ),
        el('td', {}, statusPill(s.status)),
        el(
          'td',
          { class: 'num' },
          fmtPct(s.current.errorRate),
          cellDelta(s.change.errorRatePoints, true, (dir) => (dir === 0 ? 'flat' : `${Math.abs(s.change.errorRatePoints * 100).toFixed(2)} pts`), 0.0005),
        ),
        el('td', { class: 'num' }, fmtMs(s.current.latencyMs), cellDelta(s.change.latencyMs, true, relWords(s.change.latencyMs))),
        el('td', { class: 'num' }, fmtCompact(s.current.medianDailyRequests), cellDelta(s.change.medianDailyRequests, null, relWords(s.change.medianDailyRequests))),
        el('td', {}, sparkline(s.series, state.metric, summary.windows?.current, METRICS[state.metric].label)),
        el('td', { class: 'data-notes', text: notes.join(' · ') || '—' }),
      ),
    );
  }
}

// ---------- data checks and footnote ----------
function renderQuality() {
  const fixes = quality.issues.reduce((n, i) => n + i.count, 0);
  $('quality-summary').textContent = quality.issues.length
    ? `${quality.rowsIn} rows in the file, ${quality.rowsOut} used · ${fixes} fixes or flags across ${quality.issues.length} kinds of problem`
    : `${quality.rowsIn} rows in the file, no problems found`;
  $('quality-list').replaceChildren(
    ...quality.issues.map((issue) =>
      el(
        'li',
        {},
        el('span', { class: 'count', text: `${issue.count}×` }),
        el('div', {}, el('div', { text: issue.description }), issue.examples.length ? el('div', { class: 'examples', text: `e.g. ${issue.examples.join('; ')}` }) : null),
      ),
    ),
  );
}

function renderFootnote() {
  const t = summary.thresholds;
  $('footnote').textContent =
    `How the status works: a service is "Worse" when, over the last ${t.windowDays} days compared with the ${t.windowDays} before, ` +
    `its error rate rose by at least ${t.errorRate.relIncrease * 100}% and by at least ${t.errorRate.minAbsIncrease * 100} percentage points, ` +
    `its p95 latency rose by at least ${t.latency.relIncrease * 100}%, or its median daily requests fell by at least ${t.traffic.relDrop * 100}%. ` +
    `Half of any of these marks it "Watch". "Since" is the first day of the unbroken run above 1.25× the service's normal level; ` +
    `"more failed requests than usual" compares each day with the service's median error rate before the window. ` +
    `Error rate is total errors ÷ total requests. Missing values are left out, never counted as zero. Source: ${meta.source}.`;
}

// ---------- start ----------
async function init() {
  readUrl();
  try {
    [meta, quality] = await Promise.all([getJson('/api/services'), getJson('/api/data-quality')]);
  } catch (error) {
    banner.error = error.message;
    renderBanner();
    $('subtitle').textContent = 'The data could not be loaded.';
    return;
  }
  if (state.service !== 'all' && !meta.services.includes(state.service)) state.service = 'all';
  if (!availableMetrics().includes(state.metric)) state.metric = availableMetrics()[0] ?? 'requests';
  setupControls();
  renderTabs();
  renderQuality();
  await refresh();
}

init();
