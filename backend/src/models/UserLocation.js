import mongoose from 'mongoose';

const userLocationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    accuracyMeters: { type: Number, default: null },
    source: {
      type: String,
      enum: ['device_gps', 'manual_search', 'emergency_sensor'],
      default: 'device_gps',
    },
    label: { type: String, default: '' },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const UserLocation = mongoose.model('UserLocation', userLocationSchema);
