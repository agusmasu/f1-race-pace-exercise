import type { Race, Driver, Lap, PitStop, Stint } from "../types";

const DATA_PATH = "/data";

export async function getRace(): Promise<Race> {
  const res = await fetch(`${DATA_PATH}/race.json`);
  return res.json();
}

export async function getDrivers(): Promise<Driver[]> {
  const res = await fetch(`${DATA_PATH}/drivers.json`);
  return res.json();
}

export async function getLaps(): Promise<Lap[]> {
  const res = await fetch(`${DATA_PATH}/laps.json`);
  return res.json();
}

export async function getPitStops(): Promise<PitStop[]> {
  const res = await fetch(`${DATA_PATH}/pit-stops.json`);
  return res.json();
}

export async function getStints(): Promise<Stint[]> {
  const res = await fetch(`${DATA_PATH}/stints.json`);
  return res.json();
}
