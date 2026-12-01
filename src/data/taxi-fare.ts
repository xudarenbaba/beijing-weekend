/**
 * 北京市巡游出租汽车运价。
 * 依据北京市交通委员会 2026-01-08 答复所引《巡游出租汽车运价标准的规定》：
 * 3 公里以内 13 元，超出部分 2.3 元/公里；燃油附加费 1 元/运次；
 * 23:00（含）至次日 5:00（不含）基本单价加收 20%；
 * 单程超过 15 公里部分，基本单价加收 50%。
 * 低速等候费不在估算里，界面标明「估算」。
 */
export const taxiFareMeta = {
  verifiedAt: "2026-01-08",
  startYuan: 13,
  startKm: 3,
  perKm: 2.3,
  fuelYuan: 1,
  nightRate: 0.2,
  longHaulKm: 15,
  longHaulRate: 0.5,
  nightStartHour: 23,
  nightEndHour: 5,
};

export function taxiFareYuan(km: number, night: boolean): number {
  const perKm = taxiFareMeta.perKm * (night ? 1 + taxiFareMeta.nightRate : 1);
  let yuan = taxiFareMeta.startYuan;
  if (km > taxiFareMeta.startKm) {
    const extra = km - taxiFareMeta.startKm;
    const overLong = Math.max(0, km - taxiFareMeta.longHaulKm);
    const normal = extra - overLong;
    yuan += normal * perKm;
    yuan += overLong * perKm * (1 + taxiFareMeta.longHaulRate);
  }
  yuan += taxiFareMeta.fuelYuan;
  return Math.round(yuan);
}

/** 6 公里（含）内 3 元，之后按北京地铁里程计价。 */
export function metroFareYuan(km: number): number {
  if (km <= 6) return 3;
  if (km <= 12) return 4;
  if (km <= 22) return 5;
  if (km <= 32) return 6;
  return 6 + Math.ceil((km - 32) / 20);
}
