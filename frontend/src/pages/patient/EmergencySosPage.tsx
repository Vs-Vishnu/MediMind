import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  PhoneCall,
  ShieldCheck,
  Siren,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { io } from 'socket.io-client';
import { api } from '../../services/api';
import type { RootState } from '../../store';
import { pushToast } from '../../store/uiSlice';
import {
  DashboardCard,
  InputField,
  Modal,
  PrimaryButton,
  SecondaryButton,
  SelectDropdown,
  StatusBadge,
} from '../../components/ui/Primitives';

interface EmergencyContactItem {
  _id: string;
  contactName: string;
  relationship: string;
  phoneNumber: string;
  notificationPreference: string;
  consentStatus: 'granted' | 'pending' | 'revoked';
}

interface IncidentItem {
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
  emergencyContactsNotified?: { contactName: string; phoneNumber: string }[];
  emergencyServiceWorkflow?: {
    primaryNumber: string;
    stateAmbulanceNumber: string;
    automatedDispatchAvailable: boolean;
    notice: string;
  };
  hospitalId?: { name: string; city: string; phone: string } | null;
}

export function EmergencySosPage() {
  const language = useSelector((s: RootState) => s.ui.language);
  const accessToken = useSelector((s: RootState) => s.auth.accessToken);
  const dispatch = useDispatch();

  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [contacts, setContacts] = useState<EmergencyContactItem[]>([]);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [monitoringEnabled, setMonitoringEnabled] = useState(false);
  const [bgLocationConsent, setBgLocationConsent] = useState(false);
  const [countdownSetting, setCountdownSetting] = useState(30);

  // Possible accident detected modal + countdown
  const [detectedIncident, setDetectedIncident] = useState<IncidentItem | null>(null);
  const [countdown, setCountdown] = useState(30);

  // Add contact form
  const [contactName, setContactName] = useState('');
  const [relationship, setRelationship] = useState('Spouse');
  const [phoneNumber, setPhoneNumber] = useState('');

  const loadAll = async () => {
    const [prefsRes, contactsRes, incRes] = await Promise.all([
      api.get('/emergency/monitoring-prefs'),
      api.get('/emergency/contacts'),
      api.get('/emergency/incidents'),
    ]);
    const p = prefsRes.data.data;
    setMonitoringEnabled(Boolean(p?.accidentMonitoringEnabled));
    setBgLocationConsent(Boolean(p?.backgroundLocationConsent));
    setCountdownSetting(Number(p?.countdownSeconds || 30));
    setContacts(contactsRes.data.data || []);
    setIncidents(incRes.data.data || []);
  };

  useEffect(() => {
    loadAll();
    api
      .get('/location/current')
      .then((res) => {
        const loc = res.data.data;
        if (loc && Number.isFinite(loc.latitude) && Number.isFinite(loc.longitude)) {
          setCoords({ latitude: loc.latitude, longitude: loc.longitude });
        }
      })
      .catch(() => {});

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          setCoords(next);
          api
            .post('/location/update', {
              latitude: next.latitude,
              longitude: next.longitude,
              accuracyMeters: Math.round(pos.coords.accuracy || 0),
              source: 'device_gps',
            })
            .catch(() => {});
        },
        () => {}
      );
    }
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const socket = io(socketUrl, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
    });
    socket.on('emergency:incident:updated', (inc: IncidentItem) => {
      setIncidents((prev) => prev.map((i) => (i._id === inc._id ? inc : i)));
    });
    return () => {
      socket.disconnect();
    };
  }, [accessToken]);

  // Countdown effect when POSSIBLE ACCIDENT DETECTED is open
  useEffect(() => {
    if (!detectedIncident) return;
    if (countdown <= 0) {
      handleSendSosAlert(detectedIncident._id);
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [detectedIncident, countdown]);

  const handleSaveMonitoring = async (nextMonitor: boolean, nextBg: boolean) => {
    setMonitoringEnabled(nextMonitor);
    setBgLocationConsent(nextBg);
    await api.put('/emergency/monitoring-prefs', {
      accidentMonitoringEnabled: nextMonitor,
      backgroundLocationConsent: nextBg,
      countdownSeconds: countdownSetting,
    });
    dispatch(
      pushToast({
        type: 'info',
        message: nextMonitor
          ? 'Accident protection enabled (native Android foreground service required for background sensors).'
          : 'Accident monitoring disabled.',
      })
    );
  };

  const handleSendSosAlert = async (incidentId?: string) => {
    setDetectedIncident(null);
    if (!coords) {
      dispatch(
        pushToast({
          type: 'error',
          message: 'Live GPS location is unavailable. Please enable GPS or set your area in Nearby Hospitals, and call 112 / 108 directly.',
        })
      );
      return;
    }
    const res = await api.post('/emergency/sos', {
      incidentId,
      latitude: coords.latitude,
      longitude: coords.longitude,
      incidentType: incidentId ? 'suspected_accident' : 'manual_sos',
      deviceConnectivityStatus: navigator.onLine ? 'online' : 'offline',
    });
    dispatch(
      pushToast({
        type: 'warning',
        message: 'SOS sent to consented contacts. Please call 112 / 108 directly!',
      })
    );
    setIncidents((prev) => [res.data.data.incident, ...prev.filter((i) => i._id !== res.data.data.incident._id)]);
  };

  const handleConfirmSafe = async () => {
    if (!detectedIncident) return;
    await api.post(`/emergency/incidents/${detectedIncident._id}/confirm-safe`, {
      reason: 'false_alarm',
    });
    setDetectedIncident(null);
    dispatch(pushToast({ type: 'success', message: 'Glad you are safe. Alert cancelled.' }));
    loadAll();
  };

  const simulateSensorScenario = async (scenario: 'bump' | 'collision') => {
    if (!coords) {
      dispatch(
        pushToast({
          type: 'warning',
          message: 'Enable GPS or select your area in Nearby Hospitals before running sensor simulation.',
        })
      );
      return;
    }
    const payload =
      scenario === 'bump'
        ? {
            latitude: coords.latitude,
            longitude: coords.longitude,
            sensorSummary: {
              peakAccelerationG: 2.1,
              gyroscopeSpikeRadSec: 0.6,
              speedBeforeKmh: 35,
              speedAfterKmh: 32,
              postImpactStillnessSec: 0,
              deviceSource: 'controlled_web_simulation',
            },
          }
        : {
            latitude: coords.latitude,
            longitude: coords.longitude,
            sensorSummary: {
              peakAccelerationG: 5.4,
              gyroscopeSpikeRadSec: 5.2,
              speedBeforeKmh: 62,
              speedAfterKmh: 0,
              postImpactStillnessSec: 9,
              deviceSource: 'controlled_web_simulation',
            },
          };

    const res = await api.post('/emergency/sensor-events', payload);
    const { evaluation, incident } = res.data.data;
    if (incident) {
      setCountdown(countdownSetting);
      setDetectedIncident(incident);
    } else {
      dispatch(
        pushToast({
          type: 'info',
          message: `Sensor check: ${evaluation.detectionResult} (confidence ${evaluation.confidenceScore}) — no SOS triggered.`,
        })
      );
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/emergency/contacts', {
      contactName,
      relationship,
      phoneNumber,
      consentStatus: 'granted',
    });
    setContactName('');
    setPhoneNumber('');
    dispatch(pushToast({ type: 'success', message: 'Emergency contact added with consent.' }));
    loadAll();
  };

  const handleDeleteContact = async (id: string) => {
    await api.delete(`/emergency/contacts/${id}`);
    loadAll();
  };

  return (
    <div className="space-y-6">
      {/* Top Emergency Banner & Direct SOS Trigger */}
      <section
        className="rounded-2xl border-2 p-6 sm:p-8 space-y-5"
        style={{
          backgroundColor: 'var(--status-urgent-bg)',
          borderColor: '#dc2626',
          color: 'var(--status-urgent-text)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
              <Siren className="h-4 w-4" />
              {language === 'ta' ? 'அவசர SOS உதவி மையம்' : 'MediMind Emergency Response Center'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold">
              {language === 'ta' ? 'உடனடி அவசர உதவி & மருத்துவமனை இணைப்பு' : 'Immediate Emergency SOS & Safety'}
            </h1>
            <p className="text-sm font-medium">
              Automated government ambulance dispatch is not confirmed by default. Always place a direct voice call to <strong>112</strong> (National ERSS) or <strong>108</strong> (Tamil Nadu Ambulance).
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => handleSendSosAlert()}
              className="inline-flex items-center gap-2 rounded-2xl bg-red-600 px-6 py-4 text-lg font-extrabold text-white shadow-lg hover:bg-red-700 cursor-pointer"
            >
              <Siren className="h-6 w-6" />
              {language === 'ta' ? 'SOS அவசர எச்சரிக்கை அனுப்பு' : 'TRIGGER EMERGENCY SOS'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a href="tel:112">
            <PrimaryButton type="button" size="lg">
              <PhoneCall className="h-5 w-5" /> Call 112 (India ERSS)
            </PrimaryButton>
          </a>
          <a href="tel:108">
            <SecondaryButton type="button" size="lg">
              <PhoneCall className="h-5 w-5 text-red-600" /> Call 108 (Tamil Nadu EMS)
            </SecondaryButton>
          </a>
          <Link to="/patient/nearby-hospitals">
            <SecondaryButton type="button" size="lg">
              <MapPin className="h-5 w-5" /> View Nearby Hospitals
            </SecondaryButton>
          </Link>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Accident Detection Controls & Mobile Sensor Disclosure */}
        <DashboardCard
          title="AI Accident Detection & Privacy Controls"
          subtitle="Continuous background motion monitoring runs in the Capacitor Android Foreground Service with your explicit consent."
        >
          <div className="space-y-4">
            <div className="rounded-xl border p-4 space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <label className="flex items-start gap-3 cursor-pointer text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={monitoringEnabled}
                  onChange={(e) => handleSaveMonitoring(e.target.checked, bgLocationConsent)}
                  className="mt-1"
                />
                <span>
                  Enable Opt-In Road Accident Monitoring (You can disable this anytime; no secret tracking)
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer text-sm">
                <input
                  type="checkbox"
                  checked={bgLocationConsent}
                  onChange={(e) => handleSaveMonitoring(monitoringEnabled, e.target.checked)}
                  className="mt-1"
                />
                <span>
                  Allow Background GPS Sharing during a suspected accident or active SOS countdown
                </span>
              </label>

              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Current GPS:{' '}
                {coords
                  ? `${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}`
                  : 'Waiting for device GPS'}{' '}
                • Countdown: {countdownSetting}s
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Controlled Sensor Validation Scenarios (Synthetic)
              </p>
              <div className="flex flex-wrap gap-2">
                <SecondaryButton type="button" onClick={() => simulateSensorScenario('bump')}>
                  <Activity className="h-4 w-4" /> Test Normal Bump (Ignore)
                </SecondaryButton>
                <PrimaryButton type="button" onClick={() => simulateSensorScenario('collision')}>
                  <AlertTriangle className="h-4 w-4" /> Simulate Suspected Collision
                </PrimaryButton>
              </div>
            </div>
          </div>
        </DashboardCard>

        {/* Consented Emergency Contacts */}
        <DashboardCard title="Emergency Contacts (Consent-Managed)">
          <form onSubmit={handleAddContact} className="grid gap-3 sm:grid-cols-3 mb-4">
            <InputField label="Name" required value={contactName} onChange={(e) => setContactName(e.target.value)} />
            <SelectDropdown
              label="Relationship"
              value={relationship}
              onChange={setRelationship}
              options={[
                { value: 'Spouse', label: 'Spouse' },
                { value: 'Parent', label: 'Parent' },
                { value: 'Son', label: 'Son' },
                { value: 'Daughter', label: 'Daughter' },
                { value: 'Friend', label: 'Trusted Friend' },
              ]}
            />
            <InputField label="Phone" required value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="+91-98..." />
            <div className="sm:col-span-3">
              <PrimaryButton type="submit">
                <UserPlus className="h-4 w-4" /> Add Contact
              </PrimaryButton>
            </div>
          </form>

          <div className="space-y-2">
            {contacts.map((c) => (
              <div key={c._id} className="flex items-center justify-between rounded-xl border p-3 text-sm" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <p className="font-bold">{c.contactName} ({c.relationship})</p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{c.phoneNumber}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status="normal" label={`Consent: ${c.consentStatus}`} />
                  <SecondaryButton type="button" onClick={() => handleDeleteContact(c._id)}>
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </SecondaryButton>
                </div>
              </div>
            ))}
          </div>
        </DashboardCard>
      </div>

      {/* Live Emergency Incident Status Tracker */}
      <DashboardCard title="Emergency Incident Status Tracker">
        {incidents.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            No emergency incidents recorded.
          </p>
        ) : (
          <div className="space-y-4">
            {incidents.map((inc) => (
              <div key={inc._id} className="rounded-xl border p-4 space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-extrabold">{inc.incidentCode}</span>
                    <span className="ml-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {new Date(inc.detectionTime).toLocaleString()} • Confidence: {Math.round(inc.detectionConfidence * 100)}%
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <StatusBadge
                      status={inc.incidentStatus === 'FALSE_ALARM' || inc.incidentStatus === 'RESOLVED' ? 'normal' : 'urgent'}
                      label={inc.incidentStatus}
                    />
                    <StatusBadge
                      status={inc.ambulanceStatus === 'confirmed_by_provider' ? 'normal' : 'attention'}
                      label={
                        inc.ambulanceStatus === 'confirmed_by_provider'
                          ? `Ambulance Confirmed (${inc.ambulanceProviderRef})`
                          : 'Ambulance Dispatch Not Confirmed'
                      }
                    />
                  </div>
                </div>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  GPS: {inc.latitude.toFixed(4)}, {inc.longitude.toFixed(4)}
                  {inc.hospitalId ? ` • Nearest Hospital: ${inc.hospitalId.name}` : ''}
                </p>
                {inc.emergencyServiceWorkflow?.notice && (
                  <p className="text-xs font-semibold text-amber-800">
                    {inc.emergencyServiceWorkflow.notice}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </DashboardCard>

      {/* POSSIBLE ACCIDENT DETECTED Countdown Modal */}
      <Modal
        open={Boolean(detectedIncident)}
        onClose={handleConfirmSafe}
        title="POSSIBLE ACCIDENT DETECTED"
      >
        <div className="space-y-5 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white">
            <Siren className="h-9 w-9 animate-pulse" />
          </div>
          <p className="text-base font-bold">
            Automatic emergency alert will be sent in{' '}
            <span className="text-2xl text-red-600 font-extrabold">{countdown}s</span>
          </p>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            If you do not respond, your GPS location and emergency details will be shared with your consented contacts.
          </p>

          <div className="grid gap-3 sm:grid-cols-2 pt-2">
            <button
              type="button"
              onClick={handleConfirmSafe}
              className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-4 text-base font-extrabold text-white cursor-pointer"
            >
              <CheckCircle2 className="h-5 w-5" /> I AM SAFE
            </button>
            <button
              type="button"
              onClick={() => handleSendSosAlert(detectedIncident?._id)}
              className="flex items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 py-4 text-base font-extrabold text-white cursor-pointer"
            >
              <ShieldCheck className="h-5 w-5" /> SEND EMERGENCY ALERT
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
