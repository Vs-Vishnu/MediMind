import { Router } from 'express';
import {
  chatWithAssistant,
  confirmPendingAction,
  listConversations,
  getConversationMessages,
  queryKnowledge,
  doctorAssistDraft,
} from '../controllers/aiController.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiters.js';

const router = Router();
router.use(authenticate, aiLimiter);

router.post('/chat', chatWithAssistant);
router.post('/confirm-action', requireRole('patient'), confirmPendingAction);
router.get('/conversations', listConversations);
router.get('/conversations/:id', getConversationMessages);
router.post('/rag/query', queryKnowledge);
router.post('/doctor-assist', requireRole('doctor'), doctorAssistDraft);

export default router;

