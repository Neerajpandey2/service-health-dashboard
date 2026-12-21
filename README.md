# PulseOps — Service Health & Cost Command Center

**Live demo:** https://service-health-dashboard-cz4u.onrender.com (Render free plan: after 15 idle minutes the first load takes about a minute).

A one-page dashboard for an operations lead who has ten minutes each morning to review 30 days of usage
across 8 services. It answers three questions quickly: **Is anything broken? Is anything getting worse? Where is the money going?**

## Quick start (about 2 minutes)

You need **Python 3.10+** and **Node.js 20.19+** installed. Nothing else: no database, no Docker, no API keys.

```bash
git clone https://github.com/Neerajpandey2/service-health-dashboard.git
cd service-health-dashboard
```

Then run **one** command:

| OS | Command |
|---|---|
| Windows | double-click **`run.bat`**, or run `.\run.ps1` in PowerShell |
| macOS / Linux | `bash run.sh` |

Open **http://127.0.0.1:5173** once you see "PulseOps is running". Press **Ctrl+C** to stop.

The first run installs dependencies, so it takes about a minute; later runs start in seconds.

<details><summary>Troubleshooting</summary>

- **"running scripts is disabled on this system"** (Windows): use `run.bat` instead. It runs the same script
  without changing PowerShell's execution policy.
- **Port already in use**: `.\run.ps1 -ApiPort 8001 -WebPort 5174` or
  `API_PORT=8001 WEB_PORT=5174 bash run.sh`.
- **Page says the API can't be reached**: the backend didn't start; check the terminal output above the URLs.
- **Run the tests**: `cd backend` then `.venv\Scripts\python -m pytest` (Windows) or `.venv/bin/python -m pytest` (macOS/Linux).
</details>

On the supplied dataset (Oct 1–30, 2026) the page surfaces, on its own:

- **Search**: 1.14% error rate (Critical) and **p95 latency rising from 245 ms to 665 ms (+172%)** between the first and second half of the month.
- **Reports**: average p95 of 934 ms (Critical).
- **Media Resize**: Warning (0.83% errors, 428 ms p95).
- **Web Gateway**: the largest cost, $3,838 (23% of $16,860 valid cost).

## Features

The page is ordered by what the ops lead needs first: **what to act on → the headline numbers → why (charts) → detail (table) → how much to trust it (data quality).**

- **Morning briefing** (top of the page): one sentence that says how many services need attention and which to start with,
  then a ranked list. Critical comes before Warning; within a level, a service that is **getting worse** (rising p95) comes first,
  then higher error rate. A service that is Healthy but has a clearly rising p95 is promoted to Warning so it is not missed.
  Each item shows the reasons in plain numbers, and one click focuses the whole dashboard on it. Logic lives in
  `frontend/src/lib/briefing.js` and has its own tests.
- **KPIs** (all computed from the filtered, cleaned data): Total Requests, Overall Error Rate (total errors ÷ total requests),
  Total Valid Infrastructure Cost, Services Needing Attention.
- **Highlights** generated from data: highest error rate, slowest service, largest cost, rising p95 trend
  (or an explicit "not enough data" message), and excluded cost values.
- **Charts** (Recharts): daily requests & errors, daily p95 latency (missing values are gaps, never zero, with threshold
  reference lines), and cost by service (click a bar to focus).
- **Service table**: health badge (icon + text, not colour alone), a **p95 trend** column (second half vs first half of the
  range, red when flagged as rising, "—" when there isn't enough data), sortable columns, search, service filter, clear filters,
  and an empty state. Clicking a row focuses the whole dashboard on that service.
- **Filters**: service, start date and end date, plus reset. Invalid ranges are blocked with a message, and ranges outside
  the dataset show an empty state with the available dates.
- **Data Quality panel**: shows what the cleaning did and why.
- Loading, error and empty states, a refresh button with "last refreshed" time, and a responsive layout (desktop, tablet, mobile).

## Extra feature: Ask AI (optional add-on)

This goes beyond the brief. An **Ask AI** button in the top bar opens a chat panel where the ops lead can type questions
such as *"What needs my attention today?"* or *"Why is Search critical?"* and get a short, plain-language answer.

- **It's grounded in the dashboard.** The backend sends the model a compact JSON snapshot of the *cleaned, filtered*
  data, the same KPIs, service table, insights, trend and data-quality report you see on screen. The model is told to use
  only those numbers and to say so when the snapshot can't answer.
- **It follows the filters.** Select a service or date range first, and the answer covers that view.
- **Bring your own key.** Open **AI settings** (sidebar, or the gear icon in the panel), choose **OpenAI (ChatGPT)** or
  **Anthropic (Claude)**, and paste your API key. The model is optional and editable; the defaults are `gpt-4o-mini` and `claude-opus-5-5`.
- **Key handling:** the key stays in your browser (session storage, or local storage if you tick "Remember"). It is sent
  only in a request header to the PulseOps API, which forwards it to the provider and never stores or logs it. The server
  deliberately ignores `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` environment variables, so nobody's key is spent silently.
- **The dashboard works fully without it.** With no key, the panel shows "Add an API key to start".
- Errors are explained in the panel (invalid key, unknown model, rate limit), with a link back to settings.

## Architecture

```
pulseops/
├── service-usage.json        # supplied dataset (never modified)
├── run.ps1 / run.bat / run.sh   # one-command local run (Windows / Windows double-click / macOS + Linux)
├── backend/                  # FastAPI + Pydantic, standard-library analytics (no pandas needed for 240 rows)
│   ├── app/
│   │   ├── data_loader.py    # load + clean + data-quality report, mtime-cached
│   │   ├── analytics.py      # filters, aggregates, health, trends, insights (pure functions)
│   │   ├── assistant.py      # "Ask AI": dashboard snapshot + OpenAI / Anthropic call
│   │   ├── schemas.py        # Pydantic request/response models
│   │   └── main.py           # routes, validation, CORS, consistent JSON errors
│   └── tests/                # pytest on small synthetic datasets
└── frontend/                 # React + Vite + Tailwind v4 + Recharts + Lucide
    └── src/
        ├── services/api.js   # all HTTP calls (UI never calls fetch directly)
        ├── hooks/useDashboardData.js  # filter state + data fetching
        ├── pages/DashboardPage.jsx
        ├── components/       # KPI, insights, table, data quality, charts/*, ai/* (Ask AI + settings)
        └── lib/format.js
```

All cleaning and aggregation happens in the backend. The frontend only renders and formats.
The dataset is loaded once and reloaded automatically when the file's modification time changes, so **Refresh** picks up a new file.

## Data-quality decisions

What I found in `service-usage.json` (241 rows) and what the code does about it:

| Rough edge | Found | Handling |
|---|---|---|
| Exact duplicate rows | 1 (`payments-api`, 2026-10-12, rows 89 & 90) | Removed. The key is **all fields** (including `region`), and the first occurrence is kept. |
| Inconsistent service-name casing | `Payments-API` vs `payments-api` | Grouped by trimmed, whitespace-collapsed, lowercase name. Every service gets a consistent readable label derived from that key (e.g. "Payments API"). |
| Negative cost | 1 (`search`, 2026-10-09, −130.28) | Marked `invalid_negative`, excluded from cost totals, and the original value is kept on the record and listed in Data Quality. It is **never** turned positive. |
| Missing `p95_ms` | 2 (`media-resize` 10-05, `auth-api` 10-15) | Excluded from averages and trends, and shown as chart gaps. Never replaced with zero. |
| Malformed records | 0 in this file | Validated anyway: required `date`, `service`, `requests`, `errors`; non-negative integer counts; `errors ≤ requests`; numeric p95/cost. Rejects are counted by reason. |

**One thing I chose not to "fix":** on 2026-10-19 there is a `Payments-API` row with 588,035 requests and a 46 ms p95.
That looks like **Web Gateway** (≈547k requests/day, ≈44 ms), not Payments API (≈82k, ≈179 ms), and Web Gateway has
no row that day. It is probably mislabeled at the source. Relabeling it would be a guess, so the code follows the stated
normalization rule (it merges into Payments API) and the Data Quality panel lists it under "multiple rows for one service
on one day, please review". This inflates Payments API on that day by about 6× and leaves a one-day gap for Web Gateway.

**Other method notes**

- Health thresholds are dashboard heuristics, not production SLOs: **Critical** means error rate ≥ 1% or average p95 ≥ 800 ms;
  **Warning** means ≥ 0.5% or ≥ 400 ms; anything else is **Healthy**. They are shown in the "Methodology" popover.
- Average p95 is the mean of daily p95 values. In the all-services latency chart, the daily value is an unweighted mean of
  service p95s, labelled as such (percentiles can't be combined exactly from summaries).
- Trend: the selected range is split into two equal halves (the middle day is dropped when the day count is odd). A service is
  flagged only if **each half has ≥ 3 valid p95 observations** and the second-half mean is **≥ 10%** higher.
  Otherwise the panel says there isn't enough data.
- The source file is opened read-only and never mutated.

## API

Base URL: `http://127.0.0.1:8000`. Interactive docs are at `/docs`.
Optional query parameters on summary/services/records/insights: `service` (case-insensitive), `start_date`, `end_date` (`YYYY-MM-DD`, inclusive).

| Endpoint | Returns |
|---|---|
| `GET /api/health` | API status, whether data loaded, record count |
| `GET /api/summary` | KPI totals for the filters |
| `GET /api/services` | Per-service aggregates with health and reasons |
| `GET /api/records` | Cleaned daily records plus a gap-filled daily series |
| `GET /api/insights` | Generated observations, latency-trend detail, thresholds |
| `GET /api/metadata` | Services, dataset date range, data-quality report, thresholds |
| `POST /api/ask` | Ask AI. Body: `question`, `provider` (`openai`/`anthropic`), optional `model`, `service`, `start_date`, `end_date`; key in the `X-AI-Api-Key` header |

Errors always look like `{"error": {"code", "message", "details"}}`:
422 for a bad date or `start_date > end_date`, 404 for an unknown service, 503 if the dataset is missing or invalid, and 500
with a generic message (no stack traces). Dates outside the dataset return 200 with empty results.

## Run it (one command)

See **Quick start** at the top: `.\run.ps1` on Windows or `bash run.sh` on macOS/Linux. Either script:

1. checks Python 3.10+ and Node.js are installed,
2. creates `backend/.venv` if missing and installs `backend/requirements.txt`,
3. installs frontend packages on the first run,
4. starts FastAPI on port 8000 and Vite on 5173, and prints both URLs,
5. stops both servers on Ctrl+C.

<details><summary>Manual start (two terminals)</summary>

```bash
cd backend && python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt
uvicorn app.main:app --port 8000          # terminal 1
cd frontend && npm install && npm run dev # terminal 2
```
</details>

## Tests

```bash
cd backend
.venv\Scripts\python -m pytest     # Windows
.venv/bin/python -m pytest         # macOS / Linux
```

There are 60 tests on small synthetic datasets (the supplied file is never edited for tests). They cover exact-duplicate removal
(including field order), name normalization, negative-cost handling, missing p95, error-rate math (total ÷ total, not mean of
rates), health thresholds, service and date filters, trend detection with and without enough data, malformed and empty input,
a missing or invalid JSON file, API error codes, CORS, that the source file is unchanged, and Ask AI (the snapshot
follows filters, the key comes only from the header, server env keys are ignored, errors don't leak the key). The
provider call itself is mocked, so tests never need a key or the network.

Frontend: the morning-briefing ranking has 6 tests using Node's built-in test runner (no extra dependencies):

```bash
cd frontend
npm test
```

They check that Critical ranks above Warning, a worsening service jumps the queue, a healthy-but-rising service is
promoted, a trend with too little data is ignored, and the all-clear / empty / single-service headlines.

## Configuration

| Variable | Where | Default |
|---|---|---|
| `PULSEOPS_ALLOWED_ORIGINS` | backend | `http://localhost:5173,http://127.0.0.1:5173` (comma-separated; `*` is ignored) |
| `PULSEOPS_DATA_PATH` | backend | `<project root>/service-usage.json` |
| `VITE_API_BASE_URL` | frontend build | empty, which uses the Vite dev proxy for `/api` |

See `backend/.env.example` and `frontend/.env.example`. There are no secrets in this project.

## Deployment

### Live demo on Render (free)

`render.yaml` defines one free Render web service. FastAPI serves the API under `/api` and the built dashboard at `/`,
so there is a single URL and no CORS setup.

1. Sign in at [render.com](https://render.com) with GitHub.
2. New → Blueprint → pick this repository (`main`) → **Deploy Blueprint**. The first build takes about 5 minutes.

### Separate frontend and backend (alternative)

**Backend** (Render, Railway, Fly.io or any Python host):

- Root `backend/`, install `pip install -r requirements.txt`
- Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Set `PULSEOPS_ALLOWED_ORIGINS=https://your-frontend.example.com` and `PULSEOPS_DATA_PATH` to the dataset's location
  (or ship `service-usage.json` next to the `backend/` folder).

**Frontend** (Vercel, Netlify, Cloudflare Pages):

- Root `frontend/`, build `npm run build`, output `dist/`
- Set `VITE_API_BASE_URL=https://your-api.example.com` at build time.

## How I verified it

- `pytest`: 60 passed. `npm test` (frontend): 6 passed.
- `npm run build`: production build succeeds.
- Started the app with `.\run.ps1` and called every endpoint, including error cases (bad date, reversed range, unknown
  service, out-of-range dates, foreign CORS origin).
- In the browser: KPIs and insights match the API, clicking a row or bar focuses the dashboard, a reversed date range shows a
  validation message, out-of-range dates show an empty state, Reset and Refresh work, the mobile layout (375 px) works, and the console is clean.
- Cross-checked the cleaning report against a separate read of the raw JSON (duplicate, casing, negative cost, null p95).
- Ask AI: tested the settings dialog, key storage, chat rendering and error states in the browser with a mocked response.
  No live call to a provider was made with a real key, so try it with your own key.

## Known limitations / what I'd change with more time

- **The one thing I'd change:** handle suspected mislabeled rows explicitly. Today a same-day collision such as the
  2026-10-19 `Payments-API` row is summed and only flagged. I'd add a reviewed override file (`source_index → corrected service`)
  so a human can confirm the fix once and the dashboard stays auditable, instead of either guessing or silently double-counting.
- `region` is preserved for deduplication but not used. A region filter would be a cheap next step.
- The latency trend is a two-halves comparison, which is easy to explain but coarse. A rolling or regression slope with a
  minimum effect size would catch a late spike sooner.
- Frontend tests cover only the briefing logic; components were verified manually. Next I'd add a Playwright smoke test (load, filter, empty state).
- Data is file-based and in-memory, which suits 240 rows. A real feed would need a database and incremental loads.
