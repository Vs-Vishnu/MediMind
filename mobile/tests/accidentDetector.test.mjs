import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSensorWindow } from '../src/engine/accidentDetector.ts';

describe('MediMind Mobile Accident Detection Engine', () => {
  it('ignores normal driving and gentle speed bumps', () => {
    const samples = [
      { timestampMs: 0, ax: 0.5, ay: 0.2, az: 9.8, gx: 0.1, gy: 0.1, gz: 0, speedKmh: 45 },
      { timestampMs: 500, ax: 1.5, ay: 0.4, az: 14.5, gx: 0.3, gy: 0.2, gz: 0.1, speedKmh: 42 },
      { timestampMs: 1000, ax: 0.4, ay: 0.1, az: 9.8, gx: 0.1, gy: 0.1, gz: 0, speedKmh: 40 },
    ];
    const res = analyzeSensorWindow(samples);
    assert.equal(res.detectionResult, 'no_accident');
    assert.ok(res.confidenceScore < 0.35);
  });

  it('rejects a stationary phone drop (high G but zero pre-impact vehicular speed)', () => {
    const samples = [
      { timestampMs: 0, ax: 0, ay: 0, az: 9.8, gx: 0.2, gy: 0.1, gz: 0, speedKmh: 0 },
      { timestampMs: 200, ax: 28, ay: 22, az: 15, gx: 2.0, gy: 1.2, gz: 1.0, speedKmh: 0 },
      { timestampMs: 7000, ax: 0, ay: 0, az: 9.8, gx: 0, gy: 0, gz: 0, speedKmh: 0 },
    ];
    const res = analyzeSensorWindow(samples);
    assert.notEqual(res.detectionResult, 'suspected_accident');
  });

  it('detects a suspected vehicular collision with high G, rapid deceleration, tumble, and stillness', () => {
    const samples = [
      { timestampMs: 0, ax: 0.4, ay: 0.2, az: 9.8, gx: 0.1, gy: 0.1, gz: 0.1, speedKmh: 64 },
      { timestampMs: 400, ax: 42.0, ay: 24.0, az: 18.0, gx: 4.5, gy: 3.1, gz: 2.2, speedKmh: 38 },
      { timestampMs: 1000, ax: 0.2, ay: 0.1, az: 9.8, gx: 0.0, gy: 0.0, gz: 0.0, speedKmh: 0 },
      { timestampMs: 7500, ax: 0.1, ay: 0.1, az: 9.8, gx: 0.0, gy: 0.0, gz: 0.0, speedKmh: 0 },
    ];
    const res = analyzeSensorWindow(samples);
    assert.equal(res.detectionResult, 'suspected_accident');
    assert.ok(res.confidenceScore >= 0.75);
  });
});
