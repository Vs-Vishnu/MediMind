import mongoose from 'mongoose';

const patientSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    dateOfBirth: { type: Date },
    gender: {
      type: String,
      enum: ['female', 'male', 'non_binary', 'prefer_not_to_say'],
      default: 'prefer_not_to_say',
    },
    bloodGroup: {
      type: String,
      enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'],
      default: 'Unknown',
    },
    allergies: { type: [String], default: [] },
    chronicConditions: { type: [String], default: [] },
    currentMedications: { type: [String], default: [] },
    emergencyContact: {
      name: { type: String, default: '' },
      relationship: { type: String, default: '' },
      phone: { type: String, default: '' },
    },
    address: {
      line1: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      postalCode: { type: String, default: '' },
    },
    encryptedNationalId: { type: String, default: '', select: false },
    consentSettings: {
      shareWithDoctors: { type: Boolean, default: true },
      aiProcessingConsent: { type: Boolean, default: true },
      familyAccessConsent: { type: Boolean, default: true },
      dataRetentionDays: { type: Number, default: 1825, min: 30, max: 3650 },
      consentUpdatedAt: { type: Date, default: Date.now },
    },
    emergencyPreferences: {
      accidentMonitoringEnabled: { type: Boolean, default: false },
      backgroundLocationConsent: { type: Boolean, default: false },
      countdownSeconds: { type: Number, default: 30, min: 10, max: 60 },
      preferencesUpdatedAt: { type: Date, default: Date.now },
    },
  },
  { timestamps: true }
);

export const Patient = mongoose.model('Patient', patientSchema);

