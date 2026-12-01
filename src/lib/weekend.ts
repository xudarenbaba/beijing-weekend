import { attractionById } from "../data/attractions";
import { returnPointById } from "../data/aliases";
import { stationById } from "../data/stations";
import type { Attraction, DayWeather, SlotKey, WeatherResult, WeekendCard } from "../types";
import { formatClock, formatMonthDay } from "./format";
import { haversineKm } from "./geo";
import { returnMinutes } from "./route";
import { isBadWeather, isWet } from "./weather";

const FRIDAY_FORBIDDEN = new Set(["gugong", "guobo", "yiheyuan", "tiantan", "universal", "badaling", "mutianyu"]);

export interface ShanghaiDate {
  y: number;
  m: number;
  d: number;
  wd: number;
}

const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function shanghaiDate(date: Date): ShanghaiDate {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(date);
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    y: Number(read("year")),
    m: Number(read("month")),
    d: Number(read("day")),
    wd: WEEKDAY[read("weekday")] ?? 0,
  };
}

export function addDays(date: ShanghaiDate, days: number): ShanghaiDate {
  const utc = new Date(Date.UTC(date.y, date.m - 1, date.d + days));
  return { y: utc.getUTCFullYear(), m: utc.getUTCMonth() + 1, d: utc.getUTCDate(), wd: utc.getUTCDay() };
}

export function ymd(date: ShanghaiDate): string {
  return `${date.y}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;
}

function asDate(date: ShanghaiDate): Date {
  return new Date(date.y, date.m - 1, date.d, 12, 0, 0);
}

export interface SlotDay {
  slot: SlotKey;
  date: ShanghaiDate;
}

export function weekendSlots(today: Date): SlotDay[] {
  const current = shanghaiDate(today);
  if (current.wd === 0) return [{ slot: "sun", date: current }];
  if (current.wd === 6) return [
    { slot: "sat", date: current },
    { slot: "sun", date: addDays(current, 1) },
  ];
  const untilFriday = current.wd === 5 ? 0 : (5 - current.wd + 7) % 7;
  const friday = addDays(current, untilFriday);
  return [
    { slot: "fri-night", date: friday },
    { slot: "sat", date: addDays(friday, 1) },
    { slot: "sun", date: addDays(friday, 2) },
  ];
}

const SLOT_LABEL: Record<SlotKey, string> = {
  "fri-night": "周五晚",
  sat: "周六",
  sun: "周日",
};

function homeStyle(originStationId: string): "changying" | "guomao" {
  const east = new Set(["changying", "huangqu", "qingnianlu", "shilipu"]);
  if (east.has(originStationId)) return "changying";
  const cbd = new Set(["guomao", "yonganli", "dawanglu", "tuanjiehu", "hujialou", "dongdaqiao", "shuangjing"]);
  if (cbd.has(originStationId)) return "guomao";
  const origin = stationById[originStationId] ?? stationById.changying;
  const toChangying = haversineKm(origin.gcj02, stationById.changying.gcj02);
  const toGuomao = haversineKm(origin.gcj02, stationById.guomao.gcj02);
  return toChangying <= toGuomao ? "changying" : "guomao";
}

function closedOn(attraction: Attraction, date: ShanghaiDate): boolean {
  return Boolean(attraction.closedMonday && date.wd === 1);
}

function dayOf(weather: WeatherResult | null, date: ShanghaiDate): DayWeather | undefined {
  if (!weather?.ok) return undefined;
  return weather.days.find((day) => day.date === ymd(date));
}

function shanghaiHour(date: Date): number {
  const hour = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(date);
  return Number(hour);
}

function palaceNote(date: ShanghaiDate, today: Date): string {
  const release = addDays(date, -7);
  const todayShanghai = shanghaiDate(today);
  const sameDay = ymd(todayShanghai) === ymd(release);
  const released = ymd(todayShanghai) > ymd(release) || (sameDay && shanghaiHour(today) >= 20);
  const label = `${release.m}月${release.d}日`;
  if (!released) return `故宫 ${label} 20:00 才放票，现在还约不了。`;
  return `故宫票 ${label} 20:00 已开售，热门时段可能已经满了。`;
}

interface Fit {
  leaveBy: string;
  ok: boolean;
}

function fitVisit(attractionId: string, returnPointId: string): Fit {
  const attraction = attractionById[attractionId];
  const point = returnPointById(returnPointId);
  const back = returnMinutes(attraction.stationId, point.stationId, point.gcj02);
  const leaveMin = 17 * 60 + 30 - back;
  return {
    leaveBy: formatClock(leaveMin),
    ok: leaveMin - attraction.durationMin >= 9 * 60,
  };
}

function leaveNote(leaveBy: string, returnName: string, extra: string): string {
  return `${extra}最晚 ${leaveBy} 离开，才能在 17:30 前回到${returnName}。`;
}

export interface WeekendInput {
  today: Date;
  originStationId: string;
  returnPointId: string;
  weather: WeatherResult | null;
}

export function buildWeekend(input: WeekendInput): WeekendCard[] {
  const style = homeStyle(input.originStationId);
  const point = returnPointById(input.returnPointId);
  const slots = weekendSlots(input.today);
  return slots.map((slot) => {
    const weatherDay = dayOf(input.weather, slot.date);
    const bad = Boolean(weatherDay && isBadWeather(weatherDay));
    const picked = pick(slot.slot, slot.date, style, bad, input.returnPointId, point.name, input.today);
    if (FRIDAY_FORBIDDEN.has(picked.attractionId) && slot.slot === "fri-night") {
      picked.attractionId = style === "guomao" ? "sanlitun" : "nanluo";
    }
    return {
      slot: slot.slot,
      date: ymd(slot.date),
      label: `${SLOT_LABEL[slot.slot]} ${formatMonthDay(asDate(slot.date))}`,
      attractionId: picked.attractionId,
      note: picked.note,
      leaveBy: slot.slot === "sun" ? picked.leaveBy : null,
    };
  });
}

function pick(
  slot: SlotKey,
  date: ShanghaiDate,
  style: "changying" | "guomao",
  bad: boolean,
  returnPointId: string,
  returnName: string,
  today: Date,
): { attractionId: string; note: string; leaveBy: string | null } {
  if (slot === "fri-night") {
    if (style === "guomao") {
      return {
        attractionId: "sanlitun",
        note: bad ? "有雨也可以去三里屯吃饭。10 号线到团结湖，不必跨城。" : "10 号线到团结湖，不必跨城。",
        leaveBy: null,
      };
    }
    return {
      attractionId: "nanluo",
      note: bad
        ? "6 号线直达。下雨就少逛，以吃饭为主，顺路可以看看什刹海。"
        : "6 号线直达南锣鼓巷，顺路可以逛什刹海。直达，带着行李也不必为了换乘去打车。",
      leaveBy: null,
    };
  }

  if (slot === "sat") {
    if (bad) {
      if (style === "changying" && !closedOn(attractionById.gugong, date)) {
        return {
          attractionId: "gugong",
          note: `${palaceNote(date, today)}天气不适合长时间在户外，改去故宫室内。没约上就换国博。`,
          leaveBy: null,
        };
      }
      if (!closedOn(attractionById.guobo, date)) {
        return { attractionId: "guobo", note: "天气不适合长城、香山、颐和园这种长时间露天，改去国家博物馆。", leaveBy: null };
      }
      return { attractionId: "art798", note: "博物馆这天闭馆，改去 798。画廊多在室内，出站后还要再走一段。", leaveBy: null };
    }
    if (style === "changying") {
      return {
        attractionId: "yiheyuan",
        note: "还没确认是否约上故宫，周六先排颐和园，顺路可以去圆明园。想去长城从左下角的出城卡片选，当天就不再排市区。",
        leaveBy: null,
      };
    }
    if (!closedOn(attractionById.gugong, date)) {
      return {
        attractionId: "gugong",
        note: `${palaceNote(date, today)}没约上可以改环球度假区，当天不要再排第二个景点。`,
        leaveBy: null,
      };
    }
    return { attractionId: "guobo", note: "故宫这天闭馆，改去国家博物馆。", leaveBy: null };
  }

  const indoor = !closedOn(attractionById.guobo, date) ? "guobo" : "art798";
  if (bad) {
    const fit = fitVisit(indoor, returnPointId);
    const name = attractionById[indoor].name;
    return {
      attractionId: indoor,
      note: leaveNote(fit.leaveBy, returnName, `天气不好，去${name}。`),
      leaveBy: fit.leaveBy,
    };
  }

  if (style === "changying") {
    const yonghe = fitVisit("yonghe", returnPointId);
    if (yonghe.ok) {
      return {
        attractionId: "yonghe",
        note: leaveNote(yonghe.leaveBy, returnName, "上午去雍和宫，人会少一些。"),
        leaveBy: yonghe.leaveBy,
      };
    }
    const tiantan = fitVisit("tiantan", returnPointId);
    return {
      attractionId: "tiantan",
      note: leaveNote(tiantan.leaveBy, returnName, "从雍和宫回来会赶不上 17:30，改去天坛。"),
      leaveBy: tiantan.leaveBy,
    };
  }

  const tiantan = fitVisit("tiantan", returnPointId);
  if (tiantan.ok) {
    return {
      attractionId: "tiantan",
      note: leaveNote(tiantan.leaveBy, returnName, "上午去天坛。"),
      leaveBy: tiantan.leaveBy,
    };
  }
  const pan = fitVisit("panjiayuan", returnPointId);
  return {
    attractionId: "panjiayuan",
    note: leaveNote(pan.leaveBy, returnName, "天坛来回太紧，改去更近的潘家园。"),
    leaveBy: pan.leaveBy,
  };
}

export function suitability(attraction: Attraction, day: DayWeather | undefined, weatherOk: boolean): string | null {
  if (!weatherOk || !day) return null;
  const outdoor = attraction.indoor !== "indoor";
  if (outdoor && day.aqi != null && day.aqi > 150) return "空气差，少停留";
  if (outdoor && isBadWeather(day)) return "今天不宜久留户外";
  if (outdoor && day.aqi != null && day.aqi > 100) return "敏感人群少停留";
  if (attraction.indoor === "indoor") return "室内合适";
  if (attraction.indoor === "mixed") return "可以去";
  return "适合户外";
}

export function departHourFor(slot: SlotKey | null): number {
  if (slot === "fri-night") return 20.5;
  if (slot === "sun") return 9;
  return 9.5;
}

export function slotOfAttraction(attraction: Attraction, slots: SlotDay[]): SlotKey | null {
  const found = slots.find((slot) => attraction.timeWindows.includes(slot.slot));
  return found?.slot ?? null;
}

function resolveDay(
  attraction: Attraction,
  weather: WeatherResult | null,
  slots: SlotDay[],
  picked: SlotKey | null,
): DayWeather | undefined {
  if (!weather?.ok) return undefined;
  const preferred = picked && attraction.timeWindows.includes(picked) ? picked : null;
  const slot = preferred ?? slotOfAttraction(attraction, slots) ?? slots[0]?.slot ?? "sat";
  const date = slots.find((item) => item.slot === slot)?.date;
  if (!date) return undefined;
  return weather.days.find((day) => day.date === ymd(date));
}

export function attractionSuitability(
  attraction: Attraction,
  weather: WeatherResult | null,
  slots: SlotDay[],
  picked: SlotKey | null,
): string | null {
  const day = resolveDay(attraction, weather, slots, picked);
  return suitability(attraction, day, Boolean(weather?.ok));
}

export function attractionWet(
  attraction: Attraction,
  weather: WeatherResult | null,
  slots: SlotDay[],
  picked: SlotKey | null,
): boolean {
  const day = resolveDay(attraction, weather, slots, picked);
  return Boolean(day && isWet(day));
}
