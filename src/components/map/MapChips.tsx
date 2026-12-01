import type { ReactNode } from "react";
import type { Attraction, Lod } from "../../types";

interface MapChipsProps {
  lod: Lod;
  items: ChipItem[];
  scale: number;
  x: number;
  y: number;
  width: number;
  height: number;
  onToggle: (id: string) => void;
  onHover: (id: string | null) => void;
}

export interface ChipItem {
  attraction: Attraction;
  suitability: string | null;
  priority: number;
  selected: boolean;
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.left + b.width && a.left + a.width > b.left && a.top < b.top + b.height && a.top + a.height > b.top;
}

export function MapChips({ lod, items, scale, x, y, width, height, onToggle, onHover }: MapChipsProps) {
  if (lod !== "block" || width <= 0) return null;
  const placed: Rect[] = [];
  const ordered = [...items].sort((a, b) => b.priority - a.priority);
  const nodes: ReactNode[] = [];
  for (const item of ordered) {
    const left = x + item.attraction.anchor.x * scale;
    const top = y + item.attraction.anchor.y * scale;
    if (left < -30 || top < -30 || left > width - 24 || top > height - 24) continue;
    const full: Rect = { left, top: top + 8, width: 178, height: item.suitability ? 92 : 76 };
    const nameOnly: Rect = { left, top: top + 8, width: 132, height: 34 };
    const fullFree = !placed.some((rect) => overlaps(rect, full));
    const compact = !fullFree && !placed.some((rect) => overlaps(rect, nameOnly));
    if (!fullFree && !compact) continue;
    const rect = fullFree ? full : nameOnly;
    placed.push(rect);
    nodes.push(
      <button
        key={item.attraction.id}
        type="button"
        className={item.selected ? "chip selected" : "chip"}
        style={{ left: rect.left, top: rect.top, width: rect.width }}
        onDoubleClick={(event) => {
          event.preventDefault();
          onToggle(item.attraction.id);
        }}
        onMouseEnter={() => onHover(item.attraction.id)}
        onMouseLeave={() => onHover(null)}
      >
        <strong>{item.attraction.name}</strong>
        {item.selected ? <em>当前终点</em> : null}
        {fullFree ? (
          <>
            {item.suitability ? <span>{item.suitability}</span> : null}
            <span>{item.attraction.chip.hours}</span>
            <span>{item.attraction.chip.ticket}</span>
            <span>{item.attraction.chip.walk}</span>
          </>
        ) : null}
      </button>,
    );
  }
  return <div className="chips">{nodes}</div>;
}
