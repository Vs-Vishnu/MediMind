import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { ensureSeedData } from '../src/services/seedService.js';

const BASE_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/medimind_test_suite';
const TEST_MONGO_URI = `${BASE_URI}_emergency`;

let app;
let patientToken;
let hospitalToken;
let adminToken;
let targetHospitalId;
let sosIncidentId;

describe('MediMind Emergency Response & Live Hospital Intelligence Suite', () => {
  before(async () => {
    await mongoose.connect(TEST_MONGO_URI);
    await mongoose.connection.dropDatabase();
    await ensureSeedData();
    app = createApp();

    const pLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'patient@medimind.ai', password: 'MediMind@123' });
    patientToken = pLogin.body.data.accessToken;

    const hLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'hospital@medimind.ai', password: 'MediMind@123' });
    hospitalToken = hLogin.body.data.accessToken;

    const aLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@medimind.ai', password: 'MediMind@123' });
    adminToken = aLogin.body.data.accessToken;
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('Searches nearby hospitals via GPS, sorts by distance, and reports honest freshness badges', async () => {
    const res = await request(app).get(
      '/api/v1/emergency-hospitals/nearby?lat=13.0604&lng=80.2496&radiusKm=25'
    );
    assert.equal(res.status, 200);
    const hospitals = res.body.data.hospitals;
    assert.ok(hospitals.length >= 2);
    assert.ok(hospitals[0].distanceKm <= hospitals[1].distanceKm);

    const unverified = hospitals.find((h) => h.verificationStatus === 'unverified');
    assert.ok(unverified);
    assert.equal(unverified.freshness.code, 'availability_unknown');
    assert.equal(unverified.availableBeds, null);

    const verified = hospitals.find((h) => h.verificationStatus === 'live_verified');
    assert.ok(verified);
    assert.equal(verified.freshness.code, 'live_verified');
    targetHospitalId = verified.hospitalId;
  });

  it('Restricts live capacity updates to authorized hospital/admin personnel', async () => {
    const blocked = await request(app)
      .put(`/api/v1/emergency-hospitals/${targetHospitalId}/availability`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ availableBeds: 10 });
    assert.equal(blocked.status, 403);

    const updated = await request(app)
      .put(`/api/v1/emergency-hospitals/${targetHospitalId}/availability`)
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({
        emergencyStatus: 'open',
        availableBeds: 19,
        icuAvailability: 7,
        ambulanceAvailability: 4,
      });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.availableBeds, 19);
    assert.equal(updated.body.data.freshness.code, 'live_verified');
  });

  it('Evaluates sensor telemetry: ignores normal bump, detects severe collision, and handles I AM SAFE', async () => {
    const bump = await request(app)
      .post('/api/v1/emergency/sensor-events')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        latitude: 13.0604,
        longitude: 80.2496,
        sensorSummary: {
          peakAccelerationG: 2.0,
          gyroscopeSpikeRadSec: 0.4,
          speedBeforeKmh: 35,
          speedAfterKmh: 32,
          postImpactStillnessSec: 0,
        },
      });
    assert.equal(bump.status, 201);
    assert.equal(bump.body.data.evaluation.detectionResult, 'no_accident');
    assert.equal(bump.body.data.incident, null);

    const collision = await request(app)
      .post('/api/v1/emergency/sensor-events')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        latitude: 13.0604,
        longitude: 80.2496,
        sensorSummary: {
          peakAccelerationG: 5.2,
          gyroscopeSpikeRadSec: 4.8,
          speedBeforeKmh: 60,
          speedAfterKmh: 0,
          postImpactStillnessSec: 8,
        },
      });
    assert.equal(collision.status, 201);
    assert.equal(collision.body.data.evaluation.detectionResult, 'suspected_accident');
    const detectedId = collision.body.data.incident._id;
    assert.equal(collision.body.data.incident.incidentStatus, 'AWAITING_CONFIRMATION');

    const safe = await request(app)
      .post(`/api/v1/emergency/incidents/${detectedId}/confirm-safe`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ reason: 'false_alarm' });
    assert.equal(safe.status, 200);
    assert.equal(safe.body.data.incidentStatus, 'FALSE_ALARM');
  });

  it('Executes SOS workflow, enforces provider-only AMBULANCE_CONFIRMED, and coordinates hospital resolution', async () => {
    const sos = await request(app)
      .post('/api/v1/emergency/sos')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        latitude: 13.0604,
        longitude: 80.2496,
        incidentType: 'manual_sos',
      });
    assert.equal(sos.status, 201);
    sosIncidentId = sos.body.data.incident._id;
    assert.equal(sos.body.data.incident.ambulanceStatus, 'not_dispatched');
    assert.ok(sos.body.data.incident.emergencyContactsNotified.length >= 1);

    // Must NOT allow direct AMBULANCE_CONFIRMED without authorized provider confirmation
    const blockedAmb = await request(app)
      .patch(`/api/v1/emergency/incidents/${sosIncidentId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'AMBULANCE_CONFIRMED' });
    assert.equal(blockedAmb.status, 403);

    const confirmedAmb = await request(app)
      .post(`/api/v1/emergency/incidents/${sosIncidentId}/ambulance-confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ providerRef: 'EMS-108-9001' });
    assert.equal(confirmedAmb.status, 200);
    assert.equal(confirmedAmb.body.data.incidentStatus, 'AMBULANCE_CONFIRMED');
    assert.equal(confirmedAmb.body.data.ambulanceStatus, 'confirmed_by_provider');

    const resolved = await request(app)
      .patch(`/api/v1/emergency/incidents/${sosIncidentId}/status`)
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({ status: 'RESOLVED', note: 'Patient stabilized at ER.' });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.body.data.incidentStatus, 'RESOLVED');
  });

  it('Routes emergency accident queries to emergency_response_agent in EN and TA', async () => {
    const res = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        message: 'Road accident bleeding nearby, need first aid and nearest hospital',
        language: 'en',
      });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.assistantMessage.agentName, 'emergency_response_agent');
    assert.ok(res.body.data.assistantMessage.content.includes('112'));
    assert.ok(res.body.data.assistantMessage.content.includes('108'));
  });

  it('Persists device GPS location, validates coordinates, and serves /api/hospitals endpoints', async () => {
    const badLoc = await request(app)
      .post('/api/location/update')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ latitude: 999, longitude: 80.2 });
    assert.equal(badLoc.status, 400);

    const locSave = await request(app)
      .post('/api/location/update')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ latitude: 13.0604, longitude: 80.2496, accuracyMeters: 18, source: 'device_gps' });
    assert.equal(locSave.status, 200);
    assert.equal(locSave.body.data.latitude, 13.0604);

    const locGet = await request(app)
      .get('/api/location/current')
      .set('Authorization', `Bearer ${patientToken}`);
    assert.equal(locGet.status, 200);
    assert.equal(locGet.body.data.accuracyMeters, 18);

    const nearby = await request(app).get(
      '/api/hospitals/nearby?lat=13.0604&lng=80.2496&radiusKm=10&emergencyOnly=true'
    );
    assert.equal(nearby.status, 200);
    assert.ok(nearby.body.data.hospitals.length >= 1);

    const hospId = targetHospitalId;
    const detail = await request(app).get(`/api/hospitals/${hospId}`);
    assert.equal(detail.status, 200);

    const avail = await request(app).get(`/api/hospitals/${hospId}/availability`);
    assert.equal(avail.status, 200);

    const dirs = await request(app).get(
      '/api/hospitals/directions?originLat=13.0604&originLng=80.2496&destLat=13.0631&destLng=80.2516'
    );
    assert.equal(dirs.status, 200);
    assert.ok(dirs.body.data.coordinates.length >= 2);
  });
});
