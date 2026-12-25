import { Router } from 'express';
import {
  getDirectionsToHospital,
  getHospitalAvailabilityById,
  getHospitalDetailsById,
  getNearbyHospitalsV2,
} from '../controllers/locationHospitalController.js';
import { updateHospitalAvailability } from '../controllers/emergencyHospitalController.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/nearby', getNearbyHospitalsV2);
router.get('/directions', getDirectionsToHospital);
router.get('/:id', getHospitalDetailsById);
router.get('/:id/availability', getHospitalAvailabilityById);
router.put(
  '/:hospitalId/availability',
  authenticate,
  requireRole('admin', 'hospital_admin'),
  updateHospitalAvailability
);

export default router;
