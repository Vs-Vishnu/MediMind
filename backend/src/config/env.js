import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const devFallbackSecret = (label) =>
  crypto.createHash('sha256').update(`medimind-dev-${label}`).digest('hex');

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/medimind_ai',
  redisUrl: process.env.REDIS_URL || '',
  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET || devFallbackSecret('jwt-access'),
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET || devFallbackSecret('jwt-refresh'),
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  phiEncryptionKey:
    process.env.PHI_ENCRYPTION_KEY || devFallbackSecret('phi-aes256-key'),
  internalAiSecret:
    process.env.INTERNAL_AI_SECRET || devFallbackSecret('internal-ai'),
  aiServiceUrl: process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000',
  uploadMaxBytes: Number(process.env.UPLOAD_MAX_BYTES || 10 * 1024 * 1024),
  uploadDir: path.resolve(
    process.cwd(),
    process.env.UPLOAD_DIR || './uploads'
  ),
};

