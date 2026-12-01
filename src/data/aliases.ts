import type { ReturnPoint } from "../types";

export interface Alias {
  keys: string[];
  stationId: string;
  note?: string;
}

export const aliases: Alias[] = [
  { keys: ["常营", "常营地铁", "常营站", "常营地铁站"], stationId: "changying" },
  { keys: ["管庄"], stationId: "changying", note: "管庄不在这张游客图上，已吸附到常营。" },
  { keys: ["青年路", "青年路站"], stationId: "qingnianlu" },
  { keys: ["黄渠"], stationId: "huangqu" },
  { keys: ["十里堡"], stationId: "shilipu" },
  { keys: ["国贸", "国贸站", "中国尊", "建外", "建外大街"], stationId: "guomao" },
  { keys: ["大望路", "大望路站"], stationId: "dawanglu" },
  { keys: ["永安里"], stationId: "yonganli" },
  { keys: ["三里屯", "太古里", "工体"], stationId: "tuanjiehu", note: "三里屯挂在团结湖站。" },
  { keys: ["团结湖"], stationId: "tuanjiehu" },
  { keys: ["金台路"], stationId: "jintailu" },
  { keys: ["呼家楼"], stationId: "hujialou" },
  { keys: ["朝阳门"], stationId: "chaoyangmen" },
  { keys: ["东直门"], stationId: "dongzhimen" },
  { keys: ["北京站"], stationId: "bjz" },
  { keys: ["西直门"], stationId: "xizhimen" },
  { keys: ["复兴门"], stationId: "fuxingmen" },
  { keys: ["西单"], stationId: "xidan" },
  { keys: ["王府井"], stationId: "wangfujing" },
  { keys: ["天安门", "天安门东"], stationId: "tamd" },
  { keys: ["天安门西"], stationId: "tamx" },
  { keys: ["前门"], stationId: "qianmen" },
  { keys: ["东单"], stationId: "dongdan" },
  { keys: ["建国门"], stationId: "jianguomen" },
  { keys: ["南锣", "南锣鼓巷"], stationId: "nanluo" },
  { keys: ["北海", "北海北"], stationId: "beihai" },
  { keys: ["雍和宫"], stationId: "yonghe" },
  { keys: ["天坛", "天坛东门"], stationId: "tiantan" },
  { keys: ["颐和园", "北宫门"], stationId: "beiguangmen" },
  { keys: ["圆明园"], stationId: "yuanmingyuan" },
  { keys: ["奥林匹克", "鸟巢", "奥林匹克公园"], stationId: "olympic" },
  { keys: ["798", "望京南"], stationId: "wangjingnan" },
  { keys: ["潘家园"], stationId: "panjiayuan" },
  { keys: ["环球", "环球影城", "环球度假区"], stationId: "huanqiu" },
  { keys: ["香山"], stationId: "xiangshan" },
  { keys: ["巴沟"], stationId: "bagou" },
  { keys: ["鼓楼", "鼓楼大街"], stationId: "gulou" },
  { keys: ["什刹海"], stationId: "shichahai" },
];

export const returnPoints: ReturnPoint[] = [
  { id: "changying", name: "常营", stationId: "changying" },
  { id: "guomao", name: "国贸", stationId: "guomao" },
  { id: "bjz", name: "北京站", stationId: "bjz" },
  { id: "chaoyangzhan", name: "朝阳站", stationId: null, gcj02: [116.507, 39.945] },
];

export function returnPointById(id: string): ReturnPoint {
  const found = returnPoints.find((item) => item.id === id);
  if (!found) throw new Error(`未知上车点 ${id}`);
  return found;
}
