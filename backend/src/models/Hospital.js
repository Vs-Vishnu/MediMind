import mongoose from 'mongoose';

const hospitalSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    address: { type: String, required: true },
    city: { type: String, required: true, index: true },
    state: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true, lowercase: true },
    accreditation: { type: String, default: 'NABH Accredited' },
    emergencyAvailable: { type: Boolean, default: true },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    operatingHours: { type: String, default: '24x7' },
    verificationStatus: {
      type: String,
      enum: ['live_verified', 'hospital_reported', 'unverified'],
      default: 'unverified',
    },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const Hospital = mongoose.model('Hospital', hospitalSchema);

