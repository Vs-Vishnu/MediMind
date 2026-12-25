import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { ensureSeedData } from '../src/services/seedService.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/medimind_test_suite';

let app;
let patientToken;
let patientRefresh;
let doctorToken;
let adminToken;
let doctorId;
let uploadedReportId;

describe('MediMind AI Backend Integration Suite', () => {
  before(async () => {
    await mongoose.connect(TEST_MONGO_URI);
    await mongoose.connection.dropDatabase();
    await ensureSeedData();
    app = createApp();
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('GET /api/v1/health returns ok', async () => {
    const res = await request(app).get('/api/v1/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  it('Authenticates patient, doctor, admin and enforces refresh rotation', async () => {
    const pLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'patient@medimind.ai', password: 'MediMind@123' });
    assert.equal(pLogin.status, 200);
    patientToken = pLogin.body.data.accessToken;
    patientRefresh = pLogin.body.data.refreshToken;

    const rotated = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: patientRefresh });
    assert.equal(rotated.status, 200);
    assert.ok(rotated.body.data.accessToken);

    const reused = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: patientRefresh });
    assert.equal(reused.status, 401);

    const pRelogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'patient@medimind.ai', password: 'MediMind@123' });
    patientToken = pRelogin.body.data.accessToken;

    const dLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'dr.karthik@medimind.ai', password: 'MediMind@123' });
    assert.equal(dLogin.status, 200);
    doctorToken = dLogin.body.data.accessToken;

    const aLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@medimind.ai', password: 'MediMind@123' });
    assert.equal(aLogin.status, 200);
    adminToken = aLogin.body.data.accessToken;
  });

  it('Enforces RBAC: blocks patient from admin analytics', async () => {
    const res = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${patientToken}`);
    assert.equal(res.status, 403);
  });

  it('Lists verified doctors and prevents double-booking the same slot', async () => {
    const docsRes = await request(app).get('/api/v1/doctors');
    assert.equal(docsRes.status, 200);
    assert.ok(docsRes.body.data.length >= 2);
    doctorId = docsRes.body.data[0]._id;

    const target = new Date(Date.now() + 3 * 86400000);
    if (target.getUTCDay() === 0) target.setUTCDate(target.getUTCDate() + 1);
    const dateStr = target.toISOString().slice(0, 10);

    const slotsRes = await request(app).get(`/api/v1/doctors/${doctorId}/slots?date=${dateStr}`);
    assert.equal(slotsRes.status, 200);
    const openSlot = slotsRes.body.data.slots.find((s) => s.available);
    assert.ok(openSlot);

    const book1 = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        doctorId,
        appointmentDate: dateStr,
        startTime: openSlot.startTime,
        type: 'in_person',
        reason: 'Annual blood pressure checkup',
      });
    assert.equal(book1.status, 201);

    const book2 = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        doctorId,
        appointmentDate: dateStr,
        startTime: openSlot.startTime,
        type: 'in_person',
        reason: 'Duplicate attempt',
      });
    assert.equal(book2.status, 409);
    assert.equal(book2.body.code, 'SLOT_ALREADY_BOOKED');
  });

  it('Uploads a PDF medical report, extracts lab parameters, compares, and exports PDF summary', async () => {
    const fakePdfContent = Buffer.from(
      '%PDF-1.4\nFasting Blood Glucose: 112 mg/dL (Ref: 70 - 99)\nHemoglobin: 13.8 g/dL (Ref: 12.0 - 15.5)\n%%EOF',
      'latin1'
    );

    const uploadRes = await request(app)
      .post('/api/v1/reports/upload')
      .set('Authorization', `Bearer ${patientToken}`)
      .field('title', 'Integration Test Blood Sugar Panel')
      .field('category', 'Blood Sugar')
      .attach('report', fakePdfContent, {
        filename: 'test-report.pdf',
        contentType: 'application/pdf',
      });

    assert.equal(uploadRes.status, 201);
    uploadedReportId = uploadRes.body.data._id;
    assert.ok(uploadRes.body.data.parsedTests.length >= 1);

    const compareRes = await request(app)
      .get(`/api/v1/reports/${uploadedReportId}/compare`)
      .set('Authorization', `Bearer ${patientToken}`);
    assert.equal(compareRes.status, 200);

    const pdfRes = await request(app)
      .get(`/api/v1/reports/${uploadedReportId}/summary-pdf`)
      .set('Authorization', `Bearer ${patientToken}`);
    assert.equal(pdfRes.status, 200);
    assert.ok(pdfRes.headers['content-type'].includes('application/pdf'));
  });

  it('Handles AI patient chat in EN/TA and triggers immediate emergency escalation', async () => {
    const emergencyRes = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        message: 'I have severe chest pain and difficulty breathing',
        language: 'en',
      });
    assert.equal(emergencyRes.status, 200);
    assert.equal(emergencyRes.body.data.assistantMessage.emergencyDetected, true);

    const taRes = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        message: 'எனக்கு காய்ச்சல் மற்றும் தலைவலி உள்ளது',
        language: 'ta',
      });
    assert.equal(taRes.status, 200);
    assert.equal(taRes.body.data.assistantMessage.language, 'ta');
  });

  it('Enforces doctor authorization boundary and supports AI consultation draft approval', async () => {
    const apptsRes = await request(app)
      .get('/api/v1/appointments')
      .set('Authorization', `Bearer ${doctorToken}`);
    assert.equal(apptsRes.status, 200);
    assert.ok(apptsRes.body.data.length >= 1);

    const appt = apptsRes.body.data[0];
    const patientId = appt.patientId._id;

    const historyRes = await request(app)
      .get(`/api/v1/doctors/me/patients/${patientId}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    assert.equal(historyRes.status, 200);

    const consultRes = await request(app)
      .post('/api/v1/doctors/consultations')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        appointmentId: appt._id,
        chiefComplaint: 'Routine blood pressure & fasting sugar check',
        clinicalNotes: 'Initial physician assessment',
        status: 'draft',
      });
    assert.equal(consultRes.status, 200);
    const consultationId = consultRes.body.data._id;

    const draftRes = await request(app)
      .post('/api/v1/ai/doctor-assist')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        appointmentId: appt._id,
        chiefComplaint: 'Routine blood pressure & fasting sugar check',
      });
    assert.equal(draftRes.status, 200);
    assert.ok(draftRes.body.data.draftNotes.includes('REQUIRES'));

    const approveRes = await request(app)
      .patch(`/api/v1/doctors/consultations/${consultationId}/approve-draft`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ finalize: true });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data.aiDraftApproved, true);
    assert.equal(approveRes.body.data.status, 'finalized');
  });

  it('Supports family health profiles and real MongoDB admin analytics', async () => {
    const famRes = await request(app)
      .post('/api/v1/patients/family')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        fullName: 'Meenakshi Narayanan',
        relationship: 'parent',
        bloodGroup: 'A+',
        consentGranted: true,
      });
    assert.equal(famRes.status, 201);

    const analyticsRes = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(analyticsRes.status, 200);
    assert.ok(analyticsRes.body.data.summary.totalPatients >= 1);
    assert.ok(analyticsRes.body.data.summary.totalAppointments >= 3);
    assert.ok(analyticsRes.body.data.summary.totalAiInteractions >= 2);
  });
});
