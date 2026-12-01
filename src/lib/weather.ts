import type { DayWeather, WeatherResult } from "../types";
import { amapWeather } from "./amap";

const CACHE_KEY = "happy-weather-v1";
const TTL_MS = 30 * 60 * 1000;

const FORECAST =
  "https://api.open-meteo.com/v1/forecast?latitude=39.91&longitude=116.40&timezone=Asia%2FShanghai&forecast_days=7&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max";

const AIR =
  "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=39.91&longitude=116.40&hourly=us_aqi&timezone=Asia%2FShanghai&forecast_days=5";

export function weatherLabel(code: number): string {
  if (code === 0) return "晴";
  if (code <= 3) return "多云";
  if (code === 45 || code === 48) return "雾";
  if (code >= 51 && code <= 67) return "雨";
  if (code >= 71 && code <= 77) return "雪";
  if (code >= 80 && code <= 82) return "阵雨";
  if (code >= 85 && code <= 86) return "阵雪";
  if (code >= 95) return "雷雨";
  return "多云";
}

export function isRainOrSnow(code: number): boolean {
  return (code >= 51 && code <= 67) || (code >= 71 && code <= 77) || (code >= 80 && code <= 86) || code >= 95;
}

export function isWet(day: DayWeather): boolean {
  return day.precipMm >= 1 || day.precipProb >= 50 || isRainOrSnow(day.code);
}

export function isBadWeather(day: DayWeather): boolean {
  if (day.precipMm >= 1 || day.precipProb >= 50) return true;
  if (day.windKmh >= 40) return true;
  if (isRainOrSnow(day.code)) return true;
  if (day.aqi != null && day.aqi > 150) return true;
  return false;
}

interface CacheEntry {
  savedAt: number;
  result: WeatherResult;
}

function readCache(now: number): WeatherResult | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry;
    if (!parsed?.result || now - parsed.savedAt > TTL_MS) return null;
    return parsed.result;
  } catch {
    return null;
  }
}

function writeCache(result: WeatherResult, now: number): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    const entry: CacheEntry = { savedAt: now, result };
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(entry));
  } catch {
    /* 隐私模式写不进缓存时，这次请求的结果仍然可用 */
  }
}

function dailyAqi(times: string[], values: Array<number | null>, date: string): number | null {
  let max: number | null = null;
  times.forEach((time, index) => {
    if (!time.startsWith(date)) return;
    const value = values[index];
    if (value == null || Number.isNaN(value)) return;
    max = max == null ? value : Math.max(max, value);
  });
  return max;
}

export async function loadWeather(now = Date.now()): Promise<WeatherResult> {
  const cached = readCache(now);
  if (cached) return cached;
  try {
    const [forecastRes, airRes] = await Promise.all([fetch(FORECAST), fetch(AIR)]);
    if (!forecastRes.ok) throw new Error("forecast");
    const forecast = (await forecastRes.json()) as {
      daily?: {
        time: string[];
        weather_code: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        precipitation_sum: number[];
        precipitation_probability_max: number[];
        wind_speed_10m_max: number[];
      };
    };
    const daily = forecast.daily;
    if (!daily?.time?.length) throw new Error("empty");
    let airTimes: string[] = [];
    let airValues: Array<number | null> = [];
    if (airRes.ok) {
      const air = (await airRes.json()) as { hourly?: { time?: string[]; us_aqi?: Array<number | null> } };
      airTimes = air.hourly?.time ?? [];
      airValues = air.hourly?.us_aqi ?? [];
    }
    const days: DayWeather[] = daily.time.map((date, index) => {
      const code = daily.weather_code[index] ?? 2;
      return {
        date,
        text: weatherLabel(code),
        tempMax: Math.round(daily.temperature_2m_max[index] ?? 0),
        tempMin: Math.round(daily.temperature_2m_min[index] ?? 0),
        precipMm: daily.precipitation_sum[index] ?? 0,
        precipProb: daily.precipitation_probability_max[index] ?? 0,
        windKmh: daily.wind_speed_10m_max[index] ?? 0,
        code,
        aqi: dailyAqi(airTimes, airValues, date),
      };
    });
    const result: WeatherResult = { ok: true, days, source: "open-meteo" };
    writeCache(result, now);
    return result;
  } catch {
    const backup = await amapWeather();
    if (backup) {
      writeCache(backup, now);
      return backup;
    }
    return { ok: false, message: "天气暂不可用" };
  }
}
