import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Connects Mongoose to MongoDB Atlas (or an injected test URI).
 *
 * @param {string} uri - MongoDB connection string.
 * @returns {Promise<typeof mongoose>}
 */
export async function connectDb(uri) {
  if (!uri || typeof uri !== 'string' || !uri.trim()) {
    throw new Error(
      'MONGODB_URI is not configured. Copy .env.example to .env and set your MongoDB Atlas connection string.'
    );
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri.trim(), {
    serverSelectionTimeoutMS: 10000,
  });

  return mongoose;
}

/**
 * Closes the active Mongoose connection if open.
 *
 * @returns {Promise<void>}
 */
export async function disconnectDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

/**
 * Returns a human-readable database connection status string.
 *
 * @returns {'disconnected'|'connected'|'connecting'|'disconnecting'}
 */
export function getDatabaseStatus() {
  return READY_STATE_LABELS[mongoose.connection.readyState] ?? 'disconnected';
}

/**
 * Checks whether Mongoose currently has an active connection.
 *
 * @returns {boolean}
 */
export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}
