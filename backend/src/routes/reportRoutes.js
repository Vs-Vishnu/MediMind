import { Router } from 'express';
import {
  uploadReport,
  listReports,
  getReportById,
  compareReport,
  downloadReportSummaryPdf,
  deleteReport,
} from '../controllers/reportController.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { uploadMedicalFile } from '../middleware/upload.js';

const router = Router();
router.use(authenticate);

router.get('/', requireRole('patient'), listReports);
router.post(
  '/upload',
  requireRole('patient'),
  uploadMedicalFile.single('report'),
  uploadReport
);
router.get('/:id', requireRole('patient', 'doctor', 'admin'), getReportById);
router.get('/:id/compare', requireRole('patient', 'doctor'), compareReport);
router.get('/:id/summary-pdf', requireRole('patient', 'doctor'), downloadReportSummaryPdf);
router.delete('/:id', requireRole('patient'), deleteReport);

export default router;

