import mongoose from 'mongoose';

const deviceSensorEventSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },
    eventTimestamp: { type: Date, default: Date.now, index: true },
    sensorSummary: {
      peakAccelerationG: { type: Number, required: true },
      gyroscopeSpikeRadSec: { type: Number, default: 0 },
      speedBeforeKmh: { type: Number, default: 0 },
      speedAfterKmh: { type: Number, default: 0 },
      postImpactStillnessSec: { type: Number, default: 0 },
      deviceSource: { type: String, default: 'capacitor_android' },
    },
    detectionResult: {
      type: String,
      enum: ['no_accident', 'low_confidence', 'suspected_accident'],
      required: true,
    },
    confidenceScore: { type: Number, required: true, min: 0, max: 1 },
    // Retention policy: automatically expire summarized sensor telemetry after 90 days
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      index: { expires: 0 },
    },
  },
  { timestamps: true }
);

export const DeviceSensorEvent = mongoose.model(
  'DeviceSensorEvent',
  deviceSensorEventSchema
);
