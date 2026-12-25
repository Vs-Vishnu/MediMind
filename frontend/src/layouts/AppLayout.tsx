import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Activity,
  Bell,
  Bot,
  Building2,
  Calendar,
  ClipboardList,
  Contrast,
  FileText,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  MapPin,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Siren,
  Stethoscope,
  Sun,
  Users,
} from 'lucide-react';
import { io } from 'socket.io-client';
import type { RootState } from '../store';
import { clearAuth } from '../store/authSlice';
import { pushToast, setLanguage, setTextScale, setTheme } from '../store/uiSlice';
import { useTranslation } from '../features/i18n/translations';
import { api } from '../services/api';

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ROLE_NAV: Record<string, NavItem[]> = {
  patient: [
    { to: '/patient', labelKey: 'dashboard', icon: LayoutDashboard },
    { to: '/patient/assistant', labelKey: 'aiAssistant', icon: Bot },
    { to: '/patient/reports', labelKey: 'medicalReports', icon: FileText },
    { to: '/patient/appointments', labelKey: 'appointments', icon: Calendar },
    { to: '/patient/doctors', labelKey: 'findDoctors', icon: Search },
    { to: '/patient/history', labelKey: 'medicalHistory', icon: HeartPulse },
    { to: '/patient/family', labelKey: 'familyHealth', icon: Users },
    { to: '/patient/nearby-hospitals', labelKey: 'nearbyHospitals', icon: MapPin },
    { to: '/patient/emergency', labelKey: 'emergencySos', icon: Siren },
    { to: '/patient/profile', labelKey: 'profile', icon: Settings },
  ],
  doctor: [
    { to: '/doctor', labelKey: 'dashboard', icon: LayoutDashboard },
    { to: '/doctor/appointments', labelKey: 'appointments', icon: Calendar },
    { to: '/doctor/patients', labelKey: 'patients', icon: Users },
    { to: '/doctor/consultations', labelKey: 'consultationNotes', icon: ClipboardList },
    { to: '/doctor/availability', labelKey: 'availability', icon: Stethoscope },
    { to: '/doctor/profile', labelKey: 'profile', icon: Settings },
  ],
  admin: [
    { to: '/admin', labelKey: 'analytics', icon: Activity },
    { to: '/admin/emergency', labelKey: 'emergencyCommand', icon: Siren },
    { to: '/admin/users', labelKey: 'users', icon: Users },
    { to: '/admin/hospitals', labelKey: 'hospitals', icon: Building2 },
    { to: '/admin/ai', labelKey: 'aiManagement', icon: Bot },
    { to: '/admin/audit', labelKey: 'auditLogs', icon: ShieldCheck },
    { to: '/admin/settings', labelKey: 'settings', icon: Settings },
  ],
  hospital_admin: [
    { to: '/hospital', labelKey: 'emergencyCommand', icon: Siren },
  ],
};

export function AppLayout() {
  const user = useSelector((s: RootState) => s.auth.user);
  const accessToken = useSelector((s: RootState) => s.auth.accessToken);
  const { theme, textScale, language } = useSelector((s: RootState) => s.ui);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const t = useTranslation(language);
  const [unreadCount, setUnreadCount] = useState(0);

  const navItems = ROLE_NAV[user?.role || 'patient'] || ROLE_NAV.patient;

  useEffect(() => {
    if (!accessToken) return;
    api
      .get('/notifications')
      .then((res) => setUnreadCount(res.data.data.unreadCount || 0))
      .catch(() => {});

    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const socket = io(socketUrl, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
    });
    socket.on('notification:new', (notif) => {
      setUnreadCount((c) => c + 1);
      dispatch(pushToast({ type: 'info', message: notif.title }));
    });
    return () => {
      socket.disconnect();
    };
  }, [accessToken, dispatch]);

  const handleLogout = async () => {
    try {
      const refreshToken = localStorage.getItem('medimind_refresh_token');
      await api.post('/auth/logout', { refreshToken });
    } catch {
      // ignore network failures on logout
    }
    dispatch(clearAuth());
    navigate('/login');
  };

  const cycleTheme = () => {
    const order = ['light', 'dark', 'high-contrast'] as const;
    const next = order[(order.indexOf(theme) + 1) % order.length];
    dispatch(setTheme(next));
  };

  const cycleScale = () => {
    const order = ['normal', 'large', 'xlarge'] as const;
    const next = order[(order.indexOf(textScale) + 1) % order.length];
    dispatch(setTextScale(next));
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      <a href="#main-content" className="sr-only sr-only-focusable">
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:flex lg:w-72 lg:flex-col lg:justify-between border-r p-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
        aria-label="Primary Sidebar Navigation"
      >
        <div>
          <Link to="/" className="mb-8 flex items-center gap-2.5 text-xl font-extrabold">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <HeartPulse className="h-6 w-6" aria-hidden="true" />
            </span>
            <span>{t('brand')}</span>
          </Link>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === `/${user?.role}`}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
                      isActive ? 'text-white shadow-sm' : 'hover:opacity-80'
                    }`
                  }
                  style={({ isActive }) =>
                    isActive
                      ? { backgroundColor: 'var(--brand-primary)' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{t(item.labelKey)}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="px-2">
            <p className="text-sm font-bold">
              {user?.firstName} {user?.lastName}
            </p>
            <p className="text-xs uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {user?.role}
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50/60 cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{t('logout')}</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex flex-1 flex-col pb-20 lg:pb-0">
        {/* Top Utility Bar */}
        <header
          className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-6"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2 lg:hidden">
            <HeartPulse className="h-6 w-6" style={{ color: 'var(--brand-primary)' }} />
            <span className="font-extrabold">{t('brand')}</span>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => dispatch(setLanguage(language === 'en' ? 'ta' : 'en'))}
              className="rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
              aria-label="Toggle English or Tamil language"
            >
              {language === 'en' ? 'தமிழ் / EN' : 'EN / தமிழ்'}
            </button>

            <button
              type="button"
              onClick={cycleScale}
              className="rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
              aria-label="Adjust text size"
            >
              A{textScale === 'normal' ? '' : textScale === 'large' ? '+' : '++'}
            </button>

            <button
              type="button"
              onClick={cycleTheme}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
              aria-label={`Switch display mode (current: ${theme})`}
            >
              {theme === 'light' ? (
                <Sun className="h-4 w-4" />
              ) : theme === 'dark' ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Contrast className="h-4 w-4" />
              )}
              <span className="hidden sm:inline capitalize">{theme}</span>
            </button>

            <Link
              to={user?.role === 'patient' ? '/patient/profile' : `/${user?.role || 'patient'}`}
              className="relative rounded-xl border p-2"
              style={{ borderColor: 'var(--border-subtle)' }}
              aria-label={`Notifications (${unreadCount} unread)`}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      {/* Floating Patient AI Launcher */}
      {user?.role === 'patient' && (
        <Link
          to="/patient/assistant"
          aria-label="Open MediMind AI Health Assistant"
          className="fixed bottom-20 right-5 z-40 flex items-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-white shadow-xl transition-transform hover:scale-105 lg:bottom-6"
          style={{ backgroundColor: 'var(--brand-secondary)' }}
        >
          <Bot className="h-5 w-5" aria-hidden="true" />
          <span className="hidden sm:inline">{t('aiAssistant')}</span>
        </Link>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t py-2 lg:hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
        aria-label="Mobile Bottom Navigation"
      >
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === `/${user?.role}`}
              className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-semibold"
              style={({ isActive }) => ({
                color: isActive ? 'var(--brand-primary)' : 'var(--text-muted)',
              })}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="truncate max-w-[64px]">{t(item.labelKey)}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

