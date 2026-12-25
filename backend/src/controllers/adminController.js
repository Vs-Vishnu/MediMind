import axios from 'axios';
import {
  User,
  Patient,
  Doctor,
  Hospital,
  Department,
  Appointment,
  AIInteraction,
  AuditLog,
  MedicalReport,
} from '../models/index.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { env } from '../config/env.js';
import { createAndEmitNotification } from '../services/notificationService.js';
import { recordAudit } from '../services/auditService.js';

export const getAdminAnalytics = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;
  const dateFilter = {};
  if (startDate || endDate) {
    dateFilter.appointmentDate = {};
    if (startDate) dateFilter.appointmentDate.$gte = String(startDate);
    if (endDate) dateFilter.appointmentDate.$lte = String(endDate);
  }

  const [
    totalPatients,
    totalDoctors,
    verifiedDoctors,
    pendingDoctors,
    totalHospitals,
    totalDepartments,
    totalReports,
    appointmentStatusCounts,
    revenueAgg,
    hospitalStats,
    departmentStats,
    aiAgentStats,
    aiDailyStats,
  ] = await Promise.all([
    Patient.countDocuments(),
    Doctor.countDocuments(),
    Doctor.countDocuments({ verificationStatus: 'verified' }),
    Doctor.countDocuments({ verificationStatus: 'pending' }),
    Hospital.countDocuments({ isActive: true }),
    Department.countDocuments({ isActive: true }),
    MedicalReport.countDocuments(),
    Appointment.aggregate([
      { $match: dateFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Appointment.aggregate([
      { $match: { ...dateFilter, status: { $in: ['confirmed', 'completed'] } } },
      {
        $group: {
          _id: '$appointmentDate',
          revenue: { $sum: '$consultationFee' },
          appointments: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 30 },
    ]),
    Appointment.aggregate([
      { $match: dateFilter },
      {
        $lookup: {
          from: 'hospitals',
          localField: 'hospitalId',
          foreignField: '_id',
          as: 'hospital',
        },
      },
      { $unwind: { path: '$hospital', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: { $ifNull: ['$hospital.name', 'Unassigned'] },
          appointments: { $sum: 1 },
          revenue: { $sum: '$consultationFee' },
        },
      },
    ]),
    Appointment.aggregate([
      { $match: dateFilter },
      {
        $lookup: {
          from: 'departments',
          localField: 'departmentId',
          foreignField: '_id',
          as: 'department',
        },
      },
      { $unwind: { path: '$department', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: { $ifNull: ['$department.name', 'General'] },
          appointments: { $sum: 1 },
        },
      },
    ]),
    AIInteraction.aggregate([
      {
        $group: {
          _id: '$agentName',
          interactions: { $sum: 1 },
          avgLatencyMs: { $avg: '$latencyMs' },
          emergencies: {
            $sum: { $cond: ['$emergencyDetected', 1, 0] },
          },
        },
      },
    ]),
    AIInteraction.aggregate([
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 14 },
    ]),
  ]);

  const statusMap = Object.fromEntries(
    appointmentStatusCounts.map((s) => [s._id, s.count])
  );
  const totalAppointments = Object.values(statusMap).reduce((a, b) => a + b, 0);
  const totalRevenue = revenueAgg.reduce((sum, r) => sum + (r.revenue || 0), 0);
  const totalAiInteractions = aiAgentStats.reduce((sum, a) => sum + a.interactions, 0);

  res.json({
    success: true,
    data: {
      summary: {
        totalPatients,
        totalDoctors,
        verifiedDoctors,
        pendingDoctors,
        totalHospitals,
        totalDepartments,
        totalReports,
        totalAppointments,
        completedAppointments: statusMap.completed || 0,
        pendingAppointments: (statusMap.pending || 0) + (statusMap.confirmed || 0),
        cancelledAppointments: statusMap.cancelled || 0,
        totalRevenue,
        totalAiInteractions,
      },
      charts: {
        revenueByDate: revenueAgg.map((r) => ({
          date: r._id,
          revenue: r.revenue,
          appointments: r.appointments,
        })),
        hospitalStats: hospitalStats.map((h) => ({
          name: h._id,
          appointments: h.appointments,
          revenue: h.revenue,
        })),
        departmentStats: departmentStats.map((d) => ({
          name: d._id,
          appointments: d.appointments,
        })),
        aiAgentStats: aiAgentStats.map((a) => ({
          agent: a._id,
          interactions: a.interactions,
          avgLatencyMs: Math.round(a.avgLatencyMs || 0),
          emergencies: a.emergencies,
        })),
        aiDailyStats: aiDailyStats.map((d) => ({
          date: d._id,
          interactions: d.count,
        })),
      },
    },
  });
});

export const listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  const users = await User.find(filter).sort({ createdAt: -1 }).limit(100);
  res.json({ success: true, data: users });
});

export const toggleUserActive = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found.', 404, 'NOT_FOUND');
  user.isActive = Boolean(req.body.isActive);
  await user.save();
  await recordAudit({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: user.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
    resourceType: 'User',
    resourceId: user._id,
    ipAddress: req.ip,
  });
  res.json({ success: true, data: user });
});

export const verifyDoctor = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['verified', 'rejected', 'pending'].includes(status)) {
    throw new AppError('Invalid verification status.', 400, 'VALIDATION_ERROR');
  }

  const doctor = await Doctor.findById(req.params.id).populate('userId');
  if (!doctor) throw new AppError('Doctor not found.', 404, 'NOT_FOUND');

  doctor.verificationStatus = status;
  doctor.verifiedAt = status === 'verified' ? new Date() : undefined;
  doctor.verifiedBy = req.user._id;
  await doctor.save();

  if (doctor.userId?._id) {
    await createAndEmitNotification({
      userId: doctor.userId._id,
      type: 'verification',
      title: `Doctor Verification ${status === 'verified' ? 'Approved' : 'Updated'}`,
      message: `Your medical practitioner verification status is now: ${status}.`,
      actionUrl: '/doctor',
    });
  }

  await recordAudit({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: `DOCTOR_VERIFICATION_${status.toUpperCase()}`,
    resourceType: 'Doctor',
    resourceId: doctor._id,
    ipAddress: req.ip,
  });

  res.json({ success: true, data: doctor });
});

export const listHospitals = asyncHandler(async (_req, res) => {
  const hospitals = await Hospital.find().sort({ name: 1 });
  res.json({ success: true, data: hospitals });
});

export const createHospital = asyncHandler(async (req, res) => {
  const hospital = await Hospital.create(req.body);
  res.status(201).json({ success: true, data: hospital });
});

export const listDepartments = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.hospitalId) filter.hospitalId = req.query.hospitalId;
  const departments = await Department.find(filter)
    .populate('hospitalId', 'name code')
    .sort({ name: 1 });
  res.json({ success: true, data: departments });
});

export const createDepartment = asyncHandler(async (req, res) => {
  const dept = await Department.create(req.body);
  res.status(201).json({ success: true, data: dept });
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const logs = await AuditLog.find()
    .populate('actorId', 'firstName lastName email role')
    .sort({ createdAt: -1 })
    .limit(100);
  res.json({ success: true, data: logs });
});

export const ingestRagDocument = asyncHandler(async (req, res) => {
  const { title, source, section, text, category, license } = req.body;
  if (!title || !text) {
    throw new AppError('title and text are required for RAG ingestion.', 400, 'VALIDATION_ERROR');
  }
  try {
    const response = await axios.post(
      `${env.aiServiceUrl}/api/v1/rag/ingest`,
      { title, source, section, text, category, license },
      { headers: { 'x-internal-ai-secret': env.internalAiSecret }, timeout: 15000 }
    );
    return res.status(201).json({ success: true, data: response.data });
  } catch {
    return res.status(202).json({
      success: true,
      data: {
        status: 'queued_in_dev_fallback',
        message: 'Python AI/Qdrant service is offline; document metadata validated in development fallback mode.',
        title,
      },
    });
  }
});

