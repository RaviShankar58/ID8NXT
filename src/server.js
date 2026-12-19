// Zero-dependency HTTP server for running locally: the JSON API (src/api.js) plus the static page.
// Data is read and cleaned once at startup; it is ~240 rows, so it lives in memory.
// On Netlify the same API runs as a function instead (netlify/functions/api.mjs).
//
//   node src/server.js [--port 4000] [--open]     (see --help)
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { HttpError, handleApi } from './api.js';
import { ROOT, loadDataset } from './dataset.js';

export { loadDataset };
export { parseFilters, recordsToCsv } from './api.js';
const PUBLIC_DIR = path.join(ROOT, 'public');

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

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

export function createServer(dataset) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      const { status, headers, body } = handleApi(dataset, url, req.method);
      res.writeHead(status, headers);
      return res.end(body);
    }
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed');
      await sendStatic(res, url.pathname);
    } catch (error) {
      if (!(error instanceof HttpError)) console.error(error);
      const status = error instanceof HttpError ? error.status : 500;
      res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(status === 404 ? 'Not found' : 'Error');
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
