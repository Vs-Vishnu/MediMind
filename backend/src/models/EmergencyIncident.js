import mongoose from 'mongoose';

export const INCIDENT_STATUSES = [
  'DETECTED',
  'AWAITING_CONFIRMATION',
  'SOS_TRIGGERED',
  'CONTACTS_NOTIFIED',
  'EMERGENCY_SERVICE_CONTACTED',
  'AMBULANCE_CONFIRMED',
  'HOSPITAL_IDENTIFIED',
  'HOSPITAL_NOTIFIED',
  'PATIENT_RECEIVED',
  'RESOLVED',
  'FALSE_ALARM',
  'CANCELLED',
];

const statusTimelineSchema = new mongoose.Schema(
  {
    status: { type: String, enum: INCIDENT_STATUSES, required: true },
    timestamp: { type: Date, default: Date.now },
    actorRole: { type: String, default: 'system' },
    note: { type: String, default: '' },
  },
  { _id: false }
);

const emergencyIncidentSchema = new mongoose.Schema(
  {
    incidentCode: { type: String, required: true, unique: true, index: true },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    locationAccuracyMeters: { type: Number, default: null },
    detectionTime: { type: Date, default: Date.now, index: true },
    detectionConfidence: { type: Number, default: 1.0, min: 0, max: 1 },
    incidentType: {
      type: String,
      enum: ['manual_sos', 'suspected_accident', 'medical_distress'],
      default: 'manual_sos',
    },
    incidentStatus: {
      type: String,
      enum: INCIDENT_STATUSES,
      default: 'DETECTED',
      index: true,
    },
    countdownSeconds: { type: Number, default: 30 },
    deviceConnectivityStatus: { type: String, default: 'online' },
    emergencyContactsNotified: [
      {
        contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmergencyContact' },
        contactName: String,
        phoneNumber: String,
        notifiedAt: Date,
        deliveryStatus: String,
      },
    ],
    emergencyServiceWorkflow: {
      primaryNumber: { type: String, default: '112' },
      stateAmbulanceNumber: { type: String, default: '108' },
      automatedDispatchAvailable: { type: Boolean, default: false },
      manualCallInitiated: { type: Boolean, default: false },
      notice: {
        type: String,
        default:
          'Automated government ambulance dispatch is not confirmed. Please initiate a direct call to 112 (ERSS) or 108.',
      },
    },
    ambulanceStatus: {
      type: String,
      enum: ['not_dispatched', 'call_initiated', 'pending_provider', 'confirmed_by_provider'],
      default: 'not_dispatched',
    },
    ambulanceProviderRef: { type: String, default: '' },
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
      index: true,
    },
    hospitalAcknowledgedAt: { type: Date, default: null },
    hospitalAcknowledgeBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    timeline: { type: [statusTimelineSchema], default: [] },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const EmergencyIncident = mongoose.model(
  'EmergencyIncident',
  emergencyIncidentSchema
);
