// Boots the real server on a random port against the real data file and checks the API contract,
// plus the conclusions the dashboard should reach from that data.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { buildBrief } from '../src/brief.js';
import { buildSummary } from '../src/metrics.js';
import { createServer, loadDataset, parseCliArgs, recordsToCsv } from '../src/server.js';

let server;
let base;
let dataset;

before(async () => {
  dataset = await loadDataset(fileURLToPath(new URL('../data/service-usage.json', import.meta.url)));
  server = createServer(dataset);
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const get = async (path) => {
  const res = await fetch(base + path);
  const type = res.headers.get('content-type') ?? '';
  return { status: res.status, body: type.includes('json') ? await res.json() : await res.text() };
};

test('GET /api/services lists the eight services once each', async () => {
  const { status, body } = await get('/api/services');
  assert.equal(status, 200);
  assert.equal(body.services.length, 8); // "Payments-API" did not become a ninth service
  assert.deepEqual(body.span, { from: '2026-10-01', to: '2026-10-30' });
  assert.deepEqual(body.fields, ['requests', 'errors', 'latencyMs', 'cost']);
});

test('GET /api/summary flags search, and only search, as getting worse', async () => {
  const { status, body } = await get('/api/summary');
  assert.equal(status, 200);
  assert.deepEqual(body.windows.current, { from: '2026-10-24', to: '2026-10-30' });
  assert.deepEqual(body.attention.map((a) => a.service), ['search']);
  const search = body.services[0];
  assert.equal(search.service, 'search');
  assert.deepEqual(search.reasons.map((r) => r.metric).sort(), ['errorRate', 'latencyMs']);
  assert.ok(search.reasons.every((r) => r.since === '2026-10-21'));
});

test('payments-api is not a false alarm: the mislabelled Oct 19 row was dropped', async () => {
  const { body } = await get('/api/summary?service=payments-api');
  const payments = body.services[0];
  assert.equal(payments.status, 'ok');
  const oct19 = payments.series.find((p) => p.date === '2026-10-19');
  assert.equal(oct19.requests, 95398); // not the 588,035 from the "Payments-API" row
});

test('a headline number matches a hand calculation from the raw file', async () => {
  // search, Oct 24-30: errors 2104+2725+5558+7811+5561+8486+9911 = 42,156
  // requests 153958+143164+243577+250641+259247+237156+276439 = 1,564,182 -> 2.695%
  const { body } = await get('/api/summary?service=search');
  assert.equal(body.totals.current.errors, 42156);
  assert.equal(body.totals.current.requests, 1564182);
  assert.equal(body.totals.current.errorRate.toFixed(5), (42156 / 1564182).toFixed(5));
});

test('bad filters get a 400 with a readable message', async () => {
  for (const query of ['?service=nope', '?from=yesterday', '?from=2026-10-10&to=2026-10-01']) {
    const { status, body } = await get(`/api/summary${query}`);
    assert.equal(status, 400, query);
    assert.equal(typeof body.error, 'string');
  }
});

test('GET /api/data-quality reports every fix made to the real file', async () => {
  const { status, body } = await get('/api/data-quality');
  assert.equal(status, 200);
  assert.equal(body.rowsIn, 241);
  assert.equal(body.rowsOut, 239);
  const codes = body.issues.map((i) => i.code).sort();
  assert.deepEqual(codes, ['duplicate-conflict', 'duplicate-dropped', 'missing-day', 'name-normalized', 'value-invalid', 'value-missing']);
});

test('serves the page, and refuses unknown endpoints and path escapes', async () => {
  const page = await get('/');
  assert.equal(page.status, 200);
  assert.match(page.body, /<title>/);
  assert.equal((await get('/api/nope')).status, 404);
  assert.equal((await get('/..%2Fpackage.json')).status, 404);
});

test('GET /api/brief is a paste-ready summary that leads with what is getting worse', async () => {
  const res = await fetch(`${base}/api/brief`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/plain/);
  const text = await res.text();
  assert.match(text, /1 getting worse · 0 to watch · 7 OK/);
  assert.match(text, /\[WORSE\] search \(ap-southeast-1\)/);
  assert.match(text, /since Oct 21/);
  assert.match(text, /≈ 32K more failed requests than usual/);
  assert.match(text, /Data: 241 rows in, 239 used/);
});

test('the brief says "all clear" when nothing is flagged', () => {
  const text = buildBrief(buildSummary(dataset.records, { service: 'ledger' }), dataset, { service: 'ledger' });
  assert.match(text, /All clear/);
  assert.doesNotMatch(text, /WORSE/);
});

test('GET /api/export.csv downloads the cleaned rows for the current filters', async () => {
  const res = await fetch(`${base}/api/export.csv?service=web-gateway`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/csv/);
  assert.match(res.headers.get('content-disposition'), /attachment; filename="service-usage-clean_web-gateway\.csv"/);
  const lines = (await res.text()).trim().split('\n');
  assert.equal(lines[0], 'date,service,region,requests,errors,error_rate,p95_ms,cost_usd,flags');
  assert.equal(lines.length, 1 + 29); // web-gateway has 29 days: Oct 19 is missing, not zero-filled
  assert.equal((await (await fetch(`${base}/api/export.csv`)).text()).trim().split('\n').length, 1 + 239);
  assert.equal((await fetch(`${base}/api/export.csv?from=bad`)).status, 400);
});

test('CSV leaves missing values empty and quotes awkward text', () => {
  const csv = recordsToCsv([
    { date: '2026-10-05', service: 'a,b', region: null, requests: 10, errors: null, latencyMs: null, cost: 1.5, outliers: ['requests'] },
  ]);
  assert.equal(csv.split('\n')[1], '2026-10-05,"a,b",,10,,,,1.5,requests-spike');
});

test('command-line flags: --port, --open, --help, and bad ports are rejected', () => {
  assert.deepEqual(parseCliArgs([], {}), { port: 3000, open: false, help: false });
  assert.deepEqual(parseCliArgs(['--port', '4000', '--open'], {}), { port: 4000, open: true, help: false });
  assert.equal(parseCliArgs([], { PORT: '5000' }).port, 5000);
  assert.equal(parseCliArgs(['-h'], {}).help, true);
  assert.throws(() => parseCliArgs(['--port', 'abc'], {}), /Invalid port/);
  assert.throws(() => parseCliArgs(['--nope'], {}));
});
