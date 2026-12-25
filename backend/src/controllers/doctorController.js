import {
  Doctor,
  Appointment,
  Patient,
  MedicalReport,
  MedicalRecord,
  Consultation,
  Prescription,
} from '../models/index.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { getDoctorAvailableSlots } from '../services/appointmentService.js';
import { consultationSchema, prescriptionSchema } from '../validators/schemas.js';
import { recordAudit } from '../services/auditService.js';

export const listDoctors = asyncHandler(async (req, res) => {
  const { specialization, hospitalId, search, includePending } = req.query;
  const filter = {};
  if (includePending !== 'true' || req.user?.role !== 'admin') {
    filter.verificationStatus = 'verified';
  }
  if (specialization) {
    filter.specialization = new RegExp(specialization, 'i');
  }
  if (hospitalId) {
    filter.hospitalId = hospitalId;
  }

  let doctors = await Doctor.find(filter)
    .populate('userId', 'firstName lastName email phone preferredLanguage avatarUrl')
    .populate('hospitalId', 'name city state address')
    .populate('departmentId', 'name code')
    .sort({ rating: -1 });

  if (search) {
    const q = String(search).toLowerCase();
    doctors = doctors.filter((d) => {
      const fullName = `${d.userId?.firstName || ''} ${d.userId?.lastName || ''}`.toLowerCase();
      return (
        fullName.includes(q) ||
        d.specialization.toLowerCase().includes(q) ||
        (d.hospitalId?.name || '').toLowerCase().includes(q)
      );
    });
  }

  res.json({ success: true, data: doctors });
});

export const getDoctorById = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findById(req.params.id)
    .populate('userId', 'firstName lastName email phone avatarUrl')
    .populate('hospitalId', 'name city state address phone')
    .populate('departmentId', 'name code');

  if (!doctor) {
    throw new AppError('Doctor not found.', 404, 'NOT_FOUND');
  }
  res.json({ success: true, data: doctor });
});

export const getDoctorSlots = asyncHandler(async (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  const result = await getDoctorAvailableSlots(req.params.id, String(date));
  res.json({ success: true, data: result });
});

export const getMyDoctorProfile = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findOne({ userId: req.user._id })
    .populate('hospitalId', 'name city')
    .populate('departmentId', 'name');
  if (!doctor) {
    throw new AppError('Doctor profile not found.', 404, 'NOT_FOUND');
  }
  res.json({ success: true, data: { user: req.user, doctor } });
});

export const updateMyDoctorProfile = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findOne({ userId: req.user._id });
  if (!doctor) {
    throw new AppError('Doctor profile not found.', 404, 'NOT_FOUND');
  }

  const allowed = [
    'specialization',
    'qualifications',
    'experienceYears',
    'consultationFee',
    'languages',
    'bio',
    'hospitalId',
    'departmentId',
    'isAcceptingPatients',
  ];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      doctor[key] = req.body[key];
    }
  }
  if (req.body.firstName) req.user.firstName = req.body.firstName;
  if (req.body.lastName) req.user.lastName = req.body.lastName;
  if (req.body.phone !== undefined) req.user.phone = req.body.phone;

  await Promise.all([doctor.save(), req.user.save()]);
  res.json({ success: true, data: { user: req.user, doctor } });
});

export const updateMyAvailability = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findOne({ userId: req.user._id });
  if (!doctor) {
    throw new AppError('Doctor profile not found.', 404, 'NOT_FOUND');
  }
  if (!Array.isArray(req.body.availability)) {
    throw new AppError('availability array is required.', 400, 'VALIDATION_ERROR');
  }
  doctor.availability = req.body.availability;
  await doctor.save();
  res.json({ success: true, data: doctor });
});

export const getAuthorizedPatientHistory = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findOne({ userId: req.user._id });
  if (!doctor) {
    throw new AppError('Doctor profile not found.', 404, 'NOT_FOUND');
  }

  const { patientId } = req.params;
  // Doctor can only view patients with whom they have an appointment relationship AND consent
  const hasAppointment = await Appointment.exists({
    doctorId: doctor._id,
    patientId,
  });

  if (!hasAppointment) {
    throw new AppError(
      'Access denied: you are only authorized to view records for your scheduled patients.',
      403,
      'FORBIDDEN'
    );
  }

  const patient = await Patient.findById(patientId).populate(
    'userId',
    'firstName lastName email phone preferredLanguage'
  );
  if (!patient) {
    throw new AppError('Patient not found.', 404, 'NOT_FOUND');
  }
  if (patient.consentSettings?.shareWithDoctors === false) {
    throw new AppError(
      'Patient has restricted clinical record sharing in privacy settings.',
      403,
      'CONSENT_RESTRICTED'
    );
  }

  const [reports, records, consultations, prescriptions] = await Promise.all([
    MedicalReport.find({ patientId }).sort({ reportDate: -1 }).limit(20),
    MedicalRecord.find({ patientId }).sort({ recordedAt: -1 }).limit(30),
    Consultation.find({ patientId, doctorId: doctor._id }).sort({ createdAt: -1 }),
    Prescription.find({ patientId, doctorId: doctor._id }).sort({ createdAt: -1 }),
  ]);

  await recordAudit({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'DOCTOR_VIEWED_PATIENT_HISTORY',
    resourceType: 'Patient',
    resourceId: patientId,
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    data: { patient, reports, records, consultations, prescriptions },
  });
});

export const upsertConsultation = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findOne({ userId: req.user._id });
  if (!doctor) throw new AppError('Doctor profile not found.', 404, 'NOT_FOUND');

  const data = consultationSchema.parse(req.body);
  const appointment = await Appointment.findOne({
    _id: data.appointmentId,
    doctorId: doctor._id,
  });
  if (!appointment) {
    throw new AppError('Appointment not found for this doctor.', 404, 'NOT_FOUND');
  }

  let consultation = await Consultation.findOne({ appointmentId: appointment._id });
  if (!consultation) {
    consultation = await Consultation.create({
      appointmentId: appointment._id,
      patientId: appointment.patientId,
      doctorId: doctor._id,
      chiefComplaint: data.chiefComplaint,
      clinicalNotes: data.clinicalNotes,
      diagnosisSummary: data.diagnosisSummary,
      followUpDate: data.followUpDate,
      status: data.status,
    });
  } else {
    consultation.chiefComplaint = data.chiefComplaint;
    consultation.clinicalNotes = data.clinicalNotes;
    consultation.diagnosisSummary = data.diagnosisSummary;
    consultation.followUpDate = data.followUpDate;
    consultation.status = data.status;
    await consultation.save();
  }

  if (data.status === 'finalized') {
    appointment.status = 'completed';
    await appointment.save();
  }

  res.json({ success: true, data: consultation });
});

export const approveAiDraft = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findOne({ userId: req.user._id });
  if (!doctor) throw new AppError('Doctor profile not found.', 404, 'NOT_FOUND');

  const consultation = await Consultation.findOne({
    _id: req.params.id,
    doctorId: doctor._id,
  });
  if (!consultation) throw new AppError('Consultation not found.', 404, 'NOT_FOUND');

  consultation.clinicalNotes = req.body.clinicalNotes || consultation.aiDraftNotes;
  consultation.aiDraftApproved = true;
  consultation.approvedAt = new Date();
  consultation.status = req.body.finalize ? 'finalized' : consultation.status;
  await consultation.save();

  res.json({ success: true, data: consultation });
});

export const createPrescription = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findOne({ userId: req.user._id });
  if (!doctor) throw new AppError('Doctor profile not found.', 404, 'NOT_FOUND');

  const consultation = await Consultation.findOne({
    _id: req.params.id,
    doctorId: doctor._id,
  });
  if (!consultation) throw new AppError('Consultation not found.', 404, 'NOT_FOUND');

  const parsed = prescriptionSchema.parse(req.body);
  const prescription = await Prescription.create({
    consultationId: consultation._id,
    patientId: consultation.patientId,
    doctorId: doctor._id,
    medications: parsed.medications,
    notes: parsed.notes,
    validUntil: parsed.validUntil ? new Date(parsed.validUntil) : undefined,
  });

  res.status(201).json({ success: true, data: prescription });
});

