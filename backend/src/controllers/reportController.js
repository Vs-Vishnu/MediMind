import fs from 'fs';
import { MedicalReport, Patient, FamilyMember } from '../models/index.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { inspectUploadedFile } from '../middleware/upload.js';
import { analyzeMedicalReportFile } from '../services/aiBridgeService.js';
import { buildReportSummaryPdfBuffer } from '../services/pdfSummaryService.js';
import { createAndEmitNotification } from '../services/notificationService.js';
import { recordAudit } from '../services/auditService.js';

export const uploadReport = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('Please attach a PDF, JPG, JPEG, or PNG medical report.', 400, 'FILE_REQUIRED');
  }

  let patient = await Patient.findOne({ userId: req.user._id });
  if (!patient) patient = await Patient.create({ userId: req.user._id });

  const { title, category, familyMemberId, reportDate } = req.body;
  if (familyMemberId) {
    const member = await FamilyMember.findOne({
      _id: familyMemberId,
      primaryUserId: req.user._id,
      consentGranted: true,
    });
    if (!member) {
      fs.unlinkSync(req.file.path);
      throw new AppError('Authorized family member profile not found.', 403, 'FORBIDDEN');
    }
  }

  const { checksumSha256, scanStatus } = inspectUploadedFile(
    req.file.path,
    req.file.mimetype
  );

  const analysis = await analyzeMedicalReportFile({
    filePath: req.file.path,
    fileName: req.file.originalname,
    mimeType: req.file.mimetype,
    category: category || 'General Laboratory Reports',
    language: req.user.preferredLanguage || 'en',
  });

  const report = await MedicalReport.create({
    patientId: patient._id,
    familyMemberId: familyMemberId || null,
    uploadedBy: req.user._id,
    title: title || req.file.originalname,
    category: category || 'General Laboratory Reports',
    fileName: req.file.originalname,
    mimeType: req.file.mimetype,
    fileSize: req.file.size,
    storageKey: req.file.filename,
    checksumSha256,
    scanStatus,
    extractedText: analysis.extractedText || '',
    parsedTests: analysis.parsedTests || [],
    aiSummary: analysis.aiSummary || '',
    aiSummaryTa: analysis.aiSummaryTa || '',
    analysisMode: analysis.analysisMode || 'development_fallback',
    isVerifiedMedicalAnalysis: Boolean(analysis.isVerifiedMedicalAnalysis),
    reportDate: reportDate ? new Date(reportDate) : new Date(),
  });

  await createAndEmitNotification({
    userId: req.user._id,
    type: 'report',
    title: 'Medical Report Analyzed',
    titleTa: 'மருத்துவ அறிக்கை பகுப்பாய்வு செய்யப்பட்டது',
    message: `"${report.title}" has been processed (${report.parsedTests.length} test parameters extracted).`,
    actionUrl: '/patient/reports',
  });

  await recordAudit({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'MEDICAL_REPORT_UPLOADED',
    resourceType: 'MedicalReport',
    resourceId: report._id,
    ipAddress: req.ip,
  });

  res.status(201).json({ success: true, data: report });
});

export const listReports = asyncHandler(async (req, res) => {
  const patient = await Patient.findOne({ userId: req.user._id });
  if (!patient) return res.json({ success: true, data: [] });

  const filter = { patientId: patient._id };
  if (req.query.category) filter.category = req.query.category;
  if (req.query.familyMemberId) filter.familyMemberId = req.query.familyMemberId;

  const reports = await MedicalReport.find(filter).sort({ reportDate: -1 });
  res.json({ success: true, data: reports });
});

export const getReportById = asyncHandler(async (req, res) => {
  const report = await MedicalReport.findById(req.params.id);
  if (!report) throw new AppError('Medical report not found.', 404, 'NOT_FOUND');

  if (req.user.role === 'patient') {
    const patient = await Patient.findOne({ userId: req.user._id });
    if (!patient || report.patientId.toString() !== patient._id.toString()) {
      throw new AppError('Forbidden.', 403, 'FORBIDDEN');
    }
  }

  res.json({ success: true, data: report });
});

export const compareReport = asyncHandler(async (req, res) => {
  const current = await MedicalReport.findById(req.params.id);
  if (!current) throw new AppError('Medical report not found.', 404, 'NOT_FOUND');

  if (req.user.role === 'patient') {
    const patient = await Patient.findOne({ userId: req.user._id });
    if (!patient || current.patientId.toString() !== patient._id.toString()) {
      throw new AppError('Forbidden.', 403, 'FORBIDDEN');
    }
  }

  const previous = await MedicalReport.findOne({
    patientId: current.patientId,
    _id: { $ne: current._id },
    category: current.category,
    reportDate: { $lte: current.reportDate },
  }).sort({ reportDate: -1 });

  if (!previous) {
    return res.json({
      success: true,
      data: {
        currentReportId: current._id,
        previousReportId: null,
        comparisons: [],
        message: 'No earlier report in the same category was found for comparison.',
      },
    });
  }

  const prevMap = new Map(
    (previous.parsedTests || []).map((t) => [t.testName.toLowerCase(), t])
  );

  const comparisons = (current.parsedTests || []).map((curTest) => {
    const prevTest = prevMap.get(curTest.testName.toLowerCase());
    let delta = null;
    let trend = 'no_prior_data';
    if (
      prevTest &&
      typeof curTest.numericValue === 'number' &&
      typeof prevTest.numericValue === 'number'
    ) {
      delta = Number((curTest.numericValue - prevTest.numericValue).toFixed(2));
      trend = delta > 0 ? 'increased' : delta < 0 ? 'decreased' : 'unchanged';
    }
    return {
      testName: curTest.testName,
      unit: curTest.unit,
      currentValue: curTest.result,
      currentStatus: curTest.status,
      previousValue: prevTest ? prevTest.result : null,
      previousStatus: prevTest ? prevTest.status : null,
      delta,
      trend,
    };
  });

  res.json({
    success: true,
    data: {
      currentReportId: current._id,
      currentTitle: current.title,
      currentDate: current.reportDate,
      previousReportId: previous._id,
      previousTitle: previous.title,
      previousDate: previous.reportDate,
      comparisons,
    },
  });
});

export const downloadReportSummaryPdf = asyncHandler(async (req, res) => {
  const report = await MedicalReport.findById(req.params.id);
  if (!report) throw new AppError('Medical report not found.', 404, 'NOT_FOUND');

  if (req.user.role === 'patient') {
    const patient = await Patient.findOne({ userId: req.user._id });
    if (!patient || report.patientId.toString() !== patient._id.toString()) {
      throw new AppError('Forbidden.', 403, 'FORBIDDEN');
    }
  }

  const pdfBuffer = await buildReportSummaryPdfBuffer(
    report,
    `${req.user.firstName} ${req.user.lastName}`
  );

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="medimind-report-${report._id}.pdf"`
  );
  res.send(pdfBuffer);
});

export const deleteReport = asyncHandler(async (req, res) => {
  const patient = await Patient.findOne({ userId: req.user._id });
  const report = await MedicalReport.findOneAndDelete({
    _id: req.params.id,
    ...(req.user.role === 'patient' ? { patientId: patient?._id } : {}),
  });
  if (!report) throw new AppError('Medical report not found.', 404, 'NOT_FOUND');
  res.json({ success: true, message: 'Medical report deleted.' });
});

