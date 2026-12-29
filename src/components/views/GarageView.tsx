import React, { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Wrench, MousePointerClick, Sparkles, X } from 'lucide-react';
import { CarPartId, CarSetup } from '../../types/simulation';
import { CAR_PARTS_INFO } from '../../sim/carParts';
import { RaceCar3D } from '../three/RaceCar3D';

interface GarageViewProps {
  setup: CarSetup;
  selectedPart: CarPartId | null;
  onSelectPart: (part: CarPartId | null) => void;
}

const PART_CAMERA_TARGETS: Record<CarPartId, { pos: [number, number, number]; target: [number, number, number] }> = {
  'front-wing': { pos: [2.4, 1.15, 4.1], target: [0, 0.25, 2.4] },
  'rear-wing': { pos: [-2.6, 1.55, -3.7], target: [0, 0.72, -1.9] },
  floor: { pos: [3.2, 0.85, 0.4], target: [0, 0.15, -0.3] },
  sidepods: { pos: [2.8, 1.35, 1.1], target: [0.3, 0.35, -0.2] },
  suspension: { pos: [2.4, 0.95, 2.3], target: [0.55, 0.35, 1.75] },
  brakes: { pos: [2.1, 0.68, 2.1], target: [0.82, 0.36, 1.82] },
  tires: { pos: [-2.6, 0.9, 2.4], target: [-0.75, 0.36, 1.7] },
};

const GarageCameraRig: React.FC<{
  selectedPart: CarPartId | null;
  controlsRef: React.MutableRefObject<any>;
}> = ({ selectedPart, controlsRef }) => {
  const { camera } = useThree();
  const animRef = useRef<{
    active: boolean;
    goalPos: THREE.Vector3;
    goalTarget: THREE.Vector3;
  }>({
    active: false,
    goalPos: new THREE.Vector3(4.3, 1.9, 4.4),
    goalTarget: new THREE.Vector3(0, 0.42, 0.2),
  });

  useEffect(() => {
    if (selectedPart) {
      const cfg = PART_CAMERA_TARGETS[selectedPart];
      animRef.current.goalPos.set(...cfg.pos);
      animRef.current.goalTarget.set(...cfg.target);
      animRef.current.active = true;
    } else {
      animRef.current.goalPos.set(4.3, 1.9, 4.4);
      animRef.current.goalTarget.set(0, 0.42, 0.2);
      animRef.current.active = true;
    }
  }, [selectedPart]);

  useFrame((_, delta) => {
    if (!animRef.current.active) return;
    const t = Math.min(1, delta * 4.5);
    camera.position.lerp(animRef.current.goalPos, t);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(animRef.current.goalTarget, t);
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(animRef.current.goalPos) < 0.04) {
      animRef.current.active = false;
    }
  });

  return null;
};

const PART_LIST: { id: CarPartId; label: string }[] = [
  { id: 'front-wing', label: 'Front Wing' },
  { id: 'rear-wing', label: 'Rear Wing' },
  { id: 'floor', label: 'Floor' },
  { id: 'sidepods', label: 'Sidepods' },
  { id: 'suspension', label: 'Suspension' },
  { id: 'brakes', label: 'Brakes' },
  { id: 'tires', label: 'Tires' },
];

export const GarageView: React.FC<GarageViewProps> = ({ setup, selectedPart, onSelectPart }) => {
  const controlsRef = useRef<any>(null);
  const info = selectedPart ? CAR_PARTS_INFO[selectedPart] : null;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-lg bg-[#0d1016]">
      <Canvas shadows dpr={[1, 2]} camera={{ position: [4.3, 1.9, 4.4], fov: 42 }}>
        <color attach="background" args={['#0d1016']} />
        <fog attach="fog" args={['#0d1016', 12, 26]} />

        <ambientLight intensity={0.55} />
        <spotLight position={[5, 8, 5]} angle={0.45} penumbra={0.6} intensity={2.6} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-6, 4, -5]} intensity={1.15} color="#93c5fd" />
        <pointLight position={[0, 3.2, -3.2]} intensity={1.2} color="#ef4444" distance={9} />

        {/* Turntable Platform */}
        <mesh position={[0, -0.025, 0]} receiveShadow>
          <cylinderGeometry args={[3.4, 3.5, 0.05, 64]} />
          <meshStandardMaterial color="#151923" metalness={0.55} roughness={0.42} />
        </mesh>
        <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[3.32, 3.39, 64]} />
          <meshBasicMaterial color="#e10600" transparent opacity={0.75} />
        </mesh>

        <Grid
          position={[0, -0.04, 0]}
          args={[24, 24]}
          cellSize={0.6}
          cellThickness={0.6}
          cellColor="#1e2533"
          sectionSize={3}
          sectionThickness={1}
          sectionColor="#2d3648"
          fadeDistance={16}
        />

        <ContactShadows position={[0, 0.003, 0]} opacity={0.65} scale={9} blur={1.9} far={2.5} />

        <RaceCar3D
          setup={setup}
          interactive
          selectedPart={selectedPart}
          onSelectPart={(p) => onSelectPart(p)}
        />

        <GarageCameraRig selectedPart={selectedPart} controlsRef={controlsRef} />
        <OrbitControls
          ref={controlsRef}
          makeDefault
          enablePan={false}
          minDistance={2.2}
          maxDistance={8.5}
          maxPolarAngle={Math.PI / 2 - 0.04}
          minPolarAngle={0.18}
        />
      </Canvas>

      {/* Top Overlay: Bay Label & Clickable Part Chips */}
      <div className="pointer-events-none absolute left-3 right-3 top-3 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-white/10 bg-[#10131a]/85 px-3 py-1.5 backdrop-blur-md">
          <Wrench className="h-3.5 w-3.5 text-red-500" />
          <span className="font-display text-xs font-semibold tracking-wider text-white">
            GARAGE // VALKYRIE VX-26 CHASSIS INSPECTION
          </span>
          <span className="hidden items-center gap-1 rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-300 sm:inline-flex">
            <MousePointerClick className="h-3 w-3 text-amber-400" />
            Click car parts or drag to rotate
          </span>
        </div>

        <div className="pointer-events-auto flex flex-wrap gap-1">
          {PART_LIST.map((p) => {
            const active = selectedPart === p.id;
            return (
              <button
                key={p.id}
                onClick={() => onSelectPart(active ? null : p.id)}
                className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'bg-red-600 text-white shadow-[0_0_12px_rgba(225,6,0,0.5)]'
                    : 'border border-white/10 bg-[#12161f]/85 text-slate-300 hover:border-red-500/50 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Overlay: Plain-English Part Explanation Card */}
      {info ? (
        <div className="absolute bottom-3 left-3 right-3 max-w-xl rounded-lg border border-red-500/35 bg-[#10131a]/92 p-3.5 shadow-2xl backdrop-blur-md">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-2 w-2 rounded-full bg-red-500" />
                <h3 className="font-display text-sm font-bold uppercase tracking-wide text-white">
                  {info.name}
                </h3>
              </div>
              <p className="mt-0.5 text-xs font-medium text-red-400">{info.roleSummary}</p>
            </div>
            <button
              onClick={() => onSelectPart(null)}
              aria-label="Close part explanation"
              className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-slate-200">{info.plainEnglish}</p>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-400">Setup controls:</span>
              {info.controlledBy.map((ctrl) => (
                <span
                  key={ctrl}
                  className="rounded bg-white/10 px-1.5 py-0.5 font-medium text-slate-100"
                >
                  {ctrl}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-1 text-amber-300">
              <Sparkles className="h-3 w-3 shrink-0" />
              <span>{info.engineeringTip}</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-md border border-white/10 bg-[#10131a]/80 px-3 py-2 text-xs text-slate-300 backdrop-blur-sm">
          Click the <span className="font-semibold text-white">front wing, rear wing, floor, sidepods, suspension, brakes, or tires</span> to inspect how each component works.
        </div>
      )}
    </div>
  );
};
