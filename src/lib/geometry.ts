import { lineById } from "../data/lines";
import { stationById } from "../data/stations";
import type { LineId } from "../types";

export interface MapPoint {
  x: number;
  y: number;
  stationId?: string;
}

export function lineGeometry(lineId: LineId): MapPoint[] {
  const line = lineById[lineId];
  return line.geometry.map((point) => {
    if (typeof point === "string") {
      const station = stationById[point];
      if (!station) throw new Error(`线路 ${lineId} 引用了未知站 ${point}`);
      return { x: station.x, y: station.y, stationId: station.id };
    }
    return { x: point.x, y: point.y };
  });
}

function walk(ring: MapPoint[], start: number, steps: number, dir: 1 | -1): MapPoint[] {
  const points: MapPoint[] = [];
  const total = ring.length;
  let cursor = start;
  for (let step = 0; step <= steps; step += 1) {
    points.push(ring[cursor]);
    cursor = (cursor + dir + total) % total;
  }
  return points;
}

/** 环线取较短的那一段，避免从首尾接缝绕远。 */
export function lineSubpath(lineId: LineId, from: string, to: string): MapPoint[] {
  const geometry = lineGeometry(lineId);
  const line = lineById[lineId];
  const closed =
    line.loop &&
    geometry.length > 2 &&
    geometry[0].stationId !== undefined &&
    geometry[0].stationId === geometry[geometry.length - 1].stationId;
  const ring = closed ? geometry.slice(0, -1) : geometry;

  if (from === to) {
    const station = stationById[from];
    return [{ x: station.x, y: station.y, stationId: from }];
  }

  const fromIdx: number[] = [];
  const toIdx: number[] = [];
  ring.forEach((point, index) => {
    if (point.stationId === from) fromIdx.push(index);
    if (point.stationId === to) toIdx.push(index);
  });
  if (!fromIdx.length || !toIdx.length) {
    const start = stationById[from];
    const end = stationById[to];
    return [
      { x: start.x, y: start.y, stationId: from },
      { x: end.x, y: end.y, stationId: to },
    ];
  }

  if (!closed) {
    let best: { i: number; j: number; len: number } | null = null;
    for (const i of fromIdx) {
      for (const j of toIdx) {
        if (i === j) continue;
        const len = Math.abs(j - i);
        if (!best || len < best.len) best = { i, j, len };
      }
    }
    if (!best) return [ring[fromIdx[0]]];
    const slice = ring.slice(Math.min(best.i, best.j), Math.max(best.i, best.j) + 1);
    if (best.i > best.j) slice.reverse();
    return slice;
  }

  const total = ring.length;
  let best: { i: number; dir: 1 | -1; len: number } | null = null;
  for (const i of fromIdx) {
    for (const j of toIdx) {
      if (i === j) continue;
      const forward = (j - i + total) % total;
      const backward = (i - j + total) % total;
      if (!best || forward < best.len) best = { i, dir: 1, len: forward };
      if (backward < (best?.len ?? Infinity)) best = { i, dir: -1, len: backward };
    }
  }
  if (!best) return [ring[fromIdx[0]]];
  return walk(ring, best.i, best.len, best.dir);
}

export function pointsToPath(points: MapPoint[]): string {
  return points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x} ${point.y}`).join(" ");
}
