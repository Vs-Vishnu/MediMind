import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { HeartPulse, Shield, Trash2, UserPlus } from 'lucide-react';
import { api } from '../../services/api';
import type { RootState } from '../../store';
import { updateUser } from '../../store/authSlice';
import { pushToast, setLanguage, setReducedMotion, setTextScale, setTheme, type TextScale, type ThemeMode } from '../../store/uiSlice';
import {
  DashboardCard,
  EmptyState,
  InputField,
  PrimaryButton,
  SecondaryButton,
  SelectDropdown,
  StatusBadge,
} from '../../components/ui/Primitives';

export function PatientHistoryPage() {
  const [records, setRecords] = useState<{ _id: string; recordType: string; title: string; summary: string; recordedAt: string }[]>([]);
  const [title, setTitle] = useState('');
  const [recordType, setRecordType] = useState('vitals');
  const [summary, setSummary] = useState('');
  const dispatch = useDispatch();

  const load = () => {
    api.get('/patients/records').then((res) => setRecords(res.data.data || []));
  };

  useEffect(() => {
    load();
  }, []);

  const addRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/patients/records', { recordType, title, summary });
    setTitle('');
    setSummary('');
    dispatch(pushToast({ type: 'success', message: 'Health record added.' }));
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold">Health History & Vitals</h1>

      <DashboardCard title="Log Health Record">
        <form onSubmit={addRecord} className="grid gap-4 sm:grid-cols-3">
          <SelectDropdown
            label="Record Type"
            value={recordType}
            onChange={setRecordType}
            options={[
              { value: 'vitals', label: 'Vitals' },
              { value: 'allergy', label: 'Allergy' },
              { value: 'diagnosis', label: 'Prior Condition' },
              { value: 'immunization', label: 'Immunization' },
            ]}
          />
          <InputField label="Title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Morning BP Reading" />
          <InputField label="Details" required value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="e.g., 124/80 mmHg, pulse 72" />
          <div className="sm:col-span-3">
            <PrimaryButton type="submit">Save Record</PrimaryButton>
          </div>
        </form>
      </DashboardCard>

      <DashboardCard title="Longitudinal Timeline">
        {records.length === 0 ? (
          <EmptyState title="No history entries yet" description="Log vitals or conditions above." />
        ) : (
          <div className="space-y-3">
            {records.map((rec) => (
              <div key={rec._id} className="rounded-xl border p-4 flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <div className="flex items-center gap-2">
                    <HeartPulse className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                    <span className="font-bold">{rec.title}</span>
                    <StatusBadge status="info" label={rec.recordType.toUpperCase()} />
                  </div>
                  <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>{rec.summary}</p>
                </div>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {new Date(rec.recordedAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </DashboardCard>
    </div>
  );
}

export function FamilyHealthPage() {
  const [members, setMembers] = useState<{ _id: string; fullName: string; relationship: string; bloodGroup: string; consentGranted: boolean; accessLevel: string }[]>([]);
  const [fullName, setFullName] = useState('');
  const [relationship, setRelationship] = useState('parent');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const dispatch = useDispatch();

  const load = () => {
    api.get('/patients/family').then((res) => setMembers(res.data.data || []));
  };

  useEffect(() => {
    load();
  }, []);

  const addMember = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/patients/family', {
      fullName,
      relationship,
      bloodGroup,
      consentGranted: true,
    });
    setFullName('');
    dispatch(pushToast({ type: 'success', message: 'Family profile added with consent.' }));
    load();
  };

  const toggleConsent = async (m: { _id: string; consentGranted: boolean }) => {
    await api.put(`/patients/family/${m._id}`, { consentGranted: !m.consentGranted });
    load();
  };

  const removeMember = async (id: string) => {
    await api.delete(`/patients/family/${id}`);
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold">Family Health Dashboard</h1>
      <DashboardCard title="Add Authorized Family Member">
        <form onSubmit={addMember} className="grid gap-4 sm:grid-cols-3">
          <InputField label="Full Name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <SelectDropdown
            label="Relationship"
            value={relationship}
            onChange={setRelationship}
            options={[
              { value: 'parent', label: 'Parent' },
              { value: 'spouse', label: 'Spouse' },
              { value: 'child', label: 'Child' },
              { value: 'grandparent', label: 'Grandparent' },
              { value: 'sibling', label: 'Sibling' },
            ]}
          />
          <SelectDropdown
            label="Blood Group"
            value={bloodGroup}
            onChange={setBloodGroup}
            options={['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'Unknown'].map((b) => ({
              value: b,
              label: b,
            }))}
          />
          <div className="sm:col-span-3">
            <PrimaryButton type="submit">
              <UserPlus className="h-4 w-4" /> Add Family Profile
            </PrimaryButton>
          </div>
        </form>
      </DashboardCard>

      <div className="grid gap-4 md:grid-cols-2">
        {members.map((m) => (
          <DashboardCard
            key={m._id}
            title={m.fullName}
            subtitle={`${m.relationship} • Blood Group: ${m.bloodGroup}`}
            action={
              <StatusBadge
                status={m.consentGranted ? 'normal' : 'attention'}
                label={m.consentGranted ? 'Consent Active' : 'Access Paused'}
              />
            }
          >
            <div className="flex flex-wrap gap-2">
              <SecondaryButton onClick={() => toggleConsent(m)}>
                {m.consentGranted ? 'Pause Consent' : 'Grant Consent'}
              </SecondaryButton>
              <SecondaryButton onClick={() => removeMember(m._id)}>
                <Trash2 className="h-4 w-4 text-red-600" /> Remove
              </SecondaryButton>
            </div>
          </DashboardCard>
        ))}
      </div>
    </div>
  );
}

export function PatientProfilePage() {
  const user = useSelector((s: RootState) => s.auth.user);
  const { theme, textScale, language, reducedMotion } = useSelector((s: RootState) => s.ui);
  const dispatch = useDispatch();

  const [allergies, setAllergies] = useState('');
  const [conditions, setConditions] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [aiConsent, setAiConsent] = useState(true);
  const [doctorConsent, setDoctorConsent] = useState(true);

  useEffect(() => {
    api.get('/patients/me').then((res) => {
      const p = res.data.data?.patient;
      if (p) {
        setBloodGroup(p.bloodGroup || 'Unknown');
        setAllergies((p.allergies || []).join(', '));
        setConditions((p.chronicConditions || []).join(', '));
        setAiConsent(p.consentSettings?.aiProcessingConsent ?? true);
        setDoctorConsent(p.consentSettings?.shareWithDoctors ?? true);
      }
    });
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.put('/patients/me', {
      bloodGroup,
      allergies: allergies.split(',').map((s) => s.trim()).filter(Boolean),
      chronicConditions: conditions.split(',').map((s) => s.trim()).filter(Boolean),
    });
    await api.put('/patients/consent', {
      aiProcessingConsent: aiConsent,
      shareWithDoctors: doctorConsent,
    });
    await api.patch('/auth/preferences', {
      preferredLanguage: language,
      accessibilityPrefs: { theme, fontSize: textScale, reducedMotion },
    });
    if (res.data.data?.user) dispatch(updateUser(res.data.data.user));
    dispatch(pushToast({ type: 'success', message: 'Profile, privacy & accessibility settings saved.' }));
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold">Profile, Accessibility & Privacy Consent</h1>

      <form onSubmit={saveProfile} className="space-y-6">
        <DashboardCard title="Accessibility & Display Preferences" subtitle="Tailored for senior citizens, low vision, and bilingual comfort">
          <div className="grid gap-4 sm:grid-cols-3">
            <SelectDropdown
              label="Display Mode"
              value={theme}
              onChange={(v) => dispatch(setTheme(v as ThemeMode))}
              options={[
                { value: 'light', label: 'Light Mode' },
                { value: 'dark', label: 'Dark Mode' },
                { value: 'high-contrast', label: 'High Contrast Mode' },
              ]}
            />
            <SelectDropdown
              label="Text Size"
              value={textScale}
              onChange={(v) => dispatch(setTextScale(v as TextScale))}
              options={[
                { value: 'normal', label: 'Standard (16px)' },
                { value: 'large', label: 'Large (18px)' },
                { value: 'xlarge', label: 'Extra Large (20px)' },
              ]}
            />
            <SelectDropdown
              label="Language"
              value={language}
              onChange={(v) => dispatch(setLanguage(v as 'en' | 'ta'))}
              options={[
                { value: 'en', label: 'English' },
                { value: 'ta', label: 'தமிழ் (Tamil)' },
              ]}
            />
          </div>
          <label className="mt-4 flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={(e) => dispatch(setReducedMotion(e.target.checked))}
            />
            Reduce animations & motion effects
          </label>
        </DashboardCard>

        <DashboardCard title="Clinical Summary & Consent Controls">
          <div className="grid gap-4 sm:grid-cols-3">
            <InputField label="Account Name" disabled value={`${user?.firstName || ''} ${user?.lastName || ''}`} />
            <SelectDropdown
              label="Blood Group"
              value={bloodGroup}
              onChange={setBloodGroup}
              options={['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'Unknown'].map((b) => ({
                value: b,
                label: b,
              }))}
            />
            <InputField label="Known Allergies (comma-separated)" value={allergies} onChange={(e) => setAllergies(e.target.value)} />
          </div>
          <div className="mt-4">
            <InputField label="Chronic Conditions (comma-separated)" value={conditions} onChange={(e) => setConditions(e.target.value)} />
          </div>

          <div className="mt-4 space-y-2 rounded-xl border p-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <p className="flex items-center gap-2 text-sm font-bold">
              <Shield className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} /> Data Sharing & Consent
            </p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={doctorConsent} onChange={(e) => setDoctorConsent(e.target.checked)} />
              Allow my scheduled doctors to review my medical reports and history
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={aiConsent} onChange={(e) => setAiConsent(e.target.checked)} />
              Allow MediMind AI assistant to summarize reports I explicitly reference
            </label>
          </div>

          <div className="mt-4">
            <PrimaryButton type="submit">Save All Preferences</PrimaryButton>
          </div>
        </DashboardCard>
      </form>
    </div>
  );
}

