export interface SensorSample {
  timestampMs: number;
  ax: number; // m/s^2
  ay: number;
  az: number;
  gx: number; // rad/s
  gy: number;
  gz: number;
  speedKmh: number;
}

export interface AccidentDetectorConfig {
  impactThresholdG: number;
  minPreImpactSpeedKmh: number;
  minSpeedDropKmh: number;
  gyroSpikeThresholdRadSec: number;
  minPostImpactStillnessSec: number;
  triggerConfidenceThreshold: number;
}

export const DEFAULT_DETECTOR_CONFIG: AccidentDetectorConfig = {
  impactThresholdG: 4.0,
  minPreImpactSpeedKmh: 20,
  minSpeedDropKmh: 18,
  gyroSpikeThresholdRadSec: 3.5,
  minPostImpactStillnessSec: 5,
  triggerConfidenceThreshold: 0.65,
};

export interface AccidentEvaluationResult {
  detectionResult: 'no_accident' | 'low_confidence' | 'suspected_accident';
  confidenceScore: number;
  peakAccelerationG: number;
  gyroscopeSpikeRadSec: number;
  speedBeforeKmh: number;
  speedAfterKmh: number;
  postImpactStillnessSec: number;
  reasons: string[];
}

const GRAVITY = 9.80665;

export function analyzeSensorWindow(
  samples: SensorSample[],
  config: AccidentDetectorConfig = DEFAULT_DETECTOR_CONFIG
): AccidentEvaluationResult {
  if (!samples || samples.length < 3) {
    return {
      detectionResult: 'no_accident',
      confidenceScore: 0,
      peakAccelerationG: 1,
      gyroscopeSpikeRadSec: 0,
      speedBeforeKmh: 0,
      speedAfterKmh: 0,
      postImpactStillnessSec: 0,
      reasons: ['Insufficient sensor samples.'],
    };
  }

  let peakG = 0;
  let peakIndex = 0;
  let peakGyro = 0;

  samples.forEach((s, idx) => {
    const gMag = Math.sqrt(s.ax * s.ax + s.ay * s.ay + s.az * s.az) / GRAVITY;
    const gyroMag = Math.sqrt(s.gx * s.gx + s.gy * s.gy + s.gz * s.gz);
    if (gMag > peakG) {
      peakG = gMag;
      peakIndex = idx;
    }
    if (gyroMag > peakGyro) {
      peakGyro = gyroMag;
    }
  });

  const beforeWindow = samples.slice(0, Math.max(1, peakIndex));
  const afterWindow = samples.slice(Math.min(samples.length - 1, peakIndex + 1));

  const speedBeforeKmh = Math.max(...beforeWindow.map((s) => s.speedKmh));
  const speedAfterKmh = afterWindow.length
    ? afterWindow[afterWindow.length - 1].speedKmh
    : samples[samples.length - 1].speedKmh;

  const speedDropKmh = Math.max(0, speedBeforeKmh - speedAfterKmh);

  // Compute duration of low movement after peak impact
  const stillSamples = afterWindow.filter((s) => {
    const g = Math.sqrt(s.ax * s.ax + s.ay * s.ay + s.az * s.az) / GRAVITY;
    return s.speedKmh <= 4 && Math.abs(g - 1.0) < 0.45;
  });
  const postImpactStillnessSec =
    stillSamples.length >= 2
      ? (stillSamples[stillSamples.length - 1].timestampMs - stillSamples[0].timestampMs) / 1000
      : 0;

  // Reject normal motion / bumps below 2.8G
  if (peakG < 2.8) {
    return {
      detectionResult: 'no_accident',
      confidenceScore: 0.08,
      peakAccelerationG: Number(peakG.toFixed(2)),
      gyroscopeSpikeRadSec: Number(peakGyro.toFixed(2)),
      speedBeforeKmh,
      speedAfterKmh,
      postImpactStillnessSec: Number(postImpactStillnessSec.toFixed(1)),
      reasons: ['Acceleration remained below impact threshold.'],
    };
  }

  let score = 0;
  const reasons: string[] = [];

  if (peakG >= config.impactThresholdG) {
    score += 0.4;
    reasons.push(`High impact force (${peakG.toFixed(2)}G)`);
  } else {
    score += 0.2;
    reasons.push(`Moderate impact spike (${peakG.toFixed(2)}G)`);
  }

  if (speedBeforeKmh >= config.minPreImpactSpeedKmh && speedDropKmh >= config.minSpeedDropKmh) {
    score += 0.3;
    reasons.push(`Rapid vehicular deceleration (${speedBeforeKmh} -> ${speedAfterKmh} km/h)`);
  }

  if (peakGyro >= config.gyroSpikeThresholdRadSec) {
    score += 0.15;
    reasons.push(`Rotational tumble spike (${peakGyro.toFixed(2)} rad/s)`);
  }

  if (postImpactStillnessSec >= config.minPostImpactStillnessSec) {
    score += 0.15;
    reasons.push(`Post-impact immobility (${postImpactStillnessSec.toFixed(1)}s)`);
  }

  const confidenceScore = Number(Math.min(1, score).toFixed(2));
  const detectionResult =
    confidenceScore >= config.triggerConfidenceThreshold
      ? 'suspected_accident'
      : confidenceScore >= 0.35
      ? 'low_confidence'
      : 'no_accident';

  return {
    detectionResult,
    confidenceScore,
    peakAccelerationG: Number(peakG.toFixed(2)),
    gyroscopeSpikeRadSec: Number(peakGyro.toFixed(2)),
    speedBeforeKmh,
    speedAfterKmh,
    postImpactStillnessSec: Number(postImpactStillnessSec.toFixed(1)),
    reasons,
  };
}
