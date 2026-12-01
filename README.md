# HealthTrack

**HealthTrack** is a full-stack **MERN** (**MongoDB Atlas**, **Express**, **React + TypeScript**, **Node.js**) web application that empowers patients to log and track their symptoms over time while giving healthcare providers structured chronological logs, clinical summary metrics, and a 30-day average severity trend chart.

## Features

- **Patient Identity & Name Resolution (`GET/PUT /api/patients/:patientId`)**: Every Patient ID has a non-empty `name` stored in a dedicated `patients` collection (non-unique name so multiple Patient IDs can safely share the same name). Lookup is strictly by `patientId`, after which the resolved name appears across the dashboard header, trend chart, history table, and form.
- **Patient Symptom Logging (`POST /api/symptoms`)**: Validates `patientId`, `patientName` (required when registering a new Patient ID), non-empty `description` (max 500 chars), integer `severity` (1–10), and optional ISO-8601 `timestamp`. Automatically generates unique millisecond timestamps per patient if omitted and rejects explicit duplicates with `409 Conflict`.
- **Chronological Patient History (`GET /api/symptoms?patientId=...`)**: Returns all symptom logs for a patient sorted strictly in **ascending order by timestamp**, placing the latest entries at the bottom of the UI table.
- **30-Day Severity Trend Visualization (`GET /api/patients/:patientId/trends?days=30`)**: Uses a MongoDB aggregation pipeline (`$match` + `$group` by UTC date) to compute daily average, min, and max severity over the last 30 days alongside provider insights (total logs, 30-day average, 7-day average, peak/latest severity).
- **Resilient Frontend Error Handling**: Preserves form input on failure, highlights field-level validation issues, handles network/timeout/server outages with `role="alert"` banners, and provides one-click retry.

## Project Structure

```text
Health_Track/
├── client/
│   ├── index.html
│   ├── src/
│   │   ├── api/symptomApi.ts              # Fetch client with timeout & typed ApiError
│   │   ├── components/
│   │   │   ├── SeverityTrendChart.tsx     # 30-day SVG line chart & provider summary
│   │   │   ├── SymptomForm.tsx            # Symptom entry form with validation & retry
│   │   │   └── SymptomTable.tsx           # Chronological table (latest at bottom)
│   │   ├── styles/main.css
│   │   ├── types/symptom.ts
│   │   ├── utils/trendUtils.ts
│   │   ├── App.tsx
│   │   └── main.tsx
│   └── test/                              # Vitest frontend unit tests
├── server/
│   ├── src/
│   │   ├── db/
│   │   │   ├── connectDb.js               # Mongoose connection lifecycle
│   │   │   └── seed.js                    # Sample 30-day seed script for PAT-1001
│   │   ├── errors/AppError.js             # Typed 400 / 409 / 503 operational errors
│   │   ├── models/SymptomLog.js           # Mongoose schema + unique (patientId, timestamp) index
│   │   ├── routes/symptomRoutes.js        # REST API endpoints
│   │   ├── services/symptomService.js     # Persistence, sorting, & 30-day aggregation
│   │   ├── validation/symptomValidator.js # Input validation & edge-case guards
│   │   ├── app.js                         # Express app factory
│   │   └── index.js                       # Server entrypoint
│   └── test/                              # Node.js unit & API integration tests
├── .env.example
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## Setup & Running Locally

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure MongoDB Atlas

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Set `MONGODB_URI` to your MongoDB Atlas connection string:
   ```env
   PORT=3000
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/healthtrack?retryWrites=true&w=majority
   ```
3. Ensure your machine's IP address is allowed in MongoDB Atlas **Network Access**.

### 3. Optional: Seed Sample Data

Populate 12 realistic logs over the last 30 days for `PAT-1001`:

```bash
npm run seed
```

(You can also click **Load Sample (PAT-1001)** directly in the web UI.)

### 4. Run the Application

- **Development mode** (Express API on `:3000` + Vite dev server on `:5173`):
  ```bash
  npm run dev
  ```
- **Production build & single-server start** (`http://localhost:3000`):
  ```bash
  npm run build
  npm start
  ```

### 5. Deploy to Render

This repository includes a [`render.yaml`](render.yaml) Blueprint for one-click deployment on Render:

1. Create a new **Web Service** (or **Blueprint**) on [Render](https://dashboard.render.com) connected to `https://github.com/sage106/healthtrack`.
2. Build Command: `npm install --include=dev && npm run build`
3. Start Command: `npm start`
4. Health Check Path: `/api/health`
5. Add environment variable `MONGODB_URI` with your MongoDB Atlas connection string, and ensure Atlas **Network Access** permits connections from Render (`0.0.0.0/0` or Render's outbound IPs).

## API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service and MongoDB connection status |
| `GET` | `/api/patients/:patientId` | Look up a patient profile (`patientId`, `name`) by exact ID |
| `PUT` | `/api/patients/:patientId` | Create or update a patient's name for an exact `patientId` |
| `POST` | `/api/symptoms` | Create a symptom log (`patientId`, `patientName` for new IDs, `description`, `severity` 1–10, optional `timestamp`) |
| `GET` | `/api/symptoms?patientId=PAT-1001` | Retrieve patient logs sorted ascending by `timestamp` |
| `GET` | `/api/patients/:patientId/symptoms` | Alias for retrieving patient logs sorted ascending by `timestamp` |
| `GET` | `/api/patients/:patientId/trends?days=30` | Daily average severity points & provider summary for trailing `days` |

## Testing

Run all backend and frontend automated tests:

```bash
npm test
```

- `npm run test:server`: Runs validation, route, sorting, error-handling, and 30-day aggregation tests with `node --test`.
- `npm run test:client`: Runs frontend form validation, 30-day series alignment, and API network/server error tests with Vitest.

## Key Decisions

1. **MERN Stack with MongoDB Atlas (`mongoose` + Express + React/TypeScript + Node.js)**:
   - Chosen so the application uses cloud-hosted persistent storage (MongoDB Atlas), a clear REST API layer with strict input validation, and a strongly typed React UI served from a single Express process in production (`npm run build && npm start`).
2. **Normalized `Patient` and `SymptomLog` Collections**:
   - Storing patient names in a separate `patients` collection keyed by unique `patientId` avoids duplicating `patientName` across every symptom document and keeps name edits consistent across all charts and tables.
3. **`patientId`-Only Lookup + Mandatory Patient Name**:
   - Because multiple patients can share the same name (e.g., two `"John Smith"` patients), lookup is strictly by `patientId`. Once a `patientId` is opened, the patient's name resolves automatically and displays paired with their ID (`Name (patientId)`) across the dashboard. New `patientId` submissions enforce a non-empty `patientName`.
4. **Unique Timestamps & Chronological Ascending Order**:
   - `SymptomLog` enforces a compound unique index `{ patientId: 1, timestamp: 1 }`. When `timestamp` is omitted, the service assigns a strictly increasing UTC millisecond timestamp so rapid sequential logs never collide. `GET` queries sort `{ timestamp: 1, _id: 1 }` so the UI table naturally renders the newest entry at the bottom.
5. **Custom Accessible SVG 30-Day Line Chart**:
   - Implemented a dependency-free SVG line chart backed by a MongoDB `$match` + `$group` aggregation pipeline, eliminating third-party chart bundle/CDN fragility while supporting keyboard focus and hover tooltips.
6. **Resilient Frontend Error Handling**:
   - `symptomApi.ts` classifies network outages, timeouts (`AbortController`), validation (`400`), conflicts (`409`), and database unavailability (`503`) into typed `ApiError` states. The form preserves user inputs on failure and provides one-click **Retry**.

## AI Usage

- **AI Tool Used**: **Antigravity** (powered by Gemini).
- **Parts Touched by AI**: Initial project scaffolding (`package.json`, `vite.config.ts`, `tsconfig.json`), Mongoose schema and aggregation boilerplate, Express validation/routing structure, React + TypeScript UI components, custom SVG trend chart, automated test suites (`node --test` and Vitest), and initial README drafting.
- **Human Direction, Verification & Changes**:
  - Directed the stack shift from SQLite to **MERN + MongoDB Atlas** for production-style cloud persistence.
  - Designed the **patient-safety constraint** requiring `patientId`-only search (never searching by ambiguous patient names) while enforcing that every `patientId` has a name displayed across the dashboard once opened.
  - Configured the `.env` MongoDB Atlas connection and verified all 15 backend tests, 10 frontend tests, TypeScript/Vite production builds, and live browser UI flows end-to-end.
  - Audited and refined edge cases including Windows ESM path detection in `seed.js`, exact unrounded `windowAverageSeverity` weighted aggregation, route handler deduplication, and `patientId` trimming in the UI.

