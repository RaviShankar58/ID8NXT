import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanUsage, extractRows, normalizeService, parseDay, parseNumber } from '../src/clean.js';

const row = (overrides = {}) => ({
  date: '2026-12-01',
  service: 'auth',
  requests: 1000,
  errors: 10,
  latency_ms: 100,
  cost_usd: 5,
  ...overrides,
});
const issue = (result, code) => result.report.issues.find((i) => i.code === code)?.count ?? 0;
const clean = (rows) => cleanUsage(rows, { expectedServiceCount: 0 });

test('normalizes service names that differ only by case, spaces or separators', () => {
  for (const variant of ['User Profile', ' user_profile ', 'USER-PROFILE', 'user--profile']) {
    assert.equal(normalizeService(variant), 'user-profile');
  }
  const result = clean([row({ service: 'Auth ' }), row({ service: 'auth', date: '2026-12-02' })]);
  assert.deepEqual(result.services, ['auth']);
  assert.equal(issue(result, 'name-normalized'), 1);
});

test('converts numbers stored as text, and treats negatives and junk as missing (never zero)', () => {
  assert.deepEqual(parseNumber('12,345'), { value: 12345, status: 'coerced' });
  assert.deepEqual(parseNumber(' 250ms '), { value: 250, status: 'coerced' });
  assert.deepEqual(parseNumber(-3), { value: null, status: 'invalid' });
  assert.deepEqual(parseNumber('lots'), { value: null, status: 'invalid' });
  assert.deepEqual(parseNumber(null), { value: null, status: 'missing' });
  assert.deepEqual(parseNumber('N/A'), { value: null, status: 'missing' });
  assert.deepEqual(parseNumber(Number.NaN), { value: null, status: 'invalid' });

  const result = clean([row({ requests: '1,000' }), row({ date: '2026-12-02', errors: -5 })]);
  assert.equal(result.records[0].requests, 1000);
  assert.equal(result.records[1].errors, null);
  assert.equal(issue(result, 'number-coerced'), 1);
  assert.equal(issue(result, 'value-invalid'), 1);
});

test('reads several date formats without shifting the calendar day', () => {
  assert.deepEqual(parseDay('2026-12-01'), { day: '2026-12-01', status: 'ok' });
  assert.equal(parseDay('2026/12/01').day, '2026-12-01');
  assert.equal(parseDay('12/01/2026').day, '2026-12-01');
  assert.equal(parseDay('2026-12-01T23:30:00-05:00').day, '2026-12-01'); // not moved to Dec 2 by UTC
  assert.equal(parseDay('2026-13-45').day, null);
  assert.equal(parseDay('').day, null);
  assert.equal(parseDay(undefined).day, null);
});

test('drops rows whose date cannot be read, and rows far outside the window', () => {
  const result = clean([row(), row({ date: '2026-12-02' }), row({ date: 'yesterday-ish' }), row({ date: '2062-12-01' })]);
  assert.equal(result.records.length, 2);
  assert.equal(issue(result, 'row-dropped-bad-date'), 1);
  assert.equal(issue(result, 'row-dropped-out-of-range'), 1);
  assert.deepEqual(result.span, { from: '2026-12-01', to: '2026-12-02' });
});

test('drops exact duplicates', () => {
  const result = clean([row(), row(), row({ date: '2026-12-02' })]);
  assert.equal(result.records.length, 2);
  assert.equal(issue(result, 'duplicate-dropped'), 1);
});

test('when rows conflict, keeps the one that matches the service\'s usual volume, not just the later one', () => {
  // The real file's case: a "Payments-API" row on a day payments already has, whose numbers are 6x payments' usual.
  const days = ['01', '02', '03', '04'].map((d) => row({ service: 'payments', date: `2026-12-${d}`, requests: 1000 }));
  const impostor = row({ service: 'Payments', date: '2026-12-02', requests: 6100, errors: 5 });
  const result = clean([...days, impostor]);
  assert.equal(result.records.length, 4);
  assert.equal(result.records.find((r) => r.date === '2026-12-02').requests, 1000);
  assert.equal(issue(result, 'duplicate-conflict'), 1);
});

test('says when a dropped conflicting row looks like another service\'s missing day', () => {
  const rows = [];
  for (const d of ['01', '02', '03', '04']) {
    rows.push(row({ service: 'payments', date: `2026-12-${d}`, requests: 1000 }));
    if (d !== '02') rows.push(row({ service: 'gateway', date: `2026-12-${d}`, requests: 6000 })); // gateway misses the 2nd
  }
  rows.push(row({ service: 'payments', date: '2026-12-02', requests: 6100 })); // gateway's row, mislabelled
  const result = clean(rows);
  const [example] = result.report.issues.find((i) => i.code === 'duplicate-conflict').examples;
  assert.match(example, /matches gateway, which has no row that day \(not reassigned\)/);
  assert.equal(issue(result, 'missing-day'), 1); // still a visible gap: we point it out, we don't guess it in
});

test('ignores the error count when there are more errors than requests', () => {
  const result = clean([row({ errors: 5000 })]);
  assert.equal(result.records[0].errors, null);
  assert.equal(result.records[0].requests, 1000);
  assert.equal(issue(result, 'errors-exceed-requests'), 1);
});

test('reports missing days as gaps instead of filling them in', () => {
  const result = clean([
    row({ date: '2026-12-01' }),
    row({ date: '2026-12-03' }),
    row({ service: 'search', date: '2026-12-01' }),
    row({ service: 'search', date: '2026-12-02' }),
    row({ service: 'search', date: '2026-12-03' }),
  ]);
  assert.equal(result.records.length, 5);
  assert.equal(issue(result, 'missing-day'), 1);
  assert.deepEqual(result.report.issues.find((i) => i.code === 'missing-day').examples, ['auth 2026-12-02']);
});

test('keeps one-day spikes but marks them as outliers', () => {
  const days = ['01', '02', '03', '04', '05'].map((d) => row({ date: `2026-12-${d}` }));
  days[2].requests = 50_000; // 50x the days around it
  const result = clean(days);
  assert.equal(result.records.length, 5);
  assert.deepEqual(result.records[2].outliers, ['requests']);
  assert.equal(result.records[2].requests, 50_000);
  assert.equal(issue(result, 'outlier'), 1);
});

test('does not call a sustained change an outlier (a real degradation is not a spike)', () => {
  const days = Array.from({ length: 10 }, (_, i) =>
    row({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, latency_ms: i < 5 ? 100 : 600 }),
  );
  assert.equal(issue(clean(days), 'outlier'), 0);
});

test('only reports a metric as missing when the file has that metric at all', () => {
  const result = clean([{ date: '2026-12-01', service: 'auth', requests: 10, errors: 1 }]);
  assert.deepEqual(result.fields, ['requests', 'errors']);
  assert.equal(issue(result, 'value-missing'), 0);
});

test('accepts the common wrapper shapes and alternative field names', () => {
  assert.equal(extractRows({ records: [row()] }).length, 1);
  assert.deepEqual(extractRows({ auth: [{ date: '2026-12-01', requests: 1 }] }), [
    { service: 'auth', date: '2026-12-01', requests: 1 },
  ]);
  assert.throws(() => extractRows('nope'), /Unrecognised data shape/);

  const result = clean([{ Day: '2026-12-01', Service_Name: 'auth', Request_Count: 7, Error_Count: 1, p95_ms: 42 }]);
  assert.equal(result.records[0].requests, 7);
  assert.equal(result.records[0].errors, 1);
  assert.equal(result.records[0].latencyMs, 42);
});

test('warns when the number of services is not what the brief describes', () => {
  const result = cleanUsage([row()], { expectedServiceCount: 8 });
  assert.equal(issue(result, 'unexpected-service-count'), 1);
});

test('does not mutate the raw input', () => {
  const raw = [row({ service: ' Auth ', requests: '1,000' })];
  const copy = structuredClone(raw);
  clean(raw);
  assert.deepEqual(raw, copy);
});

test('cleans a deliberately messy file end to end (test/fixtures/messy-usage.json)', () => {
  // 8 services x 30 days with one of each rough edge planted in it.
  const raw = JSON.parse(readFileSync(new URL('./fixtures/messy-usage.json', import.meta.url), 'utf8'));
  const result = cleanUsage(raw);
  assert.equal(result.services.length, 8);
  assert.equal(result.records.length, 238);
  const counts = Object.fromEntries(result.report.issues.map((i) => [i.code, i.count]));
  assert.deepEqual(counts, {
    'name-normalized': 8,
    'number-coerced': 2,
    'date-normalized': 3,
    'errors-exceed-requests': 1,
    'value-missing': 2,
    'value-invalid': 1,
    'duplicate-dropped': 1,
    'row-dropped-bad-date': 1,
    'missing-day': 2,
    'duplicate-conflict': 1,
    outlier: 1,
  });
});
