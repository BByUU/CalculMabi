// Training bonus controls markup; shared by app.js and the static builder so the panel is in the first paint.
import {escapeHtml as esc} from './format.js';
import {SKILL_BONUS_PROFILES,COUNT_BONUSES,POTIONS,equipmentOptions} from './bonuses.js';
export function bonusControlsMarkup(state){
  const profile=SKILL_BONUS_PROFILES[state.skillId];
  const titleHelp='<span class="bonus-help"><button type="button" id="title-help-button" aria-label="查看適用的修練稱號" aria-expanded="false" aria-controls="title-help-content">?</button><span id="title-help-content" class="bonus-help-content" role="tooltip" hidden>適用於全部技能之 2 倍修練稱號，包含：歸來的米列希安、勤勉的米列希安、布蘿妮的特別支援、特別支援。<br>稱號須已套用且效果於有效期間內；同類稱號效果僅計算一次。</span></span>';
  const checkboxes=COUNT_BONUSES.map(o=>{
    const name=o.id==='talent'?`目前為${profile.talent}才能`:o.id==='astrology'?`${profile.talent}才能：${profile.catType==='戰鬥才能'?'獅子座':'牡羊座'}氣球／星座水`:o.name;
    return `<div class="bonus-option"><div class="bonus-option-name"><label><input type="checkbox" data-bonus="${o.id}" ${state.checked[o.id]?'checked':''}>${esc(name)}</label>${o.id==='title'?titleHelp:''}</div><span>×${o.multiplier}</span></div>`;
  }).join('');
  const gear=equipmentOptions(state.skillId).map(o=>`<option value="${o.id}" ${state.equipment===o.id||o.aliases?.includes(state.equipment)?'selected':''}>${esc(o.name)}</option>`).join('');
  return `<div>
    <h3 class="bonus-group-title">修練次數<span>最高 8 倍</span></h3>
    ${checkboxes}
    <label class="bonus-select">修練水（僅限一種）<select id="potion">${POTIONS.map(p=>`<option value="${p.id}" ${state.potion===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label class="bonus-select">目前活動的次數倍率<input id="count-event" type="number" min="1" max="100" step="0.1" value="${state.countEvent}"></label>
  </div><div>
    <h3 class="bonus-group-title">修練經驗值<span>獨立乘算</span></h3>
    <label class="bonus-select">裝備修練 EXP 效果<select id="equipment">${gear}</select></label>
    <label class="bonus-select" ${state.equipment==='custom'?'':'hidden'}>遊戲內裝備實際倍率<input id="equipment-custom" type="number" min="1" max="10" step="0.01" value="${state.equipmentCustom}"></label>
    <label class="bonus-select">場所修練效果<select id="location"><option value="none" ${state.location==='none'?'selected':''}>無場所加成</option>${profile.workshop?`<option value="workshop-1" ${state.location==='workshop-1'?'selected':''}>對應農場工房 Lv.1 · ×1.2</option><option value="workshop-2" ${state.location==='workshop-2'?'selected':''}>對應農場工房 Lv.2 · ×1.5</option>`:''}<option value="custom" ${state.location==='custom'?'selected':''}>其他效果（自行輸入）</option></select></label>
    <label class="bonus-select" ${state.location==='custom'?'':'hidden'}>遊戲內場所實際倍率<input id="location-custom" type="number" min="1" max="10" step="0.01" value="${state.locationCustom}"></label>
    <div class="bonus-option value-pet"><label title="對應才能：${esc(profile.talent)}；召喚並生效時，修練經驗值 ×2。"><input id="value-pet" type="checkbox" ${state.valuePet?'checked':''}>天使貓／深淵貓</label><span>×2</span></div>
    <label class="bonus-select">目前活動的修練值倍率<input id="value-event" type="number" min="1" max="100" step="0.1" value="${state.valueEvent}"></label>
  </div>`;
}
