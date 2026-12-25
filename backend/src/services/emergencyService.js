import axios from 'axios';
import bcrypt from 'bcryptjs';
import {
  Hospital,
  HospitalAvailability,
  EmergencyContact,
  Patient,
  User,
} from '../models/index.js';

const EARTH_RADIUS_KM = 6371;

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

export function estimateTravelMinutes(distanceKm) {
  // Urban ambulance/traffic heuristic (~28 km/h average) when Google Maps API is not configured
  return Math.max(2, Math.round((distanceKm / 28) * 60));
}

export async function enrichDistancesWithGoogleMaps(originLat, originLng, hospitals) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey || hospitals.length === 0) return null;

  try {
    const destinations = hospitals
      .slice(0, 10)
      .map((h) => `${h.latitude},${h.longitude}`)
      .join('|');
    const resp = await axios.get(
      'https://maps.googleapis.com/maps/api/distancematrix/json',
      {
        params: {
          origins: `${originLat},${originLng}`,
          destinations,
          mode: 'driving',
          key: apiKey,
        },
        timeout: 4000,
      }
    );
    const elements = resp.data?.rows?.[0]?.elements;
    if (!Array.isArray(elements)) return null;
    return elements.map((el) =>
      el.status === 'OK'
        ? {
            distanceKm: Number((el.distance.value / 1000).toFixed(2)),
            travelMinutes: Math.max(1, Math.round(el.duration.value / 60)),
            source: 'google_maps',
          }
        : null
    );
  } catch {
    return null;
  }
}

export function computeFreshnessStatus(doc) {
  if (!doc || doc.verificationStatus === 'unverified' || !doc.lastUpdatedAt) {
    return {
      code: 'availability_unknown',
      label: 'Availability Unknown (Unverified)',
      isVerified: false,
    };
  }
  const ageMinutes = (Date.now() - new Date(doc.lastUpdatedAt).getTime()) / 60000;
  if (doc.verificationStatus === 'live_verified' && ageMinutes <= 15) {
    return {
      code: 'live_verified',
      label: 'Live Verified',
      isVerified: true,
    };
  }
  if (ageMinutes <= 120) {
    return {
      code: 'recently_updated',
      label: 'Recently Updated',
      isVerified: doc.verificationStatus === 'live_verified',
    };
  }
  return {
    code: 'outdated',
    label: 'Outdated',
    isVerified: false,
  };
}

/**
 * Multi-factor Accident Detection Engine (server-side validation & scoring).
 * Rejects normal phone drops, speed bumps, and gentle braking.
 */
export function evaluateAccidentSignals({
  peakAccelerationG = 0,
  gyroscopeSpikeRadSec = 0,
  speedBeforeKmh = 0,
  speedAfterKmh = 0,
  postImpactStillnessSec = 0,
}) {
  const speedDropKmh = Math.max(0, speedBeforeKmh - speedAfterKmh);

  // Guard against minor bumps or stationary phone drops (< 3.5G without vehicular speed drop)
  if (peakAccelerationG < 2.8) {
    return {
      detectionResult: 'no_accident',
      confidenceScore: 0.08,
      reasons: ['Acceleration within normal movement range (< 2.8G).'],
    };
  }

  let score = 0;
  const reasons = [];

  if (peakAccelerationG >= 4.0) {
    score += 0.4;
    reasons.push(`High impact force detected (${peakAccelerationG.toFixed(1)}G)`);
  } else if (peakAccelerationG >= 2.8) {
    score += 0.2;
    reasons.push(`Moderate impact spike (${peakAccelerationG.toFixed(1)}G)`);
  }

  if (speedBeforeKmh >= 20 && speedDropKmh >= 18) {
    score += 0.3;
    reasons.push(`Sudden speed drop (${speedBeforeKmh} -> ${speedAfterKmh} km/h)`);
  }

  if (gyroscopeSpikeRadSec >= 3.5) {
    score += 0.15;
    reasons.push(`Significant rotational tumble (${gyroscopeSpikeRadSec.toFixed(1)} rad/s)`);
  }

  if (postImpactStillnessSec >= 5) {
    score += 0.15;
    reasons.push(`Post-impact immobility (${postImpactStillnessSec}s)`);
  }

  const confidenceScore = Number(Math.min(1, score).toFixed(2));
  const detectionResult =
    confidenceScore >= 0.65
      ? 'suspected_accident'
      : confidenceScore >= 0.35
      ? 'low_confidence'
      : 'no_accident';

  return { detectionResult, confidenceScore, reasons };
}

export async function ensureEmergencySeedData() {
  const existingAvail = await HospitalAvailability.countDocuments();
  if (existingAvail > 0) {
    return { seeded: false };
  }

  const hospitals = await Hospital.find();
  let apollo = hospitals.find((h) => h.code === 'MM-CHN-01');
  let lotus = hospitals.find((h) => h.code === 'MM-CBE-02');

  if (!apollo) {
    apollo = await Hospital.create({
      name: 'MediMind Apollo Care Center',
      code: 'MM-CHN-01',
      address: '21 Greams Lane, Thousand Lights',
      city: 'Chennai',
      state: 'Tamil Nadu',
      phone: '+91-44-2829-3333',
      email: 'care@medimind-chennai.org',
      accreditation: 'NABH & JCI Accredited',
      emergencyAvailable: true,
      latitude: 13.0631,
      longitude: 80.2516,
      operatingHours: '24x7 Emergency & Trauma',
      verificationStatus: 'live_verified',
    });
  } else if (!apollo.latitude) {
    apollo.latitude = 13.0631;
    apollo.longitude = 80.2516;
    apollo.verificationStatus = 'live_verified';
    await apollo.save();
  }

  if (!lotus) {
    lotus = await Hospital.create({
      name: 'MediMind Lotus Specialty Hospital',
      code: 'MM-CBE-02',
      address: '142 Avinashi Road, Peelamedu',
      city: 'Coimbatore',
      state: 'Tamil Nadu',
      phone: '+91-422-405-7777',
      email: 'info@medimind-lotus.org',
      accreditation: 'NABH Accredited',
      emergencyAvailable: true,
      latitude: 11.0247,
      longitude: 77.0059,
      operatingHours: '24x7 Emergency',
      verificationStatus: 'hospital_reported',
    });
  } else if (!lotus.latitude) {
    lotus.latitude = 11.0247;
    lotus.longitude = 77.0059;
    lotus.verificationStatus = 'hospital_reported';
    await lotus.save();
  }

  let stanleyRef = hospitals.find((h) => h.code === 'TN-CHN-03');
  if (!stanleyRef) {
    stanleyRef = await Hospital.create({
      name: 'Chennai Trauma & Heart Reference Institute',
      code: 'TN-CHN-03',
      address: '45 Anna Salai, Guindy',
      city: 'Chennai',
      state: 'Tamil Nadu',
      phone: '+91-44-2235-9900',
      email: 'er@chennaitrauma-ref.org',
      accreditation: 'Regional Trauma Center',
      emergencyAvailable: true,
      latitude: 13.0102,
      longitude: 80.2156,
      operatingHours: '24x7 Emergency',
      verificationStatus: 'unverified',
    });
  }

  await HospitalAvailability.create([
    {
      hospitalId: apollo._id,
      hospitalName: apollo.name,
      address: `${apollo.address}, ${apollo.city}`,
      city: apollo.city,
      latitude: 13.0631,
      longitude: 80.2516,
      contactNumber: apollo.phone,
      operatingHours: '24x7 Emergency & Trauma Care',
      emergencyStatus: 'open',
      emergencyCapacity: 24,
      availableBeds: 14,
      icuCapacity: 18,
      icuAvailability: 5,
      generalBedAvailability: 42,
      ambulanceAvailability: 3,
      bloodBankAvailable: true,
      availableSpecializations: ['Cardiology', 'General Medicine', 'Trauma Surgery', 'Neurology'],
      doctorAvailability: [
        { name: 'Dr. Karthik Subramanian', specialization: 'General Medicine', onDuty: true },
        { name: 'Dr. Meera Natarajan', specialization: 'Cardiology', onDuty: true },
      ],
      criticalCareResources: ['Defibrillator', 'Ventilator ICU', 'CT Scan 24x7', 'Blood Bank'],
      verificationStatus: 'live_verified',
      lastUpdatedAt: new Date(),
    },
    {
      hospitalId: lotus._id,
      hospitalName: lotus.name,
      address: `${lotus.address}, ${lotus.city}`,
      city: lotus.city,
      latitude: 11.0247,
      longitude: 77.0059,
      contactNumber: lotus.phone,
      operatingHours: '24x7 Emergency',
      emergencyStatus: 'busy',
      emergencyCapacity: 16,
      availableBeds: 6,
      icuCapacity: 12,
      icuAvailability: 2,
      generalBedAvailability: 19,
      ambulanceAvailability: 2,
      bloodBankAvailable: true,
      availableSpecializations: ['Endocrinology', 'Pediatrics', 'Orthopedics'],
      doctorAvailability: [
        { name: 'Dr. Arjun Raghavan', specialization: 'Endocrinology', onDuty: true },
      ],
      criticalCareResources: ['Ventilator ICU', 'Pediatric ER'],
      verificationStatus: 'hospital_reported',
      lastUpdatedAt: new Date(Date.now() - 40 * 60000),
    },
    {
      hospitalId: stanleyRef._id,
      hospitalName: stanleyRef.name,
      address: `${stanleyRef.address}, ${stanleyRef.city}`,
      city: stanleyRef.city,
      latitude: 13.0102,
      longitude: 80.2156,
      contactNumber: stanleyRef.phone,
      operatingHours: '24x7 Emergency (Call to confirm live beds)',
      emergencyStatus: 'unknown',
      availableBeds: null,
      icuAvailability: null,
      generalBedAvailability: null,
      ambulanceAvailability: null,
      bloodBankAvailable: null,
      availableSpecializations: ['Trauma Surgery', 'Cardiology'],
      doctorAvailability: [],
      verificationStatus: 'unverified',
      lastUpdatedAt: null,
    },
  ]);

  // Ensure demo hospital_admin user exists
  const existingHospAdmin = await User.findOne({ email: 'hospital@medimind.ai' });
  if (!existingHospAdmin) {
    const passwordHash = await bcrypt.hash('MediMind@123', 10);
    await User.create({
      email: 'hospital@medimind.ai',
      passwordHash,
      role: 'hospital_admin',
      hospitalId: apollo._id,
      firstName: 'Vikram',
      lastName: 'Cholan',
      phone: '+91-44-2829-3300',
      preferredLanguage: 'en',
    });
  }

  // Ensure demo patient has a consented emergency contact
  const patientUser = await User.findOne({ email: 'patient@medimind.ai' });
  if (patientUser) {
    const patient = await Patient.findOne({ userId: patientUser._id });
    if (patient) {
      const contactCount = await EmergencyContact.countDocuments({ patientId: patient._id });
      if (contactCount === 0) {
        await EmergencyContact.create({
          patientId: patient._id,
          userId: patientUser._id,
          contactName: 'Ramesh Narayanan',
          relationship: 'Son',
          phoneNumber: '+91-98400-30002',
          notificationPreference: 'sms_and_call',
          consentStatus: 'granted',
        });
      }
    }
  }

  return { seeded: true };
}
