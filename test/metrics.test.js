import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  THRESHOLDS,
  addDays,
  assessService,
  buildSummary,
  buildTimeseries,
  comparisonWindows,
  excessErrors,
  groupBy,
  onsetOf,
  summarize,
} from '../src/metrics.js';

const rec = (date, overrides = {}) => ({
  date,
  service: 'auth',
  requests: 1000,
  errors: 10,
  latencyMs: 100,
  cost: 5,
  outliers: [],
  ...overrides,
});

/** 14 days for one service; `late(i)` overrides fields for the last 7 days. */
function twoWeeks(service, late = () => ({})) {
  return Array.from({ length: 14 }, (_, i) =>
    rec(addDays('2026-12-01', i), { service, ...(i >= 7 ? late(i) : {}) }),
  );
}

test('error rate is weighted by requests, not an average of daily rates', () => {
  const s = summarize([rec('2026-12-01', { requests: 100, errors: 50 }), rec('2026-12-02', { requests: 9900, errors: 0 })]);
  assert.equal(s.errorRate, 50 / 10000); // 0.5%, where the naive mean of daily rates would say 25%
});

test('a missing error count does not make a service look healthier', () => {
  const s = summarize([rec('2026-12-01', { requests: 1000, errors: 100 }), rec('2026-12-02', { requests: 1000, errors: null })]);
  assert.equal(s.errorRate, 0.1); // the 1000 requests with unknown errors are left out of the denominator
});

test('comparison windows are the last 7 days and the 7 before, shrinking for short ranges', () => {
  assert.deepEqual(comparisonWindows('2026-11-19', '2026-12-18'), {
    size: 7,
    current: { from: '2026-12-12', to: '2026-12-18' },
    previous: { from: '2026-12-05', to: '2026-12-11' },
  });
  assert.equal(comparisonWindows('2026-12-01', '2026-12-06').size, 3);
  assert.equal(comparisonWindows('2026-12-01', '2026-12-01'), null);
});

test('flags a rising error rate, but not a tiny one on a near-zero base', () => {
  const rising = buildSummary(twoWeeks('search', () => ({ errors: 20 }))); // 1% -> 2%
  assert.equal(rising.services[0].status, 'worse');
  assert.match(rising.services[0].reasons[0].text, /Error rate 1\.00% → 2\.00% \(\+100%\)/);

  const tiny = buildSummary(twoWeeks('search', () => ({ requests: 100000, errors: 2 })).map((r, i) => (i < 7 ? { ...r, requests: 100000, errors: 1 } : r)));
  assert.equal(tiny.services[0].status, 'ok'); // 0.001% -> 0.002% is +100% but only +0.001 points
});

test('flags a latency regression and a traffic drop', () => {
  const slow = buildSummary(twoWeeks('checkout', () => ({ latencyMs: 130 })));
  assert.equal(slow.services[0].status, 'worse');
  assert.equal(slow.services[0].reasons[0].metric, 'latencyMs');

  const quiet = buildSummary(twoWeeks('notifications', () => ({ requests: 600, errors: 6 })));
  assert.equal(quiet.services[0].status, 'worse');
  assert.equal(quiet.services[0].reasons[0].metric, 'traffic');
});

test('uses "watch" for changes past half the threshold', () => {
  const s = buildSummary(twoWeeks('auth', () => ({ latencyMs: 112 }))); // +12%: above 10%, below 20%
  assert.equal(s.services[0].status, 'watch');
});

test('a one-day traffic spike in the previous week does not fake a drop', () => {
  const records = twoWeeks('analytics').map((r, i) => (i === 3 ? { ...r, requests: 10000, errors: 100 } : r));
  assert.equal(buildSummary(records).services[0].status, 'ok');
});

test('needs at least a few days in each window before judging', () => {
  const records = twoWeeks('auth').filter((_, i) => i < 2 || i >= 7);
  const s = buildSummary(records);
  assert.equal(s.services[0].status, 'insufficient');
});

test('filters by service and date range, and sorts the worst service first', () => {
  const records = [...twoWeeks('auth'), ...twoWeeks('search', () => ({ errors: 30 }))];
  const all = buildSummary(records);
  assert.deepEqual(all.services.map((s) => s.service), ['search', 'auth']);
  assert.deepEqual(all.attention.map((a) => a.service), ['search']);

  const one = buildSummary(records, { service: 'auth' });
  assert.deepEqual(one.services.map((s) => s.service), ['auth']);
  assert.equal(one.totals.current.requests, 7000);

  const ranged = buildSummary(records, { from: '2026-12-01', to: '2026-12-07' });
  assert.equal(ranged.services.every((s) => s.status === 'ok'), true); // the bad week is outside the range
});

test('returns an empty summary instead of failing when nothing matches', () => {
  const s = buildSummary([rec('2026-12-01')], { from: '2027-01-01' });
  assert.equal(s.totals, null);
  assert.deepEqual(s.services, []);
});

test('timeseries keeps days with no data as explicit gaps', () => {
  const { points } = buildTimeseries([rec('2026-12-01'), rec('2026-12-03')]);
  assert.equal(points.length, 3);
  assert.equal(points[1].date, '2026-12-02');
  assert.equal(points[1].requests, null);
  assert.equal(points[1].services, 0);
});

test('says since when a flagged metric has been above normal', () => {
  const points = Array.from({ length: 10 }, (_, i) => ({ date: addDays('2026-12-01', i), errorRate: i >= 6 ? 0.03 : 0.01 }));
  assert.equal(onsetOf(points, 'errorRate', '2026-12-05'), '2026-12-07');
  points[8].errorRate = null; // a missing day does not break the run
  assert.equal(onsetOf(points, 'errorRate', '2026-12-05'), '2026-12-07');
  points[9].errorRate = 0.01; // back to normal on the last day: no ongoing run
  assert.equal(onsetOf(points, 'errorRate', '2026-12-05'), null);

  const summary = buildSummary(twoWeeks('search', () => ({ errors: 30 })));
  assert.equal(summary.services[0].reasons[0].since, '2026-12-08');
  assert.match(summary.services[0].reasons[0].text, /since Dec 8/);
});

test('estimates how many more requests failed than the service usually loses', () => {
  // Usual error rate 1%; in the window, 3 days of 1,000 requests at 3% -> 3 x (30 - 10) = 60 extra failures.
  const series = Array.from({ length: 10 }, (_, i) => ({
    date: addDays('2026-12-01', i),
    requests: 1000,
    errors: i >= 7 ? 30 : 10,
    errorRate: i >= 7 ? 0.03 : 0.01,
  }));
  assert.deepEqual(excessErrors(series, '2026-12-08'), { excessErrors: 60, usualRate: 0.01 });
  assert.equal(excessErrors(series.slice(6), '2026-12-08'), null); // too little history to know "usual"

  const summary = buildSummary(twoWeeks('search', () => ({ errors: 30 })));
  assert.equal(summary.impact.excessErrors, 7 * (30 - 10));
  assert.match(summary.attention[0].reasons.find((r) => r.metric === 'errorRate').impactText, /≈ 140 more failed requests/);
});

test('groupBy keeps first-seen order (stand-in for Map.groupBy on Node 18)', () => {
  const groups = groupBy([{ k: 'b' }, { k: 'a' }, { k: 'b' }], (x) => x.k);
  assert.deepEqual([...groups.keys()], ['b', 'a']);
  assert.equal(groups.get('b').length, 2);
});

test('thresholds are exported so the rule can be read in one place', () => {
  assert.equal(THRESHOLDS.windowDays, 7);
  assert.ok(THRESHOLDS.errorRate.relIncrease > 0);
});
