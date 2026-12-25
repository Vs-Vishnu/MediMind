import Redis from 'ioredis';
import { env } from './env.js';

let redisClient = null;
let redisReady = false;

export function getRedisClient() {
  if (redisClient || !env.redisUrl) return redisClient;

  redisClient = new Redis(env.redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    retryStrategy: () => null,
  });

  redisClient.on('ready', () => {
    redisReady = true;
  });
  redisClient.on('error', () => {
    redisReady = false;
  });

  redisClient.connect().catch(() => {
    redisReady = false;
  });

  return redisClient;
}

export function isRedisAvailable() {
  return redisReady;
}

