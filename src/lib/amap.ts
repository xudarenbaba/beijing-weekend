import { stationById, stations } from "../data/stations";
import { taxiFareYuan } from "../data/taxi-fare";
import type { WeatherResult } from "../types";
import { haversineKm } from "./geo";
import { applyLive, stitchStationPath, type PlanInput } from "./route";
import type { RoutePlan } from "../types";

function amapKey(): string | null {
  const value = import.meta.env.VITE_AMAP_KEY;
  if (!value?.trim()) return null;
  return value.trim();
}

async function amapGet(path: string, params: Record<string, string>): Promise<unknown | null> {
  const key = amapKey();
  if (!key) return null;
  const query = new URLSearchParams({ ...params, key });
  try {
    const response = await fetch(`https://restapi.amap.com${path}?${query.toString()}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { status?: string };
    if (body.status && body.status !== "1") return null;
    return body;
  } catch {
    return null;
  }
}

export interface SnapResult {
  stationId: string;
  distanceKm: number;
  walkMin: number;
  mode: "station" | "feeder" | "taxi";
}

export function snapToStation(gcj02: [number, number]): SnapResult {
  let best = stations[0];
  let bestKm = Infinity;
  for (const station of stations) {
    const km = haversineKm(gcj02, station.gcj02);
    if (km < bestKm) {
      best = station;
      bestKm = km;
    }
  }
  const walkMin = Math.max(1, Math.round((bestKm * 1000) / 80));
  const mode = bestKm <= 1.5 ? "station" : bestKm <= 8 ? "feeder" : "taxi";
  return { stationId: best.id, distanceKm: bestKm, walkMin, mode };
}

export async function geocodeBeijing(address: string): Promise<[number, number] | null> {
  const body = (await amapGet("/v3/geocode/geo", { address, city: "北京" })) as {
    geocodes?: Array<{ location?: string }>;
  } | null;
  const location = body?.geocodes?.[0]?.location;
  if (!location) return null;
  const [lng, lat] = location.split(",").map(Number);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return [lng, lat];
}

function stationIdFromName(name: string | undefined): string | null {
  if (!name) return null;
  const cleaned = name.replace(/\(.*?\)/g, "").replace(/站$/, "").trim();
  const found = stations.find((station) => station.name === cleaned || station.name === name);
  return found?.id ?? null;
}

interface TransitHit {
  minutes: number;
  fare: number | null;
  stationIds: string[];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function numberOf(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

export async function transitBetween(origin: [number, number], dest: [number, number]): Promise<TransitHit | null> {
  const body = asRecord(
    await amapGet("/v5/direction/transit/integrated", {
      origin: `${origin[0]},${origin[1]}`,
      destination: `${dest[0]},${dest[1]}`,
      city1: "010",
      city2: "010",
      strategy: "0",
      show_fields: "cost",
    }),
  );
  const route = asRecord(body?.route);
  const transits = Array.isArray(route?.transits) ? route.transits : [];
  const transit = asRecord(transits[0]);
  if (!transit) return null;
  const rawDuration = numberOf(transit.duration);
  if (rawDuration == null) return null;
  const minutes = rawDuration > 400 ? rawDuration / 60 : rawDuration;
  const cost = asRecord(transit.cost);
  const fare = numberOf(cost?.transit_fee) ?? numberOf(transit.cost) ?? numberOf(transit.price);
  const stationIds: string[] = [];
  const segments = Array.isArray(transit.segments) ? transit.segments : [];
  for (const segment of segments) {
    const bus = asRecord(asRecord(segment)?.bus);
    const lines = Array.isArray(bus?.buslines) ? bus.buslines : [];
    const line = asRecord(lines[0]);
    if (!line) continue;
    const name = typeof line.name === "string" ? line.name : "";
    if (!name.includes("地铁") && !name.includes("西郊")) continue;
    const departStop = asRecord(line.departure_stop);
    const arriveStop = asRecord(line.arrival_stop);
    const depart = stationIdFromName(typeof departStop?.name === "string" ? departStop.name : undefined);
    const arrive = stationIdFromName(typeof arriveStop?.name === "string" ? arriveStop.name : undefined);
    if (depart && stationIds[stationIds.length - 1] !== depart) stationIds.push(depart);
    if (arrive && stationIds[stationIds.length - 1] !== arrive) stationIds.push(arrive);
  }
  return { minutes, fare, stationIds };
}

interface DriveHit {
  minutes: number;
  km: number;
  taxiYuan: number | null;
}

export async function driveBetween(origin: [number, number], dest: [number, number]): Promise<DriveHit | null> {
  const body = asRecord(
    await amapGet("/v5/direction/driving", {
      origin: `${origin[0]},${origin[1]}`,
      destination: `${dest[0]},${dest[1]}`,
      show_fields: "cost",
    }),
  );
  const route = asRecord(body?.route);
  const paths = Array.isArray(route?.paths) ? route.paths : [];
  const path = asRecord(paths[0]);
  if (!path) return null;
  const meters = numberOf(path.distance);
  if (meters == null) return null;
  const cost = asRecord(path.cost);
  const rawDuration = numberOf(cost?.duration) ?? numberOf(path.duration);
  const minutes = rawDuration == null ? (meters / 1000 / 25) * 60 : rawDuration > 400 ? rawDuration / 60 : rawDuration;
  const taxiYuan = numberOf(cost?.taxi_fee) ?? numberOf(path.taxi_cost);
  return { minutes, km: meters / 1000, taxiYuan };
}

export async function enrichPlan(plan: RoutePlan, input: PlanInput): Promise<RoutePlan | null> {
  if (!amapKey() || plan.offMap) return null;
  const origin = stationById[input.originStationId];
  const dest = stationById[input.attraction.stationId];
  if (!origin || !dest) return null;
  const [transit, drive] = await Promise.all([
    transitBetween(origin.gcj02, dest.gcj02),
    driveBetween(origin.gcj02, dest.gcj02),
  ]);
  if (!transit && !drive) return null;
  const patch: Parameters<typeof applyLive>[1] = {};
  if (transit) {
    patch.metroMinutes = Math.round(transit.minutes);
    if (transit.fare != null) {
      patch.metroFareYuan = Math.round(transit.fare);
      patch.metroFareNote = "票价来自高德";
    }
    if (transit.stationIds.length >= 2) {
      const ids = [...transit.stationIds];
      if (ids[0] !== origin.id) ids.unshift(origin.id);
      if (ids[ids.length - 1] !== dest.id) ids.push(dest.id);
      const stitched = stitchStationPath(ids.filter((id, index) => index === 0 || id !== ids[index - 1]));
      if (stitched) {
        patch.stationIds = stitched.stationIds;
        patch.segments = stitched.segments;
        patch.transfers = stitched.transfers;
      }
    }
  }
  if (drive) {
    patch.taxiMinutes = Math.round(drive.minutes);
    if (drive.taxiYuan != null) {
      patch.taxiFareYuan = Math.round(drive.taxiYuan);
      patch.taxiFareIsEstimate = false;
    } else {
      const night = input.departHour >= 23 || input.departHour < 5;
      patch.taxiFareYuan = taxiFareYuan(drive.km, night);
      patch.taxiFareIsEstimate = true;
    }
  }
  return applyLive(plan, patch, input);
}

export async function amapWeather(): Promise<WeatherResult | null> {
  const body = asRecord(await amapGet("/v3/weather/weatherInfo", { city: "110105", extensions: "all" }));
  const forecasts = Array.isArray(body?.forecasts) ? body.forecasts : [];
  const forecast = asRecord(forecasts[0]);
  const casts = Array.isArray(forecast?.casts) ? forecast.casts : [];
  if (!casts.length) return null;
  const days = casts.slice(0, 4).map((item) => {
    const cast = asRecord(item);
    const text = typeof cast?.dayweather === "string" ? cast.dayweather : "多云";
    const rainy = text.includes("雨") || text.includes("雪");
    const windy = text.includes("大风");
    const code = text.includes("雪") ? 71 : text.includes("雨") ? 63 : text.includes("晴") ? 0 : 2;
    return {
      date: typeof cast?.date === "string" ? cast.date : "",
      text,
      tempMax: Math.round(numberOf(cast?.daytemp) ?? 0),
      tempMin: Math.round(numberOf(cast?.nighttemp) ?? 0),
      precipMm: rainy ? 2 : 0,
      precipProb: rainy ? 70 : 0,
      windKmh: windy ? 45 : 12,
      code,
      aqi: null,
    };
  });
  return { ok: true, days, source: "amap" };
}
