import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Ambulance, CheckCircle2, MapPin, RefreshCw, Siren } from 'lucide-react';
import { io } from 'socket.io-client';
import { api } from '../../services/api';
import type { RootState } from '../../store';
import { pushToast } from '../../store/uiSlice';
import {
  DashboardCard,
  DataTable,
  InputField,
  PrimaryButton,
  SecondaryButton,
  SelectDropdown,
  StatusBadge,
} from '../../components/ui/Primitives';

interface IncidentRow {
  _id: string;
  incidentCode: string;
  latitude: number;
  longitude: number;
  detectionTime: string;
  detectionConfidence: number;
  incidentType: string;
  incidentStatus: string;
  ambulanceStatus: string;
  ambulanceProviderRef?: string;
  emergencyContactsNotified?: { contactName: string }[];
  patientId?: {
    bloodGroup?: string;
    allergies?: string[];
    userId?: { firstName: string; lastName: string; phone?: string };
  };
  hospitalId?: { _id: string; name: string; city: string } | null;
}

interface HospitalAvailRow {
  _id: string;
  hospitalId: string;
  hospitalName: string;
  emergencyStatus: string;
  availableBeds: number | null;
  icuAvailability: number | null;
  icuCapacity: number | null;
  generalBedAvailability: number | null;
  ambulanceAvailability: number | null;
  bloodBankAvailable: boolean | null;
  freshness: { code: string; label: string };
}

export function EmergencyCoordinationPage() {
  const user = useSelector((s: RootState) => s.auth.user);
  const accessToken = useSelector((s: RootState) => s.auth.accessToken);
  const dispatch = useDispatch();

  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [hospitals, setHospitals] = useState<HospitalAvailRow[]>([]);
  const [selectedHospitalId, setSelectedHospitalId] = useState('');
  const [erStatus, setErStatus] = useState('open');
  const [availableBeds, setAvailableBeds] = useState('12');
  const [icuFree, setIcuFree] = useState('4');
  const [ambulances, setAmbulances] = useState('3');
  const [providerRef, setProviderRef] = useState('EMS-108-AUTH-9941');

  const load = async () => {
    const [incRes, hospRes] = await Promise.all([
      api.get('/emergency/incidents'),
      api.get('/emergency-hospitals/nearby', { params: { radiusKm: 1000 } }),
    ]);
    setIncidents(incRes.data.data || []);
    const list: HospitalAvailRow[] = hospRes.data.data?.hospitals || [];
    setHospitals(list);
    if (list.length > 0 && !selectedHospitalId) {
      const target =
        user?.hospitalId
          ? list.find((h) => h.hospitalId === user.hospitalId) || list[0]
          : list[0];
      setSelectedHospitalId(target.hospitalId);
      setErStatus(target.emergencyStatus || 'open');
      setAvailableBeds(String(target.availableBeds ?? 10));
      setIcuFree(String(target.icuAvailability ?? 4));
      setAmbulances(String(target.ambulanceAvailability ?? 2));
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const socket = io(socketUrl, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
    });
    socket.on('emergency:incident:new', () => load());
    socket.on('emergency:incident:updated', () => load());
    socket.on('hospital:availability:updated', () => load());
    return () => {
      socket.disconnect();
    };
  }, [accessToken]);

  const updateCapacity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHospitalId) return;
    await api.put(`/emergency-hospitals/${selectedHospitalId}/availability`, {
      emergencyStatus: erStatus,
      availableBeds: Number(availableBeds),
      icuAvailability: Number(icuFree),
      ambulanceAvailability: Number(ambulances),
      verificationStatus: 'live_verified',
    });
    dispatch(
      pushToast({
        type: 'success',
        message: 'Live hospital capacity updated & broadcast over Socket.IO.',
      })
    );
    load();
  };

  const transitionStatus = async (incidentId: string, status: string) => {
    await api.patch(`/emergency/incidents/${incidentId}/status`, {
      status,
      note: `Updated by ${user?.role}`,
    });
    dispatch(pushToast({ type: 'info', message: `Incident updated to ${status}.` }));
    load();
  };

  const confirmAmbulanceProvider = async (incidentId: string) => {
    await api.post(`/emergency/incidents/${incidentId}/ambulance-confirm`, {
      providerRef,
      providerName: 'Authorized 108/112 EMS Control',
    });
    dispatch(
      pushToast({
        type: 'success',
        message: 'Authorized ambulance provider dispatch confirmed.',
      })
    );
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <Siren className="h-6 w-6 text-red-600" />
            {user?.role === 'hospital_admin'
              ? 'Hospital Emergency Coordination & Live Capacity'
              : 'Admin Emergency Command & Hospital Intelligence'}
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Real-time incident intake, authorized ambulance confirmation, and hospital ER/ICU capacity management.
          </p>
        </div>
        <SecondaryButton onClick={load}>
          <RefreshCw className="h-4 w-4" /> Refresh
        </SecondaryButton>
      </div>

      {/* Live Hospital Availability Editor */}
      <DashboardCard
        title="Update Live Hospital ER / ICU / Ambulance Capacity"
        subtitle="Authorized updates immediately emit real-time Socket.IO events to nearby search maps."
      >
        <form onSubmit={updateCapacity} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <SelectDropdown
            label="Hospital"
            value={selectedHospitalId}
            onChange={(val) => {
              setSelectedHospitalId(val);
              const found = hospitals.find((h) => h.hospitalId === val);
              if (found) {
                setErStatus(found.emergencyStatus);
                setAvailableBeds(String(found.availableBeds ?? 0));
                setIcuFree(String(found.icuAvailability ?? 0));
                setAmbulances(String(found.ambulanceAvailability ?? 0));
              }
            }}
            options={hospitals.map((h) => ({ value: h.hospitalId, label: h.hospitalName }))}
          />
          <SelectDropdown
            label="ER Status"
            value={erStatus}
            onChange={setErStatus}
            options={[
              { value: 'open', label: 'Open' },
              { value: 'busy', label: 'Busy' },
              { value: 'diverting', label: 'Diverting' },
              { value: 'closed', label: 'Closed' },
            ]}
          />
          <InputField label="Available ER Beds" type="number" value={availableBeds} onChange={(e) => setAvailableBeds(e.target.value)} />
          <InputField label="Free ICU Beds" type="number" value={icuFree} onChange={(e) => setIcuFree(e.target.value)} />
          <InputField label="Ambulances Ready" type="number" value={ambulances} onChange={(e) => setAmbulances(e.target.value)} />
          <div className="sm:col-span-2 lg:col-span-5">
            <PrimaryButton type="submit">Publish Live Verified Availability</PrimaryButton>
          </div>
        </form>
      </DashboardCard>

      {/* Active Emergency Incidents */}
      <DashboardCard
        title="Active & Recent Emergency Incidents"
        action={
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={providerRef}
              onChange={(e) => setProviderRef(e.target.value)}
              aria-label="Authorized Ambulance Provider Reference"
              className="rounded-xl border px-3 py-1.5 text-xs"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
            />
          </div>
        }
      >
        <DataTable
          keyExtractor={(i) => i._id}
          rows={incidents}
          columns={[
            {
              header: 'Incident',
              render: (i) => (
                <div>
                  <strong>{i.incidentCode}</strong>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {new Date(i.detectionTime).toLocaleString()}
                  </p>
                </div>
              ),
            },
            {
              header: 'Patient Info',
              render: (i) => (
                <div className="text-xs">
                  <strong>
                    {i.patientId?.userId?.firstName} {i.patientId?.userId?.lastName}
                  </strong>
                  <p>Blood: {i.patientId?.bloodGroup || 'Unknown'}</p>
                </div>
              ),
            },
            {
              header: 'GPS & Hospital',
              render: (i) => (
                <div className="text-xs">
                  <p className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {i.latitude.toFixed(4)}, {i.longitude.toFixed(4)}
                  </p>
                  <p>{i.hospitalId?.name || 'Unassigned'}</p>
                </div>
              ),
            },
            {
              header: 'Status & EMS',
              render: (i) => (
                <div className="space-y-1">
                  <StatusBadge
                    status={i.incidentStatus === 'RESOLVED' || i.incidentStatus === 'FALSE_ALARM' ? 'normal' : 'urgent'}
                    label={i.incidentStatus}
                  />
                  <p className="text-[11px]">
                    EMS: {i.ambulanceStatus} ({i.emergencyContactsNotified?.length || 0} contacts alerted)
                  </p>
                </div>
              ),
            },
            {
              header: 'Actions',
              render: (i) => (
                <div className="flex flex-wrap gap-1.5">
                  {i.ambulanceStatus !== 'confirmed_by_provider' && (
                    <SecondaryButton type="button" onClick={() => confirmAmbulanceProvider(i._id)}>
                      <Ambulance className="h-3.5 w-3.5" /> Provider Confirm
                    </SecondaryButton>
                  )}
                  <SecondaryButton type="button" onClick={() => transitionStatus(i._id, 'PATIENT_RECEIVED')}>
                    Patient Received
                  </SecondaryButton>
                  <PrimaryButton type="button" onClick={() => transitionStatus(i._id, 'RESOLVED')}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Resolve
                  </PrimaryButton>
                </div>
              ),
            },
          ]}
        />
      </DashboardCard>
    </div>
  );
}
