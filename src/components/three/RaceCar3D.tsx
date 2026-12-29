import React, { useMemo, useRef, useState } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CarPartId, CarSetup } from '../../types/simulation';
import { TIRE_COMPOUNDS } from '../../sim/physicsModel';

interface RaceCar3DProps {
  setup: CarSetup;
  interactive?: boolean;
  selectedPart?: CarPartId | null;
  onSelectPart?: (part: CarPartId) => void;
  wheelSpinRef?: React.MutableRefObject<number>;
  steerAngleRef?: React.MutableRefObject<number>;
  brakeIntensityRef?: React.MutableRefObject<number>;
  frontLockupRef?: React.MutableRefObject<boolean>;
  showSmokeOnLock?: boolean;
}

export const RaceCar3D: React.FC<RaceCar3DProps> = ({
  setup,
  interactive = false,
  selectedPart = null,
  onSelectPart,
  wheelSpinRef,
  steerAngleRef,
  brakeIntensityRef,
  frontLockupRef,
  showSmokeOnLock = false,
}) => {
  const [hoveredPart, setHoveredPart] = useState<CarPartId | null>(null);

  const flSteerRef = useRef<THREE.Group>(null);
  const frSteerRef = useRef<THREE.Group>(null);
  const flSpinRef = useRef<THREE.Group>(null);
  const frSpinRef = useRef<THREE.Group>(null);
  const rlSpinRef = useRef<THREE.Group>(null);
  const rrSpinRef = useRef<THREE.Group>(null);
  const brakeMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const rearLightMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const lockSmokeRef = useRef<THREE.Group>(null);

  const compoundSpec = TIRE_COMPOUNDS[setup.tireCompound];
  const frontFlapPitch = -((setup.frontWingAngle - 5) / 40) * 0.32 - 0.08;
  const rearFlapPitch = -((setup.rearWingAngle - 5) / 40) * 0.42 - 0.14;

  // Custom nosecone / monocoque geometry via ExtrudeGeometry for sleek sculpted profile
  const { noseGeo, sidepodGeo, haloGeo, sharkFinGeo } = useMemo(() => {
    // Nose & Monocoque side profile extruded cleanly, then we shape with clean tapered sections
    const noseShape = new THREE.Shape();
    noseShape.moveTo(-0.35, 0.14);
    noseShape.lineTo(1.05, 0.16);
    noseShape.lineTo(2.65, 0.13);
    noseShape.quadraticCurveTo(2.82, 0.16, 2.78, 0.22);
    noseShape.lineTo(1.45, 0.46);
    noseShape.lineTo(0.85, 0.56);
    noseShape.lineTo(0.25, 0.56);
    noseShape.lineTo(0.15, 0.46);
    noseShape.lineTo(-0.35, 0.54);
    noseShape.closePath();

    const nGeo = new THREE.ExtrudeGeometry(noseShape, {
      depth: 0.44,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.04,
      bevelSegments: 3,
    });
    // Center width along X and align extrusion length along Z (+Z forward)
    nGeo.translate(0, 0, -0.22);
    nGeo.rotateY(-Math.PI / 2);

    // Sidepod sculpted profile
    const podShape = new THREE.Shape();
    podShape.moveTo(-1.28, 0.1);
    podShape.lineTo(0.55, 0.16);
    podShape.quadraticCurveTo(0.68, 0.38, 0.52, 0.52);
    podShape.lineTo(-0.25, 0.5);
    podShape.quadraticCurveTo(-0.9, 0.34, -1.28, 0.2);
    podShape.closePath();

    const pGeo = new THREE.ExtrudeGeometry(podShape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 3,
    });
    pGeo.translate(0, 0, -0.14);
    pGeo.rotateY(-Math.PI / 2);

    // Halo arch curve
    const haloCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.22, 0.56, -0.15),
      new THREE.Vector3(-0.21, 0.75, 0.25),
      new THREE.Vector3(0, 0.77, 0.72),
      new THREE.Vector3(0.21, 0.75, 0.25),
      new THREE.Vector3(0.22, 0.56, -0.15),
    ]);
    const hGeo = new THREE.TubeGeometry(haloCurve, 24, 0.028, 8, false);

    // Dorsal shark fin
    const finShape = new THREE.Shape();
    finShape.moveTo(-0.25, 0.68);
    finShape.lineTo(-0.25, 0.98);
    finShape.lineTo(-1.45, 0.76);
    finShape.lineTo(-1.62, 0.52);
    finShape.lineTo(-0.25, 0.52);
    finShape.closePath();
    const fGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.024,
      bevelEnabled: false,
    });
    fGeo.translate(0, 0, -0.012);
    fGeo.rotateY(-Math.PI / 2);

    return { noseGeo: nGeo, sidepodGeo: pGeo, haloGeo: hGeo, sharkFinGeo: fGeo };
  }, []);

  const getPartHighlight = (part: CarPartId): string => {
    if (!interactive) return '#000000';
    if (selectedPart === part) return '#e10600';
    if (hoveredPart === part) return '#f59e0b';
    return '#000000';
  };

  const getPartEmissiveIntensity = (part: CarPartId): number => {
    if (!interactive) return 0;
    if (selectedPart === part) return 0.48;
    if (hoveredPart === part) return 0.32;
    return 0;
  };

  const bindPartEvents = (part: CarPartId) =>
    interactive
      ? {
          onClick: (e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            onSelectPart?.(part);
          },
          onPointerOver: (e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            setHoveredPart(part);
            document.body.style.cursor = 'pointer';
          },
          onPointerOut: (e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            setHoveredPart((prev) => (prev === part ? null : prev));
            document.body.style.cursor = 'auto';
          },
        }
      : {};

  useFrame((state) => {
    const spin = wheelSpinRef?.current ?? 0;
    const steer = steerAngleRef?.current ?? 0;
    const brake = brakeIntensityRef?.current ?? 0;
    const locked = frontLockupRef?.current ?? false;

    if (flSteerRef.current) flSteerRef.current.rotation.y = steer;
    if (frSteerRef.current) frSteerRef.current.rotation.y = steer;

    // Front wheels pause spinning visually if front brakes lock up!
    const frontSpin = locked ? spin * 0.15 : spin;
    if (flSpinRef.current) flSpinRef.current.rotation.x = frontSpin;
    if (frSpinRef.current) frSpinRef.current.rotation.x = frontSpin;
    if (rlSpinRef.current) rlSpinRef.current.rotation.x = spin;
    if (rrSpinRef.current) rrSpinRef.current.rotation.x = spin;

    brakeMatRefs.current.forEach((mat, idx) => {
      if (!mat) return;
      const isFrontDisc = idx < 2;
      const biasScale = isFrontDisc ? setup.brakeBalance / 55 : (100 - setup.brakeBalance) / 45;
      const glow = Math.min(1, brake * 1.15 * biasScale);
      mat.emissive.setRGB(glow * 1.0, glow * 0.3, 0.02);
      mat.emissiveIntensity = glow * 2.6;
    });

    if (rearLightMatRef.current) {
      const pulse =
        setup.trackWetness > 20 || brake > 0.25
          ? 0.6 + 0.4 * Math.sin(state.clock.elapsedTime * 12)
          : 0.35;
      rearLightMatRef.current.emissiveIntensity = pulse * 2.2;
    }

    if (lockSmokeRef.current) {
      lockSmokeRef.current.visible = showSmokeOnLock && locked;
      if (locked) {
        const pulseScale = 0.85 + Math.sin(state.clock.elapsedTime * 28) * 0.25;
        lockSmokeRef.current.scale.set(pulseScale, pulseScale, pulseScale);
      }
    }
  });

  const renderWheel = (
    wheelIdx: number,
    xPos: number,
    zPos: number,
    isFront: boolean,
    spinRef: React.RefObject<THREE.Group>,
    steerRef?: React.RefObject<THREE.Group>
  ) => {
    const tireWidth = isFront ? 0.31 : 0.4;
    const tireRadius = 0.36;
    const sideSign = xPos >= 0 ? 1 : -1;

    const wheelContent = (
      <group ref={spinRef}>
        {/* Brake Disc + Caliper (Clickable Brakes) */}
        <group {...bindPartEvents('brakes')}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.19, 0.19, 0.045, 24]} />
            <meshStandardMaterial
              ref={(el) => {
                brakeMatRefs.current[wheelIdx] = el;
              }}
              color="#3a3d45"
              metalness={0.75}
              roughness={0.35}
              emissive={
                interactive && (selectedPart === 'brakes' || hoveredPart === 'brakes')
                  ? getPartHighlight('brakes')
                  : '#ff3b00'
              }
              emissiveIntensity={
                interactive && (selectedPart === 'brakes' || hoveredPart === 'brakes')
                  ? getPartEmissiveIntensity('brakes')
                  : 0.05
              }
            />
          </mesh>
          {/* Brake Caliper */}
          <mesh position={[-sideSign * 0.02, 0.06, -0.09]}>
            <boxGeometry args={[0.08, 0.14, 0.11]} />
            <meshStandardMaterial
              color="#e10600"
              metalness={0.5}
              roughness={0.3}
              emissive={getPartHighlight('brakes')}
              emissiveIntensity={getPartEmissiveIntensity('brakes')}
            />
          </mesh>
        </group>

        {/* Tire Carcass + Sidewall Compound Stripe (Clickable Tires) */}
        <group {...bindPartEvents('tires')}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
            <cylinderGeometry args={[tireRadius, tireRadius, tireWidth, 32]} />
            <meshStandardMaterial
              color="#15171c"
              roughness={compoundSpec.isWetWeather ? 0.65 : 0.85}
              metalness={0.08}
              emissive={getPartHighlight('tires')}
              emissiveIntensity={getPartEmissiveIntensity('tires')}
            />
          </mesh>

          {/* Outer & Inner Compound Sidewall Rings */}
          <mesh position={[sideSign * (tireWidth * 0.502), 0, 0]} rotation={[0, sideSign * Math.PI / 2, 0]}>
            <ringGeometry args={[0.23, 0.275, 32]} />
            <meshStandardMaterial
              color={compoundSpec.ringColor}
              emissive={compoundSpec.ringColor}
              emissiveIntensity={0.35}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Tread grooves visual indicator for Intermediate & Full Wet tires */}
          {compoundSpec.isWetWeather &&
            [-0.08, 0, 0.08].map((offset, idx) => (
              <mesh key={idx} position={[offset, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[tireRadius + 0.002, tireRadius + 0.002, 0.018, 28]} />
                <meshStandardMaterial color="#0b0d11" roughness={0.95} />
              </mesh>
            ))}

          {/* Titanium Multi-Spoke Rim Hub */}
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.215, 0.215, tireWidth * 0.82, 20]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.22} />
          </mesh>
          <mesh position={[sideSign * (tireWidth * 0.42), 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.05, 0.05, 0.04, 16]} />
            <meshStandardMaterial color="#e10600" metalness={0.7} roughness={0.25} />
          </mesh>
        </group>
      </group>
    );

    return (
      <group position={[xPos, tireRadius, zPos]}>
        {steerRef ? <group ref={steerRef}>{wheelContent}</group> : wheelContent}
      </group>
    );
  };

  return (
    <group>
      {/* MONOCOQUE CHASSIS, NOSECONE, HALO & ENGINE COVER (Valkyrie VX-26 Livery) */}
      <group>
        <mesh geometry={noseGeo} castShadow receiveShadow>
          <meshStandardMaterial color="#181d27" metalness={0.45} roughness={0.32} />
        </mesh>

        {/* Crimson Nose & Spine Livery Accent */}
        <mesh position={[0, 0.28, 1.85]} rotation={[-0.17, 0, 0]} castShadow>
          <boxGeometry args={[0.22, 0.04, 1.35]} />
          <meshStandardMaterial color="#e10600" metalness={0.35} roughness={0.28} />
        </mesh>

        {/* Engine Cover & Airbox */}
        <mesh position={[0, 0.56, -0.78]} rotation={[0.16, 0, 0]} castShadow>
          <boxGeometry args={[0.42, 0.36, 1.35]} />
          <meshStandardMaterial color="#171b24" metalness={0.45} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.8, -0.22]} castShadow>
          <boxGeometry args={[0.26, 0.24, 0.36]} />
          <meshStandardMaterial color="#e10600" metalness={0.35} roughness={0.25} />
        </mesh>
        <mesh geometry={sharkFinGeo} castShadow>
          <meshStandardMaterial color="#1e2430" metalness={0.4} roughness={0.35} />
        </mesh>

        {/* Halo Safety Structure */}
        <mesh geometry={haloGeo} castShadow>
          <meshStandardMaterial color="#252c3b" metalness={0.7} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.66, 0.55]} rotation={[0.62, 0, 0]}>
          <cylinderGeometry args={[0.022, 0.026, 0.36, 12]} />
          <meshStandardMaterial color="#252c3b" metalness={0.7} roughness={0.25} />
        </mesh>

        {/* Driver Helmet */}
        <mesh position={[0, 0.59, 0.14]} castShadow>
          <sphereGeometry args={[0.135, 20, 20]} />
          <meshStandardMaterial color="#f8fafc" metalness={0.55} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0.6, 0.22]} scale={[0.92, 0.42, 0.65]}>
          <sphereGeometry args={[0.13, 16, 12]} />
          <meshStandardMaterial color="#e10600" metalness={0.85} roughness={0.12} />
        </mesh>

        {/* Rear Crash Structure & LED Light */}
        <mesh position={[0, 0.34, -2.06]}>
          <boxGeometry args={[0.16, 0.18, 0.35]} />
          <meshStandardMaterial color="#11141b" metalness={0.4} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.34, -2.24]}>
          <boxGeometry args={[0.07, 0.12, 0.02]} />
          <meshStandardMaterial
            ref={rearLightMatRef}
            color="#ff1e1e"
            emissive="#ff1e1e"
            emissiveIntensity={1.2}
          />
        </mesh>
      </group>

      {/* FRONT WING (Clickable) */}
      <group {...bindPartEvents('front-wing')}>
        {/* Mainplane */}
        <mesh position={[0, 0.13, 2.52]} castShadow receiveShadow>
          <boxGeometry args={[1.92, 0.035, 0.36]} />
          <meshStandardMaterial
            color="#151922"
            metalness={0.5}
            roughness={0.35}
            emissive={getPartHighlight('front-wing')}
            emissiveIntensity={getPartEmissiveIntensity('front-wing')}
          />
        </mesh>
        {/* Adjustable Upper Flaps (L & R) */}
        <group position={[0, 0.175, 2.42]} rotation={[frontFlapPitch, 0, 0]}>
          <mesh position={[-0.48, 0, 0]} rotation={[0, -0.08, 0.04]} castShadow>
            <boxGeometry args={[0.88, 0.024, 0.22]} />
            <meshStandardMaterial
              color="#e10600"
              metalness={0.38}
              roughness={0.28}
              emissive={getPartHighlight('front-wing')}
              emissiveIntensity={getPartEmissiveIntensity('front-wing')}
            />
          </mesh>
          <mesh position={[0.48, 0, 0]} rotation={[0, 0.08, -0.04]} castShadow>
            <boxGeometry args={[0.88, 0.024, 0.22]} />
            <meshStandardMaterial
              color="#e10600"
              metalness={0.38}
              roughness={0.28}
              emissive={getPartHighlight('front-wing')}
              emissiveIntensity={getPartEmissiveIntensity('front-wing')}
            />
          </mesh>
        </group>
        {/* Front Wing Endplates */}
        {[-0.96, 0.96].map((x, idx) => (
          <mesh key={idx} position={[x, 0.22, 2.5]} castShadow>
            <boxGeometry args={[0.03, 0.22, 0.44]} />
            <meshStandardMaterial
              color="#f8fafc"
              metalness={0.35}
              roughness={0.3}
              emissive={getPartHighlight('front-wing')}
              emissiveIntensity={getPartEmissiveIntensity('front-wing')}
            />
          </mesh>
        ))}
      </group>

      {/* REAR WING & BEAM WING (Clickable) */}
      <group {...bindPartEvents('rear-wing')}>
        {/* Swan-neck Pylon */}
        <mesh position={[0, 0.68, -1.94]} rotation={[-0.18, 0, 0]} castShadow>
          <boxGeometry args={[0.04, 0.48, 0.22]} />
          <meshStandardMaterial
            color="#151922"
            metalness={0.5}
            roughness={0.35}
            emissive={getPartHighlight('rear-wing')}
            emissiveIntensity={getPartEmissiveIntensity('rear-wing')}
          />
        </mesh>
        {/* Lower Beam Wing */}
        <mesh position={[0, 0.48, -2.02]} rotation={[-0.22, 0, 0]} castShadow>
          <boxGeometry args={[0.96, 0.03, 0.22]} />
          <meshStandardMaterial
            color="#1c222e"
            metalness={0.5}
            roughness={0.35}
            emissive={getPartHighlight('rear-wing')}
            emissiveIntensity={getPartEmissiveIntensity('rear-wing')}
          />
        </mesh>
        {/* Upper Mainplane */}
        <mesh position={[0, 0.89, -1.96]} rotation={[-0.2, 0, 0]} castShadow>
          <boxGeometry args={[1.06, 0.035, 0.3]} />
          <meshStandardMaterial
            color="#151922"
            metalness={0.5}
            roughness={0.35}
            emissive={getPartHighlight('rear-wing')}
            emissiveIntensity={getPartEmissiveIntensity('rear-wing')}
          />
        </mesh>
        {/* Articulated DRS Flap (responds visibly to Rear Wing Angle!) */}
        <mesh position={[0, 0.98, -2.09]} rotation={[rearFlapPitch, 0, 0]} castShadow>
          <boxGeometry args={[1.04, 0.026, 0.2]} />
          <meshStandardMaterial
            color="#e10600"
            metalness={0.38}
            roughness={0.28}
            emissive={getPartHighlight('rear-wing')}
            emissiveIntensity={getPartEmissiveIntensity('rear-wing')}
          />
        </mesh>
        {/* Rear Endplates */}
        {[-0.53, 0.53].map((x, idx) => (
          <mesh key={idx} position={[x, 0.72, -1.98]} castShadow>
            <boxGeometry args={[0.03, 0.62, 0.46]} />
            <meshStandardMaterial
              color="#1b202b"
              metalness={0.45}
              roughness={0.32}
              emissive={getPartHighlight('rear-wing')}
              emissiveIntensity={getPartEmissiveIntensity('rear-wing')}
            />
          </mesh>
        ))}
      </group>

      {/* VENTURI FLOOR & REAR DIFFUSER (Clickable) */}
      <group {...bindPartEvents('floor')}>
        <mesh position={[0, 0.075, -0.45]} castShadow receiveShadow>
          <boxGeometry args={[1.64, 0.032, 3.05]} />
          <meshStandardMaterial
            color="#12151c"
            metalness={0.45}
            roughness={0.48}
            emissive={getPartHighlight('floor')}
            emissiveIntensity={getPartEmissiveIntensity('floor')}
          />
        </mesh>
        {/* Edge Winglet Stripes */}
        {[-0.82, 0.82].map((x, idx) => (
          <mesh key={idx} position={[x, 0.095, -0.35]}>
            <boxGeometry args={[0.03, 0.04, 2.3]} />
            <meshStandardMaterial
              color="#e10600"
              metalness={0.4}
              roughness={0.3}
              emissive={getPartHighlight('floor')}
              emissiveIntensity={getPartEmissiveIntensity('floor')}
            />
          </mesh>
        ))}
        {/* Upswept Rear Diffuser */}
        <mesh position={[0, 0.14, -1.98]} rotation={[-0.3, 0, 0]} castShadow>
          <boxGeometry args={[1.05, 0.03, 0.56]} />
          <meshStandardMaterial
            color="#1a1f2b"
            metalness={0.5}
            roughness={0.4}
            emissive={getPartHighlight('floor')}
            emissiveIntensity={getPartEmissiveIntensity('floor')}
          />
        </mesh>
      </group>

      {/* UNDERCUT SIDEPODS (Clickable) */}
      <group {...bindPartEvents('sidepods')}>
        {[-0.44, 0.44].map((x, idx) => (
          <group key={idx} position={[x, 0, 0]}>
            <mesh geometry={sidepodGeo} castShadow receiveShadow>
              <meshStandardMaterial
                color="#1c222e"
                metalness={0.45}
                roughness={0.3}
                emissive={getPartHighlight('sidepods')}
                emissiveIntensity={getPartEmissiveIntensity('sidepods')}
              />
            </mesh>
            {/* Sidepod Livery Stripe */}
            <mesh position={[x > 0 ? 0.14 : -0.14, 0.42, -0.18]} rotation={[0.16, 0, 0]}>
              <boxGeometry args={[0.03, 0.055, 1.15]} />
              <meshStandardMaterial
                color="#e10600"
                metalness={0.35}
                roughness={0.25}
                emissive={getPartHighlight('sidepods')}
                emissiveIntensity={getPartEmissiveIntensity('sidepods')}
              />
            </mesh>
            {/* Radiator Inlet */}
            <mesh position={[0, 0.36, 0.57]}>
              <boxGeometry args={[0.25, 0.18, 0.04]} />
              <meshStandardMaterial color="#07090d" roughness={0.9} />
            </mesh>
          </group>
        ))}
      </group>

      {/* DOUBLE-WISHBONE SUSPENSION ARMS (Clickable) */}
      <group {...bindPartEvents('suspension')}>
        {/* Front Upper & Lower Wishbones + Pushrods */}
        {[-1, 1].map((side) => (
          <group key={`fsusp-${side}`}>
            <mesh position={[side * 0.54, 0.42, 1.82]} rotation={[0, 0, side * -0.08]}>
              <boxGeometry args={[0.64, 0.025, 0.05]} />
              <meshStandardMaterial
                color="#64748b"
                metalness={0.8}
                roughness={0.25}
                emissive={getPartHighlight('suspension')}
                emissiveIntensity={getPartEmissiveIntensity('suspension')}
              />
            </mesh>
            <mesh position={[side * 0.54, 0.25, 1.82]} rotation={[0, 0, side * 0.06]}>
              <boxGeometry args={[0.64, 0.028, 0.055]} />
              <meshStandardMaterial
                color="#475569"
                metalness={0.8}
                roughness={0.25}
                emissive={getPartHighlight('suspension')}
                emissiveIntensity={getPartEmissiveIntensity('suspension')}
              />
            </mesh>
            {/* Pushrod */}
            <mesh position={[side * 0.5, 0.38, 1.72]} rotation={[0.12, 0, side * 0.48]}>
              <cylinderGeometry args={[0.015, 0.015, 0.58, 8]} />
              <meshStandardMaterial
                color="#cbd5e1"
                metalness={0.85}
                roughness={0.2}
                emissive={getPartHighlight('suspension')}
                emissiveIntensity={getPartEmissiveIntensity('suspension')}
              />
            </mesh>
          </group>
        ))}
        {/* Rear Wishbones + Pushrods */}
        {[-1, 1].map((side) => (
          <group key={`rsusp-${side}`}>
            <mesh position={[side * 0.52, 0.42, -1.78]} rotation={[0, 0, side * -0.06]}>
              <boxGeometry args={[0.64, 0.026, 0.055]} />
              <meshStandardMaterial
                color="#64748b"
                metalness={0.8}
                roughness={0.25}
                emissive={getPartHighlight('suspension')}
                emissiveIntensity={getPartEmissiveIntensity('suspension')}
              />
            </mesh>
            <mesh position={[side * 0.52, 0.25, -1.78]} rotation={[0, 0, side * 0.05]}>
              <boxGeometry args={[0.64, 0.028, 0.06]} />
              <meshStandardMaterial
                color="#475569"
                metalness={0.8}
                roughness={0.25}
                emissive={getPartHighlight('suspension')}
                emissiveIntensity={getPartEmissiveIntensity('suspension')}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* FOUR WHEELS (Tires + Brakes) */}
      {renderWheel(0, 0.84, 1.82, true, flSpinRef, flSteerRef)}
      {renderWheel(1, -0.84, 1.82, true, frSpinRef, frSteerRef)}
      {renderWheel(2, 0.82, -1.78, false, rlSpinRef)}
      {renderWheel(3, -0.82, -1.78, false, rrSpinRef)}

      {/* Optional Tire Lockup Smoke Puff in Circuit View */}
      <group ref={lockSmokeRef} visible={false} position={[0, 0.28, 1.78]}>
        {[-0.84, 0.84].map((x, idx) => (
          <mesh key={idx} position={[x, 0.05, -0.25]}>
            <sphereGeometry args={[0.28, 10, 10]} />
            <meshStandardMaterial color="#e2e8f0" transparent opacity={0.42} roughness={1} />
          </mesh>
        ))}
      </group>
    </group>
  );
};
