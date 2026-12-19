// Turns raw service-usage rows into clean daily records, plus a report of every fix made.
// Pure: no I/O, and the input is never mutated. Each rule here is described in README "Data issues".

/** Canonical field -> accepted spellings in the raw data (compared case-insensitively). */
export const FIELD_ALIASES = {
  date: ['date', 'day', 'timestamp', 'ts', 'time'],
  service: ['service', 'service_name', 'servicename', 'name'],
  requests: ['requests', 'request_count', 'requestcount', 'calls', 'count'],
  errors: ['errors', 'error_count', 'errorcount', 'failures', 'failed_requests'],
  latencyMs: ['p95_ms', 'p95ms', 'latency_ms', 'latencyms', 'p95_latency_ms', 'p95latencyms', 'avg_latency_ms', 'latency'],
  cost: ['cost_usd', 'costusd', 'cost', 'spend'],
};

export const METRIC_KEYS = ['requests', 'errors', 'latencyMs', 'cost'];

/** Metrics checked for extreme values. Error spikes are left alone: they are usually real incidents. */
const OUTLIER_KEYS = ['requests', 'latencyMs'];
const OUTLIER_FACTOR = 5; // value >= 5x or <= 1/5 of the same service's nearby days
const OUTLIER_NEIGHBOUR_DAYS = 3; // "nearby" = up to 3 days either side
const MAX_DAYS_FROM_MEDIAN = 31; // the brief promises ~30 days; anything far outside is a typo

const ISSUE_TEXT = {
  'row-dropped-not-object': 'Rows dropped: not a record',
  'row-dropped-no-service': 'Rows dropped: no service name',
  'row-dropped-bad-date': 'Rows dropped: date could not be read',
  'row-dropped-out-of-range': 'Rows dropped: date far outside the 30-day window',
  'name-normalized': 'Service names normalized (case, spaces or separators differed)',
  'date-normalized': 'Dates converted to YYYY-MM-DD from another format',
  'number-coerced': 'Numbers stored as text converted to numbers',
  'value-missing': 'Metric values missing (left empty, not counted as zero)',
  'value-invalid': 'Metric values invalid (negative or not a number), treated as missing',
  'errors-exceed-requests': 'Rows with more errors than requests (error count ignored)',
  'duplicate-dropped': 'Exact duplicate rows dropped',
  'duplicate-conflict': "Conflicting rows for the same service and day (kept the one that matches the service's usual volume)",
  'missing-day': 'Service-days with no data (left as gaps, not zero-filled)',
  outlier: `One-day spikes kept but marked (≥${OUTLIER_FACTOR}× or ≤1/${OUTLIER_FACTOR} of nearby days)`,
  'unexpected-service-count': 'Service count differs from the 8 the brief describes',
};

function createIssueLog() {
  const issues = new Map();
  return {
    add(code, example) {
      let entry = issues.get(code);
      if (!entry) {
        entry = { code, description: ISSUE_TEXT[code] ?? code, count: 0, examples: [] };
        issues.set(code, entry);
      }
      entry.count += 1;
      if (example !== undefined && entry.examples.length < 5) entry.examples.push(example);
    },
    list: () => [...issues.values()],
  };
}

/** Accepts an array of rows, { records|data|usage|rows|items: [...] }, or { serviceName: [...rows] }. */
export function extractRows(raw) {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    for (const key of ['records', 'data', 'usage', 'rows', 'items']) {
      if (Array.isArray(raw[key])) return raw[key];
    }
    const entries = Object.entries(raw);
    if (entries.length && entries.every(([, value]) => Array.isArray(value))) {
      return entries.flatMap(([service, rows]) =>
        rows.map((row) => (row && typeof row === 'object' ? { service, ...row } : row)),
      );
    }
  }
  throw new Error('Unrecognised data shape: expected an array of usage rows');
}

const lowerKeys = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k.toLowerCase(), v]));
const findAlias = (fields, canonical) => FIELD_ALIASES[canonical].find((alias) => alias in fields);

/** "Auth Service", " auth_service " and "AUTH-SERVICE" all become "auth-service". */
export function normalizeService(value) {
  if (typeof value !== 'string') return null;
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || null;
}

/** Returns { value, status } where status is ok | coerced | missing | invalid. Negative counts are invalid. */
export function parseNumber(value) {
  if (value === null || value === undefined) return { value: null, status: 'missing' };
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? { value, status: 'ok' } : { value: null, status: 'invalid' };
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '' || /^(null|n\/?a|none|-)$/i.test(trimmed)) return { value: null, status: 'missing' };
    const cleaned = trimmed.replace(/[,_\s]/g, '').replace(/^\$/, '').replace(/ms$/i, '');
    if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
      const number = Number(cleaned);
      return number >= 0 ? { value: number, status: 'coerced' } : { value: null, status: 'invalid' };
    }
  }
  return { value: null, status: 'invalid' };
}

const pad = (n) => String(n).padStart(2, '0');
function ymd(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return valid ? `${year}-${pad(month)}-${pad(day)}` : null;
}

/**
 * Returns { day: 'YYYY-MM-DD' | null, status: ok | normalized | invalid }.
 * A timestamp keeps the calendar date as written (2026-12-01T23:00-05:00 -> 2026-12-01), so a
 * daily row is never shifted onto a neighbouring day by a timezone conversion.
 */
export function parseDay(value) {
  const invalid = { day: null, status: 'invalid' };
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value < 1e12 ? value * 1000 : value; // epoch seconds or milliseconds
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? invalid : { day: date.toISOString().slice(0, 10), status: 'normalized' };
  }
  if (typeof value !== 'string') return invalid;
  const text = value.trim();
  let match;
  if ((match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/))) {
    const day = ymd(+match[1], +match[2], +match[3]);
    return day ? { day, status: 'ok' } : invalid;
  }
  if ((match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/))) {
    const day = ymd(+match[1], +match[2], +match[3]);
    return day ? { day, status: 'normalized' } : invalid;
  }
  if ((match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) {
    const day = ymd(+match[3], +match[1], +match[2]); // US month/day/year
    return day ? { day, status: 'normalized' } : invalid;
  }
  const parsed = Date.parse(text);
  if (Number.isNaN(parsed)) return invalid;
  const date = new Date(parsed);
  return { day: ymd(date.getFullYear(), date.getMonth() + 1, date.getDate()), status: 'normalized' };
}

const DAY_MS = 86_400_000;
const dayNumber = (day) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;
const dayFromNumber = (n) => new Date(n * DAY_MS).toISOString().slice(0, 10);

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const sameMetrics = (a, b) => METRIC_KEYS.every((key) => a[key] === b[key]);

/**
 * Cleans raw usage data.
 * @returns {{ records, services, fields, span, report }}
 *   records: [{ date, service, region, requests, errors, latencyMs, cost, outliers: string[] }] sorted by date, service
 */
export function cleanUsage(raw, { expectedServiceCount = 8 } = {}) {
  const log = createIssueLog();
  const rows = extractRows(raw);

  // Which metrics exist anywhere in the file? A metric the file never has is not "missing" on every row.
  const fieldsPresent = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const fields = lowerKeys(row);
    for (const key of METRIC_KEYS) if (findAlias(fields, key)) fieldsPresent.add(key);
  }

  const groups = new Map(); // `${service}|${day}` -> every candidate row for that service-day
  rows.forEach((row, index) => {
    const where = `row ${index + 1}`;
    if (!row || typeof row !== 'object' || Array.isArray(row)) return log.add('row-dropped-not-object', where);
    const fields = lowerKeys(row);

    const serviceAlias = findAlias(fields, 'service');
    const rawService = serviceAlias ? fields[serviceAlias] : undefined;
    const service = normalizeService(rawService);
    if (!service) return log.add('row-dropped-no-service', where);
    if (service !== rawService) log.add('name-normalized', `${where}: "${rawService}" → "${service}"`);

    const dateAlias = findAlias(fields, 'date');
    const rawDate = dateAlias ? fields[dateAlias] : undefined;
    const { day, status: dateStatus } = parseDay(rawDate);
    if (!day) return log.add('row-dropped-bad-date', `${where} (${service}): ${JSON.stringify(rawDate ?? null)}`);
    if (dateStatus === 'normalized') log.add('date-normalized', `${JSON.stringify(rawDate)} → ${day}`);

    const record = { date: day, service, region: typeof fields.region === 'string' ? fields.region.trim() : null };
    for (const key of METRIC_KEYS) {
      const alias = findAlias(fields, key);
      if (!alias) {
        record[key] = null;
        if (fieldsPresent.has(key)) log.add('value-missing', `${service} ${day}: ${key} (field absent)`);
        continue;
      }
      const { value, status } = parseNumber(fields[alias]);
      if (status === 'coerced') log.add('number-coerced', `${service} ${day}: ${key} ${JSON.stringify(fields[alias])}`);
      if (status === 'missing') log.add('value-missing', `${service} ${day}: ${alias} is empty`);
      if (status === 'invalid') log.add('value-invalid', `${service} ${day}: ${alias} ${JSON.stringify(fields[alias])}`);
      record[key] = value;
    }

    if (record.errors !== null && record.requests !== null && record.errors > record.requests) {
      log.add('errors-exceed-requests', `${service} ${day}: ${record.errors} errors / ${record.requests} requests`);
      record.errors = null;
    }

    const key = `${service}|${day}`;
    const candidates = groups.get(key) ?? [];
    if (candidates.some((c) => sameMetrics(c, record))) return log.add('duplicate-dropped', `${service} ${day}`);
    candidates.push({ ...record, where });
    groups.set(key, candidates);
  });

  // Conflicting rows for one service-day: keep the one that looks like that service's normal day
  // (closest to its median request volume). "Keep the later row" would let a mislabelled row win.
  const typicalRequests = new Map();
  for (const candidates of groups.values()) {
    if (candidates.length !== 1 || candidates[0].requests === null) continue;
    const { service, requests } = candidates[0];
    typicalRequests.set(service, [...(typicalRequests.get(service) ?? []), requests]);
  }
  for (const [service, values] of typicalRequests) typicalRequests.set(service, median(values));
  const distance = (record) => {
    const typical = typicalRequests.get(record.service);
    return record.requests > 0 && typical > 0 ? Math.abs(Math.log(record.requests / typical)) : Infinity;
  };

  const droppedConflicts = [];
  let records = [];
  for (const candidates of groups.values()) {
    let kept = candidates[0];
    for (const candidate of candidates.slice(1)) if (distance(candidate) < distance(kept)) kept = candidate;
    for (const candidate of candidates) if (candidate !== kept) droppedConflicts.push({ dropped: candidate, kept });
    const { where, ...record } = kept;
    records.push(record);
  }

  // Drop rows dated far from the bulk of the data (e.g. a 2062 typo), which would otherwise
  // stretch the date span and invent hundreds of "missing" days.
  if (records.length) {
    const center = median(records.map((r) => dayNumber(r.date)));
    records = records.filter((r) => {
      const keep = Math.abs(dayNumber(r.date) - center) <= MAX_DAYS_FROM_MEDIAN;
      if (!keep) log.add('row-dropped-out-of-range', `${r.service} ${r.date}`);
      return keep;
    });
  }

  records.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));
  const services = [...new Set(records.map((r) => r.service))].sort();
  const span = records.length ? { from: records[0].date, to: records.at(-1).date } : null;

  // Gaps: every service should have one row per day in the span.
  const have = new Set(records.map((r) => `${r.service}|${r.date}`));
  if (span) {
    for (let n = dayNumber(span.from); n <= dayNumber(span.to); n += 1) {
      const day = dayFromNumber(n);
      for (const service of services) if (!have.has(`${service}|${day}`)) log.add('missing-day', `${service} ${day}`);
    }
  }

  // Report each dropped conflict, and say so when it looks like another service's missing day.
  // We point it out rather than reassign it: the guess is strong but it is still a guess.
  const fmt = (n) => (n === null ? 'n/a' : Math.round(n).toLocaleString('en-US'));
  for (const { dropped, kept } of droppedConflicts) {
    const lookalike = services.find((other) => {
      const typical = typicalRequests.get(other);
      return (
        other !== dropped.service &&
        !have.has(`${other}|${dropped.date}`) &&
        typical > 0 &&
        Math.abs(Math.log(dropped.requests / typical)) < Math.log(1.25)
      );
    });
    const hint = lookalike ? `; it matches ${lookalike}, which has no row that day (not reassigned)` : '';
    log.add(
      'duplicate-conflict',
      `${dropped.service} ${dropped.date}: kept ${fmt(kept.requests)} requests (typical ${fmt(typicalRequests.get(kept.service))}), dropped ${dropped.where} with ${fmt(dropped.requests)}${hint}`,
    );
  }

  // Spikes: compare each day with the same service's nearby days, so a sustained change (a real
  // degradation) is not called an outlier but a one-day jump is. Marked, never removed.
  for (const service of services) {
    const own = records.filter((r) => r.service === service);
    own.forEach((r, i) => {
      r.outliers = [];
      for (const key of OUTLIER_KEYS) {
        if (r[key] === null) continue;
        const nearby = own
          .filter((o, j) => j !== i && Math.abs(dayNumber(o.date) - dayNumber(r.date)) <= OUTLIER_NEIGHBOUR_DAYS)
          .map((o) => o[key])
          .filter((v) => v !== null);
        const mid = median(nearby);
        if (!mid || nearby.length < 2) continue;
        if (r[key] >= mid * OUTLIER_FACTOR || r[key] <= mid / OUTLIER_FACTOR) {
          r.outliers.push(key);
          log.add('outlier', `${service} ${r.date}: ${key} ${fmt(r[key])} (nearby days ~${fmt(mid)})`);
        }
      }
    });
  }

  if (expectedServiceCount && services.length !== expectedServiceCount) {
    log.add('unexpected-service-count', `found ${services.length}: ${services.join(', ')}`);
  }

  return {
    records,
    services,
    fields: METRIC_KEYS.filter((key) => fieldsPresent.has(key)),
    span,
    report: { rowsIn: rows.length, rowsOut: records.length, issues: log.list() },
  };
}
