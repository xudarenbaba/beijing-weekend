import type { LineDef, LineId } from "../types";

export const lines: LineDef[] = [
  {
    id: "L1",
    name: "1号线 / 八通线",
    color: "#c23a30",
    loop: false,
    geometry: ["fuxingmen", "xidan", "tamx", "tamd", "wangfujing", "dongdan", "jianguomen", "yonganli", "guomao", "dawanglu", "huanqiu"],
  },
  {
    id: "L2",
    name: "2号线",
    color: "#006098",
    loop: true,
    geometry: ["xizhimen", "chegongzhuang", "fuxingmen", { x: 260, y: 750 }, "xuanwu", "qianmen", "chongwen", { x: 890, y: 750 }, "bjz", "jianguomen", "chaoyangmen", { x: 890, y: 280 }, "dongzhimen", "yonghe", "gulou", "jishuitan", "xizhimen"],
  },
  {
    id: "L4",
    name: "4号线",
    color: "#008e9c",
    loop: false,
    geometry: ["beiguangmen", "xiyuan", "yuanmingyuan", "haidian", "guotu", "zoo", "xizhimen", "pinganli", "xidan", "xuanwu"],
  },
  {
    id: "L5",
    name: "5号线",
    color: "#a61d7f",
    loop: false,
    geometry: ["huixin", "yonghe", "dongsi", "dongdan", "chongwen", "tiantan", { x: 700, y: 920 }, "songjiazhuang"],
  },
  {
    id: "L6",
    name: "6号线",
    color: "#c9a227",
    loop: false,
    geometry: ["baishiqiao", "chegongzhuang", "pinganli", "beihai", "nanluo", "dongsi", "chaoyangmen", "dongdaqiao", "hujialou", "jintailu", "shilipu", "qingnianlu", "huangqu", "changying"],
  },
  {
    id: "L8",
    name: "8号线",
    color: "#009b77",
    loop: false,
    geometry: ["olympic", "beitucheng", "gulou", "shichahai", "nanluo", "wangfujing", "qianmen"],
  },
  {
    id: "L10",
    name: "10号线",
    color: "#0098c9",
    loop: true,
    geometry: ["guomao", "hujialou", "tuanjiehu", { x: 1100, y: 130 }, "sanyuanqiao", "huixin", "beitucheng", "haidian", { x: 150, y: 130 }, "bagou", "gongzhufen", { x: 150, y: 920 }, "songjiazhuang", "panjiayuan", { x: 1040, y: 820 }, "shuangjing", "guomao"],
  },
  {
    id: "L14",
    name: "14号线",
    color: "#d4a0a7",
    loop: false,
    geometry: ["wangjingnan", "jiangtai", "chaoyangpark", "jintailu", "dawanglu"],
  },
  {
    id: "XJ",
    name: "西郊线",
    color: "#e87722",
    loop: false,
    geometry: ["bagou", "yiheyuanxi", "xiangshan"],
  },
];

export const lineById: Record<LineId, LineDef> = Object.fromEntries(lines.map((line) => [line.id, line])) as Record<LineId, LineDef>;

export function rideOrder(line: LineDef): string[] {
  const ids = line.geometry.filter((point): point is string => typeof point === "string");
  if (line.loop && ids.length > 1 && ids[0] === ids[ids.length - 1]) return ids.slice(0, -1);
  return ids;
}
