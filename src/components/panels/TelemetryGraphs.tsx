import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CarSetup, TelemetryChartPoint } from '../../types/simulation';
import { TIRE_COMPOUNDS } from '../../sim/physicsModel';

interface TelemetryGraphsProps {
  history: TelemetryChartPoint[];
  setup: CarSetup;
}

export const TelemetryGraphs: React.FC<TelemetryGraphsProps> = ({ history, setup }) => {
  const compound = TIRE_COMPOUNDS[setup.tireCompound];

  return (
    <div className="apex-panel grid h-full grid-cols-1 gap-2.5 p-2.5 md:grid-cols-3">
      {/* 1. Speed Graph */}
      <div className="apex-card flex flex-col px-2.5 py-2">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-200">Speed Trace</span>
          <span className="font-mono-num text-[10px] text-sky-400">km/h (10 Hz)</span>
        </div>
        <div className="min-h-0 flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={history} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
              <defs>
                <linearGradient id="speedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="timeLabel" hide />
              <YAxis domain={[0, 350]} tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid rgba(255,255,255,0.12)',
                  fontSize: '11px',
                }}
              />
              <Area
                type="monotone"
                dataKey="speedKmh"
                name="Speed"
                stroke="#38bdf8"
                strokeWidth={2}
                fill="url(#speedGrad)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. Throttle & Brake Graph */}
      <div className="apex-card flex flex-col px-2.5 py-2">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-200">Throttle & Brake</span>
          <span className="text-[10px] text-slate-400">
            <span className="text-emerald-400">THR</span> / <span className="text-red-400">BRK</span>
          </span>
        </div>
        <div className="min-h-0 flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="timeLabel" hide />
              <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid rgba(255,255,255,0.12)',
                  fontSize: '11px',
                }}
              />
              <Line
                type="monotone"
                dataKey="throttle"
                name="Throttle %"
                stroke="#22c55e"
                strokeWidth={1.8}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="brake"
                name="Brake %"
                stroke="#ef4444"
                strokeWidth={1.8}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 3. Tire Temperatures Graph with Optimal Window */}
      <div className="apex-card flex flex-col px-2.5 py-2">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-200">Tire Temperatures</span>
          <span className="text-[10px] text-emerald-400">
            Opt {compound.optimalTempMin}–{compound.optimalTempMax}°C
          </span>
        </div>
        <div className="min-h-0 flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="timeLabel" hide />
              <YAxis domain={[35, 135]} tick={{ fill: '#64748b', fontSize: 10 }} />
              <ReferenceArea
                y1={compound.optimalTempMin}
                y2={compound.optimalTempMax}
                fill="#22c55e"
                fillOpacity={0.12}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid rgba(255,255,255,0.12)',
                  fontSize: '11px',
                }}
              />
              <Line
                type="monotone"
                dataKey="tireTempFL"
                name="Front L °C"
                stroke="#f59e0b"
                strokeWidth={1.7}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="tireTempRL"
                name="Rear L °C"
                stroke="#a855f7"
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="tireTempAvg"
                name="Avg °C"
                stroke="#f8fafc"
                strokeWidth={1.6}
                strokeDasharray="3 2"
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
