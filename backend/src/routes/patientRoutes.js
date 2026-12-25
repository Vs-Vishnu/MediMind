import { Router } from 'express';
import {
  getMyPatientProfile,
  updateMyPatientProfile,
  updateConsentSettings,
  listMedicalRecords,
  addMedicalRecord,
  listFamilyMembers,
  addFamilyMember,
  updateFamilyMember,
  deleteFamilyMember,
  requestDataDeletion,
} from '../controllers/patientController.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(authenticate, requireRole('patient'));

router.get('/me', getMyPatientProfile);
router.put('/me', updateMyPatientProfile);
router.put('/consent', updateConsentSettings);
router.delete('/me/data', requestDataDeletion);

router.get('/records', listMedicalRecords);
router.post('/records', addMedicalRecord);

router.get('/family', listFamilyMembers);
router.post('/family', addFamilyMember);
router.put('/family/:id', updateFamilyMember);
router.delete('/family/:id', deleteFamilyMember);

export default router;

