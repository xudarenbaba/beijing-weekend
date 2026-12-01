import type { Edge, LineId } from "../types";
import { lines, rideOrder } from "./lines";

const HOP = { stops: 1, minutes: 3.2, km: 1.5 };

const specials: Record<string, Partial<Edge>> = {
  "L1|dawanglu|huanqiu": {
    stops: 15,
    minutes: 40,
    km: 25,
    via: ["四惠", "四惠东", "高碑店", "传媒大学", "双桥", "管庄", "八里桥", "通州北苑", "果园", "九棵树", "梨园", "临河里", "土桥", "花庄"],
  },
  "L2|fuxingmen|xuanwu": { stops: 2, minutes: 6, km: 2.4 },
  "L2|xuanwu|qianmen": { stops: 2, minutes: 6, km: 2.4 },
  "L2|chaoyangmen|dongzhimen": { stops: 2, minutes: 6, km: 2.2 },
  "L2|yonghe|gulou": { stops: 2, minutes: 6, km: 2.2 },
  "L4|yuanmingyuan|haidian": { stops: 3, minutes: 8, km: 4 },
  "L4|haidian|guotu": { stops: 3, minutes: 8, km: 3.5 },
  "L4|xizhimen|pinganli": { stops: 2, minutes: 6, km: 2.2 },
  "L4|pinganli|xidan": { stops: 3, minutes: 8, km: 2.8 },
  "L5|huixin|yonghe": { stops: 3, minutes: 9, km: 4 },
  "L5|yonghe|dongsi": { stops: 3, minutes: 8, km: 3 },
  "L5|dongsi|dongdan": { stops: 2, minutes: 6, km: 2.2 },
  "L5|chongwen|tiantan": { stops: 2, minutes: 6, km: 2.4 },
  "L5|tiantan|songjiazhuang": { stops: 3, minutes: 8, km: 3.5 },
  "L8|olympic|beitucheng": { stops: 2, minutes: 5, km: 2 },
  "L8|beitucheng|gulou": { stops: 3, minutes: 8, km: 3.5 },
  "L8|nanluo|wangfujing": { stops: 2, minutes: 7, km: 2.5 },
  "L8|wangfujing|qianmen": { stops: 2, minutes: 6, km: 2.2 },
  "L10|guomao|hujialou": { stops: 2, minutes: 5, km: 2.2 },
  "L10|tuanjiehu|sanyuanqiao": { stops: 3, minutes: 8, km: 3.5 },
  "L10|sanyuanqiao|huixin": { stops: 3, minutes: 8, km: 4 },
  "L10|huixin|beitucheng": { stops: 2, minutes: 6, km: 2.5 },
  "L10|beitucheng|haidian": { stops: 6, minutes: 15, km: 8 },
  "L10|haidian|bagou": { stops: 2, minutes: 6, km: 3 },
  "L10|bagou|gongzhufen": { stops: 6, minutes: 16, km: 8 },
  "L10|gongzhufen|songjiazhuang": { stops: 12, minutes: 30, km: 16 },
  "L10|songjiazhuang|panjiayuan": { stops: 4, minutes: 11, km: 5 },
  "L10|panjiayuan|shuangjing": { stops: 2, minutes: 6, km: 2.8 },
  "L14|wangjingnan|jiangtai": { stops: 2, minutes: 6, km: 2.5 },
  "L14|jiangtai|chaoyangpark": { stops: 2, minutes: 6, km: 2.5 },
  "L14|chaoyangpark|jintailu": { stops: 2, minutes: 6, km: 2 },
  "XJ|yiheyuanxi|xiangshan": { stops: 4, minutes: 16, km: 7, via: ["茶棚", "万安", "国家植物园"] },
};

function lookup(lineId: LineId, from: string, to: string): Partial<Edge> | undefined {
  return specials[`${lineId}|${from}|${to}`] ?? specials[`${lineId}|${to}|${from}`];
}

function chain(lineId: LineId, ids: string[], loop: boolean): Edge[] {
  const seq = loop ? [...ids, ids[0]] : ids;
  const edges: Edge[] = [];
  for (let i = 0; i < seq.length - 1; i += 1) {
    const from = seq[i];
    const to = seq[i + 1];
    const extra = lookup(lineId, from, to);
    edges.push({
      from,
      to,
      lineId,
      stops: extra?.stops ?? HOP.stops,
      minutes: extra?.minutes ?? HOP.minutes,
      km: extra?.km ?? HOP.km,
      kind: "ride",
      via: extra?.via,
    });
  }
  return edges;
}

export const edges: Edge[] = lines.flatMap((line) => chain(line.id, rideOrder(line), line.loop));

export function edgesFrom(stationId: string): Array<Edge & { next: string }> {
  const found: Array<Edge & { next: string }> = [];
  for (const edge of edges) {
    if (edge.from === stationId) found.push({ ...edge, next: edge.to });
    else if (edge.to === stationId) found.push({ ...edge, next: edge.from });
  }
  return found;
}
