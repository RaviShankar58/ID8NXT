// The morning brief: the dashboard's conclusions as plain text, ready to paste into chat or a standup doc.
// Used by GET /api/brief (the "Copy brief" button) and by `npm run brief` in a terminal.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadDataset, validateFilters } from './dataset.js';
import { buildSummary, compact } from './metrics.js';

const day = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fmtDay = (d) => day.format(new Date(`${d}T00:00:00Z`));
const pct = (x) => `${(x * 100).toFixed(2)}%`;
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const signed = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))}%`;

/** @param summary output of buildSummary; @param dataset output of loadDataset (for the data-quality line) */
export function buildBrief(summary, dataset, { service } = {}) {
  if (!summary.totals) return 'Service health: not enough data in this range to compare two periods.';
  const { current, previous, change } = summary.totals;
  const { windows } = summary;
  const scope = service ?? `${summary.services.length} services`;
  const count = (status) => summary.services.filter((s) => s.status === status).length;

  const lines = [
    `Service health · ${scope} · ${fmtDay(windows.current.from)}–${fmtDay(windows.current.to)} vs ${fmtDay(windows.previous.from)}–${fmtDay(windows.previous.to)}`,
    '',
  ];

  const worse = count('worse');
  const watch = count('watch');
  if (!summary.attention.length) {
    lines.push('All clear: nothing is getting worse compared with the week before.');
  } else {
    lines.push(`${worse} getting worse · ${watch} to watch · ${count('ok')} OK`);
    for (const item of summary.attention) {
      const label = item.status === 'worse' ? 'WORSE' : 'WATCH';
      lines.push(`• [${label}] ${item.service}${item.region ? ` (${item.region})` : ''}`);
      for (const reason of item.reasons) {
        lines.push(`    – ${reason.text}`);
        if (reason.impactText) lines.push(`    – ${reason.impactText}`);
      }
    }
  }

  lines.push('');
  const overall = [`error rate ${pct(current.errorRate)} (was ${pct(previous.errorRate)})`];
  if (current.cost !== null && change.cost !== null) overall.push(`spend ${money(current.cost)} (${signed(change.cost)})`);
  if (current.requests !== null) overall.push(`${compact(current.requests)} requests`);
  lines.push(`Overall, last ${windows.size} days: ${overall.join(' · ')}`);

  if (dataset?.report) {
    const { rowsIn, rowsOut, issues } = dataset.report;
    lines.push(`Data: ${rowsIn} rows in, ${rowsOut} used; ${issues.length} kinds of problem fixed or flagged (see Data checks).`);
  }
  return lines.join('\n');
}

// `npm run brief` (or `node src/brief.js --service search --from 2026-10-15`) prints the brief.
const isMain = import.meta.url && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { values } = parseArgs({
    options: { service: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' } },
  });
  const dataset = await loadDataset();
  let filters;
  try {
    filters = validateFilters(dataset, values);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  console.log(buildBrief(buildSummary(dataset.records, filters), dataset, filters));
}
