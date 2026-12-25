import mongoose from 'mongoose';

const parsedTestSchema = new mongoose.Schema(
  {
    testName: { type: String, required: true },
    result: { type: String, required: true },
    numericValue: { type: Number, default: null },
    unit: { type: String, default: '' },
    referenceRange: { type: String, default: 'Not supplied in report' },
    referenceMin: { type: Number, default: null },
    referenceMax: { type: Number, default: null },
    status: {
      type: String,
      enum: ['normal', 'attention', 'urgent', 'unknown'],
      default: 'unknown',
    },
    explanation: { type: String, default: '' },
    explanationTa: { type: String, default: '' },
  },
  { _id: false }
);

const medicalReportSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },
    familyMemberId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FamilyMember',
      default: null,
      index: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        'Complete Blood Count',
        'Blood Sugar',
        'Lipid Profile',
        'Thyroid Profile',
        'Liver Function Test',
        'Kidney Function Test',
        'General Laboratory Reports',
      ],
      default: 'General Laboratory Reports',
      index: true,
    },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    storageKey: { type: String, required: true },
    checksumSha256: { type: String, required: true },
    scanStatus: {
      type: String,
      enum: ['pending', 'clean', 'flagged'],
      default: 'clean',
    },
    extractedText: { type: String, default: '' },
    parsedTests: { type: [parsedTestSchema], default: [] },
    aiSummary: { type: String, default: '' },
    aiSummaryTa: { type: String, default: '' },
    analysisMode: {
      type: String,
      enum: ['ai_service', 'development_fallback'],
      default: 'ai_service',
    },
    isVerifiedMedicalAnalysis: { type: Boolean, default: false },
    reportDate: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

export const MedicalReport = mongoose.model('MedicalReport', medicalReportSchema);

