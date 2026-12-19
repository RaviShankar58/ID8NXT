// Turns clean records into what the page shows: headline numbers, per-service status, daily series.
// Pure functions; every threshold lives in THRESHOLDS so the "getting worse" rule is easy to audit.

export const THRESHOLDS = {
  windowDays: 7, // compare the last 7 days with the 7 before
  minDaysPerWindow: 3, // fewer days than this in either window -> "not enough data"
  errorRate: { relIncrease: 0.25, minAbsIncrease: 0.001 }, // +25% AND at least +0.1 percentage points
  latency: { relIncrease: 0.2 }, // +20%
  traffic: { relDrop: 0.3 }, // median daily requests down 30% (median so a one-day spike can't fake a drop)
  watchFactor: 0.5, // half of any threshold -> "watch"
};

const SEVERITY_RANK = { worse: 3, watch: 2, ok: 1, insufficient: 0 };

// ---------- dates ----------
const DAY_MS = 86_400_000;
const toTime = (day) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day, n) => new Date(toTime(day) + n * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((toTime(to) - toTime(from)) / DAY_MS);
export function eachDay(from, to) {
  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

// ---------- formatting (for the plain-English reasons) ----------
const pct = (x) => `${(x * 100).toFixed(2)}%`;
const signedPct = (x) => `${x > 0 ? '+' : ''}${Math.round(x * 100)}%`;
export function compact(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e4) return `${Math.round(n / 1e3)}K`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Like Map.groupBy (Node 21+), written out so the project runs on Node 18. */
export function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

/**
 * How many more requests failed in the window than the service's usual error rate would predict.
 * "Usual" is the median daily error rate before the window. Turns "+221%" into a count of failures.
 */
export function excessErrors(series, windowFrom) {
  const before = series.filter((p) => p.date < windowFrom && p.errorRate !== null).map((p) => p.errorRate);
  const usualRate = median(before);
  if (usualRate === null || before.length < 3) return null;
  let excess = 0;
  for (const p of series) {
    if (p.date < windowFrom || p.errors === null || p.requests === null) continue;
    excess += p.errors - usualRate * p.requests;
  }
  return { excessErrors: Math.round(excess), usualRate };
}

function mostCommon(values) {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const relChange = (current, previous) =>
  current === null || previous === null || previous === 0 ? null : (current - previous) / previous;

const shortDay = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/**
 * When did it start? Walks back from the last day while the metric stays at least `factor` x its
 * baseline (the median of days up to `baselineUntil`). Returns the first day of that unbroken run,
 * or null if the run is shorter than 2 days. A day with no data doesn't break the run.
 */
export function onsetOf(points, key, baselineUntil, factor = 1.25) {
  const baseline = median(points.filter((p) => p.date <= baselineUntil && p[key] !== null).map((p) => p[key]));
  if (!baseline) return null;
  let start = null;
  let length = 0;
  for (let i = points.length - 1; i >= 0; i -= 1) {
    const value = points[i][key];
    if (value === null) continue;
    if (value < baseline * factor) break;
    start = points[i].date;
    length += 1;
  }
  return length >= 2 ? start : null;
}

// ---------- core aggregation ----------
export function filterRecords(records, { service, from, to } = {}) {
  return records.filter(
    (r) => (!service || r.service === service) && (!from || r.date >= from) && (!to || r.date <= to),
  );
}

/**
 * Aggregates any set of records (one service or many, one day or many).
 * Error rate is weighted (total errors / total requests), never an average of daily rates, and only
 * counts rows where both numbers are known, so a missing error count can't make a service look healthier.
 */
export function summarize(records) {
  let requests = 0, hasRequests = false;
  let errors = 0, requestsWithErrors = 0;
  let cost = 0, hasCost = false;
  let latencyWeighted = 0, latencyWeight = 0;
  const dailyRequests = new Map();

  for (const r of records) {
    if (r.requests !== null) {
      requests += r.requests;
      hasRequests = true;
      dailyRequests.set(r.date, (dailyRequests.get(r.date) ?? 0) + r.requests);
    }
    if (r.errors !== null && r.requests !== null) {
      errors += r.errors;
      requestsWithErrors += r.requests;
    }
    if (r.cost !== null) {
      cost += r.cost;
      hasCost = true;
    }
    if (r.latencyMs !== null) {
      const weight = r.requests || 1; // request-weighted, so a quiet day counts less than a busy one
      latencyWeighted += r.latencyMs * weight;
      latencyWeight += weight;
    }
  }

  return {
    days: new Set(records.map((r) => r.date)).size,
    requests: hasRequests ? requests : null,
    medianDailyRequests: median([...dailyRequests.values()]),
    errors: requestsWithErrors > 0 ? errors : null,
    errorRate: requestsWithErrors > 0 ? errors / requestsWithErrors : null,
    latencyMs: latencyWeight > 0 ? latencyWeighted / latencyWeight : null,
    cost: hasCost ? cost : null,
  };
}

export function compareSummaries(current, previous) {
  return {
    requests: relChange(current.requests, previous.requests),
    medianDailyRequests: relChange(current.medianDailyRequests, previous.medianDailyRequests),
    errorRate: relChange(current.errorRate, previous.errorRate),
    errorRatePoints:
      current.errorRate === null || previous.errorRate === null ? null : current.errorRate - previous.errorRate,
    latencyMs: relChange(current.latencyMs, previous.latencyMs),
    cost: relChange(current.cost, previous.cost),
  };
}

/** The last `windowDays` of the range vs the same length before it; shrinks for short ranges. */
export function comparisonWindows(from, to, windowDays = THRESHOLDS.windowDays) {
  const span = daysBetween(from, to) + 1;
  const size = Math.min(windowDays, Math.floor(span / 2));
  if (size < 1) return null;
  return {
    size,
    current: { from: addDays(to, -(size - 1)), to },
    previous: { from: addDays(to, -(2 * size - 1)), to: addDays(to, -size) },
  };
}

/**
 * Decides whether a service is getting worse. Returns { status, reasons: [{ metric, severity, text }] }.
 * status: worse | watch | ok | insufficient
 */
export function assessService(current, previous, t = THRESHOLDS) {
  if (current.days < t.minDaysPerWindow || previous.days < t.minDaysPerWindow) {
    return {
      status: 'insufficient',
      reasons: [{ metric: 'data', severity: 'insufficient', text: 'Not enough days of data to compare' }],
    };
  }
  const reasons = [];
  // `change` is the relative change, used to rank services by how much worse they got.
  const check = (metric, isWorse, isWatch, text, change) => {
    if (isWorse) reasons.push({ metric, severity: 'worse', text, change });
    else if (isWatch) reasons.push({ metric, severity: 'watch', text, change });
  };

  if (current.errorRate !== null && previous.errorRate !== null) {
    const points = current.errorRate - previous.errorRate;
    const rel = previous.errorRate > 0 ? points / previous.errorRate : points > 0 ? Infinity : 0;
    const { relIncrease, minAbsIncrease } = t.errorRate;
    const relText = Number.isFinite(rel) ? ` (${signedPct(rel)})` : '';
    check(
      'errorRate',
      rel >= relIncrease && points >= minAbsIncrease,
      rel >= relIncrease * t.watchFactor && points >= minAbsIncrease * t.watchFactor,
      `Error rate ${pct(previous.errorRate)} → ${pct(current.errorRate)}${relText}`,
      Number.isFinite(rel) ? rel : 10,
    );
  }

  const latencyRel = relChange(current.latencyMs, previous.latencyMs);
  if (latencyRel !== null) {
    check(
      'latencyMs',
      latencyRel >= t.latency.relIncrease,
      latencyRel >= t.latency.relIncrease * t.watchFactor,
      `p95 latency ${Math.round(previous.latencyMs)} → ${Math.round(current.latencyMs).toLocaleString('en-US')} ms (${signedPct(latencyRel)})`,
      latencyRel,
    );
  }

  const trafficRel = relChange(current.medianDailyRequests, previous.medianDailyRequests);
  if (trafficRel !== null) {
    check(
      'traffic',
      trafficRel <= -t.traffic.relDrop,
      trafficRel <= -t.traffic.relDrop * t.watchFactor,
      `Traffic ${compact(previous.medianDailyRequests)} → ${compact(current.medianDailyRequests)} requests/day (${signedPct(trafficRel)})`,
      trafficRel,
    );
  }

  reasons.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || Math.abs(b.change) - Math.abs(a.change));
  const status = reasons.some((r) => r.severity === 'worse') ? 'worse' : reasons.length ? 'watch' : 'ok';
  return { status, reasons };
}

/** One point per day in the range, with null metrics on days with no data (gaps stay visible). */
export function buildTimeseries(records, filters = {}) {
  const scoped = filterRecords(records, filters);
  if (!scoped.length) return { range: null, points: [] };
  const from = filters.from ?? scoped[0].date;
  const to = filters.to ?? scoped.at(-1).date;
  const byDay = groupBy(scoped, (r) => r.date);
  const points = eachDay(from, to).map((date) => {
    const rows = byDay.get(date) ?? [];
    const s = summarize(rows);
    return {
      date,
      services: rows.length,
      requests: s.requests,
      errors: s.errors,
      errorRate: s.errorRate,
      latencyMs: s.latencyMs,
      cost: s.cost,
      outlier: rows.some((r) => r.outliers.length > 0),
    };
  });
  return { range: { from, to }, points };
}

/**
 * Everything the page needs for one filter selection: headline totals, the comparison windows,
 * and one row per service with its status, reasons and daily series. Worst services come first.
 */
export function buildSummary(records, filters = {}, t = THRESHOLDS) {
  const scoped = filterRecords(records, filters);
  if (!scoped.length) {
    return { range: null, windows: null, totals: null, services: [], attention: [], impact: { excessErrors: 0 }, thresholds: t };
  }

  const range = { from: filters.from ?? scoped[0].date, to: filters.to ?? scoped.at(-1).date };
  // Comparison windows end at the last day that actually has data, not at an empty future "to".
  const windows = comparisonWindows(range.from, scoped.at(-1).date, t.windowDays);
  const inWindow = (w) => (r) => r.date >= w.from && r.date <= w.to;
  const rangeDays = daysBetween(range.from, range.to) + 1;

  const totals = windows
    ? (() => {
        const current = summarize(scoped.filter(inWindow(windows.current)));
        const previous = summarize(scoped.filter(inWindow(windows.previous)));
        return { current, previous, change: compareSummaries(current, previous) };
      })()
    : null;

  const services = [...groupBy(scoped, (r) => r.service)].map(([service, rows]) => {
    const current = windows ? summarize(rows.filter(inWindow(windows.current))) : summarize([]);
    const previous = windows ? summarize(rows.filter(inWindow(windows.previous))) : summarize([]);
    const series = buildTimeseries(rows, range).points;
    const assessment = windows
      ? assessService(current, previous, t)
      : { status: 'insufficient', reasons: [{ metric: 'data', severity: 'insufficient', text: 'Range too short to compare' }] };
    // For a rising error rate or latency, say since when: that's the question the lead asks next.
    for (const reason of assessment.reasons) {
      if (reason.severity === 'insufficient' || !['errorRate', 'latencyMs'].includes(reason.metric)) continue;
      const since = onsetOf(series, reason.metric, addDays(windows.current.from, -1));
      if (since) {
        reason.since = since;
        reason.text += ` · above normal every day since ${shortDay.format(new Date(`${since}T00:00:00Z`))}`;
      }
      // Size of the problem in plain numbers: failed requests beyond what's usual for this service.
      if (reason.metric === 'errorRate') {
        const impact = excessErrors(series, windows.current.from);
        if (impact && impact.excessErrors > 0) {
          reason.impact = impact;
          reason.impactText = `≈ ${compact(impact.excessErrors)} more failed requests than usual in the last ${windows.size} days`;
        }
      }
    }
    return {
      service,
      region: mostCommon(rows.map((r) => r.region).filter(Boolean)),
      ...assessment,
      current,
      previous,
      change: compareSummaries(current, previous),
      missingDays: rangeDays - new Set(rows.map((r) => r.date)).size,
      outlierDays: rows.filter((r) => r.outliers.length > 0).length,
      series,
    };
  });

  const worstChange = (s) => Math.max(0, ...s.reasons.map((r) => Math.abs(r.change ?? 0)));
  services.sort(
    (a, b) =>
      SEVERITY_RANK[b.status] - SEVERITY_RANK[a.status] || worstChange(b) - worstChange(a) || a.service.localeCompare(b.service),
  );

  const attention = services
    .filter((s) => s.status === 'worse' || s.status === 'watch')
    .map(({ service, region, status, reasons }) => ({ service, region, status, reasons }));
  const excess = attention.flatMap((a) => a.reasons).reduce((n, r) => n + (r.impact?.excessErrors ?? 0), 0);

  return {
    range,
    windows,
    totals,
    services,
    attention,
    impact: { excessErrors: excess },
    thresholds: t,
  };
}
