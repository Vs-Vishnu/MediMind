import React, { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../../services/api';
import { pushToast } from '../../store/uiSlice';
import {
  DashboardCard,
  DataTable,
  InputField,
  LoadingSkeleton,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
} from '../../components/ui/Primitives';

interface AnalyticsData {
  summary: {
    totalPatients: number;
    totalDoctors: number;
    verifiedDoctors: number;
    pendingDoctors: number;
    totalHospitals: number;
    totalDepartments: number;
    totalReports: number;
    totalAppointments: number;
    completedAppointments: number;
    pendingAppointments: number;
    cancelledAppointments: number;
    totalRevenue: number;
    totalAiInteractions: number;
  };
  charts: {
    revenueByDate: { date: string; revenue: number; appointments: number }[];
    hospitalStats: { name: string; appointments: number; revenue: number }[];
    departmentStats: { name: string; appointments: number }[];
    aiAgentStats: { agent: string; interactions: number; avgLatencyMs: number }[];
  };
}

export function AdminAnalyticsDashboard() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = () => {
    setLoading(true);
    api
      .get('/admin/analytics', {
        params: {
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {}),
        },
      })
      .then((res) => setData(res.data.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const exportCsv = () => {
    if (!data) return;
    const rows = Object.entries(data.summary).map(([k, v]) => `${k},${v}`);
    const blob = new Blob([`Metric,Value\n${rows.join('\n')}`], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medimind-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading || !data) return <LoadingSkeleton rows={6} />;

  const s = data.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Enterprise Healthcare Analytics</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Calculated live from MongoDB collections — zero hardcoded metrics.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <InputField label="From" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <InputField label="To" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          <PrimaryButton onClick={fetchAnalytics}>Apply Filter</PrimaryButton>
          <SecondaryButton onClick={exportCsv}>
            <Download className="h-4 w-4" /> Export CSV
          </SecondaryButton>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ['Total Patients', s.totalPatients],
          ['Verified Doctors', `${s.verifiedDoctors} / ${s.totalDoctors}`],
          ['Total Appointments', s.totalAppointments],
          ['Completed / Pending / Cancelled', `${s.completedAppointments} / ${s.pendingAppointments} / ${s.cancelledAppointments}`],
          ['Consultation Revenue', `₹${s.totalRevenue.toLocaleString()}`],
        ].map(([label, val]) => (
          <div key={String(label)} className="surface-card p-5">
            <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              {label}
            </p>
            <p className="mt-2 text-2xl font-extrabold">{val}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <DashboardCard title="Revenue & Appointment Trend">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.charts.revenueByDate}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Line type="monotone" dataKey="revenue" stroke="#0b5ed7" strokeWidth={3} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </DashboardCard>

        <DashboardCard title="AI Multi-Agent Usage">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.aiAgentStats}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="agent" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="interactions" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </DashboardCard>
      </div>

      <DashboardCard title="Hospital & Department Breakdown">
        <DataTable
          keyExtractor={(h) => h.name}
          rows={data.charts.hospitalStats}
          columns={[
            { header: 'Hospital', render: (h) => <strong>{h.name}</strong> },
            { header: 'Appointments', render: (h) => h.appointments },
            { header: 'Revenue', render: (h) => `₹${h.revenue.toLocaleString()}` },
          ]}
        />
      </DashboardCard>
    </div>
  );
}

export function AdminUsersDoctorsPage() {
  const dispatch = useDispatch();
  const [users, setUsers] = useState<{ _id: string; firstName: string; lastName: string; email: string; role: string; isActive: boolean }[]>([]);
  const [doctors, setDoctors] = useState<{ _id: string; specialization: string; registrationNumber: string; verificationStatus: string; userId?: { firstName: string; lastName: string; email: string } }[]>([]);

  const load = () => {
    Promise.all([
      api.get('/admin/users'),
      api.get('/doctors', { params: { includePending: 'true' } }),
    ]).then(([uRes, dRes]) => {
      setUsers(uRes.data.data || []);
      setDoctors(dRes.data.data || []);
    });
  };

  useEffect(() => {
    load();
  }, []);

  const verifyDoc = async (id: string, status: 'verified' | 'rejected') => {
    await api.patch(`/admin/doctors/${id}/verify`, { status });
    dispatch(pushToast({ type: 'success', message: `Doctor ${status}.` }));
    load();
  };

  const toggleActive = async (id: string, current: boolean) => {
    await api.patch(`/admin/users/${id}/active`, { isActive: !current });
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold">User & Doctor Verification Management</h1>

      <DashboardCard title="Doctor Credentials & Verification">
        <DataTable
          keyExtractor={(d) => d._id}
          rows={doctors}
          columns={[
            {
              header: 'Doctor',
              render: (d) => <strong>Dr. {d.userId?.firstName} {d.userId?.lastName}</strong>,
            },
            { header: 'Specialty', render: (d) => d.specialization },
            { header: 'Reg. No.', render: (d) => d.registrationNumber },
            {
              header: 'Status',
              render: (d) => (
                <StatusBadge
                  status={d.verificationStatus === 'verified' ? 'normal' : d.verificationStatus === 'pending' ? 'attention' : 'urgent'}
                  label={d.verificationStatus.toUpperCase()}
                />
              ),
            },
            {
              header: 'Actions',
              render: (d) => (
                <div className="flex gap-2">
                  <PrimaryButton onClick={() => verifyDoc(d._id, 'verified')}>Verify</PrimaryButton>
                  <SecondaryButton onClick={() => verifyDoc(d._id, 'rejected')}>Reject</SecondaryButton>
                </div>
              ),
            },
          ]}
        />
      </DashboardCard>

      <DashboardCard title="Platform Users">
        <DataTable
          keyExtractor={(u) => u._id}
          rows={users}
          columns={[
            { header: 'Name', render: (u) => `${u.firstName} ${u.lastName}` },
            { header: 'Email', render: (u) => u.email },
            { header: 'Role', render: (u) => <StatusBadge status="info" label={u.role.toUpperCase()} /> },
            {
              header: 'Status',
              render: (u) => (
                <SecondaryButton onClick={() => toggleActive(u._id, u.isActive)}>
                  {u.isActive ? 'Deactivate' : 'Activate'}
                </SecondaryButton>
              ),
            },
          ]}
        />
      </DashboardCard>
    </div>
  );
}

export function AdminHospitalsPage() {
  const dispatch = useDispatch();
  const [hospitals, setHospitals] = useState<{ _id: string; name: string; code: string; city: string; phone: string }[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');

  const load = () => {
    api.get('/admin/hospitals').then((res) => setHospitals(res.data.data || []));
  };

  useEffect(() => {
    load();
  }, []);

  const addHospital = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/admin/hospitals', {
      name,
      code,
      city,
      state: 'Tamil Nadu',
      address: address || city,
      phone: '+91-44-0000-0000',
      email: `${code.toLowerCase()}@medimind.ai`,
    });
    setName('');
    setCode('');
    setCity('');
    setAddress('');
    dispatch(pushToast({ type: 'success', message: 'Hospital added.' }));
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold">Hospitals & Clinical Departments</h1>
      <DashboardCard title="Register Hospital">
        <form onSubmit={addHospital} className="grid gap-4 sm:grid-cols-2">
          <InputField label="Hospital Name" required value={name} onChange={(e) => setName(e.target.value)} />
          <InputField label="Code" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="MM-MDU-03" />
          <InputField label="City" required value={city} onChange={(e) => setCity(e.target.value)} />
          <InputField label="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          <div className="sm:col-span-2">
            <PrimaryButton type="submit">Add Hospital</PrimaryButton>
          </div>
        </form>
      </DashboardCard>

      <DashboardCard title="Active Hospitals">
        <DataTable
          keyExtractor={(h) => h._id}
          rows={hospitals}
          columns={[
            { header: 'Code', render: (h) => <strong>{h.code}</strong> },
            { header: 'Name', render: (h) => h.name },
            { header: 'City', render: (h) => h.city },
            { header: 'Phone', render: (h) => h.phone },
          ]}
        />
      </DashboardCard>
    </div>
  );
}

export function AdminAiRagAuditPage({ mode }: { mode: 'ai' | 'audit' | 'settings' }) {
  const dispatch = useDispatch();
  const [logs, setLogs] = useState<{ _id: string; action: string; resourceType: string; actorRole: string; createdAt: string; statusCode: number }[]>([]);
  const [title, setTitle] = useState('');
  const [section, setSection] = useState('');
  const [text, setText] = useState('');
  const [ragQuery, setRagQuery] = useState('');
  const [ragResult, setRagResult] = useState<{ answer: string; citations: { title: string; section: string }[] } | null>(null);

  useEffect(() => {
    if (mode === 'audit') {
      api.get('/admin/audit-logs').then((res) => setLogs(res.data.data || []));
    }
  }, [mode]);

  const ingest = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/admin/rag/ingest', { title, section, text });
    setTitle('');
    setSection('');
    setText('');
    dispatch(pushToast({ type: 'success', message: 'Medical knowledge document processed for RAG.' }));
  };

  const testRag = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/ai/rag/query', { query: ragQuery });
    setRagResult(res.data.data);
  };

  if (mode === 'audit') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-extrabold">Security & Compliance Audit Logs</h1>
        <DashboardCard title="Recent Immutable Audit Events">
          <DataTable
            keyExtractor={(l) => l._id}
            rows={logs}
            columns={[
              { header: 'Action', render: (l) => <strong>{l.action}</strong> },
              { header: 'Role', render: (l) => l.actorRole },
              { header: 'Resource', render: (l) => l.resourceType },
              { header: 'Status', render: (l) => l.statusCode },
              { header: 'Timestamp', render: (l) => new Date(l.createdAt).toLocaleString() },
            ]}
          />
        </DashboardCard>
      </div>
    );
  }

  if (mode === 'settings') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-extrabold">Platform Governance & Safety Settings</h1>
        <DashboardCard title="Active Clinical Guardrails">
          <ul className="space-y-2 text-sm">
            <li>• Emergency red-flag triage escalation: <strong>Enabled</strong></li>
            <li>• Doctor approval required for AI clinical notes: <strong>Enforced</strong></li>
            <li>• Double-booking database partial unique index: <strong>Enforced</strong></li>
            <li>• Patient explicit confirmation before AI slot booking: <strong>Enforced</strong></li>
          </ul>
        </DashboardCard>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold">RAG Medical Knowledge Management</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        <DashboardCard title="Ingest Trusted Medical Document">
          <form onSubmit={ingest} className="space-y-3">
            <InputField label="Document Title" required value={title} onChange={(e) => setTitle(e.target.value)} />
            <InputField label="Section / Chapter" value={section} onChange={(e) => setSection(e.target.value)} />
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold">Verified Medical Text</label>
              <textarea
                rows={4}
                required
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="rounded-xl border p-3 text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
              />
            </div>
            <PrimaryButton type="submit">Chunk & Index into Qdrant</PrimaryButton>
          </form>
        </DashboardCard>

        <DashboardCard title="Test Grounded RAG Retrieval">
          <form onSubmit={testRag} className="space-y-3">
            <InputField label="Clinical Reference Query" required value={ragQuery} onChange={(e) => setRagQuery(e.target.value)} placeholder="e.g., What does systolic blood pressure mean?" />
            <PrimaryButton type="submit">Run Semantic Search</PrimaryButton>
          </form>
          {ragResult && (
            <div className="mt-4 rounded-xl border p-4 space-y-2 text-sm" style={{ borderColor: 'var(--border-subtle)' }}>
              <p>{ragResult.answer}</p>
              {ragResult.citations?.length > 0 && (
                <ul className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {ragResult.citations.map((c, idx) => (
                    <li key={idx}>• {c.title} ({c.section})</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </DashboardCard>
      </div>
    </div>
  );
}

