import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Wrench,
  Route,
  Wind,
  Flag,
  PlayCircle,
  ShieldAlert,
} from 'lucide-react';
import {
  CarPartId,
  CarSetup,
  CircuitCameraMode,
  OptimizerResult,
  RaceStrategyPlan,
  TelemetryChartPoint,
  TelemetrySnapshot,
  ViewMode,
  WeatherConfig,
  WindTunnelCameraMode,
  WindTunnelVisualMode,
} from './types/simulation';
import {
  BASELINE_FUEL_KG,
  BASELINE_SETUP,
  evaluateSetupPrediction,
  optimizeRaceStrategies,
  RacePhysicsEngine,
} from './sim/physicsModel';
import { SetupPanel } from './components/panels/SetupPanel';
import { TelemetryPanel } from './components/panels/TelemetryPanel';
import { TelemetryGraphs } from './components/panels/TelemetryGraphs';
import { GarageView } from './components/views/GarageView';
import { CircuitView } from './components/views/CircuitView';
import { WindTunnelView } from './components/views/WindTunnelView';
import { buildWeatherPreset, StrategyView } from './components/views/StrategyView';
import { GUIDED_DEMO_STEPS, GuidedDemoOverlay } from './components/GuidedDemoOverlay';

const MAX_CHART_POINTS = 120; // 12 seconds at 10 Hz

const DEFAULT_STRATEGIES: RaceStrategyPlan[] = [
  {
    id: 'plan-a',
    name: 'Strategy A (1-Stop)',
    color: '#ef4444',
    stopCount: 1,
    pitLap1: 15,
    pitLap2: 24,
    stint1Compound: 'medium',
    stint2Compound: 'hard',
    stint3Compound: 'soft',
  },
  {
    id: 'plan-b',
    name: 'Strategy B (2-Stop)',
    color: '#38bdf8',
    stopCount: 2,
    pitLap1: 11,
    pitLap2: 23,
    stint1Compound: 'soft',
    stint2Compound: 'medium',
    stint3Compound: 'soft',
  },
  {
    id: 'plan-c',
    name: 'Strategy C (Aggressive)',
    color: '#a855f7',
    stopCount: 1,
    pitLap1: 13,
    pitLap2: 25,
    stint1Compound: 'soft',
    stint2Compound: 'medium',
    stint3Compound: 'hard',
  },
];

export function App() {
  const [activeView, setActiveView] = useState<ViewMode>('garage');
  const [setup, setSetup] = useState<CarSetup>(BASELINE_SETUP);
  const [selectedPart, setSelectedPart] = useState<CarPartId | null>('front-wing');

  // Circuit controls
  const [circuitCamera, setCircuitCamera] = useState<CircuitCameraMode>('chase');
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(1);

  // Wind tunnel controls
  const [windSpeedKmh, setWindSpeedKmh] = useState<number>(220);
  const [windVisualMode, setWindVisualMode] = useState<WindTunnelVisualMode>('both');
  const [showForceArrows, setShowForceArrows] = useState<boolean>(true);
  const [windCamera, setWindCamera] = useState<WindTunnelCameraMode>('front-quarter');

  // Strategy state
  const [raceLaps, setRaceLaps] = useState<number>(34);
  const [weather, setWeather] = useState<WeatherConfig>(() => buildWeatherPreset('dry', 34));
  const [strategies, setStrategies] = useState<RaceStrategyPlan[]>(DEFAULT_STRATEGIES);
  const [optimizerResult, setOptimizerResult] = useState<OptimizerResult | null>(null);

  // Guided Demo state
  const [demoActive, setDemoActive] = useState<boolean>(false);
  const [demoStepIndex, setDemoStepIndex] = useState<number>(0);
  const [demoPaused, setDemoPaused] = useState<boolean>(false);

  // Physics engine outside React state
  const physicsRef = useRef<RacePhysicsEngine>(new RacePhysicsEngine(BASELINE_FUEL_KG));
  const setupRef = useRef<CarSetup>(setup);
  const isPausedRef = useRef<boolean>(isPaused);
  const simSpeedRef = useRef<1 | 2 | 4>(simSpeed);
  setupRef.current = setup;
  isPausedRef.current = isPaused;
  simSpeedRef.current = simSpeed;

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(() =>
    physicsRef.current.getSnapshot(BASELINE_SETUP, false, 1)
  );
  const [chartHistory, setChartHistory] = useState<TelemetryChartPoint[]>(() => {
    const snap = physicsRef.current.getSnapshot(BASELINE_SETUP, false, 1);
    return [
      {
        timeLabel: '0.0s',
        t: 0,
        speedKmh: Math.round(snap.speedKmh),
        throttle: Math.round(snap.throttle),
        brake: Math.round(snap.brake),
        tireTempAvg: Number(snap.tireTempAvg.toFixed(1)),
        tireTempFL: Number(snap.tireTempFL.toFixed(1)),
        tireTempRL: Number(snap.tireTempRL.toFixed(1)),
      },
    ];
  });

  const prediction = useMemo(() => evaluateSetupPrediction(setup), [setup]);

  // Single 60 FPS physics loop outside React state; UI & charts sync at 10 Hz
  useEffect(() => {
    let rafId = 0;
    let lastFrameTime = performance.now();
    let lastUiSyncTime = lastFrameTime;
    let simClockSec = 0;

    const tick = (now: number) => {
      const realDt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      if (!isPausedRef.current) {
        const mult = simSpeedRef.current;
        const totalSimDt = realDt * mult;
        const subSteps = mult === 4 ? 4 : mult === 2 ? 2 : 1;
        const stepDt = totalSimDt / subSteps;

        for (let i = 0; i < subSteps; i++) {
          physicsRef.current.step(stepDt, setupRef.current);
        }
        simClockSec += totalSimDt;
      }

      if (now - lastUiSyncTime >= 100) {
        lastUiSyncTime = now;
        const snap = physicsRef.current.getSnapshot(
          setupRef.current,
          isPausedRef.current,
          simSpeedRef.current
        );
        setTelemetry(snap);

        if (!isPausedRef.current) {
          setChartHistory((prev) => {
            const point: TelemetryChartPoint = {
              timeLabel: `${simClockSec.toFixed(1)}s`,
              t: simClockSec,
              speedKmh: Math.round(snap.speedKmh),
              throttle: Math.round(snap.throttle),
              brake: Math.round(snap.brake),
              tireTempAvg: Number(snap.tireTempAvg.toFixed(1)),
              tireTempFL: Number(snap.tireTempFL.toFixed(1)),
              tireTempRL: Number(snap.tireTempRL.toFixed(1)),
            };
            const next = prev.length >= MAX_CHART_POINTS ? prev.slice(prev.length - MAX_CHART_POINTS + 1) : [...prev];
            next.push(point);
            return next;
          });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleSetupChange = useCallback((partial: Partial<CarSetup>) => {
    setSetup((prev) => {
      const next = { ...prev, ...partial };
      if (partial.tireCompound && partial.tireCompound !== prev.tireCompound) {
        physicsRef.current.state.tireWear01 = 0;
      }
      return next;
    });
  }, []);

  const handleResetSetup = useCallback(() => {
    setSetup(BASELINE_SETUP);
    physicsRef.current.state.tireWear01 = 0;
  }, []);

  const handleRestartCircuit = useCallback(() => {
    physicsRef.current.reset(BASELINE_FUEL_KG);
    setIsPaused(false);
    setChartHistory([]);
  }, []);

  // Apply scripted state for each Guided Demo chapter
  const applyDemoStep = useCallback(
    (idx: number) => {
      setDemoStepIndex(idx);
      switch (idx) {
        case 0:
          setActiveView('garage');
          setSetup(BASELINE_SETUP);
          setSelectedPart('front-wing');
          setSimSpeed(1);
          setIsPaused(false);
          break;
        case 1:
          setActiveView('garage');
          setSelectedPart('tires');
          setSetup({
            ...BASELINE_SETUP,
            frontWingAngle: 35,
            rearWingAngle: 36,
            tireCompound: 'soft',
            brakeBalance: 56.5,
          });
          break;
        case 2:
          setActiveView('circuit');
          setCircuitCamera('chase');
          setSimSpeed(2);
          setIsPaused(false);
          setSetup({
            ...BASELINE_SETUP,
            frontWingAngle: 34,
            rearWingAngle: 35,
            tireCompound: 'soft',
            trackWetness: 0,
          });
          break;
        case 3:
          setActiveView('circuit');
          setCircuitCamera('onboard');
          setSimSpeed(2);
          setIsPaused(false);
          setSetup({
            ...BASELINE_SETUP,
            frontWingAngle: 36,
            rearWingAngle: 38,
            suspensionStiffness: 4.0,
            brakeBalance: 58.0,
            trackWetness: 55,
            tireCompound: 'intermediate',
          });
          break;
        case 4:
          setActiveView('wind-tunnel');
          setWindVisualMode('both');
          setShowForceArrows(true);
          setWindCamera('front-quarter');
          setWindSpeedKmh(280);
          setSetup({
            ...BASELINE_SETUP,
            frontWingAngle: 35,
            rearWingAngle: 37,
            trackWetness: 0,
            tireCompound: 'soft',
          });
          break;
        case 5: {
          const showerWeather = buildWeatherPreset('mid-shower', 34);
          const drySetup: CarSetup = { ...BASELINE_SETUP, trackWetness: 0, tireCompound: 'medium' };
          setSetup(drySetup);
          setRaceLaps(34);
          setWeather(showerWeather);
          setActiveView('strategy');
          setOptimizerResult(optimizeRaceStrategies(34, drySetup, showerWeather));
          break;
        }
        default:
          break;
      }
    },
    []
  );

  // Auto-advance timer when Guided Demo is active
  useEffect(() => {
    if (!demoActive || demoPaused) return;
    const timer = setInterval(() => {
      setDemoStepIndex((curr) => {
        if (curr >= GUIDED_DEMO_STEPS.length - 1) {
          setDemoPaused(true);
          return curr;
        }
        const next = curr + 1;
        applyDemoStep(next);
        return next;
      });
    }, 6500);
    return () => clearInterval(timer);
  }, [demoActive, demoPaused, applyDemoStep]);

  const startGuidedDemo = () => {
    setDemoActive(true);
    setDemoPaused(false);
    applyDemoStep(0);
  };

  const navTabs: { id: ViewMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'garage', label: 'Garage', icon: Wrench },
    { id: 'circuit', label: 'Circuit', icon: Route },
    { id: 'wind-tunnel', label: 'Wind Tunnel', icon: Wind },
    { id: 'strategy', label: 'Strategy', icon: Flag },
  ];

  return (
    <div className="apex-grid-bg flex h-screen w-screen flex-col overflow-hidden bg-[#0a0c10] text-slate-100">
      {/* Top Navigation Header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0e1118]/95 px-4 py-2 backdrop-blur-md">
        {/* Brand & Team Identity */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-red-600 to-red-800 shadow-[0_0_15px_rgba(225,6,0,0.5)]">
              <span className="font-display text-sm font-bold tracking-tighter text-white">AX</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-base font-bold tracking-wider text-white">
                  APEX<span className="text-red-500">LAB</span>
                </h1>
                <span className="hidden rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-slate-300 sm:inline">
                  VALKYRIE MOTORSPORT // VX-26
                </span>
              </div>
              <p className="text-[10px] text-slate-400">
                Educational Racing Engineering Simulator
              </p>
            </div>
          </div>
        </div>

        {/* Center View Switcher Tabs */}
        <nav className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#141822] p-1">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveView(tab.id)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-red-600 text-white shadow-[0_0_14px_rgba(225,6,0,0.45)]'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Simulated Disclaimer + Guided Demo CTA */}
        <div className="flex items-center gap-2.5">
          <div className="hidden items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10px] font-medium text-amber-300 xl:flex">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span>SIMULATED PHYSICS DATA • NOT REAL F1 TELEMETRY</span>
          </div>

          <button
            onClick={demoActive ? () => setDemoActive(false) : startGuidedDemo}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
              demoActive
                ? 'border border-red-400 bg-red-600/20 text-red-200 hover:bg-red-600/35'
                : 'bg-white text-slate-950 shadow hover:bg-slate-200'
            }`}
          >
            <PlayCircle className="h-4 w-4 text-red-600" />
            {demoActive ? 'Stop Demo' : 'Guided Demo'}
          </button>
        </div>
      </header>

      {/* Main 3-Column Engineering Workspace */}
      <main className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 p-2.5 lg:grid-cols-[290px_minmax(0,1fr)_280px]">
        {/* Left Column: Persistent Car Setup Panel */}
        <div className="min-h-0 overflow-hidden">
          <SetupPanel
            setup={setup}
            prediction={prediction}
            onChangeSetup={handleSetupChange}
            onReset={handleResetSetup}
          />
        </div>

        {/* Center Column: Active View + Live Graphs Below */}
        <div className="flex min-h-0 flex-col gap-2.5 overflow-hidden">
          {/* Active Center Viewport */}
          <div className="apex-panel min-h-[280px] flex-[3] overflow-hidden p-1.5">
            {activeView === 'garage' && (
              <GarageView
                setup={setup}
                selectedPart={selectedPart}
                onSelectPart={setSelectedPart}
              />
            )}
            {activeView === 'circuit' && (
              <CircuitView
                setup={setup}
                physicsRef={physicsRef}
                telemetry={telemetry}
                cameraMode={circuitCamera}
                onChangeCameraMode={setCircuitCamera}
                isPaused={isPaused}
                onTogglePause={() => setIsPaused((p) => !p)}
                onRestart={handleRestartCircuit}
                simSpeed={simSpeed}
                onChangeSimSpeed={setSimSpeed}
              />
            )}
            {activeView === 'wind-tunnel' && (
              <WindTunnelView
                setup={setup}
                windSpeedKmh={windSpeedKmh}
                onChangeWindSpeed={setWindSpeedKmh}
                visualMode={windVisualMode}
                onChangeVisualMode={setWindVisualMode}
                showForceArrows={showForceArrows}
                onToggleForceArrows={() => setShowForceArrows((v) => !v)}
                cameraMode={windCamera}
                onChangeCameraMode={setWindCamera}
              />
            )}
            {activeView === 'strategy' && (
              <StrategyView
                setup={setup}
                raceLaps={raceLaps}
                onChangeRaceLaps={setRaceLaps}
                weather={weather}
                onChangeWeather={setWeather}
                strategies={strategies}
                onChangeStrategy={(idx, updated) => {
                  setStrategies((prev) => prev.map((p, i) => (i === idx ? updated : p)));
                }}
                optimizerResult={optimizerResult}
                onSetOptimizerResult={setOptimizerResult}
              />
            )}
          </div>

          {/* Bottom Live Telemetry Graphs */}
          <div className="h-[190px] shrink-0 overflow-hidden">
            <TelemetryGraphs history={chartHistory} setup={setup} />
          </div>
        </div>

        {/* Right Column: Persistent Live Telemetry Panel */}
        <div className="min-h-0 overflow-hidden">
          <TelemetryPanel telemetry={telemetry} setup={setup} />
        </div>
      </main>

      {/* Guided Demo Floating Narration Card */}
      <GuidedDemoOverlay
        active={demoActive}
        stepIndex={demoStepIndex}
        paused={demoPaused}
        onTogglePause={() => setDemoPaused((p) => !p)}
        onPrev={() => {
          setDemoPaused(true);
          applyDemoStep(Math.max(0, demoStepIndex - 1));
        }}
        onNext={() => {
          setDemoPaused(true);
          applyDemoStep(Math.min(GUIDED_DEMO_STEPS.length - 1, demoStepIndex + 1));
        }}
        onExit={() => setDemoActive(false)}
      />
    </div>
  );
}

export default App;
