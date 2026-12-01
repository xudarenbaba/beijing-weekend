import { useEffect, useMemo, useRef, useState } from "react";
import { HintBanner } from "./components/chrome/HintBanner";
import { OriginBar, type WeatherDayView } from "./components/chrome/OriginBar";
import { SchematicMap, type MapInset } from "./components/map/SchematicMap";
import { AttractionDetail } from "./components/sheet/AttractionDetail";
import { RoutePlanView, type TravelMode } from "./components/sheet/RoutePlanView";
import { attractionById } from "./data/attractions";
import { stationById } from "./data/stations";
import { enrichPlan } from "./lib/amap";
import { planRoute, type PlanInput } from "./lib/route";
import { loadWeather } from "./lib/weather";
import { addDays, attractionSuitability, attractionWet, shanghaiDate, weekendSlots, ymd, type ShanghaiDate } from "./lib/weekend";
import type { FrameRequest, RoutePlan, WeatherResult } from "./types";

function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 1100px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1100px)");
    const onChange = () => setWide(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return wide;
}

function upcomingWeekend(today: Date): Array<{ label: string; date: ShanghaiDate }> {
  const current = shanghaiDate(today);
  if (current.wd === 0) {
    return [
      { label: "周日", date: current },
      { label: "周六", date: addDays(current, 6) },
    ];
  }
  const saturday = addDays(current, (6 - current.wd + 7) % 7);
  return [
    { label: "周六", date: saturday },
    { label: "周日", date: addDays(saturday, 1) },
  ];
}

function weatherDays(weather: WeatherResult | null, today: Date): WeatherDayView[] {
  return upcomingWeekend(today).map((item) => {
    const date = `${item.date.m}月${item.date.d}日`;
    const day = weather?.ok ? weather.days.find((entry) => entry.date === ymd(item.date)) : undefined;
    if (!weather) return { label: item.label, date, text: "正在看天气…", temp: "", aqi: null, badAir: false };
    if (!day) return { label: item.label, date, text: "暂不可用", temp: "", aqi: null, badAir: false };
    const aqi = day.aqi == null ? null : `AQI ${Math.round(day.aqi)}`;
    return {
      label: item.label,
      date,
      text: day.text,
      temp: `${day.tempMin}–${day.tempMax}°`,
      aqi,
      badAir: day.aqi != null && day.aqi > 100,
    };
  });
}

export function App() {
  const wide = useWide();
  const nonce = useRef(0);
  const dockRef = useRef<HTMLDivElement>(null);
  const travelRef = useRef<HTMLElement>(null);
  const [originStationId, setOriginStationId] = useState("changying");
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const [modeChoice, setModeChoice] = useState<{ key: string; mode: TravelMode } | null>(null);
  const [frameRequest, setFrameRequest] = useState<FrameRequest | null>(null);
  const [weather, setWeather] = useState<WeatherResult | null>(null);
  const [query, setQuery] = useState("");
  const [livePlan, setLivePlan] = useState<{ key: string; plan: RoutePlan } | null>(null);
  const [dockBox, setDockBox] = useState({ w: 320, h: 280 });
  const [travelBox, setTravelBox] = useState({ w: 0, h: 0 });

  useEffect(() => {
    void loadWeather().then(setWeather);
  }, []);

  useEffect(() => {
    const node = dockRef.current;
    if (!node) return;
    const update = () => {
      const rect = node.getBoundingClientRect();
      setDockBox({ w: Math.round(rect.width), h: Math.round(rect.height) });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const showTravel = Boolean(destinationId && attractionById[destinationId]);
  useEffect(() => {
    const node = travelRef.current;
    if (!node) {
      setTravelBox({ w: 0, h: 0 });
      return;
    }
    const update = () => {
      const rect = node.getBoundingClientRect();
      setTravelBox({ w: Math.round(rect.width), h: Math.round(rect.height) });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [showTravel, wide]);

  const today = new Date();
  const slots = weekendSlots(today);
  const attraction = destinationId ? attractionById[destinationId] : null;
  const departHour = 9.5;
  const wet = attraction ? attractionWet(attraction, weather, slots, "sat") : false;
  const planKey = `${originStationId}|${destinationId ?? ""}|${wet ? 1 : 0}`;
  const basePlan = useMemo(() => {
    if (!attraction) return null;
    return planRoute({ originStationId, attraction, raining: wet, friNight: false, departHour });
  }, [attraction, originStationId, wet]);
  const plan = livePlan?.key === planKey ? livePlan.plan : basePlan;
  const planIdentity = `${originStationId}|${destinationId ?? ""}`;
  const travelMode: TravelMode = modeChoice?.key === planIdentity ? modeChoice.mode : (basePlan?.recommend ?? "metro");
  const suitability = attraction ? attractionSuitability(attraction, weather, slots, "sat") : null;

  useEffect(() => {
    if (!basePlan || !attraction) return;
    let cancel = false;
    const input: PlanInput = { originStationId, attraction, raining: wet, friNight: false, departHour };
    void enrichPlan(basePlan, input).then((next) => {
      if (!cancel && next) setLivePlan({ key: planKey, plan: next });
    });
    return () => {
      cancel = true;
    };
  }, [basePlan, attraction, originStationId, wet, planKey]);

  const askFrame = (kind: FrameRequest["kind"], id?: string) => {
    nonce.current += 1;
    setFrameRequest({ kind, id, nonce: nonce.current });
  };

  const chooseDestination = (id: string) => {
    setDestinationId(id);
  };

  const pickMode = (mode: TravelMode) => {
    setModeChoice({ key: planIdentity, mode });
    if (destinationId && attraction && !attraction.offMap) askFrame("route", destinationId);
  };

  const clearDestination = () => {
    setDestinationId(null);
    askFrame("fit");
  };

  const toggleDestination = (id: string) => {
    if (destinationId === id) clearDestination();
    else chooseDestination(id);
  };

  useEffect(() => {
    if (!destinationId || attractionById[destinationId].offMap) return;
    const timer = window.setTimeout(() => askFrame("route", destinationId), 50);
    return () => window.clearTimeout(timer);
  }, [destinationId]);

  const inset: MapInset = wide
    ? { top: 12, left: dockBox.w + 28, right: travelBox.w > 0 ? travelBox.w + 28 : 16, bottom: 20 }
    : { top: dockBox.h + 16, left: 8, right: 8, bottom: travelBox.h > 0 ? travelBox.h + 16 : 16 };
  const credit =
    weather && !weather.ok
      ? "天气暂不可用"
      : weather?.ok && weather.source === "amap"
        ? "天气来自高德"
        : "天气数据 Open-Meteo，CC BY 4.0";

  return (
    <div
      className={`app${wide ? " wide" : ""}${attraction ? " has-plan" : ""}`}
      style={{ ["--travel-space" as string]: `${wide ? 16 : travelBox.h + 12}px` }}
    >
      <SchematicMap
        originStationId={originStationId}
        feederLabel={null}
        destinationId={destinationId}
        plan={plan}
        travelMode={travelMode}
        query={query}
        weather={weather}
        pickedSlot="sat"
        frameRequest={frameRequest}
        controlsRight={wide && travelBox.w > 0 ? travelBox.w + 24 : 16}
        controlsBottom={wide ? 20 : travelBox.h > 0 ? travelBox.h + 16 : 72}
        inset={inset}
        onFrameDone={() => setFrameRequest(null)}
        onToggleAttraction={toggleDestination}
        onSelectOrigin={(id) => {
          if (id === "changying" || id === "guomao") setOriginStationId(id);
        }}
        onEscape={() => {
          if (destinationId) clearDestination();
        }}
      />
      <div className="dock" ref={dockRef}>
        <OriginBar
          originStationId={originStationId}
          destinationName={attraction?.name ?? null}
          weatherDays={weatherDays(weather, today)}
          weatherNote={credit}
          onPreset={(id) => {
            setOriginStationId(id);
            if (destinationId && !attractionById[destinationId].offMap) askFrame("route", destinationId);
          }}
          onPickDestination={chooseDestination}
          onClearDestination={clearDestination}
          onQuery={setQuery}
        />
        {attraction ? (
          <section className="guide" aria-label={`${attraction.name}攻略`}>
            <AttractionDetail attraction={attraction} suitability={suitability} />
          </section>
        ) : null}
      </div>
      {attraction && plan ? (
        <aside className="travel" ref={travelRef} aria-label="出行方案">
          <p className="field-label">出行方案</p>
          <p className="travel-title">
            {stationById[originStationId]?.name ?? "出发点"} → {attraction.name}
          </p>
          <RoutePlanView plan={plan} mode={travelMode} onSelect={pickMode} />
        </aside>
      ) : null}
      <HintBanner />
    </div>
  );
}
