import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, Navigation } from 'lucide-react';
import { PrimaryButton, StatusBadge } from '../ui/Primitives';

export interface MapHospitalPoint {
  _id: string;
  hospitalId?: string | null;
  hospitalName: string;
  address: string;
  latitude: number;
  longitude: number;
  emergencyStatus: string;
  hasEmergencyDept?: boolean;
  distanceKm: number | null;
  estimatedTravelMinutes: number | null;
}

export function HospitalMap({
  origin,
  accuracyMeters,
  hospitals,
  selectedId,
  routeCoordinates,
  onSelect,
  onLocateMe,
  locating,
}: {
  origin: { latitude: number; longitude: number } | null;
  accuracyMeters?: number | null;
  hospitals: MapHospitalPoint[];
  selectedId?: string | null;
  routeCoordinates?: [number, number][];
  onSelect: (h: MapHospitalPoint) => void;
  onLocateMe?: () => void;
  locating?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const selected = hospitals.find((h) => h._id === selectedId) || hospitals[0];

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const initialCenter: [number, number] = origin
      ? [origin.latitude, origin.longitude]
      : [20.5937, 78.9629];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: origin ? 13 : 5,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: [number, number][] = [];

    // 1. Current GPS Position Marker ("Your Current Location")
    if (origin) {
      boundsPoints.push([origin.latitude, origin.longitude]);
      if (accuracyMeters && accuracyMeters > 0) {
        L.circle([origin.latitude, origin.longitude], {
          radius: Math.min(accuracyMeters, 1500),
          color: '#2563eb',
          fillColor: '#3b82f6',
          fillOpacity: 0.14,
          weight: 1.5,
        }).addTo(group);
      }

      const userIcon = L.divIcon({
        className: 'medimind-user-pin',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%)">
          <div style="width:18px;height:18px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.4);"></div>
          <span style="margin-top:3px;background:#1e3a8a;color:#fff;padding:2px 6px;border-radius:6px;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,0.3);">Your Current Location</span>
        </div>`,
        iconSize: [140, 44],
        iconAnchor: [70, 12],
      });

      L.marker([origin.latitude, origin.longitude], { icon: userIcon })
        .bindPopup('<strong>Your Current Location</strong>')
        .addTo(group);
    }

    // 2. Hospital Markers (Red ER vs Medical Blue General)
    hospitals.forEach((h) => {
      if (!Number.isFinite(h.latitude) || !Number.isFinite(h.longitude)) return;
      boundsPoints.push([h.latitude, h.longitude]);
      const isEmergency = h.hasEmergencyDept || h.emergencyStatus === 'open' || h.emergencyStatus === 'busy';
      const isSelected = selected?._id === h._id;
      const bg = isEmergency ? '#dc2626' : '#0b5ed7';
      const border = isSelected ? '#facc15' : '#ffffff';

      const icon = L.divIcon({
        className: 'medimind-hosp-pin',
        html: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="width:${isSelected ? 36 : 30}px;height:${isSelected ? 36 : 30}px;border-radius:9999px;background:${bg};border:3px solid ${border};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;box-shadow:0 3px 10px rgba(0,0,0,0.35);">
            ${isEmergency ? 'H+' : 'H'}
          </div>
          <span style="margin-top:2px;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#fff;color:#0f172a;padding:1px 6px;border-radius:6px;font-size:10px;font-weight:700;border:1px solid #cbd5e1;box-shadow:0 1px 3px rgba(0,0,0,0.2);">${h.hospitalName}</span>
        </div>`,
        iconSize: [130, 50],
        iconAnchor: [65, 18],
      });

      const marker = L.marker([h.latitude, h.longitude], { icon }).addTo(group);
      marker.on('click', () => onSelect(h));
      marker.bindTooltip(
        `${h.hospitalName}${h.distanceKm !== null ? ` (${h.distanceKm} km)` : ''}`
      );
    });

    // 3. Driving Route Polyline
    if (routeCoordinates && routeCoordinates.length >= 2) {
      L.polyline(routeCoordinates, {
        color: '#0b5ed7',
        weight: 5,
        opacity: 0.85,
      }).addTo(group);
    }

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 14);
    } else if (boundsPoints.length > 1) {
      map.fitBounds(boundsPoints, { padding: [45, 45], maxZoom: 15 });
    }
  }, [origin, accuracyMeters, hospitals, selected?._id, routeCoordinates]);

  const directionsUrl = (h: MapHospitalPoint) => {
    const orig = origin ? `&origin=${origin.latitude},${origin.longitude}` : '';
    return `https://www.google.com/maps/dir/?api=1${orig}&destination=${h.latitude},${h.longitude}`;
  };

  return (
    <div className="surface-card overflow-hidden relative">
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 text-sm font-bold">
          <span>Interactive Hospital Map</span>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-600" /> Emergency
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-blue-600 ml-2" /> General
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {origin ? (
            <StatusBadge
              status="info"
              label={`GPS: ${origin.latitude.toFixed(5)}, ${origin.longitude.toFixed(5)}`}
            />
          ) : (
            <StatusBadge status="attention" label="Waiting for GPS location" />
          )}
        </div>
      </div>

      <div className="relative">
        <div ref={containerRef} className="h-[420px] w-full z-10" aria-label="Interactive hospital map" />

        {onLocateMe && (
          <button
            type="button"
            onClick={onLocateMe}
            disabled={locating}
            aria-label="Locate Me"
            className="absolute bottom-4 right-4 z-[400] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg hover:bg-blue-700 cursor-pointer disabled:opacity-60"
          >
            <LocateFixed className={`h-4 w-4 ${locating ? 'animate-spin' : ''}`} />
            <span>{locating ? 'Locating...' : 'Locate Me'}</span>
          </button>
        )}
      </div>

      {selected && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t p-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <p className="font-bold">{selected.hospitalName}</p>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              {selected.address}
              {selected.distanceKm !== null &&
                ` • ${selected.distanceKm} km (~${selected.estimatedTravelMinutes} min)`}
            </p>
          </div>
          <a href={directionsUrl(selected)} target="_blank" rel="noreferrer">
            <PrimaryButton type="button">
              <Navigation className="h-4 w-4" /> Get Directions
            </PrimaryButton>
          </a>
        </div>
      )}
    </div>
  );
}
