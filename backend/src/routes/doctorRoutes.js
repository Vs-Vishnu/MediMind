import { Router } from 'express';
import {
  listDoctors,
  getDoctorById,
  getDoctorSlots,
  getMyDoctorProfile,
  updateMyDoctorProfile,
  updateMyAvailability,
  getAuthorizedPatientHistory,
  upsertConsultation,
  approveAiDraft,
  createPrescription,
} from '../controllers/doctorController.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();

// Public discovery routes
router.get('/', listDoctors);
router.get('/:id/slots', getDoctorSlots);

// Authenticated doctor workspace routes
router.get('/me/profile', authenticate, requireRole('doctor'), getMyDoctorProfile);
router.put('/me/profile', authenticate, requireRole('doctor'), updateMyDoctorProfile);
router.put('/me/availability', authenticate, requireRole('doctor'), updateMyAvailability);
router.get(
  '/me/patients/:patientId',
  authenticate,
  requireRole('doctor'),
  getAuthorizedPatientHistory
);
router.post('/consultations', authenticate, requireRole('doctor'), upsertConsultation);
router.patch(
  '/consultations/:id/approve-draft',
  authenticate,
  requireRole('doctor'),
  approveAiDraft
);
router.post(
  '/consultations/:id/prescriptions',
  authenticate,
  requireRole('doctor'),
  createPrescription
);

// Public single doctor detail (keep after /me/* routes)
router.get('/:id', getDoctorById);

export default router;

