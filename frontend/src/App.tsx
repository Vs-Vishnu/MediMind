import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { MotionConfig } from 'framer-motion';
import type { RootState } from './store';
import { ToastViewport } from './components/ui/Primitives';
import { AppLayout } from './layouts/AppLayout';
import { ProtectedRoute } from './routes/ProtectedRoute';

import { LandingPage } from './pages/public/LandingPage';
import {
  AboutPage,
  ContactPage,
  DoctorsPublicPage,
  ServicesPage,
} from './pages/public/PublicInfoPages';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
} from './pages/public/AuthPages';

import { PatientDashboard } from './pages/patient/PatientDashboard';
import { PatientAssistantPage } from './pages/patient/PatientAssistantPage';
import { PatientReportsPage } from './pages/patient/PatientReportsPage';
import { PatientAppointmentsPage } from './pages/patient/PatientAppointmentsPage';
import {
  FamilyHealthPage,
  PatientHistoryPage,
  PatientProfilePage,
} from './pages/patient/PatientHistoryFamilyProfile';
import { NearbyHospitalsPage } from './pages/patient/NearbyHospitalsPage';
import { EmergencySosPage } from './pages/patient/EmergencySosPage';

import {
  DoctorAvailabilityProfilePage,
  DoctorConsultationsPage,
  DoctorDashboard,
} from './pages/doctor/DoctorWorkspace';

import {
  AdminAiRagAuditPage,
  AdminAnalyticsDashboard,
  AdminHospitalsPage,
  AdminUsersDoctorsPage,
} from './pages/admin/AdminWorkspace';
import { EmergencyCoordinationPage } from './pages/admin/EmergencyCoordinationPage';

export function App() {
  const { theme, textScale, reducedMotion } = useSelector((s: RootState) => s.ui);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-text-scale', textScale);
    document.documentElement.setAttribute('data-reduced-motion', String(reducedMotion));
  }, [theme, textScale, reducedMotion]);

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
      <BrowserRouter>
        <ToastViewport />
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/doctors" element={<DoctorsPublicPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />

          {/* Patient Protected Routes */}
          <Route
            path="/patient"
            element={
              <ProtectedRoute allowedRoles={['patient']}>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<PatientDashboard />} />
            <Route path="assistant" element={<PatientAssistantPage />} />
            <Route path="reports" element={<PatientReportsPage />} />
            <Route path="appointments" element={<PatientAppointmentsPage defaultTab="appointments" />} />
            <Route path="doctors" element={<PatientAppointmentsPage defaultTab="doctors" />} />
            <Route path="history" element={<PatientHistoryPage />} />
            <Route path="family" element={<FamilyHealthPage />} />
            <Route path="nearby-hospitals" element={<NearbyHospitalsPage />} />
            <Route path="emergency" element={<EmergencySosPage />} />
            <Route path="profile" element={<PatientProfilePage />} />
          </Route>

          {/* Doctor Protected Routes */}
          <Route
            path="/doctor"
            element={
              <ProtectedRoute allowedRoles={['doctor']}>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DoctorDashboard />} />
            <Route path="appointments" element={<DoctorDashboard />} />
            <Route path="patients" element={<DoctorConsultationsPage />} />
            <Route path="consultations" element={<DoctorConsultationsPage />} />
            <Route path="availability" element={<DoctorAvailabilityProfilePage />} />
            <Route path="profile" element={<DoctorAvailabilityProfilePage />} />
          </Route>

          {/* Admin Protected Routes */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<AdminAnalyticsDashboard />} />
            <Route path="emergency" element={<EmergencyCoordinationPage />} />
            <Route path="users" element={<AdminUsersDoctorsPage />} />
            <Route path="hospitals" element={<AdminHospitalsPage />} />
            <Route path="ai" element={<AdminAiRagAuditPage mode="ai" />} />
            <Route path="audit" element={<AdminAiRagAuditPage mode="audit" />} />
            <Route path="settings" element={<AdminAiRagAuditPage mode="settings" />} />
          </Route>

          {/* Authorized Hospital Emergency Coordination Portal */}
          <Route
            path="/hospital"
            element={
              <ProtectedRoute allowedRoles={['hospital_admin', 'admin']}>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<EmergencyCoordinationPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;

