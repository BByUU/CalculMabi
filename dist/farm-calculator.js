// 塔爾汀農場協會委託：依作物價值決定每張委託「交貨或洗獎勵」的金幣門檻。
// 資料由 MabiWork 農場分級腳本匯出（SeasonalFarming.xml 全部 <Reward>、lp7 每日實際流程模型）。
// 每次交貨或洗之後獎勵都重抽，所以規則是「獎勵 ≥ 作物成本就交，否則洗」。
// 作物價值預設為 lp7 的影子價格：多一株作物在最佳流程中能多賺的金幣，已含種子成本。

export const MAX_CROP_VALUE = 1_000_000;

// Crop values keep two decimals; half a gold absorbs that rounding when a reward equals the cost.
const EPSILON = 0.5;

export const defaultCropValues = crops => Object.fromEntries(crops.map(crop => [crop.id, crop.value]));

export const validCropValue = value => Number.isFinite(value) && value >= 0 && value <= MAX_CROP_VALUE;

export function commissionCost(commission, values) {
  let cost = 0;
  for (const [crop, quantity] of Object.entries(commission.req)) cost += quantity * values[crop];
  return cost;
}

// verdict: deliver（有正期望值）、breakEven（命中時剛好打平）、skip（獎勵永遠低於成本）。
export function evaluateCommission(commission, values) {
  const cost = commissionCost(commission, values);
  const rewards = commission.rewards;
  const threshold = rewards.find(([reward]) => reward >= cost - EPSILON)?.[0] ?? null;
  let hit = 0, perUse = 0;
  for (const [reward, probability] of rewards) {
    if (threshold !== null && reward >= threshold) hit += probability;
    perUse += probability * Math.max(reward - cost, 0);
  }
  const daily = commission.uses * perUse;
  const verdict = threshold === null ? 'skip' : daily >= 1 ? 'deliver' : 'breakEven';
  return {
    id:commission.id, cost, threshold, verdict,
    hit, deliveries:commission.uses * hit, atLeastOnce:1 - (1 - hit) ** commission.uses,
    daily, minReward:rewards[0][0], maxReward:rewards.at(-1)[0],
  };
}

export function evaluateAll(data, values) {
  const rows = data.commissions.map(commission => evaluateCommission(commission, values));
  const deliver = rows.filter(row => row.verdict === 'deliver');
  return {
    rows,
    summary:{
      deliverCount:deliver.length,
      deliveries:deliver.reduce((sum, row) => sum + row.deliveries, 0),
      daily:deliver.reduce((sum, row) => sum + row.daily, 0),
    },
  };
}

// 單次判斷：手上這張委託目前抽到的獎勵要交還是洗。
export function decide(commission, values, reward) {
  return reward >= commissionCost(commission, values) - EPSILON ? 'deliver' : 'reroll';
}

// 4.5 萬、10 萬：金幣門檻與補丁標題一致，用「萬」顯示。
export function formatWan(gold) {
  return `${Number((gold / 10000).toFixed(2))}萬`;
}
