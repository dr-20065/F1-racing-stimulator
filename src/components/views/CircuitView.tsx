import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Camera, Pause, Play, RotateCcw, Gauge } from 'lucide-react';
import {
  CarSetup,
  CircuitCameraMode,
  TelemetrySnapshot,
} from '../../types/simulation';
import { CIRCUIT_TRACK, sampleTrackAtDistance, TRACK_WIDTH } from '../../sim/track';
import { RacePhysicsEngine } from '../../sim/physicsModel';
import { RaceCar3D } from '../three/RaceCar3D';

interface CircuitViewProps {
  setup: CarSetup;
  physicsRef: React.MutableRefObject<RacePhysicsEngine>;
  telemetry: TelemetrySnapshot;
  cameraMode: CircuitCameraMode;
  onChangeCameraMode: (mode: CircuitCameraMode) => void;
  isPaused: boolean;
  onTogglePause: () => void;
  onRestart: () => void;
  simSpeed: 1 | 2 | 4;
  onChangeSimSpeed: (speed: 1 | 2 | 4) => void;
}

const CircuitEnvironment: React.FC<{ wetness: number }> = ({ wetness }) => {
  const { roadGeo, leftKerbGeo, rightKerbGeo, centerLineGeo } = useMemo(() => {
    const samples = CIRCUIT_TRACK.samples;
    const n = samples.length;
    const halfW = TRACK_WIDTH * 0.5;
    const kerbW = 0.85;

    const roadPositions: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];

    const lKerbPos: number[] = [];
    const lKerbCols: number[] = [];
    const lKerbIdx: number[] = [];

    const rKerbPos: number[] = [];
    const rKerbCols: number[] = [];
    const rKerbIdx: number[] = [];

    const linePos: number[] = [];
    const lineIdx: number[] = [];

    for (let i = 0; i <= n; i++) {
      const s = samples[i % n];
      const lx = s.x - s.nx * halfW;
      const lz = s.z - s.nz * halfW;
      const rx = s.x + s.nx * halfW;
      const rz = s.z + s.nz * halfW;

      roadPositions.push(lx, s.y + 0.02, lz, rx, s.y + 0.02, rz);
      roadUvs.push(0, i * 0.2, 1, i * 0.2);

      // Left & Right Kerb strips
      const isRed = Math.floor(i / 3) % 2 === 0;
      const colR = isRed ? 0.88 : 0.94;
      const colG = isRed ? 0.08 : 0.94;
      const colB = isRed ? 0.08 : 0.96;

      lKerbPos.push(
        lx - s.nx * kerbW,
        s.y + 0.03,
        lz - s.nz * kerbW,
        lx,
        s.y + 0.03,
        lz
      );
      lKerbCols.push(colR, colG, colB, colR, colG, colB);

      rKerbPos.push(
        rx,
        s.y + 0.03,
        rz,
        rx + s.nx * kerbW,
        s.y + 0.03,
        rz + s.nz * kerbW
      );
      rKerbCols.push(colR, colG, colB, colR, colG, colB);

      // Subtle racing line / center markings
      linePos.push(
        s.x - s.nx * 0.14,
        s.y + 0.035,
        s.z - s.nz * 0.14,
        s.x + s.nx * 0.14,
        s.y + 0.035,
        s.z + s.nz * 0.14
      );

      if (i < n) {
        const base = i * 2;
        roadIndices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        lKerbIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        rKerbIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        lineIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }

    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    rGeo.setIndex(roadIndices);
    rGeo.computeVertexNormals();

    const lkGeo = new THREE.BufferGeometry();
    lkGeo.setAttribute('position', new THREE.Float32BufferAttribute(lKerbPos, 3));
    lkGeo.setAttribute('color', new THREE.Float32BufferAttribute(lKerbCols, 3));
    lkGeo.setIndex(lKerbIdx);
    lkGeo.computeVertexNormals();

    const rkGeo = new THREE.BufferGeometry();
    rkGeo.setAttribute('position', new THREE.Float32BufferAttribute(rKerbPos, 3));
    rkGeo.setAttribute('color', new THREE.Float32BufferAttribute(rKerbCols, 3));
    rkGeo.setIndex(rKerbIdx);
    rkGeo.computeVertexNormals();

    const lnGeo = new THREE.BufferGeometry();
    lnGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
    lnGeo.setIndex(lineIdx);
    lnGeo.computeVertexNormals();

    return { roadGeo: rGeo, leftKerbGeo: lkGeo, rightKerbGeo: rkGeo, centerLineGeo: lnGeo };
  }, []);

  const wet01 = wetness / 100;
  const roadColor = useMemo(() => {
    const dry = new THREE.Color('#232730');
    const wet = new THREE.Color('#10141b');
    return dry.lerp(wet, wet01);
  }, [wet01]);

  const startSample = CIRCUIT_TRACK.samples[0];

  // Scenic trackside floodlight towers & grandstands around the circuit
  const landmarks = useMemo(() => {
    const items: { x: number; y: number; z: number; yaw: number; type: 'tower' | 'stand' }[] = [];
    for (let i = 0; i < CIRCUIT_TRACK.samples.length; i += 65) {
      const s = CIRCUIT_TRACK.samples[i];
      const offset = i % 130 === 0 ? 18 : -18;
      items.push({
        x: s.x + s.nx * offset,
        y: s.y,
        z: s.z + s.nz * offset,
        yaw: s.yaw,
        type: i % 195 === 0 ? 'stand' : 'tower',
      });
    }
    return items;
  }, []);

  return (
    <group>
      {/* Ground Terrain */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.4, 0]} receiveShadow>
        <planeGeometry args={[2400, 2400]} />
        <meshStandardMaterial color="#12181f" roughness={0.95} />
      </mesh>

      {/* Road Surface */}
      <mesh geometry={roadGeo} receiveShadow>
        <meshStandardMaterial
          color={roadColor}
          roughness={0.82 - wet01 * 0.62}
          metalness={0.1 + wet01 * 0.45}
        />
      </mesh>

      {/* Kerbs */}
      <mesh geometry={leftKerbGeo}>
        <meshStandardMaterial vertexColors roughness={0.7} />
      </mesh>
      <mesh geometry={rightKerbGeo}>
        <meshStandardMaterial vertexColors roughness={0.7} />
      </mesh>

      {/* Subtle rubbered centerline */}
      <mesh geometry={centerLineGeo}>
        <meshStandardMaterial color="#181b22" transparent opacity={0.45} roughness={0.9} />
      </mesh>

      {/* Start / Finish Gantry */}
      <group
        position={[startSample.x, startSample.y, startSample.z]}
        rotation={[0, startSample.yaw, 0]}
      >
        <mesh position={[-TRACK_WIDTH * 0.56, 3.2, 0]}>
          <boxGeometry args={[0.45, 6.4, 0.45]} />
          <meshStandardMaterial color="#1e2430" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[TRACK_WIDTH * 0.56, 3.2, 0]}>
          <boxGeometry args={[0.45, 6.4, 0.45]} />
          <meshStandardMaterial color="#1e2430" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 6.1, 0]}>
          <boxGeometry args={[TRACK_WIDTH * 1.25, 1.05, 0.6]} />
          <meshStandardMaterial color="#11141b" metalness={0.5} roughness={0.3} />
        </mesh>
        <mesh position={[0, 6.1, 0.32]}>
          <boxGeometry args={[TRACK_WIDTH * 1.1, 0.25, 0.04]} />
          <meshStandardMaterial color="#e10600" emissive="#e10600" emissiveIntensity={1.1} />
        </mesh>
        {/* Checkered Start Line Strip */}
        <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[TRACK_WIDTH, 1.1]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
        </mesh>
      </group>

      {/* Landmarks */}
      {landmarks.map((lm, idx) =>
        lm.type === 'stand' ? (
          <group key={idx} position={[lm.x, lm.y, lm.z]} rotation={[0, lm.yaw, 0]}>
            <mesh position={[0, 2.5, 0]}>
              <boxGeometry args={[6, 5, 28]} />
              <meshStandardMaterial color="#1a212e" roughness={0.7} />
            </mesh>
            <mesh position={[0, 5.2, 0]}>
              <boxGeometry args={[7, 0.4, 29]} />
              <meshStandardMaterial color="#e10600" roughness={0.5} />
            </mesh>
          </group>
        ) : (
          <group key={idx} position={[lm.x, lm.y, lm.z]}>
            <mesh position={[0, 5, 0]}>
              <cylinderGeometry args={[0.15, 0.22, 10, 8]} />
              <meshStandardMaterial color="#334155" metalness={0.7} />
            </mesh>
            <mesh position={[0, 10.1, 0]}>
              <boxGeometry args={[1.4, 0.4, 0.4]} />
              <meshStandardMaterial color="#f8fafc" emissive="#fef3c7" emissiveIntensity={1.5} />
            </mesh>
          </group>
        )
      )}
    </group>
  );
};

const RainOverlayParticles: React.FC<{
  wetness: number;
  carPosRef: React.MutableRefObject<THREE.Vector3>;
}> = ({ wetness, carPosRef }) => {
  const count = 350;
  const pointsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 40;
      arr[i * 3 + 1] = Math.random() * 14;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 40;
    }
    return arr;
  }, []);

  useFrame((_, delta) => {
    if (!pointsRef.current || wetness < 18) return;
    const posAttr = pointsRef.current.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const fallSpeed = 24 + (wetness / 100) * 18;
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] -= fallSpeed * delta;
      if (arr[i * 3 + 1] < 0) {
        arr[i * 3] = (Math.random() - 0.5) * 40;
        arr[i * 3 + 1] = 14;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 40;
      }
    }
    posAttr.needsUpdate = true;
    pointsRef.current.position.copy(carPosRef.current);
  });

  if (wetness < 18) return null;

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={positions} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial
        color="#93c5fd"
        size={0.16}
        transparent
        opacity={Math.min(0.65, wetness / 130)}
      />
    </points>
  );
};

const CircuitDriverScene: React.FC<{
  setup: CarSetup;
  physicsRef: React.MutableRefObject<RacePhysicsEngine>;
  cameraMode: CircuitCameraMode;
}> = ({ setup, physicsRef, cameraMode }) => {
  const carGroupRef = useRef<THREE.Group>(null);
  const carPosRef = useRef(new THREE.Vector3());
  const wheelSpinRef = useRef(0);
  const steerAngleRef = useRef(0);
  const brakeIntensityRef = useRef(0);
  const frontLockupRef = useRef(false);
  const orbitRef = useRef<any>(null);

  const smoothCamPos = useRef(new THREE.Vector3(-420, 4, 248));
  const smoothLookTarget = useRef(new THREE.Vector3(-410, 1, 260));
  const { camera } = useThree();

  useEffect(() => {
    const sample = sampleTrackAtDistance(physicsRef.current.state.distanceMeters);
    carPosRef.current.set(sample.x, sample.y, sample.z);
    smoothCamPos.current.set(
      sample.x - sample.tx * 9,
      sample.y + 3.2,
      sample.z - sample.tz * 9
    );
    smoothLookTarget.current.set(sample.x, sample.y + 0.8, sample.z);
  }, [cameraMode, physicsRef]);

  useFrame((_, delta) => {
    const s = physicsRef.current.state;
    const sample = sampleTrackAtDistance(s.distanceMeters);

    carPosRef.current.set(sample.x, sample.y, sample.z);

    if (carGroupRef.current) {
      carGroupRef.current.position.set(sample.x, sample.y, sample.z);
      carGroupRef.current.rotation.set(-sample.pitch, sample.yaw, 0, 'YXZ');
    }

    wheelSpinRef.current += (s.speedMs * Math.min(delta, 0.05)) / 0.36;
    steerAngleRef.current = s.steerAngleRad;
    brakeIntensityRef.current = s.brake / 100;
    frontLockupRef.current = s.frontLockup;

    if (cameraMode === 'orbit') {
      if (orbitRef.current) {
        orbitRef.current.target.lerp(
          new THREE.Vector3(sample.x, sample.y + 0.5, sample.z),
          Math.min(1, delta * 8)
        );
        orbitRef.current.update();
      }
      return;
    }

    const desiredPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();

    if (cameraMode === 'chase') {
      desiredPos.set(
        sample.x - sample.tx * 8.4 + sample.nx * (s.steerAngleRad * -1.4),
        sample.y + 2.85,
        sample.z - sample.tz * 8.4 + sample.nz * (s.steerAngleRad * -1.4)
      );
      desiredTarget.set(sample.x + sample.tx * 6, sample.y + 0.85, sample.z + sample.tz * 6);
    } else if (cameraMode === 'onboard') {
      // Halo T-Cam view looking forward over cockpit and front tires
      desiredPos.set(
        sample.x - sample.tx * 0.28,
        sample.y + 1.18,
        sample.z - sample.tz * 0.28
      );
      desiredTarget.set(sample.x + sample.tx * 24, sample.y + 0.55, sample.z + sample.tz * 24);
    } else if (cameraMode === 'helicopter') {
      desiredPos.set(sample.x - sample.tx * 22 + 24, sample.y + 24, sample.z - sample.tz * 22 + 18);
      desiredTarget.set(sample.x + sample.tx * 8, sample.y + 0.5, sample.z + sample.tz * 8);
    }

    const lerpRate = cameraMode === 'onboard' ? 1 : Math.min(1, delta * 7.5);
    smoothCamPos.current.lerp(desiredPos, lerpRate);
    smoothLookTarget.current.lerp(desiredTarget, lerpRate);
    camera.position.copy(smoothCamPos.current);
    camera.lookAt(smoothLookTarget.current);
  });

  return (
    <>
      <color attach="background" args={[setup.trackWetness > 25 ? '#0e131b' : '#0b0e14']} />
      <fog
        attach="fog"
        args={[setup.trackWetness > 25 ? '#0e131b' : '#0b0e14', 90, setup.trackWetness > 40 ? 340 : 620]}
      />
      <ambientLight intensity={setup.trackWetness > 40 ? 0.55 : 0.72} />
      <directionalLight
        position={[180, 260, 120]}
        intensity={setup.trackWetness > 40 ? 1.3 : 1.9}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <hemisphereLight args={['#94a3b8', '#0f172a', 0.45]} />

      <CircuitEnvironment wetness={setup.trackWetness} />
      <RainOverlayParticles wetness={setup.trackWetness} carPosRef={carPosRef} />

      <group ref={carGroupRef}>
        <RaceCar3D
          setup={setup}
          wheelSpinRef={wheelSpinRef}
          steerAngleRef={steerAngleRef}
          brakeIntensityRef={brakeIntensityRef}
          frontLockupRef={frontLockupRef}
          showSmokeOnLock
        />
      </group>

      {cameraMode === 'orbit' && (
        <OrbitControls
          ref={orbitRef}
          makeDefault
          minDistance={4}
          maxDistance={65}
          maxPolarAngle={Math.PI / 2 - 0.05}
        />
      )}
    </>
  );
};

const TrackMiniMap: React.FC<{ progress: number }> = ({ progress }) => {
  const { pathD, dotPos } = useMemo(() => {
    const { minX, maxX, minZ, maxZ } = CIRCUIT_TRACK.bounds;
    const pad = 45;
    const w = maxX - minX + pad * 2;
    const h = maxZ - minZ + pad * 2;
    const scale = 128 / Math.max(w, h);
    const offsetX = (140 - (maxX - minX) * scale) * 0.5;
    const offsetY = (104 - (maxZ - minZ) * scale) * 0.5;

    const toSvg = (x: number, z: number): [number, number] => [
      offsetX + (x - minX) * scale,
      offsetY + (z - minZ) * scale,
    ];

    const pts: string[] = [];
    for (let i = 0; i < CIRCUIT_TRACK.samples.length; i += 8) {
      const s = CIRCUIT_TRACK.samples[i];
      const [sx, sy] = toSvg(s.x, s.z);
      pts.push(`${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`);
    }
    pts.push('Z');

    const currentSample = sampleTrackAtDistance(progress * CIRCUIT_TRACK.lengthMeters);
    const [dx, dy] = toSvg(currentSample.x, currentSample.z);

    return { pathD: pts.join(' '), dotPos: [dx, dy] as [number, number] };
  }, [progress]);

  return (
    <div className="rounded-lg border border-white/10 bg-[#0d1017]/88 p-2 backdrop-blur-md">
      <div className="mb-1 flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400">
        <span>VALMONT GP</span>
        <span className="font-mono-num text-slate-300">4.35 KM</span>
      </div>
      <svg width={140} height={104} className="overflow-visible">
        <path d={pathD} fill="none" stroke="#334155" strokeWidth={5} strokeLinejoin="round" />
        <path d={pathD} fill="none" stroke="#cbd5e1" strokeWidth={1.6} strokeLinejoin="round" />
        <circle cx={dotPos[0]} cy={dotPos[1]} r={4.5} fill="#ff2a1f" stroke="#ffffff" strokeWidth={1.5} />
      </svg>
    </div>
  );
};

export const CircuitView: React.FC<CircuitViewProps> = ({
  setup,
  physicsRef,
  telemetry,
  cameraMode,
  onChangeCameraMode,
  isPaused,
  onTogglePause,
  onRestart,
  simSpeed,
  onChangeSimSpeed,
}) => {
  const cameraModes: { id: CircuitCameraMode; label: string }[] = [
    { id: 'chase', label: 'Chase' },
    { id: 'onboard', label: 'Onboard' },
    { id: 'helicopter', label: 'Heli' },
    { id: 'orbit', label: 'Orbit' },
  ];

  return (
    <div className="relative h-full w-full overflow-hidden rounded-lg bg-[#0b0e14]">
      <Canvas shadows dpr={[1, 1.75]} camera={{ fov: 56, near: 0.2, far: 1600 }}>
        <CircuitDriverScene setup={setup} physicsRef={physicsRef} cameraMode={cameraMode} />
      </Canvas>

      {/* Top Controls Bar */}
      <div className="pointer-events-none absolute left-3 right-3 top-3 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-white/10 bg-[#10131a]/88 px-3 py-1.5 backdrop-blur-md">
          <Gauge className="h-3.5 w-3.5 text-red-500" />
          <span className="font-display text-xs font-semibold tracking-wider text-white">
            CIRCUIT // LIVE TELEMETRY RUN
          </span>
          {telemetry.frontLockup && (
            <span className="animate-pulse rounded bg-red-600/90 px-1.5 py-0.5 text-[10px] font-bold text-white">
              FRONT LOCKUP
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {/* Play/Pause & Restart */}
          <button
            onClick={onTogglePause}
            className="flex items-center gap-1 rounded border border-white/15 bg-[#12161f]/90 px-2.5 py-1 text-xs font-medium text-white transition hover:border-red-500/60"
          >
            {isPaused ? <Play className="h-3.5 w-3.5 text-emerald-400" /> : <Pause className="h-3.5 w-3.5 text-amber-400" />}
            {isPaused ? 'Resume' : 'Pause'}
          </button>
          <button
            onClick={onRestart}
            className="flex items-center gap-1 rounded border border-white/15 bg-[#12161f]/90 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-red-500/60 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restart
          </button>

          {/* 1x, 2x, 4x Simulation Speed */}
          <div className="flex overflow-hidden rounded border border-white/15 bg-[#12161f]/90">
            {([1, 2, 4] as const).map((spd) => (
              <button
                key={spd}
                onClick={() => onChangeSimSpeed(spd)}
                className={`px-2 py-1 text-xs font-semibold transition ${
                  simSpeed === spd ? 'bg-red-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          {/* Camera Modes */}
          <div className="flex items-center overflow-hidden rounded border border-white/15 bg-[#12161f]/90">
            <span className="px-2 text-slate-400">
              <Camera className="h-3.5 w-3.5" />
            </span>
            {cameraModes.map((m) => (
              <button
                key={m.id}
                onClick={() => onChangeCameraMode(m.id)}
                className={`px-2 py-1 text-xs font-medium transition ${
                  cameraMode === m.id ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Left Speed/Gear Floating Strip */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-3 rounded-lg border border-white/10 bg-[#0d1017]/88 px-3.5 py-2 backdrop-blur-md">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Speed</div>
          <div className="font-mono-num text-xl font-bold text-white">
            {Math.round(telemetry.speedKmh)} <span className="text-xs font-normal text-slate-400">km/h</span>
          </div>
        </div>
        <div className="h-7 w-px bg-white/10" />
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Gear</div>
          <div className="font-mono-num text-xl font-bold text-red-500">{telemetry.gear}</div>
        </div>
        <div className="h-7 w-px bg-white/10" />
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Sector</div>
          <div className="font-mono-num text-sm font-semibold text-slate-200">S{telemetry.currentSector}</div>
        </div>
      </div>

      {/* Bottom Right Minimap */}
      <div className="pointer-events-none absolute bottom-3 right-3">
        <TrackMiniMap progress={telemetry.trackProgress} />
      </div>
    </div>
  );
};
