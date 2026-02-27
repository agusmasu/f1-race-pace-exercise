import { useEffect, useState } from "react";
import type { Driver, Lap } from "../types";
import { getLaps } from "../api/data";

interface LapTimeComparisonProps {
  driverA: Driver | null;
  driverB: Driver | null;
}

function formatLapTime(seconds: number | null): string {
  if (seconds == null) return "—";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toFixed(3).padStart(6, "0")}`;
}

function formatDelta(delta: number): string {
  const sign = delta < 0 ? "−" : "+";
  return `${sign}${Math.abs(delta).toFixed(3)}`;
}

export function LapTimeComparison({ driverA, driverB }: LapTimeComparisonProps) {
  const [laps, setLaps] = useState<Lap[]>([]);

  useEffect(() => {
    getLaps().then(setLaps);
  }, []);

  const lapsA = new Map<number, Lap>();
  const lapsB = new Map<number, Lap>();
  if (driverA) laps.filter((l) => l.driver_number === driverA.driver_number).forEach((l) => lapsA.set(l.lap_number, l));
  if (driverB) laps.filter((l) => l.driver_number === driverB.driver_number).forEach((l) => lapsB.set(l.lap_number, l));

  const maxLap = 56;
  const rows = Array.from({ length: maxLap }, (_, i) => i + 1).map((lap) => {
    const a = lapsA.get(lap) ?? null;
    const b = lapsB.get(lap) ?? null;
    return { lap, a, b };
  }).filter(({ a, b }) => a != null || b != null);

  return (
    <section className="mt-8">
      <h2 className="mb-4 text-lg font-semibold text-text-primary">Lap Time Comparison</h2>

      {driverA && driverB && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-border-strong text-text-secondary text-left">
                <th className="px-3 py-2 font-semibold">Lap</th>
                <th className="px-3 py-2 font-semibold" style={{ color: `#${driverA.team_colour}` }}>
                  {driverA.name_acronym} #{driverA.driver_number}
                </th>
                <th className="px-3 py-2 font-semibold" style={{ color: `#${driverB.team_colour}` }}>
                  {driverB.name_acronym} #{driverB.driver_number}
                </th>
                <th className="px-3 py-2 font-semibold">Delta (A − B)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ lap, a, b }) => {
                const timeA = a?.lap_duration ?? null;
                const timeB = b?.lap_duration ?? null;
                const delta = timeA != null && timeB != null ? timeA - timeB : null;
                const deltaClass = delta == null ? "text-text-dim" : delta < 0 ? "text-delta-faster" : "text-delta-slower";

                return (
                  <tr key={lap} className="even:bg-surface-card border-b border-border-subtle">
                    <td className="px-3 py-1.5 text-text-muted tabular-nums">{lap}</td>
                    <td className={`px-3 py-1.5 tabular-nums ${a?.is_pit_out_lap ? "text-text-muted" : "text-text-primary"}`}>
                      {formatLapTime(timeA)}{a?.is_pit_out_lap ? " (pit out)" : ""}
                    </td>
                    <td className={`px-3 py-1.5 tabular-nums ${b?.is_pit_out_lap ? "text-text-muted" : "text-text-primary"}`}>
                      {formatLapTime(timeB)}{b?.is_pit_out_lap ? " (pit out)" : ""}
                    </td>
                    <td className={`px-3 py-1.5 tabular-nums ${deltaClass} ${delta != null ? "font-semibold" : ""}`}>
                      {delta != null ? formatDelta(delta) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {(!driverA || !driverB) && (
        <p className="text-text-ghost italic">Select two drivers to compare lap times.</p>
      )}
    </section>
  );
}
