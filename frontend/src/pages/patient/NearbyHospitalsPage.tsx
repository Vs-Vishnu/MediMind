import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Activity,
  Ambulance,
  BedDouble,
  Clock,
  List,
  LocateFixed,
  Map as MapIcon,
  Navigation,
  Phone,
  Search,
  ShieldAlert,
  Siren,
} from 'lucide-react';
import { io } from 'socket.io-client';
import { api } from '../../services/api';
import type { RootState } from '../../store';
import { pushToast } from '../../store/uiSlice';
import {
  DashboardCard,
  EmptyState,
  LoadingSkeleton,
  PrimaryButton,
  SearchBar,
  SecondaryButton,
  SelectDropdown,
  StatusBadge,
} from '../../components/ui/Primitives';
import { HospitalMap } from '../../components/emergency/HospitalMap';

interface HospitalLiveItem {
  _id: string;
  hospitalId?: string | null;
  hospitalName: string;
  address: string;
  latitude: number;
  longitude: number;
  contactNumber: string;
  operatingHours: string;
  emergencyStatus: string;
  hasEmergencyDept?: boolean;
  is24x7?: boolean;
  hospitalType?: string;
  isMultispecialty?: boolean;
  availableBeds: number | null;
  icuAvailability: number | null;
  icuCapacity?: number | null;
  generalBedAvailability: number | null;
  ambulanceAvailability: number | null;
  bloodBankAvailable: boolean | null;
  availableSpecializations: string[];
  doctorAvailability: { name: string; specialization: string; onDuty: boolean }[];
  lastUpdatedAt: string | null;
  distanceKm: number | null;
  estimatedTravelMinutes: number | null;
  sourceProvider?: string;
  availabilityNotice?: string;
  freshness: {
    code: 'live_verified' | 'recently_updated' | 'outdated' | 'availability_unknown';
    label: string;
    isVerified: boolean;
  };
}

export function NearbyHospitalsPage() {
  const language = useSelector((s: RootState) => s.ui.language);
  const accessToken = useSelector((s: RootState) => s.auth.accessToken);
  const dispatch = useDispatch();

  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [locationUpdatedAt, setLocationUpdatedAt] = useState<string | null>(null);
  const [locationSource, setLocationSource] = useState<'device_gps' | 'manual_search' | null>(null);
  const [gpsPermissionState, setGpsPermissionState] = useState<'requesting' | 'granted' | 'denied' | 'unavailable'>('requesting');
  const [locating, setLocating] = useState(false);

  const [manualQuery, setManualQuery] = useState('');
  const [geocodeSuggestions, setGeocodeSuggestions] = useState<
    { label: string; latitude: number; longitude: number }[]
  >([]);

  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [radiusKm, setRadiusKm] = useState('25');
  const [search, setSearch] = useState('');
  const [hospitalType, setHospitalType] = useState('');
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [open24x7, setOpen24x7] = useState(false);
  const [icuOnly, setIcuOnly] = useState(false);
  const [multispecialtyOnly, setMultispecialtyOnly] = useState(false);
  const [ambulanceOnly, setAmbulanceOnly] = useState(false);

  const [hospitals, setHospitals] = useState<HospitalLiveItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [routeCoords, setRouteCoords] = useState<[number, number][] | undefined>(undefined);
  const [routeSummary, setRouteSummary] = useState<{
    distanceKm: number;
    durationMinutes: number;
    steps: { instruction: string; distanceText: string }[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const persistUserLocation = async (
    lat: number,
    lng: number,
    acc: number | null,
    source: 'device_gps' | 'manual_search',
    label = ''
  ) => {
    if (!accessToken) return;
    try {
      await api.post('/location/update', {
        latitude: lat,
        longitude: lng,
        accuracyMeters: acc,
        source,
        label,
      });
    } catch {
      // non-blocking
    }
  };

  const fetchNearby = async (loc = coords) => {
    if (!loc) return;
    setLoading(true);
    try {
      const res = await api.get('/hospitals/nearby', {
        params: {
          lat: loc.latitude,
          lng: loc.longitude,
          radiusKm,
          ...(search ? { search } : {}),
          ...(hospitalType ? { hospitalType } : {}),
          ...(emergencyOnly ? { emergencyOnly: 'true' } : {}),
          ...(open24x7 ? { open24x7: 'true' } : {}),
          ...(icuOnly ? { icuOnly: 'true' } : {}),
          ...(multispecialtyOnly ? { multispecialtyOnly: 'true' } : {}),
          ...(ambulanceOnly ? { ambulanceOnly: 'true' } : {}),
        },
      });
      const list: HospitalLiveItem[] = res.data.data?.hospitals || [];
      setHospitals(list);
      if (list.length > 0 && !list.some((item) => item._id === selectedId)) {
        setSelectedId(list[0]._id);
      }
    } finally {
      setLoading(false);
    }
  };

  const requestDeviceGps = () => {
    if (!navigator.geolocation) {
      setGpsPermissionState('unavailable');
      dispatch(
        pushToast({
          type: 'warning',
          message: 'GPS is unavailable in this browser. Use manual location search below.',
        })
      );
      return;
    }

    setLocating(true);
    setGpsPermissionState('requesting');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        const acc = Math.round(pos.coords.accuracy || 0);
        setCoords(next);
        setAccuracyMeters(acc);
        setLocationUpdatedAt(new Date().toLocaleTimeString());
        setLocationSource('device_gps');
        setGpsPermissionState('granted');
        setLocating(false);
        persistUserLocation(next.latitude, next.longitude, acc, 'device_gps');
        fetchNearby(next);
      },
      () => {
        setGpsPermissionState('denied');
        setLocating(false);
        dispatch(
          pushToast({
            type: 'warning',
            message: 'Location permission denied. Enter your city or area manually to find hospitals.',
          })
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    requestDeviceGps();
  }, []);

  useEffect(() => {
    if (coords) {
      fetchNearby(coords);
    }
  }, [
    radiusKm,
    search,
    hospitalType,
    emergencyOnly,
    open24x7,
    icuOnly,
    multispecialtyOnly,
    ambulanceOnly,
  ]);

  useEffect(() => {
    if (!accessToken) return;
    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const socket = io(socketUrl, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
    });
    socket.on('hospital:availability:updated', (updated: HospitalLiveItem) => {
      setHospitals((prev) =>
        prev.map((h) => (h.hospitalId === updated.hospitalId ? { ...h, ...updated } : h))
      );
      dispatch(
        pushToast({
          type: 'info',
          message: `Live availability updated for ${updated.hospitalName}`,
        })
      );
    });
    return () => {
      socket.disconnect();
    };
  }, [accessToken, dispatch]);

  const handleManualGeocode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (manualQuery.trim().length < 2) return;
    try {
      const res = await api.get('/location/geocode', { params: { q: manualQuery } });
      const items = res.data.data || [];
      setGeocodeSuggestions(items);
      if (items.length === 0) {
        dispatch(pushToast({ type: 'info', message: 'No matching location found.' }));
      }
    } catch {
      dispatch(pushToast({ type: 'error', message: 'Could not look up location.' }));
    }
  };

  const selectManualLocation = (item: { label: string; latitude: number; longitude: number }) => {
    const next = { latitude: item.latitude, longitude: item.longitude };
    setCoords(next);
    setAccuracyMeters(null);
    setLocationUpdatedAt(new Date().toLocaleTimeString());
    setLocationSource('manual_search');
    setGeocodeSuggestions([]);
    persistUserLocation(next.latitude, next.longitude, null, 'manual_search', item.label);
    fetchNearby(next);
  };

  const loadRouteForHospital = async (h: HospitalLiveItem) => {
    setSelectedId(h._id);
    if (!coords) return;
    try {
      const res = await api.get('/hospitals/directions', {
        params: {
          originLat: coords.latitude,
          originLng: coords.longitude,
          destLat: h.latitude,
          destLng: h.longitude,
        },
      });
      setRouteCoords(res.data.data?.coordinates);
      setRouteSummary({
        distanceKm: res.data.data.distanceKm,
        durationMinutes: res.data.data.durationMinutes,
        steps: res.data.data.steps || [],
      });
    } catch {
      setRouteCoords([
        [coords.latitude, coords.longitude],
        [h.latitude, h.longitude],
      ]);
    }
  };

  const selectedHospital = hospitals.find((h) => h._id === selectedId) || null;

  const freshnessBadgeStatus = (code: string): 'normal' | 'attention' | 'urgent' | 'info' => {
    if (code === 'live_verified') return 'normal';
    if (code === 'recently_updated') return 'info';
    if (code === 'outdated') return 'attention';
    return 'urgent';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">
            {language === 'ta'
              ? 'நேரடி GPS மருத்துவமனை தேடல் & வரைபடம்'
              : 'Real-Time GPS Nearby Hospital Map'}
          </h1>
          <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
            {coords ? (
              <>
                Location ({locationSource === 'device_gps' ? 'Device GPS' : 'Manual Search'}):{' '}
                <strong>
                  {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
                </strong>
                {accuracyMeters !== null && ` • Accuracy ±${accuracyMeters}m`}
                {locationUpdatedAt && ` • Updated ${locationUpdatedAt}`}
              </>
            ) : (
              'Requesting your device GPS location to discover nearby hospitals...'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PrimaryButton type="button" onClick={requestDeviceGps} disabled={locating}>
            <LocateFixed className={`h-4 w-4 ${locating ? 'animate-spin' : ''}`} />
            {locating ? 'Locating...' : 'Locate Me'}
          </PrimaryButton>
          <SecondaryButton
            type="button"
            onClick={() => setViewMode(viewMode === 'map' ? 'list' : 'map')}
          >
            {viewMode === 'map' ? (
              <>
                <List className="h-4 w-4" /> List View
              </>
            ) : (
              <>
                <MapIcon className="h-4 w-4" /> Map View
              </>
            )}
          </SecondaryButton>
          <Link to="/patient/emergency">
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-red-700 cursor-pointer"
            >
              <Siren className="h-4 w-4" /> Emergency SOS
            </button>
          </Link>
        </div>
      </div>

      {(gpsPermissionState === 'denied' || gpsPermissionState === 'unavailable' || !coords) && (
        <DashboardCard
          title="Manual Location Search"
          subtitle={
            gpsPermissionState === 'denied'
              ? 'GPS permission was denied. Enter your city, street, or pincode below to locate nearby hospitals.'
              : 'Waiting for GPS permission—or search any area manually below.'
          }
        >
          <form onSubmit={handleManualGeocode} className="flex flex-wrap gap-2">
            <div className="flex-1 min-w-[240px]">
              <SearchBar
                value={manualQuery}
                onChange={setManualQuery}
                placeholder="Enter city, area, or address (e.g., Adyar, Chennai or Madurai)..."
              />
            </div>
            <PrimaryButton type="submit">
              <Search className="h-4 w-4" /> Search Area
            </PrimaryButton>
          </form>
          {geocodeSuggestions.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {geocodeSuggestions.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => selectManualLocation(item)}
                  className="block w-full rounded-xl border px-3 py-2 text-left text-xs font-semibold hover:opacity-80 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-alt)' }}
                >
                  {item.label} ({item.latitude.toFixed(4)}, {item.longitude.toFixed(4)})
                </button>
              ))}
            </div>
          )}
        </DashboardCard>
      )}

      <DashboardCard>
        <div className="grid gap-3 md:grid-cols-3 mb-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Filter hospitals by name or address..."
          />
          <SelectDropdown
            label="Distance Radius"
            value={radiusKm}
            onChange={setRadiusKm}
            options={[
              { value: '1', label: 'Within 1 km' },
              { value: '5', label: 'Within 5 km' },
              { value: '10', label: 'Within 10 km' },
              { value: '25', label: 'Within 25 km' },
              { value: '50', label: 'Within 50 km' },
            ]}
          />
          <SelectDropdown
            label="Hospital Ownership"
            value={hospitalType}
            onChange={setHospitalType}
            options={[
              { value: '', label: 'All (Government & Private)' },
              { value: 'government', label: 'Government Hospitals' },
              { value: 'private', label: 'Private Hospitals' },
            ]}
          />
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          {[
            ['Emergency Dept', emergencyOnly, setEmergencyOnly],
            ['24/7 Hospitals', open24x7, setOpen24x7],
            ['ICU Facilities', icuOnly, setIcuOnly],
            ['Multispecialty', multispecialtyOnly, setMultispecialtyOnly],
            ['Ambulance Available', ambulanceOnly, setAmbulanceOnly],
          ].map(([label, active, setter]) => (
            <button
              key={String(label)}
              type="button"
              onClick={() => (setter as React.Dispatch<React.SetStateAction<boolean>>)((v) => !v)}
              className={`rounded-full border px-3 py-1.5 cursor-pointer transition-colors ${
                active ? 'text-white' : ''
              }`}
              style={
                active
                  ? { backgroundColor: 'var(--brand-primary)', borderColor: 'var(--brand-primary)' }
                  : { borderColor: 'var(--border-strong)' }
              }
            >
              {String(label)}
            </button>
          ))}
        </div>
      </DashboardCard>

      {!coords ? (
        <EmptyState
          title="Location required for nearby hospital discovery"
          description="Grant GPS permission when prompted or use Manual Location Search above."
          action={<PrimaryButton onClick={requestDeviceGps}>Retry GPS Location</PrimaryButton>}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className={viewMode === 'map' ? 'lg:col-span-2 space-y-4' : 'lg:col-span-3 space-y-4'}>
            {viewMode === 'map' && (
              <HospitalMap
                origin={coords}
                accuracyMeters={accuracyMeters}
                hospitals={hospitals}
                selectedId={selectedId}
                routeCoordinates={routeCoords}
                onSelect={(h) => loadRouteForHospital(h as HospitalLiveItem)}
                onLocateMe={requestDeviceGps}
                locating={locating}
              />
            )}

            {loading ? (
              <LoadingSkeleton rows={3} />
            ) : hospitals.length === 0 ? (
              <EmptyState
                title={`No hospitals found within ${radiusKm} km`}
                description="Try expanding your search radius up to 50 km or clearing filters."
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {hospitals.map((h) => (
                  <article
                    key={h._id}
                    onClick={() => loadRouteForHospital(h)}
                    className="surface-card p-4 space-y-3 cursor-pointer"
                    style={
                      selectedId === h._id
                        ? { borderColor: 'var(--brand-primary)', borderWidth: '2px' }
                        : undefined
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-extrabold text-base">{h.hospitalName}</h2>
                        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {h.address}
                        </p>
                      </div>
                      <StatusBadge
                        status={freshnessBadgeStatus(h.freshness.code)}
                        label={h.freshness.isVerified ? h.freshness.label : 'Availability not verified'}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                      <span>
                        {h.distanceKm !== null
                          ? `${h.distanceKm} km (~${h.estimatedTravelMinutes} min)`
                          : ''}
                      </span>
                      <span>{h.contactNumber}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {selectedHospital && (
            <aside className="lg:col-span-1 space-y-4">
              <DashboardCard
                title={selectedHospital.hospitalName}
                subtitle={selectedHospital.address}
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <StatusBadge
                      status={freshnessBadgeStatus(selectedHospital.freshness.code)}
                      label={
                        selectedHospital.freshness.isVerified
                          ? selectedHospital.freshness.label
                          : 'Availability not verified'
                      }
                    />
                    <StatusBadge
                      status={selectedHospital.emergencyStatus === 'open' ? 'normal' : 'info'}
                      label={`ER: ${selectedHospital.emergencyStatus.toUpperCase()}`}
                    />
                  </div>

                  {!selectedHospital.freshness.isVerified && (
                    <div
                      className="rounded-xl p-3 text-xs font-semibold flex items-start gap-2"
                      style={{
                        backgroundColor: 'var(--status-attention-bg)',
                        color: 'var(--status-attention-text)',
                      }}
                    >
                      <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        Availability not verified. Live bed/ICU counts are only shown when supplied by an authorized MediMind hospital integration.
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 text-xs text-center">
                    <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--bg-surface-alt)' }}>
                      <BedDouble className="h-4 w-4 mx-auto mb-1" />
                      <p className="font-semibold">ER Beds</p>
                      <p className="text-sm font-extrabold">
                        {selectedHospital.freshness.isVerified && selectedHospital.availableBeds !== null
                          ? selectedHospital.availableBeds
                          : 'Unverified'}
                      </p>
                    </div>
                    <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--bg-surface-alt)' }}>
                      <Activity className="h-4 w-4 mx-auto mb-1" />
                      <p className="font-semibold">ICU Free</p>
                      <p className="text-sm font-extrabold">
                        {selectedHospital.freshness.isVerified && selectedHospital.icuAvailability !== null
                          ? selectedHospital.icuAvailability
                          : 'Unverified'}
                      </p>
                    </div>
                    <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--bg-surface-alt)' }}>
                      <Ambulance className="h-4 w-4 mx-auto mb-1" />
                      <p className="font-semibold">Ambulance</p>
                      <p className="text-sm font-extrabold">
                        {selectedHospital.freshness.isVerified && selectedHospital.ambulanceAvailability !== null
                          ? selectedHospital.ambulanceAvailability
                          : 'Unverified'}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    <p>
                      <strong>Distance:</strong> {selectedHospital.distanceKm} km (~
                      {routeSummary?.durationMinutes ?? selectedHospital.estimatedTravelMinutes} min drive)
                    </p>
                    <p>
                      <strong>Phone:</strong> {selectedHospital.contactNumber}
                    </p>
                    <p className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> {selectedHospital.operatingHours}
                    </p>
                    <p>
                      <strong>Last Availability Update:</strong>{' '}
                      {selectedHospital.lastUpdatedAt
                        ? new Date(selectedHospital.lastUpdatedAt).toLocaleString()
                        : 'Not integrated'}
                    </p>
                  </div>

                  {routeSummary && routeSummary.steps.length > 0 && (
                    <div className="rounded-xl border p-3 text-xs space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                      <p className="font-bold">Route Preview ({routeSummary.distanceKm} km • {routeSummary.durationMinutes} min):</p>
                      {routeSummary.steps.slice(0, 4).map((st, idx) => (
                        <p key={idx}>• {st.instruction} ({st.distanceText})</p>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 pt-2">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&origin=${coords.latitude},${coords.longitude}&destination=${selectedHospital.latitude},${selectedHospital.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <PrimaryButton type="button" size="lg" className="w-full">
                        <Navigation className="h-4 w-4" /> Get Directions
                      </PrimaryButton>
                    </a>
                    {selectedHospital.contactNumber !== 'Not listed' && (
                      <a href={`tel:${selectedHospital.contactNumber}`}>
                        <SecondaryButton type="button" className="w-full">
                          <Phone className="h-4 w-4" /> Call {selectedHospital.contactNumber}
                        </SecondaryButton>
                      </a>
                    )}
                  </div>
                </div>
              </DashboardCard>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
