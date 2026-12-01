export type LineId = "L1" | "L2" | "L4" | "L5" | "L6" | "L8" | "L10" | "L14" | "XJ";

export type Lod = "city" | "district" | "block";

export type SlotKey = "fri-night" | "sat" | "sun";

export type Indoor = "indoor" | "outdoor" | "mixed";

export interface Station {
  id: string;
  name: string;
  lines: LineId[];
  x: number;
  y: number;
  /** 经度、纬度，GCJ-02，只给高德和距离估算用 */
  gcj02: [number, number];
  labelLod: Lod;
  transferWalkMin?: number;
  labelAbove?: boolean;
}

export interface Edge {
  from: string;
  to: string;
  lineId: LineId;
  stops: number;
  minutes: number;
  km: number;
  kind: "ride" | "transfer";
  via?: string[];
}

export interface Attraction {
  id: string;
  name: string;
  stationId: string;
  anchor: { x: number; y: number };
  summary: string;
  itinerary: string;
  hours: string;
  ticket: string;
  reservation: string;
  durationMin: number;
  walkFromStationMin: number;
  indoor: Indoor;
  tag: string;
  timeWindows: SlotKey[];
  fullDay: boolean;
  offMap: boolean;
  closedMonday?: boolean;
  preferMetro?: boolean;
  preferTaxi?: boolean;
  clusterId?: string;
  chip: { hours: string; ticket: string; walk: string };
  /** 出城点的固定公路距离和用时（从市区算） */
  roadKm?: number;
  roadMin?: number;
  accessNote?: string;
  source: string;
  verifiedAt: string;
}

export interface RouteSegment {
  lineId: LineId;
  from: string;
  to: string;
  stops: number;
  minutes: number;
  via: string[];
}

export interface RoutePlan {
  stationIds: string[];
  segments: RouteSegment[];
  transfers: number;
  metroMinutes: number;
  metroFareYuan: number;
  metroFareNote?: string;
  taxiMinutes: number;
  taxiFareYuan: number;
  taxiFareIsEstimate: boolean;
  recommend: "metro" | "taxi";
  reason: string;
  partyNote: string;
  source: "local" | "amap";
  offMap: boolean;
}

export interface FrameRequest {
  kind: "fit" | "route" | "cluster" | "station" | "line";
  id?: string;
  nonce: number;
}

export type SheetSnap = "peek" | "half" | "full";

export interface DayWeather {
  date: string;
  text: string;
  tempMax: number;
  tempMin: number;
  precipMm: number;
  precipProb: number;
  windKmh: number;
  code: number;
  aqi: number | null;
}

export interface WeatherBundle {
  ok: true;
  days: DayWeather[];
  source: "open-meteo" | "amap";
}

export interface WeatherState {
  ok: false;
  message: string;
}

export type WeatherResult = WeatherBundle | WeatherState;

export interface WeekendCard {
  slot: SlotKey;
  date: string;
  label: string;
  attractionId: string;
  note: string;
  leaveBy: string | null;
}

export interface LineDef {
  id: LineId;
  name: string;
  color: string;
  loop: boolean;
  geometry: Array<string | { x: number; y: number }>;
}

export interface ClusterDef {
  id: string;
  name: string;
  members: string[];
}

export interface ReturnPoint {
  id: string;
  name: string;
  stationId: string | null;
  gcj02?: [number, number];
}
