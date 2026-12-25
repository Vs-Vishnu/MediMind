import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  phone: z.string().max(24).optional().default(''),
  role: z.enum(['patient', 'doctor']).optional().default('patient'),
  preferredLanguage: z.enum(['en', 'ta']).optional().default('en'),
  // Optional doctor fields if registering as doctor
  specialization: z.string().max(120).optional(),
  registrationNumber: z.string().max(80).optional(),
  experienceYears: z.number().min(0).max(70).optional(),
  consultationFee: z.number().min(0).optional(),
  hospitalId: z.string().optional(),
  departmentId: z.string().optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8).max(128),
});

export const accessibilitySchema = z.object({
  preferredLanguage: z.enum(['en', 'ta']).optional(),
  accessibilityPrefs: z
    .object({
      theme: z.enum(['light', 'dark', 'high-contrast']).optional(),
      fontSize: z.enum(['normal', 'large', 'xlarge']).optional(),
      reducedMotion: z.boolean().optional(),
      voiceEnabled: z.boolean().optional(),
      screenReaderHints: z.boolean().optional(),
    })
    .optional(),
});

export const createAppointmentSchema = z.object({
  doctorId: z.string().min(1),
  familyMemberId: z.string().nullable().optional(),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
  type: z.enum(['in_person', 'video', 'follow_up']).optional().default('in_person'),
  reason: z.string().min(3).max(500),
  aiPreScreenSummary: z.string().max(2000).optional().default(''),
});

export const rescheduleAppointmentSchema = z.object({
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  reason: z.string().max(500).optional(),
});

export const familyMemberSchema = z.object({
  fullName: z.string().min(2).max(100),
  relationship: z.enum(['spouse', 'child', 'parent', 'grandparent', 'sibling', 'other']),
  dateOfBirth: z.string().optional(),
  gender: z.enum(['female', 'male', 'non_binary', 'prefer_not_to_say']).optional(),
  bloodGroup: z
    .enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'])
    .optional(),
  allergies: z.array(z.string()).optional(),
  chronicConditions: z.array(z.string()).optional(),
  consentGranted: z.boolean().optional().default(true),
  accessLevel: z
    .enum(['full_caregiver', 'appointments_only', 'read_only'])
    .optional()
    .default('full_caregiver'),
});

export const consultationSchema = z.object({
  appointmentId: z.string().min(1),
  chiefComplaint: z.string().max(1000).optional().default(''),
  clinicalNotes: z.string().max(5000).optional().default(''),
  diagnosisSummary: z.string().max(1000).optional().default(''),
  followUpDate: z.string().optional().default(''),
  status: z.enum(['draft', 'finalized']).optional().default('draft'),
});

export const prescriptionSchema = z.object({
  medications: z
    .array(
      z.object({
        name: z.string().min(1),
        dosage: z.string().min(1),
        frequency: z.string().min(1),
        duration: z.string().min(1),
        instructions: z.string().optional().default(''),
      })
    )
    .min(1),
  notes: z.string().max(1000).optional().default(''),
  validUntil: z.string().optional(),
});

export const aiChatSchema = z.object({
  conversationId: z.string().nullable().optional(),
  message: z.string().min(1).max(3000),
  language: z.enum(['en', 'ta']).optional().default('en'),
  voiceTranscript: z.boolean().optional().default(false),
  reportId: z.string().nullable().optional(),
});

