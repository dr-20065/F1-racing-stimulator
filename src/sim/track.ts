import * as THREE from 'three';

export interface TrackSample {
  index: number;
  s: number; // distance along track in meters
  progress: number; // 0..1
  x: number;
  y: number;
  z: number;
  tx: number; // unit tangent x
  ty: number;
  tz: number;
  nx: number; // unit right normal in XZ plane
  nz: number;
  yaw: number; // atan2(tx, tz) for vehicle orientation
  pitch: number;
  curvature: number; // signed 1/R in XZ
  absCurvature: number;
  radius: number; // clamped turn radius in meters
  sector: 1 | 2 | 3;
}

// Fictional 4.35 km Grand Prix test track: Valmont International Circuit
// Designed with a long main straight, heavy braking Turn 1 hairpin, climbing high-speed esses,
// back straight, technical stadium complex, and sweeping final corner.
const TRACK_CONTROL_POINTS: [number, number, number][] = [
  [-420, 0, 260],
  [-140, 0, 260],
  [160, 0.5, 260],
  [410, 1.5, 255],
  [515, 2.5, 220],
  [535, 3.5, 135],
  [465, 4.5, 70],
  [335, 6.5, 35],
  [235, 9.5, -25],
  [275, 12.0, -135],
  [395, 11.0, -195],
  [415, 9.0, -295],
  [265, 7.0, -340],
  [55, 5.0, -315],
  [-185, 3.5, -300],
  [-345, 2.5, -305],
  [-420, 2.5, -220],
  [-355, 3.0, -130],
  [-470, 2.0, -65],
  [-520, 1.0, 35],
  [-445, 0.5, 115],
  [-505, 0.2, 185],
  [-485, 0.0, 242],
];

export const TRACK_WIDTH = 13.5; // meters
export const TRACK_SAMPLE_COUNT = 1200;

export interface CircuitTrackData {
  name: string;
  curve: THREE.CatmullRomCurve3;
  lengthMeters: number;
  samples: TrackSample[];
  sectorSplitProgress: [number, number]; // S1 end, S2 end
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

function buildCircuitTrack(): CircuitTrackData {
  const vectors = TRACK_CONTROL_POINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(vectors, true, 'catmullrom', 0.45);
  const lengthMeters = curve.getLength();

  const rawPoints: THREE.Vector3[] = [];
  for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
    const u = i / TRACK_SAMPLE_COUNT;
    rawPoints.push(curve.getPointAt(u));
  }

  const samples: TrackSample[] = [];
  const stepDist = lengthMeters / TRACK_SAMPLE_COUNT;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
    const prev = rawPoints[(i - 1 + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT];
    const curr = rawPoints[i];
    const next = rawPoints[(i + 1) % TRACK_SAMPLE_COUNT];

    const tangent = new THREE.Vector3().subVectors(next, prev).normalize();
    // Right-hand lateral normal in XZ plane
    const lenXZ = Math.hypot(tangent.x, tangent.z) || 1;
    const txXZ = tangent.x / lenXZ;
    const tzXZ = tangent.z / lenXZ;
    const nx = -tzXZ;
    const nz = txXZ;

    // Signed curvature from Menger/circumcircle in XZ over wider window for smoothness
    const prevW = rawPoints[(i - 4 + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT];
    const nextW = rawPoints[(i + 4) % TRACK_SAMPLE_COUNT];
    const v1x = curr.x - prevW.x;
    const v1z = curr.z - prevW.z;
    const v2x = nextW.x - curr.x;
    const v2z = nextW.z - curr.z;
    const cross = v1x * v2z - v1z * v2x;
    const d1 = Math.hypot(v1x, v1z);
    const d2 = Math.hypot(v2x, v2z);
    const d3 = Math.hypot(nextW.x - prevW.x, nextW.z - prevW.z);
    const denom = Math.max(d1 * d2 * d3, 1e-4);
    const curvature = (2 * cross) / denom;
    const absCurvature = Math.abs(curvature);
    const radius = Math.min(2000, 1 / Math.max(absCurvature, 0.0005));

    const progress = i / TRACK_SAMPLE_COUNT;
    const sector: 1 | 2 | 3 = progress < 0.34 ? 1 : progress < 0.68 ? 2 : 3;

    minX = Math.min(minX, curr.x);
    maxX = Math.max(maxX, curr.x);
    minZ = Math.min(minZ, curr.z);
    maxZ = Math.max(maxZ, curr.z);

    samples.push({
      index: i,
      s: i * stepDist,
      progress,
      x: curr.x,
      y: curr.y,
      z: curr.z,
      tx: tangent.x,
      ty: tangent.y,
      tz: tangent.z,
      nx,
      nz,
      yaw: Math.atan2(tangent.x, tangent.z),
      pitch: Math.asin(Math.max(-0.5, Math.min(0.5, tangent.y))),
      curvature,
      absCurvature,
      radius,
      sector,
    });
  }

  return {
    name: 'Valmont International Circuit',
    curve,
    lengthMeters,
    samples,
    sectorSplitProgress: [0.34, 0.68],
    bounds: { minX, maxX, minZ, maxZ },
  };
}

export const CIRCUIT_TRACK: CircuitTrackData = buildCircuitTrack();

export function sampleTrackAtDistance(distanceMeters: number): TrackSample {
  const len = CIRCUIT_TRACK.lengthMeters;
  const wrapped = ((distanceMeters % len) + len) % len;
  const floatIdx = (wrapped / len) * TRACK_SAMPLE_COUNT;
  const i0 = Math.floor(floatIdx) % TRACK_SAMPLE_COUNT;
  const i1 = (i0 + 1) % TRACK_SAMPLE_COUNT;
  const alpha = floatIdx - Math.floor(floatIdx);

  const a = CIRCUIT_TRACK.samples[i0];
  const b = CIRCUIT_TRACK.samples[i1];

  // Shortest angle interpolation for yaw
  let dYaw = b.yaw - a.yaw;
  while (dYaw > Math.PI) dYaw -= Math.PI * 2;
  while (dYaw < -Math.PI) dYaw += Math.PI * 2;

  return {
    index: i0,
    s: wrapped,
    progress: wrapped / len,
    x: a.x + (b.x - a.x) * alpha,
    y: a.y + (b.y - a.y) * alpha,
    z: a.z + (b.z - a.z) * alpha,
    tx: a.tx + (b.tx - a.tx) * alpha,
    ty: a.ty + (b.ty - a.ty) * alpha,
    tz: a.tz + (b.tz - a.tz) * alpha,
    nx: a.nx + (b.nx - a.nx) * alpha,
    nz: a.nz + (b.nz - a.nz) * alpha,
    yaw: a.yaw + dYaw * alpha,
    pitch: a.pitch + (b.pitch - a.pitch) * alpha,
    curvature: a.curvature + (b.curvature - a.curvature) * alpha,
    absCurvature: a.absCurvature + (b.absCurvature - a.absCurvature) * alpha,
    radius: a.radius + (b.radius - a.radius) * alpha,
    sector: a.sector,
  };
}
