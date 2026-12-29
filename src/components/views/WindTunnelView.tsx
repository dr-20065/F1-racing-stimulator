import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Wind, Camera, ArrowDown, ArrowRight, Eye } from 'lucide-react';
import {
  AeroMetrics,
  CarSetup,
  WindTunnelCameraMode,
  WindTunnelVisualMode,
} from '../../types/simulation';
import { computeAeroMetrics } from '../../sim/physicsModel';
import { RaceCar3D } from '../three/RaceCar3D';

interface WindTunnelViewProps {
  setup: CarSetup;
  windSpeedKmh: number;
  onChangeWindSpeed: (speed: number) => void;
  visualMode: WindTunnelVisualMode;
  onChangeVisualMode: (mode: WindTunnelVisualMode) => void;
  showForceArrows: boolean;
  onToggleForceArrows: () => void;
  cameraMode: WindTunnelCameraMode;
  onChangeCameraMode: (mode: WindTunnelCameraMode) => void;
}

const WIND_CAMERAS: Record<
  WindTunnelCameraMode,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  side: { pos: [5.4, 1.25, 0.0], target: [0, 0.45, 0] },
  'front-quarter': { pos: [3.9, 1.75, 4.1], target: [0, 0.45, 0.2] },
  top: { pos: [0.01, 6.2, 0.0], target: [0, 0.3, -0.2] },
  'rear-wake': { pos: [2.5, 1.45, -4.6], target: [0, 0.55, -0.5] },
  orbit: { pos: [4.2, 1.8, 3.6], target: [0, 0.45, 0] },
};

const WindCameraRig: React.FC<{
  cameraMode: WindTunnelCameraMode;
  controlsRef: React.MutableRefObject<any>;
}> = ({ cameraMode, controlsRef }) => {
  const { camera } = useThree();
  const animRef = useRef({ active: false, pos: new THREE.Vector3(), target: new THREE.Vector3() });

  useEffect(() => {
    const cfg = WIND_CAMERAS[cameraMode];
    animRef.current.pos.set(...cfg.pos);
    animRef.current.target.set(...cfg.target);
    animRef.current.active = true;
  }, [cameraMode]);

  useFrame((_, delta) => {
    if (!animRef.current.active) return;
    const t = Math.min(1, delta * 5.5);
    camera.position.lerp(animRef.current.pos, t);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(animRef.current.target, t);
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(animRef.current.pos) < 0.05) {
      animRef.current.active = false;
    }
  });

  return null;
};

interface ParticleSeed {
  x0: number;
  y0: number;
  zOffset: number;
  phase: number;
  rakeType: 'center' | 'wing' | 'sidepod' | 'wake';
}

function velocityToSpeedColor(speedRatio: number, target: THREE.Color): void {
  // speedRatio ~ 0.55 (slow stagnation, blue) -> 1.0 (freestream, cyan-green) -> 1.45 (accelerated, amber-red)
  const t = Math.max(0, Math.min(1, (speedRatio - 0.62) / 0.78));
  if (t < 0.35) {
    // Blue -> Cyan/Emerald
    const k = t / 0.35;
    target.setRGB(0.12 * (1 - k) + 0.08 * k, 0.45 * (1 - k) + 0.85 * k, 0.98 * (1 - k) + 0.62 * k);
  } else if (t < 0.7) {
    // Emerald -> Amber
    const k = (t - 0.35) / 0.35;
    target.setRGB(0.08 * (1 - k) + 0.98 * k, 0.85 * (1 - k) + 0.72 * k, 0.62 * (1 - k) + 0.12 * k);
  } else {
    // Amber -> Crimson Red
    const k = (t - 0.7) / 0.3;
    target.setRGB(0.98 * (1 - k) + 0.94 * k, 0.72 * (1 - k) + 0.15 * k, 0.12 * (1 - k) + 0.12 * k);
  }
}

const AirflowSimulation: React.FC<{
  setup: CarSetup;
  windSpeedKmh: number;
  visualMode: WindTunnelVisualMode;
}> = ({ setup, windSpeedKmh, visualMode }) => {
  const streamCount = 240;
  const smokeCount = 340;
  const streamRef = useRef<THREE.InstancedMesh>(null);
  const smokeRef = useRef<THREE.InstancedMesh>(null);
  const roadBeltRef = useRef<THREE.Group>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  const streamSeeds = useMemo<ParticleSeed[]>(() => {
    const arr: ParticleSeed[] = [];
    for (let i = 0; i < streamCount; i++) {
      const lane = i % 12;
      const xSpread = ((lane - 5.5) / 5.5) * 1.15;
      const tier = Math.floor(i / 12) % 5;
      const yBase = 0.14 + tier * 0.24;
      const rakeType: ParticleSeed['rakeType'] =
        Math.abs(xSpread) < 0.28 ? 'center' : Math.abs(xSpread) < 0.68 ? 'sidepod' : 'wing';
      arr.push({
        x0: xSpread,
        y0: yBase,
        zOffset: (i / streamCount) * 9.6,
        phase: Math.random() * Math.PI * 2,
        rakeType,
      });
    }
    return arr;
  }, []);

  const smokeSeeds = useMemo<ParticleSeed[]>(() => {
    const arr: ParticleSeed[] = [];
    for (let i = 0; i < smokeCount; i++) {
      const xRake = (Math.random() - 0.5) * 1.75;
      const yRake = 0.12 + Math.random() * 1.12;
      arr.push({
        x0: xRake,
        y0: yRake,
        zOffset: Math.random() * 9.6,
        phase: Math.random() * Math.PI * 2,
        rakeType: Math.abs(xRake) < 0.25 ? 'center' : 'wake',
      });
    }
    return arr;
  }, []);

  const showStream = visualMode === 'streamline' || visualMode === 'both';
  const showSmoke = visualMode === 'smoke' || visualMode === 'both';

  useFrame((state, delta) => {
    const speedMs = windSpeedKmh / 3.6;
    const visualBaseRate = Math.max(1.8, speedMs * 0.14);
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.elapsedTime;
    const wf = (setup.frontWingAngle - 5) / 40;
    const wr = (setup.rearWingAngle - 5) / 40;

    // Move rolling road belt stripes backward
    if (roadBeltRef.current) {
      roadBeltRef.current.children.forEach((child, idx) => {
        const baseZ = ((idx * 1.1 - elapsed * visualBaseRate * 1.35) % 12 + 12) % 12 - 6;
        child.position.z = baseZ;
      });
    }

    const evaluateFlow = (seed: ParticleSeed, zPos: number) => {
      let x = seed.x0;
      let y = seed.y0;
      let pitch = 0;
      let yaw = 0;
      let localSpeedRatio = 1.0;

      // Front wing stagnation & upwash (Z ~ +2.8 to +2.2)
      if (zPos < 3.1 && zPos > 1.7 && seed.y0 < 0.55) {
        const proximity = Math.exp(-Math.pow((zPos - 2.45) / 0.55, 2));
        y += proximity * (0.14 + wf * 0.18);
        pitch = -proximity * (0.18 + wf * 0.25);
        // High pressure stagnation slightly ahead of wing, suction underneath
        localSpeedRatio = zPos > 2.55 ? 0.68 : 1.24 + wf * 0.16;
      }

      // Nose & Halo climb (centerline Z ~ +1.7 to -0.3)
      if (zPos < 1.8 && zPos > -0.8 && Math.abs(seed.x0) < 0.42 && seed.y0 < 0.95) {
        const climb = Math.exp(-Math.pow((zPos - 0.35) / 0.95, 2));
        y = Math.max(y, seed.y0 + climb * 0.38);
        pitch = -climb * 0.2;
        localSpeedRatio = 1.15 + climb * 0.22;
      }

      // Sidepod outwash/undercut acceleration (Z ~ +0.8 to -1.5)
      if (zPos < 1.0 && zPos > -1.6 && Math.abs(seed.x0) >= 0.3 && Math.abs(seed.x0) < 0.85) {
        const podPass = Math.exp(-Math.pow((zPos + 0.3) / 0.9, 2));
        const signX = seed.x0 >= 0 ? 1 : -1;
        x += signX * podPass * 0.16;
        yaw = signX * podPass * 0.18;
        localSpeedRatio = 1.18 + podPass * 0.24;
      }

      // Rear wing upwash & wake vortex (Z ~ -1.6 to -4.8)
      if (zPos < -1.5) {
        const behind = Math.min(1, (-1.5 - zPos) / 2.8);
        if (seed.y0 > 0.38 && Math.abs(seed.x0) < 0.72) {
          y += behind * (0.2 + wr * 0.38);
          pitch = -(0.16 + wr * 0.28) * (1 - behind * 0.5);
          localSpeedRatio = zPos > -2.1 ? 0.72 : 0.84 + Math.sin(elapsed * 8 + seed.phase) * 0.12;
        }
        // Wake turbulence swirl behind car
        const swirl = (0.06 + wr * 0.14) * behind;
        x += Math.sin(elapsed * 6 + seed.phase + zPos * 1.4) * swirl;
        y += Math.cos(elapsed * 5.5 + seed.phase + zPos * 1.4) * swirl * 0.7;
      }

      // Scale local velocity intensity slightly by overall wind speed relative to 200 km/h
      const speedColorFactor = localSpeedRatio * (0.8 + (windSpeedKmh / 350) * 0.42);
      return { x, y: Math.max(0.05, y), pitch, yaw, speedColorFactor };
    };

    if (streamRef.current && showStream) {
      for (let i = 0; i < streamCount; i++) {
        const seed = streamSeeds[i];
        seed.zOffset = (seed.zOffset + dt * visualBaseRate) % 9.6;
        const z = 4.6 - seed.zOffset; // flows +Z -> -Z
        const f = evaluateFlow(seed, z);

        dummy.position.set(f.x, f.y, z);
        dummy.rotation.set(f.pitch, f.yaw, 0);
        const streakLen = 0.28 + (windSpeedKmh / 350) * 0.46;
        dummy.scale.set(0.018, 0.018, streakLen);
        dummy.updateMatrix();
        streamRef.current.setMatrixAt(i, dummy.matrix);

        velocityToSpeedColor(f.speedColorFactor, tmpColor);
        streamRef.current.setColorAt(i, tmpColor);
      }
      streamRef.current.instanceMatrix.needsUpdate = true;
      if (streamRef.current.instanceColor) streamRef.current.instanceColor.needsUpdate = true;
    }

    if (smokeRef.current && showSmoke) {
      for (let i = 0; i < smokeCount; i++) {
        const seed = smokeSeeds[i];
        seed.zOffset = (seed.zOffset + dt * visualBaseRate * 0.85) % 9.6;
        const z = 4.6 - seed.zOffset;
        const f = evaluateFlow(seed, z);

        const puffGrow = z < -1.8 ? 1 + Math.min(1.6, (-1.8 - z) * 0.45) : 0.85;
        const size = 0.075 * puffGrow;
        dummy.position.set(f.x, f.y, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(size, size, size);
        dummy.updateMatrix();
        smokeRef.current.setMatrixAt(i, dummy.matrix);

        velocityToSpeedColor(f.speedColorFactor, tmpColor);
        smokeRef.current.setColorAt(i, tmpColor);
      }
      smokeRef.current.instanceMatrix.needsUpdate = true;
      if (smokeRef.current.instanceColor) smokeRef.current.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Rolling Road Belt Lines */}
      <group ref={roadBeltRef}>
        {Array.from({ length: 12 }).map((_, idx) => (
          <mesh key={idx} position={[0, 0.004, idx - 6]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.2, 0.08]} />
            <meshBasicMaterial color="#334155" transparent opacity={0.45} />
          </mesh>
        ))}
      </group>

      {showStream && (
        <instancedMesh ref={streamRef} args={[undefined, undefined, streamCount]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial transparent opacity={0.88} toneMapped={false} />
        </instancedMesh>
      )}

      {showSmoke && (
        <instancedMesh ref={smokeRef} args={[undefined, undefined, smokeCount]}>
          <sphereGeometry args={[1, 8, 8]} />
          <meshBasicMaterial transparent opacity={0.34} depthWrite={false} toneMapped={false} />
        </instancedMesh>
      )}
    </group>
  );
};

const AeroForceArrows: React.FC<{ aero: AeroMetrics; visible: boolean }> = ({ aero, visible }) => {
  if (!visible) return null;

  // Map N to clean visual arrow lengths (scales quadratically with speed!)
  const frontLen = Math.min(2.4, Math.max(0.25, aero.frontDownforceN / 6500));
  const rearLen = Math.min(2.6, Math.max(0.25, aero.rearDownforceN / 6500));
  const dragLen = Math.min(2.8, Math.max(0.25, aero.dragN / 3800));

  const renderDownArrow = (x: number, z: number, len: number, color: string) => (
    <group position={[x, 1.3 + len, z]}>
      <mesh position={[0, -len * 0.5, 0]}>
        <cylinderGeometry args={[0.04, 0.04, len, 12]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2} />
      </mesh>
      <mesh position={[0, -len - 0.14, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.11, 0.28, 14]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} />
      </mesh>
    </group>
  );

  return (
    <group>
      {/* Front Downforce */}
      {renderDownArrow(0, 1.85, frontLen, '#38bdf8')}
      {/* Rear Downforce */}
      {renderDownArrow(0, -1.85, rearLen, '#22d3ee')}
      {/* Drag Force pointing backward (-Z) */}
      <group position={[0, 0.85, -2.35]}>
        <mesh position={[0, 0, -dragLen * 0.5]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.045, 0.045, dragLen, 12]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.3} />
        </mesh>
        <mesh position={[0, 0, -dragLen - 0.14]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.12, 0.28, 14]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.5} />
        </mesh>
      </group>
    </group>
  );
};

export const WindTunnelView: React.FC<WindTunnelViewProps> = ({
  setup,
  windSpeedKmh,
  onChangeWindSpeed,
  visualMode,
  onChangeVisualMode,
  showForceArrows,
  onToggleForceArrows,
  cameraMode,
  onChangeCameraMode,
}) => {
  const controlsRef = useRef<any>(null);
  const wheelSpinRef = useRef(0);

  const aero = useMemo(
    () => computeAeroMetrics(setup, windSpeedKmh / 3.6),
    [setup, windSpeedKmh]
  );

  // Rolling road spins wheels in sync with wind speed
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      wheelSpinRef.current += ((windSpeedKmh / 3.6) * dt) / 0.36;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [windSpeedKmh]);

  const cameraModes: { id: WindTunnelCameraMode; label: string }[] = [
    { id: 'side', label: 'Side' },
    { id: 'front-quarter', label: '3/4 Front' },
    { id: 'top', label: 'Top' },
    { id: 'rear-wake', label: 'Wake' },
    { id: 'orbit', label: 'Orbit' },
  ];

  return (
    <div className="relative h-full w-full overflow-hidden rounded-lg bg-[#090c12]">
      <Canvas shadows dpr={[1, 2]} camera={{ position: [5.4, 1.25, 0], fov: 44 }}>
        <color attach="background" args={['#090c12']} />
        <fog attach="fog" args={['#090c12', 11, 25]} />

        <ambientLight intensity={0.48} />
        <directionalLight position={[0, 7, 2]} intensity={2.1} color="#e2e8f0" castShadow />
        <pointLight position={[3, 2, 3]} intensity={1.1} color="#38bdf8" distance={12} />
        <pointLight position={[-3, 2, -3]} intensity={1.0} color="#ef4444" distance={12} />

        {/* Wind Tunnel Floor & Structural Ribs */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[18, 22]} />
          <meshStandardMaterial color="#111620" metalness={0.4} roughness={0.55} />
        </mesh>
        {[-4.2, -1.4, 1.4, 4.2].map((z, idx) => (
          <group key={idx} position={[0, 0, z]}>
            <mesh position={[-3.4, 1.8, 0]}>
              <boxGeometry args={[0.1, 3.6, 0.14]} />
              <meshStandardMaterial color="#1e2533" />
            </mesh>
            <mesh position={[3.4, 1.8, 0]}>
              <boxGeometry args={[0.1, 3.6, 0.14]} />
              <meshStandardMaterial color="#1e2533" />
            </mesh>
            <mesh position={[0, 3.55, 0]}>
              <boxGeometry args={[6.9, 0.1, 0.14]} />
              <meshStandardMaterial color="#1e2533" />
            </mesh>
            {/* Overhead Tunnel LED Strip */}
            <mesh position={[0, 3.48, 0]}>
              <boxGeometry args={[2.8, 0.04, 0.08]} />
              <meshStandardMaterial color="#f8fafc" emissive="#bae6fd" emissiveIntensity={1.6} />
            </mesh>
          </group>
        ))}

        <RaceCar3D setup={setup} wheelSpinRef={wheelSpinRef} />
        <AirflowSimulation setup={setup} windSpeedKmh={windSpeedKmh} visualMode={visualMode} />
        <AeroForceArrows aero={aero} visible={showForceArrows} />

        <WindCameraRig cameraMode={cameraMode} controlsRef={controlsRef} />
        <OrbitControls
          ref={controlsRef}
          makeDefault
          enablePan={false}
          minDistance={2.2}
          maxDistance={9.5}
          maxPolarAngle={Math.PI / 2 - 0.04}
        />
      </Canvas>

      {/* Top Overlay Controls */}
      <div className="pointer-events-none absolute left-3 right-3 top-3 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-white/10 bg-[#10131a]/88 px-3 py-1.5 backdrop-blur-md">
          <Wind className="h-3.5 w-3.5 text-sky-400" />
          <span className="font-display text-xs font-semibold tracking-wider text-white">
            WIND TUNNEL // CFD FLOW LAB
          </span>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {/* Streamline / Smoke Mode */}
          <div className="flex overflow-hidden rounded border border-white/15 bg-[#12161f]/90">
            {(['streamline', 'smoke', 'both'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => onChangeVisualMode(mode)}
                className={`px-2 py-1 text-[11px] font-medium capitalize transition ${
                  visualMode === mode ? 'bg-red-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {/* Force Arrows Toggle */}
          <button
            onClick={onToggleForceArrows}
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition ${
              showForceArrows
                ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                : 'border-white/15 bg-[#12161f]/90 text-slate-400 hover:text-white'
            }`}
          >
            <Eye className="h-3 w-3" />
            Arrows
          </button>

          {/* Camera Angles */}
          <div className="flex items-center overflow-hidden rounded border border-white/15 bg-[#12161f]/90">
            <span className="px-1.5 text-slate-400">
              <Camera className="h-3.5 w-3.5" />
            </span>
            {cameraModes.map((m) => (
              <button
                key={m.id}
                onClick={() => onChangeCameraMode(m.id)}
                className={`px-2 py-1 text-[11px] font-medium transition ${
                  cameraMode === m.id ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Controls & Aero Metrics */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-end justify-between gap-2.5">
        {/* Wind Speed Slider & Speed Legend */}
        <div className="pointer-events-auto w-full max-w-xs rounded-lg border border-white/10 bg-[#0d1017]/92 p-3 backdrop-blur-md">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">Tunnel Wind Speed</span>
            <span className="font-mono-num text-sm font-bold text-sky-400">{windSpeedKmh} km/h</span>
          </div>
          <input
            type="range"
            className="apex-slider"
            min={50}
            max={350}
            step={5}
            value={windSpeedKmh}
            onChange={(e) => onChangeWindSpeed(parseInt(e.target.value, 10))}
          />
          <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
            <span>Slow / High P</span>
            <div className="mx-2 h-1.5 flex-1 rounded-full bg-gradient-to-r from-sky-500 via-emerald-400 to-red-500" />
            <span>Fast / Suction</span>
          </div>
          <p className="mt-1.5 text-[10px] text-slate-400">
            Rule 2: Forces scale with <span className="font-semibold text-slate-200">v²</span> — doubling speed quadruples downforce &amp; drag.
          </p>
        </div>

        {/* Live Aero Readouts */}
        <div className="pointer-events-auto grid grid-cols-2 gap-2 rounded-lg border border-white/10 bg-[#0d1017]/92 p-3 backdrop-blur-md sm:grid-cols-4">
          <div>
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-sky-400">
              <ArrowDown className="h-3 w-3" /> Downforce
            </div>
            <div className="font-mono-num text-base font-bold text-white">
              {Math.round(aero.downforceN).toLocaleString()} N
            </div>
            <div className="font-mono-num text-[10px] text-slate-400">
              ~{Math.round(aero.downforceN / 9.81).toLocaleString()} kgf
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-red-400">
              <ArrowRight className="h-3 w-3" /> Drag
            </div>
            <div className="font-mono-num text-base font-bold text-white">
              {Math.round(aero.dragN).toLocaleString()} N
            </div>
            <div className="font-mono-num text-[10px] text-slate-400">
              Cd·A {aero.cd.toFixed(2)}
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Aero Balance</div>
            <div className="font-mono-num text-base font-bold text-white">
              {aero.aeroBalanceFrontPct.toFixed(1)}% <span className="text-xs font-normal text-slate-400">F</span>
            </div>
            <div className="font-mono-num text-[10px] text-slate-400">
              {(100 - aero.aeroBalanceFrontPct).toFixed(1)}% Rear
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Efficiency (L/D)</div>
            <div className="font-mono-num text-base font-bold text-emerald-400">
              {aero.efficiencyRatio.toFixed(2)}
            </div>
            <div className="font-mono-num text-[10px] text-slate-400">
              Cl·A {aero.cl.toFixed(2)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
