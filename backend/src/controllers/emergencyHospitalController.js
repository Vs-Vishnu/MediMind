import { Hospital, HospitalAvailability } from '../models/index.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import {
  computeFreshnessStatus,
  ensureEmergencySeedData,
  enrichDistancesWithGoogleMaps,
  estimateTravelMinutes,
  haversineDistanceKm,
} from '../services/emergencyService.js';
import { emitSocketEvent } from '../services/notificationService.js';
import { recordAudit } from '../services/auditService.js';

export const getNearbyHospitals = asyncHandler(async (req, res) => {
  await ensureEmergencySeedData();

  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const hasCoordinates = Number.isFinite(lat) && Number.isFinite(lng);
  const radiusKm = Number(req.query.radiusKm || 25);
  const search = String(req.query.search || '').trim().toLowerCase();
  const specialization = String(req.query.specialization || '').trim().toLowerCase();

  let records = await HospitalAvailability.find().lean();

  if (search) {
    records = records.filter(
      (h) =>
        h.hospitalName.toLowerCase().includes(search) ||
        h.address.toLowerCase().includes(search) ||
        h.city.toLowerCase().includes(search)
    );
  }

  if (specialization) {
    records = records.filter((h) =>
      (h.availableSpecializations || []).some((s) =>
        s.toLowerCase().includes(specialization)
      )
    );
  }

  let enriched = records.map((h) => {
    const distanceKm = hasCoordinates
      ? haversineDistanceKm(lat, lng, h.latitude, h.longitude)
      : null;
    const travelMinutes =
      distanceKm !== null ? estimateTravelMinutes(distanceKm) : null;
    return {
      ...h,
      distanceKm,
      estimatedTravelMinutes: travelMinutes,
      travelSource: 'haversine_estimate',
      freshness: computeFreshnessStatus(h),
    };
  });

  if (hasCoordinates) {
    enriched = enriched
      .filter((h) => h.distanceKm <= radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    const gmapsResults = await enrichDistancesWithGoogleMaps(lat, lng, enriched);
    if (gmapsResults) {
      enriched = enriched.map((h, idx) =>
        gmapsResults[idx]
          ? {
              ...h,
              distanceKm: gmapsResults[idx].distanceKm,
              estimatedTravelMinutes: gmapsResults[idx].travelMinutes,
              travelSource: 'google_maps',
            }
          : h
      );
    }
  }

  res.json({
    success: true,
    data: {
      origin: hasCoordinates ? { latitude: lat, longitude: lng } : null,
      radiusKm,
      hospitals: enriched,
    },
  });
});

export const getHospitalAvailability = asyncHandler(async (req, res) => {
  await ensureEmergencySeedData();
  const avail = await HospitalAvailability.findOne({ hospitalId: req.params.hospitalId }).lean();
  if (!avail) {
    throw new AppError('Hospital availability record not found.', 404, 'NOT_FOUND');
  }
  res.json({
    success: true,
    data: { ...avail, freshness: computeFreshnessStatus(avail) },
  });
});

export const updateHospitalAvailability = asyncHandler(async (req, res) => {
  const { hospitalId } = req.params;

  if (
    req.user.role === 'hospital_admin' &&
    req.user.hospitalId &&
    req.user.hospitalId.toString() !== hospitalId
  ) {
    throw new AppError(
      'You are only authorized to update availability for your assigned hospital.',
      403,
      'FORBIDDEN'
    );
  }

  const hospital = await Hospital.findById(hospitalId);
  if (!hospital) throw new AppError('Hospital not found.', 404, 'NOT_FOUND');

  let avail = await HospitalAvailability.findOne({ hospitalId });
  if (!avail) {
    avail = new HospitalAvailability({
      hospitalId: hospital._id,
      hospitalName: hospital.name,
      address: `${hospital.address}, ${hospital.city}`,
      city: hospital.city,
      latitude: hospital.latitude || 13.0631,
      longitude: hospital.longitude || 80.2516,
      contactNumber: hospital.phone,
    });
  }

  const updatableFields = [
    'emergencyStatus',
    'emergencyCapacity',
    'availableBeds',
    'icuCapacity',
    'icuAvailability',
    'generalBedAvailability',
    'ambulanceAvailability',
    'bloodBankAvailable',
    'availableSpecializations',
    'doctorAvailability',
    'criticalCareResources',
    'operatingHours',
  ];

  for (const field of updatableFields) {
    if (req.body[field] !== undefined) {
      avail[field] = req.body[field];
    }
  }

  avail.verificationStatus =
    req.body.verificationStatus || 'live_verified';
  avail.updatedBy = req.user._id;
  avail.lastUpdatedAt = new Date();
  await avail.save();

  const payload = {
    ...avail.toObject(),
    freshness: computeFreshnessStatus(avail),
  };

  emitSocketEvent('emergency:public', 'hospital:availability:updated', payload);
  emitSocketEvent('role:admin', 'hospital:availability:updated', payload);

  await recordAudit({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'HOSPITAL_AVAILABILITY_UPDATED',
    resourceType: 'HospitalAvailability',
    resourceId: avail._id,
    ipAddress: req.ip,
    details: {
      hospitalId,
      availableBeds: avail.availableBeds,
      icuAvailability: avail.icuAvailability,
      emergencyStatus: avail.emergencyStatus,
    },
  });

  res.json({ success: true, data: payload });
});
