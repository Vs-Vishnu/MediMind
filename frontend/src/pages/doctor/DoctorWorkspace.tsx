import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { CheckCircle2, ClipboardList, Sparkles, Stethoscope } from 'lucide-react';
import { api } from '../../services/api';
import type { RootState } from '../../store';
import { pushToast } from '../../store/uiSlice';
import {
  DashboardCard,
  EmptyState,
  InputField,
  LoadingSkeleton,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
} from '../../components/ui/Primitives';
import { AppointmentCard, type AppointmentItem, PatientCard } from '../../components/domain/DomainCards';

export function DoctorDashboard() {
  const user = useSelector((s: RootState) => s.auth.user);
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [doctorProfile, setDoctorProfile] = useState<{ verificationStatus: string; specialization: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/appointments'), api.get('/doctors/me/profile')])
      .then(([apptRes, profRes]) => {
        setAppointments(apptRes.data.data || []);
        setDoctorProfile(profRes.data.data?.doctor || null);
      })
      .finally(() => setLoading(false));
  }, []);

  const upcoming = appointments.filter((a) => !['cancelled', 'completed'].includes(a.status));
  const completed = appointments.filter((a) => a.status === 'completed');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">
            Welcome, Dr. {user?.firstName} {user?.lastName}
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {doctorProfile?.specialization || 'Medical Practitioner'} Workspace
          </p>
        </div>
        {doctorProfile && (
          <StatusBadge
            status={doctorProfile.verificationStatus === 'verified' ? 'normal' : 'attention'}
            label={`Verification: ${doctorProfile.verificationStatus.toUpperCase()}`}
          />
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <DashboardCard title="Upcoming Appointments">
          <p className="text-3xl font-extrabold">{upcoming.length}</p>
        </DashboardCard>
        <DashboardCard title="Completed Consultations">
          <p className="text-3xl font-extrabold">{completed.length}</p>
        </DashboardCard>
        <DashboardCard title="AI Documentation">
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Drafts always require your explicit physician review before finalizing.
          </p>
        </DashboardCard>
      </div>

      <DashboardCard title="Scheduled Appointments">
        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : appointments.length === 0 ? (
          <EmptyState title="No scheduled appointments" description="Your clinic schedule will appear here." />
        ) : (
          <div className="space-y-3">
            {appointments.map((appt) => (
              <AppointmentCard key={appt._id} appointment={appt} role="doctor" />
            ))}
          </div>
        )}
      </DashboardCard>
    </div>
  );
}

export function DoctorConsultationsPage() {
  const dispatch = useDispatch();
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [selectedAppt, setSelectedAppt] = useState<AppointmentItem | null>(null);
  const [patientHistory, setPatientHistory] = useState<{
    patient?: { bloodGroup: string; allergies: string[]; chronicConditions: string[]; userId?: { firstName: string; lastName: string } };
    reports: { _id: string; title: string; aiSummary: string; parsedTests: { testName: string; result: string; unit: string; status: string }[] }[];
  } | null>(null);

  const [consultationId, setConsultationId] = useState<string | null>(null);
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [aiDraft, setAiDraft] = useState('');
  const [diagnosisSummary, setDiagnosisSummary] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');

  useEffect(() => {
    api.get('/appointments').then((res) => {
      const items = res.data.data || [];
      setAppointments(items);
      if (items.length > 0) selectAppointment(items[0]);
    });
  }, []);

  const selectAppointment = async (appt: AppointmentItem) => {
    setSelectedAppt(appt);
    setChiefComplaint(appt.reason || '');
    setConsultationId(null);
    setAiDraft('');
    if (appt.patientId?._id) {
      try {
        const res = await api.get(`/doctors/me/patients/${appt.patientId._id}`);
        setPatientHistory(res.data.data);
      } catch {
        setPatientHistory(null);
      }
    }
  };

  const saveDraft = async (finalize = false) => {
    if (!selectedAppt) return;
    const res = await api.post('/doctors/consultations', {
      appointmentId: selectedAppt._id,
      chiefComplaint,
      clinicalNotes,
      diagnosisSummary,
      followUpDate,
      status: finalize ? 'finalized' : 'draft',
    });
    setConsultationId(res.data.data._id);
    dispatch(
      pushToast({
        type: 'success',
        message: finalize ? 'Consultation finalized.' : 'Consultation draft saved.',
      })
    );
    return res.data.data._id;
  };

  const generateAiAssist = async () => {
    if (!selectedAppt) return;
    let cId = consultationId;
    if (!cId) {
      cId = await saveDraft(false);
    }
    const res = await api.post('/ai/doctor-assist', {
      appointmentId: selectedAppt._id,
      patientId: selectedAppt.patientId?._id,
      chiefComplaint,
    });
    setAiDraft(res.data.data.draftNotes);
    dispatch(pushToast({ type: 'info', message: 'AI draft generated — requires your review.' }));
  };

  const approveAiDraft = async () => {
    if (!consultationId) return;
    const res = await api.patch(`/doctors/consultations/${consultationId}/approve-draft`, {
      clinicalNotes: aiDraft,
      finalize: false,
    });
    setClinicalNotes(res.data.data.clinicalNotes);
    dispatch(pushToast({ type: 'success', message: 'AI draft approved into clinical notes.' }));
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold">Doctor Clinical Workspace & AI Note Assistant</h1>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-1">
          <h2 className="text-base font-bold">Select Appointment</h2>
          {appointments.map((a) => (
            <button
              key={a._id}
              onClick={() => selectAppointment(a)}
              className="w-full text-left surface-card p-4 space-y-1 cursor-pointer"
              style={
                selectedAppt?._id === a._id
                  ? { borderColor: 'var(--brand-primary)', borderWidth: '2px' }
                  : undefined
              }
            >
              <p className="font-bold">
                {a.patientId?.userId?.firstName} {a.patientId?.userId?.lastName}
              </p>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {a.appointmentDate} at {a.startTime} • {a.status}
              </p>
              <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                {a.reason}
              </p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-2 space-y-6">
          {patientHistory?.patient && (
            <PatientCard
              name={`${patientHistory.patient.userId?.firstName || ''} ${patientHistory.patient.userId?.lastName || ''}`}
              bloodGroup={patientHistory.patient.bloodGroup}
              allergies={patientHistory.patient.allergies}
              conditions={patientHistory.patient.chronicConditions}
            />
          )}

          {patientHistory && patientHistory.reports.length > 0 && (
            <DashboardCard title="Authorized Patient Lab Reports">
              <div className="space-y-3">
                {patientHistory.reports.map((rep) => (
                  <div key={rep._id} className="rounded-xl border p-3 text-sm" style={{ borderColor: 'var(--border-subtle)' }}>
                    <p className="font-bold">{rep.title}</p>
                    <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>{rep.aiSummary}</p>
                  </div>
                ))}
              </div>
            </DashboardCard>
          )}

          <DashboardCard
            title="Consultation Notes"
            action={
              <SecondaryButton onClick={generateAiAssist}>
                <Sparkles className="h-4 w-4" /> Draft with AI Assistant
              </SecondaryButton>
            }
          >
            <div className="space-y-4">
              <InputField label="Chief Complaint" value={chiefComplaint} onChange={(e) => setChiefComplaint(e.target.value)} />

              {aiDraft && (
                <div className="rounded-xl border p-4 space-y-3" style={{ backgroundColor: 'var(--brand-soft)', borderColor: 'var(--brand-primary)' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase">AI Generated Draft (Unapproved)</span>
                    <PrimaryButton onClick={approveAiDraft}>
                      <CheckCircle2 className="h-4 w-4" /> Approve Draft into Notes
                    </PrimaryButton>
                  </div>
                  <pre className="whitespace-pre-wrap text-xs font-sans">{aiDraft}</pre>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-semibold">Clinical Notes (Doctor Authored / Approved)</label>
                <textarea
                  rows={5}
                  value={clinicalNotes}
                  onChange={(e) => setClinicalNotes(e.target.value)}
                  className="w-full rounded-xl border p-3 text-sm"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <InputField label="Clinical Assessment / Diagnosis" value={diagnosisSummary} onChange={(e) => setDiagnosisSummary(e.target.value)} />
                <InputField label="Follow-Up Date" type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
              </div>

              <div className="flex gap-2">
                <SecondaryButton onClick={() => saveDraft(false)}>
                  <ClipboardList className="h-4 w-4" /> Save Draft
                </SecondaryButton>
                <PrimaryButton onClick={() => saveDraft(true)}>Finalize Consultation</PrimaryButton>
              </div>
            </div>
          </DashboardCard>
        </div>
      </div>
    </div>
  );
}

export function DoctorAvailabilityProfilePage() {
  const dispatch = useDispatch();
  const [specialization, setSpecialization] = useState('');
  const [fee, setFee] = useState('600');
  const [bio, setBio] = useState('');

  useEffect(() => {
    api.get('/doctors/me/profile').then((res) => {
      const d = res.data.data?.doctor;
      if (d) {
        setSpecialization(d.specialization || '');
        setFee(String(d.consultationFee || 500));
        setBio(d.bio || '');
      }
    });
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.put('/doctors/me/profile', {
      specialization,
      consultationFee: Number(fee),
      bio,
    });
    dispatch(pushToast({ type: 'success', message: 'Doctor profile updated.' }));
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold flex items-center gap-2">
        <Stethoscope className="h-6 w-6" /> Availability & Practitioner Profile
      </h1>
      <DashboardCard title="Practice Settings">
        <form onSubmit={save} className="space-y-4 max-w-xl">
          <InputField label="Specialization" value={specialization} onChange={(e) => setSpecialization(e.target.value)} />
          <InputField label="Consultation Fee (INR)" type="number" value={fee} onChange={(e) => setFee(e.target.value)} />
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold">Professional Bio</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="rounded-xl border p-3 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
            />
          </div>
          <PrimaryButton type="submit">Update Practitioner Profile</PrimaryButton>
        </form>
      </DashboardCard>
    </div>
  );
}

