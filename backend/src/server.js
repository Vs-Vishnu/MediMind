import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { getRedisClient } from './config/redis.js';
import { ensureSeedData } from './services/seedService.js';
import { setSocketIO } from './services/notificationService.js';
import { verifyAccessToken } from './utils/jwt.js';
import { User } from './models/User.js';

async function bootstrap() {
  await connectDatabase(env.mongodbUri);
  console.log('[DB] Connected to MongoDB');

  getRedisClient();

  if (env.nodeEnv !== 'production') {
    const seedResult = await ensureSeedData();
    console.log('[Seed]', seedResult.message);
  }

  const app = createApp();
  const server = http.createServer(app);

  const io = new SocketIOServer(server, {
    cors: {
      origin: env.clientOrigin.split(',').map((o) => o.trim()),
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Unauthorized'));
      const payload = verifyAccessToken(token);
      socket.userId = payload.sub;
      socket.userRole = payload.role;
      return next();
    } catch {
      return next(new Error('Unauthorized'));
    }
  });

  io.on('connection', async (socket) => {
    socket.join(`user:${socket.userId}`);
    socket.join('emergency:public');
    if (socket.userRole === 'admin') {
      socket.join('role:admin');
    }
    if (socket.userRole === 'hospital_admin') {
      const u = await User.findById(socket.userId).select('hospitalId').lean();
      if (u?.hospitalId) {
        socket.join(`hospital:${u.hospitalId.toString()}`);
      }
    }
  });

  setSocketIO(io);

  server.listen(env.port, () => {
    console.log(`[MediMind Backend] Listening on http://localhost:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Startup Error]', err);
  process.exit(1);
});

