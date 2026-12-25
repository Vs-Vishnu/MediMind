import {
  Patient,
  MedicalRecord,
  FamilyMember,
  Appointment,
  MedicalReport,
  User,
} from '../models/index.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { encryptSensitive } from '../utils/crypto.js';
import { familyMemberSchema } from '../validators/schemas.js';
import { recordAudit } from '../services/auditService.js';

async function getOrCreatePatient(userId) {
  let patient = await Patient.findOne({ userId });
  if (!patient) {
    patient = await Patient.create({ userId });
  }
  return patient;
}

export const getMyPatientProfile = asyncHandler(async (req, res) => {
  const patient = await getOrCreatePatient(req.user._id);
  res.json({ success: true, data: { user: req.user, patient } });
});

export const updateMyPatientProfile = asyncHandler(async (req, res) => {
  const patient = await getOrCreatePatient(req.user._id);
  const {
    firstName,
    lastName,
    phone,
    dateOfBirth,
    gender,
    bloodGroup,
    allergies,
    chronicConditions,
    currentMedications,
    emergencyContact,
    address,
    nationalId,
  } = req.body;

  if (firstName) req.user.firstName = firstName;
  if (lastName) req.user.lastName = lastName;
  if (phone !== undefined) req.user.phone = phone;
  await req.user.save();

  if (dateOfBirth !== undefined) patient.dateOfBirth = dateOfBirth || null;
  if (gender) patient.gender = gender;
  if (bloodGroup) patient.bloodGroup = bloodGroup;
  if (Array.isArray(allergies)) patient.allergies = allergies;
  if (Array.isArray(chronicConditions)) patient.chronicConditions = chronicConditions;
  if (Array.isArray(currentMedications)) patient.currentMedications = currentMedications;
  if (emergencyContact) patient.emergencyContact = emergencyContact;
  if (address) patient.address = address;
  if (nationalId) {
    patient.encryptedNationalId = encryptSensitive(nationalId);
  }

  await patient.save();
  res.json({ success: true, data: { user: req.user, patient } });
});

export const updateConsentSettings = asyncHandler(async (req, res) => {
  const patient = await getOrCreatePatient(req.user._id);
  const { shareWithDoctors, aiProcessingConsent, familyAccessConsent, dataRetentionDays } =
    req.body;

  patient.consentSettings = {
    shareWithDoctors:
      typeof shareWithDoctors === 'boolean'
        ? shareWithDoctors
        : patient.consentSettings.shareWithDoctors,
    aiProcessingConsent:
      typeof aiProcessingConsent === 'boolean'
        ? aiProcessingConsent
        : patient.consentSettings.aiProcessingConsent,
    familyAccessConsent:
      typeof familyAccessConsent === 'boolean'
        ? familyAccessConsent
        : patient.consentSettings.familyAccessConsent,
    dataRetentionDays: dataRetentionDays || patient.consentSettings.dataRetentionDays,
    consentUpdatedAt: new Date(),
  };

  await patient.save();
  await recordAudit({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'PATIENT_CONSENT_UPDATED',
    resourceType: 'Patient',
    resourceId: patient._id,
    ipAddress: req.ip,
    details: patient.consentSettings,
  });

  res.json({ success: true, data: { consentSettings: patient.consentSettings } });
});

export const listMedicalRecords = asyncHandler(async (req, res) => {
  const patient = await getOrCreatePatient(req.user._id);
  const query = { patientId: patient._id };
  if (req.query.familyMemberId) {
    query.familyMemberId = req.query.familyMemberId;
  }
  const records = await MedicalRecord.find(query).sort({ recordedAt: -1 }).limit(100);
  res.json({ success: true, data: records });
});

export const addMedicalRecord = asyncHandler(async (req, res) => {
  const patient = await getOrCreatePatient(req.user._id);
  const { recordType, title, summary, metrics, familyMemberId, recordedAt } = req.body;
  if (!recordType || !title || !summary) {
    throw new AppError('recordType, title, and summary are required.', 400, 'VALIDATION_ERROR');
  }

  if (familyMemberId) {
    const member = await FamilyMember.findOne({
      _id: familyMemberId,
      primaryUserId: req.user._id,
      consentGranted: true,
    });
    if (!member) {
      throw new AppError('Authorized family member record not found.', 403, 'FORBIDDEN');
    }
  }

  const record = await MedicalRecord.create({
    patientId: patient._id,
    familyMemberId: familyMemberId || null,
    recordType,
    title,
    summary,
    metrics: metrics || {},
    recordedBy: req.user._id,
    recordedAt: recordedAt ? new Date(recordedAt) : new Date(),
  });

  res.status(201).json({ success: true, data: record });
});

export const listFamilyMembers = asyncHandler(async (req, res) => {
  const members = await FamilyMember.find({ primaryUserId: req.user._id }).sort({
    createdAt: -1,
  });
  res.json({ success: true, data: members });
});

export const addFamilyMember = asyncHandler(async (req, res) => {
  const patient = await getOrCreatePatient(req.user._id);
  const parsed = familyMemberSchema.parse(req.body);
  const member = await FamilyMember.create({
    ...parsed,
    primaryUserId: req.user._id,
    primaryPatientId: patient._id,
    dateOfBirth: parsed.dateOfBirth ? new Date(parsed.dateOfBirth) : undefined,
    consentUpdatedAt: new Date(),
  });
  res.status(201).json({ success: true, data: member });
});

export const updateFamilyMember = asyncHandler(async (req, res) => {
  const member = await FamilyMember.findOne({
    _id: req.params.id,
    primaryUserId: req.user._id,
  });
  if (!member) {
    throw new AppError('Family member not found.', 404, 'NOT_FOUND');
  }

  const fields = [
    'fullName',
    'relationship',
    'gender',
    'bloodGroup',
    'allergies',
    'chronicConditions',
    'consentGranted',
    'accessLevel',
    'reminders',
  ];
  for (const field of fields) {
    if (req.body[field] !== undefined) {
      member[field] = req.body[field];
    }
  }
  if (req.body.consentGranted !== undefined) {
    member.consentUpdatedAt = new Date();
  }
  await member.save();
  res.json({ success: true, data: member });
});

export const deleteFamilyMember = asyncHandler(async (req, res) => {
  const deleted = await FamilyMember.findOneAndDelete({
    _id: req.params.id,
    primaryUserId: req.user._id,
  });
  if (!deleted) {
    throw new AppError('Family member not found.', 404, 'NOT_FOUND');
  }
  res.json({ success: true, message: 'Family profile removed.' });
});

export const requestDataDeletion = asyncHandler(async (req, res) => {
  const patient = await Patient.findOne({ userId: req.user._id });
  if (patient) {
    await MedicalReport.deleteMany({ patientId: patient._id });
    await MedicalRecord.deleteMany({ patientId: patient._id });
    await FamilyMember.deleteMany({ primaryUserId: req.user._id });
    await Appointment.updateMany(
      { patientId: patient._id, status: { $in: ['pending', 'confirmed'] } },
      { status: 'cancelled', cancellationReason: 'Patient data deletion request' }
    );
  }
  await User.findByIdAndUpdate(req.user._id, { isActive: false, refreshTokens: [] });
  await recordAudit({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'PATIENT_DATA_DELETION_EXECUTED',
    resourceType: 'User',
    resourceId: req.user._id,
    ipAddress: req.ip,
  });
  res.json({
    success: true,
    message: 'Your health records and active sessions have been deleted per retention policy.',
  });
});

