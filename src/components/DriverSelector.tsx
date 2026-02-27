import type { Driver } from "../types";

interface DriverSelectorProps {
  drivers: Driver[];
  value: number | null;
  label: string;
  onChange: (driverNumber: number | null) => void;
}

export function DriverSelector({ drivers, value, label, onChange }: DriverSelectorProps) {
  const selected = drivers.find((d) => d.driver_number === value) ?? null;

  return (
    <label className="flex flex-col gap-1 text-xs text-text-secondary font-semibold uppercase tracking-wider">
      {label}
      <select
        className="px-2.5 py-1.5 text-[0.95rem] rounded border border-border-input bg-surface-hover text-text-primary cursor-pointer"
        style={{
          borderLeft: selected ? `4px solid #${selected.team_colour}` : undefined,
        }}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      >
        <option value="">Select driver…</option>
        {drivers.map((d) => (
          <option key={d.driver_number} value={d.driver_number}>
            #{d.driver_number} — {d.first_name} {d.last_name} ({d.team_name})
          </option>
        ))}
      </select>
    </label>
  );
}
