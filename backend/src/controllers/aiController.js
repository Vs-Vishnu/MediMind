import {
  Conversation,
  Message,
  Doctor,
  Patient,
  MedicalReport,
  AIInteraction,
  Consultation,
} from '../models/index.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { aiChatSchema } from '../validators/schemas.js';
import {
  orchestrateAgentChat,
  queryMedicalRag,
  generateDoctorNoteDraft,
} from '../services/aiBridgeService.js';
import { bookAppointmentSafely } from '../services/appointmentService.js';

export const chatWithAssistant = asyncHandler(async (req, res) => {
  const startMs = Date.now();
  const { conversationId, message, language, voiceTranscript, reportId } =
    aiChatSchema.parse(req.body);

  let conversation = null;
  if (conversationId) {
    conversation = await Conversation.findOne({
      _id: conversationId,
      userId: req.user._id,
    });
  }
  if (!conversation) {
    conversation = await Conversation.create({
      userId: req.user._id,
      title: message.slice(0, 60),
      language,
      contextScope: req.user.role === 'doctor' ? 'doctor' : req.user.role === 'admin' ? 'admin' : 'patient',
    });
  }

  const userMsg = await Message.create({
    conversationId: conversation._id,
    sender: 'user',
    content: message,
    language,
    voiceTranscript,
  });

  const historyDocs = await Message.find({ conversationId: conversation._id })
    .sort({ createdAt: -1 })
    .limit(8);
  const history = historyDocs
    .reverse()
    .map((m) => ({ role: m.sender, content: m.content }));

  // Scoped context only: verified doctors & optional explicitly referenced own report
  const verifiedDoctors = await Doctor.find({ verificationStatus: 'verified' })
    .populate('userId', 'firstName lastName')
    .limit(6);

  let reportContext = null;
  if (reportId && req.user.role === 'patient') {
    const patient = await Patient.findOne({ userId: req.user._id });
    const report = await MedicalReport.findOne({ _id: reportId, patientId: patient?._id });
    if (report) {
      reportContext = {
        title: report.title,
        category: report.category,
        parsedTests: report.parsedTests,
      };
    }
  }

  const aiResult = await orchestrateAgentChat({
    user: req.user,
    conversationId: conversation._id,
    message,
    language,
    history,
    availableDoctors: verifiedDoctors,
    reportContext,
  });

  const assistantMsg = await Message.create({
    conversationId: conversation._id,
    sender: 'assistant',
    agentName: aiResult.agentName || 'patient_assistant',
    content: aiResult.content,
    language,
    citations: aiResult.citations || [],
    safetyFlags: aiResult.safetyFlags || [],
    emergencyDetected: Boolean(aiResult.emergencyDetected),
    pendingAction: aiResult.pendingAction || null,
    mode: aiResult.mode || 'development_fallback',
  });

  conversation.activeAgent = assistantMsg.agentName;
  conversation.lastMessageAt = new Date();
  await conversation.save();

  await AIInteraction.create({
    userId: req.user._id,
    userRole: req.user.role,
    conversationId: conversation._id,
    agentName: assistantMsg.agentName,
    intent: assistantMsg.agentName,
    language,
    latencyMs: Date.now() - startMs,
    mode: assistantMsg.mode,
    emergencyDetected: assistantMsg.emergencyDetected,
    citationsCount: assistantMsg.citations.length,
    humanConfirmationRequired: Boolean(assistantMsg.pendingAction),
  });

  res.json({
    success: true,
    data: {
      conversation,
      userMessage: userMsg,
      assistantMessage: assistantMsg,
    },
  });
});

export const confirmPendingAction = asyncHandler(async (req, res) => {
  const { messageId, confirmed, doctorId, appointmentDate, startTime, reason } = req.body;
  const msg = await Message.findById(messageId);
  if (!msg) throw new AppError('Message not found.', 404, 'NOT_FOUND');

  const conv = await Conversation.findOne({ _id: msg.conversationId, userId: req.user._id });
  if (!conv) throw new AppError('Forbidden.', 403, 'FORBIDDEN');

  if (!confirmed) {
    msg.actionConfirmed = false;
    msg.pendingAction = null;
    await msg.save();
    return res.json({ success: true, message: 'Action declined by user.' });
  }

  let patient = await Patient.findOne({ userId: req.user._id });
  if (!patient) patient = await Patient.create({ userId: req.user._id });

  const appointment = await bookAppointmentSafely({
    patientId: patient._id,
    doctorId,
    appointmentDate,
    startTime,
    reason: reason || 'Booked via MediMind AI Assistant after explicit confirmation',
    bookedBy: 'ai_agent',
  });

  msg.actionConfirmed = true;
  await msg.save();

  res.status(201).json({ success: true, data: appointment });
});

export const listConversations = asyncHandler(async (req, res) => {
  const conversations = await Conversation.find({
    userId: req.user._id,
    isArchived: false,
  })
    .sort({ lastMessageAt: -1 })
    .limit(30);
  res.json({ success: true, data: conversations });
});

export const getConversationMessages = asyncHandler(async (req, res) => {
  const conv = await Conversation.findOne({
    _id: req.params.id,
    userId: req.user._id,
  });
  if (!conv) throw new AppError('Conversation not found.', 404, 'NOT_FOUND');
  const messages = await Message.find({ conversationId: conv._id }).sort({ createdAt: 1 });
  res.json({ success: true, data: { conversation: conv, messages } });
});

export const queryKnowledge = asyncHandler(async (req, res) => {
  const { query, language = 'en' } = req.body;
  if (!query) throw new AppError('query is required.', 400, 'VALIDATION_ERROR');
  const result = await queryMedicalRag({ query, language });
  res.json({ success: true, data: result });
});

export const doctorAssistDraft = asyncHandler(async (req, res) => {
  const { appointmentId, chiefComplaint } = req.body;
  const doctor = await Doctor.findOne({ userId: req.user._id });
  if (!doctor) throw new AppError('Doctor profile not found.', 404, 'NOT_FOUND');

  const consultation = await Consultation.findOne({
    appointmentId,
    doctorId: doctor._id,
  });
  const patientId = consultation?.patientId || req.body.patientId;
  const patient = await Patient.findById(patientId).populate('userId', 'firstName lastName');
  const reports = patient
    ? await MedicalReport.find({ patientId: patient._id }).sort({ reportDate: -1 }).limit(3)
    : [];

  const summaryStr = patient
    ? `${patient.userId?.firstName} ${patient.userId?.lastName}, Blood Group: ${patient.bloodGroup}, Allergies: ${(patient.allergies || []).join(', ') || 'None reported'}, Conditions: ${(patient.chronicConditions || []).join(', ') || 'None reported'}`
    : 'Patient summary unavailable';

  const draft = await generateDoctorNoteDraft({
    patientSummary: summaryStr,
    chiefComplaint: chiefComplaint || consultation?.chiefComplaint || '',
    recentReports: reports,
  });

  if (consultation) {
    consultation.aiDraftNotes = draft.draftNotes;
    consultation.aiDraftApproved = false;
    await consultation.save();
  }

  res.json({ success: true, data: draft });
});

