import mongoose from 'mongoose';

const doctorDutySchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    specialization: { type: String, required: true },
    onDuty: { type: Boolean, default: true },
  },
  { _id: false }
);

const hospitalAvailabilitySchema = new mongoose.Schema(
  {
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      required: true,
      unique: true,
      index: true,
    },
    hospitalName: { type: String, required: true },
    address: { type: String, required: true },
    city: { type: String, default: '' },
    latitude: { type: Number, required: true, index: true },
    longitude: { type: Number, required: true, index: true },
    contactNumber: { type: String, required: true },
    operatingHours: { type: String, default: '24x7 Emergency & Trauma Care' },
    emergencyStatus: {
      type: String,
      enum: ['open', 'busy', 'diverting', 'closed', 'unknown'],
      default: 'unknown',
    },
    emergencyCapacity: { type: Number, default: null, min: 0 },
    availableBeds: { type: Number, default: null, min: 0 },
    icuCapacity: { type: Number, default: null, min: 0 },
    icuAvailability: { type: Number, default: null, min: 0 },
    generalBedAvailability: { type: Number, default: null, min: 0 },
    ambulanceAvailability: { type: Number, default: null, min: 0 },
    bloodBankAvailable: { type: Boolean, default: null },
    availableSpecializations: { type: [String], default: [] },
    doctorAvailability: { type: [doctorDutySchema], default: [] },
    criticalCareResources: { type: [String], default: [] },
    verificationStatus: {
      type: String,
      enum: ['live_verified', 'hospital_reported', 'unverified'],
      default: 'unverified',
      index: true,
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    lastUpdatedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

hospitalAvailabilitySchema.index({ latitude: 1, longitude: 1 });

export const HospitalAvailability = mongoose.model(
  'HospitalAvailability',
  hospitalAvailabilitySchema
);
