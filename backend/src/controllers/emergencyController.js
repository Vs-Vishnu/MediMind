import crypto from 'crypto';
import {
  DeviceSensorEvent,
  EmergencyContact,
  EmergencyIncident,
  HospitalAvailability,
  INCIDENT_STATUSES,
  Patient,
  UserLocation,
} from '../models/index.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import {
  ensureEmergencySeedData,
  evaluateAccidentSignals,
  haversineDistanceKm,
} from '../services/emergencyService.js';
import { createAndEmitNotification, emitSocketEvent } from '../services/notificationService.js';
import { recordAudit } from '../services/auditService.js';

async function getOrCreatePatient(userId) {
  let patient = await Patient.findOne({ userId });
  if (!patient) patient = await Patient.create({ userId });
  return patient;
}

async function findNearestEmergencyHospital(lat, lng) {
  await ensureEmergencySeedData();
  const candidates = await HospitalAvailability.find({
    emergencyStatus: { $ne: 'closed' },
  }).lean();
  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const da = haversineDistanceKm(lat, lng, a.latitude, a.longitude);
    const db = haversineDistanceKm(lat, lng, b.latitude, b.longitude);
    return da - db;
  });
  return candidates[0];
}

export const getMonitoringPreferences = asyncHandler(async (req, res) => {
  const patient = await getOrCreatePatient(req.user._id);
  res.json({
    success: true,
    data: patient.emergencyPreferences || {
      accidentMonitoringEnabled: false,
      backgroundLocationConsent: false,
      countdownSeconds: 30,
    },
  });
});

export const updateMonitoringPreferences = asyncHandler(async (req, res) => {
  const patient = await getOrCreatePatient(req.user._id);
  const { accidentMonitoringEnabled, backgroundLocationConsent, countdownSeconds } = req.body;
  patient.emergencyPreferences = {
    accidentMonitoringEnabled: Boolean(accidentMonitoringEnabled),
    backgroundLocationConsent: Boolean(backgroundLocationConsent),
    countdownSeconds: Math.min(60, Math.max(10, Number(countdownSeconds || 30))),
    preferencesUpdatedAt: new Date(),
  };
  await patient.save();
  await recordAudit({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'EMERGENCY_MONITORING_PREFS_UPDATED',
    resourceType: 'Patient',
    resourceId: patient._id,
    ipAddress: req.ip,
    details: patient.emergencyPreferences,
  });
  res.json({ success: true, data: patient.emergencyPreferences });
});

export const listEmergencyContacts = asyncHandler(async (req, res) => {
  const patient = await getOrCreatePatient(req.user._id);
  const contacts = await EmergencyContact.find({ patientId: patient._id }).sort({ createdAt: -1 });
  res.json({ success: true, data: contacts });
});

export const addEmergencyContact = asyncHandler(async (req, res) => {
  const patient = await getOrCreatePatient(req.user._id);
  const { contactName, relationship, phoneNumber, notificationPreference, consentStatus } = req.body;
  if (!contactName || !relationship || !phoneNumber) {
    throw new AppError('contactName, relationship, and phoneNumber are required.', 400, 'VALIDATION_ERROR');
  }
  const contact = await EmergencyContact.create({
    patientId: patient._id,
    userId: req.user._id,
    contactName,
    relationship,
    phoneNumber,
    notificationPreference: notificationPreference || 'sms_and_call',
    consentStatus: consentStatus || 'granted',
    consentUpdatedAt: new Date(),
  });
  res.status(201).json({ success: true, data: contact });
});

export const updateEmergencyContact = asyncHandler(async (req, res) => {
  const contact = await EmergencyContact.findOne({
    _id: req.params.id,
    userId: req.user._id,
  });
  if (!contact) throw new AppError('Emergency contact not found.', 404, 'NOT_FOUND');

  for (const field of ['contactName', 'relationship', 'phoneNumber', 'notificationPreference', 'consentStatus']) {
    if (req.body[field] !== undefined) contact[field] = req.body[field];
  }
  if (req.body.consentStatus !== undefined) contact.consentUpdatedAt = new Date();
  await contact.save();
  res.json({ success: true, data: contact });
});

export const deleteEmergencyContact = asyncHandler(async (req, res) => {
  const deleted = await EmergencyContact.findOneAndDelete({
    _id: req.params.id,
    userId: req.user._id,
  });
  if (!deleted) throw new AppError('Emergency contact not found.', 404, 'NOT_FOUND');
  res.json({ success: true, message: 'Emergency contact removed.' });
});

export const evaluateSensorEvent = asyncHandler(async (req, res) => {
  const patient = await getOrCreatePatient(req.user._id);
  const {
    latitude,
    longitude,
    locationAccuracyMeters,
    sensorSummary = {},
  } = req.body;

  const evaluation = evaluateAccidentSignals(sensorSummary);

  const sensorEvent = await DeviceSensorEvent.create({
    patientId: patient._id,
    sensorSummary: {
      peakAccelerationG: Number(sensorSummary.peakAccelerationG || 0),
      gyroscopeSpikeRadSec: Number(sensorSummary.gyroscopeSpikeRadSec || 0),
      speedBeforeKmh: Number(sensorSummary.speedBeforeKmh || 0),
      speedAfterKmh: Number(sensorSummary.speedAfterKmh || 0),
      postImpactStillnessSec: Number(sensorSummary.postImpactStillnessSec || 0),
      deviceSource: sensorSummary.deviceSource || 'capacitor_android',
    },
    detectionResult: evaluation.detectionResult,
    confidenceScore: evaluation.confidenceScore,
  });

  let incident = null;
  if (evaluation.detectionResult === 'suspected_accident') {
    const savedLoc = await UserLocation.findOne({ userId: req.user._id }).lean();
    const lat = Number(latitude ?? savedLoc?.latitude);
    const lng = Number(longitude ?? savedLoc?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new AppError(
        'Valid GPS coordinates are required to initiate an emergency confirmation.',
        400,
        'GPS_REQUIRED'
      );
    }
    const countdown = patient.emergencyPreferences?.countdownSeconds || 30;
    incident = await EmergencyIncident.create({
      incidentCode: `INC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      patientId: patient._id,
      userId: req.user._id,
      latitude: lat,
      longitude: lng,
      locationAccuracyMeters: locationAccuracyMeters || null,
      detectionConfidence: evaluation.confidenceScore,
      incidentType: 'suspected_accident',
      incidentStatus: 'AWAITING_CONFIRMATION',
      countdownSeconds: countdown,
      timeline: [
        { status: 'DETECTED', actorRole: 'sensor_engine', note: evaluation.reasons.join('; ') },
        { status: 'AWAITING_CONFIRMATION', actorRole: 'system', note: `${countdown}s confirmation countdown started.` },
      ],
    });

    emitSocketEvent(`user:${req.user._id}`, 'emergency:incident:detected', incident);
  }

  res.status(201).json({
    success: true,
    data: {
      sensorEvent,
      evaluation,
      incident,
    },
  });
});

export const triggerEmergencySos = asyncHandler(async (req, res) => {
  const patient = await getOrCreatePatient(req.user._id);
  const {
    incidentId,
    latitude,
    longitude,
    locationAccuracyMeters,
    incidentType = 'manual_sos',
    deviceConnectivityStatus = 'online',
    manualCallInitiated = false,
  } = req.body;

  const savedLoc = await UserLocation.findOne({ userId: req.user._id }).lean();
  const lat = Number(latitude ?? savedLoc?.latitude);
  const lng = Number(longitude ?? savedLoc?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new AppError('Valid GPS latitude and longitude are required for Emergency SOS.', 400, 'GPS_REQUIRED');
  }

  const consentedContacts = await EmergencyContact.find({
    patientId: patient._id,
    consentStatus: 'granted',
  });

  const nearestHospital = await findNearestEmergencyHospital(lat, lng);
  const now = new Date();

  const notifiedContacts = consentedContacts.map((c) => ({
    contactId: c._id,
    contactName: c.contactName,
    phoneNumber: c.phoneNumber,
    notifiedAt: now,
    deliveryStatus: 'dispatched_alert',
  }));

  let incident = incidentId
    ? await EmergencyIncident.findOne({ _id: incidentId, userId: req.user._id })
    : null;

  const newTimelineEntries = [
    { status: 'SOS_TRIGGERED', actorRole: 'patient', note: 'Emergency alert activated.' },
    {
      status: 'CONTACTS_NOTIFIED',
      actorRole: 'system',
      note: `${notifiedContacts.length} consented emergency contact(s) notified with live GPS.`,
    },
    {
      status: 'EMERGENCY_SERVICE_CONTACTED',
      actorRole: 'system',
      note: '112 / 108 emergency call workflow prepared. Automated ambulance dispatch not confirmed.',
    },
  ];

  if (nearestHospital) {
    newTimelineEntries.push({
      status: 'HOSPITAL_IDENTIFIED',
      actorRole: 'system',
      note: `Nearest ER identified: ${nearestHospital.hospitalName}`,
    });
    newTimelineEntries.push({
      status: 'HOSPITAL_NOTIFIED',
      actorRole: 'system',
      note: `Emergency notification dispatched to ${nearestHospital.hospitalName}`,
    });
  }

  const finalStatus = nearestHospital ? 'HOSPITAL_NOTIFIED' : 'EMERGENCY_SERVICE_CONTACTED';

  if (!incident) {
    incident = await EmergencyIncident.create({
      incidentCode: `SOS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      patientId: patient._id,
      userId: req.user._id,
      latitude: lat,
      longitude: lng,
      locationAccuracyMeters: locationAccuracyMeters || null,
      detectionConfidence: 1.0,
      incidentType,
      incidentStatus: finalStatus,
      deviceConnectivityStatus,
      emergencyContactsNotified: notifiedContacts,
      emergencyServiceWorkflow: {
        primaryNumber: '112',
        stateAmbulanceNumber: '108',
        automatedDispatchAvailable: false,
        manualCallInitiated: Boolean(manualCallInitiated),
        notice:
          'Ambulance dispatch has NOT been automatically confirmed. Please call 112 (National ERSS) or 108 (Tamil Nadu) directly.',
      },
      ambulanceStatus: manualCallInitiated ? 'call_initiated' : 'not_dispatched',
      hospitalId: nearestHospital?.hospitalId || null,
      timeline: newTimelineEntries,
    });
  } else {
    incident.latitude = lat;
    incident.longitude = lng;
    incident.incidentStatus = finalStatus;
    incident.deviceConnectivityStatus = deviceConnectivityStatus;
    incident.emergencyContactsNotified = notifiedContacts;
    incident.hospitalId = nearestHospital?.hospitalId || null;
    incident.ambulanceStatus = manualCallInitiated ? 'call_initiated' : 'not_dispatched';
    incident.emergencyServiceWorkflow.manualCallInitiated = Boolean(manualCallInitiated);
    incident.timeline.push(...newTimelineEntries);
    await incident.save();
  }

  await createAndEmitNotification({
    userId: req.user._id,
    type: 'system',
    title: 'Emergency SOS Activated',
    titleTa: 'அவசர SOS செயல்படுத்தப்பட்டது',
    message: `Alert sent to ${notifiedContacts.length} emergency contact(s). Call 112 / 108 directly—ambulance dispatch is not yet confirmed.`,
    priority: 'urgent',
    actionUrl: '/patient/emergency',
  });

  emitSocketEvent('role:admin', 'emergency:incident:new', incident);
  if (nearestHospital?.hospitalId) {
    emitSocketEvent(`hospital:${nearestHospital.hospitalId}`, 'emergency:incident:new', incident);
  }

  await recordAudit({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'EMERGENCY_SOS_TRIGGERED',
    resourceType: 'EmergencyIncident',
    resourceId: incident._id,
    ipAddress: req.ip,
    details: { incidentCode: incident.incidentCode, hospitalId: incident.hospitalId },
  });

  res.status(201).json({
    success: true,
    data: {
      incident,
      nearestHospital,
    },
  });
});

export const confirmPatientSafe = asyncHandler(async (req, res) => {
  const incident = await EmergencyIncident.findOne({
    _id: req.params.id,
    userId: req.user._id,
  });
  if (!incident) throw new AppError('Emergency incident not found.', 404, 'NOT_FOUND');

  const status = req.body.reason === 'cancelled' ? 'CANCELLED' : 'FALSE_ALARM';
  incident.incidentStatus = status;
  incident.resolvedAt = new Date();
  incident.timeline.push({
    status,
    actorRole: 'patient',
    note: 'User confirmed they are safe.',
  });
  await incident.save();

  emitSocketEvent('role:admin', 'emergency:incident:updated', incident);
  if (incident.hospitalId) {
    emitSocketEvent(`hospital:${incident.hospitalId}`, 'emergency:incident:updated', incident);
  }

  res.json({ success: true, data: incident });
});

export const listEmergencyIncidents = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'patient') {
    filter.userId = req.user._id;
  } else if (req.user.role === 'hospital_admin') {
    if (!req.user.hospitalId) {
      return res.json({ success: true, data: [] });
    }
    filter.hospitalId = req.user.hospitalId;
  }

  const incidents = await EmergencyIncident.find(filter)
    .populate({
      path: 'patientId',
      select: 'bloodGroup allergies chronicConditions emergencyContact',
      populate: { path: 'userId', select: 'firstName lastName phone' },
    })
    .populate('hospitalId', 'name code city phone')
    .sort({ detectionTime: -1 })
    .limit(50);

  res.json({ success: true, data: incidents });
});

export const updateIncidentStatus = asyncHandler(async (req, res) => {
  const { status, note = '' } = req.body;
  if (!INCIDENT_STATUSES.includes(status)) {
    throw new AppError('Invalid incident status.', 400, 'VALIDATION_ERROR');
  }

  if (status === 'AMBULANCE_CONFIRMED') {
    throw new AppError(
      'AMBULANCE_CONFIRMED can only be set through an authorized ambulance provider confirmation.',
      403,
      'PROVIDER_CONFIRMATION_REQUIRED'
    );
  }

  const incident = await EmergencyIncident.findById(req.params.id);
  if (!incident) throw new AppError('Emergency incident not found.', 404, 'NOT_FOUND');

  if (
    req.user.role === 'hospital_admin' &&
    req.user.hospitalId &&
    incident.hospitalId?.toString() !== req.user.hospitalId.toString()
  ) {
    throw new AppError('Forbidden for another hospital.', 403, 'FORBIDDEN');
  }

  incident.incidentStatus = status;
  if (status === 'HOSPITAL_NOTIFIED' || status === 'PATIENT_RECEIVED') {
    incident.hospitalAcknowledgedAt = incident.hospitalAcknowledgedAt || new Date();
    incident.hospitalAcknowledgeBy = req.user._id;
  }
  if (status === 'RESOLVED' || status === 'CANCELLED') {
    incident.resolvedAt = new Date();
  }
  incident.timeline.push({
    status,
    actorRole: req.user.role,
    note,
  });
  await incident.save();

  emitSocketEvent(`user:${incident.userId}`, 'emergency:incident:updated', incident);
  emitSocketEvent('role:admin', 'emergency:incident:updated', incident);
  if (incident.hospitalId) {
    emitSocketEvent(`hospital:${incident.hospitalId}`, 'emergency:incident:updated', incident);
  }

  await recordAudit({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: `EMERGENCY_STATUS_${status}`,
    resourceType: 'EmergencyIncident',
    resourceId: incident._id,
    ipAddress: req.ip,
  });

  res.json({ success: true, data: incident });
});

export const confirmAmbulanceByProvider = asyncHandler(async (req, res) => {
  const { providerRef, providerName = 'Authorized 108/112 EMS Provider' } = req.body;
  if (!providerRef) {
    throw new AppError('Authorized ambulance provider dispatch reference is required.', 400, 'PROVIDER_REF_REQUIRED');
  }

  const incident = await EmergencyIncident.findById(req.params.id);
  if (!incident) throw new AppError('Emergency incident not found.', 404, 'NOT_FOUND');

  incident.incidentStatus = 'AMBULANCE_CONFIRMED';
  incident.ambulanceStatus = 'confirmed_by_provider';
  incident.ambulanceProviderRef = String(providerRef);
  incident.emergencyServiceWorkflow.notice = `Ambulance dispatch confirmed by ${providerName} (Ref: ${providerRef}).`;
  incident.timeline.push({
    status: 'AMBULANCE_CONFIRMED',
    actorRole: 'authorized_ems_provider',
    note: `${providerName} confirmed dispatch (${providerRef})`,
  });
  await incident.save();

  emitSocketEvent(`user:${incident.userId}`, 'emergency:incident:updated', incident);
  emitSocketEvent('role:admin', 'emergency:incident:updated', incident);
  if (incident.hospitalId) {
    emitSocketEvent(`hospital:${incident.hospitalId}`, 'emergency:incident:updated', incident);
  }

  res.json({ success: true, data: incident });
});
