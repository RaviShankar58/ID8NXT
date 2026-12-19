// The JSON API, independent of how it is hosted. handleApi() turns a URL into { status, headers, body };
// src/server.js (local Node server) and netlify/functions/api.mjs (Netlify) both call it.
// Endpoints (all GET): /api/services, /api/summary, /api/timeseries, /api/data-quality,
// /api/brief (plain text) and /api/export.csv. All but services and data-quality take
// ?service=&from=&to= (dates as YYYY-MM-DD).
import { buildBrief } from './brief.js';
import { validateFilters } from './dataset.js';
import { buildSummary, buildTimeseries, filterRecords } from './metrics.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Validates ?service=&from=&to=. Bad input is a 400 with a readable message, never a crash. */
export function parseFilters(dataset, params) {
  try {
    return validateFilters(dataset, Object.fromEntries(params));
  } catch (error) {
    throw new HttpError(400, error.message);
  }
}

/** A non-JSON response from a route: plain text or a file download. */
class RawBody {
  constructor(body, contentType, filename) {
    Object.assign(this, { body, contentType, filename });
  }
}

const CSV_COLUMNS = [
  ['date', (r) => r.date],
  ['service', (r) => r.service],
  ['region', (r) => r.region],
  ['requests', (r) => r.requests],
  ['errors', (r) => r.errors],
  ['error_rate', (r) => (r.errors === null || !r.requests ? null : +(r.errors / r.requests).toFixed(6))],
  ['p95_ms', (r) => r.latencyMs],
  ['cost_usd', (r) => r.cost],
  ['flags', (r) => r.outliers.map((key) => `${key}-spike`).join(' ')],
];

/** The cleaned rows as CSV. Empty cells are values we treated as missing, never zeros. */
export function recordsToCsv(records) {
  const cell = (value) => {
    if (value === null || value === undefined) return '';
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = CSV_COLUMNS.map(([name]) => name).join(',');
  return [header, ...records.map((r) => CSV_COLUMNS.map(([, get]) => cell(get(r))).join(','))].join('\n') + '\n';
}

const routes = {
  '/api/services': (dataset) => ({
    services: dataset.services,
    fields: dataset.fields,
    span: dataset.span,
    source: dataset.source,
  }),
  '/api/summary': (dataset, params) => buildSummary(dataset.records, parseFilters(dataset, params)),
  '/api/timeseries': (dataset, params) => buildTimeseries(dataset.records, parseFilters(dataset, params)),
  '/api/data-quality': (dataset) => ({ source: dataset.source, ...dataset.report }),
  '/api/brief': (dataset, params) => {
    const filters = parseFilters(dataset, params);
    return new RawBody(buildBrief(buildSummary(dataset.records, filters), dataset, filters), 'text/plain; charset=utf-8');
  },
  '/api/export.csv': (dataset, params) => {
    const filters = parseFilters(dataset, params);
    const name = ['service-usage-clean', filters.service, filters.from, filters.to].filter(Boolean).join('_');
    return new RawBody(recordsToCsv(filterRecords(dataset.records, filters)), 'text/csv; charset=utf-8', `${name}.csv`);
  },
};

export const jsonResponse = (status, body) => ({
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body),
});

/** Answers one /api/ request. Never throws: errors become JSON { error } with a 4xx/5xx status. */
export function handleApi(dataset, url, method = 'GET') {
  try {
    if (method !== 'GET' && method !== 'HEAD') throw new HttpError(405, 'Method not allowed');
    const route = routes[url.pathname];
    if (!route) throw new HttpError(404, `No such endpoint: ${url.pathname}`);
    const result = route(dataset, url.searchParams);
    if (!(result instanceof RawBody)) return jsonResponse(200, result);
    const headers = { 'Content-Type': result.contentType, 'Cache-Control': 'no-store' };
    if (result.filename) headers['Content-Disposition'] = `attachment; filename="${result.filename}"`;
    return { status: 200, headers, body: result.body };
  } catch (error) {
    if (!(error instanceof HttpError)) console.error(error);
    const status = error instanceof HttpError ? error.status : 500;
    return jsonResponse(status, { error: status === 500 ? 'Internal error' : error.message });
  }
}
