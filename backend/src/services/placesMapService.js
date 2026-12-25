import axios from 'axios';
import { HospitalAvailability } from '../models/HospitalAvailability.js';
import {
  computeFreshnessStatus,
  ensureEmergencySeedData,
  estimateTravelMinutes,
  haversineDistanceKm,
} from './emergencyService.js';

/**
 * Queries Google Maps Places API (New) if GOOGLE_MAPS_API_KEY is configured on server.
 * Official endpoint: https://places.googleapis.com/v1/places:searchNearby
 */
async function fetchGooglePlacesHospitals(lat, lng, radiusMeters) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) return [];

  const resp = await axios.post(
    'https://places.googleapis.com/v1/places:searchNearby',
    {
      includedTypes: ['hospital'],
      maxResultCount: 20,
      rankPreference: 'DISTANCE',
      locationRestriction: {
        circle: {
          center: { latitude: lat, longitude: lng },
          radius: Math.min(50000, Math.max(500, radiusMeters)),
        },
      },
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.location,places.nationalPhoneNumber,places.internationalPhoneNumber,places.regularOpeningHours,places.types',
      },
      timeout: 6000,
    }
  );

  return (resp.data?.places || []).map((p) => {
    const pLat = p.location?.latitude;
    const pLng = p.location?.longitude;
    const name = p.displayName?.text || 'Hospital';
    const isGov = /government|medical college|general hospital|gh|esi|aiims|stanley/i.test(name);
    return {
      _id: `gplaces:${p.id}`,
      externalId: p.id,
      hospitalId: null,
      hospitalName: name,
      address: p.formattedAddress || 'Address available on map',
      latitude: pLat,
      longitude: pLng,
      contactNumber: p.internationalPhoneNumber || p.nationalPhoneNumber || 'Not listed',
      operatingHours: p.regularOpeningHours?.openNow ? 'Open now' : 'Hours not verified',
      is24x7: (p.regularOpeningHours?.weekdayDescriptions || []).some((d) =>
        /24 hours/i.test(d)
      ),
      emergencyStatus: 'unknown',
      hasEmergencyDept: /emergency|trauma|medical college|hospital/i.test(name),
      hospitalType: isGov ? 'government' : 'private',
      isMultispecialty: /multi|specialty|super|apollo|fortis|kauvery|global|miot/i.test(name),
      availableBeds: null,
      icuAvailability: null,
      generalBedAvailability: null,
      ambulanceAvailability: null,
      bloodBankAvailable: null,
      availableSpecializations: ['General Hospital Services'],
      doctorAvailability: [],
      verificationStatus: 'unverified',
      lastUpdatedAt: null,
      sourceProvider: 'google_places',
    };
  });
}

/**
 * Queries real OpenStreetMap Overpass hospital nodes/ways around real user GPS coordinates
 * when Google Places API key is not configured.
 */
async function fetchOverpassHospitals(lat, lng, radiusMeters) {
  const cappedRadius = Math.min(50000, Math.max(1000, radiusMeters));
  const query = `[out:json][timeout:8];(node["amenity"="hospital"](around:${cappedRadius},${lat},${lng});way["amenity"="hospital"](around:${cappedRadius},${lat},${lng}););out center 30;`;

  const resp = await axios.post('https://overpass-api.de/api/interpreter', query, {
    headers: { 'Content-Type': 'text/plain' },
    timeout: 7000,
  });

  const elements = resp.data?.elements || [];
  return elements
    .map((el) => {
      const eLat = el.lat ?? el.center?.lat;
      const eLng = el.lon ?? el.center?.lon;
      if (!Number.isFinite(eLat) || !Number.isFinite(eLng)) return null;
      const tags = el.tags || {};
      const name = tags.name || tags['name:en'] || 'Nearby Hospital';
      const addressParts = [
        tags['addr:housenumber'],
        tags['addr:street'],
        tags['addr:suburb'] || tags['addr:city'],
        tags['addr:state'],
      ].filter(Boolean);
      const isEmergency =
        tags.emergency === 'yes' ||
        /emergency|trauma|medical college|general hospital/i.test(name);
      const isGov =
        tags['operator:type'] === 'government' ||
        tags['operator:type'] === 'public' ||
        /government|medical college|general hospital|corporation|esi|taluk|district/i.test(name);

      return {
        _id: `osm:${el.type}:${el.id}`,
        externalId: `osm:${el.type}:${el.id}`,
        hospitalId: null,
        hospitalName: name,
        address:
          tags['addr:full'] ||
          addressParts.join(', ') ||
          `Near ${eLat.toFixed(4)}, ${eLng.toFixed(4)}`,
        latitude: eLat,
        longitude: eLng,
        contactNumber: tags.phone || tags['contact:phone'] || 'Not listed',
        operatingHours: tags.opening_hours || 'Hours not verified',
        is24x7: tags.opening_hours === '24/7',
        emergencyStatus: isEmergency ? 'open' : 'unknown',
        hasEmergencyDept: isEmergency,
        hospitalType: isGov ? 'government' : 'private',
        isMultispecialty: /multi|special|apollo|kauvery|fortis|global|miot|care/i.test(name),
        availableBeds: null,
        icuAvailability: null,
        generalBedAvailability: null,
        ambulanceAvailability: null,
        bloodBankAvailable: null,
        availableSpecializations: tags.healthcare ? [tags.healthcare] : ['Hospital'],
        doctorAvailability: [],
        verificationStatus: 'unverified',
        lastUpdatedAt: null,
        sourceProvider: 'openstreetmap',
      };
    })
    .filter(Boolean);
}

export async function discoverNearbyHospitals({
  lat,
  lng,
  radiusKm = 25,
  search = '',
  specialization = '',
  filters = {},
}) {
  await ensureEmergencySeedData();
  const radiusMeters = radiusKm * 1000;

  // 1. Participating MediMind hospitals with live/authorized availability in MongoDB
  const liveDocs = await HospitalAvailability.find().lean();
  const liveRecords = liveDocs.map((h) => ({
    ...h,
    hasEmergencyDept: h.emergencyStatus !== 'closed',
    is24x7: /24/i.test(h.operatingHours || ''),
    hospitalType: /government|medical college|trauma/i.test(h.hospitalName)
      ? 'government'
      : 'private',
    isMultispecialty: (h.availableSpecializations || []).length >= 2,
    sourceProvider: 'medimind_network',
  }));

  // 2. Real external hospital discovery (Google Places (New) -> fallback to OpenStreetMap Overpass)
  let externalHospitals = [];
  try {
    if (process.env.GOOGLE_MAPS_API_KEY) {
      externalHospitals = await fetchGooglePlacesHospitals(lat, lng, radiusMeters);
    } else {
      externalHospitals = await fetchOverpassHospitals(lat, lng, radiusMeters);
    }
  } catch {
    externalHospitals = [];
  }

  // Merge: keep MediMind live records and append non-duplicate external hospitals (> 120m apart or distinct name)
  const merged = [...liveRecords];
  for (const ext of externalHospitals) {
    const duplicate = merged.some(
      (m) =>
        m.hospitalName.toLowerCase() === ext.hospitalName.toLowerCase() ||
        haversineDistanceKm(m.latitude, m.longitude, ext.latitude, ext.longitude) < 0.12
    );
    if (!duplicate) merged.push(ext);
  }

  let results = merged.map((h) => {
    const distanceKm = haversineDistanceKm(lat, lng, h.latitude, h.longitude);
    const estimatedTravelMinutes = estimateTravelMinutes(distanceKm);
    const freshness = computeFreshnessStatus(h);
    return {
      ...h,
      distanceKm,
      estimatedTravelMinutes,
      freshness,
      availabilityNotice: freshness.isVerified
        ? 'Live capacity verified by participating hospital'
        : 'Availability not verified',
    };
  });

  // Radius filter
  results = results.filter((h) => h.distanceKm <= radiusKm);

  // Text search
  if (search) {
    const q = search.toLowerCase();
    results = results.filter(
      (h) =>
        h.hospitalName.toLowerCase().includes(q) ||
        (h.address || '').toLowerCase().includes(q)
    );
  }

  // Specialization filter
  if (specialization) {
    const sp = specialization.toLowerCase();
    results = results.filter((h) =>
      (h.availableSpecializations || []).some((s) => s.toLowerCase().includes(sp))
    );
  }

  // Facility / hospital category filters
  if (filters.emergencyOnly) {
    results = results.filter((h) => h.hasEmergencyDept || h.emergencyStatus === 'open');
  }
  if (filters.open24x7) {
    results = results.filter((h) => h.is24x7);
  }
  if (filters.icuOnly) {
    results = results.filter((h) => (h.icuAvailability ?? 0) > 0 || (h.icuCapacity ?? 0) > 0);
  }
  if (filters.multispecialtyOnly) {
    results = results.filter((h) => h.isMultispecialty);
  }
  if (filters.hospitalType) {
    results = results.filter((h) => h.hospitalType === filters.hospitalType);
  }
  if (filters.ambulanceOnly) {
    results = results.filter((h) => (h.ambulanceAvailability ?? 0) > 0);
  }

  results.sort((a, b) => a.distanceKm - b.distanceKm);
  return results;
}

export async function geocodeManualLocation(query) {
  if (!query || query.trim().length < 2) return [];

  if (process.env.GOOGLE_MAPS_API_KEY) {
    try {
      const resp = await axios.get('https://maps.googleapis.com/maps/api/geocode/json', {
        params: { address: query, key: process.env.GOOGLE_MAPS_API_KEY },
        timeout: 4000,
      });
      return (resp.data?.results || []).slice(0, 5).map((r) => ({
        label: r.formatted_address,
        latitude: r.geometry.location.lat,
        longitude: r.geometry.location.lng,
      }));
    } catch {
      // fall through to Nominatim
    }
  }

  const resp = await axios.get('https://nominatim.openstreetmap.org/search', {
    params: { q: query, format: 'json', limit: 5 },
    headers: { 'User-Agent': 'MediMindAI-Healthcare/1.0' },
    timeout: 5000,
  });
  return (resp.data || []).map((item) => ({
    label: item.display_name,
    latitude: Number(item.lat),
    longitude: Number(item.lon),
  }));
}

export async function computeHospitalDirections(originLat, originLng, destLat, destLng) {
  // 1. Google Directions API if server key is configured
  if (process.env.GOOGLE_MAPS_API_KEY) {
    try {
      const resp = await axios.get('https://maps.googleapis.com/maps/api/directions/json', {
        params: {
          origin: `${originLat},${originLng}`,
          destination: `${destLat},${destLng}`,
          mode: 'driving',
          key: process.env.GOOGLE_MAPS_API_KEY,
        },
        timeout: 5000,
      });
      const leg = resp.data?.routes?.[0]?.legs?.[0];
      if (leg) {
        return {
          provider: 'google_directions',
          distanceKm: Number((leg.distance.value / 1000).toFixed(2)),
          durationMinutes: Math.max(1, Math.round(leg.duration.value / 60)),
          coordinates: [
            [originLat, originLng],
            [destLat, destLng],
          ],
          steps: (leg.steps || []).slice(0, 8).map((s) => ({
            instruction: s.html_instructions?.replace(/<[^>]+>/g, '') || '',
            distanceText: s.distance?.text || '',
          })),
        };
      }
    } catch {
      // fall back to OSRM
    }
  }

  // 2. OSRM real road routing
  try {
    const resp = await axios.get(
      `https://router.project-osrm.org/route/v1/driving/${originLng},${originLat};${destLng},${destLat}`,
      {
        params: { overview: 'full', geometries: 'geojson', steps: 'true' },
        timeout: 5000,
      }
    );
    const route = resp.data?.routes?.[0];
    if (route) {
      const coords = (route.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);
      const steps = (route.legs?.[0]?.steps || []).slice(0, 8).map((s) => ({
        instruction: `${s.maneuver?.type || 'Continue'} ${s.name ? `onto ${s.name}` : ''}`.trim(),
        distanceText: `${Math.round(s.distance || 0)} m`,
      }));
      return {
        provider: 'osrm_routing',
        distanceKm: Number((route.distance / 1000).toFixed(2)),
        durationMinutes: Math.max(1, Math.round(route.duration / 60)),
        coordinates: coords.length ? coords : [[originLat, originLng], [destLat, destLng]],
        steps,
      };
    }
  } catch {
    // fall back to Haversine straight-line estimate
  }

  const dist = haversineDistanceKm(originLat, originLng, destLat, destLng);
  return {
    provider: 'haversine_estimate',
    distanceKm: dist,
    durationMinutes: estimateTravelMinutes(dist),
    coordinates: [
      [originLat, originLng],
      [destLat, destLng],
    ],
    steps: [],
  };
}
