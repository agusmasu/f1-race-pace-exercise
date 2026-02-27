import { useEffect, useState } from "react";
import type { Driver } from "./types";
import { getDrivers } from "./api/data";
import { DriverSelector } from "./components/DriverSelector";
import { LapTimeComparison } from "./components/LapTimeComparison";
import { StintPitAnalysis } from "./components/StintPitAnalysis";
import { RaceStory } from "./components/RaceStory";

export function App() {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [driverANum, setDriverANum] = useState<number | null>(null);
  const [driverBNum, setDriverBNum] = useState<number | null>(null);

  useEffect(() => {
    getDrivers().then((d) => setDrivers(d.sort((a, b) => a.driver_number - b.driver_number)));
  }, []);

  const driverA = drivers.find((d) => d.driver_number === driverANum) ?? null;
  const driverB = drivers.find((d) => d.driver_number === driverBNum) ?? null;

  return (
    <main className="max-w-[960px] mx-auto px-8 py-8">
      <h1 className="text-3xl font-bold tracking-tight text-text-primary">F1 Race Pace Explorer</h1>
      <p className="text-text-dim mt-1">
        2024 United States Grand Prix — Circuit of the Americas, Austin
      </p>

      <div className="flex gap-6 items-end mt-6 flex-wrap">
        <DriverSelector drivers={drivers} value={driverANum} label="Driver A" onChange={setDriverANum} />
        <span className="text-xl text-text-dim pb-1">vs</span>
        <DriverSelector drivers={drivers} value={driverBNum} label="Driver B" onChange={setDriverBNum} />
      </div>

      {driverA && driverB && <LapTimeComparison driverA={driverA} driverB={driverB} />}
      {driverA && driverB && <StintPitAnalysis driverA={driverA} driverB={driverB} />}
      {driverA && driverB && <RaceStory driverA={driverA} driverB={driverB} />}
    </main>
  );
}
