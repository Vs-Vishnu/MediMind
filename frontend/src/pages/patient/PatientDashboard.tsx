import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  Bot,
  Calendar,
  FileText,
  HeartPulse,
  MapPin,
  Search,
  Siren,
  Sparkles,
  Users,
} from 'lucide-react';
import type { RootState } from '../../store';
import { useTranslation } from '../../features/i18n/translations';
import { api } from '../../services/api';
import {
  DashboardCard,
  EmptyState,
  LoadingSkeleton,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
} from '../../components/ui/Primitives';
import { AppointmentCard, type AppointmentItem } from '../../components/domain/DomainCards';

export function PatientDashboard() {
  const user = useSelector((s: RootState) => s.auth.user);
  const language = useSelector((s: RootState) => s.ui.language);
  const t = useTranslation(language);

  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [reportsCount, setReportsCount] = useState(0);
  const [familyCount, setFamilyCount] = useState(0);
  const [recordsCount, setRecordsCount] = useState(0);
  const [notifications, setNotifications] = useState<{ _id: string; title: string; message: string; createdAt: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get('/appointments'),
      api.get('/reports'),
      api.get('/patients/family'),
      api.get('/patients/records'),
      api.get('/notifications'),
    ])
      .then(([apptsRes, repRes, famRes, recRes, notifRes]) => {
        setAppointments(apptsRes.data.data || []);
        setReportsCount((repRes.data.data || []).length);
        setFamilyCount((famRes.data.data || []).length);
        setRecordsCount((recRes.data.data || []).length);
        setNotifications((notifRes.data.data?.notifications || []).slice(0, 4));
      })
      .finally(() => setLoading(false));
  }, []);

  const nextAppt = appointments.find((a) => !['cancelled', 'completed'].includes(a.status));

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section
        className="rounded-2xl p-6 sm:p-8 text-white shadow-sm"
        style={{ background: 'linear-gradient(135deg, var(--brand-primary), var(--brand-secondary))' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5" /> MediMind Patient Portal
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold">
              {t('welcomeBack')}, {user?.firstName}
            </h1>
            <p className="text-sm sm:text-base text-white/90">
              {t('safetyDisclaimer')}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/patient/assistant">
              <button className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-900 shadow hover:bg-slate-100 cursor-pointer">
                <Bot className="h-5 w-5 text-teal-600" />
                {t('aiAssistant')}
              </button>
            </Link>
            <Link to="/patient/appointments">
              <button className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-white/10 px-5 py-3 text-sm font-bold text-white hover:bg-white/20 cursor-pointer">
                <Calendar className="h-5 w-5" />
                {t('bookAppointment')}
              </button>
            </Link>
            <Link to="/patient/emergency">
              <button className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-extrabold text-white shadow hover:bg-red-700 cursor-pointer">
                <Siren className="h-5 w-5" />
                {t('emergencySos')}
              </button>
            </Link>
            <Link to="/patient/nearby-hospitals">
              <button className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-white/10 px-5 py-3 text-sm font-bold text-white hover:bg-white/20 cursor-pointer">
                <MapPin className="h-5 w-5" />
                {t('nearbyHospitals')}
              </button>
            </Link>
          </div>
        </div>
      </section>

      {/* Quick Action Overview Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: t('medicalReports'), value: reportsCount, to: '/patient/reports', icon: FileText },
          { label: t('medicalHistory'), value: recordsCount, to: '/patient/history', icon: HeartPulse },
          { label: t('familyHealth'), value: familyCount, to: '/patient/family', icon: Users },
          { label: t('findDoctors'), value: 'Search', to: '/patient/doctors', icon: Search },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} to={card.to} className="surface-card p-5 transition-transform hover:-translate-y-0.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {card.label}
                </span>
                <Icon className="h-5 w-5" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-extrabold">{card.value}</p>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Next Appointment */}
        <DashboardCard
          title={t('nextAppointment')}
          className="lg:col-span-2"
          action={
            <Link to="/patient/appointments">
              <SecondaryButton>Manage All</SecondaryButton>
            </Link>
          }
        >
          {loading ? (
            <LoadingSkeleton rows={2} />
          ) : nextAppt ? (
            <AppointmentCard appointment={nextAppt} role="patient" />
          ) : (
            <EmptyState
              title="No upcoming appointments"
              description="Book a verified doctor slot in seconds."
              action={
                <Link to="/patient/appointments">
                  <PrimaryButton>{t('bookAppointment')}</PrimaryButton>
                </Link>
              }
            />
          )}
        </DashboardCard>

        {/* Recent Activity & Notifications */}
        <DashboardCard title="Recent Activities">
          {loading ? (
            <LoadingSkeleton rows={3} />
          ) : notifications.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No recent alerts.</p>
          ) : (
            <ul className="space-y-3">
              {notifications.map((n) => (
                <li key={n._id} className="rounded-xl border p-3 text-sm" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">{n.title}</span>
                    <StatusBadge status="info" label="Alert" />
                  </div>
                  <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {n.message}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </DashboardCard>
      </div>
    </div>
  );
}

