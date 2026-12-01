import { Router } from 'express';
import { ServiceUnavailableError, ValidationError } from '../errors/AppError.js';
import {
  getPatientById,
  requirePatientById,
  upsertPatient,
} from '../services/patientService.js';
import {
  createSymptomLog,
  getSeverityTrendsByPatient,
  getSymptomsByPatient,
} from '../services/symptomService.js';
import {
  validateCreateSymptomInput,
  validatePatientId,
  validateTrendDays,
  validateUpsertPatientInput,
} from '../validation/symptomValidator.js';

/**
 * Extracts and validates a patient ID or throws a ValidationError.
 *
 * @param {unknown} rawPatientId
 * @returns {string}
 */
function requireValidPatientId(rawPatientId) {
  const { value, error } = validatePatientId(rawPatientId);
  if (error || !value) {
    throw new ValidationError(error ?? 'Patient ID is required.', {
      patientId: error ?? 'Patient ID is required.',
    });
  }
  return value;
}

/**
 * Wraps an async route handler and forwards rejections to Express error middleware.
 *
 * @param {import('express').RequestHandler} handler
 * @returns {import('express').RequestHandler}
 */
function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

/**
 * Builds the Express router for HealthTrack symptom endpoints.
 *
 * @param {{
 *   createLog?: typeof createSymptomLog,
 *   getLogsByPatient?: typeof getSymptomsByPatient,
 *   getTrendsByPatient?: typeof getSeverityTrendsByPatient,
 *   isDbReady?: () => boolean,
 *   getDbStatus?: () => string,
 * }} [deps]
 */
export function createSymptomRouter(deps = {}) {
  const router = Router();
  const createLog = deps.createLog ?? createSymptomLog;
  const getLogsByPatient = deps.getLogsByPatient ?? getSymptomsByPatient;
  const getTrendsByPatient = deps.getTrendsByPatient ?? getSeverityTrendsByPatient;
  const getPatient = deps.getPatient ?? getPatientById;
  const requirePatient = deps.requirePatient ?? requirePatientById;
  const savePatient = deps.savePatient ?? upsertPatient;
  const isDbReady = deps.isDbReady ?? (() => true);
  const getDbStatus = deps.getDbStatus ?? (() => 'connected');

  router.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      database: getDbStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  // Guard data endpoints when MongoDB Atlas is not connected.
  router.use(['/symptoms', '/patients'], (_req, _res, next) => {
    if (!isDbReady()) {
      return next(new ServiceUnavailableError());
    }
    return next();
  });

  router.get(
    '/patients/:patientId',
    asyncHandler(async (req, res) => {
      const patientId = requireValidPatientId(req.params.patientId);
      const patient = await requirePatient(patientId);
      res.status(200).json(patient);
    })
  );

  router.put(
    '/patients/:patientId',
    asyncHandler(async (req, res) => {
      const validated = validateUpsertPatientInput(req.params.patientId, req.body);
      const saved = await savePatient(validated);
      res.status(200).json({
        message: 'Patient profile saved successfully.',
        data: saved,
      });
    })
  );

  router.post(
    '/symptoms',
    asyncHandler(async (req, res) => {
      const validated = validateCreateSymptomInput(req.body);
      const created = await createLog(validated);

      res.status(201).json({
        message: 'Symptom log recorded successfully.',
        data: created,
      });
    })
  );

  router.get(
    '/symptoms',
    asyncHandler(async (req, res) => {
      const patientId = requireValidPatientId(
        req.query.patientId ?? req.query.patient_id
      );
      const [logs, patient] = await Promise.all([
        getLogsByPatient(patientId),
        getPatient(patientId),
      ]);

      res.status(200).json({
        patientId,
        patientName: patient?.name ?? null,
        count: logs.length,
        logs,
      });
    })
  );

  router.get(
    '/patients/:patientId/symptoms',
    asyncHandler(async (req, res) => {
      const patientId = requireValidPatientId(req.params.patientId);
      const [logs, patient] = await Promise.all([
        getLogsByPatient(patientId),
        getPatient(patientId),
      ]);

      res.status(200).json({
        patientId,
        patientName: patient?.name ?? null,
        count: logs.length,
        logs,
      });
    })
  );

  router.get(
    '/patients/:patientId/trends',
    asyncHandler(async (req, res) => {
      const patientId = requireValidPatientId(req.params.patientId);
      const days = validateTrendDays(req.query.days, 30);
      const [trends, patient] = await Promise.all([
        getTrendsByPatient(patientId, days),
        getPatient(patientId),
      ]);

      res.status(200).json({
        ...trends,
        patientName: patient?.name ?? null,
      });
    })
  );

  return router;
}
