import { attractionById } from "./data/attractions";
import { metroFareYuan, taxiFareYuan } from "./data/taxi-fare";
import { lineSubpath } from "./lib/geometry";
import { planRoute } from "./lib/route";
import { clampPan } from "./lib/viewport";
import { buildWeekend } from "./lib/weekend";
import type { DayWeather, WeatherResult } from "./types";

let failed = 0;

function assert(condition: boolean, message: string): void {
  if (condition) {
    console.log(`ok  ${message}`);
    return;
  }
  failed += 1;
  console.error(`FAIL  ${message}`);
}

assert(metroFareYuan(6) === 3, "地铁 6 公里 3 元");
assert(metroFareYuan(6.01) === 4, "地铁 6 公里以上 4 元");
assert(metroFareYuan(12) === 4, "地铁 12 公里 4 元");
assert(metroFareYuan(12.01) === 5, "地铁 12 公里以上 5 元");
assert(metroFareYuan(22) === 5, "地铁 22 公里 5 元");
assert(metroFareYuan(32) === 6, "地铁 32 公里 6 元");
assert(metroFareYuan(32.01) === 7, "地铁 32 公里以上 7 元");
assert(metroFareYuan(52) === 7, "地铁 52 公里 7 元");
assert(taxiFareYuan(3, false) === 14, "出租 3 公里白天 14 元");
assert(taxiFareYuan(10, false) === 30, "出租 10 公里白天 30 元");

const edgeAtCenter = clampPan(1440 / 2 - 80 * 1.5, 800 / 2 - 80 * 1.5, 1.5, 1440, 800);
assert(edgeAtCenter.x === 600 && edgeAtCenter.y === 280, "放大后边缘站可以停在画面中央");
const overscrolled = clampPan(2000, 2000, 1.5, 1440, 800);
assert(overscrolled.x === 1080 && overscrolled.y === 600, "拖出画面后仍留四分之一视口");

const loop = lineSubpath("L2", "jishuitan", "chegongzhuang")
  .map((point) => point.stationId)
  .filter((id): id is string => Boolean(id));
assert(loop[0] === "jishuitan" && loop.includes("xizhimen") && loop.at(-1) === "chegongzhuang", "2 号线走短弧");
assert(loop.length <= 3, `2 号线不绕远（${loop.join("→")}）`);

const nanluo = planRoute({
  originStationId: "changying",
  attraction: attractionById.nanluo,
  raining: false,
  friNight: true,
  departHour: 20.5,
});
assert(nanluo.transfers === 0 && nanluo.segments.length === 1 && nanluo.segments[0].lineId === "L6", "常营到南锣只有 6 号线");
assert(nanluo.recommend === "metro", "周五直达仍建议地铁");

const universal = planRoute({
  originStationId: "guomao",
  attraction: attractionById.universal,
  raining: false,
  friNight: false,
  departHour: 9,
});
assert(universal.transfers === 0 && universal.segments.every((segment) => segment.lineId === "L1"), "国贸到环球只有 1 号线");
assert(universal.stationIds.includes("huanqiu") && universal.stationIds[0] === "guomao", "环球红线从国贸出发");

const gugong = planRoute({
  originStationId: "changying",
  attraction: attractionById.gugong,
  raining: false,
  friNight: false,
  departHour: 9,
});
assert(gugong.transfers >= 1, `常营到故宫至少换乘一次（${gugong.transfers}）`);

const sanlitun = planRoute({
  originStationId: "guomao",
  attraction: attractionById.sanlitun,
  raining: false,
  friNight: true,
  departHour: 20.5,
});
assert(sanlitun.transfers === 0 && sanlitun.segments.every((segment) => segment.lineId === "L10"), "国贸到三里屯走 10 号线");
assert(sanlitun.metroMinutes < 40 && sanlitun.recommend === "metro", `三里屯建议地铁（${Math.round(sanlitun.metroMinutes)} 分钟，${sanlitun.recommend}）`);

const wall = planRoute({
  originStationId: "changying",
  attraction: attractionById.badaling,
  raining: false,
  friNight: false,
  departHour: 8,
});
assert(wall.offMap && wall.stationIds.length === 0, "长城不画市区红线");

const today = new Date("2026-11-30T12:00:00+08:00");
const fairChangying = buildWeekend({ today, originStationId: "changying", returnPointId: "changying", weather: null });
assert(fairChangying.map((card) => card.slot).join(",") === "fri-night,sat,sun", "周一打开排周五到周日");
assert(fairChangying[0].attractionId === "nanluo", "常营周五晚是南锣");
assert(fairChangying[1].attractionId === "yiheyuan", "常营晴天周六是颐和园");
assert(fairChangying[2].attractionId === "yonghe", `常营周日是雍和宫（${fairChangying[2].attractionId}）`);
assert(Boolean(fairChangying[2].leaveBy && fairChangying[2].leaveBy <= "17:30"), `周日离开不晚于 17:30（${fairChangying[2].leaveBy}）`);
for (const card of fairChangying) {
  if (card.slot !== "fri-night") continue;
  assert(!["gugong", "guobo", "yiheyuan", "tiantan", "universal", "badaling", "mutianyu"].includes(card.attractionId), "周五晚不排闭园景点");
}

const fairGuomao = buildWeekend({ today, originStationId: "guomao", returnPointId: "guomao", weather: null });
assert(fairGuomao[0].attractionId === "sanlitun", "国贸周五晚是三里屯");
assert(fairGuomao[1].attractionId === "gugong", "国贸周六是故宫");
assert(fairGuomao[2].attractionId === "tiantan", `国贸周日是天坛（${fairGuomao[2].attractionId}）`);
assert(Boolean(fairGuomao[2].leaveBy && fairGuomao[2].leaveBy <= "17:30"), "国贸周日离开时间");

const rain = (date: string): DayWeather => ({
  date,
  text: "雨",
  tempMax: 6,
  tempMin: 1,
  precipMm: 8,
  precipProb: 80,
  windKmh: 12,
  code: 63,
  aqi: 40,
});
const badWeather: WeatherResult = {
  ok: true,
  source: "open-meteo",
  days: [rain("2026-12-04"), rain("2026-12-05"), rain("2026-12-06")],
};
const badChangying = buildWeekend({ today, originStationId: "changying", returnPointId: "changying", weather: badWeather });
assert(badChangying[0].attractionId === "nanluo", "下雨的周五晚仍是南锣");
assert(badChangying[1].attractionId === "gugong", "常营下雨周六改故宫");
assert(badChangying[2].attractionId === "guobo", "下雨周日改国博");
const badGuomao = buildWeekend({ today, originStationId: "guomao", returnPointId: "guomao", weather: badWeather });
assert(badGuomao[1].attractionId === "guobo", "国贸下雨周六改国博");

if (failed) {
  throw new Error(`${failed} 项没通过`);
}
console.log("全部通过");
