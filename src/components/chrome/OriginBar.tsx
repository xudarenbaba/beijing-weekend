import { useState } from "react";
import { searchPlaces } from "../../lib/search";

export interface WeatherDayView {
  label: string;
  date: string;
  text: string;
  temp: string;
  aqi: string | null;
  badAir: boolean;
}

interface OriginBarProps {
  originStationId: string;
  destinationName: string | null;
  weatherDays: WeatherDayView[];
  weatherNote: string;
  onPreset: (stationId: "changying" | "guomao") => void;
  onPickDestination: (id: string) => void;
  onClearDestination: () => void;
  onQuery: (value: string) => void;
}

export function OriginBar({
  originStationId,
  destinationName,
  weatherDays,
  weatherNote,
  onPreset,
  onPickDestination,
  onClearDestination,
  onQuery,
}: OriginBarProps) {
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const hits = editing ? searchPlaces(draft).filter((hit) => hit.kind === "attraction").slice(0, 6) : [];
  const shown = editing ? draft : (destinationName ?? "");

  const commit = (id: string) => {
    onPickDestination(id);
    setDraft("");
    setEditing(false);
    onQuery("");
  };

  return (
    <section className="origin-bar" aria-label="出发和目的地">
      <p className="field-label">出发点</p>
      <div className="origin-row" role="radiogroup" aria-label="出发点">
        <button
          type="button"
          className={originStationId === "changying" ? "origin-button active" : "origin-button"}
          role="radio"
          aria-checked={originStationId === "changying"}
          onClick={() => onPreset("changying")}
        >
          常营
        </button>
        <button
          type="button"
          className={originStationId === "guomao" ? "origin-button active" : "origin-button"}
          role="radio"
          aria-checked={originStationId === "guomao"}
          onClick={() => onPreset("guomao")}
        >
          国贸
        </button>
      </div>
      <form
        className="dest-field"
        onSubmit={(event) => {
          event.preventDefault();
          const first = searchPlaces(draft).find((hit) => hit.kind === "attraction");
          if (first) commit(first.id);
        }}
      >
        <label className="field-label" htmlFor="destination-search">
          目的地
        </label>
        <div className="search">
          <input
            id="destination-search"
            value={shown}
            placeholder="搜索景点，或在地图上双击"
            aria-label="搜索目的地"
            autoComplete="off"
            onFocus={() => {
              setEditing(true);
              setDraft("");
              onQuery("");
            }}
            onBlur={() => {
              window.setTimeout(() => {
                setEditing(false);
                onQuery("");
              }, 120);
            }}
            onChange={(event) => {
              setDraft(event.target.value);
              onQuery(event.target.value);
            }}
          />
          {destinationName && !editing ? (
            <button
              type="button"
              className="clear-dest"
              aria-label="取消目的地"
              onClick={onClearDestination}
            >
              ×
            </button>
          ) : null}
        </div>
      </form>
      {editing && draft.trim() ? (
        <ul className="search-hits">
          {hits.length ? (
            hits.map((hit) => (
              <li key={hit.id}>
                <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => commit(hit.id)}>
                  <strong>{hit.name}</strong>
                  <span>景点</span>
                </button>
              </li>
            ))
          ) : (
            <li className="search-empty">没有这个景点</li>
          )}
        </ul>
      ) : null}
      <div className="weather-grid" aria-label="最近的周六和周日">
        {weatherDays.map((day) => (
          <article key={day.label} className="weather-day">
            <em>
              {day.label} {day.date}
            </em>
            <strong>{day.text}</strong>
            <span>{day.temp}</span>
            {day.aqi ? <span className={day.badAir ? "bad-air" : undefined}>{day.aqi}</span> : null}
          </article>
        ))}
      </div>
      <p className="credit">{weatherNote}</p>
    </section>
  );
}
