import { Router } from 'express';
import {
  getHospitalAvailability,
  getNearbyHospitals,
  updateHospitalAvailability,
} from '../controllers/emergencyHospitalController.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/nearby', getNearbyHospitals);
router.get('/:hospitalId/availability', getHospitalAvailability);
router.put(
  '/:hospitalId/availability',
  authenticate,
  requireRole('admin', 'hospital_admin'),
  updateHospitalAvailability
);

export default router;
