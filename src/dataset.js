// Loads and cleans the data file. Shared by the server and the `npm run brief` command.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanUsage } from './clean.js';

// import.meta.url is missing if a host re-bundles this file as CommonJS; fall back to the working directory.
export const ROOT = import.meta.url ? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') : process.cwd();
const DEFAULT_DATA = path.join(ROOT, 'data', 'service-usage.json');

/** Reads and cleans the data file once. DATA_FILE overrides the default path. */
export async function loadDataset(file = process.env.DATA_FILE || DEFAULT_DATA) {
  if (!existsSync(file)) throw new Error(`Data file not found: ${file}. Put service-usage.json in data/.`);
  const raw = JSON.parse(await readFile(file, 'utf8'));
  return { ...cleanUsage(raw), source: path.relative(ROOT, path.resolve(file)) || file };
}

const isIsoDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

/**
 * Checks { service, from, to } (from a query string or the command line) against the data.
 * Throws an Error with a readable message; returns only the filters that were set.
 */
export function validateFilters(dataset, { service, from, to } = {}) {
  const filters = {};
  if (service && service !== 'all') {
    if (!dataset.services.includes(service)) {
      throw new Error(`Unknown service "${service}". Choose from: ${dataset.services.join(', ')}`);
    }
    filters.service = service;
  }
  for (const [key, value] of Object.entries({ from, to })) {
    if (!value) continue;
    if (!isIsoDay(value)) throw new Error(`"${key}" must be a date like 2026-12-01`);
    filters[key] = value;
  }
  if (filters.from && filters.to && filters.from > filters.to) throw new Error('"from" must be on or before "to"');
  return filters;
}
