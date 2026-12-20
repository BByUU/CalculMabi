import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {defaultCropValues, validCropValue, commissionCost, evaluateCommission, evaluateAll, decide, formatWan} from '../dist/farm-calculator.js';

const data = JSON.parse(readFileSync(new URL('../dist/data/farm.json', import.meta.url)));
const values = defaultCropValues(data.crops);
const byId = Object.fromEntries(data.commissions.map(c => [c.id, c]));

test('農場資料有 7 種作物與 30 張委託，每張獎勵機率合計為 1', () => {
  assert.deepEqual(data.crops.map(crop => crop.name), ['黑莓', '秋葵', '茉莉花', '紅梨', '橡膠', '魔法蜘蛛絲', '石英']);
  assert.deepEqual(data.commissions.map(c => c.id), Array.from({length:30}, (_, i) => i + 1));
  const crops = new Set(data.crops.map(crop => crop.id));
  for (const c of data.commissions) {
    assert.ok([3, 5, 7, 10].includes(c.uses), c.name);
    for (const [crop, n] of Object.entries(c.req)) assert.ok(crops.has(crop) && Number.isInteger(n) && n > 0, c.name);
    assert.ok(Math.abs(c.rewards.reduce((sum, [, p]) => sum + p, 0) - 1) < 1e-4, c.name);
    for (let i = 1; i < c.rewards.length; i++) assert.ok(c.rewards[i][0] > c.rewards[i - 1][0], c.name);
  }
});

// Expected values from the MabiWork lp7 / check_all.py run (肥沃度 150、能量 100).
test('預設作物價值的門檻、命中率與每日期望與 lp7 模型一致', () => {
  const expected = {
    3:['deliver', 40000, 0.10, 111], 13:['breakEven', 25000, 1, 0], 18:['deliver', 55000, 0.30, 7000],
    19:['breakEven', 65000, 0.10, 0], 21:['deliver', 105000, 0.10, 6042], 22:['deliver', 90000, 0.20, 13931],
    23:['deliver', 70000, 0.48, 38125], 25:['deliver', 105000, 0.10, 7986], 26:['deliver', 70000, 0.48, 38125],
    30:['deliver', 195000, 0.01, 728],
  };
  for (const c of data.commissions) {
    const row = evaluateCommission(c, values);
    if (!expected[c.id]) { assert.equal(row.verdict, 'skip', c.name); assert.equal(row.threshold, null); continue; }
    const [verdict, threshold, hit, daily] = expected[c.id];
    assert.equal(row.verdict, verdict, c.name);
    assert.equal(row.threshold, threshold, c.name);
    assert.ok(Math.abs(row.hit - hit) < 0.01, `${c.name} hit ${row.hit}`);
    assert.ok(Math.abs(row.daily - daily) < 1, `${c.name} daily ${row.daily}`);
  }
  assert.equal(evaluateAll(data, values).summary.deliverCount, 8);
});

test('作物成本依需求株數乘作物價值，價值改變會移動門檻', () => {
  assert.equal(commissionCost({req:{okra:4, 'spider-silk':2}}, {okra:1000, 'spider-silk':5000}), 14000);
  const cheaper = {...values, blackberry:0, okra:0, jasmine:0};
  const row = evaluateCommission(byId[7], cheaper);
  assert.equal(row.verdict, 'deliver');
  assert.equal(row.threshold, byId[7].rewards[0][0]);
  assert.ok(Math.abs(row.hit - 1) < 1e-4);
  assert.ok(Math.abs(row.deliveries - byId[7].uses) < 1e-3);
});

test('單次判斷：獎勵不低於作物成本就交，否則洗', () => {
  assert.equal(decide(byId[23], values, 70000), 'deliver');
  assert.equal(decide(byId[23], values, 65000), 'reroll');
  assert.equal(decide(byId[13], values, 25000), 'deliver');
});

test('作物價值輸入範圍與萬元格式', () => {
  assert.ok(validCropValue(0) && validCropValue(6055.56) && validCropValue(1_000_000));
  assert.ok(!validCropValue(-1) && !validCropValue(Number.NaN) && !validCropValue(2_000_000) && !validCropValue('100'));
  assert.equal(formatWan(45000), '4.5萬');
  assert.equal(formatWan(195000), '19.5萬');
  assert.equal(formatWan(100000), '10萬');
});
