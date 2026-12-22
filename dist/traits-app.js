import {setStepper} from './level-stepper.js';
import {formatNumber as fmt, escapeHtml as esc} from './format.js';
import {CATEGORIES, TRAITS, LEVEL_COSTS, MAX_LEVEL, WEEKLY_CAP, HOLD_CAP, defaultTraitPlan, calculateTraits} from './traits-calculator.js';

const $ = id => document.getElementById(id);
const STORAGE = 'mabi-traits-v1';
const ORDER_STORAGE = 'mabi-traits-order';
const ORDERS = ['game', 'color'];
const LEVELS = Array.from({length:MAX_LEVEL}, (_, i) => i + 1);
const amount = n => n ? fmt(n) : '—';
const weeksText = category => category.missing ? `${fmt(category.weeks)} 週` : '已足夠';
const traitNodes = new Map(), categoryNodes = new Map(), groupNodes = new Map(), subtotalNodes = new Map();
let plan = defaultTraitPlan(), order = 'game';
try { if (ORDERS.includes(localStorage.getItem(ORDER_STORAGE))) order = localStorage.getItem(ORDER_STORAGE); } catch { /* Storage is optional. */ }

try {
  const saved = JSON.parse(localStorage.getItem(STORAGE));
  if (saved && typeof saved === 'object') {
    const candidate = defaultTraitPlan();
    for (const trait of TRAITS) {
      const choice = saved.levels?.[trait.id];
      // Earlier saves also stored a target level; the target is now always Lv.10.
      if (choice && typeof choice === 'object') candidate.levels[trait.id] = {current:choice.current};
    }
    for (const category of CATEGORIES) if (Object.hasOwn(saved.held ?? {}, category.id)) candidate.held[category.id] = saved.held[category.id];
    for (const category of CATEGORIES) if (Object.hasOwn(saved.conversionDays ?? {}, category.id)) candidate.conversionDays[category.id] = saved.conversionDays[category.id];
    calculateTraits(candidate);
    plan = candidate;
  }
} catch { /* A missing or invalid saved plan uses defaults. */ }

function mount() {
  $('tr-conversion-inputs').innerHTML = CATEGORIES.map(category => `<label class="tr-${category.id}"><span class="tr-tag">${category.name}</span><input type="number" min="0" max="7" step="1" inputmode="numeric" data-days="${category.id}" aria-label="${category.name}每週轉換天數" value="${plan.conversionDays[category.id]}">天<small data-budget="${category.id}"></small></label>`).join('');
  $('tr-conversion').open = Object.values(plan.conversionDays).some(Boolean);
  $('tr-category-rows').innerHTML = CATEGORIES.map(category => `<tr class="tr-${category.id}" data-category="${category.id}"><th scope="row"><span class="tr-tag">${category.name}</span><small data-cell="traits"></small></th><td><input class="tr-held" type="number" min="0" max="${HOLD_CAP}" step="1" inputmode="numeric" placeholder="0" data-held="${category.id}" aria-label="${category.name}的璞黎目前持有點數"></td><td data-cell="points"></td><td class="tr-missing" data-cell="missing"></td><td data-cell="weeks"></td><td><span data-cell="basic"></span><small>${category.basicCrystal}</small></td><td><span data-cell="advanced"></span><small>${category.advancedCrystal}</small></td></tr>`).join('');
  $('tr-trait-rows').innerHTML = CATEGORIES.map(category => `<tr class="tr-group tr-${category.id}" data-group="${category.id}"><th scope="colgroup" colspan="6"><span class="tr-tag">${category.name}</span></th></tr>`).join('')
    + TRAITS.map(trait => `<tr class="tr-${trait.category}" data-trait="${trait.id}"><th scope="row"><span class="tr-name"><img class="tr-icon" src="./assets/traits/${trait.id}.webp" width="26" height="26" alt="" loading="lazy" decoding="async">${trait.name}</span></th><td><input data-level data-trait-id="${trait.id}" inputmode="numeric" aria-label="${trait.name}目前等級" value="1"></td><td><span data-cell="points"></span><small data-cell="weeks"></small></td><td data-cell="ap"></td><td data-cell="basic"></td><td data-cell="advanced"></td></tr>`).join('');
  const cells = node => Object.fromEntries([...node.querySelectorAll('[data-cell]')].map(cell => [cell.dataset.cell, cell]));
  for (const node of $('tr-trait-rows').querySelectorAll('[data-trait]')) {
    traitNodes.set(node.dataset.trait, {node, level:node.querySelector('[data-level]'), cells:cells(node)});
  }
  for (const node of $('tr-trait-rows').querySelectorAll('[data-group]')) groupNodes.set(node.dataset.group, node);
  for (const node of $('tr-category-rows').querySelectorAll('[data-category]')) {
    categoryNodes.set(node.dataset.category, {held:node.querySelector('[data-held]'), cells:cells(node)});
  }
  $('tr-subtotal-rows').innerHTML = CATEGORIES.map(category => `<tr class="tr-subtotal tr-${category.id}" data-subtotal="${category.id}"><th scope="row" colspan="2"><span class="tr-tag">${category.name}小計</span></th><td><span data-cell="weeks"></span><small>扣除持有點數</small></td><td data-cell="ap"></td><td><span data-cell="basic"></span><small>${category.basicCrystal}</small></td><td><span data-cell="advanced"></span><small>${category.advancedCrystal}</small></td></tr>`).join('');
  for (const node of $('tr-subtotal-rows').children) subtotalNodes.set(node.dataset.subtotal, {node, cells:cells(node)});
  setStepper($('tr-bulk-level'), LEVELS, 1);
  let cumulative = 0;
  $('tr-cost-rows').innerHTML = LEVEL_COSTS.map(step => {
    cumulative += step.points;
    return `<tr><th scope="row">Lv.${step.level - 1} → ${step.level}</th><td>${fmt(step.points)}</td><td>${fmt(step.ap)}</td><td>${amount(step.basic)}</td><td>${amount(step.advanced)}</td><td>${fmt(cumulative)}</td></tr>`;
  }).join('');
  const total = key => fmt(LEVEL_COSTS.reduce((n, step) => n + step[key], 0));
  $('tr-cost-total').innerHTML = `<th scope="row">Lv.1 → ${MAX_LEVEL} 合計</th><td>${total('points')}</td><td>${total('ap')}</td><td>${total('basic')}</td><td>${total('advanced')}</td><td></td>`;
  $('tr-cost-caption').textContent = `單一特性由 Lv.1 升至 Lv.${MAX_LEVEL} 共需 ${total('points')} 璞黎點；僅以每週 ${fmt(WEEKLY_CAP)} 點之取得上限計算，需 ${Math.ceil(LEVEL_COSTS.reduce((n, step) => n + step.points, 0) / WEEKLY_CAP)} 週。`;
}

// Change only the affected controls and text; the input nodes stay mounted.
function patchTrait(row) {
  const {node, level, cells} = traitNodes.get(row.id);
  setStepper(level, LEVELS, row.current);
  cells.weeks.textContent = `${row.weeks} 週`;
  for (const key of ['points', 'ap', 'basic', 'advanced']) cells[key].textContent = amount(row[key]);
  node.classList.toggle('tr-done', row.current === MAX_LEVEL);
}

function patchCategory(category) {
  const {held, cells} = categoryNodes.get(category.id);
  if (document.activeElement !== held && held.value !== (category.held ? String(category.held) : '')) held.value = category.held || '';
  cells.traits.textContent = `${category.upgrading}／${category.traits} 項升級`;
  cells.points.textContent = fmt(category.points);
  cells.missing.textContent = fmt(category.missing);
  cells.weeks.textContent = weeksText(category);
  cells.basic.textContent = amount(category.basic);
  cells.advanced.textContent = amount(category.advanced);
  const subtotal = subtotalNodes.get(category.id).cells;
  subtotal.weeks.textContent = weeksText(category);
  for (const key of ['ap', 'basic', 'advanced']) subtotal[key].textContent = amount(category[key]);
}

// Reorder by moving the mounted rows, so inputs keep their values and no row is rebuilt.
function arrange() {
  const rows = order === 'game'
    ? [...groupNodes.values(), ...TRAITS.map(trait => traitNodes.get(trait.id).node)]
    : CATEGORIES.flatMap(category => [groupNodes.get(category.id), ...TRAITS.filter(trait => trait.category === category.id).map(trait => traitNodes.get(trait.id).node), subtotalNodes.get(category.id).node]);
  for (const group of groupNodes.values()) group.hidden = order === 'game';
  $('tr-trait-rows').append(...rows);
  if (order === 'game') $('tr-subtotal-rows').append(...CATEGORIES.map(category => subtotalNodes.get(category.id).node));
  $('tr-subtotals').hidden = order !== 'game';
  $('tr-trait-table').classList.toggle('tr-game-order', order === 'game');
  for (const button of document.querySelectorAll('[data-order]')) button.setAttribute('aria-pressed', String(button.dataset.order === order));
}

function update(changed = null) {
  const result = calculateTraits(plan);
  for (const row of result.rows) if (!changed || changed.has(row.id)) patchTrait(row);
  for (const category of result.categories) patchCategory(category);
  $('tr-conversion-summary').textContent = `每週 ${result.conversion.days}／7 天・投入 ${result.conversion.weeklyAP} AP・額外取得 ${result.conversion.weeklyPoints} 點`;
  for (const category of result.categories) {
    const input = document.querySelector(`[data-days="${category.id}"]`);
    if (document.activeElement !== input && input.getAttribute('aria-invalid') !== 'true') input.value = category.conversionDays;
    document.querySelector(`[data-budget="${category.id}"]`).textContent = `${category.weeklyAP} AP／週，額外 ${category.conversionDays * 100} 點`;
  }
  $('tr-missing-total').textContent = `${fmt(result.totals.missing)} 點`;
  $('tr-ap-total').textContent = fmt(result.totals.ap);
  $('tr-weeks-total').textContent = result.totals.weeks ? `${fmt(result.totals.weeks)} 週` : '已足夠';
  const slowest = result.categories.filter(category => result.totals.slowest.includes(category.id)).map(category => `<span class="tr-${esc(category.id)} tr-caption-category">${esc(category.name)}</span>`);
  $('tr-weeks-caption').innerHTML = slowest.length ? `三類璞黎分別計算，以所需週數最多者為準：${slowest.join('、')}` : '目前持有點數已足夠';
  try { localStorage.setItem(STORAGE, JSON.stringify(plan)); } catch { /* Storage is optional. */ }
}

function showHeldError() {
  const invalid = [...$('tr-category-rows').querySelectorAll('[data-held][aria-invalid="true"]')];
  $('tr-error').hidden = invalid.length === 0;
  $('tr-error').textContent = invalid.length ? `目前持有點數須為 0 至 ${fmt(HOLD_CAP)} 之整數；${invalid.map(input => CATEGORIES.find(c => c.id === input.dataset.held).name).join('、')}仍依前次有效點數計算。` : '';
}

$('tr-trait-table').addEventListener('change', event => {
  const select = event.target.closest('[data-level]');
  if (!select) return;
  plan.levels[select.dataset.traitId].current = Number(select.value);
  update(new Set([select.dataset.traitId]));
});

$('tr-category-rows').addEventListener('input', event => {
  const input = event.target.closest('[data-held]');
  if (!input) return;
  const valid = !input.validity.badInput && input.checkValidity();
  input.setAttribute('aria-invalid', String(!valid));
  if (valid) {
    plan.held[input.dataset.held] = input.value === '' ? 0 : Number(input.value);
    update(new Set());
  }
  showHeldError();
});

$('tr-conversion-inputs').addEventListener('input', event => {
  const input = event.target.closest('[data-days]');
  if (!input) return;
  const inputs = [...document.querySelectorAll('[data-days]')];
  const valid = inputs.every(node => !node.validity.badInput && node.checkValidity()) && inputs.reduce((n, node) => n + Number(node.value), 0) <= 7;
  for (const node of inputs) node.setAttribute('aria-invalid', String(!valid));
  $('tr-conversion-error').hidden = valid;
  if (!valid) return;
  const previous = plan.conversionDays;
  plan.conversionDays = Object.fromEntries(inputs.map(node => [node.dataset.days, Number(node.value)]));
  update(new Set(TRAITS.filter(trait => previous[trait.category] !== plan.conversionDays[trait.category]).map(trait => trait.id)));
});

$('tr-order').addEventListener('click', event => {
  const button = event.target.closest('[data-order]');
  if (!button || button.dataset.order === order) return;
  order = button.dataset.order;
  try { localStorage.setItem(ORDER_STORAGE, order); } catch { /* Storage is optional. */ }
  arrange();
});

$('tr-bulk-apply').addEventListener('click', () => {
  const current = Number($('tr-bulk-level').value);
  for (const trait of TRAITS) plan.levels[trait.id] = {current};
  update();
});

$('tr-reset').addEventListener('click', () => {
  plan = defaultTraitPlan();
  for (const input of document.querySelectorAll('[data-days]')) { input.value = '0'; input.setAttribute('aria-invalid', 'false'); }
  $('tr-conversion-error').hidden = true;
  for (const {held} of categoryNodes.values()) { held.value = ''; held.setAttribute('aria-invalid', 'false'); }
  showHeldError();
  update();
});

mount();
arrange();
update();
