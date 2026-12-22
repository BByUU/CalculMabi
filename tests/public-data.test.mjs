import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const read = name => JSON.parse(readFileSync(new URL(`../dist/data/${name}.json`, import.meta.url)));
function only(object, allowed) {
  for (const key of Object.keys(object)) assert.ok(allowed.includes(key), `Unexpected published field: ${key}`);
}
function materials(rows) {
  for (const row of rows) {
    only(row, ['name', 'perAction']);
    assert.ok(row.name && Number.isFinite(row.perAction) && row.perAction >= 0);
  }
}

test('公開技能資料只包含計算欄位及可讀配方名稱', () => {
  const data = read('skills');
  only(data, ['schemaVersion', 'skills']);
  for (const skill of data.skills) {
    only(skill, ['id', 'name', 'ranks']);
    for (const rank of skill.ranks) {
      only(rank, ['rank', 'label', 'tasks']);
      for (const task of rank.tasks) {
        only(task, ['id', 'description', 'baseValue', 'maxCount', 'recommended', 'outcome', 'recipe', 'materialStatus', 'materials', 'recipeVariants', 'recipeNote', 'economyRecommended', 'economyRecipe', 'economyPriority']);
        for (const recipe of [task, ...task.recipeVariants]) {
          if (recipe !== task) only(recipe, ['recipe', 'materialStatus', 'materials', 'recipeNote']);
          assert.ok(!recipe.recipe?.startsWith('='));
          assert.ok(['provided', 'partial', 'not-provided'].includes(recipe.materialStatus));
          materials(recipe.materials);
        }
      }
    }
  }
});

test('公開聚能資料只包含目前機率、材料與飼料', () => {
  const data = read('erg');
  only(data, ['schemaVersion', 'probabilities', 'weapons']);
  for (const rules of Object.values(data.probabilities)) for (const rule of rules) only(rule, ['stage', 'probability', 'boost']);
  for (const weapon of data.weapons) {
    only(weapon, ['id', 'name', 'stages']);
    for (const stage of weapon.stages) {
      only(stage, ['id', 'tier', 'stage', 'levelRange', 'feedReference', 'materials']);
      for (const material of stage.materials) only(material, ['slot', 'name', 'quantity', 'consumption', 'aliases']);
    }
  }
});

test('公開升段資料只保留現行成品配方與有效 NPC 選項', () => {
  const data = read('dan');
  only(data, ['recipes', 'skills']);
  const used = new Set();
  for (const skill of Object.values(data.skills)) {
    only(skill, ['left', 'middle', 'right']);
    for (const group of [...skill.left, ...skill.right]) {
      only(group, ['label', 'ids']);
      group.ids.forEach(id => used.add(id));
    }
    skill.middle.forEach(id => used.add(id));
  }
  assert.deepEqual(used, new Set(Object.keys(data.recipes)));
  for (const recipe of Object.values(data.recipes)) {
    only(recipe, ['id', 'name', 'materials', 'pattern']);
    for (const material of recipe.materials) only(material, ['name', 'quantity']);
  }
});

test('公開農場資料只包含作物價值、模型摘要與委託獎勵分布', () => {
  const data = read('farm');
  only(data, ['schemaVersion', 'crops', 'plan', 'commissions']);
  for (const crop of data.crops) only(crop, ['id', 'name', 'seed', 'value']);
  only(data.plan, ['rounds', 'boost', 'profit', 'fertility', 'energy']);
  for (const commission of data.commissions) {
    only(commission, ['id', 'name', 'uses', 'req', 'rewards']);
    for (const pair of commission.rewards) assert.ok(pair.length === 2 && pair.every(Number.isFinite));
  }
});

test('網站檔案不提及遊戲檔案名稱或資料擷取方式', () => {
  const root = new URL('../dist/', import.meta.url);
  const forbidden = /拆包|解包|拆檔|解檔|封包|客戶端|遊戲資料核對|game-data|data-?min|unpack|\.xml\b|\.pack\b|MabiWork|\blp7\b/i;
  for (const file of readdirSync(root, {recursive:true})) {
    if (/\.(?:html|js|css|json)$/.test(file)) assert.doesNotMatch(readFileSync(new URL(file.replaceAll('\\', '/'), root), 'utf8'), forbidden, file);
  }
});
