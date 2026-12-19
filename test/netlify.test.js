// The Netlify Function must answer exactly like the local server. Called here the way Netlify calls it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import api, { config } from '../netlify/functions/api.mjs';

const call = (pathAndQuery, method = 'GET') => api(new Request(`https://example.netlify.app${pathAndQuery}`, { method }));

test('netlify function serves the API on /api/* with the same answers as the server', async () => {
  assert.equal(config.path, '/api/*');

  const services = await call('/api/services');
  assert.equal(services.status, 200);
  assert.match(services.headers.get('content-type'), /application\/json/);
  assert.equal((await services.json()).services.length, 8);

  const summary = await (await call('/api/summary')).json();
  assert.deepEqual(summary.attention.map((a) => a.service), ['search']);

  const brief = await call('/api/brief?service=search');
  assert.match(brief.headers.get('content-type'), /text\/plain/);
  assert.match(await brief.text(), /\[WORSE\] search/);

  const csv = await call('/api/export.csv?service=web-gateway');
  assert.match(csv.headers.get('content-type'), /text\/csv/);
  assert.match(csv.headers.get('content-disposition'), /attachment; filename="service-usage-clean_web-gateway\.csv"/);
  assert.equal((await csv.text()).trim().split('\n').length, 1 + 29); // header + 29 days (Oct 19 is missing)
});

test('netlify function rejects bad requests the same way as the server', async () => {
  const bad = await call('/api/summary?service=nope');
  assert.equal(bad.status, 400);
  assert.match((await bad.json()).error, /Unknown service "nope"/);

  assert.equal((await call('/api/nope')).status, 404);
  assert.equal((await call('/api/summary', 'POST')).status, 405);

  const head = await call('/api/services', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});
