import React from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, Sparkles, X } from 'lucide-react';

export interface DemoStep {
  title: string;
  subtitle: string;
  description: string;
  ruleHighlight: string;
}

export const GUIDED_DEMO_STEPS: DemoStep[] = [
  {
    title: '1. Garage Inspection',
    subtitle: 'Meet the Valkyrie VX-26',
    description:
      'Explore our fictional chassis in 3D. Every aerodynamic and mechanical component—from the front wing to the Venturi floor—is clickable with beginner-friendly engineering explanations.',
    ruleHighlight: 'Tip: Click any car part or drag to inspect the chassis from any angle.',
  },
  {
    title: '2. Setup Tuning & Lap Delta',
    subtitle: 'Downforce vs. Straight-Line Drag',
    description:
      'We just switched to Soft tires and added Front & Rear Wing angle. Notice the red wing flaps tilt steeper on the 3D car while Predicted Lap Time drops vs the baseline.',
    ruleHighlight: 'Rule 1 & 3: More wing adds corner speed and drag; softer tires grip harder but wear faster.',
  },
  {
    title: '3. Live Circuit & Telemetry (2x)',
    subtitle: 'Valmont International Circuit',
    description:
      'Now driving live at 2x speed. Watch the car brake before corners, shift across 8 gears, and warm its tires into the green operating window on the 10 Hz telemetry charts below.',
    ruleHighlight: 'Rule 4 & 5: Tire grip peaks inside the thermal window, and burning fuel lightens the car.',
  },
  {
    title: '4. Rain & Brake Balance Physics',
    subtitle: 'Onboard Wet-Weather Test',
    description:
      'Track wetness jumped to 55% and we fitted treaded Intermediate tires. Observe the glossy wet asphalt, rain streaks, and front-wheel braking dynamics.',
    ruleHighlight: 'Rule 6 & 7: Rain slashes slick grip; excessive front brake balance triggers front lockups.',
  },
  {
    title: '5. Wind Tunnel CFD Lab',
    subtitle: 'Speed-Squared Aerodynamics',
    description:
      'Airflow streamlines and smoke vortices reveal how air accelerates around the sidepods and wings at 280 km/h, scaled dynamically with force arrows.',
    ruleHighlight: 'Rule 2: Doubling wind speed quadruples downforce and aerodynamic drag (F ∝ v²).',
  },
  {
    title: '6. Race Strategy Optimizer',
    subtitle: 'Mid-Race Shower Simulation',
    description:
      'Compare three strategies across changing weather and run the 1-Stop vs 2-Stop Optimizer to spot pit-stop crossovers on the lap-by-lap gap chart.',
    ruleHighlight: 'Explore freely: Tweak any slider, compound, or pit lap to see instant physics feedback!',
  },
];

interface GuidedDemoOverlayProps {
  active: boolean;
  stepIndex: number;
  paused: boolean;
  onTogglePause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onExit: () => void;
}

export const GuidedDemoOverlay: React.FC<GuidedDemoOverlayProps> = ({
  active,
  stepIndex,
  paused,
  onTogglePause,
  onPrev,
  onNext,
  onExit,
}) => {
  if (!active) return null;
  const step = GUIDED_DEMO_STEPS[stepIndex];

  return (
    <div className="pointer-events-auto fixed bottom-4 left-1/2 z-50 w-[94vw] max-w-xl -translate-x-1/2 rounded-xl border border-red-500/50 bg-[#0d1119]/95 p-3.5 shadow-[0_12px_45px_rgba(0,0,0,0.75)] backdrop-blur-md">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
              <Sparkles className="h-3 w-3" />
              Guided Demo {stepIndex + 1}/{GUIDED_DEMO_STEPS.length}
            </span>
            <span className="text-xs font-semibold text-red-400">{step.subtitle}</span>
          </div>
          <h3 className="mt-1 font-display text-sm font-bold text-white">{step.title}</h3>
        </div>
        <button
          onClick={onExit}
          aria-label="Exit guided demo"
          className="rounded p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-slate-200">{step.description}</p>
      <div className="mt-2 rounded border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
        {step.ruleHighlight}
      </div>

      {/* Progress dots & Controls */}
      <div className="mt-2.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {GUIDED_DEMO_STEPS.map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx === stepIndex
                  ? 'w-5 bg-red-500'
                  : idx < stepIndex
                  ? 'w-2 bg-emerald-400'
                  : 'w-2 bg-slate-700'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onPrev}
            disabled={stepIndex === 0}
            className="flex items-center gap-0.5 rounded border border-white/15 bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <button
            onClick={onTogglePause}
            className="flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-white/10"
          >
            {paused ? <Play className="h-3 w-3 text-emerald-400" /> : <Pause className="h-3 w-3 text-amber-400" />}
            {paused ? 'Auto' : 'Hold'}
          </button>
          {stepIndex < GUIDED_DEMO_STEPS.length - 1 ? (
            <button
              onClick={onNext}
              className="flex items-center gap-0.5 rounded bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-red-500"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              onClick={onExit}
              className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-emerald-500"
            >
              Finish Demo
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
