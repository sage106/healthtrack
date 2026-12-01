import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import {
  getPatientById,
  requirePatientById,
  upsertPatient,
} from '../src/services/patientService.js';
import {
  createSymptomLog,
  getSeverityTrendsByPatient,
  getSymptomsByPatient,
} from '../src/services/symptomService.js';

/**
 * Lightweight in-memory Mongoose-compatible Patient store for fast HTTP route testing.
 */
function createInMemoryPatientModel() {
  const patients = new Map();

  return {
    findOne(filter) {
      const match = patients.get(filter.patientId) ?? null;
      return {
        lean: async () => (match ? { ...match } : null),
      };
    },
    async create(payload) {
      if (patients.has(payload.patientId)) {
        const dupErr = new Error('E11000 duplicate key error');
        dupErr.code = 11000;
        throw dupErr;
      }
      const now = new Date();
      const doc = {
        patientId: payload.patientId,
        name: payload.name,
        createdAt: now,
        updatedAt: now,
      };
      patients.set(payload.patientId, doc);
      return doc;
    },
    findOneAndUpdate(filter, update) {
      const existing = patients.get(filter.patientId);
      const now = new Date();
      const doc = existing
        ? { ...existing, name: update.$set.name, updatedAt: now }
        : {
            patientId: update.$setOnInsert.patientId,
            name: update.$set.name,
            createdAt: now,
            updatedAt: now,
          };
      patients.set(filter.patientId, doc);
      return {
        lean: async () => ({ ...doc }),
      };
    },
  };
}

/**
 * Lightweight in-memory Mongoose-compatible SymptomLog store for fast HTTP route testing.
 */
function createInMemorySymptomModel() {
  const docs = [];
  let seq = 1;

  function compareAsc(a, b) {
    const timeDiff = a.timestamp.getTime() - b.timestamp.getTime();
    if (timeDiff !== 0) return timeDiff;
    return a._id.localeCompare(b._id);
  }

  function makeQuery(rows) {
    let sortSpec = null;
    const query = {
      sort(spec) {
        sortSpec = spec;
        return query;
      },
      select() {
        return query;
      },
      lean() {
        const copy = rows.map((r) => ({ ...r }));
        if (sortSpec?.timestamp === 1) {
          copy.sort(compareAsc);
        } else if (sortSpec?.timestamp === -1) {
          copy.sort((a, b) => -compareAsc(a, b));
        }
        return Promise.resolve(copy);
      },
    };
    return query;
  }

  return {
    async create(payload) {
      const ts = new Date(payload.timestamp);
      const duplicate = docs.some(
        (d) =>
          d.patientId === payload.patientId &&
          d.timestamp.getTime() === ts.getTime()
      );
      if (duplicate) {
        const dupErr = new Error('E11000 duplicate key error');
        dupErr.code = 11000;
        throw dupErr;
      }

      const record = {
        _id: String(seq++).padStart(24, '0'),
        patientId: payload.patientId,
        description: payload.description,
        severity: payload.severity,
        timestamp: ts,
        createdAt: new Date(),
      };
      docs.push(record);
      return record;
    },
    find(filter) {
      const matched = docs.filter((d) => d.patientId === filter.patientId);
      return makeQuery(matched);
    },
    findOne(filter) {
      const matched = docs.filter((d) => d.patientId === filter.patientId);
      const query = makeQuery(matched);
      const baseLean = query.lean;
      query.lean = async () => {
        const list = await baseLean();
        return list[0] ?? null;
      };
      return query;
    },
    async aggregate(pipeline) {
      const matchStage = pipeline.find((s) => s.$match)?.$match ?? {};
      const groupStage = pipeline.find((s) => s.$group)?.$group ?? null;
      const sortStage = pipeline.find((s) => s.$sort)?.$sort ?? null;

      const matched = docs.filter((d) => {
        if (matchStage.patientId && d.patientId !== matchStage.patientId) {
          return false;
        }
        if (matchStage.timestamp) {
          const ts = d.timestamp.getTime();
          if (matchStage.timestamp.$gte && ts < matchStage.timestamp.$gte.getTime()) {
            return false;
          }
          if (matchStage.timestamp.$lte && ts > matchStage.timestamp.$lte.getTime()) {
            return false;
          }
        }
        return true;
      });

      if (!groupStage) return matched;

      const buckets = new Map();
      for (const item of matched) {
        const key =
          groupStage._id === null
            ? null
            : item.timestamp.toISOString().slice(0, 10);
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(item);
      }

      const grouped = [];
      for (const [key, items] of buckets.entries()) {
        const severities = items.map((i) => i.severity);
        const avg = severities.reduce((a, b) => a + b, 0) / severities.length;
        const row = { _id: key };
        if (groupStage.averageSeverity) row.averageSeverity = avg;
        if (groupStage.overallAverageSeverity) row.overallAverageSeverity = avg;
        if (groupStage.recent7DayAverage) row.recent7DayAverage = avg;
        if (groupStage.minSeverity) row.minSeverity = Math.min(...severities);
        if (groupStage.maxSeverity || groupStage.peakSeverity) {
          const maxVal = Math.max(...severities);
          if (groupStage.maxSeverity) row.maxSeverity = maxVal;
          if (groupStage.peakSeverity) row.peakSeverity = maxVal;
        }
        if (groupStage.count) row.count = items.length;
        if (groupStage.totalLogs) row.totalLogs = items.length;
        grouped.push(row);
      }

      if (sortStage?._id === 1) {
        grouped.sort((a, b) => String(a._id).localeCompare(String(b._id)));
      }
      return grouped;
    },
  };
}

function buildDeps(model, patientModel) {
  return {
    isDbReady: () => true,
    createLog: (input) => createSymptomLog(input, model, patientModel),
    getLogsByPatient: (pid) => getSymptomsByPatient(pid, model),
    getTrendsByPatient: (pid, days) =>
      getSeverityTrendsByPatient(pid, days, model),
    getPatient: (pid) => getPatientById(pid, patientModel),
    requirePatient: (pid) => requirePatientById(pid, patientModel),
    savePatient: (input) => upsertPatient(input, patientModel),
  };
}

async function withServer(options, run) {
  const app = createApp(options);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await run(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('requires patientName for a new patientId and resolves name on subsequent logs & lookups', async () => {
  const model = createInMemorySymptomModel();
  const patientModel = createInMemoryPatientModel();

  await withServer({ symptomDeps: buildDeps(model, patientModel) }, async (baseUrl) => {
    // Unknown patient returns 404
    const notFound = await fetch(`${baseUrl}/api/patients/PAT-NEW`);
    assert.equal(notFound.status, 404);

    // Submitting a symptom for an unregistered patient without a name fails with 400
    const missingName = await fetch(`${baseUrl}/api/symptoms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patientId: 'PAT-NEW',
        description: 'Headache',
        severity: 4,
      }),
    });
    assert.equal(missingName.status, 400);
    const missingNameJson = await missingName.json();
    assert.match(missingNameJson.error, /name is required/i);

    // First entry with patientName registers the patient
    const first = await fetch(`${baseUrl}/api/symptoms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patientId: 'PAT-NEW',
        patientName: 'Maya Lin',
        description: 'Headache',
        severity: 4,
      }),
    });
    assert.equal(first.status, 201);
    const firstJson = await first.json();
    assert.equal(firstJson.data.patientName, 'Maya Lin');

    // Subsequent entries for the registered patient succeed without repeating patientName
    const second = await fetch(`${baseUrl}/api/symptoms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patientId: 'PAT-NEW',
        description: 'Neck stiffness',
        severity: 3,
      }),
    });
    assert.equal(second.status, 201);

    // Two distinct patientIds can share the exact same patient name
    const sameNameOtherId = await fetch(`${baseUrl}/api/patients/PAT-OTHER`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Maya Lin' }),
    });
    assert.equal(sameNameOtherId.status, 200);
    const profileRes = await fetch(`${baseUrl}/api/patients/PAT-NEW`);
    assert.equal(profileRes.status, 200);
    const profileJson = await profileRes.json();
    assert.equal(profileJson.name, 'Maya Lin');
  });
});

test('stores 5+ logs with unique timestamps and returns them sorted ascending with patientName', async () => {
  const model = createInMemorySymptomModel();
  const patientModel = createInMemoryPatientModel();

  await withServer({ symptomDeps: buildDeps(model, patientModel) }, async (baseUrl) => {
    const entries = [
      { patientId: 'PAT-500', patientName: 'John Smith', description: 'Day 3 evening pain', severity: 6, timestamp: '2026-11-28T18:00:00.000Z' },
      { patientId: 'PAT-500', description: 'Day 1 morning headache', severity: 4, timestamp: '2026-11-26T08:00:00.000Z' },
      { patientId: 'PAT-500', description: 'Day 2 afternoon dizziness', severity: 7, timestamp: '2026-11-27T14:30:00.000Z' },
      { patientId: 'PAT-500', description: 'Day 5 mild fatigue', severity: 3, timestamp: '2026-11-30T09:15:00.000Z' },
      { patientId: 'PAT-500', description: 'Day 4 morning nausea', severity: 5, timestamp: '2026-11-29T07:45:00.000Z' },
    ];

    for (const payload of entries) {
      const res = await fetch(`${baseUrl}/api/symptoms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 201);
      const json = await res.json();
      assert.equal(json.message, 'Symptom log recorded successfully.');
      assert.equal(json.data.patientId, 'PAT-500');
      assert.equal(json.data.patientName, 'John Smith');
    }

    const listRes = await fetch(`${baseUrl}/api/symptoms?patientId=PAT-500`);
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();

    assert.equal(listJson.patientName, 'John Smith');
    assert.equal(listJson.count, 5);
    assert.deepEqual(
      listJson.logs.map((l) => l.timestamp),
      [
        '2026-11-26T08:00:00.000Z',
        '2026-11-27T14:30:00.000Z',
        '2026-11-28T18:00:00.000Z',
        '2026-11-29T07:45:00.000Z',
        '2026-11-30T09:15:00.000Z',
      ]
    );

    const dupRes = await fetch(`${baseUrl}/api/symptoms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entries[0]),
    });
    assert.equal(dupRes.status, 409);
  });
});

test('returns 400 validation errors for invalid payloads and malformed JSON', async () => {
  const model = createInMemorySymptomModel();
  const patientModel = createInMemoryPatientModel();

  await withServer({ symptomDeps: buildDeps(model, patientModel) }, async (baseUrl) => {
    const emptyDesc = await fetch(`${baseUrl}/api/symptoms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patientId: 'PAT-1',
        patientName: 'Alex Rivera',
        description: '   ',
        severity: 5,
      }),
    });
    assert.equal(emptyDesc.status, 400);
    const emptyDescJson = await emptyDesc.json();
    assert.match(emptyDescJson.error, /description/i);

    const badSeverity = await fetch(`${baseUrl}/api/symptoms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patientId: 'PAT-1',
        patientName: 'Alex Rivera',
        description: 'Cough',
        severity: 11,
      }),
    });
    assert.equal(badSeverity.status, 400);
    const badSeverityJson = await badSeverity.json();
    assert.match(badSeverityJson.error, /between 1 and 10/i);

    const badJson = await fetch(`${baseUrl}/api/symptoms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad-json',
    });
    assert.equal(badJson.status, 400);

    const missingPatientQuery = await fetch(`${baseUrl}/api/symptoms`);
    assert.equal(missingPatientQuery.status, 400);
  });
});

test('returns 503 when database connection is unavailable', async () => {
  await withServer(
    {
      symptomDeps: {
        isDbReady: () => false,
        getDbStatus: () => 'disconnected',
      },
    },
    async (baseUrl) => {
      const health = await fetch(`${baseUrl}/api/health`);
      assert.equal(health.status, 200);
      const healthJson = await health.json();
      assert.equal(healthJson.database, 'disconnected');

      const res = await fetch(`${baseUrl}/api/symptoms?patientId=PAT-1`);
      assert.equal(res.status, 503);
    }
  );
});

test('computes daily average severity trends for the trailing 30 days', async () => {
  const model = createInMemorySymptomModel();
  const patientModel = createInMemoryPatientModel();
  const refNow = new Date('2026-12-01T12:00:00.000Z');

  await createSymptomLog(
    {
      patientId: 'PAT-TREND',
      patientName: 'Samira Patel',
      description: 'Older than 30 days (excluded from 30d window)',
      severity: 9,
      timestamp: new Date('2026-10-20T09:00:00.000Z'),
    },
    model,
    patientModel
  );
  await createSymptomLog(
    {
      patientId: 'PAT-TREND',
      description: 'Morning headache',
      severity: 4,
      timestamp: new Date('2026-11-30T08:00:00.000Z'),
    },
    model,
    patientModel
  );
  await createSymptomLog(
    {
      patientId: 'PAT-TREND',
      description: 'Evening headache spike',
      severity: 8,
      timestamp: new Date('2026-11-30T20:00:00.000Z'),
    },
    model,
    patientModel
  );
  await createSymptomLog(
    {
      patientId: 'PAT-TREND',
      description: 'Mild fatigue',
      severity: 3,
      timestamp: new Date('2026-12-01T09:00:00.000Z'),
    },
    model,
    patientModel
  );

  const trends = await getSeverityTrendsByPatient('PAT-TREND', 30, model, refNow);

  assert.equal(trends.points.length, 2);
  assert.deepEqual(trends.points[0], {
    date: '2026-11-30',
    averageSeverity: 6,
    minSeverity: 4,
    maxSeverity: 8,
    count: 2,
  });
  assert.deepEqual(trends.points[1], {
    date: '2026-12-01',
    averageSeverity: 3,
    minSeverity: 3,
    maxSeverity: 3,
    count: 1,
  });
  assert.equal(trends.summary.totalLogs, 4);
  assert.equal(trends.summary.windowLogsCount, 3);
  assert.equal(trends.summary.windowAverageSeverity, 5);
  assert.equal(trends.summary.peakSeverity, 9);
});
