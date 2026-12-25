import mongoose from 'mongoose';

const medicalRecordSchema = new mongoose.Schema(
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
    },
    recordType: {
      type: String,
      enum: ['vitals', 'diagnosis', 'immunization', 'procedure', 'allergy', 'note'],
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    summary: { type: String, required: true },
    metrics: { type: mongoose.Schema.Types.Mixed, default: {} },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    recordedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

export const MedicalRecord = mongoose.model('MedicalRecord', medicalRecordSchema);

