import mongoose from 'mongoose';

const availabilitySlotSchema = new mongoose.Schema(
  {
    dayOfWeek: { type: Number, required: true, min: 0, max: 6 },
    startTime: { type: String, required: true }, // "09:00"
    endTime: { type: String, required: true },   // "17:00"
    slotDurationMinutes: { type: Number, default: 30, min: 10, max: 120 },
    isAvailable: { type: Boolean, default: true },
  },
  { _id: false }
);

const doctorSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      index: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      index: true,
    },
    specialization: { type: String, required: true, trim: true, index: true },
    qualifications: { type: [String], default: ['MBBS', 'MD'] },
    registrationNumber: { type: String, required: true, unique: true, trim: true },
    experienceYears: { type: Number, default: 5, min: 0, max: 70 },
    consultationFee: { type: Number, default: 500, min: 0 },
    languages: { type: [String], default: ['English', 'Tamil'] },
    bio: { type: String, default: '', maxlength: 1500 },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
      index: true,
    },
    verifiedAt: { type: Date },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    availability: { type: [availabilitySlotSchema], default: [] },
    rating: { type: Number, default: 4.8, min: 0, max: 5 },
    totalReviews: { type: Number, default: 0 },
    isAcceptingPatients: { type: Boolean, default: true },
  },
  { timestamps: true }
);

doctorSchema.index({ specialization: 'text', bio: 'text' });

export const Doctor = mongoose.model('Doctor', doctorSchema);

