import mongoose from 'mongoose';

const consultationSchema = new mongoose.Schema(
  {
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      required: true,
      unique: true,
      index: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
      index: true,
    },
    chiefComplaint: { type: String, default: '' },
    clinicalNotes: { type: String, default: '' },
    aiDraftNotes: { type: String, default: '' },
    aiDraftApproved: { type: Boolean, default: false },
    approvedAt: { type: Date },
    diagnosisSummary: { type: String, default: '' },
    followUpDate: { type: String, default: '' },
    status: {
      type: String,
      enum: ['draft', 'finalized'],
      default: 'draft',
      index: true,
    },
  },
  { timestamps: true }
);

export const Consultation = mongoose.model('Consultation', consultationSchema);

