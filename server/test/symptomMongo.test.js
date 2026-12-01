import assert from 'node:assert/strict';
import test from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDb, disconnectDb } from '../src/db/connectDb.js';
import { ConflictError, ValidationError } from '../src/errors/AppError.js';
import { Patient } from '../src/models/Patient.js';
import { SymptomLog } from '../src/models/SymptomLog.js';
import { getPatientById } from '../src/services/patientService.js';
import {
  createSymptomLog,
  getSeverityTrendsByPatient,
  getSymptomsByPatient,
} from '../src/services/symptomService.js';

test('Mongoose SymptomLog & Patient enforce patient names, allow duplicate names across IDs, sort ascending, and aggregate 30-day trends', async () => {
  const mongod = await MongoMemoryServer.create();

  try {
    await connectDb(mongod.getUri());
    await Promise.all([Patient.syncIndexes(), SymptomLog.syncIndexes()]);

    const patientId = 'PAT-MONGO-1';
    const refNow = new Date('2026-12-01T12:00:00.000Z');

    // Rejects unregistered patient without patientName
    await assert.rejects(
      () =>
        createSymptomLog({
          patientId,
          description: 'Missing name check',
          severity: 5,
          timestamp: new Date('2026-11-20T09:00:00.000Z'),
        }),
      (err) => err instanceof ValidationError
    );

    const fixtures = [
      { patientId, patientName: 'John Smith', description: 'Old log outside 30d', severity: 9, timestamp: new Date('2026-10-15T10:00:00.000Z') },
      { patientId, description: 'Day 25 headache', severity: 6, timestamp: new Date('2026-11-20T09:00:00.000Z') },
      { patientId, description: 'Day 28 morning nausea', severity: 4, timestamp: new Date('2026-11-28T08:00:00.000Z') },
      { patientId, description: 'Day 28 evening fever', severity: 8, timestamp: new Date('2026-11-28T20:00:00.000Z') },
      { patientId, description: 'Day 29 fatigue', severity: 5, timestamp: new Date('2026-11-29T14:00:00.000Z') },
      { patientId, description: 'Today mild soreness', severity: 2, timestamp: new Date('2026-12-01T08:00:00.000Z') },
    ];

    for (const entry of fixtures) {
      await createSymptomLog(entry);
    }

    // Two distinct patientIds may share the same patientName without conflict
    await createSymptomLog({
      patientId: 'PAT-MONGO-2',
      patientName: 'John Smith',
      description: 'Second John Smith mild cough',
      severity: 3,
      timestamp: new Date('2026-12-01T09:00:00.000Z'),
    });

    const p1 = await getPatientById(patientId);
    const p2 = await getPatientById('PAT-MONGO-2');
    assert.equal(p1?.name, 'John Smith');
    assert.equal(p2?.name, 'John Smith');

    // Verify duplicate (patientId, timestamp) raises ConflictError
    await assert.rejects(
      () => createSymptomLog(fixtures[1]),
      (err) => err instanceof ConflictError
    );

    // Verify ascending chronological retrieval of all 6 logs
    const logs = await getSymptomsByPatient(patientId);
    assert.equal(logs.length, 6);
    assert.deepEqual(
      logs.map((l) => l.timestamp),
      [
        '2026-10-15T10:00:00.000Z',
        '2026-11-20T09:00:00.000Z',
        '2026-11-28T08:00:00.000Z',
        '2026-11-28T20:00:00.000Z',
        '2026-11-29T14:00:00.000Z',
        '2026-12-01T08:00:00.000Z',
      ]
    );

    // Verify MongoDB $group aggregation averages same-day entries and excludes >30d log
    const trends = await getSeverityTrendsByPatient(patientId, 30, SymptomLog, refNow);
    assert.equal(trends.summary.totalLogs, 6);
    assert.equal(trends.summary.windowLogsCount, 5);
    assert.equal(trends.points.length, 4);

    const nov28 = trends.points.find((p) => p.date === '2026-11-28');
    assert.deepEqual(nov28, {
      date: '2026-11-28',
      averageSeverity: 6,
      minSeverity: 4,
      maxSeverity: 8,
      count: 2,
    });
  } finally {
    await disconnectDb();
    await mongod.stop();
  }
});
