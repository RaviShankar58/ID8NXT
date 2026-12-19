<div align="center">

# Service Health: a morning dashboard

**The page an operations lead opens first. It answers four questions: which service is getting worse, since when, how much it hurts, and how far to trust the data.**

[![Live demo](https://img.shields.io/badge/live%20demo-id8nxt.netlify.app-00ad9f?logo=netlify&logoColor=white)](https://id8nxt.netlify.app/)
![Node](https://img.shields.io/badge/node-%E2%89%A518.18-339933?logo=node.js&logoColor=white)
![Dependencies](https://img.shields.io/badge/dependencies-0-2ea44f)
![Tests](https://img.shields.io/badge/tests-45%20passing-2ea44f)
![Run](https://img.shields.io/badge/run-npm%20start-257de0)

### [▶ Open the live dashboard](https://id8nxt.netlify.app/) · [Jump straight to the problem](https://id8nxt.netlify.app/?service=search)

<a href="https://id8nxt.netlify.app/">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dashboard-dark.png">
  <img alt="The dashboard: one service getting worse, error rate, spend, the alert for search, and the daily error-rate chart" src="docs/dashboard-light.png" width="920">
</picture>
</a>

</div>

---

## Quick start

```bash
npm start     # → http://localhost:3000
npm test      # 45 tests
```

It needs Node 18.18 or newer and has **no dependencies**, so there's nothing to install.

The tests cover:
- every data-cleaning rule
- every flag threshold, both firing and not firing
- the brief, the CSV export and the command-line flags
- the API, running against the real data file

They also check the conclusions themselves: that only search is flagged, that its problem started Oct 21, and that payments is **not** flagged.

<details>
<summary><b>More ways to run it</b></summary>

<br>

| Command | What it does |
|---|---|
| `npm start -- --open` | Start the dashboard and open it in your browser |
| `npm start -- --port 4000` | Use another port (or `PORT=4000 npm start`) |
| `npm start -- --help` | List the server's options |
| `npm run brief` | Print the morning brief in the terminal |
| `npm run brief -- --service search --from 2026-10-15` | The brief for one service and/or a date range |
| `npm run dev` | Restart the server automatically when code changes |
| `DATA_FILE=other.json npm start` | Point the dashboard at another export with the same shape |

These commands are also in the page's command palette: press **⌘K**, type `npm`, and choose one to copy it.
</details>

<details>
<summary><b>Deploying (Netlify)</b></summary>

<br>

`netlify.toml` sets up the whole deploy, so connecting the repo on Netlify is enough:
- The page is served as static files from `public/`.
- `/api/*` runs as one function, `netlify/functions/api.mjs`. It uses the same route code as `npm start`.
- Every deploy runs `npm test` first, so a failing test stops the deploy.

It's live at **https://id8nxt.netlify.app** and redeploys on every push to `main`.
</details>

---

## This morning's answer

> [!IMPORTANT]
> **`search` is getting worse.** Comparing Oct 24–30 with Oct 17–23:
> - Its error rate went from **0.84%** to **2.70%**.
> - Its p95 latency went from **336 ms** to **1,105 ms**.
>
> Both have been above normal **every day since Oct 21**, and that has cost **about 32K more failed requests than usual** this week.
>
> The other seven services are in their normal range. Overall spend is up 5%.

## What's on the page

| Part | The question it answers |
|---|---|
| **Services getting worse** (the large number) | Is there anything I need to act on today? |
| **Error rate**, last 7 days vs the 7 before | Is reliability slipping across the board, or in one place? |
| **Spend**, last 7 days vs the 7 before | Is cost running away? |
| **Needs attention** | Which service, what got worse, by how much, and since when |
| **Daily trend** (error rate · requests · p95 · cost) | Is it a one-day spike or a trend? |
| **Service table** with sparklines | How does everyone else look? Worst first; click a row to focus on it |
| **Data checks** | What was wrong with the data, and what was done about each problem |

Three filters sit in one sticky bar: **date range**, **service** and **search** (by name or issue text). Every number on the page follows them.

---

## Beyond the brief

The brief asked for a few numbers and a filter. These additions cover what the lead does *after* reading them: **size the problem, find the cause, tell the team, and dig deeper**.

### 1 · Problems measured in failed requests
"+221% error rate" doesn't tell you whether 50 people were affected or 50,000.

Every error-rate flag now also says **"≈ 32K more failed requests than usual in the last 7 days"**. That's each day's errors minus what the service's usual error rate would predict, where "usual" is its median daily rate before the window. The number appears on the main tile, in the alert, and in the brief.

**Why it matters:** a count of failures can be ranked and escalated directly, and it says how big the problem is in a way the whole team understands. Percentages taken from very different traffic levels can't be compared like that.

### 2 · When the problem started, marked on the chart
Knowing something is worse *this week* still leaves the question of where to look.

A dashed line on the chart marks the day each flagged problem began, and the alert says it in words: *"above normal every day since Oct 21"*.

**Why it matters:** the investigation becomes a lookup. Check the deploys, config changes and dependency updates from Oct 21, instead of searching the whole week.

### 3 · A morning brief in one click

<img src="docs/morning-brief.png" alt="The morning brief dialog: a plain-text summary, copied to the clipboard" width="720">

**Copy brief** shows a plain-text summary of whatever view is on screen and copies it to the clipboard: what's worse, since when, the impact, the overall numbers, and the data quality. If the browser blocks clipboard access, the text is selected so you can press ⌘C instead. `npm run brief` prints the same text in a terminal.

**Why it matters:** the dashboard's conclusions reach the team without anyone retyping them, and they read the same in Slack, a standup doc or a cron job. That last one means the brief could be posted every morning automatically.

### 4 · Export the cleaned data
**Export CSV** downloads the rows behind the current view, *after* cleaning:
- Values we treated as missing are empty cells, never zeros.
- One-day spikes are flagged.
- The file name records the filters, for example `service-usage-clean_search_2026-10-15.csv`.

**Why it matters:** analysis in a spreadsheet starts from the same numbers the page shows, and nobody has to clean the raw JSON again.

### 5 · Every action from the keyboard

<img src="docs/command-palette.png" alt="The command palette, listing services with their status" width="720">

Press **⌘K** (Ctrl+K on Windows) to open one searchable list of everything the page can do:
- jump to a service (each shown with its status)
- change the date range or the chart's metric
- copy the brief, export, switch theme, reset

Type `npm` to see the terminal commands; choosing one copies it. Press **/** to jump straight to search.

**Why it matters:** the daily check takes a few keystrokes (**⌘K → "search" → Enter**), and a first-time user can find every feature in one place.

### 6 · A service menu that shows who's in trouble

<img src="docs/service-menu.png" alt="The service dropdown, showing each service's status and region" width="560">

Each service is listed with a status dot, its status and its region, and the menu has its own search box. The date menu has presets (all data, last 21 days, last 14 days) plus a custom range.

**Why it matters:** you can see who's red *before* you pick, so choosing a service is already part of triage.

### 7 · Made for a quick daily look
- **Shareable views.** The filters are kept in the URL, so "look at this" is just a link, for example [id8nxt.netlify.app/?service=search](https://id8nxt.netlify.app/?service=search).
- **Light and dark themes,** remembered between visits.
- **Works on a phone,** in case those ten minutes happen on the commute.
- **Keyboard support:** arrow keys move along the chart, and every chart can also be shown as a table.

---

## How "getting worse" is decided

The rule compares the **last 7 days with the 7 before**. A service is **Worse** if any of these hold:

| Signal | Threshold |
|---|---|
| Error rate | up **≥ 25%** *and* up **≥ 0.1 percentage points**. The second condition stops a change like 0.001% → 0.002% from firing. |
| p95 latency | up **≥ 20%** |
| Traffic | **median** daily requests down **≥ 30%**. Using the median means a one-day spike can't fake a drop. |

Half of any threshold marks a service **Watch**. "Since" is the first day of the unbroken run in which the metric sat at 1.25× or more of the service's earlier normal level. All the thresholds live in one place, `THRESHOLDS` in `src/metrics.js`.

---

## The data: what was wrong, and what we did

I profiled the file before writing any cleaning code. Every fix happens in one pure function (`src/clean.js`), and the raw file is never edited. Every fix is counted and shown on the page under **Data checks**.

> [!NOTE]
> **The problem that mattered most was a mislabelled row.** Oct 19 has a second payments row, written `"Payments-API"`. Its numbers (588K requests, 46 ms p95) are about 6× payments' normal volume, and they match **web-gateway**, which has **no row that day**.
>
> The obvious rule, "keep the later row", would have kept it, and that would have **falsely flagged payments with a +52% error rate**. Instead, the code keeps the row that matches the service's usual volume, and the data checks note that the dropped row probably belongs to web-gateway. It doesn't move the row there automatically, because that's still a guess. A test pins this behaviour.

| Found in the file | What the code does |
|---|---|
| Mislabelled `"Payments-API"` row on Oct 19 | Keeps the row that matches the service's usual volume; drops and explains the other (see above) |
| Exact duplicate row (payments-api, Oct 12) | Drops it, so the day isn't counted twice |
| web-gateway has no row for Oct 19 | Leaves a visible **gap**, never a zero. The chart line breaks, the table says "1 day missing", and the tooltip says "7 of 8 services reported" |
| `p95_ms` is `null` twice | Leaves it out of the latency averages instead of counting it as 0 ms |
| Negative cost (search, Oct 9: −130.28) | Treats it as invalid and leaves it out of spend; it may be a refund, and billing should confirm |
| Inconsistent name casing (`Payments-API`) | Normalizes names, so there are still 8 services, not 9 |

<details>
<summary><b>Also handled: problems this file doesn't have, but similar exports often do</b></summary>

<br>

- numbers stored as text (`"1,234"`)
- mixed date formats
- timestamps whose timezone would shift a row onto the next day
- more errors than requests
- unreadable or far-off dates
- one-day spikes (kept, but marked)
- different field names

`test/fixtures/messy-usage.json` plants one of each, and a test checks that every one is caught.

Two rules apply throughout:
- **Rates are weighted.** Error rate is total errors ÷ total requests, never an average of daily rates.
- **Spikes are judged against nearby days, not the whole month.** That way a steady climb like search's is reported as a trend, not dismissed as an outlier.
</details>

---

## The one thing I'd change

**I'd replace the fixed week-over-week thresholds with a per-service baseline that knows each service's normal noise.**

"+25% error rate" means very different things for `reports` (11K requests a day, noisy) and `web-gateway` (640K a day, very stable). And because week-over-week only looks at the last fortnight, a slow drift across the month can slip under every threshold.

A rolling baseline with a noise band would let each service flag itself when it leaves its *own* normal range. The "since" date and the impact estimate would then come from the same model instead of from separate rules.

---

<details>
<summary><b>Project layout and API</b></summary>

<br>

```
src/clean.js      raw rows → clean records + a report of every fix    (pure)
src/metrics.js    records + filters → summary, trends, flags, impact   (pure; thresholds in one place)
src/brief.js      summary → the plain-text morning brief; `npm run brief`
src/dataset.js    loads and cleans the file once; checks filter values
src/api.js        the API routes: URL → { status, headers, body }, whatever the host
src/server.js     local server: the API plus the page; --port / --open / --help
netlify/          the same API as a Netlify Function (netlify.toml sets up the deploy)
public/           index.html, app.js, styles.css: plain DOM and hand-drawn SVG charts
test/             node:test: cleaning, metrics, the API, and the Netlify Function
```

All endpoints are `GET`. Bad filter values return `400` with a readable message.

| Endpoint | Returns |
|---|---|
| `/api/services` | Service names, the date span, and which metrics the file has |
| `/api/summary?service=&from=&to=` | Headline numbers, the comparison windows, and each service's status, reasons and daily series |
| `/api/timeseries?service=&from=&to=` | One point per day, with gaps kept as `null` |
| `/api/data-quality` | The cleaning report |
| `/api/brief?service=&from=&to=` | The morning brief as plain text |
| `/api/export.csv?service=&from=&to=` | The cleaned rows as a CSV download |

I chose no framework and no dependencies so that it runs with one command, and the whole thing can be read in a few minutes.
</details>
