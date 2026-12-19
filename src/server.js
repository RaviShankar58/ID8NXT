// Zero-dependency HTTP server: a small JSON API over the cleaned data, plus the static page.
// Data is read and cleaned once at startup; it is ~240 rows, so it lives in memory.
// Endpoints (all GET): /api/services, /api/summary, /api/timeseries, /api/data-quality,
// /api/brief (plain text) and /api/export.csv. All but services and data-quality take
// ?service=&from=&to= (dates as YYYY-MM-DD).
//
//   node src/server.js [--port 4000] [--open]     (see --help)
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildBrief } from './brief.js';
import { ROOT, loadDataset, validateFilters } from './dataset.js';
import { buildSummary, buildTimeseries, filterRecords } from './metrics.js';

export { loadDataset };
const PUBLIC_DIR = path.join(ROOT, 'public');

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

class HttpError extends Error {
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

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(payload);
}

async function sendStatic(res, pathname) {
  const relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const file = path.resolve(PUBLIC_DIR, relative);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) throw new HttpError(404, 'Not found'); // no ../ escapes
  let body;
  try {
    body = await readFile(file);
  } catch {
    throw new HttpError(404, 'Not found');
  }
  res.writeHead(200, { 'Content-Type': CONTENT_TYPES[path.extname(file)] ?? 'application/octet-stream' });
  res.end(body);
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

export function createServer(dataset) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed');
      const route = routes[url.pathname];
      if (route) {
        const result = route(dataset, url.searchParams);
        if (!(result instanceof RawBody)) return sendJson(res, 200, result);
        const headers = { 'Content-Type': result.contentType, 'Cache-Control': 'no-store' };
        if (result.filename) headers['Content-Disposition'] = `attachment; filename="${result.filename}"`;
        res.writeHead(200, headers);
        return res.end(result.body);
      }
      if (url.pathname.startsWith('/api/')) throw new HttpError(404, `No such endpoint: ${url.pathname}`);
      await sendStatic(res, url.pathname);
    } catch (error) {
      if (!(error instanceof HttpError)) console.error(error);
      const status = error instanceof HttpError ? error.status : 500;
      if (url.pathname.startsWith('/api/')) sendJson(res, status, { error: status === 500 ? 'Internal error' : error.message });
      else {
        res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(status === 404 ? 'Not found' : 'Error');
      }
    }
  });
}

const USAGE = `Usage: npm start [-- options]

  --port <n>   Port to listen on (default 3000, or $PORT)
  --open       Open the dashboard in your browser once it's ready
  --help       Show this help

Other commands:
  npm run dev     Same server, restarts when code changes
  npm run brief   Print the morning brief in the terminal (--service, --from, --to)
  npm test        Run the tests`;

/** Parses the server's command-line flags. Exported for tests. */
export function parseCliArgs(argv, env = process.env) {
  const { values } = parseArgs({
    args: argv,
    options: { port: { type: 'string', short: 'p' }, open: { type: 'boolean', short: 'o' }, help: { type: 'boolean', short: 'h' } },
  });
  const port = Number(values.port ?? env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`Invalid port: ${values.port ?? env.PORT}`);
  return { port, open: Boolean(values.open), help: Boolean(values.help) };
}

function openInBrowser(url) {
  const [command, args] =
    process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => console.log('(Could not open a browser; open the link above.)')).unref();
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  let options;
  try {
    options = parseCliArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`${error.message}\n\n${USAGE}`);
    process.exit(1);
  }
  if (options.help) {
    console.log(USAGE);
    process.exit(0);
  }
  const dataset = await loadDataset().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
  const server = createServer(dataset);
  server.on('error', (error) => {
    console.error(error.code === 'EADDRINUSE' ? `Port ${options.port} is busy. Try: npm start -- --port ${options.port + 1}` : error.message);
    process.exit(1);
  });
  server.listen(options.port, () => {
    const { rowsIn, rowsOut, issues } = dataset.report;
    const url = `http://localhost:${server.address().port}`;
    console.log(`Loaded ${dataset.source}: ${rowsIn} rows in, ${rowsOut} clean rows, ${dataset.services.length} services.`);
    for (const issue of issues) console.log(`  · ${issue.count} × ${issue.description}`);
    console.log(`\nDashboard: ${url}   (Ctrl+C to stop · npm start -- --help for options)`);
    if (options.open) openInBrowser(url);
  });
}
