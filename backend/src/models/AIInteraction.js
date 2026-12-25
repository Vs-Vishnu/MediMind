import mongoose from 'mongoose';

const aiInteractionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    userRole: { type: String, required: true },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      default: null,
    },
    agentName: { type: String, required: true, index: true },
    intent: { type: String, default: 'general' },
    language: { type: String, enum: ['en', 'ta'], default: 'en' },
    latencyMs: { type: Number, default: 0 },
    tokensUsed: { type: Number, default: 0 },
    mode: {
      type: String,
      enum: ['ai_service', 'development_fallback'],
      default: 'ai_service',
    },
    emergencyDetected: { type: Boolean, default: false, index: true },
    citationsCount: { type: Number, default: 0 },
    humanConfirmationRequired: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const AIInteraction = mongoose.model('AIInteraction', aiInteractionSchema);

