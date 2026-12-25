import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Download, FileUp, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { RootState } from '../../store';
import { pushToast } from '../../store/uiSlice';
import { api } from '../../services/api';
import {
  DashboardCard,
  DataTable,
  EmptyState,
  LoadingSkeleton,
  PrimaryButton,
  SecondaryButton,
  SelectDropdown,
  StatusBadge,
} from '../../components/ui/Primitives';
import { MedicalReportCard } from '../../components/domain/DomainCards';

interface ParsedTest {
  testName: string;
  result: string;
  numericValue?: number | null;
  unit: string;
  referenceRange: string;
  status: 'normal' | 'attention' | 'urgent' | 'unknown';
  explanation: string;
  explanationTa?: string;
}

interface ReportDoc {
  _id: string;
  title: string;
  category: string;
  reportDate: string;
  aiSummary: string;
  aiSummaryTa?: string;
  analysisMode: string;
  parsedTests: ParsedTest[];
}

const CATEGORIES = [
  'Complete Blood Count',
  'Blood Sugar',
  'Lipid Profile',
  'Thyroid Profile',
  'Liver Function Test',
  'Kidney Function Test',
  'General Laboratory Reports',
];

export function PatientReportsPage() {
  const language = useSelector((s: RootState) => s.ui.language);
  const dispatch = useDispatch();

  const [reports, setReports] = useState<ReportDoc[]>([]);
  const [selected, setSelected] = useState<ReportDoc | null>(null);
  const [comparison, setComparison] = useState<{
    previousTitle?: string;
    comparisons: { testName: string; previousValue: string | null; currentValue: string; delta: number | null; trend: string }[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Blood Sugar');
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await api.get('/reports');
      const items = res.data.data || [];
      setReports(items);
      if (items.length > 0 && !selected) {
        selectReport(items[0]);
      }
    } finally {
      setLoading(false);
    }
  };

  const selectReport = async (rep: ReportDoc) => {
    setSelected(rep);
    try {
      const compRes = await api.get(`/reports/${rep._id}/compare`);
      setComparison(compRes.data.data);
    } catch {
      setComparison(null);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      dispatch(pushToast({ type: 'warning', message: 'Please select a PDF, JPG, JPEG, or PNG report.' }));
      return;
    }
    const formData = new FormData();
    formData.append('report', file);
    formData.append('title', title || file.name);
    formData.append('category', category);

    setUploading(true);
    try {
      const res = await api.post('/reports/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      dispatch(pushToast({ type: 'success', message: 'Medical report uploaded and analyzed!' }));
      setTitle('');
      setFile(null);
      await loadReports();
      selectReport(res.data.data);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Upload failed.';
      dispatch(pushToast({ type: 'error', message: msg }));
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadPdf = async (reportId: string) => {
    const res = await api.get(`/reports/${reportId}/summary-pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medimind-report-${reportId}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async (id: string) => {
    await api.delete(`/reports/${id}`);
    setSelected(null);
    dispatch(pushToast({ type: 'info', message: 'Report deleted.' }));
    loadReports();
  };

  const chartData = (selected?.parsedTests || [])
    .filter((t) => typeof t.numericValue === 'number')
    .map((t) => ({ name: t.testName.slice(0, 14), value: t.numericValue }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">AI Medical Report Analyzer</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Upload lab reports (PDF, JPG, PNG). Missing values or reference ranges are never invented.
          </p>
        </div>
      </div>

      {/* Upload Card */}
      <DashboardCard title="Upload New Medical Report">
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="report-title" className="text-sm font-semibold">
                Report Title
              </label>
              <input
                id="report-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Quarterly Blood Sugar & Lipid Panel"
                className="rounded-xl border px-4 py-2.5 text-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                }}
              />
            </div>
            <SelectDropdown
              label="Report Category"
              value={category}
              onChange={setCategory}
              options={CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files?.[0]) setFile(e.dataTransfer.files[0]);
            }}
            className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition-colors"
            style={{
              borderColor: dragActive ? 'var(--brand-primary)' : 'var(--border-strong)',
              backgroundColor: dragActive ? 'var(--brand-soft)' : 'var(--bg-surface-alt)',
            }}
          >
            <FileUp className="mb-2 h-8 w-8" style={{ color: 'var(--brand-primary)' }} />
            <p className="text-sm font-semibold">
              {file ? `Selected: ${file.name}` : 'Drag & drop your PDF, JPG, or PNG report here'}
            </p>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              aria-label="Choose medical report file"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="mt-3 text-xs"
            />
          </div>

          <PrimaryButton type="submit" loading={uploading}>
            Analyze & Save Report
          </PrimaryButton>
        </form>
      </DashboardCard>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Saved Reports List */}
        <div className="space-y-3 lg:col-span-1">
          <h2 className="text-lg font-bold">Saved Reports</h2>
          {loading ? (
            <LoadingSkeleton rows={3} />
          ) : reports.length === 0 ? (
            <EmptyState title="No reports yet" description="Upload a medical report above to begin." />
          ) : (
            reports.map((rep) => (
              <MedicalReportCard
                key={rep._id}
                title={rep.title}
                category={rep.category}
                reportDate={rep.reportDate}
                testCount={rep.parsedTests.length}
                attentionCount={rep.parsedTests.filter((t) => t.status === 'attention').length}
                onOpen={() => selectReport(rep)}
              />
            ))
          )}
        </div>

        {/* Selected Report Intelligence Dashboard */}
        <div className="lg:col-span-2 space-y-6">
          {selected ? (
            <>
              <DashboardCard
                title={selected.title}
                subtitle={`${selected.category} • Mode: ${selected.analysisMode}`}
                action={
                  <div className="flex gap-2">
                    <SecondaryButton onClick={() => handleDownloadPdf(selected._id)}>
                      <Download className="h-4 w-4" /> PDF Summary
                    </SecondaryButton>
                    <SecondaryButton onClick={() => handleDelete(selected._id)}>
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </SecondaryButton>
                  </div>
                }
              >
                <p className="mb-4 rounded-xl p-4 text-sm" style={{ backgroundColor: 'var(--bg-surface-alt)' }}>
                  {language === 'ta' && selected.aiSummaryTa ? selected.aiSummaryTa : selected.aiSummary}
                </p>

                {selected.parsedTests.length > 0 ? (
                  <DataTable
                    keyExtractor={(t) => t.testName}
                    rows={selected.parsedTests}
                    columns={[
                      { header: 'Test Name', render: (t) => <strong>{t.testName}</strong> },
                      {
                        header: 'Result',
                        render: (t) => (
                          <span>
                            {t.result} {t.unit}
                          </span>
                        ),
                      },
                      { header: 'Reference Range', render: (t) => t.referenceRange },
                      {
                        header: 'Status',
                        render: (t) => (
                          <StatusBadge
                            status={t.status === 'normal' ? 'normal' : t.status === 'attention' ? 'attention' : 'info'}
                            label={t.status.toUpperCase()}
                          />
                        ),
                      },
                      {
                        header: 'Explanation',
                        render: (t) => (
                          <span className="text-xs">
                            {language === 'ta' && t.explanationTa ? t.explanationTa : t.explanation}
                          </span>
                        ),
                      },
                    ]}
                  />
                ) : (
                  <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                    No numeric parameters were automatically extracted from this document.
                  </p>
                )}
              </DashboardCard>

              {chartData.length > 0 && (
                <DashboardCard title="Extracted Values Overview">
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip />
                        <Bar dataKey="value" fill="#0b5ed7" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </DashboardCard>
              )}

              {comparison && comparison.comparisons.length > 0 && (
                <DashboardCard
                  title="Historical Report Comparison"
                  subtitle={`Compared with: ${comparison.previousTitle}`}
                >
                  <DataTable
                    keyExtractor={(c) => c.testName}
                    rows={comparison.comparisons}
                    columns={[
                      { header: 'Test', render: (c) => <strong>{c.testName}</strong> },
                      { header: 'Previous', render: (c) => c.previousValue ?? 'N/A' },
                      { header: 'Current', render: (c) => c.currentValue },
                      {
                        header: 'Trend',
                        render: (c) => (
                          <StatusBadge
                            status={c.trend === 'decreased' ? 'normal' : c.trend === 'increased' ? 'attention' : 'info'}
                            label={`${c.trend} ${c.delta !== null ? `(${c.delta > 0 ? '+' : ''}${c.delta})` : ''}`}
                          />
                        ),
                      },
                    ]}
                  />
                </DashboardCard>
              )}
            </>
          ) : (
            <EmptyState
              title="Select a medical report"
              description="Choose a report on the left or upload a new report to view extracted parameters."
            />
          )}
        </div>
      </div>
    </div>
  );
}

