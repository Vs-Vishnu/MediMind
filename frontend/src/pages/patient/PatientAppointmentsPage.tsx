import React, { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { api } from '../../services/api';
import { pushToast } from '../../store/uiSlice';
import {
  DashboardCard,
  EmptyState,
  InputField,
  LoadingSkeleton,
  Modal,
  PrimaryButton,
  SearchBar,
  SecondaryButton,
  SelectDropdown,
} from '../../components/ui/Primitives';
import {
  AppointmentCard,
  DoctorCard,
  type AppointmentItem,
  type DoctorSummary,
} from '../../components/domain/DomainCards';

export function PatientAppointmentsPage({ defaultTab = 'appointments' }: { defaultTab?: 'appointments' | 'doctors' }) {
  const dispatch = useDispatch();
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [doctors, setDoctors] = useState<DoctorSummary[]>([]);
  const [hospitals, setHospitals] = useState<{ _id: string; name: string }[]>([]);
  const [familyMembers, setFamilyMembers] = useState<{ _id: string; fullName: string; relationship: string }[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [specializationFilter, setSpecializationFilter] = useState('');
  const [hospitalFilter, setHospitalFilter] = useState('');

  // Booking modal state
  const [bookingDoctor, setBookingDoctor] = useState<DoctorSummary | null>(null);
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [slots, setSlots] = useState<{ startTime: string; endTime: string; available: boolean }[]>([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [bookingType, setBookingType] = useState<'in_person' | 'video' | 'follow_up'>('in_person');
  const [familyMemberId, setFamilyMemberId] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [apptRes, docRes, hospRes, famRes] = await Promise.all([
        api.get('/appointments'),
        api.get('/doctors', {
          params: {
            ...(search ? { search } : {}),
            ...(specializationFilter ? { specialization: specializationFilter } : {}),
            ...(hospitalFilter ? { hospitalId: hospitalFilter } : {}),
          },
        }),
        api.get('/admin/hospitals'),
        api.get('/patients/family'),
      ]);
      setAppointments(apptRes.data.data || []);
      setDoctors(docRes.data.data || []);
      setHospitals(hospRes.data.data || []);
      setFamilyMembers(famRes.data.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [search, specializationFilter, hospitalFilter]);

  useEffect(() => {
    if (!bookingDoctor) return;
    api
      .get(`/doctors/${bookingDoctor._id}/slots`, { params: { date: selectedDate } })
      .then((res) => {
        const s = res.data.data?.slots || [];
        setSlots(s);
        const firstOpen = s.find((slot: { available: boolean }) => slot.available);
        setSelectedSlot(firstOpen ? firstOpen.startTime : '');
      })
      .catch(() => setSlots([]));
  }, [bookingDoctor, selectedDate]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingDoctor || !selectedSlot) return;
    setSubmitting(true);
    try {
      await api.post('/appointments', {
        doctorId: bookingDoctor._id,
        familyMemberId: familyMemberId || null,
        appointmentDate: selectedDate,
        startTime: selectedSlot,
        type: bookingType,
        reason,
      });
      dispatch(pushToast({ type: 'success', message: 'Appointment confirmed!' }));
      setBookingDoctor(null);
      setReason('');
      fetchAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Booking failed.';
      dispatch(pushToast({ type: 'error', message: msg }));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    await api.patch(`/appointments/${id}/cancel`, { reason: 'Cancelled by patient' });
    dispatch(pushToast({ type: 'info', message: 'Appointment cancelled.' }));
    fetchAll();
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">
            {defaultTab === 'doctors' ? 'Find Verified Doctors' : 'Smart Appointments'}
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Real-time slot checking with database-level double-booking protection.
          </p>
        </div>
      </div>

      {/* Doctor Search & Filters */}
      <DashboardCard title="Search Doctors & Book Appointment">
        <div className="grid gap-3 md:grid-cols-3 mb-6">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search doctor name or specialty..."
          />
          <SelectDropdown
            label="Specialization"
            value={specializationFilter}
            onChange={setSpecializationFilter}
            options={[
              { value: '', label: 'All Specializations' },
              { value: 'General Medicine', label: 'General Medicine' },
              { value: 'Cardiology', label: 'Cardiology' },
              { value: 'Endocrinology', label: 'Endocrinology' },
            ]}
          />
          <SelectDropdown
            label="Hospital"
            value={hospitalFilter}
            onChange={setHospitalFilter}
            options={[
              { value: '', label: 'All Hospitals' },
              ...hospitals.map((h) => ({ value: h._id, label: h.name })),
            ]}
          />
        </div>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : doctors.length === 0 ? (
          <EmptyState title="No matching doctors" description="Try clearing your search filters." />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {doctors.map((doc) => (
              <DoctorCard key={doc._id} doctor={doc} onBook={(d) => setBookingDoctor(d)} />
            ))}
          </div>
        )}
      </DashboardCard>

      {/* Appointment History */}
      <DashboardCard title="Your Appointments">
        {loading ? (
          <LoadingSkeleton rows={2} />
        ) : appointments.length === 0 ? (
          <EmptyState title="No appointments booked yet" description="Choose a doctor above to reserve an open slot." />
        ) : (
          <div className="space-y-3">
            {appointments.map((appt) => (
              <AppointmentCard
                key={appt._id}
                appointment={appt}
                role="patient"
                onCancel={handleCancel}
              />
            ))}
          </div>
        )}
      </DashboardCard>

      {/* Booking Modal */}
      <Modal
        open={Boolean(bookingDoctor)}
        onClose={() => setBookingDoctor(null)}
        title={`Book Appointment — Dr. ${bookingDoctor?.userId?.firstName || ''} ${bookingDoctor?.userId?.lastName || ''}`}
      >
        <form onSubmit={handleBook} className="space-y-4">
          <InputField
            label="Appointment Date"
            type="date"
            required
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />

          <div>
            <p className="mb-2 text-sm font-semibold">Available Time Slots</p>
            {slots.length === 0 ? (
              <p className="text-xs text-amber-700">
                No clinic schedule on this day (try Monday–Saturday).
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {slots.map((s) => (
                  <button
                    key={s.startTime}
                    type="button"
                    disabled={!s.available}
                    onClick={() => setSelectedSlot(s.startTime)}
                    className={`rounded-xl border px-2 py-2 text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      selectedSlot === s.startTime ? 'text-white' : ''
                    }`}
                    style={
                      selectedSlot === s.startTime
                        ? { backgroundColor: 'var(--brand-primary)', borderColor: 'var(--brand-primary)' }
                        : { borderColor: 'var(--border-strong)' }
                    }
                  >
                    {s.startTime}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <SelectDropdown
              label="Visit Type"
              value={bookingType}
              onChange={(v) => setBookingType(v as 'in_person' | 'video' | 'follow_up')}
              options={[
                { value: 'in_person', label: 'In-Person Clinic' },
                { value: 'video', label: 'Video Consultation' },
                { value: 'follow_up', label: 'Follow-Up' },
              ]}
            />
            <SelectDropdown
              label="Patient"
              value={familyMemberId}
              onChange={setFamilyMemberId}
              options={[
                { value: '', label: 'Myself (Primary Patient)' },
                ...familyMembers.map((f) => ({
                  value: f._id,
                  label: `${f.fullName} (${f.relationship})`,
                })),
              ]}
            />
          </div>

          <InputField
            label="Reason for Visit"
            required
            placeholder="e.g., Review blood glucose & seasonal checkup"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton type="button" onClick={() => setBookingDoctor(null)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" loading={submitting} disabled={!selectedSlot}>
              Confirm Booking
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

