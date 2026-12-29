import {
  AeroMetrics,
  CarSetup,
  OptimizerResult,
  RaceStrategyPlan,
  SetupPrediction,
  StrategyEvaluation,
  StrategyLapResult,
  TelemetrySnapshot,
  TireCompoundId,
  TireCompoundSpec,
  WeatherConfig,
} from '../types/simulation';
import { CIRCUIT_TRACK, sampleTrackAtDistance } from './track';

export const AIR_DENSITY = 1.225; // kg/m^3
export const DRY_CAR_MASS_KG = 798;
export const BASELINE_FUEL_KG = 35;
export const RACE_START_FUEL_KG = 100;
export const FUEL_BURN_PER_LAP_KG = 1.75;
export const PIT_STOP_LOSS_SEC = 21.5;

export const BASELINE_SETUP: CarSetup = {
  frontWingAngle: 24,
  rearWingAngle: 26,
  suspensionStiffness: 5.5,
  brakeBalance: 57,
  tirePressure: 21.5,
  trackWetness: 0,
  tireCompound: 'medium',
};

export const TIRE_COMPOUNDS: Record<TireCompoundId, TireCompoundSpec> = {
  soft: {
    id: 'soft',
    name: 'Soft (C5)',
    shortCode: 'S',
    color: '#ef4444',
    ringColor: '#ff2a1f',
    isWetWeather: false,
    baseGrip: 1.08,
    wearRatePerLap: 0.046,
    optimalTempMin: 86,
    optimalTempMax: 106,
    warmupRate: 1.25,
    dryPenalty: 0,
    wetGripFactor: 0.34,
    description: 'Peak dry grip and rapid warm-up, but high thermal degradation over longer stints.',
  },
  medium: {
    id: 'medium',
    name: 'Medium (C3)',
    shortCode: 'M',
    color: '#eab308',
    ringColor: '#facc15',
    isWetWeather: false,
    baseGrip: 1.0,
    wearRatePerLap: 0.028,
    optimalTempMin: 90,
    optimalTempMax: 110,
    warmupRate: 1.0,
    dryPenalty: 0,
    wetGripFactor: 0.32,
    description: 'Balanced race compound combining predictable grip with durable stint life.',
  },
  hard: {
    id: 'hard',
    name: 'Hard (C1)',
    shortCode: 'H',
    color: '#e2e8f0',
    ringColor: '#f8fafc',
    isWetWeather: false,
    baseGrip: 0.945,
    wearRatePerLap: 0.017,
    optimalTempMin: 95,
    optimalTempMax: 116,
    warmupRate: 0.82,
    dryPenalty: 0,
    wetGripFactor: 0.3,
    description: 'Maximum durability for long stints; slower to reach operating temperature.',
  },
  intermediate: {
    id: 'intermediate',
    name: 'Intermediate',
    shortCode: 'I',
    color: '#22c55e',
    ringColor: '#4ade80',
    isWetWeather: true,
    baseGrip: 0.93,
    wearRatePerLap: 0.029,
    optimalTempMin: 65,
    optimalTempMax: 86,
    warmupRate: 1.15,
    dryPenalty: 0.14,
    wetGripFactor: 0.87,
    description: 'Treaded compound for damp tracks and light-to-moderate rain (20%–65% wetness).',
  },
  wet: {
    id: 'wet',
    name: 'Full Wet',
    shortCode: 'W',
    color: '#3b82f6',
    ringColor: '#60a5fa',
    isWetWeather: true,
    baseGrip: 0.875,
    wearRatePerLap: 0.026,
    optimalTempMin: 48,
    optimalTempMax: 70,
    warmupRate: 1.1,
    dryPenalty: 0.24,
    wetGripFactor: 0.95,
    description: 'Deep drainage grooves for heavy rain (65%–100% wetness); overheats rapidly on dry asphalt.',
  },
};

export const COMPOUND_LIST: TireCompoundSpec[] = [
  TIRE_COMPOUNDS.soft,
  TIRE_COMPOUNDS.medium,
  TIRE_COMPOUNDS.hard,
  TIRE_COMPOUNDS.intermediate,
  TIRE_COMPOUNDS.wet,
];

/**
 * Rule 1 & 2: Wing angles control Cl and Cd; forces grow strictly with speed^2.
 */
export function computeAeroMetrics(setup: CarSetup, speedMs: number): AeroMetrics {
  const wf = Math.max(0, Math.min(1, (setup.frontWingAngle - 5) / 40));
  const wr = Math.max(0, Math.min(1, (setup.rearWingAngle - 5) / 40));

  // Stiffer suspension keeps underfloor ride height slightly more consistent at speed
  const platformBonus = 0.97 + 0.0055 * setup.suspensionStiffness;

  const clFloor = 1.92 * platformBonus;
  const clFrontWing = 0.52 + 1.15 * wf;
  const clRearWing = 0.62 + 1.48 * wr;
  const cl = clFloor + clFrontWing + clRearWing;

  const cdBase = 0.66;
  const cdFront = 0.07 + 0.25 * Math.pow(wf, 1.25);
  const cdRear = 0.12 + 0.54 * Math.pow(wr, 1.3);
  const cd = cdBase + cdFront + cdRear;

  const q = 0.5 * AIR_DENSITY * speedMs * speedMs;
  const downforceN = q * cl;
  const dragN = q * cd;

  const frontDownforceN = q * (clFrontWing + clFloor * 0.42);
  const rearDownforceN = Math.max(0, downforceN - frontDownforceN);
  const aeroBalanceFrontPct = downforceN > 1 ? (frontDownforceN / downforceN) * 100 : 44.5;
  const efficiencyRatio = cd > 0 ? cl / cd : 0;

  return {
    cl,
    cd,
    downforceN,
    dragN,
    frontDownforceN,
    rearDownforceN,
    aeroBalanceFrontPct,
    efficiencyRatio,
  };
}

export interface GripBreakdown {
  effectiveFrictionMu: number;
  rainFactor: number;
  tempFactor: number;
  wearFactor: number;
  balanceFactor: number;
  suspensionFactor: number;
  pressureFactor: number;
  lockThresholdPct: number;
}

/**
 * Rules 3, 4, 6, 7: Unified tire grip, thermal window, wear, rain & setup balance calculations.
 */
export function computeGripBreakdown(
  setup: CarSetup,
  tireTempC: number,
  tireWear01: number,
  aeroBalanceFrontPct: number
): GripBreakdown {
  const spec = TIRE_COMPOUNDS[setup.tireCompound];
  const wetness = Math.max(0, Math.min(1, setup.trackWetness / 100));

  // Rule 7: Rain reduces grip, most severely on slick tires
  let rainFactor = 1;
  if (!spec.isWetWeather) {
    rainFactor = Math.max(0.22, 1 - wetness * (1 - spec.wetGripFactor) - 0.14 * wetness * wetness);
  } else if (spec.id === 'intermediate') {
    if (wetness < 0.2) {
      const dryFrac = (0.2 - wetness) / 0.2;
      rainFactor = 0.96 - dryFrac * spec.dryPenalty;
    } else if (wetness <= 0.65) {
      rainFactor = 0.96;
    } else {
      rainFactor = 0.96 - (wetness - 0.65) * 0.45;
    }
  } else {
    // Full Wet
    if (wetness < 0.45) {
      const dryFrac = (0.45 - wetness) / 0.45;
      rainFactor = 0.92 - dryFrac * spec.dryPenalty;
    } else {
      rainFactor = 0.92 + (wetness - 0.45) * 0.04;
    }
  }

  // Rule 4: Tires lose grip outside their temperature window
  const pressureShift = (setup.tirePressure - 21.5) * 0.7;
  const optMin = spec.optimalTempMin + pressureShift;
  const optMax = spec.optimalTempMax + pressureShift;
  let tempDelta = 0;
  if (tireTempC < optMin) tempDelta = optMin - tireTempC;
  else if (tireTempC > optMax) tempDelta = tireTempC - optMax;
  const tempFactor = Math.max(0.71, 1 - 0.0026 * tempDelta - 0.00016 * tempDelta * tempDelta);

  // Rule 3: Softer tires wear faster, worn tires lose grip (especially past 70% cliff)
  const wearClamped = Math.max(0, Math.min(1, tireWear01));
  const cliffPenalty = wearClamped > 0.7 ? 0.62 * Math.pow(wearClamped - 0.7, 1.45) : 0;
  const wearFactor = Math.max(0.55, 1 - 0.14 * wearClamped - cliffPenalty);

  // Aero balance stability: target ~44.5% front; large mismatch hurts corner stability
  const aeroMismatch = Math.abs(aeroBalanceFrontPct - 44.5);
  const balanceFactor = Math.max(0.91, 1 - Math.max(0, aeroMismatch - 2.5) * 0.009);

  // Suspension stiffness vs track wetness compliance
  const idealStiffness = 6.2 - wetness * 3.0;
  const stiffDiff = Math.abs(setup.suspensionStiffness - idealStiffness);
  const suspensionFactor = Math.max(0.94, 1 - stiffDiff * 0.0075);

  // Tire pressure contact patch efficiency
  const idealPressure = 21.5 + wetness * 1.4;
  const pressDiff = Math.abs(setup.tirePressure - idealPressure);
  const pressureFactor = Math.max(0.955, 1 - pressDiff * 0.0085);

  // Rule 6: Front lock threshold depends on grip & wetness (lower threshold when wet/cold)
  const lockThresholdPct = 60.4 - wetness * 4.0 - Math.max(0, 1 - tempFactor) * 5.0;

  // Base peak race-tire friction coefficient ~1.72 for Medium on dry track
  const effectiveFrictionMu =
    1.72 *
    spec.baseGrip *
    rainFactor *
    tempFactor *
    wearFactor *
    balanceFactor *
    suspensionFactor *
    pressureFactor;

  return {
    effectiveFrictionMu,
    rainFactor,
    tempFactor,
    wearFactor,
    balanceFactor,
    suspensionFactor,
    pressureFactor,
    lockThresholdPct,
  };
}

const GEAR_MAX_SPEED_MS = [0, 26, 37.5, 49.5, 61.5, 72.5, 82.0, 91.0, 100.5];

export function computeGearAndRpm(speedMs: number): { gear: number; rpm: number } {
  if (speedMs < 1.2) return { gear: 1, rpm: 4200 };
  let gear = 1;
  for (let g = 1; g <= 8; g++) {
    gear = g;
    if (speedMs <= GEAR_MAX_SPEED_MS[g] * 0.96 || g === 8) break;
  }
  const prevTop = GEAR_MAX_SPEED_MS[gear - 1] * 0.68;
  const top = GEAR_MAX_SPEED_MS[gear];
  const frac = Math.max(0, Math.min(1, (speedMs - prevTop) / Math.max(1, top - prevTop)));
  const rpm = Math.round(6800 + frac * 5550);
  return { gear, rpm: Math.min(12600, Math.max(4200, rpm)) };
}

export interface PhysicsState {
  distanceMeters: number;
  speedMs: number;
  throttle: number; // 0..100
  brake: number; // 0..100
  gear: number;
  rpm: number;
  longitudinalG: number;
  lateralG: number;
  tireTempFL: number;
  tireTempFR: number;
  tireTempRL: number;
  tireTempRR: number;
  tireWear01: number;
  fuelKg: number;
  currentLap: number;
  currentLapTimeSec: number;
  lastLapTimeSec: number | null;
  bestLapTimeSec: number | null;
  sectorStartTimeSec: number;
  sectorTimes: [number | null, number | null, number | null];
  bestSectorTimes: [number | null, number | null, number | null];
  lastSector: 1 | 2 | 3;
  frontLockup: boolean;
  steerAngleRad: number;
}

export class RacePhysicsEngine {
  public state: PhysicsState;

  constructor(initialFuelKg = BASELINE_FUEL_KG) {
    this.state = this.createInitialState(initialFuelKg);
  }

  public createInitialState(fuelKg = BASELINE_FUEL_KG): PhysicsState {
    return {
      distanceMeters: 0,
      speedMs: 68, // rolling start onto main straight (~245 km/h)
      throttle: 100,
      brake: 0,
      gear: 6,
      rpm: 10400,
      longitudinalG: 0.4,
      lateralG: 0,
      tireTempFL: 88,
      tireTempFR: 88,
      tireTempRL: 87,
      tireTempRR: 87,
      tireWear01: 0,
      fuelKg,
      currentLap: 1,
      currentLapTimeSec: 0,
      lastLapTimeSec: null,
      bestLapTimeSec: null,
      sectorStartTimeSec: 0,
      sectorTimes: [null, null, null],
      bestSectorTimes: [null, null, null],
      lastSector: 1,
      frontLockup: false,
      steerAngleRad: 0,
    };
  }

  public reset(fuelKg = BASELINE_FUEL_KG): void {
    this.state = this.createInitialState(fuelKg);
  }

  public step(dt: number, setup: CarSetup, options?: { consumeResources?: boolean }): void {
    const consumeResources = options?.consumeResources ?? true;
    const s = this.state;
    const totalMassKg = DRY_CAR_MASS_KG + s.fuelKg;
    const g = 9.81;

    const avgTemp = (s.tireTempFL + s.tireTempFR + s.tireTempRL + s.tireTempRR) * 0.25;
    const aeroNow = computeAeroMetrics(setup, s.speedMs);
    const grip = computeGripBreakdown(setup, avgTemp, s.tireWear01, aeroNow.aeroBalanceFrontPct);
    const trackSample = sampleTrackAtDistance(s.distanceMeters);

    // Corner speed limit given analytical downforce + grip + mass
    const calcCornerSpeedLimit = (radius: number): number => {
      if (radius > 950) return 105;
      const denom = Math.max(
        totalMassKg / radius - 0.5 * grip.effectiveFrictionMu * AIR_DENSITY * aeroNow.cl,
        0.13 * (totalMassKg / radius)
      );
      return Math.min(102, Math.sqrt((grip.effectiveFrictionMu * totalMassKg * g) / denom));
    };

    // Braking capacity (Rule 6: brake balance too far forward causes front lockup & reduced deceleration)
    const lockExcess = Math.max(0, setup.brakeBalance - grip.lockThresholdPct);
    const lockSeverity = Math.min(1, lockExcess / 5.5);
    const baseMaxBrakeDecel = (grip.effectiveFrictionMu * 1.12 * (totalMassKg * g + aeroNow.downforceN * 0.85)) / totalMassKg;
    const effectiveMaxBrakeDecel = baseMaxBrakeDecel * (1 - lockSeverity * 0.28);

    // Look ahead up to 250m along the circuit for upcoming corners
    const currentCornerLimit = calcCornerSpeedLimit(trackSample.radius);
    let targetSpeed = currentCornerLimit;
    let needsBrake = false;
    let maxBrakeNeed = 0;

    for (let lookDist = 8; lookDist <= 250; lookDist += 10) {
      const ahead = sampleTrackAtDistance(s.distanceMeters + lookDist);
      const aheadLimit = calcCornerSpeedLimit(ahead.radius);
      // Max speed we can carry right now and still slow to aheadLimit in lookDist meters
      const entryAllowance = Math.sqrt(Math.max(100, aheadLimit * aheadLimit + 2 * effectiveMaxBrakeDecel * 0.88 * lookDist));
      if (entryAllowance < targetSpeed) {
        targetSpeed = entryAllowance;
      }
      if (s.speedMs > entryAllowance) {
        needsBrake = true;
        const need = (s.speedMs - entryAllowance) / Math.max(2, s.speedMs * 0.14);
        maxBrakeNeed = Math.max(maxBrakeNeed, need);
      }
    }

    // Throttle / Brake controller
    let throttle01 = 0;
    let brake01 = 0;
    if (needsBrake || s.speedMs > targetSpeed + 1.2) {
      brake01 = Math.min(1, Math.max(0.15, maxBrakeNeed));
      throttle01 = 0;
    } else {
      const margin = targetSpeed - s.speedMs;
      throttle01 = Math.min(1, Math.max(0.12, margin / 6.0));
      brake01 = 0;
    }

    // Rule 6: Front lockup occurs under moderate-to-heavy braking if brakeBalance exceeds threshold
    const frontLockup = brake01 > 0.35 && lockExcess > 0.2;

    // Longitudinal forces
    const maxEnginePowerW = 735000; // ~985 hp hybrid power unit
    const rawTractiveForce =
      throttle01 * Math.min(13500, maxEnginePowerW / Math.max(11, s.speedMs));
    // Rear traction limit on exit
    const rearNormalN = totalMassKg * g * 0.54 + aeroNow.rearDownforceN;
    const tractionLimitN = grip.effectiveFrictionMu * rearNormalN * 0.92;
    const driveForceN = Math.min(rawTractiveForce, tractionLimitN);

    // Rolling resistance slightly affected by tire pressure
    const rollingResistanceN = totalMassKg * g * (0.0135 + Math.max(0, 22 - setup.tirePressure) * 0.0006);
    const gradeForceN = totalMassKg * g * Math.sin(trackSample.pitch);
    const brakeForceN = brake01 * effectiveMaxBrakeDecel * totalMassKg;

    const netForceN = driveForceN - aeroNow.dragN - rollingResistanceN - gradeForceN - brakeForceN;
    const accelMs2 = netForceN / totalMassKg;

    const nextSpeedMs = Math.max(14, Math.min(102, s.speedMs + accelMs2 * dt));
    const avgStepSpeed = (s.speedMs + nextSpeedMs) * 0.5;
    const distDelta = avgStepSpeed * dt;

    // Lateral G & steer angle
    const lateralAccelMs2 = avgStepSpeed * avgStepSpeed * trackSample.curvature;
    const lateralG = lateralAccelMs2 / g;
    const longitudinalG = accelMs2 / g;
    const steerAngleRad = Math.max(-0.42, Math.min(0.42, trackSample.curvature * 3.6 * 2.2));

    // Tire Thermal Model (Rule 4 & 6)
    const spec = TIRE_COMPOUNDS[setup.tireCompound];
    const wetness = setup.trackWetness / 100;
    const ambientTrackTemp = 27 - wetness * 11;
    const latLoad = Math.abs(lateralG);
    const brakeLoad = brake01 * (1.2 + lockSeverity * 1.4);
    const pressureHeatGain = 1 + (setup.tirePressure - 21.5) * 0.035;
    const dryOnWetPenaltyHeat = spec.isWetWeather && wetness < 0.25 ? 1.55 : 1.0;

    // Left vs right heating from corner direction
    const rightLoadBoost = trackSample.curvature > 0 ? 1 + Math.min(0.45, latLoad * 0.14) : 1 - Math.min(0.2, latLoad * 0.06);
    const leftLoadBoost = trackSample.curvature < 0 ? 1 + Math.min(0.45, latLoad * 0.14) : 1 - Math.min(0.2, latLoad * 0.06);
    const frontBrakeHeat = brakeLoad * (setup.brakeBalance / 55) * (frontLockup ? 1.9 : 1.0);
    const rearDriveHeat = throttle01 * 0.55 + brakeLoad * ((100 - setup.brakeBalance) / 55);

    const heatFactor = spec.warmupRate * pressureHeatGain * dryOnWetPenaltyHeat;
    const coolRate = (0.042 + 0.00085 * avgStepSpeed) * (1 + wetness * 0.75);

    const updateTireTemp = (curr: number, loadInput: number): number => {
      const targetTemp = ambientTrackTemp + 38 + loadInput * 18 * heatFactor;
      const dT = (targetTemp - curr) * coolRate * 1.8 * dt + (frontLockup && loadInput > 1 ? lockSeverity * 4.5 * dt : 0);
      return Math.max(22, Math.min(142, curr + dT));
    };

    s.tireTempFL = updateTireTemp(s.tireTempFL, (latLoad * 0.85 * leftLoadBoost + frontBrakeHeat * 0.9 + avgStepSpeed * 0.012));
    s.tireTempFR = updateTireTemp(s.tireTempFR, (latLoad * 0.85 * rightLoadBoost + frontBrakeHeat * 0.9 + avgStepSpeed * 0.012));
    s.tireTempRL = updateTireTemp(s.tireTempRL, (latLoad * 0.75 * leftLoadBoost + rearDriveHeat * 0.85 + avgStepSpeed * 0.011));
    s.tireTempRR = updateTireTemp(s.tireTempRR, (latLoad * 0.75 * rightLoadBoost + rearDriveHeat * 0.85 + avgStepSpeed * 0.011));

    // Distance, sectors & laps
    const prevDist = s.distanceMeters;
    const rawNewDist = prevDist + distDelta;
    const lapLen = CIRCUIT_TRACK.lengthMeters;

    s.currentLapTimeSec += dt;

    if (rawNewDist >= lapLen) {
      // Completed Sector 3 & Lap!
      const s3Time = s.currentLapTimeSec - s.sectorStartTimeSec;
      s.sectorTimes[2] = s3Time;
      if (s.bestSectorTimes[2] === null || s3Time < s.bestSectorTimes[2]) {
        s.bestSectorTimes[2] = s3Time;
      }
      s.lastLapTimeSec = s.currentLapTimeSec;
      if (s.bestLapTimeSec === null || s.currentLapTimeSec < s.bestLapTimeSec) {
        s.bestLapTimeSec = s.currentLapTimeSec;
      }
      s.currentLap += 1;
      s.currentLapTimeSec = 0;
      s.sectorStartTimeSec = 0;
      s.lastSector = 1;
      s.distanceMeters = rawNewDist - lapLen;
    } else {
      s.distanceMeters = rawNewDist;
      const newSample = sampleTrackAtDistance(s.distanceMeters);
      if (newSample.sector !== s.lastSector) {
        const completedIdx = s.lastSector - 1;
        const sectorTime = s.currentLapTimeSec - s.sectorStartTimeSec;
        if (completedIdx >= 0 && completedIdx < 2) {
          s.sectorTimes[completedIdx] = sectorTime;
          if (s.bestSectorTimes[completedIdx] === null || sectorTime < s.bestSectorTimes[completedIdx]!) {
            s.bestSectorTimes[completedIdx] = sectorTime;
          }
          s.sectorStartTimeSec = s.currentLapTimeSec;
        }
        s.lastSector = newSample.sector;
      }
    }

    if (consumeResources) {
      const lapFraction = distDelta / lapLen;
      const wearMultiplier =
        (1 + Math.max(0, avgTemp - spec.optimalTempMax) * 0.015) *
        (frontLockup ? 1.45 : 1.0) *
        (spec.isWetWeather && wetness < 0.15 ? 1.65 : 1.0);
      s.tireWear01 = Math.min(1, s.tireWear01 + spec.wearRatePerLap * lapFraction * wearMultiplier);
      s.fuelKg = Math.max(2, s.fuelKg - FUEL_BURN_PER_LAP_KG * lapFraction);
    }

    const { gear, rpm } = computeGearAndRpm(nextSpeedMs);
    s.speedMs = nextSpeedMs;
    s.throttle = throttle01 * 100;
    s.brake = brake01 * 100;
    s.gear = gear;
    s.rpm = rpm;
    s.longitudinalG = longitudinalG;
    s.lateralG = lateralG;
    s.frontLockup = frontLockup;
    s.steerAngleRad = steerAngleRad;
  }

  public getSnapshot(setup: CarSetup, isPaused: boolean, simSpeedMultiplier: 1 | 2 | 4): TelemetrySnapshot {
    const s = this.state;
    const avgTemp = (s.tireTempFL + s.tireTempFR + s.tireTempRL + s.tireTempRR) * 0.25;
    const aero = computeAeroMetrics(setup, s.speedMs);
    const grip = computeGripBreakdown(setup, avgTemp, s.tireWear01, aero.aeroBalanceFrontPct);
    const trackSample = sampleTrackAtDistance(s.distanceMeters);

    return {
      speedKmh: s.speedMs * 3.6,
      speedMs: s.speedMs,
      rpm: s.rpm,
      gear: s.gear,
      throttle: s.throttle,
      brake: s.brake,
      longitudinalG: s.longitudinalG,
      lateralG: s.lateralG,
      tireTempFL: s.tireTempFL,
      tireTempFR: s.tireTempFR,
      tireTempRL: s.tireTempRL,
      tireTempRR: s.tireTempRR,
      tireTempAvg: avgTemp,
      tireWearPct: s.tireWear01 * 100,
      tireGripRemainingPct: Math.max(0, (1 - s.tireWear01) * 100),
      fuelKg: s.fuelKg,
      currentLap: s.currentLap,
      currentLapTimeSec: s.currentLapTimeSec,
      lastLapTimeSec: s.lastLapTimeSec,
      bestLapTimeSec: s.bestLapTimeSec,
      sectorTimes: [...s.sectorTimes] as [number | null, number | null, number | null],
      bestSectorTimes: [...s.bestSectorTimes] as [number | null, number | null, number | null],
      currentSector: trackSample.sector,
      trackProgress: trackSample.progress,
      frontLockup: s.frontLockup,
      downforceN: aero.downforceN,
      dragN: aero.dragN,
      effectiveGrip: grip.effectiveFrictionMu,
      steerAngleRad: s.steerAngleRad,
      isPaused,
      simSpeedMultiplier,
    };
  }
}

/**
 * Simulates one settled flying lap using the exact RacePhysicsEngine loop so setup predictions
 * match live circuit lap times and obey all 7 simulation rules consistently.
 */
export function simulateSingleLap(
  setup: CarSetup,
  fuelKg = BASELINE_FUEL_KG,
  initialWear01 = 0.05,
  overrideTempC?: number
): { lapTimeSec: number; topSpeedKmh: number; avgCornerSpeedKmh: number; endTempC: number } {
  const sim = new RacePhysicsEngine(fuelKg);
  const spec = TIRE_COMPOUNDS[setup.tireCompound];
  const startTemp =
    overrideTempC ?? (spec.optimalTempMin + spec.optimalTempMax) * 0.5 - (setup.trackWetness / 100) * 8;
  sim.state.tireTempFL = startTemp;
  sim.state.tireTempFR = startTemp;
  sim.state.tireTempRL = startTemp;
  sim.state.tireTempRR = startTemp;
  sim.state.tireWear01 = initialWear01;
  sim.state.speedMs = 74;

  // Warm-up half lap to settle speed at S/F line
  const dt = 0.05;
  for (let i = 0; i < 650; i++) {
    sim.step(dt, setup, { consumeResources: false });
  }
  const startLap = sim.state.currentLap;
  sim.state.currentLapTimeSec = 0;
  sim.state.distanceMeters = 0;

  let topSpeedMs = 0;
  let cornerSpeedSum = 0;
  let cornerSamples = 0;

  for (let i = 0; i < 3600; i++) {
    sim.step(dt, setup, { consumeResources: false });
    if (sim.state.speedMs > topSpeedMs) topSpeedMs = sim.state.speedMs;
    const sample = sampleTrackAtDistance(sim.state.distanceMeters);
    if (sample.radius < 180) {
      cornerSpeedSum += sim.state.speedMs;
      cornerSamples += 1;
    }
    if (sim.state.currentLap > startLap && sim.state.lastLapTimeSec !== null) {
      const avgTemp =
        (sim.state.tireTempFL + sim.state.tireTempFR + sim.state.tireTempRL + sim.state.tireTempRR) * 0.25;
      return {
        lapTimeSec: sim.state.lastLapTimeSec,
        topSpeedKmh: topSpeedMs * 3.6,
        avgCornerSpeedKmh: cornerSamples > 0 ? (cornerSpeedSum / cornerSamples) * 3.6 : 150,
        endTempC: avgTemp,
      };
    }
  }

  return {
    lapTimeSec: 82.0,
    topSpeedKmh: topSpeedMs * 3.6,
    avgCornerSpeedKmh: 140,
    endTempC: startTemp,
  };
}

let cachedBaselineLapTime: number | null = null;
export function getBaselineLapTimeSec(): number {
  if (cachedBaselineLapTime === null) {
    cachedBaselineLapTime = simulateSingleLap(BASELINE_SETUP, BASELINE_FUEL_KG, 0.05).lapTimeSec;
  }
  return cachedBaselineLapTime;
}

export function evaluateSetupPrediction(setup: CarSetup): SetupPrediction {
  const baselineLapTimeSec = getBaselineLapTimeSec();
  const simResult = simulateSingleLap(setup, BASELINE_FUEL_KG, 0.05);
  const aero = computeAeroMetrics(setup, 75);
  const grip = computeGripBreakdown(setup, simResult.endTempC, 0.05, aero.aeroBalanceFrontPct);
  const spec = TIRE_COMPOUNDS[setup.tireCompound];

  const lockExcess = setup.brakeBalance - grip.lockThresholdPct;
  const frontLockRisk: 'Low' | 'Moderate' | 'High' =
    lockExcess > 1.2 ? 'High' : lockExcess > -0.8 ? 'Moderate' : 'Low';

  let thermalBalanceNote = `In ${spec.optimalTempMin}–${spec.optimalTempMax}°C window (${simResult.endTempC.toFixed(0)}°C)`;
  if (simResult.endTempC < spec.optimalTempMin - 3) {
    thermalBalanceNote = `Running cold (${simResult.endTempC.toFixed(0)}°C vs ${spec.optimalTempMin}°C target)`;
  } else if (simResult.endTempC > spec.optimalTempMax + 3) {
    thermalBalanceNote = `Overheating (${simResult.endTempC.toFixed(0)}°C vs ${spec.optimalTempMax}°C max)`;
  }

  let compoundSuitabilityNote = `${spec.name} well matched to ${setup.trackWetness}% track wetness`;
  if (!spec.isWetWeather && setup.trackWetness >= 22) {
    compoundSuitabilityNote = `Slick tire losing severe grip in ${setup.trackWetness}% wetness — switch to Inter/Wet`;
  } else if (spec.id === 'intermediate' && setup.trackWetness < 15) {
    compoundSuitabilityNote = 'Intermediates overheating on dry asphalt — slicks are faster';
  } else if (spec.id === 'intermediate' && setup.trackWetness > 72) {
    compoundSuitabilityNote = 'Heavy rain exceeds Intermediate drainage — consider Full Wets';
  } else if (spec.id === 'wet' && setup.trackWetness < 45) {
    compoundSuitabilityNote = 'Full Wets too soft/hot for light dampness — Intermediates or slicks faster';
  }

  return {
    predictedLapTimeSec: simResult.lapTimeSec,
    baselineLapTimeSec,
    deltaSec: simResult.lapTimeSec - baselineLapTimeSec,
    topSpeedKmh: simResult.topSpeedKmh,
    avgCornerSpeedKmh: simResult.avgCornerSpeedKmh,
    aeroBalanceFrontPct: aero.aeroBalanceFrontPct,
    frontLockRisk,
    thermalBalanceNote,
    compoundSuitabilityNote,
  };
}

export function getWeatherAtLap(lap: number, totalLaps: number, weather: WeatherConfig): number {
  if (weather.scenarioId === 'dry') return 0;
  const startW = weather.startWetness;
  const peakW = weather.peakWetness;
  const endW = weather.endWetness;
  const rStart = Math.max(1, Math.min(totalLaps, weather.rainStartLap));
  const rPeak = Math.max(rStart, Math.min(totalLaps, weather.rainPeakLap));
  const rEnd = Math.max(rPeak, Math.min(totalLaps, weather.rainEndLap));

  if (lap <= rStart) return startW;
  if (lap <= rPeak) {
    const t = (lap - rStart) / Math.max(1, rPeak - rStart);
    return startW + (peakW - startW) * t;
  }
  if (lap <= rEnd) {
    const t = (lap - rPeak) / Math.max(1, rEnd - rPeak);
    return peakW + (endW - peakW) * t;
  }
  return endW;
}

/**
 * Evaluates a full race strategy using the unified physics coefficients, fuel burn, tire wear,
 * thermal grip, pit stop time losses, and lap-by-lap track wetness.
 */
export function evaluateRaceStrategy(
  plan: RaceStrategyPlan,
  totalLaps: number,
  baseSetup: CarSetup,
  weather: WeatherConfig
): StrategyEvaluation {
  // Reference baseline dry setup lap at baseline fuel
  const dryBaseSetup: CarSetup = { ...baseSetup, trackWetness: 0, tireCompound: 'medium' };
  const baseDryTime = simulateSingleLap(dryBaseSetup, BASELINE_FUEL_KG, 0).lapTimeSec;

  // Pre-compute lap time lookup for aero baseline vs current wings so aero settings influence race pace too
  const currentWingDry = simulateSingleLap({ ...baseSetup, trackWetness: 0, tireCompound: 'medium' }, BASELINE_FUEL_KG, 0).lapTimeSec;
  const wingPaceOffset = currentWingDry - baseDryTime;

  const laps: StrategyLapResult[] = [];
  let cumulativeTimeSec = 0;
  let tireWear01 = 0.02;
  let currentCompound: TireCompoundId = plan.stint1Compound;
  let tireTempC = (TIRE_COMPOUNDS[currentCompound].optimalTempMin + TIRE_COMPOUNDS[currentCompound].optimalTempMax) * 0.5;
  let pitLossTotalSec = 0;
  let slickInRainLaps = 0;
  let overWornLaps = 0;

  const startFuelKg = Math.min(110, totalLaps * FUEL_BURN_PER_LAP_KG + 2);

  for (let lap = 1; lap <= totalLaps; lap++) {
    let pittedThisLap = false;
    if (plan.stopCount >= 1 && lap === plan.pitLap1) {
      currentCompound = plan.stint2Compound;
      tireWear01 = 0;
      tireTempC = TIRE_COMPOUNDS[currentCompound].optimalTempMin - 10;
      cumulativeTimeSec += PIT_STOP_LOSS_SEC;
      pitLossTotalSec += PIT_STOP_LOSS_SEC;
      pittedThisLap = true;
    } else if (plan.stopCount >= 2 && lap === plan.pitLap2) {
      currentCompound = plan.stint3Compound;
      tireWear01 = 0;
      tireTempC = TIRE_COMPOUNDS[currentCompound].optimalTempMin - 10;
      cumulativeTimeSec += PIT_STOP_LOSS_SEC;
      pitLossTotalSec += PIT_STOP_LOSS_SEC;
      pittedThisLap = true;
    }

    const fuelKg = Math.max(2, startFuelKg - (lap - 1) * FUEL_BURN_PER_LAP_KG);
    const wetness = getWeatherAtLap(lap, totalLaps, weather);
    const lapSetup: CarSetup = {
      ...baseSetup,
      tireCompound: currentCompound,
      trackWetness: wetness,
    };

    const spec = TIRE_COMPOUNDS[currentCompound];
    const wet01 = wetness / 100;

    // Warm-up toward equilibrium operating temp each lap
    const targetTemp =
      spec.optimalTempMin +
      (spec.optimalTempMax - spec.optimalTempMin) * 0.55 -
      wet01 * 12 +
      (spec.isWetWeather && wet01 < 0.2 ? 22 : 0) +
      (baseSetup.tirePressure - 21.5) * 1.4;
    tireTempC += (targetTemp - tireTempC) * 0.65 * spec.warmupRate;

    const aero = computeAeroMetrics(lapSetup, 62);
    const grip = computeGripBreakdown(lapSetup, tireTempC, tireWear01, aero.aeroBalanceFrontPct);

    // Map effective grip & fuel weight directly onto Valmont lap time scale (~77s baseline)
    const mediumRefGrip = 1.72;
    const gripRatio = grip.effectiveFrictionMu / mediumRefGrip;
    // Every 1% grip difference shifts lap time by ~0.55s; heavy fuel costs ~0.032s/kg
    const gripTimeDelta = (1 - gripRatio) * 44.0;
    const fuelTimeDelta = (fuelKg - BASELINE_FUEL_KG) * 0.031;
    const lapTimeSec = Math.max(
      68,
      baseDryTime + wingPaceOffset + gripTimeDelta + fuelTimeDelta + (pittedThisLap ? 1.8 : 0)
    );

    if (!spec.isWetWeather && wetness > 35) slickInRainLaps++;
    if (tireWear01 > 0.78) overWornLaps++;

    cumulativeTimeSec += lapTimeSec;

    laps.push({
      lap,
      lapTimeSec,
      cumulativeTimeSec,
      compound: currentCompound,
      tireWearPct: Math.min(100, tireWear01 * 100),
      tireTempC,
      fuelKg,
      trackWetness: wetness,
      pittedThisLap,
    });

    // Advance wear for next lap
    const wearMult =
      (1 + (fuelKg / 100) * 0.08) *
      (spec.isWetWeather && wet01 < 0.15 ? 1.7 : 1.0);
    tireWear01 = Math.min(1, tireWear01 + spec.wearRatePerLap * wearMult);
  }

  let warning: string | null = null;
  if (slickInRainLaps > 0) {
    warning = `${slickInRainLaps} lap(s) on slicks in heavy rain`;
  } else if (overWornLaps > 0) {
    warning = `${overWornLaps} lap(s) past 78% tire wear cliff`;
  }

  return {
    planId: plan.id,
    totalTimeSec: cumulativeTimeSec,
    avgLapTimeSec: cumulativeTimeSec / totalLaps,
    pitLossTotalSec,
    warning,
    laps,
  };
}

/**
 * Searches valid 1-stop and 2-stop compound & pit-window combinations to find optimal strategies.
 */
export function optimizeRaceStrategies(
  totalLaps: number,
  baseSetup: CarSetup,
  weather: WeatherConfig
): OptimizerResult {
  const maxWet = Math.max(
    weather.startWetness,
    weather.peakWetness,
    weather.endWetness
  );
  const dryCompounds: TireCompoundId[] = ['soft', 'medium', 'hard'];
  const candidateCompounds: TireCompoundId[] =
    maxWet > 60
      ? ['soft', 'medium', 'intermediate', 'wet']
      : maxWet > 18
      ? ['soft', 'medium', 'hard', 'intermediate']
      : dryCompounds;

  let best1: { plan: RaceStrategyPlan; eval: StrategyEvaluation } | null = null;
  const minStint = Math.max(4, Math.floor(totalLaps * 0.2));

  // Search 1-stop windows
  const step1 = totalLaps > 35 ? 2 : 1;
  for (let p1 = minStint; p1 <= totalLaps - minStint; p1 += step1) {
    for (const c1 of candidateCompounds) {
      for (const c2 of candidateCompounds) {
        if (c1 === c2 && maxWet < 18) continue;
        const plan: RaceStrategyPlan = {
          id: 'opt-1stop',
          name: 'Optimal 1-Stop',
          color: '#22c55e',
          stopCount: 1,
          pitLap1: p1,
          pitLap2: Math.min(totalLaps - 2, p1 + 10),
          stint1Compound: c1,
          stint2Compound: c2,
          stint3Compound: c2,
        };
        const ev = evaluateRaceStrategy(plan, totalLaps, baseSetup, weather);
        if (!best1 || ev.totalTimeSec < best1.eval.totalTimeSec) {
          best1 = { plan, eval: ev };
        }
      }
    }
  }

  // Search 2-stop windows
  let best2: { plan: RaceStrategyPlan; eval: StrategyEvaluation } | null = null;
  const minStint2 = Math.max(4, Math.floor(totalLaps * 0.16));
  const step2 = totalLaps > 28 ? 3 : 2;
  for (let p1 = minStint2; p1 <= totalLaps - minStint2 * 2; p1 += step2) {
    for (let p2 = p1 + minStint2; p2 <= totalLaps - minStint2; p2 += step2) {
      for (const c1 of candidateCompounds) {
        for (const c2 of candidateCompounds) {
          for (const c3 of candidateCompounds) {
            const plan: RaceStrategyPlan = {
              id: 'opt-2stop',
              name: 'Optimal 2-Stop',
              color: '#3b82f6',
              stopCount: 2,
              pitLap1: p1,
              pitLap2: p2,
              stint1Compound: c1,
              stint2Compound: c2,
              stint3Compound: c3,
            };
            const ev = evaluateRaceStrategy(plan, totalLaps, baseSetup, weather);
            if (!best2 || ev.totalTimeSec < best2.eval.totalTimeSec) {
              best2 = { plan, eval: ev };
            }
          }
        }
      }
    }
  }

  const fallbackPlan: RaceStrategyPlan = {
    id: 'opt-fallback',
    name: 'Fallback 1-Stop',
    color: '#22c55e',
    stopCount: 1,
    pitLap1: Math.floor(totalLaps / 2),
    pitLap2: totalLaps - 3,
    stint1Compound: 'medium',
    stint2Compound: 'hard',
    stint3Compound: 'soft',
  };
  const final1 = best1 ?? {
    plan: fallbackPlan,
    eval: evaluateRaceStrategy(fallbackPlan, totalLaps, baseSetup, weather),
  };
  const final2 = best2 ?? {
    plan: { ...fallbackPlan, id: 'opt-2stop', stopCount: 2, pitLap1: Math.floor(totalLaps / 3), pitLap2: Math.floor((totalLaps * 2) / 3) },
    eval: evaluateRaceStrategy(fallbackPlan, totalLaps, baseSetup, weather),
  };

  const overallWinner = final1.eval.totalTimeSec <= final2.eval.totalTimeSec ? 'one-stop' : 'two-stop';
  const diff = Math.abs(final1.eval.totalTimeSec - final2.eval.totalTimeSec).toFixed(2);
  const explanation =
    overallWinner === 'one-stop'
      ? `The 1-stop (${TIRE_COMPOUNDS[final1.plan.stint1Compound].shortCode} → ${TIRE_COMPOUNDS[final1.plan.stint2Compound].shortCode} on lap ${final1.plan.pitLap1}) wins by ${diff}s because saving an extra ${PIT_STOP_LOSS_SEC}s pit stop outweighs fresher-tire pace.`
      : `The 2-stop (${TIRE_COMPOUNDS[final2.plan.stint1Compound].shortCode} → ${TIRE_COMPOUNDS[final2.plan.stint2Compound].shortCode} → ${TIRE_COMPOUNDS[final2.plan.stint3Compound].shortCode}, laps ${final2.plan.pitLap1} & ${final2.plan.pitLap2}) wins by ${diff}s by staying on peak-grip tires and matching weather transitions.`;

  return {
    bestOneStop: final1,
    bestTwoStop: final2,
    overallWinner,
    explanation,
  };
}

export function formatLapTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '--:--.---';
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs.toFixed(3)}`;
}

export function formatRaceTime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const rem = seconds - hrs * 3600;
  const mins = Math.floor(rem / 60);
  const secs = rem - mins * 60;
  if (hrs > 0) {
    return `${hrs}:${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs.toFixed(1)}`;
  }
  return `${mins}:${secs < 10 ? '0' : ''}${secs.toFixed(1)}`;
}

export function formatSectorTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '--.---';
  return seconds.toFixed(3);
}

export function getSetupEngineeringNotes(setup: CarSetup, prediction: SetupPrediction): string[] {
  const notes: string[] = [];
  const totalWing = (setup.frontWingAngle + setup.rearWingAngle) / 2;

  if (totalWing >= 32) {
    notes.push('High wing angle boosts cornering downforce and braking stability, at the cost of higher straight-line drag.');
  } else if (totalWing <= 17) {
    notes.push('Low-drag wing trim maximizes straight-line top speed, requiring earlier braking into tight corners.');
  } else {
    notes.push('Balanced wing levels trade steady cornering downforce against moderate aerodynamic drag.');
  }

  if (prediction.frontLockRisk === 'High') {
    notes.push(`Brake balance (${setup.brakeBalance}% front) is too far forward — heavy braking locks front tires and hurts stopping distance.`);
  } else if (setup.brakeBalance <= 52) {
    notes.push('Rearward brake balance protects front tires from locking, though extreme trail braking feels looser.');
  }

  if (setup.trackWetness >= 25 && !TIRE_COMPOUNDS[setup.tireCompound].isWetWeather) {
    notes.push('Slick tires lose massive grip on standing water — switch to Intermediate or Full Wet tires.');
  } else if (setup.trackWetness <= 10 && TIRE_COMPOUNDS[setup.tireCompound].isWetWeather) {
    notes.push('Treaded wet-weather tires overheat and wear quickly on dry asphalt.');
  }

  if (setup.suspensionStiffness >= 8 && setup.trackWetness >= 25) {
    notes.push('Stiff suspension reduces mechanical grip in wet corners; softening springs helps tire compliance.');
  } else if (setup.suspensionStiffness >= 8) {
    notes.push('Stiff suspension keeps the aerodynamic floor steady at high speeds for sharper turn-in.');
  } else if (setup.suspensionStiffness <= 3) {
    notes.push('Soft suspension maximizes mechanical traction over bumps and rain, slightly sacrificing high-speed aero poise.');
  }

  return notes.slice(0, 3);
}
