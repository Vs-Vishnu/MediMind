import { Appointment } from '../models/Appointment.js';
import { Doctor } from '../models/Doctor.js';
import { AppError } from '../utils/errors.js';

function timeToMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(totalMinutes) {
  const h = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const m = String(totalMinutes % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export async function getDoctorAvailableSlots(doctorId, dateStr) {
  const doctor = await Doctor.findById(doctorId);
  if (!doctor || doctor.verificationStatus !== 'verified' || !doctor.isAcceptingPatients) {
    throw new AppError('Doctor not found or not currently accepting appointments.', 404, 'DOCTOR_UNAVAILABLE');
  }

  const parsedDate = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime())) {
    throw new AppError('Invalid appointment date format.', 400, 'INVALID_DATE');
  }

  const dayOfWeek = parsedDate.getUTCDay();
  const daySchedules = (doctor.availability || []).filter(
    (s) => s.dayOfWeek === dayOfWeek && s.isAvailable
  );

  if (daySchedules.length === 0) {
    return { date: dateStr, slots: [] };
  }

  const booked = await Appointment.find({
    doctorId: doctor._id,
    appointmentDate: dateStr,
    status: { $in: ['pending', 'confirmed', 'rescheduled'] },
  }).select('startTime');

  const bookedSet = new Set(booked.map((b) => b.startTime));
  const slots = [];

  for (const sched of daySchedules) {
    const startMin = timeToMinutes(sched.startTime);
    const endMin = timeToMinutes(sched.endTime);
    const duration = sched.slotDurationMinutes || 30;

    for (let t = startMin; t + duration <= endMin; t += duration) {
      const startTime = minutesToTime(t);
      const endTime = minutesToTime(t + duration);
      slots.push({
        startTime,
        endTime,
        available: !bookedSet.has(startTime),
      });
    }
  }

  return { date: dateStr, slots };
}

export async function bookAppointmentSafely({
  patientId,
  familyMemberId = null,
  doctorId,
  appointmentDate,
  startTime,
  type = 'in_person',
  reason,
  aiPreScreenSummary = '',
  bookedBy = 'patient',
}) {
  const doctor = await Doctor.findById(doctorId);
  if (!doctor || doctor.verificationStatus !== 'verified') {
    throw new AppError('Selected doctor is not available for booking.', 400, 'DOCTOR_UNAVAILABLE');
  }

  const { slots } = await getDoctorAvailableSlots(doctorId, appointmentDate);
  const matchingSlot = slots.find((s) => s.startTime === startTime);

  if (!matchingSlot) {
    throw new AppError(
      'Selected time is outside the doctor availability schedule.',
      400,
      'INVALID_SLOT'
    );
  }
  if (!matchingSlot.available) {
    throw new AppError(
      'This appointment slot is already booked. Please choose another time.',
      409,
      'SLOT_ALREADY_BOOKED'
    );
  }

  const appointment = await Appointment.create({
    patientId,
    familyMemberId: familyMemberId || null,
    doctorId: doctor._id,
    hospitalId: doctor.hospitalId,
    departmentId: doctor.departmentId,
    appointmentDate,
    startTime: matchingSlot.startTime,
    endTime: matchingSlot.endTime,
    status: 'confirmed',
    type,
    reason,
    aiPreScreenSummary,
    consultationFee: doctor.consultationFee,
    paymentStatus: 'paid',
    bookedBy,
  });

  return appointment;
}

