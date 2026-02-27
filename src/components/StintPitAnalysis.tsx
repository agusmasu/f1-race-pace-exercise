import { useEffect, useState } from "react";
import type { Driver, Lap, PitStop, Stint } from "../types";
import { getLaps, getPitStops, getStints } from "../api/data";

const OUTLIER_THRESHOLD = 120; // seconds — captures safety car laps (~120-170s)

export interface StintPitAnalysisProps {
  driverA: Driver;
  driverB: Driver;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = (seconds % 60).toFixed(3).padStart(6, "0");
  return `${mins}:${secs}`;
}

function isOutlierLap(lap: Lap, pitStopLapNumbers: Set<number>): boolean {
  if (lap.lap_duration === null) return true;
  if (lap.is_pit_out_lap) return true;
  if (pitStopLapNumbers.has(lap.lap_number)) return true;
  if (lap.lap_duration > OUTLIER_THRESHOLD) return true;
  return false;
}

function computeStintAvg(
  stint: Stint,
  laps: Lap[],
  pitStopLapNumbers: Set<number>
): { avg: number | null; excluded: number } {
  const stintLaps = laps.filter(
    (l) => l.lap_number >= stint.lap_start && l.lap_number <= stint.lap_end
  );
  const validLaps = stintLaps.filter((l) => !isOutlierLap(l, pitStopLapNumbers));
  const excluded = stintLaps.length - validLaps.length;
  if (validLaps.length === 0) return { avg: null, excluded };
  const sum = validLaps.reduce((acc, l) => acc + (l.lap_duration as number), 0);
  return { avg: sum / validLaps.length, excluded };
}

const COMPOUND_COLORS: Record<string, string> = {
  SOFT: "#e8002d",
  MEDIUM: "#ffd700",
  HARD: "#f0f0f0",
  INTERMEDIATE: "#39b54a",
  WET: "#0067ff",
};

const thClass = "text-left px-2 py-1.5 font-medium border-b border-border-strong";
const tdClass = "px-2 py-1.5";

interface DriverPanelProps {
  driver: Driver;
  laps: Lap[];
  pitStops: PitStop[];
  stints: Stint[];
}

function DriverPanel({ driver, laps, pitStops, stints }: DriverPanelProps) {
  const color = `#${driver.team_colour}`;
  const pitStopLapNumbers = new Set(pitStops.map((p) => p.lap_number));

  return (
    <div className="flex-1 min-w-0">
      {/* Driver header */}
      <div
        className="pl-3 mb-4"
        style={{ borderLeft: `4px solid ${color}` }}
      >
        <div className="text-lg font-bold">
          #{driver.driver_number} {driver.first_name} {driver.last_name}
        </div>
        <div className="text-xs text-text-muted">{driver.team_name}</div>
      </div>

      {/* Pit Stops */}
      <section className="mb-6">
        <h3 className="text-xs uppercase tracking-wider text-text-secondary mb-2">
          Pit Stops
        </h3>
        {pitStops.length === 0 ? (
          <div className="text-text-dim text-sm">No pit stops</div>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="text-text-muted">
                <th className={thClass}>Lap</th>
                <th className={thClass}>Pit Lane</th>
                <th className={thClass}>Tire Change</th>
              </tr>
            </thead>
            <tbody>
              {pitStops.map((ps) => (
                <tr key={ps.lap_number} className="border-b border-border-subtle">
                  <td className={tdClass}>{ps.lap_number}</td>
                  <td className={tdClass}>
                    {ps.pit_duration != null ? `${ps.pit_duration.toFixed(1)}s` : "—"}
                  </td>
                  <td className={tdClass}>
                    {ps.stop_duration != null ? `${ps.stop_duration.toFixed(1)}s` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Stints */}
      <section>
        <h3 className="text-xs uppercase tracking-wider text-text-secondary mb-2">
          Stints
        </h3>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-text-muted">
              <th className={thClass}>#</th>
              <th className={thClass}>Laps</th>
              <th className={thClass}>Compound</th>
              <th className={thClass}>Avg Pace</th>
              <th className={`${thClass} text-text-ghost`}>Excl.</th>
            </tr>
          </thead>
          <tbody>
            {stints.map((stint) => {
              const { avg, excluded } = computeStintAvg(stint, laps, pitStopLapNumbers);
              const compoundColor = COMPOUND_COLORS[stint.compound] ?? "#ccc";
              return (
                <tr key={stint.stint_number} className="border-b border-border-subtle">
                  <td className={tdClass}>{stint.stint_number}</td>
                  <td className={tdClass}>
                    {stint.lap_start}–{stint.lap_end}
                  </td>
                  <td className={tdClass}>
                    <span
                      className="inline-block rounded px-1.5 text-xs font-semibold"
                      style={{
                        background: compoundColor,
                        color: stint.compound === "HARD" || stint.compound === "MEDIUM" ? "#111" : "#fff",
                      }}
                    >
                      {stint.compound.charAt(0)}
                    </span>
                    <span className="ml-1.5 text-text-secondary">{stint.compound}</span>
                  </td>
                  <td className={`${tdClass} tabular-nums`}>
                    {avg != null ? formatTime(avg) : "—"}
                  </td>
                  <td className={`${tdClass} text-text-ghost text-xs`}>
                    {excluded > 0 ? `${excluded} laps` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}

export function StintPitAnalysis({ driverA, driverB }: StintPitAnalysisProps) {
  const [laps, setLaps] = useState<Lap[]>([]);
  const [pitStops, setPitStops] = useState<PitStop[]>([]);
  const [stints, setStints] = useState<Stint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([getLaps(), getPitStops(), getStints()])
      .then(([allLaps, allPitStops, allStints]) => {
        setLaps(allLaps);
        setPitStops(allPitStops);
        setStints(allStints);
        setLoading(false);
      })
      .catch((err) => {
        setError(String(err));
        setLoading(false);
      });
  }, []);

  if (loading) {
    return <div className="text-text-dim p-4">Loading stint data…</div>;
  }

  if (error) {
    return <div className="text-f1-red p-4">Error: {error}</div>;
  }

  const lapsA = laps.filter((l) => l.driver_number === driverA.driver_number);
  const lapsB = laps.filter((l) => l.driver_number === driverB.driver_number);
  const pitsA = pitStops.filter((p) => p.driver_number === driverA.driver_number);
  const pitsB = pitStops.filter((p) => p.driver_number === driverB.driver_number);
  const stintsA = stints
    .filter((s) => s.driver_number === driverA.driver_number)
    .sort((a, b) => a.stint_number - b.stint_number);
  const stintsB = stints
    .filter((s) => s.driver_number === driverB.driver_number)
    .sort((a, b) => a.stint_number - b.stint_number);

  return (
    <div className="bg-surface-card rounded-lg p-6 text-text-primary mt-6">
      <h2 className="mb-5 text-base uppercase tracking-widest text-text-secondary">
        Pit Stops &amp; Stint Analysis
      </h2>
      <p className="mb-5 text-[0.78rem] text-text-ghost">
        Averages exclude pit-in/pit-out laps and safety car laps (&gt;{OUTLIER_THRESHOLD}s).
      </p>
      <div className="flex gap-8">
        <DriverPanel driver={driverA} laps={lapsA} pitStops={pitsA} stints={stintsA} />
        <div className="w-px bg-border-faint shrink-0" />
        <DriverPanel driver={driverB} laps={lapsB} pitStops={pitsB} stints={stintsB} />
      </div>
    </div>
  );
}
