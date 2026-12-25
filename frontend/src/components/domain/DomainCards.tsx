import React from 'react';
import {
  Bot,
  Calendar,
  Check,
  Clock,
  Copy,
  FileText,
  MapPin,
  ShieldAlert,
  Sparkles,
  User,
  Volume2,
} from 'lucide-react';
import { PrimaryButton, SecondaryButton, StatusBadge } from '../ui/Primitives';

export interface DoctorSummary {
  _id: string;
  specialization: string;
  qualifications: string[];
  experienceYears: number;
  consultationFee: number;
  languages: string[];
  bio?: string;
  rating: number;
  verificationStatus: string;
  userId?: { firstName: string; lastName: string; email?: string };
  hospitalId?: { _id?: string; name: string; city: string };
  departmentId?: { name: string };
}

export function DoctorCard({
  doctor,
  onBook,
}: {
  doctor: DoctorSummary;
  onBook?: (doc: DoctorSummary) => void;
}) {
  const fullName = `Dr. ${doctor.userId?.firstName || ''} ${doctor.userId?.lastName || ''}`.trim();
  return (
    <article className="surface-card flex flex-col justify-between gap-4 p-5 transition-shadow hover:shadow-md">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-bold text-white"
              style={{ backgroundColor: 'var(--brand-primary)' }}
              aria-hidden="true"
            >
              {doctor.userId?.firstName?.[0] || 'D'}
            </div>
            <div>
              <h3 className="text-base font-bold">{fullName}</h3>
              <p className="text-sm font-medium" style={{ color: 'var(--brand-secondary)' }}>
                {doctor.specialization}
              </p>
            </div>
          </div>
          <StatusBadge
            status={doctor.verificationStatus === 'verified' ? 'normal' : 'attention'}
            label={doctor.verificationStatus === 'verified' ? 'Verified' : 'Pending'}
          />
        </div>

        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          {doctor.qualifications?.join(', ')} • {doctor.experienceYears} yrs exp • ★ {doctor.rating}
        </p>

        {doctor.hospitalId && (
          <p className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {doctor.hospitalId.name}, {doctor.hospitalId.city}
            </span>
          </p>
        )}

        {doctor.bio && (
          <p className="line-clamp-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
            {doctor.bio}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <div>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Consultation Fee
          </span>
          <p className="text-base font-bold">₹{doctor.consultationFee}</p>
        </div>
        {onBook && (
          <PrimaryButton onClick={() => onBook(doctor)}>Book Slot</PrimaryButton>
        )}
      </div>
    </article>
  );
}

export interface AppointmentItem {
  _id: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  status: string;
  type: string;
  reason: string;
  doctorId?: DoctorSummary;
  patientId?: { _id: string; userId?: { firstName: string; lastName: string; email?: string } };
  familyMemberId?: { fullName: string; relationship: string } | null;
}

export function AppointmentCard({
  appointment,
  role,
  onCancel,
  onAction,
  actionLabel,
}: {
  appointment: AppointmentItem;
  role: 'patient' | 'doctor' | 'admin';
  onCancel?: (id: string) => void;
  onAction?: (appt: AppointmentItem) => void;
  actionLabel?: string;
}) {
  const statusMap: Record<string, 'normal' | 'attention' | 'urgent' | 'info'> = {
    confirmed: 'normal',
    completed: 'info',
    pending: 'attention',
    rescheduled: 'attention',
    cancelled: 'urgent',
    no_show: 'urgent',
  };

  const counterparty =
    role === 'doctor'
      ? `${appointment.patientId?.userId?.firstName || ''} ${appointment.patientId?.userId?.lastName || ''}`.trim()
      : `Dr. ${appointment.doctorId?.userId?.firstName || ''} ${appointment.doctorId?.userId?.lastName || ''}`.trim();

  return (
    <article className="surface-card flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-bold">{counterparty || 'Consultation'}</h3>
          <StatusBadge
            status={statusMap[appointment.status] || 'info'}
            label={appointment.status.toUpperCase()}
          />
          {appointment.familyMemberId && (
            <StatusBadge
              status="info"
              label={`Family: ${appointment.familyMemberId.fullName}`}
            />
          )}
        </div>
        <p className="flex flex-wrap items-center gap-3 text-sm" style={{ color: 'var(--text-secondary)' }}>
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-4 w-4" aria-hidden="true" />
            {appointment.appointmentDate}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-4 w-4" aria-hidden="true" />
            {appointment.startTime} - {appointment.endTime} ({appointment.type})
          </span>
        </p>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Reason: {appointment.reason}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onAction && actionLabel && (
          <PrimaryButton onClick={() => onAction(appointment)}>{actionLabel}</PrimaryButton>
        )}
        {onCancel && !['cancelled', 'completed'].includes(appointment.status) && (
          <SecondaryButton onClick={() => onCancel(appointment._id)}>Cancel</SecondaryButton>
        )}
      </div>
    </article>
  );
}

export function PatientCard({
  name,
  bloodGroup,
  allergies,
  conditions,
  onSelect,
}: {
  name: string;
  bloodGroup?: string;
  allergies?: string[];
  conditions?: string[];
  onSelect?: () => void;
}) {
  return (
    <article className="surface-card space-y-2 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <User className="h-5 w-5" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
          <h3 className="font-bold">{name}</h3>
        </div>
        {bloodGroup && <StatusBadge status="info" label={`Blood: ${bloodGroup}`} />}
      </div>
      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
        Allergies: {allergies?.length ? allergies.join(', ') : 'None recorded'}
      </p>
      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
        Conditions: {conditions?.length ? conditions.join(', ') : 'None recorded'}
      </p>
      {onSelect && (
        <SecondaryButton onClick={onSelect} className="mt-2 w-full">
          Open Clinical History
        </SecondaryButton>
      )}
    </article>
  );
}

export function MedicalReportCard({
  title,
  category,
  reportDate,
  testCount,
  attentionCount,
  onOpen,
}: {
  title: string;
  category: string;
  reportDate: string;
  testCount: number;
  attentionCount: number;
  onOpen: () => void;
}) {
  return (
    <article className="surface-card flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <FileText className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
          <h3 className="font-bold">{title}</h3>
          <StatusBadge
            status={attentionCount > 0 ? 'attention' : 'normal'}
            label={attentionCount > 0 ? `${attentionCount} Attention` : 'All Normal'}
          />
        </div>
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          {category} • {new Date(reportDate).toLocaleDateString()} • {testCount} extracted parameter(s)
        </p>
      </div>
      <SecondaryButton onClick={onOpen}>View Analysis</SecondaryButton>
    </article>
  );
}

export interface ChatMessageItem {
  _id: string;
  sender: 'user' | 'assistant' | 'system';
  agentName?: string;
  content: string;
  citations?: { title: string; section: string; source: string; score: number }[];
  emergencyDetected?: boolean;
  pendingAction?: {
    type: string;
    doctors?: { doctorId: string; name: string; specialization: string; fee: number }[];
  } | null;
  mode?: string;
}

export function AIChatBubble({
  message,
  onSpeak,
  onConfirmDoctor,
}: {
  message: ChatMessageItem;
  onSpeak?: (text: string) => void;
  onConfirmDoctor?: (doctorId: string, doctorName: string) => void;
}) {
  const [copied, setCopied] = React.useState(false);
  const isUser = message.sender === 'user';

  const handleCopy = () => {
    navigator.clipboard?.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
      {!isUser && (
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
          style={{
            backgroundColor: message.emergencyDetected ? '#dc2626' : 'var(--brand-secondary)',
          }}
          aria-hidden="true"
        >
          {message.emergencyDetected ? <ShieldAlert className="h-5 w-5" /> : <Bot className="h-5 w-5" />}
        </div>
      )}

      <div
        className={`max-w-2xl rounded-2xl p-4 shadow-sm ${isUser ? 'text-white' : 'border'}`}
        style={
          isUser
            ? { backgroundColor: 'var(--brand-primary)' }
            : {
                backgroundColor: message.emergencyDetected
                  ? 'var(--status-urgent-bg)'
                  : 'var(--bg-surface)',
                borderColor: message.emergencyDetected
                  ? 'var(--status-urgent-text)'
                  : 'var(--border-subtle)',
                color: message.emergencyDetected
                  ? 'var(--status-urgent-text)'
                  : 'var(--text-primary)',
              }
        }
      >
        {!isUser && (
          <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold opacity-80">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{message.agentName?.replace(/_/g, ' ').toUpperCase() || 'MEDIMIND AI'}</span>
            {message.mode === 'development_fallback' && (
              <span className="rounded px-1.5 py-0.5 text-[10px] border border-current">
                DEV FALLBACK MODE
              </span>
            )}
          </div>
        )}

        <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>

        {!isUser && message.citations && message.citations.length > 0 && (
          <div
            className="mt-3 rounded-xl border p-2.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <p className="font-semibold mb-1">Source References:</p>
            <ul className="space-y-1">
              {message.citations.map((c, idx) => (
                <li key={idx}>
                  • <strong>{c.title}</strong> — {c.section} ({c.source})
                </li>
              ))}
            </ul>
          </div>
        )}

        {!isUser && message.pendingAction?.doctors && onConfirmDoctor && (
          <div className="mt-3 space-y-2">
            <p className="text-xs font-semibold">
              Explicit confirmation required before booking:
            </p>
            <div className="flex flex-wrap gap-2">
              {message.pendingAction.doctors.map((d) => (
                <PrimaryButton
                  key={d.doctorId}
                  onClick={() => onConfirmDoctor(d.doctorId, d.name)}
                >
                  Confirm {d.name} ({d.specialization})
                </PrimaryButton>
              ))}
            </div>
          </div>
        )}

        {!isUser && (
          <div className="mt-2.5 flex items-center gap-3 text-xs opacity-75">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 hover:opacity-100 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            {onSpeak && (
              <button
                type="button"
                onClick={() => onSpeak(message.content)}
                className="inline-flex items-center gap-1 hover:opacity-100 cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Listen</span>
              </button>
            )}
          </div>
        )}
      </div>

      {isUser && (
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            borderColor: 'var(--border-subtle)',
          }}
          aria-hidden="true"
        >
          <User className="h-5 w-5" />
        </div>
      )}
    </div>
  );
}

