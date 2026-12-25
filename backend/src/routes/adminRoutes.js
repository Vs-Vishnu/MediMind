import { Router } from 'express';
import {
  getAdminAnalytics,
  listUsers,
  toggleUserActive,
  verifyDoctor,
  listHospitals,
  createHospital,
  listDepartments,
  createDepartment,
  listAuditLogs,
  ingestRagDocument,
} from '../controllers/adminController.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();

// Public directory read for hospitals/departments
router.get('/hospitals', listHospitals);
router.get('/departments', listDepartments);

// Strictly admin-only management routes
router.use(authenticate, requireRole('admin'));
router.get('/analytics', getAdminAnalytics);
router.get('/users', listUsers);
router.patch('/users/:id/active', toggleUserActive);
router.patch('/doctors/:id/verify', verifyDoctor);
router.post('/hospitals', createHospital);
router.post('/departments', createDepartment);
router.get('/audit-logs', listAuditLogs);
router.post('/rag/ingest', ingestRagDocument);

export default router;

