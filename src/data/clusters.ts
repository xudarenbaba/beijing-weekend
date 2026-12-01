import type { ClusterDef } from "../types";

export const clusters: ClusterDef[] = [
  { id: "axis", name: "中轴线", members: ["gugong", "jingshan", "guobo", "tiananmen"] },
  { id: "hutong", name: "胡同", members: ["nanluo", "shichahai", "drum", "beihai", "gongwangfu"] },
  { id: "gardens", name: "海淀园林", members: ["yiheyuan", "yuanmingyuan", "xiangshan"] },
  { id: "chaoyang", name: "朝阳", members: ["sanlitun", "art798", "panjiayuan"] },
  { id: "universal", name: "通州乐园", members: ["universal"] },
];

export const clusterById: Record<string, ClusterDef> = Object.fromEntries(clusters.map((item) => [item.id, item]));
