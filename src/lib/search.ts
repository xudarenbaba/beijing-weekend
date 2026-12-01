import { aliases } from "../data/aliases";
import { attractionById, attractions } from "../data/attractions";
import { stations } from "../data/stations";

const RECENTS_KEY = "happy-recent-attractions";

export interface SearchHit {
  kind: "attraction" | "station";
  id: string;
  name: string;
  note?: string;
}

export function searchPlaces(query: string): SearchHit[] {
  const text = query.trim().toLowerCase();
  if (!text) return [];
  const hits: SearchHit[] = [];
  const seen = new Set<string>();
  const push = (hit: SearchHit) => {
    const key = `${hit.kind}:${hit.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    hits.push(hit);
  };
  for (const attraction of attractions) {
    const hay = `${attraction.name}${attraction.tag}${attraction.summary}`.toLowerCase();
    if (hay.includes(text)) push({ kind: "attraction", id: attraction.id, name: attraction.name });
  }
  for (const alias of aliases) {
    if (alias.keys.some((key) => key.toLowerCase().includes(text) || text.includes(key.toLowerCase()))) {
      const station = stations.find((item) => item.id === alias.stationId);
      if (station) push({ kind: "station", id: station.id, name: station.name, note: alias.note });
    }
  }
  for (const station of stations) {
    if (station.name.toLowerCase().includes(text)) push({ kind: "station", id: station.id, name: station.name });
  }
  return hits.slice(0, 8);
}

export function readRecents(): string[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECENTS_KEY);
    const ids = raw ? (JSON.parse(raw) as string[]) : [];
    return ids.filter((id) => attractionById[id]).slice(0, 3);
  } catch {
    return [];
  }
}

export function pushRecent(id: string): string[] {
  const next = [id, ...readRecents().filter((item) => item !== id)].slice(0, 3);
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
    } catch {
      /* 忽略写不进的情况 */
    }
  }
  return next;
}
