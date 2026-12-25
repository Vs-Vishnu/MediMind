import bcrypt from 'bcryptjs';
import {
  User,
  Patient,
  Doctor,
  Hospital,
  Department,
  Appointment,
  MedicalReport,
  MedicalRecord,
  FamilyMember,
  Notification,
} from '../models/index.js';
import { sha256 } from '../utils/crypto.js';
import { ensureEmergencySeedData } from './emergencyService.js';

export async function ensureSeedData() {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) {
    await ensureEmergencySeedData();
    return { seeded: false, message: 'Database already contains data.' };
  }

  const passwordHash = await bcrypt.hash('MediMind@123', 10);

  // 1. Hospitals
  const [apolloHospital, kauveryHospital] = await Hospital.create([
    {
      name: 'MediMind Apollo Care Center',
      code: 'MM-CHN-01',
      address: '21 Greams Lane, Thousand Lights',
      city: 'Chennai',
      state: 'Tamil Nadu',
      phone: '+91-44-2829-3333',
      email: 'care@medimind-chennai.org',
      accreditation: 'NABH & JCI Accredited',
      emergencyAvailable: true,
    },
    {
      name: 'MediMind Lotus Specialty Hospital',
      code: 'MM-CBE-02',
      address: '142 Avinashi Road, Peelamedu',
      city: 'Coimbatore',
      state: 'Tamil Nadu',
      phone: '+91-422-405-7777',
      email: 'info@medimind-lotus.org',
      accreditation: 'NABH Accredited',
      emergencyAvailable: true,
    },
  ]);

  // 2. Departments
  const [cardioDept, generalDept, endoDept, pediatricsDept] =
    await Department.create([
      {
        hospitalId: apolloHospital._id,
        name: 'Cardiology',
        code: 'CARD',
        description: 'Heart, vascular health, hypertension, and lipid management.',
      },
      {
        hospitalId: apolloHospital._id,
        name: 'General Medicine',
        code: 'GENM',
        description: 'Primary care, fever evaluation, preventive screenings, and chronic care.',
      },
      {
        hospitalId: kauveryHospital._id,
        name: 'Endocrinology & Diabetes',
        code: 'ENDO',
        description: 'Thyroid disorders, diabetes care, and metabolic health.',
      },
      {
        hospitalId: kauveryHospital._id,
        name: 'Pediatrics',
        code: 'PEDI',
        description: 'Child and adolescent healthcare and immunizations.',
      },
    ]);

  // 3. Users (Admin, Doctors, Patient, AI Service Account)
  const adminUser = await User.create({
    email: 'admin@medimind.ai',
    passwordHash,
    role: 'admin',
    firstName: 'Ananya',
    lastName: 'Sundaram',
    phone: '+91-98400-10001',
    preferredLanguage: 'en',
  });

  const doctorUsers = await User.create([
    {
      email: 'dr.karthik@medimind.ai',
      passwordHash,
      role: 'doctor',
      firstName: 'Karthik',
      lastName: 'Subramanian',
      phone: '+91-98400-20001',
      preferredLanguage: 'ta',
    },
    {
      email: 'dr.meera@medimind.ai',
      passwordHash,
      role: 'doctor',
      firstName: 'Meera',
      lastName: 'Natarajan',
      phone: '+91-98400-20002',
      preferredLanguage: 'en',
    },
    {
      email: 'dr.arjun@medimind.ai',
      passwordHash,
      role: 'doctor',
      firstName: 'Arjun',
      lastName: 'Raghavan',
      phone: '+91-98400-20003',
      preferredLanguage: 'en',
    },
  ]);

  const patientUser = await User.create({
    email: 'patient@medimind.ai',
    passwordHash,
    role: 'patient',
    firstName: 'Lakshmi',
    lastName: 'Narayanan',
    phone: '+91-98400-30001',
    preferredLanguage: 'en',
  });

  await User.create({
    email: 'assistant@medimind.ai',
    passwordHash,
    role: 'ai_assistant',
    firstName: 'MediMind',
    lastName: 'Assistant',
    preferredLanguage: 'en',
  });

  const standardWeekAvailability = [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    startTime: '09:00',
    endTime: '17:00',
    slotDurationMinutes: 30,
    isAvailable: true,
  }));

  // 4. Doctors
  const [drKarthik, drMeera, drArjun] = await Doctor.create([
    {
      userId: doctorUsers[0]._id,
      hospitalId: apolloHospital._id,
      departmentId: generalDept._id,
      specialization: 'General Medicine',
      qualifications: ['MBBS', 'MD (General Medicine)'],
      registrationNumber: 'TNMC-44912',
      experienceYears: 14,
      consultationFee: 600,
      languages: ['English', 'Tamil'],
      bio: 'Senior primary care physician specializing in fever evaluation, preventive diagnostics, and senior-friendly chronic care.',
      verificationStatus: 'verified',
      verifiedAt: new Date(),
      verifiedBy: adminUser._id,
      availability: standardWeekAvailability,
      rating: 4.9,
      totalReviews: 148,
    },
    {
      userId: doctorUsers[1]._id,
      hospitalId: apolloHospital._id,
      departmentId: cardioDept._id,
      specialization: 'Cardiology',
      qualifications: ['MBBS', 'MD', 'DM (Cardiology)'],
      registrationNumber: 'TNMC-51823',
      experienceYears: 11,
      consultationFee: 950,
      languages: ['English', 'Tamil'],
      bio: 'Preventive cardiologist focused on lipid disorders, hypertension, and non-invasive cardiac diagnostics.',
      verificationStatus: 'verified',
      verifiedAt: new Date(),
      verifiedBy: adminUser._id,
      availability: standardWeekAvailability,
      rating: 4.9,
      totalReviews: 112,
    },
    {
      userId: doctorUsers[2]._id,
      hospitalId: kauveryHospital._id,
      departmentId: endoDept._id,
      specialization: 'Endocrinology',
      qualifications: ['MBBS', 'MD', 'DM (Endocrinology)'],
      registrationNumber: 'TNMC-60341',
      experienceYears: 9,
      consultationFee: 800,
      languages: ['English', 'Tamil'],
      bio: 'Endocrinologist supporting thyroid balance, HbA1c optimization, and metabolic wellness.',
      verificationStatus: 'pending',
      availability: standardWeekAvailability,
      rating: 4.7,
      totalReviews: 64,
    },
  ]);

  // 5. Patient Profile
  const patientProfile = await Patient.create({
    userId: patientUser._id,
    dateOfBirth: new Date('1964-05-14'),
    gender: 'female',
    bloodGroup: 'O+',
    allergies: ['Penicillin'],
    chronicConditions: ['Mild Hypertension', 'Prediabetes Monitoring'],
    currentMedications: ['Telmisartan 40mg once daily (prescribed)'],
    emergencyContact: {
      name: 'Ramesh Narayanan',
      relationship: 'Son',
      phone: '+91-98400-30002',
    },
    address: {
      line1: '18 Besant Avenue, Adyar',
      city: 'Chennai',
      state: 'Tamil Nadu',
      postalCode: '600020',
    },
  });

  // 6. Family Members
  const [familyMember] = await FamilyMember.create([
    {
      primaryUserId: patientUser._id,
      primaryPatientId: patientProfile._id,
      fullName: 'Sundar Narayanan',
      relationship: 'spouse',
      dateOfBirth: new Date('1961-09-22'),
      gender: 'male',
      bloodGroup: 'B+',
      allergies: [],
      chronicConditions: ['Type 2 Diabetes (Controlled)'],
      consentGranted: true,
      accessLevel: 'full_caregiver',
      reminders: [
        {
          title: 'Fasting Blood Sugar Check',
          dueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
          completed: false,
        },
      ],
    },
  ]);

  // 7. Appointments
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const lastWeek = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);

  await Appointment.create([
    {
      patientId: patientProfile._id,
      doctorId: drKarthik._id,
      hospitalId: apolloHospital._id,
      departmentId: generalDept._id,
      appointmentDate: tomorrow,
      startTime: '10:00',
      endTime: '10:30',
      status: 'confirmed',
      type: 'in_person',
      reason: 'Follow-up on fasting glucose and seasonal wellness check',
      consultationFee: drKarthik.consultationFee,
      paymentStatus: 'paid',
      bookedBy: 'patient',
    },
    {
      patientId: patientProfile._id,
      familyMemberId: familyMember._id,
      doctorId: drMeera._id,
      hospitalId: apolloHospital._id,
      departmentId: cardioDept._id,
      appointmentDate: lastWeek,
      startTime: '11:30',
      endTime: '12:00',
      status: 'completed',
      type: 'video',
      reason: 'Lipid profile review and blood pressure check',
      consultationFee: drMeera.consultationFee,
      paymentStatus: 'paid',
      bookedBy: 'patient',
    },
  ]);

  // 8. Sample Medical Reports (for immediate report dashboard & historical comparison)
  await MedicalReport.create([
    {
      patientId: patientProfile._id,
      uploadedBy: patientUser._id,
      title: 'Comprehensive Blood Sugar & Lipid Panel (Recent)',
      category: 'Blood Sugar',
      fileName: 'synthetic-panel-recent.pdf',
      mimeType: 'application/pdf',
      fileSize: 24576,
      storageKey: 'synthetic/panel-recent.pdf',
      checksumSha256: sha256('synthetic-panel-recent'),
      scanStatus: 'clean',
      extractedText:
        'Fasting Blood Glucose: 118 mg/dL (Ref: 70 - 99)\nHbA1c: 6.2 % (Ref: 4.0 - 5.6)\nTotal Cholesterol: 188 mg/dL (Ref: < 200)\nHemoglobin: 13.1 g/dL (Ref: 12.0 - 15.5)',
      parsedTests: [
        {
          testName: 'Fasting Blood Glucose',
          result: '118',
          numericValue: 118,
          unit: 'mg/dL',
          referenceRange: '70 - 99',
          referenceMin: 70,
          referenceMax: 99,
          status: 'attention',
          explanation:
            'Slightly above the laboratory reference range supplied on this report. Discuss dietary and lifestyle follow-up with your doctor.',
          explanationTa:
            'ஆய்வக குறிப்பு வரம்பை விட சற்று அதிகமாக உள்ளது. உங்கள் மருத்துவரிடம் ஆலோசிக்கவும்.',
        },
        {
          testName: 'HbA1c',
          result: '6.2',
          numericValue: 6.2,
          unit: '%',
          referenceRange: '4.0 - 5.6',
          referenceMin: 4.0,
          referenceMax: 5.6,
          status: 'attention',
          explanation:
            'Reflects average blood sugar over the past 2-3 months and is slightly above the supplied reference range.',
          explanationTa:
            'கடந்த 2-3 மாத சராசரி இரத்த சர்க்கரை அளவு சற்று உயர்ந்துள்ளது.',
        },
        {
          testName: 'Total Cholesterol',
          result: '188',
          numericValue: 188,
          unit: 'mg/dL',
          referenceRange: '0 - 200',
          referenceMin: 0,
          referenceMax: 200,
          status: 'normal',
          explanation: 'Within the supplied laboratory reference range.',
          explanationTa: 'சாதாரண வரம்பிற்குள் உள்ளது.',
        },
        {
          testName: 'Hemoglobin',
          result: '13.1',
          numericValue: 13.1,
          unit: 'g/dL',
          referenceRange: '12.0 - 15.5',
          referenceMin: 12.0,
          referenceMax: 15.5,
          status: 'normal',
          explanation: 'Within the supplied laboratory reference range.',
          explanationTa: 'சாதாரண வரம்பிற்குள் உள்ளது.',
        },
      ],
      aiSummary:
        'Synthetic sample report: Cholesterol and Hemoglobin are within the supplied reference ranges. Fasting Blood Glucose and HbA1c are mildly elevated and should be reviewed with your physician.',
      aiSummaryTa:
        'மாதிரி அறிக்கை: கொலஸ்ட்ரால் மற்றும் ஹீமோகுளோபின் சாதாரண வரம்பில் உள்ளன. இரத்த சர்க்கரை சற்று அதிகமாக உள்ளதால் மருத்துவரை அணுகவும்.',
      analysisMode: 'development_fallback',
      isVerifiedMedicalAnalysis: false,
      reportDate: new Date(Date.now() - 2 * 86400000),
    },
    {
      patientId: patientProfile._id,
      uploadedBy: patientUser._id,
      title: 'Baseline Blood Sugar Panel (3 Months Ago)',
      category: 'Blood Sugar',
      fileName: 'synthetic-panel-baseline.pdf',
      mimeType: 'application/pdf',
      fileSize: 21504,
      storageKey: 'synthetic/panel-baseline.pdf',
      checksumSha256: sha256('synthetic-panel-baseline'),
      scanStatus: 'clean',
      extractedText: 'Fasting Blood Glucose: 126 mg/dL (Ref: 70 - 99)\nHbA1c: 6.5 % (Ref: 4.0 - 5.6)',
      parsedTests: [
        {
          testName: 'Fasting Blood Glucose',
          result: '126',
          numericValue: 126,
          unit: 'mg/dL',
          referenceRange: '70 - 99',
          referenceMin: 70,
          referenceMax: 99,
          status: 'attention',
          explanation: 'Above the supplied fasting reference range.',
        },
        {
          testName: 'HbA1c',
          result: '6.5',
          numericValue: 6.5,
          unit: '%',
          referenceRange: '4.0 - 5.6',
          referenceMin: 4.0,
          referenceMax: 5.6,
          status: 'attention',
          explanation: 'Above the supplied HbA1c reference range.',
        },
      ],
      aiSummary: 'Baseline synthetic sample report from 3 months prior for trend comparison.',
      analysisMode: 'development_fallback',
      isVerifiedMedicalAnalysis: false,
      reportDate: new Date(Date.now() - 92 * 86400000),
    },
  ]);

  // 9. Medical Records & Notifications
  await MedicalRecord.create([
    {
      patientId: patientProfile._id,
      recordType: 'vitals',
      title: 'Routine Clinic Vitals',
      summary: 'Blood Pressure 128/82 mmHg, Heart Rate 74 bpm, SpO2 99%',
      metrics: { systolic: 128, diastolic: 82, heartRate: 74, spo2: 99 },
      recordedBy: doctorUsers[0]._id,
    },
  ]);

  await Notification.create([
    {
      userId: patientUser._id,
      type: 'appointment',
      title: 'Upcoming Appointment Confirmed',
      titleTa: 'வரவிருக்கும் மருத்துவ சந்திப்பு உறுதி செய்யப்பட்டது',
      message: `Your appointment with Dr. Karthik Subramanian is scheduled for ${tomorrow} at 10:00.`,
      messageTa: `டாக்டர் கார்த்திக் சுப்பிரமணியனுடனான உங்கள் சந்திப்பு ${tomorrow} காலை 10:00 மணிக்கு திட்டமிடப்பட்டுள்ளது.`,
      priority: 'normal',
      actionUrl: '/patient/appointments',
    },
  ]);

  await ensureEmergencySeedData();
  return { seeded: true, message: 'Synthetic MediMind AI seed data created.' };
}

