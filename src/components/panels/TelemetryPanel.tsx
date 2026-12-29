import React from 'react';
import { Activity, AlertTriangle, Flame, Fuel, Timer } from 'lucide-react';
import { CarSetup, TelemetrySnapshot } from '../../types/simulation';
import {
  formatLapTime,
  formatSectorTime,
  TIRE_COMPOUNDS,
} from '../../sim/physicsModel';

interface TelemetryPanelProps {
  telemetry: TelemetrySnapshot;
  setup: CarSetup;
}

export const TelemetryPanel: React.FC<TelemetryPanelProps> = ({ telemetry, setup }) => {
  const compound = TIRE_COMPOUNDS[setup.tireCompound];
  const rpmPct = Math.min(100, Math.max(0, ((telemetry.rpm - 4000) / 8600) * 100));

  const getTempColor = (temp: number) => {
    if (temp < compound.optimalTempMin - 4) return 'text-sky-400 border-sky-500/40 bg-sky-500/10';
    if (temp > compound.optimalTempMax + 4) return 'text-red-400 border-red-500/50 bg-red-500/15';
    return 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10';
  };

  const renderSectorBadge = (idx: 0 | 1 | 2, label: string) => {
    const t = telemetry.sectorTimes[idx];
    const best = telemetry.bestSectorTimes[idx];
    const isBest = t !== null && best !== null && Math.abs(t - best) < 0.002;
    const isActive = telemetry.currentSector === idx + 1;

    return (
      <div
        key={label}
        className={`rounded border px-2 py-1.5 text-center ${
          isActive
            ? 'border-red-500/50 bg-red-500/10'
            : 'border-white/10 bg-[#141822]'
        }`}
      >
        <div className="text-[10px] font-semibold text-slate-400">{label}</div>
        <div
          className={`font-mono-num text-xs font-bold ${
            isBest ? 'text-purple-400' : t !== null ? 'text-emerald-300' : 'text-slate-500'
          }`}
        >
          {formatSectorTime(t)}
        </div>
      </div>
    );
  };

  return (
    <aside className="apex-panel flex h-full flex-col overflow-y-auto p-3">
      {/* Header */}
      <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2">
        <div className="flex items-center gap-1.5">
          <Activity className="h-4 w-4 text-red-500" />
          <h2 className="font-display text-xs font-bold uppercase tracking-wider text-white">
            Live Telemetry
          </h2>
        </div>
        <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-amber-300">
          Simulated
        </span>
      </div>

      {/* Speed, Gear & RPM */}
      <div className="apex-card mb-2.5 p-2.5">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Speed</div>
            <div className="font-mono-num text-2xl font-bold leading-none text-white">
              {Math.round(telemetry.speedKmh)}
              <span className="ml-1 text-[11px] font-normal text-slate-400">km/h</span>
            </div>
          </div>
          <div className="text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Gear</div>
            <div className="font-mono-num text-2xl font-bold leading-none text-red-500">
              {telemetry.gear}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">RPM</div>
            <div className="font-mono-num text-sm font-semibold text-slate-200">
              {Math.round(telemetry.rpm).toLocaleString()}
            </div>
          </div>
        </div>

        {/* Rev Shift LED Bar */}
        <div className="mt-2 grid grid-cols-12 gap-1">
          {Array.from({ length: 12 }).map((_, i) => {
            const threshold = ((i + 1) / 12) * 100;
            const active = rpmPct >= threshold - 4;
            const color =
              i < 5 ? 'bg-emerald-500' : i < 9 ? 'bg-amber-400' : 'bg-red-500';
            return (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-colors ${
                  active ? color : 'bg-slate-800'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Throttle, Brake & G-Forces */}
      <div className="apex-card mb-2.5 space-y-2 p-2.5">
        <div>
          <div className="mb-1 flex justify-between text-[11px]">
            <span className="text-slate-400">Throttle</span>
            <span className="font-mono-num font-semibold text-emerald-400">
              {Math.round(telemetry.throttle)}%
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-500 transition-[width] duration-75"
              style={{ width: `${Math.min(100, telemetry.throttle)}%` }}
            />
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1 text-slate-400">
              Braking
              {telemetry.frontLockup && (
                <span className="inline-flex items-center gap-0.5 rounded bg-red-600/90 px-1 py-0.2 text-[9px] font-bold text-white">
                  <AlertTriangle className="h-2.5 w-2.5" /> LOCK
                </span>
              )}
            </span>
            <span className="font-mono-num font-semibold text-red-400">
              {Math.round(telemetry.brake)}%
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-red-500 transition-[width] duration-75"
              style={{ width: `${Math.min(100, telemetry.brake)}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-2 text-[11px]">
          <div>
            <div className="text-[10px] text-slate-400">Longitudinal Accel</div>
            <div className="font-mono-num font-semibold text-slate-100">
              {telemetry.longitudinalG >= 0 ? '+' : ''}
              {telemetry.longitudinalG.toFixed(2)} G
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-slate-400">Lateral Cornering</div>
            <div className="font-mono-num font-semibold text-slate-100">
              {Math.abs(telemetry.lateralG).toFixed(2)} G
            </div>
          </div>
        </div>
      </div>

      {/* Tire Temperatures & Wear */}
      <div className="apex-card mb-2.5 p-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-200">
            <Flame className="h-3.5 w-3.5 text-amber-400" />
            Tire Temps
          </span>
          <span className="text-[10px] text-slate-400">
            Target {compound.optimalTempMin}–{compound.optimalTempMax}°C
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {[
            { label: 'FL', val: telemetry.tireTempFL },
            { label: 'FR', val: telemetry.tireTempFR },
            { label: 'RL', val: telemetry.tireTempRL },
            { label: 'RR', val: telemetry.tireTempRR },
          ].map((t) => (
            <div
              key={t.label}
              className={`flex items-center justify-between rounded border px-2 py-1 text-[11px] ${getTempColor(
                t.val
              )}`}
            >
              <span className="font-semibold opacity-80">{t.label}</span>
              <span className="font-mono-num font-bold">{t.val.toFixed(0)}°C</span>
            </div>
          ))}
        </div>

        {/* Tire Wear & Fuel */}
        <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2">
          <div>
            <div className="mb-1 flex justify-between text-[11px]">
              <span className="text-slate-400">Tire Wear ({compound.shortCode})</span>
              <span className="font-mono-num font-semibold text-slate-200">
                {telemetry.tireWearPct.toFixed(1)}% worn
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all ${
                  telemetry.tireWearPct > 70
                    ? 'bg-red-500'
                    : telemetry.tireWearPct > 40
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.max(3, telemetry.tireGripRemainingPct)}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1 text-slate-400">
              <Fuel className="h-3 w-3 text-slate-400" />
              Fuel Load
            </span>
            <span className="font-mono-num font-semibold text-slate-100">
              {telemetry.fuelKg.toFixed(1)} kg
            </span>
          </div>
        </div>
      </div>

      {/* Lap & Sector Times */}
      <div className="apex-card p-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-200">
            <Timer className="h-3.5 w-3.5 text-red-500" />
            Timing & Sectors
          </span>
          <span className="font-mono-num text-[11px] font-semibold text-slate-300">
            LAP {telemetry.currentLap}
          </span>
        </div>

        <div className="space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">Current</span>
            <span className="font-mono-num font-bold text-white">
              {formatLapTime(telemetry.currentLapTimeSec)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Last Lap</span>
            <span className="font-mono-num font-semibold text-slate-200">
              {formatLapTime(telemetry.lastLapTimeSec)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Best Lap</span>
            <span className="font-mono-num font-semibold text-purple-400">
              {formatLapTime(telemetry.bestLapTimeSec)}
            </span>
          </div>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {renderSectorBadge(0, 'S1')}
          {renderSectorBadge(1, 'S2')}
          {renderSectorBadge(2, 'S3')}
        </div>
      </div>
    </aside>
  );
};
