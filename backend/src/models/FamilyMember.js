import mongoose from 'mongoose';

const reminderSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    dueDate: { type: String, default: '' },
    completed: { type: Boolean, default: false },
  },
  { _id: true }
);

const familyMemberSchema = new mongoose.Schema(
  {
    primaryUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    primaryPatientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },
    fullName: { type: String, required: true, trim: true },
    relationship: {
      type: String,
      enum: ['spouse', 'child', 'parent', 'grandparent', 'sibling', 'other'],
      required: true,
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
    consentGranted: { type: Boolean, default: true },
    consentUpdatedAt: { type: Date, default: Date.now },
    accessLevel: {
      type: String,
      enum: ['full_caregiver', 'appointments_only', 'read_only'],
      default: 'full_caregiver',
    },
    reminders: { type: [reminderSchema], default: [] },
  },
  { timestamps: true }
);

export const FamilyMember = mongoose.model('FamilyMember', familyMemberSchema);

