import { Appointment, Patient, Doctor, FamilyMember } from '../models/index.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import {
  createAppointmentSchema,
  rescheduleAppointmentSchema,
} from '../validators/schemas.js';
import {
  bookAppointmentSafely,
  getDoctorAvailableSlots,
} from '../services/appointmentService.js';
import { createAndEmitNotification } from '../services/notificationService.js';

export const listAppointments = asyncHandler(async (req, res) => {
  const filter = {};

  if (req.user.role === 'patient') {
    const patient = await Patient.findOne({ userId: req.user._id });
    if (!patient) return res.json({ success: true, data: [] });
    filter.patientId = patient._id;
  } else if (req.user.role === 'doctor') {
    const doctor = await Doctor.findOne({ userId: req.user._id });
    if (!doctor) return res.json({ success: true, data: [] });
    filter.doctorId = doctor._id;
  }

  if (req.query.status) filter.status = req.query.status;
  if (req.query.date) filter.appointmentDate = req.query.date;

  const appointments = await Appointment.find(filter)
    .populate({
      path: 'doctorId',
      populate: [
        { path: 'userId', select: 'firstName lastName email phone' },
        { path: 'hospitalId', select: 'name city' },
        { path: 'departmentId', select: 'name' },
      ],
    })
    .populate({
      path: 'patientId',
      populate: { path: 'userId', select: 'firstName lastName email phone' },
    })
    .populate('familyMemberId', 'fullName relationship')
    .sort({ appointmentDate: 1, startTime: 1 });

  res.json({ success: true, data: appointments });
});

export const createAppointment = asyncHandler(async (req, res) => {
  const data = createAppointmentSchema.parse(req.body);
  let patient = await Patient.findOne({ userId: req.user._id });
  if (!patient) {
    patient = await Patient.create({ userId: req.user._id });
  }

  if (data.familyMemberId) {
    const family = await FamilyMember.findOne({
      _id: data.familyMemberId,
      primaryUserId: req.user._id,
      consentGranted: true,
    });
    if (!family) {
      throw new AppError(
        'Authorized family profile not found or consent disabled.',
        403,
        'FORBIDDEN'
      );
    }
  }

  const appointment = await bookAppointmentSafely({
    patientId: patient._id,
    familyMemberId: data.familyMemberId || null,
    doctorId: data.doctorId,
    appointmentDate: data.appointmentDate,
    startTime: data.startTime,
    type: data.type,
    reason: data.reason,
    aiPreScreenSummary: data.aiPreScreenSummary,
    bookedBy: 'patient',
  });

  const doctor = await Doctor.findById(data.doctorId).populate('userId');
  await createAndEmitNotification({
    userId: req.user._id,
    type: 'appointment',
    title: 'Appointment Confirmed',
    titleTa: 'மருத்துவ சந்திப்பு உறுதி செய்யப்பட்டது',
    message: `Confirmed with Dr. ${doctor?.userId?.firstName || ''} ${doctor?.userId?.lastName || ''} on ${data.appointmentDate} at ${data.startTime}.`,
    messageTa: `${data.appointmentDate} அன்று ${data.startTime} மணிக்கு உங்கள் மருத்துவ சந்திப்பு உறுதி செய்யப்பட்டது.`,
    actionUrl: '/patient/appointments',
  });

  if (doctor?.userId?._id) {
    await createAndEmitNotification({
      userId: doctor.userId._id,
      type: 'appointment',
      title: 'New Patient Appointment',
      message: `New ${data.type} appointment scheduled on ${data.appointmentDate} at ${data.startTime}.`,
      actionUrl: '/doctor/appointments',
    });
  }

  res.status(201).json({ success: true, data: appointment });
});

export const rescheduleAppointment = asyncHandler(async (req, res) => {
  const { appointmentDate, startTime, reason } = rescheduleAppointmentSchema.parse(req.body);
  const appointment = await Appointment.findById(req.params.id);
  if (!appointment) throw new AppError('Appointment not found.', 404, 'NOT_FOUND');

  if (req.user.role === 'patient') {
    const patient = await Patient.findOne({ userId: req.user._id });
    if (!patient || appointment.patientId.toString() !== patient._id.toString()) {
      throw new AppError('Forbidden.', 403, 'FORBIDDEN');
    }
  }

  const { slots } = await getDoctorAvailableSlots(appointment.doctorId, appointmentDate);
  const slot = slots.find((s) => s.startTime === startTime && s.available);
  if (!slot) {
    throw new AppError('Requested slot is not available.', 409, 'SLOT_UNAVAILABLE');
  }

  appointment.appointmentDate = appointmentDate;
  appointment.startTime = slot.startTime;
  appointment.endTime = slot.endTime;
  appointment.status = 'rescheduled';
  if (reason) appointment.reason = reason;
  await appointment.save();

  res.json({ success: true, data: appointment });
});

export const cancelAppointment = asyncHandler(async (req, res) => {
  const appointment = await Appointment.findById(req.params.id);
  if (!appointment) throw new AppError('Appointment not found.', 404, 'NOT_FOUND');

  if (req.user.role === 'patient') {
    const patient = await Patient.findOne({ userId: req.user._id });
    if (!patient || appointment.patientId.toString() !== patient._id.toString()) {
      throw new AppError('Forbidden.', 403, 'FORBIDDEN');
    }
  } else if (req.user.role === 'doctor') {
    const doctor = await Doctor.findOne({ userId: req.user._id });
    if (!doctor || appointment.doctorId.toString() !== doctor._id.toString()) {
      throw new AppError('Forbidden.', 403, 'FORBIDDEN');
    }
  }

  appointment.status = 'cancelled';
  appointment.cancellationReason = req.body?.reason || 'Cancelled by user';
  await appointment.save();

  res.json({ success: true, data: appointment });
});

export const updateAppointmentStatus = asyncHandler(async (req, res) => {
  const appointment = await Appointment.findById(req.params.id);
  if (!appointment) throw new AppError('Appointment not found.', 404, 'NOT_FOUND');

  const { status } = req.body;
  if (!['pending', 'confirmed', 'completed', 'cancelled', 'no_show'].includes(status)) {
    throw new AppError('Invalid appointment status.', 400, 'INVALID_STATUS');
  }

  appointment.status = status;
  await appointment.save();
  res.json({ success: true, data: appointment });
});

