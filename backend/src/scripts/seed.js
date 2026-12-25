import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { ensureSeedData } from '../services/seedService.js';

async function run() {
  await connectDatabase(env.mongodbUri);
  const result = await ensureSeedData();
  console.log('[Seed]', result.message);
  await disconnectDatabase();
}

run().catch((err) => {
  console.error('[Seed Error]', err);
  process.exit(1);
});

