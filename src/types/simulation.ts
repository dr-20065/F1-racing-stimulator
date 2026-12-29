export type ViewMode = 'garage' | 'circuit' | 'wind-tunnel' | 'strategy';

export type TireCompoundId = 'soft' | 'medium' | 'hard' | 'intermediate' | 'wet';

export type CarPartId =
  | 'front-wing'
  | 'rear-wing'
  | 'floor'
  | 'sidepods'
  | 'suspension'
  | 'brakes'
  | 'tires';

export type CircuitCameraMode = 'chase' | 'onboard' | 'helicopter' | 'orbit';

export type WindTunnelCameraMode = 'side' | 'front-quarter' | 'top' | 'rear-wake' | 'orbit';

export type WindTunnelVisualMode = 'streamline' | 'smoke' | 'both';

export interface CarSetup {
  frontWingAngle: number; // degrees: 5 - 45
  rearWingAngle: number; // degrees: 5 - 45
  suspensionStiffness: number; // 1 - 10 (soft to stiff)
  brakeBalance: number; // % front: 50 - 66
  tirePressure: number; // PSI: 18.0 - 25.0
  trackWetness: number; // %: 0 - 100
  tireCompound: TireCompoundId;
}

export interface TireCompoundSpec {
  id: TireCompoundId;
  name: string;
  shortCode: string;
  color: string;
  ringColor: string;
  isWetWeather: boolean;
  baseGrip: number;
  wearRatePerLap: number;
  optimalTempMin: number;
  optimalTempMax: number;
  warmupRate: number;
  dryPenalty: number;
  wetGripFactor: number;
  description: string;
}

export interface AeroMetrics {
  cl: number; // downforce coefficient * area equivalent
  cd: number; // drag coefficient * area equivalent
  downforceN: number;
  dragN: number;
  frontDownforceN: number;
  rearDownforceN: number;
  aeroBalanceFrontPct: number;
  efficiencyRatio: number; // L/D
}

export interface TelemetrySnapshot {
  speedKmh: number;
  speedMs: number;
  rpm: number;
  gear: number; // 0 = N, 1..8
  throttle: number; // 0..100
  brake: number; // 0..100
  longitudinalG: number;
  lateralG: number;
  tireTempFL: number;
  tireTempFR: number;
  tireTempRL: number;
  tireTempRR: number;
  tireTempAvg: number;
  tireWearPct: number; // 0 = fresh, 100 = completely worn
  tireGripRemainingPct: number; // 100 = fresh
  fuelKg: number;
  currentLap: number;
  currentLapTimeSec: number;
  lastLapTimeSec: number | null;
  bestLapTimeSec: number | null;
  sectorTimes: [number | null, number | null, number | null];
  bestSectorTimes: [number | null, number | null, number | null];
  currentSector: 1 | 2 | 3;
  trackProgress: number; // 0..1
  frontLockup: boolean;
  downforceN: number;
  dragN: number;
  effectiveGrip: number;
  steerAngleRad: number;
  isPaused: boolean;
  simSpeedMultiplier: 1 | 2 | 4;
}

export interface TelemetryChartPoint {
  timeLabel: string;
  t: number;
  speedKmh: number;
  throttle: number;
  brake: number;
  tireTempAvg: number;
  tireTempFL: number;
  tireTempRL: number;
}

export interface SetupPrediction {
  predictedLapTimeSec: number;
  baselineLapTimeSec: number;
  deltaSec: number;
  topSpeedKmh: number;
  avgCornerSpeedKmh: number;
  aeroBalanceFrontPct: number;
  frontLockRisk: 'Low' | 'Moderate' | 'High';
  thermalBalanceNote: string;
  compoundSuitabilityNote: string;
}

export type WeatherScenarioId = 'dry' | 'mid-shower' | 'drying' | 'heavy-rain' | 'custom';

export interface WeatherConfig {
  scenarioId: WeatherScenarioId;
  startWetness: number; // 0..100
  peakWetness: number; // 0..100
  endWetness: number; // 0..100
  rainStartLap: number;
  rainPeakLap: number;
  rainEndLap: number;
}

export interface StintPlan {
  compound: TireCompoundId;
}

export interface RaceStrategyPlan {
  id: string;
  name: string;
  color: string;
  stopCount: 0 | 1 | 2;
  pitLap1: number;
  pitLap2: number;
  stint1Compound: TireCompoundId;
  stint2Compound: TireCompoundId;
  stint3Compound: TireCompoundId;
}

export interface StrategyLapResult {
  lap: number;
  lapTimeSec: number;
  cumulativeTimeSec: number;
  compound: TireCompoundId;
  tireWearPct: number;
  tireTempC: number;
  fuelKg: number;
  trackWetness: number;
  pittedThisLap: boolean;
}

export interface StrategyEvaluation {
  planId: string;
  totalTimeSec: number;
  avgLapTimeSec: number;
  pitLossTotalSec: number;
  warning: string | null;
  laps: StrategyLapResult[];
}

export interface OptimizerResult {
  bestOneStop: { plan: RaceStrategyPlan; eval: StrategyEvaluation };
  bestTwoStop: { plan: RaceStrategyPlan; eval: StrategyEvaluation };
  overallWinner: 'one-stop' | 'two-stop';
  explanation: string;
}
