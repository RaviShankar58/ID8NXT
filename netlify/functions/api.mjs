// Netlify Function: serves /api/* with the same routes as the local server (src/api.js).
// Netlify serves the page itself as static files from public/ (see netlify.toml).
// The data file ships with the function (included_files) and is cleaned once per warm instance.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { handleApi, jsonResponse } from '../../src/api.js';
import { ROOT, loadDataset } from '../../src/dataset.js';

const DATA = path.join('data', 'service-usage.json');

/** Where the data file sits once deployed depends on how the function was packaged, so try the likely places. */
function findDataFile() {
  if (process.env.DATA_FILE) return process.env.DATA_FILE;
  const roots = [ROOT, process.env.LAMBDA_TASK_ROOT, process.cwd()].filter(Boolean);
  return roots.map((root) => path.join(root, DATA)).find((file) => existsSync(file)) ?? path.join(ROOT, DATA);
}

const toResponse = (request, { status, headers, body }) =>
  new Response(request.method === 'HEAD' ? null : body, { status, headers });

let datasetPromise;

export default async function api(request) {
  datasetPromise ??= loadDataset(findDataFile());
  let dataset;
  try {
    dataset = await datasetPromise;
  } catch (error) {
    datasetPromise = undefined; // try again on the next request
    console.error(error);
    return toResponse(request, jsonResponse(500, { error: `Couldn't load the data: ${error.message}` }));
  }
  return toResponse(request, handleApi(dataset, new URL(request.url), request.method));
}

export const config = { path: '/api/*' };
