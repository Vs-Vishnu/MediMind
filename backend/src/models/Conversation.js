import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: { type: String, default: 'Health Consultation' },
    language: { type: String, enum: ['en', 'ta'], default: 'en' },
    activeAgent: { type: String, default: 'patient_assistant' },
    contextScope: {
      type: String,
      enum: ['patient', 'doctor', 'admin'],
      default: 'patient',
    },
    lastMessageAt: { type: Date, default: Date.now, index: true },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Conversation = mongoose.model('Conversation', conversationSchema);

