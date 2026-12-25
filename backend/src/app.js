import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env } from './config/env.js';
import { generalLimiter } from './middleware/rateLimiters.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/authRoutes.js';
import patientRoutes from './routes/patientRoutes.js';
import doctorRoutes from './routes/doctorRoutes.js';
import appointmentRoutes from './routes/appointmentRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import emergencyHospitalRoutes from './routes/emergencyHospitalRoutes.js';
import emergencyRoutes from './routes/emergencyRoutes.js';
import hospitalDiscoveryRoutes from './routes/hospitalDiscoveryRoutes.js';
import locationRoutes from './routes/locationRoutes.js';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: env.clientOrigin.split(',').map((o) => o.trim()),
      credentials: true,
    })
  );
  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
    app.use('/api', generalLimiter);
  }

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      service: 'medimind-backend',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/patients', patientRoutes);
  app.use('/api/v1/doctors', doctorRoutes);
  app.use('/api/v1/appointments', appointmentRoutes);
  app.use('/api/v1/reports', reportRoutes);
  app.use('/api/v1/ai', aiRoutes);
  app.use('/api/v1/notifications', notificationRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/emergency-hospitals', emergencyHospitalRoutes);
  app.use('/api/v1/emergency', emergencyRoutes);
  app.use('/api/v1/hospitals', hospitalDiscoveryRoutes);
  app.use('/api/v1/location', locationRoutes);
  app.use('/api/hospitals', hospitalDiscoveryRoutes);
  app.use('/api/location', locationRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

