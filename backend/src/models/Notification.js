import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['appointment', 'report', 'ai', 'family', 'system', 'verification'],
      default: 'system',
    },
    title: { type: String, required: true },
    titleTa: { type: String, default: '' },
    message: { type: String, required: true },
    messageTa: { type: String, default: '' },
    priority: {
      type: String,
      enum: ['low', 'normal', 'high', 'urgent'],
      default: 'normal',
    },
    isRead: { type: Boolean, default: false, index: true },
    actionUrl: { type: String, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export const Notification = mongoose.model('Notification', notificationSchema);

