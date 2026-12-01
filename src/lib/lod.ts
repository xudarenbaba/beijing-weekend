import { attractionById } from "../data/attractions";
import type { ClusterDef } from "../types";
import type { Lod } from "../types";
import { framePoints, type FrameTransform } from "./viewport";

export function clusterCenter(cluster: ClusterDef): { x: number; y: number } {
  const members = cluster.members.map((id) => attractionById[id]).filter((item) => item && !item.offMap);
  if (!members.length) return { x: 760, y: 490 };
  const x = members.reduce((sum, item) => sum + item.anchor.x, 0) / members.length;
  const y = members.reduce((sum, item) => sum + item.anchor.y, 0) / members.length;
  return { x, y };
}

export function frameCluster(
  points: Array<{ x: number; y: number }>,
  viewW: number,
  viewH: number,
  fit: number,
): FrameTransform {
  const maxScale = fit * 4;
  const base = framePoints(points, viewW, viewH, fit, maxScale, 64);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const district = Math.min(maxScale, fit * 1.45);
  const cap = Math.min(maxScale, fit * 2.15);
  const scale = Math.min(cap, Math.max(base.scale, district));
  return {
    x: viewW / 2 - cx * scale,
    y: viewH / 2 - cy * scale,
    scale,
  };
}

export function nearestCluster(clusters: ClusterDef[], x: number, y: number): ClusterDef {
  let best = clusters[0];
  let bestDistance = Infinity;
  for (const cluster of clusters) {
    const center = clusterCenter(cluster);
    const distance = (center.x - x) ** 2 + (center.y - y) ** 2;
    if (distance < bestDistance) {
      best = cluster;
      bestDistance = distance;
    }
  }
  return best;
}

export function showStationLabel(lod: Lod, labelLod: Lod, onRoute: boolean): boolean {
  if (lod === "block") return true;
  if (onRoute && lod !== "city") return true;
  if (lod === "city") return labelLod === "city";
  return labelLod === "city" || labelLod === "district";
}
