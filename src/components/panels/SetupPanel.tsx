import React from 'react';
import { Sliders, RotateCcw, Info, AlertCircle } from 'lucide-react';
import { CarSetup, SetupPrediction, TireCompoundId } from '../../types/simulation';
import {
  COMPOUND_LIST,
  formatLapTime,
  getSetupEngineeringNotes,
} from '../../sim/physicsModel';

interface SetupPanelProps {
  setup: CarSetup;
  prediction: SetupPrediction;
  onChangeSetup: (partial: Partial<CarSetup>) => void;
  onReset: () => void;
}

export const SetupPanel: React.FC<SetupPanelProps> = ({
  setup,
  prediction,
  onChangeSetup,
  onReset,
}) => {
  const delta = prediction.deltaSec;
  const deltaSign = delta > 0.002 ? '+' : '';
  const deltaColor =
    Math.abs(delta) <= 0.005
      ? 'text-slate-300'
      : delta < 0
      ? 'text-emerald-400'
      : 'text-red-400';

  const notes = getSetupEngineeringNotes(setup, prediction);

  const renderSlider = (
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    unit: string,
    onChange: (val: number) => void,
    hint?: string
  ) => (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-slate-200">{label}</span>
        <span className="font-mono-num font-bold text-white">
          {Number.isInteger(step) ? value.toFixed(0) : value.toFixed(1)}
          <span className="ml-0.5 text-[10px] font-normal text-slate-400">{unit}</span>
        </span>
      </div>
      <input
        type="range"
        className="apex-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
      {hint && <div className="text-[10px] text-slate-400">{hint}</div>}
    </div>
  );

  return (
    <aside className="apex-panel flex h-full flex-col overflow-y-auto p-3">
      {/* Header */}
      <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2">
        <div className="flex items-center gap-1.5">
          <Sliders className="h-4 w-4 text-red-500" />
          <h2 className="font-display text-xs font-bold uppercase tracking-wider text-white">
            Car Setup
          </h2>
        </div>
        <button
          onClick={onReset}
          className="flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-200 transition hover:border-red-500/60 hover:bg-red-600/20 hover:text-white"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      </div>

      {/* Predicted Lap Time & Delta vs Baseline */}
      <div className="apex-card mb-2.5 border-red-500/25 p-2.5">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Predicted Lap
            </div>
            <div className="font-mono-num text-xl font-bold text-white">
              {formatLapTime(prediction.predictedLapTimeSec)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              vs Baseline
            </div>
            <div className={`font-mono-num text-base font-bold ${deltaColor}`}>
              {deltaSign}
              {delta.toFixed(3)}s
            </div>
          </div>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1 border-t border-white/10 pt-1.5 text-center text-[10px]">
          <div>
            <div className="text-slate-400">Top Speed</div>
            <div className="font-mono-num font-semibold text-slate-100">
              {Math.round(prediction.topSpeedKmh)} km/h
            </div>
          </div>
          <div>
            <div className="text-slate-400">Corner Avg</div>
            <div className="font-mono-num font-semibold text-slate-100">
              {Math.round(prediction.avgCornerSpeedKmh)} km/h
            </div>
          </div>
          <div>
            <div className="text-slate-400">Lock Risk</div>
            <div
              className={`font-semibold ${
                prediction.frontLockRisk === 'High'
                  ? 'text-red-400'
                  : prediction.frontLockRisk === 'Moderate'
                  ? 'text-amber-400'
                  : 'text-emerald-400'
              }`}
            >
              {prediction.frontLockRisk}
            </div>
          </div>
        </div>
      </div>

      {/* Tire Compound Selector */}
      <div className="mb-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-medium text-slate-200">Tire Compound</span>
          <span className="text-[10px] text-slate-400">Rule 3 & 7</span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {COMPOUND_LIST.map((comp) => {
            const selected = setup.tireCompound === comp.id;
            return (
              <button
                key={comp.id}
                onClick={() => onChangeSetup({ tireCompound: comp.id as TireCompoundId })}
                title={comp.description}
                className={`flex flex-col items-center rounded border py-1.5 text-[10px] font-bold transition ${
                  selected
                    ? 'border-white bg-white/15 text-white shadow'
                    : 'border-white/10 bg-[#151923] text-slate-400 hover:border-white/25 hover:text-white'
                }`}
              >
                <span
                  className="mb-1 h-2.5 w-2.5 rounded-full border border-black/40"
                  style={{ backgroundColor: comp.ringColor }}
                />
                {comp.shortCode}
              </button>
            );
          })}
        </div>
      </div>

      {/* Setup Sliders */}
      <div className="space-y-3">
        {renderSlider(
          'Front Wing Angle',
          setup.frontWingAngle,
          5,
          45,
          1,
          '°',
          (v) => onChangeSetup({ frontWingAngle: v }),
          'More angle adds front downforce & drag'
        )}
        {renderSlider(
          'Rear Wing Angle',
          setup.rearWingAngle,
          5,
          45,
          1,
          '°',
          (v) => onChangeSetup({ rearWingAngle: v }),
          'Higher angle boosts corner grip, trims top speed'
        )}
        {renderSlider(
          'Suspension Stiffness',
          setup.suspensionStiffness,
          1,
          10,
          0.5,
          '/10',
          (v) => onChangeSetup({ suspensionStiffness: v }),
          'Stiff stabilizes aero floor; soft aids wet traction'
        )}
        {renderSlider(
          'Brake Balance (Front)',
          setup.brakeBalance,
          50,
          66,
          0.5,
          '%',
          (v) => onChangeSetup({ brakeBalance: v }),
          'Above ~60% front risks front tire lockup'
        )}
        {renderSlider(
          'Tire Pressure',
          setup.tirePressure,
          18.0,
          25.0,
          0.5,
          ' PSI',
          (v) => onChangeSetup({ tirePressure: v })
        )}
        {renderSlider(
          'Track Wetness',
          setup.trackWetness,
          0,
          100,
          5,
          '%',
          (v) => onChangeSetup({ trackWetness: v }),
          setup.trackWetness === 0
            ? 'Dry track'
            : setup.trackWetness < 35
            ? 'Damp surface'
            : setup.trackWetness < 70
            ? 'Moderate rain'
            : 'Heavy standing water'
        )}
      </div>

      {/* Engineering Impact Explanation */}
      <div className="mt-3 rounded-lg border border-white/10 bg-[#141822] p-2.5">
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-white">
          <Info className="h-3.5 w-3.5 text-red-500" />
          Setup Impact Summary
        </div>
        <div className="space-y-1.5 text-[11px] leading-snug text-slate-300">
          {notes.map((n, idx) => (
            <p key={idx} className="flex gap-1.5">
              <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-red-500" />
              <span>{n}</span>
            </p>
          ))}
          {prediction.frontLockRisk === 'High' && (
            <p className="flex items-start gap-1 text-red-400">
              <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
              <span>{prediction.compoundSuitabilityNote}</span>
            </p>
          )}
          {prediction.frontLockRisk !== 'High' && (
            <p className="text-[10px] text-amber-300/90">{prediction.compoundSuitabilityNote}</p>
          )}
        </div>
      </div>
    </aside>
  );
};
