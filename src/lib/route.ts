import { edgesFrom } from "../data/edges";
import { lineById } from "../data/lines";
import { stationById, stationOrThrow } from "../data/stations";
import { metroFareYuan, taxiFareYuan } from "../data/taxi-fare";
import type { Attraction, LineId, RoutePlan, RouteSegment } from "../types";
import { lineSubpath } from "./geometry";
import { haversineKm } from "./geo";

const ORIGIN_WALK_MIN = 6;
const TRANSFER_BASE = 6;

interface Directed {
  from: string;
  to: string;
  lineId: LineId;
  stops: number;
  minutes: number;
  km: number;
  via: string[];
}

interface Found {
  minutes: number;
  directed: Directed[];
  stationIds: string[];
  segments: RouteSegment[];
  transfers: number;
  km: number;
}

function search(origin: string, dest: string, transferPenalty: number): Found | null {
  if (origin === dest) {
    return { minutes: 0, directed: [], stationIds: [origin], segments: [], transfers: 0, km: 0 };
  }
  const dist = new Map<string, number>();
  const prev = new Map<string, { key: string; hop: Directed }>();
  const startKey = `${origin}|*`;
  dist.set(startKey, 0);
  const queue: Array<{ key: string; station: string; line: LineId | null; d: number }> = [
    { key: startKey, station: origin, line: null, d: 0 },
  ];

  let best: { key: string; d: number } | null = null;

  while (queue.length) {
    queue.sort((a, b) => a.d - b.d);
    const current = queue.shift();
    if (!current || current.d !== dist.get(current.key)) continue;
    if (current.station === dest && current.line) {
      best = { key: current.key, d: current.d };
      break;
    }
    for (const edge of edgesFrom(current.station)) {
      let add = edge.minutes;
      if (current.line && current.line !== edge.lineId) {
        add += transferPenalty + (stationOrThrow(current.station).transferWalkMin ?? 4);
      }
      const nextDistance = current.d + add;
      const nextKey = `${edge.next}|${edge.lineId}`;
      if (nextDistance >= (dist.get(nextKey) ?? Infinity)) continue;
      dist.set(nextKey, nextDistance);
      prev.set(nextKey, {
        key: current.key,
        hop: {
          from: current.station,
          to: edge.next,
          lineId: edge.lineId,
          stops: edge.stops,
          minutes: edge.minutes,
          km: edge.km,
          via: edge.via ?? [],
        },
      });
      queue.push({ key: nextKey, station: edge.next, line: edge.lineId, d: nextDistance });
    }
  }

  if (!best) return null;
  const directed: Directed[] = [];
  let cursor: string | undefined = best.key;
  while (cursor && cursor !== startKey) {
    const step = prev.get(cursor);
    if (!step) break;
    directed.push(step.hop);
    cursor = step.key;
  }
  directed.reverse();
  const stationIds = [origin, ...directed.map((hop) => hop.to)];
  const segments = groupSegments(directed);
  const km = directed.reduce((sum, hop) => sum + hop.km, 0);
  return {
    minutes: best.d,
    directed,
    stationIds,
    segments,
    transfers: Math.max(0, segments.length - 1),
    km,
  };
}

function groupSegments(directed: Directed[]): RouteSegment[] {
  const segments: RouteSegment[] = [];
  for (const hop of directed) {
    const last = segments[segments.length - 1];
    if (last && last.lineId === hop.lineId && last.to === hop.from) {
      last.to = hop.to;
      last.stops += hop.stops;
      last.minutes += hop.minutes;
      last.via = last.via.concat(hop.via);
    } else {
      segments.push({
        lineId: hop.lineId,
        from: hop.from,
        to: hop.to,
        stops: hop.stops,
        minutes: hop.minutes,
        via: [...hop.via],
      });
    }
  }
  return segments;
}

function choose(origin: string, dest: string): Found | null {
  const fast = search(origin, dest, TRANSFER_BASE);
  const fewer = search(origin, dest, TRANSFER_BASE * 2);
  if (!fast) return fewer;
  if (!fewer) return fast;
  if (fewer.transfers < fast.transfers && fewer.minutes <= fast.minutes + 8) return fewer;
  return fast;
}

export interface PlanInput {
  originStationId: string;
  attraction: Attraction;
  raining: boolean;
  friNight: boolean;
  departHour: number;
}

export function planRoute(input: PlanInput): RoutePlan {
  const attraction = input.attraction;
  const origin = stationOrThrow(input.originStationId);
  const destination = stationById[attraction.stationId] ?? origin;
  const night = input.departHour >= 23 || input.departHour < 5;

  if (attraction.offMap) {
    return offMapPlan(input, origin.gcj02, night);
  }

  const found = choose(origin.id, destination.id);
  if (!found) {
    return taxiOnly(origin.gcj02, destination.gcj02, night, "这张图上没有连到该站的线。");
  }

  const walk = ORIGIN_WALK_MIN + attraction.walkFromStationMin;
  const metroMinutes = found.minutes + walk;
  const roadKm = haversineKm(origin.gcj02, destination.gcj02) * 1.35;
  const taxiMinutes = Math.max(8, (roadKm / 25) * 60);
  const taxiFare = taxiFareYuan(roadKm, night);
  const metroFare = metroFareYuan(found.km);
  const recommend = decide({
    attraction,
    transfers: found.transfers,
    metroMinutes,
    taxiMinutes,
    walk,
    raining: input.raining,
    friNight: input.friNight,
    departHour: input.departHour,
  });
  let reason = recommendReason(recommend, found.transfers, attraction, input);
  const only = found.segments[0];
  if (recommend === "metro" && found.transfers === 0 && only && only.stops <= 4) {
    reason = "就几站，坐地铁或出站走过去都行。票价按里程估算。";
  }
  return {
    stationIds: found.stationIds,
    segments: found.segments,
    transfers: found.transfers,
    metroMinutes,
    metroFareYuan: metroFare,
    taxiMinutes,
    taxiFareYuan: taxiFare,
    taxiFareIsEstimate: true,
    recommend,
    reason,
    partyNote: partyNote(metroFare, taxiFare),
    source: "local",
    offMap: false,
  };
}

function partyNote(metroFare: number, taxiFare: number): string {
  const three = metroFare * 3;
  if (taxiFare < three) return `若 3 人同行，打车约 ${taxiFare} 元，三张地铁票约 ${three} 元。`;
  return `若 3 人同行，三张地铁票约 ${three} 元，打车约 ${taxiFare} 元。`;
}

function decide(input: {
  attraction: Attraction;
  transfers: number;
  metroMinutes: number;
  taxiMinutes: number;
  walk: number;
  raining: boolean;
  friNight: boolean;
  departHour: number;
}): "metro" | "taxi" {
  const late = input.departHour >= 22.5;
  const taxiSaves = input.taxiMinutes + 20 <= input.metroMinutes;
  const wetWalk = input.raining && input.walk > 8;
  const taxiCase = taxiSaves || late || wetWalk || Boolean(input.attraction.preferTaxi) || (input.friNight && input.transfers >= 1);
  const metroCase =
    input.transfers <= 2 &&
    input.metroMinutes <= input.taxiMinutes + 15 &&
    !late &&
    input.walk <= 20 &&
    !input.raining;
  if (input.attraction.preferMetro && metroCase && !taxiSaves && !late && !wetWalk) return "metro";
  if (taxiCase && !metroCase) return "taxi";
  if (metroCase && !taxiCase) return "metro";
  if (taxiCase && metroCase) return input.attraction.preferMetro ? "metro" : "taxi";
  if (input.transfers === 0 && !late && !wetWalk) return "metro";
  return input.metroMinutes <= input.taxiMinutes + 25 ? "metro" : "taxi";
}

function recommendReason(
  recommend: "metro" | "taxi",
  transfers: number,
  attraction: Attraction,
  input: PlanInput,
): string {
  if (recommend === "metro") {
    if (transfers === 0) return "不用换乘，地铁更省事。票价按里程估算。";
    return `换乘 ${transfers} 次。票价按里程估算，末班大约 22:30–23:30，以车站为准。`;
  }
  if (attraction.preferTaxi) return "最后一截地铁覆盖差，打车更直接。费用按巡游车运价估算，不含等候。";
  if (input.raining) return "有雨，两端步行不舒服，更适合打车。费用不含堵车等候。";
  if (input.friNight && transfers >= 1) return "周五刚到，带着行李，少换乘更合适。打车费用为估算。";
  return "打车比地铁明显省时间。费用按巡游车运价估算，不含等候。";
}

function offMapPlan(input: PlanInput, origin: [number, number], night: boolean): RoutePlan {
  const attraction = input.attraction;
  const roadKm = attraction.roadKm ?? haversineKm(origin, [116.4, 39.9]) * 1.35;
  const taxiMinutes = attraction.roadMin ?? (roadKm / 40) * 60;
  const badaling = attraction.id === "badaling";
  const recommend = input.raining || attraction.preferTaxi ? "taxi" : badaling ? "metro" : "taxi";
  return {
    stationIds: [],
    segments: [],
    transfers: 0,
    metroMinutes: badaling ? 120 : taxiMinutes,
    metroFareYuan: 0,
    metroFareNote: badaling ? "市郊铁路 S2，票价以铁路部门为准" : "景区没有地铁",
    taxiMinutes,
    taxiFareYuan: taxiFareYuan(roadKm, night),
    taxiFareIsEstimate: true,
    recommend: input.raining ? "taxi" : recommend,
    reason: input.raining
      ? "出城且有雨，长城这一天不合适。若仍要去，只能打车或公交，预留回城时间。"
      : (attraction.accessNote ?? "出城景点。"),
    partyNote: `打车约 ${taxiFareYuan(roadKm, night)} 元，按市区巡游车运价估算，过路费另付。`,
    source: "local",
    offMap: true,
  };
}

function taxiOnly(origin: [number, number], dest: [number, number], night: boolean, reason: string): RoutePlan {
  const km = haversineKm(origin, dest) * 1.35;
  return {
    stationIds: [],
    segments: [],
    transfers: 0,
    metroMinutes: 0,
    metroFareYuan: 0,
    metroFareNote: "图上无连续地铁",
    taxiMinutes: (km / 25) * 60,
    taxiFareYuan: taxiFareYuan(km, night),
    taxiFareIsEstimate: true,
    recommend: "taxi",
    reason,
    partyNote: "",
    source: "local",
    offMap: false,
  };
}

export function returnMinutes(fromStationId: string, returnStationId: string | null, returnGcj: [number, number] | undefined): number {
  if (!returnStationId) {
    const from = stationOrThrow(fromStationId);
    const km = haversineKm(from.gcj02, returnGcj ?? from.gcj02) * 1.35;
    return (km / 25) * 60;
  }
  const found = choose(fromStationId, returnStationId);
  if (!found) return 90;
  const dest = stationOrThrow(returnStationId);
  return found.minutes + ORIGIN_WALK_MIN + 6 + (dest.transferWalkMin ? 0 : 0);
}

export function routePoints(segments: RouteSegment[]): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  for (const segment of segments) {
    const part = lineSubpath(segment.lineId, segment.from, segment.to);
    for (const point of part) {
      const last = points[points.length - 1];
      if (last && last.x === point.x && last.y === point.y) continue;
      points.push(point);
    }
  }
  return points;
}

export function lineName(lineId: LineId): string {
  return lineById[lineId].name;
}

export function conclusion(plan: RoutePlan): string {
  if (plan.offMap && plan.recommend === "taxi") {
    return `出城打车约 ${Math.round(plan.taxiMinutes)} 分钟，建议打车或旅游公交`;
  }
  if (plan.offMap && plan.recommend === "metro") {
    return `市郊铁路大约 ${Math.round(plan.metroMinutes)} 分钟，建议走 S2`;
  }
  const mode = plan.recommend === "metro" ? "地铁" : "打车";
  const minutes = plan.recommend === "metro" ? plan.metroMinutes : plan.taxiMinutes;
  const verb = plan.recommend === "metro" ? "坐地铁" : "打车";
  return `${mode}约 ${Math.round(minutes)} 分钟，建议${verb}`;
}

export interface LivePatch {
  metroMinutes?: number;
  metroFareYuan?: number;
  metroFareNote?: string;
  taxiMinutes?: number;
  taxiFareYuan?: number;
  taxiFareIsEstimate?: boolean;
  segments?: RouteSegment[];
  stationIds?: string[];
  transfers?: number;
}

/** 高德只替换分钟、票价，以及图内能对上的站序。 */
export function applyLive(plan: RoutePlan, live: LivePatch, input: PlanInput): RoutePlan {
  const next: RoutePlan = { ...plan, ...live, source: "amap" };
  if (live.segments) next.transfers = live.transfers ?? Math.max(0, live.segments.length - 1);
  const recommend = decide({
    attraction: input.attraction,
    transfers: next.transfers,
    metroMinutes: next.metroMinutes,
    taxiMinutes: next.taxiMinutes,
    walk: 6 + input.attraction.walkFromStationMin,
    raining: input.raining,
    friNight: input.friNight,
    departHour: input.departHour,
  });
  next.recommend = recommend;
  next.reason = `${recommendReason(recommend, next.transfers, input.attraction, input)} 时间为实时方案。`;
  next.partyNote = partyNote(next.metroFareYuan, next.taxiFareYuan);
  return next;
}

export function stitchStationPath(ids: string[]): { stationIds: string[]; segments: RouteSegment[]; transfers: number } | null {
  if (ids.length < 2) return null;
  const pieces: RouteSegment[] = [];
  const stationIds = [ids[0]];
  for (let index = 0; index < ids.length - 1; index += 1) {
    const found = choose(ids[index], ids[index + 1]);
    if (!found) return null;
    pieces.push(...found.segments);
    stationIds.push(...found.stationIds.slice(1));
  }
  const segments: RouteSegment[] = [];
  for (const segment of pieces) {
    const last = segments[segments.length - 1];
    if (last && last.lineId === segment.lineId && last.to === segment.from) {
      last.to = segment.to;
      last.stops += segment.stops;
      last.minutes += segment.minutes;
      last.via = last.via.concat(segment.via);
    } else {
      segments.push({ ...segment, via: [...segment.via] });
    }
  }
  return { stationIds, segments, transfers: Math.max(0, segments.length - 1) };
}

export function planDirectTaxi(origin: [number, number], attraction: Attraction, night: boolean, raining: boolean): RoutePlan {
  const destination = stationById[attraction.stationId];
  const target = destination?.gcj02 ?? origin;
  const km = attraction.offMap ? (attraction.roadKm ?? haversineKm(origin, target) * 1.35) : haversineKm(origin, target) * 1.35;
  const minutes = attraction.offMap ? (attraction.roadMin ?? (km / 40) * 60) : Math.max(12, (km / 25) * 60);
  return {
    stationIds: [],
    segments: [],
    transfers: 0,
    metroMinutes: minutes,
    metroFareYuan: 0,
    metroFareNote: "离图上车站太远，不画横跨全市的地铁线",
    taxiMinutes: minutes,
    taxiFareYuan: taxiFareYuan(km, night),
    taxiFareIsEstimate: true,
    recommend: "taxi",
    reason: raining
      ? "输入地点离最近车站超过 8 公里，而且有雨，建议打车直达。"
      : "输入地点离最近车站超过 8 公里。图上只标出景点，不画一条假地铁。",
    partyNote: `打车约 ${taxiFareYuan(km, night)} 元，按巡游车运价估算。`,
    source: "local",
    offMap: attraction.offMap,
  };
}

export function reachableFrom(origin: string): Set<string> {
  const seen = new Set<string>([origin]);
  const queue = [origin];
  while (queue.length) {
    const current = queue.shift();
    if (!current) break;
    for (const edge of edgesFrom(current)) {
      if (seen.has(edge.next)) continue;
      seen.add(edge.next);
      queue.push(edge.next);
    }
  }
  return seen;
}
