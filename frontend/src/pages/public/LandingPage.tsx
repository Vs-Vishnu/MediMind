import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Contrast,
  FileText,
  HeartPulse,
  Lock,
  Mic,
  Moon,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Sun,
  Users,
} from 'lucide-react';
import type { RootState } from '../../store';
import { setLanguage, setTextScale, setTheme } from '../../store/uiSlice';
import { useTranslation } from '../../features/i18n/translations';
import { PrimaryButton, SecondaryButton, StatusBadge } from '../../components/ui/Primitives';
import { DoctorCard, type DoctorSummary } from '../../components/domain/DomainCards';
import { api } from '../../services/api';

const FAQS = [
  {
    q: 'Does MediMind AI replace my doctor?',
    a: 'No. MediMind AI provides educational explanations, structured lab report summaries, and appointment assistance. Clinical diagnoses and prescriptions are always made by qualified doctors.',
  },
  {
    q: 'How are my medical reports and family records protected?',
    a: 'Reports are validated with file signature checks, stored securely, protected by role-based access control, and governed by explicit patient consent settings.',
  },
  {
    q: 'Can senior citizens and Tamil-speaking families use MediMind AI easily?',
    a: 'Yes. You can switch between English and தமிழ் at any time, enlarge text up to X-Large, enable High Contrast mode, and speak questions using the Voice Assistant.',
  },
  {
    q: 'What happens if I report emergency symptoms to the AI assistant?',
    a: 'The safety guardrail immediately identifies emergency warning signs and directs you to emergency care (108 / 112 / 911) without delaying care with extra questions.',
  },
];

const SAMPLE_FEEDBACK = [
  {
    name: 'Sample Patient Caregiver',
    role: 'Synthetic Example — Senior Care',
    quote:
      'Large text mode and Tamil explanations helped our family understand fasting sugar trends before our follow-up visit.',
  },
  {
    name: 'Sample General Physician',
    role: 'Synthetic Example — Outpatient Clinic',
    quote:
      'Having pre-organized lab parameters and AI draft notes ready for physician review saves valuable consultation time.',
  },
];

export function LandingPage() {
  const { language, theme, textScale } = useSelector((s: RootState) => s.ui);
  const user = useSelector((s: RootState) => s.auth.user);
  const dispatch = useDispatch();
  const t = useTranslation(language);

  const [doctors, setDoctors] = useState<DoctorSummary[]>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    api
      .get('/doctors')
      .then((res) => setDoctors((res.data.data || []).slice(0, 3)))
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen">
      {/* 1. Navigation Bar */}
      <header
        className="sticky top-0 z-40 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-xl font-extrabold">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <HeartPulse className="h-6 w-6" aria-hidden="true" />
            </span>
            <span>{t('brand')}</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
            <a href="#features" className="hover:underline">Features</a>
            <Link to="/doctors" className="hover:underline">{t('findDoctors')}</Link>
            <Link to="/services" className="hover:underline">Services</Link>
            <Link to="/about" className="hover:underline">About</Link>
            <Link to="/contact" className="hover:underline">Contact</Link>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => dispatch(setLanguage(language === 'en' ? 'ta' : 'en'))}
              className="rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              {language === 'en' ? 'தமிழ்' : 'English'}
            </button>
            <button
              type="button"
              onClick={() =>
                dispatch(setTextScale(textScale === 'normal' ? 'large' : textScale === 'large' ? 'xlarge' : 'normal'))
              }
              className="rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
              aria-label="Adjust font size"
            >
              A+
            </button>
            <button
              type="button"
              onClick={() =>
                dispatch(setTheme(theme === 'light' ? 'dark' : theme === 'dark' ? 'high-contrast' : 'light'))
              }
              className="rounded-xl border p-2 cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
              aria-label="Switch theme"
            >
              {theme === 'light' ? <Sun className="h-4 w-4" /> : theme === 'dark' ? <Moon className="h-4 w-4" /> : <Contrast className="h-4 w-4" />}
            </button>

            {user ? (
              <Link to={`/${user.role === 'admin' ? 'admin' : user.role === 'doctor' ? 'doctor' : 'patient'}`}>
                <PrimaryButton>{t('dashboard')}</PrimaryButton>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <SecondaryButton>{t('login')}</SecondaryButton>
                </Link>
                <Link to="/register">
                  <PrimaryButton>{t('getStarted')}</PrimaryButton>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* 2. Hero Section */}
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="space-y-6"
            >
              <span
                className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold"
                style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Enterprise Healthcare Ecosystem • English & தமிழ்
              </span>

              <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl leading-[1.1]">
                {t('heroHeadline')}
              </h1>

              <p className="max-w-xl text-lg leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {t('heroSubheading')}
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link to="/register">
                  <PrimaryButton size="lg">
                    <span>{t('getStarted')}</span>
                    <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  </PrimaryButton>
                </Link>
                <a href="#ai-showcase">
                  <SecondaryButton size="lg">{t('exploreAi')}</SecondaryButton>
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-4 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" /> WCAG 2.2 AA Accessible
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-blue-600" /> Encrypted Health Records
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Stethoscope className="h-4 w-4 text-teal-600" /> Doctor-Supervised AI
                </span>
              </div>
            </motion.div>

            {/* Product Mockup Card */}
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4 }}
              className="surface-card space-y-5 p-6 sm:p-8"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
              <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ backgroundColor: 'var(--brand-secondary)' }}>
                    <Bot className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-bold">MediMind Patient Companion</p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Multi-Agent Safety & Citations Active
                    </p>
                  </div>
                </div>
                <StatusBadge status="normal" label="Live System" />
              </div>

              <div className="space-y-3">
                <div className="rounded-xl p-3.5 text-sm" style={{ backgroundColor: 'var(--bg-surface-alt)' }}>
                  <p className="font-semibold mb-1">Extracted Lab Highlight</p>
                  <div className="flex items-center justify-between">
                    <span>Fasting Glucose: <strong>118 mg/dL</strong> (Ref: 70-99)</span>
                    <StatusBadge status="attention" label="Attention" />
                  </div>
                </div>

                <div className="rounded-xl p-3.5 text-sm border" style={{ borderColor: 'var(--border-subtle)' }}>
                  <p className="font-semibold mb-1">AI Guidance (Source-Grounded)</p>
                  <p style={{ color: 'var(--text-secondary)' }}>
                    Mildly elevated fasting glucose should be reviewed with a General Physician. Would you like to see open morning slots with Dr. Karthik?
                  </p>
                </div>

                <div className="flex items-center justify-between rounded-xl p-3.5 text-sm" style={{ backgroundColor: 'var(--mint-soft)' }}>
                  <span className="font-semibold">Voice AI Ready (English / தமிழ்)</span>
                  <Mic className="h-5 w-5" style={{ color: 'var(--brand-secondary)' }} />
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 3 & 4. Healthcare AI Introduction & Main Features */}
        <section id="features" className="border-y py-16" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mb-12 max-w-2xl">
              <h2 className="text-3xl font-extrabold">One Connected Healthcare Platform</h2>
              <p className="mt-2 text-base" style={{ color: 'var(--text-secondary)' }}>
                Designed for first-time patients, senior citizens, busy clinicians, and hospital administrators.
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  icon: Bot,
                  title: 'AI Patient Assistant (EN / தமிழ்)',
                  desc: 'Natural conversations, symptom guidance with emergency red-flag escalation, and voice input/output.',
                },
                {
                  icon: FileText,
                  title: 'Medical Report Analyzer',
                  desc: 'Upload PDF/JPG/PNG reports to extract test values, compare past results, and download clear PDF summaries.',
                },
                {
                  icon: Calendar,
                  title: 'Smart Appointments',
                  desc: 'Search verified doctors, pick real-time slots with double-booking safeguards, and receive instant alerts.',
                },
                {
                  icon: Users,
                  title: 'Family Health Dashboard',
                  desc: 'Manage authorized family profiles, reminders, and shared reports with strict consent controls.',
                },
                {
                  icon: Stethoscope,
                  title: 'Doctor AI Workspace',
                  desc: 'Authorized patient timelines, consultation notes, and AI documentation drafts requiring doctor approval.',
                },
                {
                  icon: Activity,
                  title: 'Enterprise Admin Analytics',
                  desc: 'Live database analytics across hospitals, departments, appointments, revenue, and AI safety metrics.',
                },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <div key={feat.title} className="surface-card p-6 space-y-3">
                    <div
                      className="flex h-11 w-11 items-center justify-center rounded-xl"
                      style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
                    >
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <h3 className="text-lg font-bold">{feat.title}</h3>
                    <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {feat.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5 & 6. AI & Report Showcase + How It Works */}
        <section id="ai-showcase" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 space-y-12">
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="surface-card p-7 space-y-4">
              <StatusBadge status="info" label="LangGraph 6-Agent Architecture" />
              <h2 className="text-2xl font-extrabold">Citation-Grounded RAG & Safety Guardrails</h2>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Specialized agents handle symptom education, Qdrant medical knowledge retrieval with source titles and sections, appointment scheduling with explicit confirmation gates, and physician draft assistance.
              </p>
              <ul className="space-y-2 text-sm">
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Never diagnoses or prescribes independently</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Immediate emergency escalation for red-flag symptoms</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Never invents missing lab reference ranges</li>
              </ul>
            </div>

            <div className="surface-card p-7 space-y-4">
              <StatusBadge status="normal" label="How MediMind AI Works" />
              <h2 className="text-2xl font-extrabold">Simple 3-Step Care Journey</h2>
              <ol className="space-y-4 text-sm">
                <li className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ backgroundColor: 'var(--brand-primary)' }}>1</span>
                  <div>
                    <p className="font-bold">Upload Reports or Ask Questions</p>
                    <p style={{ color: 'var(--text-secondary)' }}>Speak or type in English or Tamil to understand lab parameters and general care options.</p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ backgroundColor: 'var(--brand-primary)' }}>2</span>
                  <div>
                    <p className="font-bold">Book a Verified Doctor</p>
                    <p style={{ color: 'var(--text-secondary)' }}>Filter by specialization and hospital, pick an available slot, and confirm.</p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ backgroundColor: 'var(--brand-primary)' }}>3</span>
                  <div>
                    <p className="font-bold">Doctor-Guided Follow-Up</p>
                    <p style={{ color: 'var(--text-secondary)' }}>Your doctor reviews authorized history and finalizes clinical notes and follow-ups.</p>
                  </div>
                </li>
              </ol>
            </div>
          </div>
        </section>

        {/* 7. Doctor Discovery */}
        {doctors.length > 0 && (
          <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-3xl font-extrabold">Verified Specialists</h2>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Live directory powered by MediMind hospital records
                </p>
              </div>
              <Link to="/doctors">
                <SecondaryButton>View All Doctors</SecondaryButton>
              </Link>
            </div>
            <div className="grid gap-6 md:grid-cols-3">
              {doctors.map((doc) => (
                <DoctorCard key={doc._id} doctor={doc} />
              ))}
            </div>
          </section>
        )}

        {/* 9 & 10. Security + Sample Testimonials */}
        <section className="border-y py-14" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <div className="mx-auto max-w-7xl px-4 sm:px-6 grid gap-8 lg:grid-cols-2">
            <div className="space-y-3">
              <h2 className="text-2xl font-extrabold">Security, Consent & Privacy First</h2>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                MediMind AI enforces JWT refresh-token rotation, AES-256-GCM encryption for sensitive identifiers, file signature validation, immutable audit logs, and granular patient consent controls.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {SAMPLE_FEEDBACK.map((item) => (
                <div key={item.name} className="rounded-xl border p-4 space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  <StatusBadge status="info" label="Sample Example" />
                  <p className="text-sm italic">"{item.quote}"</p>
                  <p className="text-xs font-bold">{item.name} • {item.role}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 11. FAQ */}
        <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 space-y-4">
          <h2 className="text-3xl font-extrabold text-center mb-6">Frequently Asked Questions</h2>
          {FAQS.map((faq, idx) => (
            <div key={faq.q} className="surface-card overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                aria-expanded={openFaq === idx}
                className="flex w-full items-center justify-between p-5 text-left font-bold cursor-pointer"
              >
                <span>{faq.q}</span>
                <ChevronDown className={`h-5 w-5 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`} />
              </button>
              {openFaq === idx && (
                <div className="px-5 pb-5 text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {faq.a}
                </div>
              )}
            </div>
          ))}
        </section>
      </main>

      {/* 12. Footer */}
      <footer className="border-t py-8 px-4 text-center text-sm" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
        <p>© {new Date().getFullYear()} MediMind AI Healthcare Ecosystem. Educational AI — Always consult qualified clinicians for medical decisions.</p>
      </footer>
    </div>
  );
}

