// 塔爾汀農場協會委託：依作物價值計算各項委託之交貨門檻。
// 每次交貨或重抽後獎勵均重新抽取；獎勵 ≥ 作物成本時交貨，否則重抽。
// 作物價值預設為每日種植流程模型之邊際價值：每增加一株作物所增加的淨利，已含種子成本。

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

// verdict: deliver（有正期望值）、breakEven（達標時收支相等）、skip（獎勵均低於成本）。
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

// 單次判斷：依目前獎勵判定交貨或重抽。
export function decide(commission, values, reward) {
  return reward >= commissionCost(commission, values) - EPSILON ? 'deliver' : 'reroll';
}

// 4.5 萬、10 萬：金幣門檻以「萬」為單位顯示。
export function formatWan(gold) {
  return `${Number((gold / 10000).toFixed(2))}萬`;
}
