import mongoose from 'mongoose';

const emergencyContactSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    contactName: { type: String, required: true, trim: true, maxlength: 100 },
    relationship: { type: String, required: true, trim: true, maxlength: 50 },
    phoneNumber: { type: String, required: true, trim: true, maxlength: 24 },
    notificationPreference: {
      type: String,
      enum: ['sms_and_call', 'sms_only', 'call_only', 'in_app_and_sms'],
      default: 'sms_and_call',
    },
    consentStatus: {
      type: String,
      enum: ['granted', 'pending', 'revoked'],
      default: 'granted',
    },
    consentUpdatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const EmergencyContact = mongoose.model(
  'EmergencyContact',
  emergencyContactSchema
);
