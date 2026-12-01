/**
 * Base operational error carrying an HTTP status code and optional structured details.
 */
export class AppError extends Error {
  /**
   * @param {string} message - Human-readable error message.
   * @param {number} [statusCode=500] - HTTP status code.
   * @param {Record<string, string>|null} [details=null] - Field-level validation details.
   */
  constructor(message, statusCode = 500, details = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.details = details;
  }
}

/**
 * Raised when client input fails request or domain validation.
 */
export class ValidationError extends AppError {
  constructor(message, details = null) {
    super(message, 400, details);
  }
}

/**
 * Raised when an entry conflicts with an existing unique (patientId, timestamp) log.
 */
export class ConflictError extends AppError {
  constructor(message = 'A symptom log already exists for this patient at the specified timestamp.') {
    super(message, 409);
  }
}

/**
 * Raised when a requested patient profile is not found.
 */
export class NotFoundError extends AppError {
  constructor(message = 'Patient record not found.') {
    super(message, 404);
  }
}

/**
 * Raised when the MongoDB Atlas connection is unavailable.
 */
export class ServiceUnavailableError extends AppError {
  constructor(message = 'Database service is currently unavailable. Please try again later.') {
    super(message, 503);
  }
}
