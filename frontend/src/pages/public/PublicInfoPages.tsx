import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { PrimaryButton, SearchBar, SecondaryButton } from '../../components/ui/Primitives';
import { DoctorCard, type DoctorSummary } from '../../components/domain/DomainCards';
import { api } from '../../services/api';

function PublicPageShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b px-4 py-4 sm:px-8" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-bold">
            <ArrowLeft className="h-4 w-4" /> Back to MediMind AI
          </Link>
          <div className="flex gap-2">
            <Link to="/login"><SecondaryButton>Sign In</SecondaryButton></Link>
            <Link to="/register"><PrimaryButton>Get Started</PrimaryButton></Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-8 space-y-6">
        <h1 className="text-3xl font-extrabold">{title}</h1>
        {children}
      </main>
    </div>
  );
}

export function AboutPage() {
  return (
    <PublicPageShell title="About MediMind AI">
      <div className="surface-card p-6 space-y-4 text-base leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        <p>
          MediMind AI is an enterprise intelligent healthcare ecosystem connecting patients, verified doctors, and hospital administrators in a unified, accessible, privacy-first platform.
        </p>
        <p>
          Our multi-agent architecture combines Retrieval-Augmented Generation (RAG), medical document intelligence, and human-in-the-loop clinical safeguards so AI supports care without replacing licensed medical professionals.
        </p>
      </div>
    </PublicPageShell>
  );
}

export function ServicesPage() {
  return (
    <PublicPageShell title="Healthcare & AI Services">
      <div className="grid gap-6 md:grid-cols-2">
        {[
          ['AI Patient Health Companion', 'Bilingual (English & தமிழ்) health guidance, voice interaction, and automatic emergency red-flag escalation.'],
          ['Medical Report Intelligence', 'Secure PDF & image report analysis, reference range comparison, trend tracking, and downloadable summaries.'],
          ['Smart Doctor Appointments', 'Real-time availability slots, double-booking prevention, and automated appointment notifications.'],
          ['Doctor & Hospital Workspace', 'Authorized patient histories, AI-assisted clinical draft notes requiring doctor sign-off, and live analytics.'],
        ].map(([heading, body]) => (
          <div key={heading} className="surface-card p-6 space-y-2">
            <ShieldCheck className="h-6 w-6" style={{ color: 'var(--brand-primary)' }} />
            <h2 className="text-lg font-bold">{heading}</h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{body}</p>
          </div>
        ))}
      </div>
    </PublicPageShell>
  );
}

export function DoctorsPublicPage() {
  const [doctors, setDoctors] = useState<DoctorSummary[]>([]);
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api
      .get('/doctors', { params: search ? { search } : undefined })
      .then((res) => setDoctors(res.data.data || []))
      .catch(() => {});
  }, [search]);

  return (
    <PublicPageShell title="Find Verified Doctors">
      <div className="max-w-md">
        <SearchBar value={search} onChange={setSearch} placeholder="Search by doctor name, specialization, or hospital..." />
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        {doctors.map((doc) => (
          <DoctorCard key={doc._id} doctor={doc} onBook={() => navigate('/login')} />
        ))}
      </div>
    </PublicPageShell>
  );
}

export function ContactPage() {
  return (
    <PublicPageShell title="Contact MediMind Support">
      <div className="surface-card p-6 space-y-4 max-w-xl">
        <p className="flex items-center gap-2 text-sm"><Mail className="h-4 w-4" /> support@medimind.ai</p>
        <p className="flex items-center gap-2 text-sm"><Phone className="h-4 w-4" /> +91-44-2829-3333 (Non-emergency support)</p>
        <p className="flex items-center gap-2 text-sm"><MapPin className="h-4 w-4" /> 21 Greams Lane, Chennai, Tamil Nadu</p>
        <p className="text-xs font-semibold text-red-600">
          For medical emergencies, please call 108 / 112 / 911 immediately.
        </p>
      </div>
    </PublicPageShell>
  );
}

