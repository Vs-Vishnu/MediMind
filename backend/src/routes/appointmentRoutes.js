import { Router } from 'express';
import {
  listAppointments,
  createAppointment,
  rescheduleAppointment,
  cancelAppointment,
  updateAppointmentStatus,
} from '../controllers/appointmentController.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

router.get('/', requireRole('patient', 'doctor', 'admin'), listAppointments);
router.post('/', requireRole('patient'), createAppointment);
router.patch('/:id/reschedule', requireRole('patient', 'admin'), rescheduleAppointment);
router.patch('/:id/cancel', requireRole('patient', 'doctor', 'admin'), cancelAppointment);
router.patch('/:id/status', requireRole('doctor', 'admin'), updateAppointmentStatus);

export default router;

