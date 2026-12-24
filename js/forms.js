// 表單：依照設定畫出欄位、計算公式、判斷哪些已填
import { html, t, nameOf } from './core.js';
import { S, setValue } from './store.js';

export const formDef = f => S.snap.config?.forms.find(x => x.form === f);
export const isData = f => !['page', 'section'].includes(f.type);
export const lines = v => String(v || '').split('\n').filter(Boolean);
export const rowOf = (form, id) => S.snap.data[form]?.[id];
/** 還沒開始填的表單先顯示預設值；第一次修改時一起存 */
export function valueOf(form, id, f) {
  const row = rowOf(form, id);
  return row ? row[f.key] ?? '' : f.default ?? '';
}
export const parseStages = v => lines(v).map(l => { const [name, time, tag] = l.split('|').map(x => x.trim()); return { name, time: time || '', stim: !!tag }; });
export const joinStages = a => a.map(s => [s.name.replace(/[|\n]/g, ' ') || ' ', s.time].concat(s.stim ? ['刺激'] : []).join(' | ')).join('\n');

// ---- 公式：只支援 + - * / ( ) 和 {欄位} ----
export function calc(expr, get) {
  const tok = String(expr).match(/\{[^}]+\}|\d+(?:\.\d+)?|[-+*/()]/g) || [];
  let i = 0;
  const atom = () => {
    const x = tok[i++];
    if (x === '-') return -atom();
    if (x === '(') { const v = sum(); i++; return v; }
    if (x?.[0] === '{') { const v = get(x.slice(1, -1)); return v === '' || v === undefined ? NaN : Number(v); }
    return Number(x);
  };
  const mul = () => { let v = atom(); while (tok[i] === '*' || tok[i] === '/') v = tok[i++] === '*' ? v * atom() : v / atom(); return v; };
  const sum = () => { let v = mul(); while (tok[i] === '+' || tok[i] === '-') v = tok[i++] === '+' ? v + mul() : v - mul(); return v; };
  const r = sum();
  return Number.isFinite(r) ? String(Math.round(r * 1000) / 1000) : '';
}
export function formulaOf(form, id, f) {
  const def = formDef(form);
  return calc(f.formula, k => { const x = def.fields.find(y => y.key === k); return x ? (x.type === 'formula' ? formulaOf(form, id, x) : valueOf(form, id, x)) : ''; });
}
export const display = (form, id, f) => (f.type === 'formula' ? formulaOf(form, id, f) : valueOf(form, id, f));

/** 哪些群組因為勾了「本次不…」而停用 */
export function offGroups(form, id) {
  const off = new Set();
  formDef(form).fields.forEach(f => {
    const v = valueOf(form, id, f);
    if (f.type === 'checkbox' && f.disables && v) off.add(f.disables);
    if (f.options) f.options.forEach(o => { if (o.disables && lines(v).includes(o.label)) off.add(o.disables); });
  });
  return off;
}
export function visible(form, id) {
  const off = offGroups(form, id);
  return formDef(form).fields.filter(f => !(f.group && off.has(f.group)) && (!f.hidden || (isData(f) && f.key !== 'after_state' && rowOf(form, id)?.[f.key])));
}
export function progress(form, id) {
  const fs = visible(form, id).filter(f => isData(f) && !['formula', 'note'].includes(f.type) && !f.hidden), row = rowOf(form, id) || {};
  return { total: fs.length, done: fs.filter(f => row[f.key]).length, missing: fs.filter(f => !row[f.key]) };
}

export function save(form, id, key, v, newOptions) {
  const set = { [key]: v };
  if (!rowOf(form, id)) formDef(form).fields.forEach(f => { if (f.default && !(f.key in set) && !f.hidden) set[f.key] = f.default; });
  setValue(id, form, set, newOptions);
}
/** 沒動過就按完成：把畫面上看到的預設值存起來 */
export function saveDefaults(form, id) {
  if (rowOf(form, id)) return;
  const set = {};
  formDef(form).fields.forEach(f => { if (f.default && !f.hidden) set[f.key] = f.default; });
  if (Object.keys(set).length) setValue(id, form, set);
}

// ---- 畫面 ----
const hint = f => f.hint && html`<p class="hint ${f.hint_type === 'warning' ? 'warn' : ''}">${f.hint}</p>`;
const withUnit = f => html`${nameOf(f)}${f.unit && html` <small>(${f.unit})</small>`}`;

export function field(form, id, f, ro) {
  const v = valueOf(form, id, f), at = html`data-form="${form}" data-id="${id}" data-key="${f.key}"`, fid = `f-${form}-${f.key}`, label = nameOf(f), dis = ro ? 'disabled' : '';
  if (f.type === 'page') return html`<h2 class="ptitle">${label}</h2>`;
  if (f.type === 'section') return html`<h3 class="fsec">${label}</h3>`;
  if (f.type === 'checkbox') return html`<div class="fcheck"><button type="button" class="opt1 sq ${v ? 'on' : ''}" id="${fid}" role="checkbox" aria-checked="${v ? 'true' : 'false'}" data-a="toggle" ${at} ${dis}><i></i><span>${label}</span></button>${hint(f)}</div>`;
  if (f.type === 'formula') return html`<div class="field"><div class="flabel">${withUnit(f)}</div><output data-formula="${f.key}" ${at}>${formulaOf(form, id, f) || '—'}</output>${hint(f)}</div>`;
  if (f.type === 'number') return html`<div class="field"><label for="${fid}">${withUnit(f)}</label><div class="num"><input id="${fid}" type="text" inputmode="decimal" autocomplete="off" value="${v}" placeholder="${f.placeholder || ''}" data-num data-i="field" ${at} ${dis}>${f.unit === 'mm' && html`<button type="button" class="pm" data-a="neg" data-for="${fid}" aria-label="${t('正負號', 'Sign')}" ${dis}>±</button>`}</div>${hint(f)}</div>`;
  if (f.type === 'text') return html`<div class="field"><label for="${fid}">${label}</label><input id="${fid}" value="${v}" placeholder="${f.placeholder || ''}" data-i="field" ${at} ${dis}>${hint(f)}</div>`;
  if (f.type === 'date') return html`<div class="field"><label for="${fid}">${label}</label><input id="${fid}" type="date" value="${v || ''}" data-i="field" ${at} ${dis}>${hint(f)}</div>`;
  if (f.type === 'note') return html`<div class="field"><label for="${fid}">${label}</label><textarea id="${fid}" rows="3" placeholder="${f.placeholder || ''}" data-i="field" ${at} ${dis}>${v}</textarea>${hint(f)}</div>`;
  if (f.type === 'stages') return stages(form, id, f, v, at, dis);
  // 單選、多選
  const multi = f.type === 'multi', cur = lines(v), off = offGroups(form, id), row = rowOf(form, id) || {};
  const opts = (f.options || []).filter(o => (!o.hidden || cur.includes(o.label)) && !(o.group && off.has(o.group) && !cur.includes(o.label)));
  const extra = cur.filter(c => !opts.some(o => o.label === c));
  const more = opts.some(o => o.has_input && cur.includes(o.label));
  return html`<div class="field"><div class="flabel">${label}${multi && html` <small>${t('可複選', 'multiple')}</small>`}</div><div role="${multi ? 'group' : 'radiogroup'}" aria-label="${label}">
    ${[...opts, ...extra.map(label => ({ label }))].map((o, i) => html`<button type="button" id="${fid}-${i}" class="opt1 ${multi ? 'sq' : ''} ${cur.includes(o.label) ? 'on' : ''}" role="${multi ? 'checkbox' : 'radio'}" aria-checked="${cur.includes(o.label) ? 'true' : 'false'}" data-a="pick" data-v="${o.label}" ${multi && 'data-multi'} ${at} ${dis}><i></i><span>${nameOf(o)}</span></button>`)}
    ${!ro && html`<button type="button" class="opt1 add" data-a="customOption" ${multi && 'data-multi'} ${at}>＋ ${t('其他', 'Other')}</button>`}</div>
    ${more && html`<textarea rows="2" id="${fid}-input" placeholder="${t('補充說明', 'Details')}" data-i="field" data-form="${form}" data-id="${id}" data-key="${f.key}__input" ${dis}>${row[f.key + '__input'] || ''}</textarea>`}${hint(f)}</div>`;
}

const STAGE_COLORS = ['#0284c7', '#dc2626', '#059669', '#7c3aed', '#d97706', '#0891b2', '#db2777', '#65a30d'];
export function stageBar(list) {
  const total = list.reduce((a, s) => a + (Number(s.time) || 0), 0), names = [...new Set(list.map(s => s.name.toLowerCase()))];
  if (!total) return '';
  const color = s => STAGE_COLORS[names.indexOf(s.name.toLowerCase()) % 8];
  return html`<div class="bar">${list.map(s => Number(s.time) > 0 && html`<i style="flex:${Number(s.time)};background:${color(s)}"></i>`)}</div>
    <div class="legend">${names.map(n => { const g = list.filter(s => s.name.toLowerCase() === n), sum = Math.round(g.reduce((a, s) => a + (Number(s.time) || 0), 0) * 100) / 100; return html`<span><i style="background:${color(g[0])}"></i>${g[0].name || t('未命名', 'Unnamed')} ${sum} min${g.length > 1 && ` (${g.length})`}</span>`; })}<span>${t('合計', 'Total')} ${Math.round(total * 100) / 100} min</span></div>`;
}
function stages(form, id, f, v, at, dis) {
  const only = valueOf(form, id, { key: 'no_signal' });
  const list = v ? parseStages(v) : [];
  return html`<div class="field"><div class="flabel">${only ? t('刺激區間', 'Stimulation periods') : nameOf(f)}</div>
    ${only && html`<p class="hint">${t('本次不蒐集腦訊號，只填刺激的時間就好。', 'No signal recording: enter stimulation periods only.')}</p>`}
    ${list.map((s, i) => html`<div class="stage"><input id="st-${i}-n" aria-label="${t('區段名稱', 'Stage')}" value="${s.name}" data-i="stage" data-n="${i}" data-p="name" ${at} ${dis}><input id="st-${i}-t" aria-label="${t('分鐘', 'Minutes')}" inputmode="decimal" value="${s.time}" data-i="stage" data-n="${i}" data-p="time" ${at} ${dis}><span class="unit">min</span><button type="button" class="icon del" data-a="stageDel" data-n="${i}" aria-label="${t('刪除這段', 'Remove')}" ${at} ${dis}>✕</button></div>`)}
    ${dis ? '' : html`<div class="chips">${(only ? ['Stimulate'] : ['Base line', 'PTZ', 'Stimulate', 'After']).map(n => html`<button type="button" class="chip add" data-a="stageAdd" data-v="${n}" ${at}>＋ ${n}</button>`)}<button type="button" class="chip add" data-a="stageAdd" data-v="" ${at}>＋ ${t('其他', 'Other')}</button>
    ${list.length > 0 && html`<button type="button" class="chip add" data-a="stageRepeat" ${at}>${t('重複最後兩段', 'Repeat last two')}</button>`}</div>`}
    <div data-bar>${stageBar(list)}</div>${hint(f)}</div>`;
}
/** 給人看的一段文字 */
export function pretty(form, id, f) {
  const v = display(form, id, f), row = rowOf(form, id) || {}, more = row[f.key + '__input'];
  if (f.type === 'stages') return parseStages(v).map(s => `${s.name} ${s.time ? s.time + ' min' : ''}`.trim()).join('、');
  if (f.options) return lines(v).map(x => nameOf(f.options.find(o => o.label === x) || { label: x })).join('、') + (more ? `（${more}）` : '');
  return v + (v && f.unit ? ' ' + f.unit : '');
}
