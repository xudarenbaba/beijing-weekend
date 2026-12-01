import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from "react-zoom-pan-pinch";
import { attractionById, attractions } from "../../data/attractions";
import { clusterById, clusters } from "../../data/clusters";
import { edges } from "../../data/edges";
import { lineById, lines } from "../../data/lines";
import { stationById, stations } from "../../data/stations";
import { lineGeometry, lineSubpath, pointsToPath } from "../../lib/geometry";
import { frameCluster, nearestCluster } from "../../lib/lod";
import { lineName, planRoute, routePoints } from "../../lib/route";
import { searchPlaces } from "../../lib/search";
import { clampPan, lodOf, framePoints, MAP_H, MAP_W, prefersReducedMotion } from "../../lib/viewport";
import type { TravelMode } from "../sheet/RoutePlanView";
import type { FrameRequest, LineId, RoutePlan, SlotKey, WeatherResult } from "../../types";
import { attractionSuitability, weekendSlots, type SlotDay } from "../../lib/weekend";
import { MapChips, type ChipItem } from "./MapChips";
import { MapControls } from "./MapControls";

export interface MapInset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface SchematicMapProps {
  originStationId: string;
  feederLabel: string | null;
  destinationId: string | null;
  plan: RoutePlan | null;
  travelMode: TravelMode;
  query: string;
  weather: WeatherResult | null;
  pickedSlot: SlotKey | null;
  frameRequest: FrameRequest | null;
  controlsRight: number;
  controlsBottom: number;
  onFrameDone: () => void;
  onToggleAttraction: (id: string) => void;
  onSelectOrigin: (stationId: string) => void;
  onEscape: () => void;
  inset: MapInset;
}

interface View {
  w: number;
  h: number;
  fit: number;
}

interface TransformState {
  scale: number;
  positionX: number;
  positionY: number;
}

function motion(): number {
  return prefersReducedMotion() ? 0 : 320;
}

function bendPoint(from: { x: number; y: number }, to: { x: number; y: number }) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(90, len * 0.16);
  return { x: (from.x + to.x) / 2 + (-dy / len) * bend, y: (from.y + to.y) / 2 + (dx / len) * bend };
}

function taxiGeometry(from: { x: number; y: number }, to: { x: number; y: number }) {
  const mid = bendPoint(from, to);
  return { d: `M ${from.x} ${from.y} Q ${mid.x} ${mid.y} ${to.x} ${to.y}`, points: [from, mid, to] };
}

function visibleFit(viewW: number, viewH: number, inset: MapInset): { x: number; y: number; scale: number } {
  const width = Math.max(160, viewW - inset.left - inset.right);
  const height = Math.max(160, viewH - inset.top - inset.bottom);
  const scale = Math.min(width / MAP_W, height / MAP_H);
  return {
    scale,
    x: inset.left + (width - MAP_W * scale) / 2,
    y: inset.top + (height - MAP_H * scale) / 2,
  };
}

const HOMES = new Set(["changying", "guomao"]);

function screenUnits(px: number, scale: number): number {
  return px / Math.max(scale, 0.05);
}

export function SchematicMap({
  originStationId,
  feederLabel,
  destinationId,
  plan,
  travelMode,
  query,
  weather,
  pickedSlot,
  frameRequest,
  controlsRight,
  controlsBottom,
  onFrameDone,
  onToggleAttraction,
  onSelectOrigin,
  onEscape,
  inset,
}: SchematicMapProps) {
  const apiRef = useRef<ReactZoomPanPinchRef | null>(null);
  const fitRef = useRef(0.45);
  const [viewBox, setViewBox] = useState<View>({ w: 1200, h: 800, fit: 0.45 });
  const [transform, setTransform] = useState<TransformState>({ scale: 0.45, positionX: 0, positionY: 0 });
  const [hoverId, setHoverId] = useState<string | null>(null);
  const slots = useMemo<SlotDay[]>(() => weekendSlots(new Date()), []);

  const read = () => apiRef.current?.instance.transformState;

  const focusPoints = (points: Array<{ x: number; y: number }>, cluster = false) => {
    const api = apiRef.current;
    const state = read();
    if (!api || !state || !points.length) return;
    const innerW = Math.max(160, viewBox.w - inset.left - inset.right);
    const innerH = Math.max(160, viewBox.h - inset.top - inset.bottom);
    const framed = cluster
      ? frameCluster(points, innerW, innerH, viewBox.fit)
      : framePoints(points, innerW, innerH, viewBox.fit, viewBox.fit * 4, 72);
    api.setTransform(framed.x + inset.left, framed.y + inset.top, framed.scale, motion());
  };

  const fitAll = () => {
    const api = apiRef.current;
    const wrap = api?.instance.wrapperComponent;
    if (!api || !wrap) return;
    const placed = visibleFit(wrap.clientWidth, wrap.clientHeight, inset);
    fitRef.current = placed.scale;
    setViewBox({ w: wrap.clientWidth, h: wrap.clientHeight, fit: placed.scale });
    api.setTransform(placed.x, placed.y, placed.scale, motion());
  };

  const zoomBy = (factor: number) => {
    const api = apiRef.current;
    const state = read();
    if (!api || !state) return;
    const next = Math.min(viewBox.fit * 4, Math.max(viewBox.fit, state.scale * factor));
    const cx = inset.left + (viewBox.w - inset.left - inset.right) / 2;
    const cy = inset.top + (viewBox.h - inset.top - inset.bottom) / 2;
    const contentX = (cx - state.positionX) / state.scale;
    const contentY = (cy - state.positionY) / state.scale;
    const placed = clampPan(cx - contentX * next, cy - contentY * next, next, viewBox.w, viewBox.h);
    api.setTransform(placed.x, placed.y, next, motion());
  };

  const settlePan = () => {
    const api = apiRef.current;
    const state = read();
    const wrap = api?.instance.wrapperComponent;
    if (!api || !state || !wrap) return;
    const placed = clampPan(state.positionX, state.positionY, state.scale, wrap.clientWidth, wrap.clientHeight);
    if (Math.abs(placed.x - state.positionX) < 0.5 && Math.abs(placed.y - state.positionY) < 0.5) return;
    api.setTransform(placed.x, placed.y, state.scale, motion());
  };

  useEffect(() => {
    let stop = false;
    let observer: ResizeObserver | null = null;
    const attach = () => {
      if (stop) return;
      const api = apiRef.current;
      const wrap = api?.instance.wrapperComponent;
      if (!api || !wrap) {
        requestAnimationFrame(attach);
        return;
      }
      const applyMeasure = () => {
        const placed = visibleFit(wrap.clientWidth, wrap.clientHeight, inset);
        const state = api.instance.transformState;
        if (state.scale <= fitRef.current * 1.08) api.setTransform(placed.x, placed.y, placed.scale, 0);
        fitRef.current = placed.scale;
        setViewBox({ w: wrap.clientWidth, h: wrap.clientHeight, fit: placed.scale });
      };
      applyMeasure();
      observer = new ResizeObserver(() => applyMeasure());
      observer.observe(wrap);
    };
    attach();
    return () => {
      stop = true;
      observer?.disconnect();
    };
  }, [inset.left, inset.right, inset.top, inset.bottom]);

  useEffect(() => {
    if (!frameRequest || !apiRef.current) return;
    if (frameRequest.kind === "fit") fitAll();
    else if (frameRequest.kind === "route") {
      const destination = destinationId ? attractionById[destinationId] : null;
      const originStation = stationById[originStationId];
      if (travelMode === "taxi" && destination && !destination.offMap && originStation) {
        focusPoints(taxiGeometry(originStation, destination.anchor).points);
      } else if (travelMode === "metro" && plan?.segments.length) {
        focusPoints(routePoints(plan.segments));
      } else if (destination && !destination.offMap) {
        focusPoints([destination.anchor]);
      }
    } else if (frameRequest.kind === "cluster" && frameRequest.id && clusterById[frameRequest.id]) {
      const cluster = clusterById[frameRequest.id];
      focusPoints(
        cluster.members.map((id) => attractionById[id].anchor),
        true,
      );
    } else if (frameRequest.kind === "station" && frameRequest.id && stationById[frameRequest.id]) {
      const station = stationById[frameRequest.id];
      focusPoints([{ x: station.x, y: station.y }]);
    } else if (frameRequest.kind === "line" && frameRequest.id) {
      focusPoints(lineGeometry(frameRequest.id as LineId));
    }
    onFrameDone();
  }, [frameRequest]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      if (event.key === "Escape") {
        onEscape();
        return;
      }
      if (event.key === "+" || event.key === "=") zoomBy(1.6);
      else if (event.key === "-" || event.key === "_") zoomBy(1 / 1.6);
      else if (event.key === "0") fitAll();
      else if (event.key === "ArrowLeft") nudge(80, 0);
      else if (event.key === "ArrowRight") nudge(-80, 0);
      else if (event.key === "ArrowUp") nudge(0, 80);
      else if (event.key === "ArrowDown") nudge(0, -80);
      else return;
      event.preventDefault();
    };
    const nudge = (dx: number, dy: number) => {
      const api = apiRef.current;
      const state = read();
      if (!api || !state) return;
      const placed = clampPan(state.positionX + dx, state.positionY + dy, state.scale, viewBox.w, viewBox.h);
      api.setTransform(placed.x, placed.y, state.scale, 0);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const lod = lodOf(transform.scale, viewBox.fit);
  const routeStations = useMemo(() => new Set(plan?.stationIds ?? []), [plan]);
  const transferStations = useMemo(() => {
    const found = new Set<string>();
    plan?.segments.forEach((segment, index) => {
      if (plan.segments[index + 1]) found.add(segment.to);
    });
    return found;
  }, [plan]);
  const matched = useMemo(() => {
    if (!query.trim()) return null;
    return new Set(searchPlaces(query).filter((hit) => hit.kind === "attraction").map((hit) => hit.id));
  }, [query]);
  const origin = stationById[originStationId];
  const destination = destinationId ? attractionById[destinationId] : null;
  const showMetro = travelMode === "metro" && Boolean(plan?.segments.length);
  const taxi = travelMode === "taxi" && destination && !destination.offMap ? taxiGeometry(origin, destination.anchor) : null;
  const routeSpans = showMetro && plan
    ? plan.segments.map((segment) => ({
        key: `${segment.lineId}-${segment.from}-${segment.to}`,
        color: lineById[segment.lineId].color,
        d: pointsToPath(lineSubpath(segment.lineId, segment.from, segment.to)),
      }))
    : [];
  const flowD = routeSpans.length && plan ? pointsToPath(routePoints(plan.segments)) : "";
  const zoom = transform.scale / Math.max(viewBox.fit, 0.05);
  const namePx = Math.min(18, 12.5 + Math.max(0, zoom - 1) * 1.8);
  const stationPx = Math.min(16, 11.5 + Math.max(0, zoom - 1) * 1.4);
  const nameSize = screenUnits(namePx, transform.scale);
  const stationSize = screenUnits(stationPx, transform.scale);
  const poiR = screenUnits(Math.min(9, 5.6 + Math.max(0, zoom - 1) * 0.9), transform.scale);
  const stationR = screenUnits(Math.min(6.5, 4.3 + Math.max(0, zoom - 1) * 0.55), transform.scale);
  const hit = 22 / Math.max(transform.scale, 0.2);

  const chipItems: ChipItem[] = attractions
    .filter((item) => !item.offMap)
    .map((item) => ({
      attraction: item,
      suitability: attractionSuitability(item, weather, slots, pickedSlot),
      selected: item.id === destinationId,
      priority: (item.id === destinationId ? 100 : 0) + (item.id === hoverId ? 40 : 0) + (item.stationId === originStationId ? 10 : 0),
    }));

  const hover = hoverId ? attractionById[hoverId] : null;
  const hoverPlan = hover && !hover.offMap ? planRoute({ originStationId, attraction: hover, raining: false, friNight: false, departHour: 10 }) : null;
  const hoverText = hoverPlan ? `${hoverPlan.transfers === 0 && hoverPlan.segments[0] ? lineName(hoverPlan.segments[0].lineId) : `${hoverPlan.transfers} 次换乘`} · ${hoverPlan.segments.reduce((sum, segment) => sum + segment.stops, 0)} 站` : "";
  const hoverSuit = hover ? attractionSuitability(hover, weather, slots, pickedSlot) : null;

  const onDoubleClick = (event: MouseEvent<SVGSVGElement>) => {
    const api = apiRef.current;
    const state = read();
    const rect = api?.instance.wrapperComponent?.getBoundingClientRect();
    if (!api || !state || !rect) return;
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;
    const contentX = (localX - state.positionX) / state.scale;
    const contentY = (localY - state.positionY) / state.scale;
    const maxScale = viewBox.fit * 4;
    if (state.scale < maxScale * 0.92) {
      const next = Math.min(maxScale, state.scale * 1.6);
      const placed = clampPan(localX - contentX * next, localY - contentY * next, next, rect.width, rect.height);
      api.setTransform(placed.x, placed.y, next, motion());
      return;
    }
    const cluster = nearestCluster(clusters, contentX, contentY);
    focusPoints(
      cluster.members.map((id) => attractionById[id].anchor),
      true,
    );
  };

  return (
    <div className="map-stage">
      <TransformWrapper
        minScale={viewBox.fit}
        maxScale={Math.max(viewBox.fit * 4, viewBox.fit + 0.01)}
        limitToBounds={false}
        centerOnInit={false}
        smooth
        doubleClick={{ disabled: true }}
        panning={{ velocityDisabled: true }}
        alignmentAnimation={{ disabled: true }}
        wheel={{ step: 0.12, smoothStep: 0.0014 }}
        onPanningStop={settlePan}
        onWheelStop={settlePan}
        onPinchingStop={settlePan}
        onInit={(ref) => {
          apiRef.current = ref;
          const wrap = ref.instance.wrapperComponent;
          if (!wrap) return;
          const placed = visibleFit(wrap.clientWidth, wrap.clientHeight, inset);
          fitRef.current = placed.scale;
          setViewBox({ w: wrap.clientWidth, h: wrap.clientHeight, fit: placed.scale });
          ref.setTransform(placed.x, placed.y, placed.scale, 0);
        }}
        onTransformed={(_ref, state) => {
          setTransform((prev) =>
            prev.scale === state.scale && prev.positionX === state.positionX && prev.positionY === state.positionY ? prev : state,
          );
        }}
      >
        <TransformComponent wrapperClass="map-wrap" contentClass="map-content">
          <svg
            className="schematic"
            width={MAP_W}
            height={MAP_H}
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            role="img"
            aria-label="北京游客线路图"
            onDoubleClick={onDoubleClick}
          >
            <rect className="paper" x={0} y={0} width={MAP_W} height={MAP_H} />
            {lines.map((line) => (
              <path
                key={line.id}
                className={showMetro ? "metro-line quiet" : "metro-line"}
                d={pointsToPath(lineGeometry(line.id))}
                stroke={line.color}
                strokeWidth={8}
              />
            ))}
            {routeSpans.map((span) => (
              <path key={`${span.key}-halo`} className="route-halo" d={span.d} />
            ))}
            {routeSpans.map((span) => (
              <path key={span.key} className="route-span" d={span.d} stroke={span.color} />
            ))}
            {flowD ? <path key={flowD} className="route-flow" d={flowD} pathLength={100} /> : null}
            {taxi ? <path key={taxi.d} className="taxi-line" d={taxi.d} /> : null}
            {stations.map((station) => {
              const home = HOMES.has(station.id);
              const transfer = station.lines.length > 1;
              const onRoute = showMetro && routeStations.has(station.id);
              const labelY = station.labelAbove ? station.y - stationSize * 0.9 : station.y + stationSize * 1.15;
              const quietStation = showMetro && !onRoute && !home;
              return (
                <g
                  key={station.id}
                  className={quietStation ? "station quiet" : home ? "residence" : "station"}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (home) onSelectOrigin(station.id);
                    else focusPoints([{ x: station.x, y: station.y }]);
                  }}
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    event.preventDefault();
                    const linked = attractions.filter((item) => item.stationId === station.id && !item.offMap);
                    const selectedHere = destinationId != null && linked.some((item) => item.id === destinationId);
                    if (selectedHere && destinationId) onToggleAttraction(destinationId);
                    else if (linked.length === 1) onToggleAttraction(linked[0].id);
                  }}
                >
                  <circle className="hit" cx={station.x} cy={station.y} r={hit} />
                  {transfer ? <circle className="transfer-ring" cx={station.x} cy={station.y} r={stationR + 3} /> : null}
                  <circle className={home && station.id === originStationId ? "residence-dot origin" : home ? "residence-dot" : "station-dot"} cx={station.x} cy={station.y} r={home ? stationR + 2.5 : stationR} />
                  <text
                    className={home ? "residence-label" : "station-label"}
                    x={station.x}
                    y={labelY}
                    textAnchor="middle"
                    style={{ fontSize: home ? stationSize * 1.15 : stationSize, strokeWidth: stationSize * 0.2 }}
                  >
                    {station.name}
                    {zoom >= 2.2 && station.transferWalkMin ? ` · 换乘 ${station.transferWalkMin} 分钟` : ""}
                  </text>
                </g>
              );
            })}
            {zoom >= 1.7
              ? edges.flatMap((edge) => {
                  if (!edge.via?.length) return [];
                  const from = stationById[edge.from];
                  const to = stationById[edge.to];
                  return edge.via.map((name, index) => {
                    const t = (index + 1) / ((edge.via?.length ?? 1) + 1);
                    return (
                      <text
                        key={`${edge.lineId}-${name}`}
                        className="minor-label"
                        x={from.x + (to.x - from.x) * t}
                        y={from.y + (to.y - from.y) * t}
                        textAnchor="middle"
                        style={{ fontSize: stationSize * 0.82, strokeWidth: stationSize * 0.16 }}
                      >
                        {name}
                      </text>
                    );
                  });
                })
              : null}
            {feederLabel ? (
              <g className="feeder">
                <line x1={origin.x + 48} y1={origin.y - 42} x2={origin.x} y2={origin.y} />
                <text x={origin.x + 52} y={origin.y - 48}>
                  {feederLabel}
                </text>
              </g>
            ) : null}
            {attractions.map((attraction) => {
              if (attraction.offMap) return null;
              const station = stationById[attraction.stationId];
              const selected = attraction.id === destinationId;
              const dim = Boolean(matched && !matched.has(attraction.id));
              return (
                <g
                  key={attraction.id}
                  className={selected ? "poi selected" : dim ? "poi dim" : "poi"}
                  onClick={(event) => event.stopPropagation()}
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    event.preventDefault();
                    onToggleAttraction(attraction.id);
                  }}
                  onMouseEnter={() => setHoverId(attraction.id)}
                  onMouseLeave={() => setHoverId((current) => (current === attraction.id ? null : current))}
                >
                  {zoom >= 1.45 ? <line className="leader" x1={station.x} y1={station.y} x2={attraction.anchor.x} y2={attraction.anchor.y} /> : null}
                  <circle className="hit" cx={attraction.anchor.x} cy={attraction.anchor.y} r={hit} />
                  <circle className="poi-dot" cx={attraction.anchor.x} cy={attraction.anchor.y} r={poiR} />
                  <text
                    className="poi-label"
                    x={attraction.anchor.x}
                    y={attraction.anchor.y - poiR - screenUnits(4, transform.scale)}
                    textAnchor="middle"
                    style={{ fontSize: nameSize, strokeWidth: nameSize * 0.2 }}
                  >
                    {attraction.name}
                    {selected ? " · 当前终点" : ""}
                  </text>
                </g>
              );
            })}
            {showMetro && zoom >= 1.35
              ? [...transferStations].map((id) => {
                  const station = stationById[id];
                  if (!station) return null;
                  return (
                    <text key={`transfer-${id}`} className="route-transfer" x={station.x + stationSize * 0.7} y={station.y - stationSize * 0.85} style={{ fontSize: stationSize * 0.85 }}>
                      换乘
                    </text>
                  );
                })
              : null}
          </svg>
        </TransformComponent>
      </TransformWrapper>
      <MapChips
        lod={lod}
        items={chipItems}
        scale={transform.scale}
        x={transform.positionX}
        y={transform.positionY}
        width={viewBox.w}
        height={viewBox.h}
        onToggle={onToggleAttraction}
        onHover={setHoverId}
      />
      {hover && lod !== "block" ? (
        <div className="hover-card" style={{ left: transform.positionX + hover.anchor.x * transform.scale + 14, top: transform.positionY + hover.anchor.y * transform.scale - 8 }}>
          <strong>{hover.name}</strong>
          <span>{hoverText || hover.tag}</span>
          {hoverSuit ? <span>{hoverSuit}</span> : null}
        </div>
      ) : null}
      <MapControls
        right={controlsRight}
        bottom={controlsBottom}
        routeEnabled={Boolean(plan && (plan.segments.length || destinationId))}
        onZoomIn={() => zoomBy(1.6)}
        onZoomOut={() => zoomBy(1 / 1.6)}
        onFit={fitAll}
        onRoute={() => {
          if (taxi) focusPoints(taxi.points);
          else if (showMetro && plan) focusPoints(routePoints(plan.segments));
          else if (destination && !destination.offMap) focusPoints([destination.anchor]);
        }}
      />
      <p className="lod-pill" style={{ right: inset.right }}>
        {lod === "city" ? "全市" : lod === "district" ? "城区" : "街区"}
        {plan ? ` · ${travelMode === "taxi" ? "打车" : "地铁"}` : ""}
      </p>
    </div>
  );
}
