import {escapeHtml as esc, formatNumber as fmt} from './format.js';
import {defaultCropValues, validCropValue, evaluateAll, decide, commissionCost, formatWan} from './farm-calculator.js';

const $ = id => document.getElementById(id);
const STORAGE = 'mabi-farm-v1';
const percent = new Intl.NumberFormat('zh-TW', {style:'percent', maximumFractionDigits:0});
const gold = value => fmt(Math.round(value));
const cropInputs = new Map(), rowNodes = new Map();
let data, values;

const VERDICT = {deliver:'交貨', breakEven:'收支相等', skip:'不建議'};

function loadValues() {
  values = defaultCropValues(data.crops);
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE));
    for (const crop of data.crops) if (validCropValue(saved?.values?.[crop.id])) values[crop.id] = saved.values[crop.id];
  } catch { /* A missing or invalid saved plan uses defaults. */ }
}

function mount() {
  const names = Object.fromEntries(data.crops.map(crop => [crop.id, crop.name]));
  $('fm-crops').innerHTML = data.crops.map(crop => `<label class="fm-crop"><span>${esc(crop.name)}<small>種子 ${gold(crop.seed)}</small></span><span class="fm-crop-input"><input type="number" min="0" max="1000000" step="any" inputmode="decimal" data-crop="${esc(crop.id)}" aria-label="${esc(crop.name)}每株價值（金幣）">金幣</span></label>`).join('');
  for (const input of $('fm-crops').querySelectorAll('[data-crop]')) cropInputs.set(input.dataset.crop, input);
  $('fm-decide-commission').innerHTML = data.commissions.map(c => `<option value="${c.id}">${c.id}. ${esc(c.name)}</option>`).join('');
  $('fm-rows').innerHTML = data.commissions.map(c => `<tr data-commission="${c.id}"><th scope="row"><span class="fm-id">${c.id}</span>${esc(c.name)}</th><td data-label="次數">${c.uses}</td><td data-label="需求作物" class="fm-req">${Object.entries(c.req).map(([crop, n]) => `${esc(names[crop])}<b>${n}</b>`).join(' ')}</td><td data-label="作物成本" data-cell="cost"></td><td data-label="獎勵範圍">${formatWan(c.rewards[0][0])}～${formatWan(c.rewards.at(-1)[0])}</td><td data-label="建議" data-cell="verdict"></td><td data-label="達標機率" data-cell="hit"></td><td data-label="每日交貨次數" data-cell="deliveries"></td><td data-label="每日期望淨利" data-cell="daily"></td></tr>`).join('');
  for (const node of $('fm-rows').querySelectorAll('[data-commission]')) {
    rowNodes.set(Number(node.dataset.commission), {node, cells:Object.fromEntries([...node.querySelectorAll('[data-cell]')].map(cell => [cell.dataset.cell, cell]))});
  }
  const plan = data.plan;
  $('fm-plan-note').textContent = `預設作物價值由每日種植流程模型計算。模型條件為 12 塊農地、每輪全數收成並施肥補種 ${plan.rounds} 輪，剩餘肥沃度用於催熟${names[plan.boost]}，肥沃度 ${plan.fertility}、能量 ${plan.energy}，每日淨利約 ${formatWan(plan.profit)}金幣；種子以 1,200 金幣、樹營養劑以 5,000 金幣計。模型未計入收成、種植、移動及加工所需時間；調整作物價值僅重新計算門檻，種植流程不隨之變更。`;
}

function updateDecision() {
  const commission = data.commissions.find(c => c.id === Number($('fm-decide-commission').value));
  const input = $('fm-decide-reward'), out = $('fm-decide-result');
  const cost = commissionCost(commission, values);
  if (input.value === '' || !input.checkValidity()) {
    out.className = '';
    out.textContent = `作物成本 ${gold(cost)} 金幣，獎勵不低於此金額時建議交貨。`;
    return;
  }
  const verdict = decide(commission, values, Number(input.value));
  out.className = verdict === 'deliver' ? 'fm-go' : 'fm-reroll';
  const diff = Number(input.value) - cost;
  out.textContent = verdict === 'deliver' ? `交貨（高於作物成本 ${gold(diff)} 金幣）` : `重抽獎勵（低於作物成本 ${gold(-diff)} 金幣）`;
}

// Inputs stay mounted; only text cells change, so focus and typing are kept.
function update() {
  const {rows, summary} = evaluateAll(data, values);
  for (const [id, input] of cropInputs) if (document.activeElement !== input) input.value = values[id];
  for (const row of rows) {
    const {node, cells} = rowNodes.get(row.id);
    node.dataset.verdict = row.verdict;
    cells.cost.textContent = gold(row.cost);
    cells.verdict.innerHTML = row.verdict === 'skip' ? `<span class="fm-skip">${VERDICT.skip}</span>` : `<span class="fm-${row.verdict}">${VERDICT[row.verdict]}</span> <b>≥${formatWan(row.threshold)}</b>`;
    cells.hit.textContent = row.verdict === 'skip' ? '—' : percent.format(row.hit);
    cells.deliveries.textContent = row.verdict === 'skip' ? '—' : fmt(Math.round(row.deliveries * 10) / 10);
    cells.daily.textContent = row.verdict === 'deliver' ? gold(row.daily) : '—';
  }
  $('fm-summary').textContent = `建議交貨 ${summary.deliverCount} 項，每日期望交貨 ${fmt(Math.round(summary.deliveries * 10) / 10)} 次，期望淨利 ${gold(summary.daily)} 金幣（已扣除作物價值）`;
  updateDecision();
  try { localStorage.setItem(STORAGE, JSON.stringify({values})); } catch { /* Storage is optional. */ }
}

function showErrors() {
  const invalid = [...cropInputs.values()].filter(input => input.getAttribute('aria-invalid') === 'true');
  $('fm-error').hidden = invalid.length === 0;
  $('fm-error').textContent = invalid.length ? `請修正：${invalid.map(input => input.getAttribute('aria-label')).join('、')}。作物價值須為 0 至 1,000,000 金幣；其他欄位仍依前次有效值計算。` : '';
}

async function start() {
  try {
    const response = await fetch('./data/farm.json');
    if (!response.ok) throw new Error('農場資料載入失敗，請重新整理頁面。');
    data = await response.json();
  } catch (error) {
    $('fm-error').hidden = false;
    $('fm-error').textContent = error.message || '農場資料載入失敗，請重新整理頁面。';
    return;
  }
  loadValues();
  mount();
  $('fm-crops').addEventListener('input', event => {
    const input = event.target.closest('[data-crop]');
    if (!input) return;
    const valid = input.value !== '' && !input.validity.badInput && input.checkValidity();
    input.setAttribute('aria-invalid', String(!valid));
    if (valid) { values[input.dataset.crop] = Number(input.value); update(); }
    showErrors();
  });
  $('fm-decide-commission').addEventListener('change', updateDecision);
  $('fm-decide-reward').addEventListener('input', updateDecision);
  $('fm-reset').addEventListener('click', () => {
    values = defaultCropValues(data.crops);
    for (const input of cropInputs.values()) { input.setAttribute('aria-invalid', 'false'); input.value = values[input.dataset.crop]; }
    showErrors();
    update();
  });
  update();
}

start();
