import mongoose from 'mongoose';

const citationSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    section: { type: String, default: '' },
    source: { type: String, default: '' },
    score: { type: Number, default: 0 },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    sender: {
      type: String,
      enum: ['user', 'assistant', 'system'],
      required: true,
    },
    agentName: { type: String, default: 'patient_assistant' },
    content: { type: String, required: true },
    language: { type: String, enum: ['en', 'ta'], default: 'en' },
    citations: { type: [citationSchema], default: [] },
    safetyFlags: { type: [String], default: [] },
    emergencyDetected: { type: Boolean, default: false },
    pendingAction: { type: mongoose.Schema.Types.Mixed, default: null },
    actionConfirmed: { type: Boolean, default: false },
    voiceTranscript: { type: Boolean, default: false },
    mode: {
      type: String,
      enum: ['ai_service', 'development_fallback'],
      default: 'ai_service',
    },
  },
  { timestamps: true }
);

export const Message = mongoose.model('Message', messageSchema);

