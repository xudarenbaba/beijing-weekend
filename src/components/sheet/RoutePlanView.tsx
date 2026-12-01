import { stationById } from "../../data/stations";
import { formatMinutes, formatYuan } from "../../lib/format";
import { lineName } from "../../lib/route";
import type { RoutePlan } from "../../types";

export type TravelMode = "metro" | "taxi";

interface RoutePlanViewProps {
  plan: RoutePlan;
  mode: TravelMode;
  onSelect: (mode: TravelMode) => void;
}

export function RoutePlanView({ plan, mode, onSelect }: RoutePlanViewProps) {
  const fareNote = plan.metroFareNote ?? (plan.source === "local" ? "票价按里程估算" : "票价来自高德");
  return (
    <div className="plan">
      <p className="source-note">
        {plan.source === "amap" ? "时间和费用已换成实时方案。" : "未接入实时路况，时间和费用是估算。"}
      </p>
      <div className="mode-grid" role="radiogroup" aria-label="地铁或打车">
        <button
          type="button"
          role="radio"
          aria-checked={mode === "metro"}
          className={mode === "metro" ? "mode selected" : "mode"}
          onClick={() => onSelect("metro")}
        >
          <strong>地铁{plan.recommend === "metro" ? " · 更合适" : ""}</strong>
          <span>
            {plan.segments.length
              ? `${formatMinutes(plan.metroMinutes)} · ${formatYuan(plan.metroFareYuan)}`
              : (plan.metroFareNote ?? "这趟不在市区地铁上")}
          </span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={mode === "taxi"}
          className={mode === "taxi" ? "mode selected" : "mode"}
          onClick={() => onSelect("taxi")}
        >
          <strong>打车{plan.recommend === "taxi" ? " · 更合适" : ""}</strong>
          <span>
            {formatMinutes(plan.taxiMinutes)} · {formatYuan(plan.taxiFareYuan)}
          </span>
        </button>
      </div>
      {mode === "metro" ? (
        plan.segments.length ? (
          <>
            <p className="fine">地图上只把这一趟经过的地铁加粗，其余线路变浅。{fareNote}</p>
            <ol>
              {plan.segments.map((segment) => (
                <li key={`${segment.lineId}-${segment.from}-${segment.to}`}>
                  {lineName(segment.lineId)} {stationById[segment.from]?.name} → {stationById[segment.to]?.name}
                  <span>
                    {" "}
                    · {segment.stops} 站 · <span className="nowrap">{formatMinutes(segment.minutes)}</span>
                    {segment.via.length >= 8 ? ` · 经停约 ${segment.via.length} 站` : segment.via.length ? ` · 经${segment.via.join("、")}` : ""}
                  </span>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p className="fine">市区示意图上没有这条地铁线。</p>
        )
      ) : (
        <p className="fine">
          {plan.offMap
            ? "出城这一趟不画进市区示意图。巡游车运价不含低速等候，过路费另计。"
            : "地图上的虚线是出发点直达景点的示意，不是实际道路。巡游车运价不含低速等候，出城过路费另计。"}
        </p>
      )}
      <p>{plan.reason}</p>
      {plan.partyNote ? <p className="fine">{plan.partyNote}</p> : null}
    </div>
  );
}
