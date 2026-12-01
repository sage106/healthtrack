# HealthTrack

**HealthTrack** is a full-stack **MERN** (**MongoDB Atlas**, **Express**, **React + TypeScript**, **Node.js**) web application that empowers patients to log and track their symptoms over time while providing healthcare providers with structured chronological records, clinical summary metrics, and a 30-day symptom severity trend visualization.

- **Live Demo (Render):** [https://healthtrack-twcq.onrender.com/](https://healthtrack-twcq.onrender.com/) *(Free tier instances may take ~30 seconds to wake on first request)*
- **Source Repository:** [https://github.com/sage106/healthtrack](https://github.com/sage106/healthtrack)

---

## Requirements Coverage

| Priority | Requirement | Implementation |
| :--- | :--- | :--- |
| **Must** | Store patient symptom logs (`patientId`, `description`, `severity` 1–10, unique `timestamp`) | Normalized `Patient` & `SymptomLog` Mongoose schemas in MongoDB Atlas with unique `(patientId, timestamp)` index |
| **Must** | Submit endpoint validating non-empty description and severity 1–10 | `POST /api/symptoms` with structured `400` field errors, `409` duplicate timestamp handling, and `201` confirmation |
| **Must** | Retrieve all logs for a patient sorted ascending by timestamp | `GET /api/symptoms?patientId=...` & `GET /api/patients/:patientId/symptoms` sorted `{ timestamp: 1, _id: 1 }` |
| **Should** | Front-end form & table displaying latest entries at the bottom | `SymptomForm.tsx` & `SymptomTable.tsx` preserving ascending order so newest logs appear at the bottom |
| **Should** | Front-end error handling for network/server failures | `symptomApi.ts` (`AbortController` timeout + typed `ApiError`) & `SymptomForm.tsx` alert banner with retry and preserved inputs |
| **Could** | Visualize average symptom severity over the last 30 days | `GET /api/patients/:patientId/trends?days=30` MongoDB aggregation + custom responsive SVG `SeverityTrendChart.tsx` |

---

## Key Features

- **Patient-ID-Only Lookup & Mandatory Patient Names (`GET/PUT /api/patients/:patientId`)**: Every Patient ID requires a non-empty `name` in the `patients` collection (non-unique name so multiple Patient IDs can safely share a name). Searching/opening is strictly by `patientId` to avoid name-collision errors; once opened, the patient's name resolves across the header banner, trend chart, history table, and form (`Name (patientId)`).
- **Symptom Logging & Collision-Safe Timestamps (`POST /api/symptoms`)**: Validates `patientId`, `patientName` (required when registering a new Patient ID), trimmed `description` (1–500 chars), integer `severity` (1–10), and optional ISO-8601 `timestamp`. Omitted timestamps automatically resolve to strictly increasing millisecond UTC values per patient.
- **Chronological Patient History (`GET /api/symptoms?patientId=...`)**: Returns all logs for a patient sorted ascending by `timestamp`, placing the latest entry at the bottom of the UI table.
- **30-Day Severity Trend & Provider Insights (`GET /api/patients/:patientId/trends?days=30`)**: Uses a MongoDB `$match` + `$group` aggregation pipeline by UTC date (`$dateToString`) to plot daily average severity alongside total logs, 30-day average, 7-day average, and peak/latest severity.
- **Resilient Error Handling**: Distinguishes network outages, timeouts, validation failures (`400`), duplicate timestamps (`409`), and database unavailability (`503`), preserving form inputs and offering one-click retry.

---

## Project Structure

```text
Health_Track/
├── client/
│   ├── index.html
│   ├── src/
│   │   ├── api/symptomApi.ts              # Typed fetch client with timeout & ApiError handling
│   │   ├── components/
│   │   │   ├── SeverityTrendChart.tsx     # 30-day SVG line chart & provider summary tiles
│   │   │   ├── SymptomForm.tsx            # Symptom entry form with validation, lookup, & retry
│   │   │   └── SymptomTable.tsx           # Chronological table (latest entry at bottom)
│   │   ├── styles/main.css                # Clinical responsive design system
│   │   ├── types/symptom.ts               # Shared TypeScript interfaces
│   │   ├── utils/trendUtils.ts            # Form validation, display formatting, & 30-day alignment
│   │   ├── App.tsx                        # Dashboard state & patientId lookup coordinator
│   │   └── main.tsx
│   └── test/                              # Vitest frontend unit tests (trendUtils, symptomApi)
├── server/
│   ├── src/
│   │   ├── db/
│   │   │   ├── connectDb.js               # Mongoose connection lifecycle & status helpers
│   │   │   └── seed.js                    # Sample 30-day seed script for PAT-1001 (Maya Lin)
│   │   ├── errors/AppError.js             # Typed 400 / 404 / 409 / 503 operational errors
│   │   ├── models/
│   │   │   ├── Patient.js                 # Patient profile schema (unique patientId, required name)
│   │   │   └── SymptomLog.js              # Symptom log schema + unique (patientId, timestamp) index
│   │   ├── routes/symptomRoutes.js        # REST API endpoints
│   │   ├── services/
│   │   │   ├── patientService.js          # Patient lookup, upsert, & name enforcement
│   │   │   └── symptomService.js          # Log persistence, ascending sort, & 30-day aggregation
│   │   ├── validation/symptomValidator.js # Request payload & boundary validation
│   │   ├── app.js                         # Express app factory & SPA static serving
│   │   └── index.js                       # Production/dev server entrypoint
│   └── test/                              # Node.js unit, route, & MongoDB integration tests
├── .env.example
├── package.json
├── render.yaml                            # Render Blueprint deployment configuration
├── tsconfig.json
└── vite.config.ts
```

---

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

Populate 12 realistic logs over the last 30 days for `PAT-1001` (**Maya Lin**):

```bash
npm run seed
```

*(You can also click **Load Sample (PAT-1001)** directly in the web UI.)*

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

Live deployment: **[https://healthtrack-twcq.onrender.com/](https://healthtrack-twcq.onrender.com/)**

This repository includes a [`render.yaml`](render.yaml) Blueprint for Render:
1. Create a **Web Service** or **Blueprint** on [Render](https://dashboard.render.com) connected to `https://github.com/sage106/healthtrack`.
2. Build Command: `npm install --include=dev && npm run build`
3. Start Command: `npm start`
4. Health Check Path: `/api/health`
5. Set `MONGODB_URI` in Render Environment Variables and allow Render's outbound connections in MongoDB Atlas **Network Access**.

---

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

---

## Testing

Run all backend and frontend automated tests:

```bash
npm test
```

- `npm run test:server`: Runs **15 tests** across validation, HTTP routes, ascending sort, duplicate/error handling, and real Mongoose + `mongodb-memory-server` 30-day aggregation (`node --test`).
- `npm run test:client`: Runs **10 tests** across form validation, 30-day series alignment, and API network/server error handling (`vitest run`).

---

## Key Architectural Decisions

1. **MERN Stack with MongoDB Atlas (`mongoose` + Express + React/TypeScript + Node.js)**:
   - Uses cloud-hosted persistent storage (MongoDB Atlas), a structured REST API with strict boundary validation, and a strongly typed React UI served from one Express process in production (`npm run build && npm start`).
2. **Normalized `Patient` and `SymptomLog` Collections**:
   - Storing patient names in a separate `patients` collection keyed by unique `patientId` avoids duplicating `patientName` across every symptom document and keeps profile name updates consistent across all charts and tables.
3. **`patientId`-Only Lookup + Mandatory Patient Name**:
   - Because multiple patients can share the same name (e.g., two `"John Smith"` patients), lookup is strictly by `patientId`. Once a `patientId` is opened, the patient's name resolves automatically and displays paired with their ID (`Name (patientId)`) across the dashboard. New `patientId` submissions enforce a non-empty `patientName`.
4. **Unique Timestamps & Chronological Ascending Order**:
   - `SymptomLog` enforces a compound unique index `{ patientId: 1, timestamp: 1 }`. When `timestamp` is omitted, the service assigns a strictly increasing UTC millisecond timestamp so rapid sequential logs never collide. `GET` queries sort `{ timestamp: 1, _id: 1 }` so the UI table naturally renders the newest entry at the bottom.
5. **Custom Accessible SVG 30-Day Line Chart**:
   - Built a dependency-free SVG line chart backed by a MongoDB `$match` + `$group` aggregation pipeline, eliminating external chart CDN/runtime fragility while supporting keyboard focus and hover tooltips.
6. **Resilient Frontend Error Handling**:
   - `symptomApi.ts` classifies network outages, timeouts (`AbortController`), validation (`400`), conflicts (`409`), and database unavailability (`503`) into typed `ApiError` states. The form preserves user inputs on failure and provides one-click **Retry**.

---

## AI Usage & Developer Contributions

- **AI Tool Used**: **Antigravity** (powered by Gemini).
- **Parts Touched by AI**: Initial project scaffolding (`package.json`, `vite.config.ts`, `tsconfig.json`), Mongoose schema and aggregation boilerplate, Express validation/routing structure, React + TypeScript UI components, custom SVG trend chart, automated test suites (`node --test` and Vitest), and initial README drafting.
- **What I Directed, Built, Verified & Changed**:
  - **Stack & Cloud Database Direction**: Chose to upgrade the architecture from local SQLite to a full **MERN + MongoDB Atlas** stack so patient logs persist in a real cloud database.
  - **Patient Safety & Data Integrity Rules**: Proposed and enforced **Patient-ID-only search** (preventing wrong-patient selection when two patients share a name) alongside the rule that **every `patientId` must have a name** resolved automatically across all dashboard views once opened.
  - **Infrastructure, Secrets & Live Deployment**: Provisioned the MongoDB Atlas cluster, configured `.env` credentials and Atlas Network Access rules, created the public GitHub repository, and deployed and verified the production web service on **Render** ([https://healthtrack-twcq.onrender.com/](https://healthtrack-twcq.onrender.com/)).
  - **Code Review, Edge-Case Fixes & Testing**: Reviewed and tested all requirements end-to-end—verifying 5+ unique-timestamp logs per patient, ascending table ordering (latest at bottom), empty/whitespace and severity boundary validation, simulated network/server failure recovery, and the 30-day average severity trend chart—and refined edge cases including Windows ESM seed execution, exact unrounded 30-day weighted averaging, route deduplication, and `patientId` trimming.
