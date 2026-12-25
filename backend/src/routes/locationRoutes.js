import { Router } from 'express';
import {
  geocodeLocationQuery,
  getCurrentUserLocation,
  updateUserLocation,
} from '../controllers/locationHospitalController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/geocode', geocodeLocationQuery);
router.post('/update', authenticate, updateUserLocation);
router.get('/current', authenticate, getCurrentUserLocation);

export default router;
