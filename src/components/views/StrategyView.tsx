import React, { useMemo } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Flag,
  CloudRain,
  Trophy,
  Wand2,
  AlertTriangle,
  Sun,
  CloudDrizzle,
} from 'lucide-react';
import {
  CarSetup,
  OptimizerResult,
  RaceStrategyPlan,
  TireCompoundId,
  WeatherConfig,
  WeatherScenarioId,
} from '../../types/simulation';
import {
  COMPOUND_LIST,
  evaluateRaceStrategy,
  formatRaceTime,
  getWeatherAtLap,
  optimizeRaceStrategies,
  TIRE_COMPOUNDS,
} from '../../sim/physicsModel';

interface StrategyViewProps {
  setup: CarSetup;
  raceLaps: number;
  onChangeRaceLaps: (laps: number) => void;
  weather: WeatherConfig;
  onChangeWeather: (weather: WeatherConfig) => void;
  strategies: RaceStrategyPlan[];
  onChangeStrategy: (index: number, updated: RaceStrategyPlan) => void;
  optimizerResult: OptimizerResult | null;
  onSetOptimizerResult: (res: OptimizerResult | null) => void;
}

export function buildWeatherPreset(id: WeatherScenarioId, raceLaps: number): WeatherConfig {
  const mid = Math.round(raceLaps * 0.45);
  const peak = Math.round(raceLaps * 0.58);
  const end = Math.round(raceLaps * 0.82);

  switch (id) {
    case 'dry':
      return {
        scenarioId: 'dry',
        startWetness: 0,
        peakWetness: 0,
        endWetness: 0,
        rainStartLap: mid,
        rainPeakLap: peak,
        rainEndLap: end,
      };
    case 'mid-shower':
      return {
        scenarioId: 'mid-shower',
        startWetness: 0,
        peakWetness: 55,
        endWetness: 10,
        rainStartLap: Math.max(3, Math.round(raceLaps * 0.3)),
        rainPeakLap: Math.round(raceLaps * 0.55),
        rainEndLap: Math.round(raceLaps * 0.85),
      };
    case 'drying':
      return {
        scenarioId: 'drying',
        startWetness: 65,
        peakWetness: 45,
        endWetness: 0,
        rainStartLap: 1,
        rainPeakLap: Math.round(raceLaps * 0.25),
        rainEndLap: Math.round(raceLaps * 0.55),
      };
    case 'heavy-rain':
      return {
        scenarioId: 'heavy-rain',
        startWetness: 70,
        peakWetness: 92,
        endWetness: 75,
        rainStartLap: 1,
        rainPeakLap: Math.round(raceLaps * 0.5),
        rainEndLap: raceLaps,
      };
    default:
      return {
        scenarioId: 'custom',
        startWetness: 0,
        peakWetness: 50,
        endWetness: 0,
        rainStartLap: mid,
        rainPeakLap: peak,
        rainEndLap: end,
      };
  }
}

export const StrategyView: React.FC<StrategyViewProps> = ({
  setup,
  raceLaps,
  onChangeRaceLaps,
  weather,
  onChangeWeather,
  strategies,
  onChangeStrategy,
  optimizerResult,
  onSetOptimizerResult,
}) => {
  const evaluations = useMemo(
    () => strategies.map((plan) => evaluateRaceStrategy(plan, raceLaps, setup, weather)),
    [strategies, raceLaps, setup, weather]
  );

  const fastestIdx = useMemo(() => {
    let bestI = 0;
    for (let i = 1; i < evaluations.length; i++) {
      if (evaluations[i].totalTimeSec < evaluations[bestI].totalTimeSec) bestI = i;
    }
    return bestI;
  }, [evaluations]);

  const fastestTime = evaluations[fastestIdx]?.totalTimeSec ?? 0;

  // Lap-by-lap gap vs Fastest Plan (seconds behind/ahead)
  const gapChartData = useMemo(() => {
    const winnerLaps = evaluations[fastestIdx]?.laps ?? [];
    const rows: Record<string, number | string>[] = [];

    for (let i = 0; i < raceLaps; i++) {
      const lapNum = i + 1;
      const winCum = winnerLaps[i]?.cumulativeTimeSec ?? 0;
      const row: Record<string, number | string> = {
        lap: lapNum,
        wetness: Math.round(getWeatherAtLap(lapNum, raceLaps, weather)),
      };
      strategies.forEach((plan, sIdx) => {
        const cum = evaluations[sIdx]?.laps[i]?.cumulativeTimeSec ?? 0;
        // Negative = ahead on track at that moment; Positive = behind overall winner
        row[plan.id] = Number((cum - winCum).toFixed(2));
      });
      rows.push(row);
    }
    return rows;
  }, [evaluations, fastestIdx, raceLaps, strategies, weather]);

  const handleRunOptimizer = () => {
    const res = optimizeRaceStrategies(raceLaps, setup, weather);
    onSetOptimizerResult(res);
  };

  const applyOptimizedPlan = (targetIdx: number, source: 'one-stop' | 'two-stop') => {
    if (!optimizerResult) return;
    const picked = source === 'one-stop' ? optimizerResult.bestOneStop.plan : optimizerResult.bestTwoStop.plan;
    const existing = strategies[targetIdx];
    onChangeStrategy(targetIdx, {
      ...picked,
      id: existing.id,
      name: existing.name,
      color: existing.color,
    });
  };

  const renderCompoundSelect = (
    value: TireCompoundId,
    onChange: (c: TireCompoundId) => void
  ) => (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as TireCompoundId)}
      className="w-full rounded border border-white/15 bg-[#0f131b] px-2 py-1 text-[11px] font-medium text-white outline-none focus:border-red-500"
    >
      {COMPOUND_LIST.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-y-auto rounded-lg bg-[#0d1016] p-3">
      {/* Top Bar: Race Distance, Weather & Optimizer */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#131722] px-3 py-2">
        <div className="flex items-center gap-2">
          <Flag className="h-4 w-4 text-red-500" />
          <span className="font-display text-xs font-bold uppercase tracking-wider text-white">
            RACE STRATEGY PLANNER
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Race Distance */}
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Distance:</span>
            <input
              type="range"
              className="apex-slider w-24"
              min={15}
              max={60}
              step={1}
              value={raceLaps}
              onChange={(e) => {
                const nextLaps = parseInt(e.target.value, 10);
                onChangeRaceLaps(nextLaps);
                if (weather.scenarioId !== 'custom') {
                  onChangeWeather(buildWeatherPreset(weather.scenarioId, nextLaps));
                }
                onSetOptimizerResult(null);
              }}
            />
            <span className="font-mono-num font-bold text-white">{raceLaps} Laps</span>
          </div>

          {/* Weather Presets */}
          <div className="flex items-center gap-1 rounded border border-white/10 bg-[#0d1017] p-0.5 text-[11px]">
            {(
              [
                { id: 'dry', label: 'Dry', icon: Sun },
                { id: 'mid-shower', label: 'Shower', icon: CloudDrizzle },
                { id: 'drying', label: 'Drying', icon: CloudRain },
                { id: 'heavy-rain', label: 'Wet', icon: CloudRain },
              ] as const
            ).map((preset) => {
              const Icon = preset.icon;
              const active = weather.scenarioId === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => {
                    onChangeWeather(buildWeatherPreset(preset.id, raceLaps));
                    onSetOptimizerResult(null);
                  }}
                  className={`flex items-center gap-1 rounded px-2 py-1 font-medium transition ${
                    active ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Optimizer Button */}
          <button
            onClick={handleRunOptimizer}
            className="flex items-center gap-1.5 rounded bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-[0_0_16px_rgba(225,6,0,0.45)] transition hover:bg-red-500"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Optimize 1-Stop &amp; 2-Stop
          </button>
        </div>
      </div>

      {/* Custom Weather Timeline Fine Controls */}
      <div className="grid grid-cols-2 gap-2 rounded-lg border border-white/10 bg-[#121620] px-3 py-2 text-[11px] sm:grid-cols-4">
        <div>
          <div className="flex justify-between text-slate-400">
            <span>Start Wetness</span>
            <span className="font-mono-num text-sky-300">{weather.startWetness}%</span>
          </div>
          <input
            type="range"
            className="apex-slider mt-1"
            min={0}
            max={100}
            step={5}
            value={weather.startWetness}
            onChange={(e) =>
              onChangeWeather({
                ...weather,
                scenarioId: 'custom',
                startWetness: parseInt(e.target.value, 10),
              })
            }
          />
        </div>
        <div>
          <div className="flex justify-between text-slate-400">
            <span>Peak Rain</span>
            <span className="font-mono-num text-sky-300">{weather.peakWetness}%</span>
          </div>
          <input
            type="range"
            className="apex-slider mt-1"
            min={0}
            max={100}
            step={5}
            value={weather.peakWetness}
            onChange={(e) =>
              onChangeWeather({
                ...weather,
                scenarioId: 'custom',
                peakWetness: parseInt(e.target.value, 10),
              })
            }
          />
        </div>
        <div>
          <div className="flex justify-between text-slate-400">
            <span>End Wetness</span>
            <span className="font-mono-num text-sky-300">{weather.endWetness}%</span>
          </div>
          <input
            type="range"
            className="apex-slider mt-1"
            min={0}
            max={100}
            step={5}
            value={weather.endWetness}
            onChange={(e) =>
              onChangeWeather({
                ...weather,
                scenarioId: 'custom',
                endWetness: parseInt(e.target.value, 10),
              })
            }
          />
        </div>
        <div>
          <div className="flex justify-between text-slate-400">
            <span>Rain Peak Lap</span>
            <span className="font-mono-num text-sky-300">Lap {weather.rainPeakLap}</span>
          </div>
          <input
            type="range"
            className="apex-slider mt-1"
            min={2}
            max={Math.max(3, raceLaps - 1)}
            step={1}
            value={Math.min(raceLaps - 1, weather.rainPeakLap)}
            onChange={(e) => {
              const pLap = parseInt(e.target.value, 10);
              onChangeWeather({
                ...weather,
                scenarioId: 'custom',
                rainPeakLap: pLap,
                rainStartLap: Math.max(1, pLap - Math.round(raceLaps * 0.2)),
                rainEndLap: Math.min(raceLaps, pLap + Math.round(raceLaps * 0.25)),
              });
            }}
          />
        </div>
      </div>

      {/* Optimizer Recommendation Banner */}
      {optimizerResult && (
        <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 p-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-emerald-300">
              <Wand2 className="h-4 w-4" />
              Optimizer Search Complete —{' '}
              {optimizerResult.overallWinner === 'one-stop' ? '1-Stop Wins' : '2-Stop Wins'}
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <button
                onClick={() => applyOptimizedPlan(0, 'one-stop')}
                className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-200 hover:bg-emerald-500/30"
              >
                Load Best 1-Stop ({formatRaceTime(optimizerResult.bestOneStop.eval.totalTimeSec)}) → Plan A
              </button>
              <button
                onClick={() => applyOptimizedPlan(1, 'two-stop')}
                className="rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 font-medium text-sky-200 hover:bg-sky-500/30"
              >
                Load Best 2-Stop ({formatRaceTime(optimizerResult.bestTwoStop.eval.totalTimeSec)}) → Plan B
              </button>
            </div>
          </div>
          <p className="mt-1 text-[11px] text-slate-300">{optimizerResult.explanation}</p>
        </div>
      )}

      {/* Three Strategy Comparison Cards */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-3">
        {strategies.map((plan, idx) => {
          const ev = evaluations[idx];
          const isFastest = idx === fastestIdx;
          const delta = ev.totalTimeSec - fastestTime;
          const p1Max = Math.max(3, plan.stopCount === 2 ? plan.pitLap2 - 3 : raceLaps - 2);
          const p2Min = Math.min(raceLaps - 2, plan.pitLap1 + 3);

          return (
            <div
              key={plan.id}
              className={`rounded-lg border p-2.5 transition ${
                isFastest
                  ? 'border-emerald-500/60 bg-emerald-950/15 shadow-[0_0_20px_rgba(16,185,129,0.12)]'
                  : 'border-white/10 bg-[#131722]'
              }`}
            >
              {/* Card Header */}
              <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: plan.color }}
                  />
                  <span className="font-display text-xs font-bold text-white">{plan.name}</span>
                </div>
                {isFastest ? (
                  <span className="flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    <Trophy className="h-3 w-3" /> FASTEST PLAN
                  </span>
                ) : (
                  <span className="font-mono-num text-xs font-semibold text-red-400">
                    +{delta.toFixed(2)}s
                  </span>
                )}
              </div>

              {/* Predicted Total Time */}
              <div className="mb-2 flex items-baseline justify-between">
                <div>
                  <div className="text-[10px] text-slate-400">Predicted Finish</div>
                  <div className="font-mono-num text-lg font-bold text-white">
                    {formatRaceTime(ev.totalTimeSec)}
                  </div>
                </div>
                <div className="text-right text-[10px] text-slate-400">
                  <div>Avg {ev.avgLapTimeSec.toFixed(2)}s/lap</div>
                  <div>Pit loss {ev.pitLossTotalSec.toFixed(1)}s</div>
                </div>
              </div>

              {/* Stop Count Selector */}
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Pit Stops</span>
                <div className="flex overflow-hidden rounded border border-white/10 bg-[#0d1017]">
                  {([0, 1, 2] as const).map((sc) => (
                    <button
                      key={sc}
                      onClick={() =>
                        onChangeStrategy(idx, {
                          ...plan,
                          stopCount: sc,
                          pitLap1: Math.min(Math.max(3, plan.pitLap1), Math.max(4, raceLaps - 5)),
                          pitLap2: Math.min(raceLaps - 2, Math.max(plan.pitLap1 + 3, plan.pitLap2)),
                        })
                      }
                      className={`px-2 py-0.5 font-semibold ${
                        plan.stopCount === sc
                          ? 'bg-red-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {sc}-Stop
                    </button>
                  ))}
                </div>
              </div>

              {/* Stint Compounds & Pit Laps */}
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="w-14 shrink-0 text-slate-400">Stint 1</span>
                  {renderCompoundSelect(plan.stint1Compound, (c) =>
                    onChangeStrategy(idx, { ...plan, stint1Compound: c })
                  )}
                </div>

                {plan.stopCount >= 1 && (
                  <>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-slate-400">Pit 1 Lap</span>
                      <input
                        type="range"
                        className="apex-slider flex-1"
                        min={2}
                        max={p1Max}
                        step={1}
                        value={Math.min(p1Max, plan.pitLap1)}
                        onChange={(e) => {
                          const p1 = parseInt(e.target.value, 10);
                          onChangeStrategy(idx, {
                            ...plan,
                            pitLap1: p1,
                            pitLap2: Math.max(p1 + 3, plan.pitLap2),
                          });
                        }}
                      />
                      <span className="font-mono-num w-10 text-right font-bold text-white">
                        L{Math.min(p1Max, plan.pitLap1)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-14 shrink-0 text-slate-400">Stint 2</span>
                      {renderCompoundSelect(plan.stint2Compound, (c) =>
                        onChangeStrategy(idx, { ...plan, stint2Compound: c })
                      )}
                    </div>
                  </>
                )}

                {plan.stopCount >= 2 && (
                  <>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-slate-400">Pit 2 Lap</span>
                      <input
                        type="range"
                        className="apex-slider flex-1"
                        min={p2Min}
                        max={raceLaps - 2}
                        step={1}
                        value={Math.max(p2Min, Math.min(raceLaps - 2, plan.pitLap2))}
                        onChange={(e) =>
                          onChangeStrategy(idx, {
                            ...plan,
                            pitLap2: parseInt(e.target.value, 10),
                          })
                        }
                      />
                      <span className="font-mono-num w-10 text-right font-bold text-white">
                        L{Math.max(p2Min, Math.min(raceLaps - 2, plan.pitLap2))}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-14 shrink-0 text-slate-400">Stint 3</span>
                      {renderCompoundSelect(plan.stint3Compound, (c) =>
                        onChangeStrategy(idx, { ...plan, stint3Compound: c })
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Stint Visual Bar */}
              <div className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
                {plan.stopCount === 0 && (
                  <div
                    className="h-full w-full"
                    style={{ backgroundColor: TIRE_COMPOUNDS[plan.stint1Compound].color }}
                  />
                )}
                {plan.stopCount === 1 && (
                  <>
                    <div
                      className="h-full border-r border-black"
                      style={{
                        width: `${(plan.pitLap1 / raceLaps) * 100}%`,
                        backgroundColor: TIRE_COMPOUNDS[plan.stint1Compound].color,
                      }}
                    />
                    <div
                      className="h-full flex-1"
                      style={{ backgroundColor: TIRE_COMPOUNDS[plan.stint2Compound].color }}
                    />
                  </>
                )}
                {plan.stopCount === 2 && (
                  <>
                    <div
                      className="h-full border-r border-black"
                      style={{
                        width: `${(plan.pitLap1 / raceLaps) * 100}%`,
                        backgroundColor: TIRE_COMPOUNDS[plan.stint1Compound].color,
                      }}
                    />
                    <div
                      className="h-full border-r border-black"
                      style={{
                        width: `${((plan.pitLap2 - plan.pitLap1) / raceLaps) * 100}%`,
                        backgroundColor: TIRE_COMPOUNDS[plan.stint2Compound].color,
                      }}
                    />
                    <div
                      className="h-full flex-1"
                      style={{ backgroundColor: TIRE_COMPOUNDS[plan.stint3Compound].color }}
                    />
                  </>
                )}
              </div>

              {ev.warning && (
                <div className="mt-2 flex items-center gap-1 text-[10px] text-amber-300">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span>{ev.warning}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Lap-by-Lap Gap Graph */}
      <div className="flex min-h-[200px] flex-1 flex-col rounded-lg border border-white/10 bg-[#131722] p-3">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-white">
            Lap-by-Lap Gap vs Fastest Plan (seconds; negative = ahead on track)
          </span>
          <span className="text-[11px] text-slate-400">
            Pit stop jumps appear as upward spikes; fresh-tire pace pulls the line back down
          </span>
        </div>
        <div className="min-h-0 flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={gapChartData} margin={{ top: 8, right: 14, left: -12, bottom: 2 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis
                dataKey="lap"
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                label={{ value: 'Lap', position: 'insideBottomRight', offset: -2, fill: '#64748b', fontSize: 10 }}
              />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} unit="s" />
              <ReferenceLine y={0} stroke="#10b981" strokeDasharray="4 4" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid rgba(255,255,255,0.14)',
                  fontSize: '11px',
                }}
                formatter={(value: number, name: string) => {
                  const strat = strategies.find((s) => s.id === name);
                  if (name === 'wetness') return [`${value}%`, 'Track Wetness'];
                  return [`${value >= 0 ? '+' : ''}${value.toFixed(2)}s`, strat?.name ?? name];
                }}
                labelFormatter={(lap) => `Lap ${lap}`}
              />
              <Legend
                wrapperStyle={{ fontSize: '11px' }}
                formatter={(value) => strategies.find((s) => s.id === value)?.name ?? value}
              />
              {strategies.map((plan) => (
                <Line
                  key={plan.id}
                  type="monotone"
                  dataKey={plan.id}
                  name={plan.id}
                  stroke={plan.color}
                  strokeWidth={2.2}
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
