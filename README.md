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
