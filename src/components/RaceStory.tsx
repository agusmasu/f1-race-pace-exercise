import { useEffect, useMemo, useState } from "react";
import type { Driver, Lap, PitStop, Stint } from "../types";
import { getLaps, getPitStops, getStints } from "../api/data";

// ── Types ─────────────────────────────────────────────────────────────────────

interface RaceStoryProps {
  driverA: Driver | null;
  driverB: Driver | null;
}

interface AllData {
  laps: Lap[];
  pitStops: PitStop[];
  stints: Stint[];
}

interface GapPoint {
  lap: number;
  gap: number; // positive = driverA ahead cumulatively
}

interface StintSummary {
  stintNumber: number;
  compound: string;
  lapStart: number;
  lapEnd: number;
  lapCount: number;
  cleanAvg: number | null;
}

interface Analysis {
  cleanAvgA: number;
  cleanAvgB: number;
  fastestA: number;
  fastestB: number;
  pitCountA: number;
  pitCountB: number;
  gapPoints: GapPoint[];
  finalGap: number; // positive = A ahead
  paceDiff: number; // cleanAvgB - cleanAvgA; positive = A faster per lap
  pitLapsA: number[];
  pitLapsB: number[];
  stintSummariesA: StintSummary[];
  stintSummariesB: StintSummary[];
}

// ── Constants ────────────────────────────────────────────────────────────────

const OUTLIER_THRESHOLD = 120;
const TOTAL_LAPS = 56;

const COMPOUND_COLORS: Record<string, { bg: string; text: string }> = {
  SOFT:         { bg: "#e8002d", text: "#fff" },
  MEDIUM:       { bg: "#ffd700", text: "#111" },
  HARD:         { bg: "#f0f0f0", text: "#111" },
  INTERMEDIATE: { bg: "#39b54a", text: "#fff" },
  WET:          { bg: "#0067ff", text: "#fff" },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatLapTime(s: number): string {
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toFixed(3).padStart(6, "0")}`;
}

function isOutlierLap(lap: Lap, pitInLapNums: Set<number>): boolean {
  if (lap.lap_duration === null) return true;
  if (lap.is_pit_out_lap) return true;
  if (pitInLapNums.has(lap.lap_number)) return true;
  if (lap.lap_duration > OUTLIER_THRESHOLD) return true;
  return false;
}

function mean(nums: number[]): number {
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function buildStintSummaries(
  stints: Stint[],
  laps: Lap[],
  pitInLapNums: Set<number>
): StintSummary[] {
  return stints
    .sort((a, b) => a.stint_number - b.stint_number)
    .map((s) => {
      const stintLaps = laps.filter(
        (l) => l.lap_number >= s.lap_start && l.lap_number <= s.lap_end
      );
      const clean = stintLaps
        .filter((l) => !isOutlierLap(l, pitInLapNums))
        .map((l) => l.lap_duration as number);
      return {
        stintNumber: s.stint_number,
        compound: s.compound,
        lapStart: s.lap_start,
        lapEnd: s.lap_end,
        lapCount: s.lap_end - s.lap_start + 1,
        cleanAvg: clean.length > 0 ? mean(clean) : null,
      };
    });
}

// ── Analysis ─────────────────────────────────────────────────────────────────

function computeAnalysis(
  driverA: Driver,
  driverB: Driver,
  data: AllData
): Analysis | null {
  const { laps, pitStops, stints } = data;

  const pitsA = pitStops.filter((p) => p.driver_number === driverA.driver_number);
  const pitsB = pitStops.filter((p) => p.driver_number === driverB.driver_number);
  const pitInLapNumsA = new Set(pitsA.map((p) => p.lap_number));
  const pitInLapNumsB = new Set(pitsB.map((p) => p.lap_number));

  const lapsA = new Map<number, Lap>();
  const lapsB = new Map<number, Lap>();
  laps.filter((l) => l.driver_number === driverA.driver_number).forEach((l) => lapsA.set(l.lap_number, l));
  laps.filter((l) => l.driver_number === driverB.driver_number).forEach((l) => lapsB.set(l.lap_number, l));

  const cleanA = [...lapsA.values()].filter((l) => !isOutlierLap(l, pitInLapNumsA)).map((l) => l.lap_duration as number);
  const cleanB = [...lapsB.values()].filter((l) => !isOutlierLap(l, pitInLapNumsB)).map((l) => l.lap_duration as number);

  if (cleanA.length === 0 || cleanB.length === 0) return null;

  // Build cumulative gap points
  const gapPoints: GapPoint[] = [];
  let runningGap = 0;
  for (let lap = 1; lap <= TOTAL_LAPS; lap++) {
    const a = lapsA.get(lap);
    const b = lapsB.get(lap);
    if (a?.lap_duration != null && b?.lap_duration != null) {
      runningGap += b.lap_duration - a.lap_duration;
    }
    // Only emit point if at least one driver has a lap here
    if (lapsA.has(lap) || lapsB.has(lap)) {
      gapPoints.push({ lap, gap: runningGap });
    }
  }

  const stintsA = stints.filter((s) => s.driver_number === driverA.driver_number);
  const stintsB = stints.filter((s) => s.driver_number === driverB.driver_number);

  return {
    cleanAvgA: mean(cleanA),
    cleanAvgB: mean(cleanB),
    fastestA: Math.min(...cleanA),
    fastestB: Math.min(...cleanB),
    pitCountA: pitsA.length,
    pitCountB: pitsB.length,
    gapPoints,
    finalGap: gapPoints.length > 0 ? gapPoints[gapPoints.length - 1].gap : 0,
    paceDiff: mean(cleanB) - mean(cleanA),
    pitLapsA: pitsA.map((p) => p.lap_number),
    pitLapsB: pitsB.map((p) => p.lap_number),
    stintSummariesA: buildStintSummaries(stintsA, [...lapsA.values()], pitInLapNumsA),
    stintSummariesB: buildStintSummaries(stintsB, [...lapsB.values()], pitInLapNumsB),
  };
}

// ── Sub-components ────────────────────────────────────────────────────────────

function VerdictHeader({ driverA, driverB, analysis }: {
  driverA: Driver;
  driverB: Driver;
  analysis: Analysis;
}) {
  const colorA = `#${driverA.team_colour}`;
  const colorB = `#${driverB.team_colour}`;
  const aFaster = analysis.paceDiff > 0;
  const winner = aFaster ? driverA : driverB;
  const loser = aFaster ? driverB : driverA;
  const winnerColor = aFaster ? colorA : colorB;
  const loserColor = aFaster ? colorB : colorA;
  const margin = Math.abs(analysis.paceDiff);
  const finalLead = Math.abs(analysis.finalGap);
  const finalLeadWinner = analysis.finalGap > 0 ? driverA : driverB;
  const finalLeadWinnerColor = analysis.finalGap > 0 ? colorA : colorB;

  const marginDesc =
    margin < 0.05 ? "virtually identical pace" :
    margin < 0.2 ? "a slim edge" :
    margin < 0.5 ? "a clear advantage" :
    "a dominant pace advantage";

  return (
    <div
      className="bg-surface-card rounded-lg p-6 mb-4"
      style={{ borderLeft: `4px solid ${winnerColor}` }}
    >
      <div className="text-xs uppercase tracking-widest text-text-muted mb-2">
        Race Story
      </div>
      <p className="mb-2 text-lg text-text-primary leading-relaxed">
        <strong style={{ color: winnerColor }}>{winner.first_name} {winner.last_name}</strong>
        {" had "}
        <strong>{marginDesc}</strong>
        {" — "}
        <strong>{margin.toFixed(3)}s</strong>
        {" faster per lap on average over "}
        <strong style={{ color: loserColor }}>{loser.first_name} {loser.last_name}</strong>.
      </p>
      <p className="text-base text-text-secondary leading-relaxed">
        Lap by lap, those fractions added up to a{" "}
        <strong style={{ color: finalLeadWinnerColor }}>{finalLead.toFixed(1)}s</strong>
        {" cumulative lead for "}
        <strong style={{ color: finalLeadWinnerColor }}>{finalLeadWinner.last_name}</strong>
        {" by the end of the race."}
      </p>
    </div>
  );
}

function StatCard({ label, valueA, valueB, betterA, colorA, colorB }: {
  label: string;
  valueA: string;
  valueB: string;
  betterA: boolean | null; // null = neither (equal/irrelevant)
  colorA: string;
  colorB: string;
}) {
  return (
    <div className="bg-surface-card rounded-lg px-5 py-4 flex flex-col gap-2">
      <div className="text-[0.7rem] uppercase tracking-widest text-text-dim">
        {label}
      </div>
      <div className="flex flex-col gap-0.5">
        <div
          className={`text-[0.95rem] tabular-nums ${betterA === true ? "font-bold" : "font-normal"}`}
          style={{ color: betterA === true ? colorA : betterA === false ? "#888" : "#eee" }}
        >
          {valueA}{betterA === true ? " ★" : ""}
        </div>
        <div
          className={`text-[0.95rem] tabular-nums ${betterA === false ? "font-bold" : "font-normal"}`}
          style={{ color: betterA === false ? colorB : betterA === true ? "#888" : "#eee" }}
        >
          {valueB}{betterA === false ? " ★" : ""}
        </div>
      </div>
    </div>
  );
}

function StatsRow({ driverA, driverB, analysis }: {
  driverA: Driver;
  driverB: Driver;
  analysis: Analysis;
}) {
  const colorA = `#${driverA.team_colour}`;
  const colorB = `#${driverB.team_colour}`;
  const aHeadFinal = analysis.finalGap > 0;

  return (
    <div className="grid grid-cols-4 gap-3 mb-4">
      <StatCard
        label={`Avg Lap Pace`}
        valueA={`${driverA.name_acronym}  ${formatLapTime(analysis.cleanAvgA)}`}
        valueB={`${driverB.name_acronym}  ${formatLapTime(analysis.cleanAvgB)}`}
        betterA={analysis.paceDiff > 0}
        colorA={colorA}
        colorB={colorB}
      />
      <StatCard
        label="Fastest Clean Lap"
        valueA={`${driverA.name_acronym}  ${formatLapTime(analysis.fastestA)}`}
        valueB={`${driverB.name_acronym}  ${formatLapTime(analysis.fastestB)}`}
        betterA={analysis.fastestA < analysis.fastestB}
        colorA={colorA}
        colorB={colorB}
      />
      <StatCard
        label="Pit Stops"
        valueA={`${driverA.name_acronym}  ${analysis.pitCountA} stop${analysis.pitCountA !== 1 ? "s" : ""}`}
        valueB={`${driverB.name_acronym}  ${analysis.pitCountB} stop${analysis.pitCountB !== 1 ? "s" : ""}`}
        betterA={null}
        colorA={colorA}
        colorB={colorB}
      />
      <StatCard
        label="Final Race Gap"
        valueA={aHeadFinal
          ? `${driverA.name_acronym}  +${Math.abs(analysis.finalGap).toFixed(1)}s ahead`
          : `${driverA.name_acronym}  ${Math.abs(analysis.finalGap).toFixed(1)}s behind`}
        valueB={!aHeadFinal
          ? `${driverB.name_acronym}  +${Math.abs(analysis.finalGap).toFixed(1)}s ahead`
          : `${driverB.name_acronym}  ${Math.abs(analysis.finalGap).toFixed(1)}s behind`}
        betterA={aHeadFinal}
        colorA={colorA}
        colorB={colorB}
      />
    </div>
  );
}

function CumulativeGapChart({ driverA, driverB, analysis }: {
  driverA: Driver;
  driverB: Driver;
  analysis: Analysis;
}) {
  const [hoveredLap, setHoveredLap] = useState<number | null>(null);

  const colorA = `#${driverA.team_colour}`;
  const colorB = `#${driverB.team_colour}`;
  const { gapPoints, pitLapsA, pitLapsB } = analysis;

  if (gapPoints.length === 0) return null;

  const svgW = 900;
  const svgH = 260;
  const pad = { top: 30, right: 20, bottom: 40, left: 55 };
  const plotW = svgW - pad.left - pad.right;
  const plotH = svgH - pad.top - pad.bottom;

  const lapMin = gapPoints[0].lap;
  const lapMax = gapPoints[gapPoints.length - 1].lap;
  const gaps = gapPoints.map((p) => p.gap);
  const rawMin = Math.min(0, ...gaps);
  const rawMax = Math.max(0, ...gaps);
  const range = rawMax - rawMin || 1;
  const gMin = rawMin - range * 0.1;
  const gMax = rawMax + range * 0.1;

  const xScale = (lap: number) =>
    pad.left + ((lap - lapMin) / (lapMax - lapMin)) * plotW;
  const yScale = (gap: number) =>
    pad.top + ((gMax - gap) / (gMax - gMin)) * plotH;

  const zeroY = yScale(0);
  const linePoints = gapPoints.map((p) => `${xScale(p.lap)},${yScale(p.gap)}`).join(" ");
  const closedPolygon = [
    `${xScale(lapMin)},${zeroY}`,
    ...gapPoints.map((p) => `${xScale(p.lap)},${yScale(p.gap)}`),
    `${xScale(lapMax)},${zeroY}`,
  ].join(" ");

  // Y-axis ticks
  const yTickCount = 5;
  const yTicks: number[] = [];
  for (let i = 0; i <= yTickCount; i++) {
    yTicks.push(gMin + (i / yTickCount) * (gMax - gMin));
  }

  // X-axis ticks every 5 laps
  const xTicks: number[] = [];
  for (let lap = 5; lap <= lapMax; lap += 5) {
    xTicks.push(lap);
  }

  const hoveredPoint = hoveredLap != null
    ? gapPoints.find((p) => p.lap === hoveredLap) ?? null
    : null;

  function handleMouseMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = (e.clientX - rect.left) * (svgW / rect.width);
    const rawLap = lapMin + ((mouseX - pad.left) / plotW) * (lapMax - lapMin);
    const nearest = Math.round(rawLap);
    const clamped = Math.max(lapMin, Math.min(lapMax, nearest));
    const exists = gapPoints.some((p) => p.lap === clamped);
    setHoveredLap(exists ? clamped : null);
  }

  return (
    <div className="bg-surface-card rounded-lg p-6 mb-4">
      <div className="text-xs uppercase tracking-widest text-text-muted mb-3">
        Cumulative Gap — Who Was Building a Lead?
      </div>
      <div className="text-[0.78rem] text-text-ghost mb-2">
        <span style={{ color: colorA }}>■ {driverA.name_acronym} ahead</span>
        {"  "}
        <span style={{ color: colorB }}>■ {driverB.name_acronym} ahead</span>
        {"  · Dashed lines = pit stops"}
      </div>
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        style={{ width: "100%", display: "block", cursor: "crosshair" }}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoveredLap(null)}
      >
        <defs>
          <clipPath id="clip-above">
            <rect x={pad.left} y={pad.top} width={plotW} height={Math.max(0, zeroY - pad.top)} />
          </clipPath>
          <clipPath id="clip-below">
            <rect x={pad.left} y={zeroY} width={plotW} height={Math.max(0, pad.top + plotH - zeroY)} />
          </clipPath>
        </defs>

        {/* Fill regions */}
        <polygon points={closedPolygon} fill={colorA} opacity={0.18} clipPath="url(#clip-above)" />
        <polygon points={closedPolygon} fill={colorB} opacity={0.18} clipPath="url(#clip-below)" />

        {/* Zero line */}
        <line x1={pad.left} x2={pad.left + plotW} y1={zeroY} y2={zeroY}
          stroke="#444" strokeWidth={1} strokeDasharray="4 3" />

        {/* Pit stop markers */}
        {pitLapsA.map((lap) => (
          <line key={`pitA-${lap}`}
            x1={xScale(lap)} x2={xScale(lap)} y1={pad.top} y2={pad.top + plotH}
            stroke={colorA} strokeWidth={1.5} strokeDasharray="4 3" opacity={0.7} />
        ))}
        {pitLapsB.map((lap) => (
          <line key={`pitB-${lap}`}
            x1={xScale(lap)} x2={xScale(lap)} y1={pad.top} y2={pad.top + plotH}
            stroke={colorB} strokeWidth={1.5} strokeDasharray="4 3" opacity={0.7} />
        ))}

        {/* Pit stop labels */}
        {pitLapsA.map((lap) => (
          <text key={`pitA-lbl-${lap}`}
            x={xScale(lap) + 3} y={pad.top + 10}
            fill={colorA} fontSize={9} opacity={0.85}>
            PIT
          </text>
        ))}
        {pitLapsB.map((lap) => (
          <text key={`pitB-lbl-${lap}`}
            x={xScale(lap) + 3} y={pad.top + 20}
            fill={colorB} fontSize={9} opacity={0.85}>
            PIT
          </text>
        ))}

        {/* Gap line */}
        <polyline points={linePoints} fill="none" stroke="#ccc" strokeWidth={2} />

        {/* Y-axis */}
        {yTicks.map((tick) => (
          <g key={tick}>
            <line x1={pad.left - 4} x2={pad.left} y1={yScale(tick)} y2={yScale(tick)} stroke="#555" strokeWidth={1} />
            <text x={pad.left - 7} y={yScale(tick) + 4} textAnchor="end" fill="#666" fontSize={10}>
              {tick > 0 ? `+${tick.toFixed(1)}s` : `${tick.toFixed(1)}s`}
            </text>
          </g>
        ))}

        {/* X-axis */}
        {xTicks.map((lap) => (
          <g key={lap}>
            <line x1={xScale(lap)} x2={xScale(lap)} y1={pad.top + plotH} y2={pad.top + plotH + 4} stroke="#555" strokeWidth={1} />
            <text x={xScale(lap)} y={pad.top + plotH + 14} textAnchor="middle" fill="#666" fontSize={10}>
              {lap}
            </text>
          </g>
        ))}
        <text x={pad.left + plotW / 2} y={svgH - 2} textAnchor="middle" fill="#555" fontSize={10}>
          Lap
        </text>

        {/* Axis border */}
        <line x1={pad.left} x2={pad.left} y1={pad.top} y2={pad.top + plotH} stroke="#333" strokeWidth={1} />
        <line x1={pad.left} x2={pad.left + plotW} y1={pad.top + plotH} y2={pad.top + plotH} stroke="#333" strokeWidth={1} />

        {/* Hover indicator */}
        {hoveredPoint && (
          <g>
            <line
              x1={xScale(hoveredPoint.lap)} x2={xScale(hoveredPoint.lap)}
              y1={pad.top} y2={pad.top + plotH}
              stroke="#fff" strokeWidth={1} opacity={0.3}
            />
            <circle
              cx={xScale(hoveredPoint.lap)} cy={yScale(hoveredPoint.gap)}
              r={4} fill="#fff" opacity={0.9}
            />
            {/* Tooltip box */}
            {(() => {
              const tx = xScale(hoveredPoint.lap);
              const ty = yScale(hoveredPoint.gap);
              const gap = hoveredPoint.gap;
              const ahead = gap > 0 ? driverA.name_acronym : driverB.name_acronym;
              const aheadColor = gap > 0 ? colorA : colorB;
              const label = `Lap ${hoveredPoint.lap} · ${Math.abs(gap).toFixed(2)}s for ${ahead}`;
              const boxX = tx + 8 > pad.left + plotW - 120 ? tx - 130 : tx + 8;
              const boxY = ty - 28 < pad.top ? ty + 8 : ty - 28;
              return (
                <g>
                  <rect x={boxX} y={boxY} width={122} height={22} rx={3} fill="#222" opacity={0.95} />
                  <text x={boxX + 6} y={boxY + 14} fill={aheadColor} fontSize={10} fontWeight="600">
                    {label}
                  </text>
                </g>
              );
            })()}
          </g>
        )}
      </svg>
    </div>
  );
}

function StintTimeline({ driverA, driverB, analysis }: {
  driverA: Driver;
  driverB: Driver;
  analysis: Analysis;
}) {
  const colorA = `#${driverA.team_colour}`;
  const colorB = `#${driverB.team_colour}`;

  function renderRow(driver: Driver, color: string, summaries: StintSummary[]) {
    return (
      <div className="flex items-stretch gap-1 mb-2">
        <div
          className="w-9 shrink-0 flex items-center text-xs font-bold"
          style={{ color }}
        >
          {driver.name_acronym}
        </div>
        <div className="flex-1 flex gap-1">
          {summaries.map((s) => {
            const compound = COMPOUND_COLORS[s.compound] ?? { bg: "#555", text: "#fff" };
            return (
              <div
                key={s.stintNumber}
                className="rounded p-1.5 min-w-0 overflow-hidden"
                style={{
                  flex: s.lapCount,
                  backgroundColor: compound.bg,
                  color: compound.text,
                }}
              >
                <div className="text-[0.7rem] font-bold">{s.compound.charAt(0)}</div>
                <div className="text-[0.65rem] opacity-85 whitespace-nowrap">
                  L{s.lapStart}–{s.lapEnd}
                </div>
                {s.cleanAvg != null && (
                  <div className="text-[0.6rem] opacity-75 mt-0.5 whitespace-nowrap">
                    {formatLapTime(s.cleanAvg)} avg
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-surface-card rounded-lg p-6">
      <div className="text-xs uppercase tracking-widest text-text-muted mb-3">
        Tire Strategy
      </div>
      <div className="text-[0.7rem] text-text-ghost mb-3">
        Bar width = stint length · avg pace excludes pit laps &amp; safety car
      </div>
      {renderRow(driverA, colorA, analysis.stintSummariesA)}
      {renderRow(driverB, colorB, analysis.stintSummariesB)}
      <div className="flex gap-4 mt-3">
        {Object.entries(COMPOUND_COLORS).map(([name, { bg }]) => (
          <div key={name} className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm" style={{ background: bg }} />
            <span className="text-[0.7rem] text-text-dim">{name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export function RaceStory({ driverA, driverB }: RaceStoryProps) {
  const [data, setData] = useState<AllData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getLaps(), getPitStops(), getStints()])
      .then(([laps, pitStops, stints]) => {
        setData({ laps, pitStops, stints });
        setLoading(false);
      });
  }, []);

  const analysis = useMemo(() => {
    if (!driverA || !driverB || !data) return null;
    return computeAnalysis(driverA, driverB, data);
  }, [driverA, driverB, data]);

  if (loading) {
    return (
      <section className="mt-8 text-text-dim italic">
        Loading race data…
      </section>
    );
  }

  if (!driverA || !driverB) {
    return (
      <section className="mt-8 text-text-ghost italic">
        Select two drivers to see the race story.
      </section>
    );
  }

  if (!analysis) {
    return (
      <section className="mt-8 text-text-ghost italic">
        Not enough shared lap data to tell the story.
      </section>
    );
  }

  return (
    <section className="mt-8">
      <VerdictHeader driverA={driverA} driverB={driverB} analysis={analysis} />
      <StatsRow driverA={driverA} driverB={driverB} analysis={analysis} />
      <CumulativeGapChart driverA={driverA} driverB={driverB} analysis={analysis} />
      <StintTimeline driverA={driverA} driverB={driverB} analysis={analysis} />
    </section>
  );
}
