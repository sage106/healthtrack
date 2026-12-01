import 'dotenv/config';
import { createApp } from './app.js';
import { connectDb, disconnectDb } from './db/connectDb.js';

const PORT = Number(process.env.PORT) || 3000;
const MONGODB_URI = process.env.MONGODB_URI;

async function startServer() {
  try {
    await connectDb(MONGODB_URI);
    console.log('Connected to MongoDB Atlas.');
  } catch (err) {
    console.error('Failed to connect to MongoDB Atlas:', err.message);
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`HealthTrack server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = async (signal) => {
    console.log(`Received ${signal}. Closing server...`);
    server.close(async () => {
      await disconnectDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();
