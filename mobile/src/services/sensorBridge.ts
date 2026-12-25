import { Motion } from '@capacitor/motion';
import { Geolocation } from '@capacitor/geolocation';
import { analyzeSensorWindow, type SensorSample } from '../engine/accidentDetector';

/**
 * Native Mobile Sensor Bridge for Capacitor Android.
 * Only collects Motion & GPS data after explicit user opt-in and OS permission grant.
 */
export class MobileAccidentSensorBridge {
  private buffer: SensorSample[] = [];
  private latestSpeedKmh = 0;
  private latestLat = 0;
  private latestLng = 0;
  private lastAccel = { ax: 0, ay: 0, az: 9.81 };
  private lastGyro = { gx: 0, gy: 0, gz: 0 };
  private active = false;
  private accelHandle: { remove: () => Promise<void> } | null = null;
  private gyroHandle: { remove: () => Promise<void> } | null = null;
  private watchId: string | null = null;

  async startMonitoring(apiBaseUrl: string, accessToken: string, onSuspectedAccident: (incident: unknown) => void) {
    if (this.active) return;

    const perm = await Geolocation.requestPermissions();
    if (perm.location !== 'granted') {
      throw new Error('Location permission is required to enable accident protection.');
    }

    this.active = true;
    this.watchId = await Geolocation.watchPosition({ enableHighAccuracy: true }, (pos) => {
      if (!pos) return;
      this.latestLat = pos.coords.latitude;
      this.latestLng = pos.coords.longitude;
      this.latestSpeedKmh = Math.max(0, (pos.coords.speed || 0) * 3.6);
    });

    this.accelHandle = await Motion.addListener('accel', (event) => {
      this.lastAccel = {
        ax: event.accelerationIncludingGravity.x,
        ay: event.accelerationIncludingGravity.y,
        az: event.accelerationIncludingGravity.z,
      };
      this.recordSample(apiBaseUrl, accessToken, onSuspectedAccident);
    });

    this.gyroHandle = await Motion.addListener('orientation', (event) => {
      this.lastGyro = {
        gx: (event.alpha || 0) * (Math.PI / 180),
        gy: (event.beta || 0) * (Math.PI / 180),
        gz: (event.gamma || 0) * (Math.PI / 180),
      };
    });
  }

  private async recordSample(
    apiBaseUrl: string,
    accessToken: string,
    onSuspectedAccident: (incident: unknown) => void
  ) {
    const now = Date.now();
    this.buffer.push({
      timestampMs: now,
      ...this.lastAccel,
      ...this.lastGyro,
      speedKmh: this.latestSpeedKmh,
    });
    // Retain only a sliding 12-second window in memory (never store continuous raw streams)
    this.buffer = this.buffer.filter((s) => now - s.timestampMs <= 12000);

    const evalResult = analyzeSensorWindow(this.buffer);
    if (evalResult.detectionResult === 'suspected_accident') {
      this.buffer = [];
      const resp = await fetch(`${apiBaseUrl}/emergency/sensor-events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          latitude: this.latestLat,
          longitude: this.latestLng,
          sensorSummary: {
            peakAccelerationG: evalResult.peakAccelerationG,
            gyroscopeSpikeRadSec: evalResult.gyroscopeSpikeRadSec,
            speedBeforeKmh: evalResult.speedBeforeKmh,
            speedAfterKmh: evalResult.speedAfterKmh,
            postImpactStillnessSec: evalResult.postImpactStillnessSec,
            deviceSource: 'capacitor_android',
          },
        }),
      });
      const json = await resp.json();
      if (json?.data?.incident) {
        onSuspectedAccident(json.data.incident);
      }
    }
  }

  async stopMonitoring() {
    this.active = false;
    await this.accelHandle?.remove();
    await this.gyroHandle?.remove();
    if (this.watchId) {
      await Geolocation.clearWatch({ id: this.watchId });
    }
    this.buffer = [];
  }
}
