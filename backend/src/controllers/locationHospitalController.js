import { Hospital, HospitalAvailability, UserLocation } from '../models/index.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { computeFreshnessStatus, ensureEmergencySeedData } from '../services/emergencyService.js';
import {
  computeHospitalDirections,
  discoverNearbyHospitals,
  geocodeManualLocation,
} from '../services/placesMapService.js';
import { recordAudit } from '../services/auditService.js';

function validateLatLng(latRaw, lngRaw) {
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    throw new AppError(
      'Valid GPS latitude (-90..90) and longitude (-180..180) are required.',
      400,
      'INVALID_COORDINATES'
    );
  }
  return { lat, lng };
}

export const getNearbyHospitalsV2 = asyncHandler(async (req, res) => {
  const { lat, lng } = validateLatLng(req.query.lat, req.query.lng);
  const radiusKm = Math.min(50, Math.max(1, Number(req.query.radiusKm || 25)));

  const hospitals = await discoverNearbyHospitals({
    lat,
    lng,
    radiusKm,
    search: String(req.query.search || '').trim(),
    specialization: String(req.query.specialization || '').trim(),
    filters: {
      emergencyOnly: req.query.emergencyOnly === 'true',
      open24x7: req.query.open24x7 === 'true',
      icuOnly: req.query.icuOnly === 'true',
      multispecialtyOnly: req.query.multispecialtyOnly === 'true',
      hospitalType: req.query.hospitalType ? String(req.query.hospitalType) : undefined,
      ambulanceOnly: req.query.ambulanceOnly === 'true',
    },
  });

  res.json({
    success: true,
    data: {
      origin: { latitude: lat, longitude: lng },
      radiusKm,
      count: hospitals.length,
      hospitals,
    },
  });
});

export const getHospitalDetailsById = asyncHandler(async (req, res) => {
  await ensureEmergencySeedData();
  const { id } = req.params;
  let avail = await HospitalAvailability.findById(id).lean().catch(() => null);
  if (!avail) {
    avail = await HospitalAvailability.findOne({ hospitalId: id }).lean().catch(() => null);
  }
  if (!avail) {
    const hospital = await Hospital.findById(id).lean().catch(() => null);
    if (!hospital) throw new AppError('Hospital not found.', 404, 'NOT_FOUND');
    return res.json({
      success: true,
      data: {
        ...hospital,
        freshness: { code: 'availability_unknown', label: 'Availability not verified', isVerified: false },
      },
    });
  }
  res.json({
    success: true,
    data: {
      ...avail,
      freshness: computeFreshnessStatus(avail),
    },
  });
});

export const getHospitalAvailabilityById = asyncHandler(async (req, res) => {
  await ensureEmergencySeedData();
  const { id } = req.params;
  let avail = await HospitalAvailability.findOne({ hospitalId: id }).lean().catch(() => null);
  if (!avail) {
    avail = await HospitalAvailability.findById(id).lean().catch(() => null);
  }
  if (!avail) {
    return res.json({
      success: true,
      data: {
        hospitalId: id,
        verificationStatus: 'unverified',
        freshness: { code: 'availability_unknown', label: 'Availability not verified', isVerified: false },
        availableBeds: null,
        icuAvailability: null,
        ambulanceAvailability: null,
        notice: 'Availability not verified',
      },
    });
  }
  res.json({
    success: true,
    data: { ...avail, freshness: computeFreshnessStatus(avail) },
  });
});

export const getDirectionsToHospital = asyncHandler(async (req, res) => {
  const origin = validateLatLng(req.query.originLat, req.query.originLng);
  const dest = validateLatLng(req.query.destLat, req.query.destLng);
  const route = await computeHospitalDirections(origin.lat, origin.lng, dest.lat, dest.lng);
  res.json({ success: true, data: route });
});

export const updateUserLocation = asyncHandler(async (req, res) => {
  const { lat, lng } = validateLatLng(req.body.latitude, req.body.longitude);
  const accuracyMeters =
    req.body.accuracyMeters !== undefined && req.body.accuracyMeters !== null
      ? Number(req.body.accuracyMeters)
      : null;
  const source = ['device_gps', 'manual_search', 'emergency_sensor'].includes(req.body.source)
    ? req.body.source
    : 'device_gps';
  const label = String(req.body.label || '').slice(0, 160);

  const location = await UserLocation.findOneAndUpdate(
    { userId: req.user._id },
    {
      latitude: lat,
      longitude: lng,
      accuracyMeters,
      source,
      label,
      updatedAt: new Date(),
    },
    { upsert: true, new: true }
  );

  await recordAudit({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'USER_GPS_LOCATION_UPDATED',
    resourceType: 'UserLocation',
    resourceId: location._id,
    ipAddress: req.ip,
    details: { source, accuracyMeters },
  });

  res.json({ success: true, data: location });
});

export const getCurrentUserLocation = asyncHandler(async (req, res) => {
  const location = await UserLocation.findOne({ userId: req.user._id });
  res.json({ success: true, data: location });
});

export const geocodeLocationQuery = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) {
    throw new AppError('Please enter at least 2 characters to search a location.', 400, 'QUERY_TOO_SHORT');
  }
  const results = await geocodeManualLocation(q);
  res.json({ success: true, data: results });
});
