import { Router } from 'express';
import {
  addEmergencyContact,
  confirmAmbulanceByProvider,
  confirmPatientSafe,
  deleteEmergencyContact,
  evaluateSensorEvent,
  getMonitoringPreferences,
  listEmergencyContacts,
  listEmergencyIncidents,
  triggerEmergencySos,
  updateEmergencyContact,
  updateIncidentStatus,
  updateMonitoringPreferences,
} from '../controllers/emergencyController.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiters.js';

const router = Router();
router.use(authenticate);

// Patient emergency settings & contacts
router.get('/monitoring-prefs', requireRole('patient'), getMonitoringPreferences);
router.put('/monitoring-prefs', requireRole('patient'), updateMonitoringPreferences);
router.get('/contacts', requireRole('patient'), listEmergencyContacts);
router.post('/contacts', requireRole('patient'), addEmergencyContact);
router.put('/contacts/:id', requireRole('patient'), updateEmergencyContact);
router.delete('/contacts/:id', requireRole('patient'), deleteEmergencyContact);

// Sensor & SOS triggers (rate-limited)
router.post('/sensor-events', requireRole('patient'), aiLimiter, evaluateSensorEvent);
router.post('/sos', requireRole('patient'), aiLimiter, triggerEmergencySos);
router.post('/incidents/:id/confirm-safe', requireRole('patient'), confirmPatientSafe);

// Incident coordination (Patient sees own, Hospital Admin sees hospital's, Admin sees all)
router.get('/incidents', requireRole('patient', 'hospital_admin', 'admin'), listEmergencyIncidents);
router.patch(
  '/incidents/:id/status',
  requireRole('hospital_admin', 'admin'),
  updateIncidentStatus
);
router.post(
  '/incidents/:id/ambulance-confirm',
  requireRole('admin', 'hospital_admin'),
  confirmAmbulanceByProvider
);

export default router;
