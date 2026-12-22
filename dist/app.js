import {setStepper} from './level-stepper.js';
import {escapeHtml as esc, formatNumber as fmt} from './format.js';
import {currentSkillRoute, renderSkillNavigation, bindSkillNavigation} from './skill-navigation.js';
import {RANKS,simulateSkill} from './calculator.js';
import {defaultBonusSettings,bonusesAfterSkillChange,calculateSkillBonuses} from './bonuses.js';
import {bonusControlsMarkup} from './bonus-controls.js';
const $=id=>document.getElementById(id);
let data,state,result,renderedStructure='';
const stageNodes=new Map(),taskNodes=new Map();
function defaults(skillId='blacksmith'){
  return {skillId,route:'economy',startRank:'F',targetRank:'1',progress:0,trainTo30:false,...defaultBonusSettings(),enabled:{},completed:{},recipes:{}};
}
function bonuses(){return calculateSkillBonuses(state.skillId,state);}
function navigation(){renderSkillNavigation(state.skillId,'training');}
function controls(){
  setStepper($('start-rank'),RANKS,state.startRank);
  setStepper($('target-rank'),RANKS.slice(RANKS.indexOf(state.startRank)),state.targetRank);
  $('current-progress').value=state.progress;
  $('train-to-30').checked=state.trainTo30;
  $('training-route').value=state.route;
  $('training-route-note').textContent=state.route==='economy'?'優先採用易於取得之低階材料，樣本以商店販售者為限。其他項目與配方可自行調整；本路線未納入拍賣市價比較。':'採用標準推薦項目，包含高階製作及非商店販售之樣本。';
  $('bonus-controls').innerHTML=bonusControlsMarkup(state);
}
function update(){
  const skill=data.skills.find(s=>s.id===state.skillId);
  document.title=`${skill.name}修練模擬｜瑪奇小算盤 CalculMabi`;
  try{
    const b=bonuses(),previous=result;result=simulateSkill(skill,{...state,countMultiplier:b.count,valueMultiplier:b.value});$('error-message').hidden=true;
    $('combined-bonus').innerHTML=`${fmt(b.combined)}<span>×</span>`;
    $('bonus-breakdown').textContent=`次數 ${fmt(b.count)}× · 經驗值 ${fmt(b.value)}×${b.rawCount>8?'（次數倍率已達上限）':''}`;
    $('summary').innerHTML=`<article class="stat-card"><span>項目達成次數</span><strong>${fmt(result.totalActions)}<small>次</small></strong><p>各項目獨立估算，未合併同次觸發</p></article><article class="stat-card"><span>已知所需材料</span><strong>${result.materials.length}<small>種</small></strong><p>${result.unknownTasks?`${result.unknownTasks} 項配方資料不完整`:'依所選配方之直接用量估算'}</p></article><article class="stat-card accent"><span>修練加成</span><strong>${fmt(b.combined)}<small>×</small></strong><p>次數 ${fmt(b.count)}× · 經驗值 ${fmt(b.value)}×</p></article>`;
    // Rebuild rows only when the rank range or completed-count column changes; other edits patch in place.
    const structure=JSON.stringify([state.skillId,state.route,state.startRank,state.targetRank,Number(state.progress)>0]);
    if(!previous||structure!==renderedStructure){plan();renderedStructure=structure;}else patchPlan(previous);
    materials();
  }catch(error){
    result=null;renderedStructure='';stageNodes.clear();taskNodes.clear();$('error-message').hidden=false;$('error-message').textContent=error.message;
    $('summary').innerHTML='<p class="muted">請修正設定後重新計算。</p>';
    $('plan-panel').innerHTML='';$('materials-panel').innerHTML='';$('combined-bonus').textContent='—';$('bonus-breakdown').textContent='等待有效設定';
  }
}
function materialList(items, className='') {
  return items.length ? '<ul class="training-material-list '+className+'">'+items.map(m=>'<li><span>'+esc(m.name)+'</span><strong>×'+fmt(m.quantity)+'</strong></li>').join('')+'</ul>' : '<span class="muted">—</span>';
}
function stageMaterials(stage) {
  const totals=new Map();
  for(const task of stage.tasks) for(const material of task.materials??[]) {
    if(task.actions>0) totals.set(material.name,(totals.get(material.name)??0)+material.perAction*task.actions);
  }
  return Array.from(totals,([name,quantity])=>({name,quantity}));
}
const stageTitle=s=>s.missing?'此階資料尚未收錄':fmt(s.actions)+' 次達成'+(s.deficit>0?` · 尚缺 ${fmt(s.deficit)} 修練值${s.requiredValueMultiplier?`，所選項目需修練值倍率 ${fmt(s.requiredValueMultiplier)}×`:'，請勾選修練項目'}`:'');
const stageTotal=s=>`本階合計${s.startingPoints?`<small>修練值：已有 ${fmt(s.startingPoints)} · 新增 ${fmt(s.points-s.startingPoints)}</small>`:''}`;
const scoreLabel=s=>`修練值 ${fmt(s.points)}，目標 ${result.trainingGoal}${s.points<result.trainingGoal?'，未達目標':''}`;
const progressWidth=s=>Math.min(100,Math.max(0,s.points)/result.trainingGoal*100);
const actionsHtml=t=>`${fmt(t.actions)}<small> 次</small>`;
function usageHtml(t){
  const usage=t.actions>0?materialList((t.materials??[]).map(m=>({name:m.name,quantity:m.perAction*t.actions}))):'<span class="muted">—</span>';
  return usage+(t.actions>0&&t.materialStatus!=='provided'?'<small class="warning">'+(t.materialStatus==='partial'?'部分材料未收錄':'材料未收錄')+'</small>':'');
}
function plan(){
  stageNodes.clear();taskNodes.clear();
  if(!result.stages.length){$('plan-panel').innerHTML='<div class="empty-state">已達目標 Rank，無須追加修練。</div>';return;}
  $('plan-panel').innerHTML=result.stages.map((s,i)=>{
    const hasCompleted=i===0&&Number(state.progress)>0;
    return `<section class="rank-card" data-rank="${s.rank}" aria-labelledby="rank-heading-${s.rank}">
      <div class="rank-heading"><span class="rank-emblem">${s.rank}</span><div class="rank-title"><h3 id="rank-heading-${s.rank}">Rank ${s.rank} <span aria-hidden="true">→</span> ${s.nextRank}</h3><p>${stageTitle(s)}</p></div></div>
      <div class="rank-detail">${s.missing?'<p class="rank-warning">此 Rank 資料尚未收錄，無法計算需求。</p>':`<div class="table-scroll"><table class="task-table">
        <thead><tr><th scope="col">納入修練</th><th scope="col">製作品</th><th scope="col">基礎值</th><th scope="col">次數上限</th>${hasCompleted?'<th scope="col">已計數</th>':''}<th scope="col">需達成</th><th scope="col">修練值</th><th scope="col" class="training-usage">材料消耗</th></tr></thead>
        <tbody>${s.tasks.map(t=>row(t,i)).join('')}</tbody>
        <tfoot><tr><th scope="row" colspan="${hasCompleted?6:5}">${stageTotal(s)}</th>
        <td class="rank-score ${s.points<result.trainingGoal?'score-below-goal':''}" aria-label="${scoreLabel(s)}">${fmt(s.points)} / ${result.trainingGoal}</td><td class="training-usage">${materialList(stageMaterials(s))}</td></tr></tfoot>
      </table></div><div class="progress-track" role="progressbar" aria-label="Rank ${s.rank} 修練值" aria-valuemin="0" aria-valuemax="${result.trainingGoal}" aria-valuenow="${Math.min(result.trainingGoal,s.points)}"><div class="progress-fill" style="width:${progressWidth(s)}%"></div></div>`}</div></section>`;
  }).join('');
  for(const node of $('plan-panel').querySelectorAll('[data-rank]'))stageNodes.set(node.dataset.rank,{title:node.querySelector('.rank-title p'),total:node.querySelector('tfoot th'),score:node.querySelector('.rank-score'),usage:node.querySelector('tfoot .training-usage'),track:node.querySelector('.progress-track'),fill:node.querySelector('.progress-fill')});
  for(const node of $('plan-panel').querySelectorAll('[data-task-row]'))taskNodes.set(node.dataset.taskRow,{row:node,check:node.querySelector('[data-task]'),recipe:node.querySelector('[data-recipe]'),completed:node.querySelector('[data-completed]'),actions:node.querySelector('.action-number'),points:node.querySelector('[data-points]'),usage:node.querySelector('td.training-usage'),recipeNote:node.querySelector('[data-recipe-note]')});
}
function patchPlan(previous){
  result.stages.forEach((s,i)=>{
    const old=previous.stages[i];let changed=result.trainingGoal!==previous.trainingGoal||s.startingPoints!==old.startingPoints;
    s.tasks.forEach((t,j)=>{
      const o=old.tasks[j];
      if(t.included===o.included&&t.actions===o.actions&&t.points===o.points&&t.completed===o.completed&&t.recipe===o.recipe&&t.materialStatus===o.materialStatus)return;
      const n=taskNodes.get(t.id);changed=true;
      n.row.classList.toggle('dim',!t.included);n.check.checked=t.included;
      if(n.recipe&&n.recipe.value!==t.recipe)n.recipe.value=t.recipe;
      if(n.completed&&n.completed.value!==String(t.completed))n.completed.value=t.completed;
      n.recipeNote.textContent=t.recipeNote??'';
      n.actions.innerHTML=actionsHtml(t);n.points.textContent=fmt(t.points);n.usage.innerHTML=usageHtml(t);
    });
    if(!changed||s.missing)return;
    const n=stageNodes.get(s.rank);
    n.title.textContent=stageTitle(s);n.total.innerHTML=stageTotal(s);
    n.score.classList.toggle('score-below-goal',s.points<result.trainingGoal);n.score.setAttribute('aria-label',scoreLabel(s));n.score.textContent=`${fmt(s.points)} / ${result.trainingGoal}`;
    n.usage.innerHTML=materialList(stageMaterials(s));
    n.track.setAttribute('aria-valuemax',result.trainingGoal);n.track.setAttribute('aria-valuenow',Math.min(result.trainingGoal,s.points));n.fill.style.width=`${progressWidth(s)}%`;
  });
}
function row(t,index){
  const recipe=t.recipeVariants?.length>1?`<select class="recipe-select" aria-label="${esc(t.description)}配方" data-recipe="${t.id}">${t.recipeVariants.map(v=>`<option value="${esc(v.recipe)}" ${v.recipe===t.recipe?'selected':''}>${esc(v.recipe)}</option>`).join('')}</select>`:`<small>${esc(t.recipe||'配方尚未收錄')}</small>`;
  return `<tr class="${t.included?'':'dim'}" data-task-row="${t.id}"><td><label class="task-check"><input type="checkbox" data-task="${t.id}" ${t.included?'checked':''} aria-label="納入${esc(t.description)}"><span class="task-description">${esc(t.description)}</span></label></td><td><div class="task-recipe">${recipe}<small data-recipe-note>${esc(t.recipeNote??'')}</small></div></td><td>${fmt(t.baseValue)}</td><td>${fmt(t.maxCount)}</td>${index===0&&Number(state.progress)>0?`<td><input class="completed-input" data-completed="${t.id}" type="number" min="0" max="${t.maxCount}" step="1" value="${t.completed}" aria-label="${esc(t.description)}已計數次數"></td>`:''}<td class="action-number">${actionsHtml(t)}</td><td data-points>${fmt(t.points)}</td><td class="training-usage">${usageHtml(t)}</td></tr>`;
}
function materials(){
  const missing=result.unknownTasks?`<p class="training-material-note">${result.unknownTasks} 項修練之材料資料未完整收錄，下列合計僅包含已知用量。</p>`:'';
  $('materials-panel').innerHTML=missing+(result.materials.length?materialList(result.materials,'training-total-list'):`<p class="training-material-note">${result.unknownTasks?'目前無可合計之材料資料。':'無須追加材料。'}</p>`);
}
function events(){
  bindSkillNavigation('training',skillId=>{state={...state,...bonusesAfterSkillChange(state),skillId,progress:0,enabled:{},completed:{},recipes:{}};navigation();controls();update();});
  const showTitleHelp=open=>{
    $('title-help-content').hidden=!open;
    $('title-help-button').setAttribute('aria-expanded',String(open));
  };
  $('bonus-controls').addEventListener('pointerover',event=>{if(event.target.closest('.bonus-help'))showTitleHelp(true);});
  $('bonus-controls').addEventListener('pointerout',event=>{if(event.target.closest('.bonus-help')&&!event.relatedTarget?.closest?.('.bonus-help'))showTitleHelp(false);});
  $('bonus-controls').addEventListener('focusin',event=>{if(event.target.id==='title-help-button')showTitleHelp(true);});
  $('bonus-controls').addEventListener('focusout',event=>{if(event.target.id==='title-help-button')showTitleHelp(false);});
  $('bonus-controls').addEventListener('click',event=>{if(event.target.id==='title-help-button')showTitleHelp(true);});
  document.addEventListener('click',event=>{if(!event.target.closest('.bonus-help'))showTitleHelp(false);});
  document.addEventListener('keydown',event=>{if(event.key==='Escape')showTitleHelp(false);});
  $('training-route').addEventListener('change',event=>{state.route=event.target.value;state.enabled={};state.recipes={};controls();update();});
  $('reset').addEventListener('click',()=>{state=defaults(state.skillId);controls();update();});
  $('start-rank').addEventListener('change',event=>{state.startRank=event.target.value;state.progress=0;state.completed={};if(RANKS.indexOf(state.targetRank)<RANKS.indexOf(state.startRank))state.targetRank=state.startRank;controls();update();});
  $('train-to-30').addEventListener('change',event=>{state.trainTo30=event.target.checked;update();});
  $('target-rank').addEventListener('change',event=>{state.targetRank=event.target.value;update();});
  $('current-progress').addEventListener('input',event=>{state.progress=event.target.value;if(Number(state.progress)===0)state.completed={};update();});
  $('bonus-controls').addEventListener('change',event=>{
    const el=event.target;
    const fields={'potion':'potion','count-event':'countEvent','equipment':'equipment','equipment-custom':'equipmentCustom','location':'location','location-custom':'locationCustom','value-event':'valueEvent'};
    if(el.dataset.bonus)state.checked[el.dataset.bonus]=el.checked;
    else if(el.id==='value-pet')state.valuePet=el.checked;
    else if(fields[el.id])state[fields[el.id]]=el.value;
    if(el.id==='equipment')$('equipment-custom').closest('label').hidden=state.equipment!=='custom';
    if(el.id==='location')$('location-custom').closest('label').hidden=state.location!=='custom';
    update();
  });
  $('plan-panel').addEventListener('change',event=>{const el=event.target;if(el.dataset.task)state.enabled[el.dataset.task]=el.checked;else if(el.dataset.recipe)state.recipes[el.dataset.recipe]=el.value;else if(el.dataset.completed){if(el.value===''||!el.checkValidity()){el.reportValidity();$('error-message').hidden=false;$('error-message').textContent='已計數次數須為 0 至該項目上限之整數。';return;}state.completed[el.dataset.completed]=el.value;}update();});
}
function registerTools(){
  if(!document.modelContext?.registerTool)return;
  const lifecycle=new AbortController();window.addEventListener('pagehide',()=>lifecycle.abort(),{once:true});
  const tool={name:'configure_training_simulation',title:'設定生活技能修練模擬',description:'設定已收錄技能及Rank區間，更新畫面。切換技能時重設技能限定加成，保留通用效果；重設既有進度與配方。',inputSchema:{type:'object',properties:{skillId:{type:'string',enum:data.skills.map(s=>s.id)},startRank:{type:'string',enum:RANKS},targetRank:{type:'string',enum:RANKS}},required:['skillId','startRank','targetRank'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute(input){
    if(!input||typeof input!=='object'||Object.keys(input).some(k=>!['skillId','startRank','targetRank'].includes(k))||!data.skills.some(s=>s.id===input.skillId)||!RANKS.includes(input.startRank)||!RANKS.includes(input.targetRank)||RANKS.indexOf(input.startRank)>RANKS.indexOf(input.targetRank))throw new Error('請指定有效之技能與升級區間。');
    const next={...state,...(input.skillId===state.skillId?{}:bonusesAfterSkillChange(state)),...input,progress:0,enabled:{},completed:{},recipes:{}};calculateSkillBonuses(next.skillId,next);state=next;navigation();controls();update();
    return {skillId:state.skillId,ranks:result.stages.length,totalActions:result.totalActions,materials:result.materials,blockedStages:result.blockedStages};
  }};
  try{Promise.resolve(document.modelContext.registerTool(tool,{signal:lifecycle.signal})).catch(()=>{});}catch{/* Optional browser standard. */}
}
async function init(){try{
  const response=await fetch('./data/skills.json');if(!response.ok)throw new Error('技能資料載入失敗，請重新整理頁面。');data=await response.json();
  if(!Array.isArray(data.skills)||!data.skills.length)throw new Error('技能資料格式不完整。');
  state=defaults(currentSkillRoute('training').skillId);
  $('method-notes').innerHTML=`<p>每項新增修練值 = 基礎值 × 修練值倍率 × min（剩餘可計數上限，達成次數 × 次數倍率）。次數倍率最高 8 倍；各階預設以 100 修練值為目標；勾選「僅修練至 30%」時改以 30 為目標，計算範圍不含目標 Rank 本身。操作次數以整數計算，實際新增修練值可能超出目標；30% 模式僅估算各階部分修練之用量。</p><p>計算時優先採用建議項目及其順序，其後計入額外勾選之項目。節省材料路線優先採用易於取得之材料，未納入即時市價比較；各項目達成次數獨立估算，未合併單次操作同時觸發之項目。</p><p>材料用量依各次操作之直接配方投入量計算，未扣除失敗退還量；資料缺漏之項目不以零耗材計。結尾項目僅計入結尾材料，未完成品須另行準備；前段製作、樣本價格及樣本使用次數均不列入材料合計。部分魔法製造配方資料尚不完整；中間產物及跨階再利用之材料未予抵扣。</p><p>既有修練值不因倍率變更而重新計算。起始 Rank 已有進度時，須填寫各項目之已計數次數，以扣除可計數上限。本頁未提供 AP、成功率、升段及大師修練之估算。</p><p>同一技能僅能選用一種修練水。細工與回音效果以擇一方式估算，其他裝備組合須填入實際總倍率。切換技能時，技能限定效果將予以重設；道具與活動倍率以遊戲內顯示為準。</p><p>天使貓／深淵貓須符合對應才能，於召喚且效果生效期間提供 2 倍修練經驗值。農場工房加成僅適用於對應才能且已啟動之研究效果。</p>`;
  navigation();controls();events();update();registerTools();
}catch(error){$('error-message').hidden=false;$('error-message').textContent=error.message;$('plan-panel').innerHTML='<div class="empty-state">無法讀取技能資料。請確認已透過網站網址開啟，並重新整理頁面。</div>';}}
init();
