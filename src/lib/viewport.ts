import type { Lod } from "../types";

export const MAP_W = 1520;
export const MAP_H = 980;

export function fitScale(viewW: number, viewH: number): number {
  if (viewW <= 0 || viewH <= 0) return 0.4;
  return Math.min(viewW / MAP_W, viewH / MAP_H);
}

export function lodOf(scale: number, fit: number): Lod {
  const ratio = scale / Math.max(fit, 0.0001);
  if (ratio < 1.35) return "city";
  if (ratio < 2.2) return "district";
  return "block";
}

export interface FrameTransform {
  x: number;
  y: number;
  scale: number;
}

export function framePoints(
  points: Array<{ x: number; y: number }>,
  viewW: number,
  viewH: number,
  minScale: number,
  maxScale: number,
  pad = 72,
): FrameTransform {
  if (!points.length || viewW <= 0 || viewH <= 0) {
    return { x: 0, y: 0, scale: minScale };
  }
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
  const width = Math.max(80, maxX - minX);
  const height = Math.max(80, maxY - minY);
  const availableW = Math.max(120, viewW - pad * 2);
  const availableH = Math.max(120, viewH - pad * 2);
  let scale = Math.min(availableW / width, availableH / height);
  scale = Math.max(minScale, Math.min(maxScale, scale));
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  return {
    x: viewW / 2 - centerX * scale,
    y: viewH / 2 - centerY * scale,
    scale,
  };
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** 松手后视口每一边仍至少有 25% 盖着图，边缘的站因此可以停在画面中央。 */
export function clampPan(
  positionX: number,
  positionY: number,
  scale: number,
  viewW: number,
  viewH: number,
): { x: number; y: number } {
  const minX = viewW * 0.25 - MAP_W * scale;
  const maxX = viewW * 0.75;
  const minY = viewH * 0.25 - MAP_H * scale;
  const maxY = viewH * 0.75;
  return {
    x: Math.min(maxX, Math.max(minX, positionX)),
    y: Math.min(maxY, Math.max(minY, positionY)),
  };
}
