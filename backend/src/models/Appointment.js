import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema(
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
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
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
    },
    appointmentDate: {
      type: String, // YYYY-MM-DD in clinic local date
      required: true,
      index: true,
    },
    startTime: {
      type: String, // HH:mm
      required: true,
    },
    endTime: {
      type: String, // HH:mm
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'completed', 'cancelled', 'rescheduled', 'no_show'],
      default: 'confirmed',
      index: true,
    },
    type: {
      type: String,
      enum: ['in_person', 'video', 'follow_up'],
      default: 'in_person',
    },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    aiPreScreenSummary: { type: String, default: '' },
    consultationFee: { type: Number, default: 0, min: 0 },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'refunded'],
      default: 'paid',
    },
    cancellationReason: { type: String, default: '' },
    bookedBy: {
      type: String,
      enum: ['patient', 'doctor', 'admin', 'ai_agent'],
      default: 'patient',
    },
  },
  { timestamps: true }
);

// Database-level safeguard against double booking active slots for the same doctor
appointmentSchema.index(
  { doctorId: 1, appointmentDate: 1, startTime: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['pending', 'confirmed', 'rescheduled'] },
    },
  }
);

export const Appointment = mongoose.model('Appointment', appointmentSchema);

