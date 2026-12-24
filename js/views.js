// 每一頁的畫面
import { html, t, nameOf, today, dayLabel, hm, duration, clock, ms, prefs } from './core.js';
import { S, STATUS } from './store.js';
import * as F from './forms.js';
import * as W from './flow.js';
import { uploads } from './upload.js';

export const UI = { search: '', filter: 'all', onlyMissing: false, db: 40, edit: null, neu: null, members: null };
const cfg = () => S.snap.config;
const setting = k => cfg()?.settings[k] || '';
const role = r => t(r, { 管理員: 'Admin', 協作會員: 'Collaborator', 訪客: 'Guest', 待審核: 'Pending' }[r]);
export const person = n => S.snap.people.find(p => p.name === n);
const canWrite = () => S.user?.role !== '訪客';
const label = (kind, v) => nameOf(cfg()?.[kind].find(o => o.label === v)) || v || '';
export const title = e => label('purposes', e.purpose) || label('outlines', e.outline) || t('未填目的', 'No purpose');
const badge = s => html`<span class="badge s${STATUS.indexOf(s)}">${W.st(s)}</span>`;
const who = n => html`<span class="who" style="--c:${/^#[0-9a-f]{3,8}$/i.test(person(n)?.color || '') ? person(n).color : '#f1f5f9'}">${n}</span>`;
const tempId = id => id.startsWith('NEW-') ? t('等待編號', 'ID pending') : id;
const back = (href = '#/') => html`<a class="back" href="${href}" aria-label="${t('返回', 'Back')}">‹</a>`;
const stepBtn = (e, s, main) => html`<button class="btn ${main ? 'primary' : ''} ${s.danger ? 'danger' : ''}" data-a="step" data-id="${e.id}" data-to="${s.to || ''}" data-form="${s.form || ''}" data-end="${s.end || ''}" data-keep="${s.keep || ''}" data-extend="${s.extend || ''}" data-confirm="${s.confirm || ''}">${s.label}</button>`;
const empty = (a, b) => html`<div class="empty"><b>${a}</b>${b && html`<p>${b}</p>`}</div>`;

export function syncPill() {
  const n = S.queue.length + uploads.list.filter(f => f.status === 'wait').length, bad = S.failed.length + S.conflicts.length + uploads.list.filter(f => f.status === 'stop').length;
  const [c, x] = bad ? ['bad', t(`${bad} 項要處理`, `${bad} to review`)] : S.needLogin ? ['bad', t('請重新登入', 'Sign in again')]
    : !navigator.onLine || S.net === 'offline' ? ['wait', n ? t(`離線，${n} 項待上傳`, `Offline, ${n} waiting`) : t('離線', 'Offline')]
    : S.net === 'retry' ? ['wait', n ? t(`${n} 項待上傳，重試中`, `${n} waiting, retrying`) : t('連線不穩，重試中', 'Reconnecting')]
    : n ? ['wait', t(`上傳中 ${n} 項`, `Uploading ${n}`)] : ['ok', t('已同步', 'Synced')];
  return html`<button class="pill ${c}" data-a="syncInfo"><i></i>${x}</button>`;
}
export function timers() {
  const warn = Number(setting('surgery_warn_min')) || 0, lim = Number(setting('surgery_limit_min')) || 0;
  return W.surgeryRunning().map(({ e, from }) => {
    const min = (Date.now() - ms(from)) / 6e4, c = lim && min >= lim ? 'over' : warn && min >= warn ? 'warn' : '';
    return html`<a class="timer ${c}" href="#/exp/${e.id}" data-timer="${e.id}"><span>${c === 'over' ? t('手術超時', 'Over time') : c === 'warn' ? t('手術注意時間', 'Watch the time') : t('手術中', 'Surgery')}<small>${title(e)}・${e.user}</small></span><b data-since="${ms(from)}">${clock((Date.now() - ms(from)) / 1000)}</b></a>`;
  });
}

// ---- 登入 ----
export function login(reg) {
  const name = localStorage.getItem('elab_lastname') || (() => { try { return JSON.parse(localStorage.getItem('elabnote_user')).name; } catch { return ''; } })() || '';
  return html`<div class="auth"><h1>${t('智慧實驗日誌', 'E-labnote')}</h1><p class="sub">${reg ? t('註冊後由管理員核准即可登入', 'An admin approves new accounts') : S.needLogin ? t('登入已到期。已填的內容都還在，登入後會繼續上傳。', 'Session expired. Your entries are safe and will upload after you sign in.') : t('登入後 60 天內不用再登入', 'Stay signed in for 60 days')}</p>
  <form data-s="${reg ? 'register' : 'login'}">
    <label>${t('會員名稱', 'Name')}<input id="l-name" name="name" autocomplete="username" autocapitalize="none" value="${reg ? '' : S.user?.name || name}" required></label>
    ${reg && html`<label>${t('識別簡碼（3 碼英數字，會出現在實驗編號）', '3-character code')}<input name="userCode" maxlength="3" pattern="[A-Za-z0-9]{3}" autocapitalize="characters" required></label><label>Email<input name="email" type="email" required></label>`}
    <label>${t('密碼', 'Password')}<input id="l-pwd" name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" ${reg && 'minlength="6"'} required></label>
    <p class="err" id="authErr" role="alert"></p><button class="btn primary big">${reg ? t('註冊', 'Register') : t('登入', 'Sign in')}</button></form>
  <button class="link" data-a="authMode">${reg ? t('已有帳號，去登入', 'Have an account? Sign in') : t('還沒有帳號，去註冊', 'Create an account')}</button><button class="link" data-a="lang">${prefs.lang === 'EN' ? '中文' : 'English'}</button></div>`;
}

// ---- 首頁 ----
const card = (e, small) => { const [a, b] = W.nextSteps(e); return html`<article class="card"><a class="cardhead" href="#/exp/${e.id}"><div class="between">${badge(e.status)}<span class="dim">${dayLabel(e.date)}</span></div><h3>${title(e)}</h3><p class="dim">${who(e.user)} <span class="mono">${tempId(e.id)}</span></p></a>${!small && canWrite() && html`<div class="btns">${stepBtn(e, a, 1)}${b && stepBtn(e, b)}</div>`}</article>`; };
export function home() {
  const all = W.exps().sort((a, b) => a.date.localeCompare(b.date)), mine = e => e.user === S.user.name;
  const late = all.filter(e => W.isLate(e)), act = all.filter(e => W.isOpen(e) && e.date === today()).sort((a, b) => mine(b) - mine(a)), next = all.filter(e => W.isOpen(e) && e.date > today()).slice(0, 5);
  return html`<div class="page">
    ${late.length > 0 && html`<section class="late"><h2>${t(`${late.length} 筆還沒登完`, `${late.length} unfinished`)}</h2>${late.slice(0, 6).map(e => html`<div class="lrow"><a href="#/exp/${e.id}"><b>${title(e)}</b><span class="dim">${dayLabel(e.date)}・${e.user}・${W.st(e.status)}</span></a>${canWrite() && html`<a class="btn" href="#/late/${e.id}">${t('一次補完', 'Catch up')}</a>`}</div>`)}</section>`}
    <h2>${t('今天的實驗', "Today's experiments")}</h2>
    ${act.length ? act.map(e => card(e)) : empty(t('今天還沒有實驗', 'No experiments today'), '')}
    ${canWrite() && html`<a class="btn primary big" href="#/new">${t('開新實驗', 'New experiment')}</a>`}
    <div class="grid2"><a class="btn big" href="#/check">${t('檢查清單', 'Checklists')}</a><a class="btn big" href="#/db">${t('查資料', 'Records')}</a></div>
    ${next.length > 0 && html`<h2>${t('接下來', 'Coming up')}</h2>${next.map(e => html`<a class="lrow" href="#/exp/${e.id}"><span class="date">${dayLabel(e.date)}</span><span><b>${title(e)}</b><span class="dim">${e.user}・${W.st(e.status)}</span></span></a>`)}`}
    ${S.admin.legacyOn && html`<div class="note"><b>${t('舊頁面還開著', 'Old pages are still active')}</b><p>${t('確認新頁面沒問題後，到設定按「完成切換」。', 'When the new pages look right, finish the switch in Settings.')}</p><a class="btn" href="#/settings">${t('前往設定', 'Open settings')}</a></div>`}
  </div>`;
}

// ---- 開新實驗 ----
export function neu() {
  const n = UI.neu, c = cfg(), purposes = c.purposes.filter(p => !p.hidden && (!p.parent || p.parent === n.outline)), us = F.formDef('basic')?.fields.filter(f => /^us_/.test(f.key) && f.type === 'number' && !f.hidden) || [];
  const days = [[today(), t('今天', 'Today')], [today(1), t('明天', 'Tomorrow')]];
  return html`<div class="page narrow"><header class="sub">${back()}<h1>${t('開新實驗', 'New experiment')}</h1></header>
    <div class="field"><div class="flabel">${t('日期', 'Date')}</div><div class="chips">${days.map(([d, l]) => html`<button class="chip ${n.date === d ? 'on' : ''}" data-a="neu" data-k="date" data-v="${d}">${l}</button>`)}<input id="n-date" type="date" aria-label="${t('其他日期', 'Other date')}" value="${n.date}" data-c="neu" data-k="date"></div></div>
    <div class="field"><div class="flabel">${t('實驗大綱', 'Outline')}</div><div class="chips">${c.outlines.filter(o => !o.hidden).map(o => html`<button class="chip ${n.outline === o.label ? 'on' : ''}" data-a="neu" data-k="outline" data-v="${o.label}">${nameOf(o)}</button>`)}${n.outline && !c.outlines.some(o => o.label === n.outline) && html`<button class="chip on">${n.outline}</button>`}<button class="chip add" data-a="neuOther" data-k="outline">＋ ${t('其他', 'Other')}</button></div></div>
    <div class="field"><div class="flabel">${t('本次目的', 'Purpose')}</div><div class="chips">${purposes.map(o => html`<button class="chip ${n.purpose === o.label ? 'on' : ''}" data-a="neu" data-k="purpose" data-v="${o.label}">${nameOf(o)}</button>`)}${n.purpose && !purposes.some(o => o.label === n.purpose) && html`<button class="chip on">${n.purpose}</button>`}<button class="chip add" data-a="neuOther" data-k="purpose">＋ ${t('其他', 'Other')}</button></div></div>
    <details class="more" ${n.open && 'open'}><summary>${t('負責人、超音波參數、備註', 'Owner, ultrasound, notes')}</summary>
      <div class="field"><label for="n-user">${t('負責人', 'Owner')}</label><select id="n-user" data-c="neu" data-k="user">${S.snap.people.filter(p => p.role !== '訪客').map(p => html`<option ${p.name === n.user && 'selected'}>${p.name}</option>`)}</select></div>
      ${us.length > 0 && html`<p class="hint">${n.from ? t(`超音波參數沿用 ${n.from}`, `Ultrasound settings copied from ${n.from}`) : t('超音波參數為預設值', 'Default ultrasound settings')}</p><button type="button" class="check ${n.no_us ? 'on' : ''}" role="checkbox" aria-checked="${n.no_us ? 'true' : 'false'}" data-a="neuNoUs"><i></i><span>${t('不使用超音波', 'No ultrasound')}</span></button>
      ${!n.no_us && us.map(f => html`<div class="field row"><label for="n-${f.key}">${nameOf(f)}</label><input id="n-${f.key}" inputmode="decimal" value="${n.us[f.key] || ''}" data-i="neuUs" data-k="${f.key}"><span class="unit">${f.unit}</span></div>`)}`}
      <div class="field"><label for="n-note">${t('備註', 'Notes')}</label><textarea id="n-note" rows="2" data-i="neuNote">${n.note}</textarea></div></details>
    <div class="dock"><button class="btn primary big" data-a="create">${n.date > today() ? t('預約', 'Reserve') : n.date < today() ? t('建立並補登', 'Create and catch up') : t('建立，開始準備', 'Create and prepare')}</button></div></div>`;
}

// ---- 單一實驗 ----
export function exp(id) {
  const e = S.snap.exps[id]; if (!e) return missing();
  const ro = !canWrite() || e.deleted_at, steps = W.nextSteps(e), ev = W.eventsOf(id), dur = W.surgeryTime(id), late = W.isLate(e);
  const kids = W.exps().filter(x => x.extended_from === id);
  return html`<div class="page"><header class="sub">${back()}<h1>${title(e)}</h1></header>
    <p class="meta">${badge(e.status)} ${who(e.user)} <span>${dayLabel(e.date)}</span> <span class="mono">${tempId(id)}</span></p>
    ${e.deleted_at && html`<div class="note"><b>${t('這筆已刪除', 'Deleted')}</b><button class="btn" data-a="restore" data-id="${id}">${t('復原', 'Restore')}</button></div>`}
    ${!ro && steps.length > 0 && html`<section class="next">${late && html`<a class="btn primary big" href="#/late/${id}">${t('一次補完這筆', 'Catch up on one page')}</a>`}${stepBtn(e, steps[0], !late)}<div class="btns">${steps.slice(1).map(s => stepBtn(e, s))}</div>
      ${e.status === '手術中' && html`<div class="flabel">${t('一鍵記時間', 'Log a step')}</div><div class="chips">${setting('step_names').split('\n').filter(Boolean).map(n => html`<button class="chip" data-a="mark" data-id="${id}" data-v="${n.trim()}">${n.trim()}</button>`)}<button class="chip add" data-a="mark" data-id="${id}" data-v="">＋ ${t('其他', 'Other')}</button></div>`}</section>`}
    <h2>${t('紀錄', 'Records')}</h2><div class="list">${cfg().forms.filter(f => !f.hidden && (f.kind === 'flow' || f.form === 'cleanup' || f.form === W.prepForm(e) || S.snap.data[f.form]?.[id])).map(f => { const p = F.progress(f.form, id), has = F.rowOf(f.form, id); return html`<a href="#/form/${f.form}/${id}"><span>${nameOf(f)}</span><span class="dim">${has ? (f.kind === 'check' ? `${p.done}/${p.total}` : p.done ? t(`已填 ${p.done} 項`, `${p.done} filled`) : '—') : t('未填', 'Empty')} ›</span></a>`; })}</div>
    ${summary(id)}
    <h2>${t('時間', 'Times')}</h2>${dur && html`<p class="dur">${t('手術用時', 'Surgery')} <b>${duration(...dur)}</b></p>`}
    <div class="list">${ev.map(x => html`<button data-a="editEvent" data-id="${id}" data-ev="${x.id}" ${ro && 'disabled'}><span>${W.st(x.name)}${x.kind === '補登' && html` <small class="tagx">${t('補登', 'Late entry')}</small>`}${x.note && html` <small class="dim">${x.note}</small>`}</span><span class="mono">${x.at ? (x.at.slice(0, 10) === e.date ? hm(x.at) : x.at.slice(5, 16)) : t('未記時間', 'No time')}</span></button>`)}${!ro && html`<button data-a="editEvent" data-id="${id}" data-ev=""><span class="act">＋ ${t('補一個時間', 'Add a time')}</span></button>`}</div>
    <h2>${t('實驗資訊', 'Details')}</h2>${info(e, ro)}
    ${e.extended_from && html`<p>${t('延伸自', 'Continues')} <a href="#/exp/${e.extended_from}">${e.extended_from}</a></p>`}${kids.map(k => html`<p>${t('延伸實驗', 'Extended by')} <a href="#/exp/${k.id}">${k.id}</a></p>`)}
    <h2>${t('檔案', 'Files')}</h2>${filesBox(e, ro)}
    ${!ro && html`<details class="more"><summary>${t('更多動作', 'More actions')}</summary><div class="btns"><button class="btn" data-a="fixStatus" data-id="${id}">${t('更正狀態', 'Correct status')}</button>${W.isOpen(e) && html`<button class="btn" data-a="cancel" data-id="${id}">${t('取消實驗', 'Cancel experiment')}</button>`}<button class="btn" data-a="copyExp" data-id="${id}">${t('照這筆再開一個', 'Duplicate')}</button><button class="btn danger" data-a="del" data-id="${id}">${t('刪除', 'Delete')}</button></div></details>`}</div>`;
}
const missing = () => html`<div class="page">${empty(t('找不到這筆資料', 'Not found'), t('可能已被移除，或還沒同步下來。', 'It may have been removed or not synced yet.'))}<a class="btn" href="#/">${t('回首頁', 'Home')}</a></div>`;
function summary(id) {
  const rows = [];
  cfg().forms.filter(f => f.kind === 'flow').forEach(f => { if (F.rowOf(f.form, id)) F.visible(f.form, id).filter(F.isData).forEach(x => { const v = F.pretty(f.form, id, x); if (v && x.key !== 'after_state') rows.push([t(x.col_label || x.label, x.label_en), x.type === 'checkbox' ? '✓' : v, x]); }); });
  const s = F.parseStages(F.rowOf('signal', id)?.stages);
  return rows.length ? html`<details class="more"><summary>${t('已填內容', 'Filled values')}</summary><dl>${rows.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>${F.stageBar(s)}</details>` : '';
}
function info(e, ro) {
  const d = ro ? 'disabled' : '', opt = (kind, cur, parent) => { const l = cfg()[kind].filter(o => (!o.hidden || o.label === cur) && (!o.parent || !parent || o.parent === parent || o.label === cur)); return html`${!l.some(o => o.label === cur) && html`<option value="${cur || ''}" selected>${cur || '—'}</option>`}${l.map(o => html`<option value="${o.label}" ${o.label === cur && 'selected'}>${nameOf(o)}</option>`)}${kind !== 'x' && html`<option value="__other">＋ ${t('其他', 'Other')}…</option>`}`; };
  return html`<div class="field"><label for="i-note">${t('備註', 'Notes')}</label><textarea id="i-note" rows="3" data-i="expNote" data-id="${e.id}" ${d}>${e.note || ''}</textarea></div>
  <details class="more"><summary>${t('日期、負責人、大綱、目的', 'Date, owner, outline, purpose')}</summary>
    <div class="field"><label for="i-date">${t('日期', 'Date')}</label><input id="i-date" type="date" value="${e.date}" data-c="expSet" data-k="date" data-id="${e.id}" ${d}></div>
    <div class="field"><label for="i-user">${t('負責人', 'Owner')}</label><select id="i-user" data-c="expSet" data-k="user" data-id="${e.id}" ${d}>${[...new Set([e.user, ...S.snap.people.map(p => p.name)])].map(n => html`<option ${n === e.user && 'selected'}>${n}</option>`)}</select></div>
    <div class="field"><label for="i-out">${t('實驗大綱', 'Outline')}</label><select id="i-out" data-c="expSet" data-k="outline" data-id="${e.id}" ${d}>${opt('outlines', e.outline)}</select></div>
    <div class="field"><label for="i-pur">${t('本次目的', 'Purpose')}</label><select id="i-pur" data-c="expSet" data-k="purpose" data-id="${e.id}" ${d}>${opt('purposes', e.purpose, e.outline)}</select></div>
    ${e.died_at && html`<div class="field"><label for="i-died">${t('死亡時間', 'Time of death')}</label><input id="i-died" type="datetime-local" value="${e.died_at.slice(0, 16).replace(' ', 'T')}" data-c="expSet" data-k="died_at" data-id="${e.id}" ${d}></div>`}</details>`;
}
const size = n => n > 1e6 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB';
export function filesBox(e, ro) {
  const mine = uploads.list.filter(f => f.exp === e.id), remote = uploads.remote[e.id];
  return html`<div id="files">${!ro && html`<label class="drop" data-drop="${e.id}"><input type="file" multiple data-c="pickFiles" data-id="${e.id}"><b>${t('選擇檔案上傳', 'Choose files')}</b><span class="dim">${t('大檔會自動分段，斷線會接著傳', 'Large files upload in parts and resume')}</span></label>`}
    ${mine.map(f => html`<div class="up ${f.status}"><div class="between"><span class="fname">${f.name}</span><span class="dim">${size(f.size)}</span></div><progress max="100" value="${f.status === 'done' ? 100 : Math.floor((f.received || 0) / f.size * 100)}"></progress><div class="between"><span class="dim">${f.status === 'done' ? (f.exists ? t('雲端已有同一個檔案，未重複上傳', 'Already in Drive') : t('上傳完成', 'Uploaded')) : f.status === 'stop' ? f.error : f.error ? t(`${f.error}，稍後自動重試`, `${f.error}. Will retry`) : t(`已傳 ${Math.floor((f.received || 0) / f.size * 100)}%`, `${Math.floor((f.received || 0) / f.size * 100)}%`)}</span>${f.status !== 'done' ? html`<span>${f.status === 'stop' && html`<button class="link" data-a="upRetry" data-u="${f.id}">${t('重試', 'Retry')}</button>`}<button class="link" data-a="upCancel" data-u="${f.id}">${t('取消', 'Cancel')}</button></span>` : ''}</div></div>`)}
    ${remote?.files && html`<div class="list">${remote.files.map(f => html`<a href="${/^https:/.test(f.url) ? f.url : '#'}" target="_blank" rel="noopener"><span class="fname">${f.name}</span><span class="dim">${size(f.size)}</span></a>`)}${!remote.files.length && html`<p class="dim pad">${t('雲端還沒有檔案', 'No files in Drive yet')}</p>`}</div>`}
    <div class="btns"><button class="btn" data-a="listFiles" data-id="${e.id}">${remote?.loading ? t('讀取中…', 'Loading…') : t('查看雲端檔案', 'Show files in Drive')}</button>${/^https:\/\/drive\.google\.com\//.test(e.folder || '') && html`<a class="btn" target="_blank" rel="noopener" href="${e.folder}">${t('打開資料夾', 'Open folder')}</a>`}</div></div>`;
}

// ---- 填表 ----
export function form(formId, id) {
  const def = F.formDef(formId), chk = id.startsWith('CHK-'), e = S.snap.exps[id]; if (!def || (!chk && !e)) return missing();
  const ro = !canWrite() || (e && e.deleted_at), c = S.snap.checks[id] || {}, isList = def.kind === 'check', p = F.progress(formId, id), row = F.rowOf(formId, id) || {};
  let fs = F.visible(formId, id);
  if (isList && UI.onlyMissing) { fs = fs.filter(f => !F.isData(f) || !row[f.key]); fs = fs.filter((f, i) => F.isData(f) || (f.type === 'section' ? fs[i + 1] && F.isData(fs[i + 1]) : fs.slice(i + 1).findIndex(F.isData) !== -1)); }
  const pages = fs.filter(f => f.type === 'page'), step = e && W.doneStep(e, formId);
  return html`<div class="page formpage ${isList ? 'islist' : ''}"><header class="sub">${back(chk ? '#/check' : '#/exp/' + id)}<div><h1>${nameOf(def)}</h1><p class="dim">${chk ? t('獨立清單，不會建立實驗', 'Standalone, no experiment created') : `${title(e)}・${dayLabel(e.date)}`}</p></div>${isList && html`<b class="count">${p.done}/${p.total}</b>`}</header>
    ${(pages.length > 1 || isList) && html`<nav class="tabs">${pages.length > 1 && pages.map(x => html`<button data-a="jump" data-to="p-${x.key}">${nameOf(x)}</button>`)}${isList && html`<button class="${UI.onlyMissing ? 'on' : ''}" data-a="onlyMissing" aria-pressed="${UI.onlyMissing ? 'true' : 'false'}">${t('只看未勾', 'Unchecked only')}</button>`}</nav>`}
    ${chk && html`<details class="more" ${(c.for_who || c.note) && 'open'}><summary>${t('幫誰準備、檢查者、備註', 'For whom, checker, notes')}</summary><div class="field"><label for="c-for">${t('幫誰準備', 'Prepared for')}</label><input id="c-for" list="people" value="${c.for_who || ''}" data-i="chk" data-k="for_who" data-id="${id}" ${ro && 'disabled'}><datalist id="people">${S.snap.people.map(x => html`<option value="${x.name}">`)}</datalist></div><div class="field"><label for="c-by">${t('檢查者', 'Checked by')}</label><input id="c-by" list="people" value="${c.checker ?? S.user.name}" data-i="chk" data-k="checker" data-id="${id}" ${ro && 'disabled'}></div><div class="field"><label for="c-note">${t('備註', 'Notes')}</label><textarea id="c-note" rows="2" data-i="chk" data-k="note" data-id="${id}" ${ro && 'disabled'}>${c.note || ''}</textarea></div></details>`}
    ${formId === 'sacrifice' && e?.died_at && html`<div class="note"><b>${t('大鼠已死亡', 'Rat is deceased')}</b><p>${t('犧牲方式可以不填，只記要保存的組織就好。', 'Sacrifice method is optional.')}</p></div>`}
    ${formId === 'cleanup' && !chk && usage(id)}
    ${fs.map(f => F.field(formId, id, f, ro))}
    ${isList && UI.onlyMissing && !p.missing.length && empty(t('全部完成', 'All done'), '')}
    ${S.admin.is && html`<p class="center"><a class="link" href="#/edit/${formId}">${t('修改這張表單的項目', 'Edit this form')}</a></p>`}
    ${!ro && html`<div class="dock"><span class="dim" id="saved">${t('自動儲存', 'Saved automatically')}</span><button class="btn primary big" data-a="formDone" data-form="${formId}" data-id="${id}">${step ? step.label : t('完成', 'Done')}</button></div>`}</div>`;
}
/** 耗材回報：由準備清單的初始量和善後清單的剩餘量算出 */
export function usageOf(id) {
  const e = S.snap.exps[id], prep = F.rowOf('prep_probe', id)?.o2_start || F.rowOf('prep_probe', id)?.iso_start ? F.rowOf('prep_probe', id) : { ...F.rowOf('prep_plain', id) }, c = F.rowOf('cleanup', id) || {};
  const d = new Date(e.date + 'T00:00:00Z'), day = d.toLocaleString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }), used = prep.iso_start && c.iso_left ? (prep.iso_start - c.iso_left).toFixed(2) : '';
  return { door: `O2：${prep.o2_start || '--'}→${c.o2_left || '--'}\nIsoflurane：${prep.iso_start || '--'}→${c.iso_left || '--'}`, nacl: `${e.user}, ${day}, 9g`, iso: used ? `${e.user}, ${day}, ${used}g` : '' };
}
const CHEM = 'https://docs.google.com/spreadsheets/d/1gjmznxvsYOxakoa3bsjLy2OQSS9inLX3Y9vQGvdSH1E/edit?gid=';
function usage(id) {
  const u = usageOf(id), line = (h, v, gid) => html`<div class="copy"><div><b>${h}</b><pre>${v || t('填完初始量與剩餘量後會自動算出', 'Fill in start and remaining amounts first')}</pre></div>${v && html`<button class="btn" data-a="copy" data-v="${v}">${t('複製', 'Copy')}</button>`}${gid && html`<a class="btn" target="_blank" rel="noopener" href="${CHEM}${gid}#gid=${gid}">${t('開啟表單', 'Open sheet')}</a>`}</div>`;
  return html`<details class="more" id="usage"><summary>${t('耗材回報文字', 'Usage report text')}</summary>${line(t('門口紙本', 'Door sheet'), u.door)}${line('NaCl', u.nacl, '1540621860')}${line('Isoflurane', u.iso, '1065265371')}</details>`;
}

// ---- 一次補完 ----
export function late(id) {
  const e = S.snap.exps[id]; if (!e) return missing();
  const dead = !!e.died_at, forms = cfg().forms.filter(f => f.kind === 'flow' && !f.hidden), time = (name, l) => html`<div class="field row"><label for="lt-${name}">${l}</label><input id="lt-${name}" type="time" value="${hm(W.eventAt(id, name))}" data-c="lateTime" data-id="${id}" data-name="${name}"></div>`;
  return html`<div class="page formpage"><header class="sub">${back('#/exp/' + id)}<div><h1>${t('一次補完', 'Catch up')}</h1><p class="dim">${title(e)}・${dayLabel(e.date)}・${tempId(id)}</p></div></header>
    <p class="hint">${t('只列常用欄位，不記得的留空就好。填的內容會自動儲存。', 'Common fields only. Leave blanks if unsure. Saves automatically.')}</p>
    <h2 class="fpage">${t('時間', 'Times')}</h2>${time('手術中', t('手術開始', 'Surgery start'))}${!dead && time('休息中', t('手術結束', 'Surgery end'))}
    <button type="button" class="check ${dead ? 'on' : ''}" role="checkbox" aria-checked="${dead ? 'true' : 'false'}" data-a="lateDead" data-id="${id}"><i></i><span>${t('大鼠在過程中死亡', 'The rat died during the experiment')}</span></button>${dead && time('已死亡', t('死亡時間', 'Time of death'))}
    ${forms.map(f => { const q = F.visible(f.form, id).filter(x => x.quick && x.type !== 'note'); return q.length ? html`<h2 class="fpage">${nameOf(f)}</h2>${q.map(x => F.field(f.form, id, x))}` : ''; })}
    <h2 class="fpage">${t('備註', 'Notes')}</h2><div class="field"><textarea id="i-note" aria-label="${t('備註', 'Notes')}" rows="3" data-i="expNote" data-id="${id}">${e.note || ''}</textarea></div>
    <div class="dock"><button class="btn primary big" data-a="closeLate" data-id="${id}">${t('儲存並結案', 'Save and close')}</button></div></div>`;
}

// ---- 檢查清單 ----
export function check() {
  const forms = cfg().forms.filter(f => f.kind === 'check' && !f.hidden), recs = Object.values(S.snap.checks).filter(c => !c.deleted_at).sort((a, b) => (b.started_at || '').localeCompare(a.started_at || ''));
  return html`<div class="page"><header class="sub">${back()}<h1>${t('檢查清單', 'Checklists')}</h1></header><p class="dim">${t('直接打開就能勾，不用開實驗。之後需要時可以掛到某個實驗上。', 'Open and tick. No experiment needed; attach one later if you want.')}</p>
    ${forms.map(f => html`<button class="btn big left" data-a="openList" data-form="${f.form}"><span>${nameOf(f)}</span><span class="dim">${t(`${F.progress(f.form, '').total} 項`, `${F.progress(f.form, '').total} items`)}</span></button>`)}
    ${S.admin.is && html`<button class="btn" data-a="newForm">＋ ${t('新增清單範本', 'New template')}</button>`}
    ${recs.length > 0 && html`<h2>${t('最近的清單', 'Recent')}</h2>${recs.slice(0, 20).map(c => { const d = F.formDef(c.form), p = d ? F.progress(c.form, c.id) : { done: 0, total: 0 }; return html`<div class="lrow"><a href="#/list/${c.form}/${c.id}"><b>${nameOf(d) || c.title}</b><span class="dim">${c.started_at?.slice(5, 16)}${c.for_who && `・${t('幫', 'for')} ${c.for_who}`}・${c.done_at ? t('已完成', 'Done') : `${p.done}/${p.total}`}${c.exp_id && `・${c.exp_id}`}</span></a>${canWrite() && html`<button class="icon" data-a="listMenu" data-id="${c.id}" aria-label="${t('更多', 'More')}">⋯</button>`}</div>`; })}`}</div>`;
}

// ---- 資料庫 ----
export function found() {
  const q = UI.search.trim().toLowerCase().split(/\s+/).filter(Boolean), f = UI.filter;
  return Object.values(S.snap.exps).filter(e => (f === 'deleted' ? e.deleted_at : !e.deleted_at) && (f === 'all' || f === 'deleted' || (f === 'open' ? W.isOpen(e) : f === 'mine' ? e.user === S.user.name : f === 'nofile' ? !e.folder && e.status === '實驗完成' : true)))
    .filter(e => { const s = [e.id, e.user, e.date, e.status, W.EN[e.status], e.outline, e.purpose, e.note, title(e)].join(' ').toLowerCase(); return q.every(x => s.includes(x)); }).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}
export function dbPage() {
  const list = found(), chips = [['all', t('全部', 'All')], ['mine', t('我的', 'Mine')], ['open', t('未完成', 'Open')], ['nofile', t('還沒上傳檔案', 'No files')], ['deleted', t('已刪除', 'Deleted')]];
  const by = {}; W.exps().forEach(e => { const k = title(e); (by[k] = by[k] || {})[e.user] = (by[k][e.user] || 0) + 1; });
  return html`<div class="page wide"><header class="sub">${back()}<h1>${t('實驗紀錄', 'Records')}</h1></header>
    <input id="q" class="search" type="search" placeholder="${t('搜尋編號、負責人、目的、備註', 'Search ID, owner, purpose, notes')}" value="${UI.search}" data-i="search">
    <div class="chips">${chips.map(([k, l]) => html`<button class="chip ${UI.filter === k ? 'on' : ''}" data-a="filter" data-v="${k}">${l}</button>`)}</div>
    <div class="between"><span class="dim">${t(`${list.length} 筆`, `${list.length} records`)}</span><button class="link" data-a="csv">${t('匯出 CSV', 'Export CSV')}</button></div>
    <div class="cards">${list.slice(0, UI.db).map(e => html`<a class="card" href="#/exp/${e.id}"><div class="between">${badge(e.status)}<span class="dim">${dayLabel(e.date)}</span></div><h3>${title(e)}</h3><p class="dim">${who(e.user)} <span class="mono">${tempId(e.id)}</span></p><p class="dim">${e.folder ? t('有檔案', 'Has files') : t('沒有檔案', 'No files')}${W.surgeryTime(e.id) ? `・${t('手術', 'Surgery')} ${duration(...W.surgeryTime(e.id))}` : ''}</p>${e.note && html`<p class="clip">${e.note}</p>`}</a>`)}</div>
    ${!list.length && empty(t('沒有符合的紀錄', 'No matches'), '')}${list.length > UI.db && html`<button class="btn big" data-a="moreDb">${t('顯示更多', 'Show more')}</button>`}
    <details class="more"><summary>${t('各目的的實驗數', 'Counts by purpose')}</summary><dl>${Object.entries(by).sort((a, b) => Object.values(b[1]).reduce((x, y) => x + y) - Object.values(a[1]).reduce((x, y) => x + y)).map(([k, v]) => html`<div><dt>${k}</dt><dd>${Object.entries(v).map(([n, c]) => `${n} ${c}`).join('、')}</dd></div>`)}</dl></details></div>`;
}

// ---- 設定 ----
export function settings() {
  const s = cfg()?.settings || {};
  return html`<div class="page narrow"><header class="sub">${back()}<h1>${t('設定', 'Settings')}</h1></header>
    <p class="meta">${who(S.user.name)} <span class="dim">${role(S.user.role)}</span></p>
    <div class="btns"><button class="btn" data-a="lang">${prefs.lang === 'EN' ? '改用中文' : 'Use English'}</button><button class="btn" data-a="pwd">${t('改密碼', 'Change password')}</button><button class="btn" data-a="logout">${t('登出', 'Sign out')}</button></div>
    ${S.admin.is && html`<h2>${t('改表單', 'Edit forms')}</h2><p class="dim">${t('名稱、項目、選項都在這裡改，不用進試算表。', 'Edit names, items and options here.')}</p>
    <div class="list"><a href="#/edit/exp"><span>${t('實驗大綱與目的', 'Outlines and purposes')}</span><span class="dim">›</span></a>${cfg().forms.map(f => html`<a href="#/edit/${f.form}"><span>${nameOf(f)}</span><span class="dim">${f.hidden && t('已停用', 'Off')} ›</span></a>`)}<button data-a="newForm"><span class="act">＋ ${t('新增清單範本', 'New checklist template')}</span></button></div>
    <h2>${t('手術計時與提醒', 'Surgery timer and reminders')}</h2><form data-s="settings">
      <div class="field row"><label for="s-w">${t('幾分鐘變黃', 'Yellow after')}</label><input id="s-w" name="surgery_warn_min" inputmode="numeric" value="${s.surgery_warn_min || ''}" placeholder="${t('不提醒', 'Off')}"><span class="unit">min</span></div>
      <div class="field row"><label for="s-l">${t('幾分鐘變紅', 'Red after')}</label><input id="s-l" name="surgery_limit_min" inputmode="numeric" value="${s.surgery_limit_min || ''}" placeholder="${t('不提醒', 'Off')}"><span class="unit">min</span></div>
      <div class="field"><label for="s-s">${t('手術中一鍵記時間的步驟（一行一個）', 'One-tap surgery steps (one per line)')}</label><textarea id="s-s" name="step_names" rows="4">${s.step_names || ''}</textarea></div>
      <div class="field"><label for="s-r">${t('每天寄信提醒還沒登完的實驗', 'Daily e-mail about unfinished experiments')}</label><select id="s-r" name="reminder_hour"><option value="">${t('不寄', 'Off')}</option>${Array.from({ length: 24 }, (_, h) => html`<option value="${h}" ${String(s.reminder_hour) === String(h) && 'selected'}>${h}:00</option>`)}</select><p class="hint">${t('只寄給負責人自己，沒有未完成的實驗就不寄。', 'Sent to each owner, only when something is open.')}</p></div>
      <button class="btn primary">${t('儲存', 'Save')}</button></form>
    <h2>${t('會員', 'Members')}</h2>${UI.members ? html`<div class="list">${UI.members.map(m => html`<button data-a="member" data-v="${m.name}"><span>${m.name} <small class="dim">${m.userCode}</small></span><span class="${m.role === '待審核' ? 'act' : 'dim'}">${role(m.role)} ›</span></button>`)}</div>` : html`<button class="btn" data-a="loadMembers">${t('管理會員', 'Manage members')}</button>`}
    ${S.admin.legacyOn && html`<h2>${t('完成切換', 'Finish the switch')}</h2><p>${t('把舊頁面最後的資料補轉過來、停用舊頁面，並把明碼密碼改成加密。舊工作表會原樣保留。', 'Imports the last old entries, turns off the old pages and encrypts passwords. Old sheets stay as they are.')}</p><button class="btn primary" data-a="finish">${t('完成切換', 'Finish switch')}</button>`}`}
    <p class="dim center">E-labnote v3.0・© DanielGuo</p></div>`;
}

// ---- 改表單 ----
const TYPES = { checkbox: ['勾選', 'Checkbox'], number: ['數字', 'Number'], text: ['短文字', 'Text'], note: ['備註', 'Notes'], radio: ['單選', 'Single choice'], multi: ['複選', 'Multiple choice'], date: ['日期', 'Date'], stages: ['時間區段', 'Stages'], formula: ['自動計算', 'Formula'], section: ['小標題', 'Heading'], page: ['分頁', 'Page'] };
const typeName = k => t(...TYPES[k]);
export const fieldName = (def, k) => { const f = def.fields.find(x => x.key === k); return f ? f.col_label || f.label : k; };
export function edit(id) {
  const d = UI.edit; if (!d) return missing();
  const optsOf = (f, i) => html`<div class="opts">${f.options.map((o, j) => html`<div class="opt ${o.hidden ? 'off' : ''}"><input id="o-${i}-${j}" aria-label="${t('選項名稱', 'Option')}" value="${o.label}" data-i="eo" data-n="${i}" data-m="${j}" data-k="label"><button type="button" class="icon" data-a="eoUp" data-n="${i}" data-m="${j}" aria-label="${t('上移', 'Up')}" ${j === 0 && 'disabled'}>↑</button><button type="button" class="icon" data-a="eoHide" data-n="${i}" data-m="${j}">${o.hidden ? t('啟用', 'On') : t('停用', 'Off')}</button></div>`)}<button type="button" class="chip add" data-a="eoAdd" data-n="${i}">＋ ${t('加選項', 'Add option')}</button></div>`;
  return html`<div class="page formpage"><header class="sub">${html`<a class="back" href="#/settings" data-a="goBack" aria-label="${t('返回', 'Back')}">‹</a>`}<h1>${id === 'exp' ? t('大綱與目的', 'Outlines and purposes') : d.form ? t('改表單', 'Edit form') : t('新增清單', 'New checklist')}</h1></header>
    ${id === 'exp' ? html`${d.fields.map((f, i) => html`<h2>${f.key === 'outline' ? t('實驗大綱', 'Outlines') : html`${t('本次目的', 'Purposes')}<small class="dim"> ${f.parentName}</small>`}</h2>${optsOf(f, i)}`)}`
    : html`<div class="field"><label for="e-name">${t('表單名稱', 'Form name')}</label><input id="e-name" value="${d.name}" data-i="ed" data-k="name"></div><div class="field"><label for="e-en">${t('英文名稱（可不填）', 'English name (optional)')}</label><input id="e-en" value="${d.name_en || ''}" data-i="ed" data-k="name_en"></div>
    ${d.fields.map((f, i) => html`<div class="efield ${f.hidden ? 'off' : ''} t-${f.type}"><div class="erow"><input id="e-${i}" aria-label="${t('項目名稱', 'Item name')}" value="${f.label}" data-i="ef" data-n="${i}" data-k="label"><button type="button" class="icon" data-a="efUp" data-n="${i}" aria-label="${t('上移', 'Up')}" ${i === 0 && 'disabled'}>↑</button><button type="button" class="icon" data-a="efDown" data-n="${i}" aria-label="${t('下移', 'Down')}" ${i === d.fields.length - 1 && 'disabled'}>↓</button><button type="button" class="icon" data-a="efOpen" data-n="${i}" aria-expanded="${UI.open === i ? 'true' : 'false'}" aria-label="${t('細項', 'Details')}">⋯</button></div>
      ${UI.open === i ? html`<div class="edetail">${f.key ? html`<p class="dim">${typeName(f.type)}</p>` : html`<div class="field"><label for="et-${i}">${t('類型', 'Type')}</label><select id="et-${i}" data-c="efType" data-n="${i}">${Object.keys(TYPES).filter(k => k !== 'stages' && k !== 'formula').map(k => html`<option value="${k}" ${k === f.type && 'selected'}>${typeName(k)}</option>`)}</select></div>`}
        ${[['label_en', t('英文名稱', 'English')], ...(f.type === 'number' || f.type === 'formula' ? [['unit', t('單位', 'Unit')]] : []), ...(['number', 'text'].includes(f.type) ? [['default', t('預設值', 'Default')]] : []), ...(F.isData(f) ? [['hint', t('說明', 'Hint')]] : []), ...(f.type === 'formula' ? [['formulaText', t('公式', 'Formula')]] : [])].map(([k, l]) => html`<div class="field"><label for="e-${i}-${k}">${l}</label><input id="e-${i}-${k}" value="${f[k] || ''}" data-i="ef" data-n="${i}" data-k="${k}"></div>`)}
        ${f.type === 'formula' && html`<p class="hint">${t('可用欄位：', 'Fields: ')}${d.fields.filter(x => x.type === 'number').map(x => `{${x.col_label || x.label}}`).join(' ')}</p>`}
        ${f.options && optsOf(f, i)}${F.isData(f) && html`<button type="button" class="check ${f.quick ? 'on' : ''}" role="checkbox" aria-checked="${f.quick ? 'true' : 'false'}" data-a="efQuick" data-n="${i}"><i></i><span>${t('補登時也顯示', 'Show when catching up')}</span></button>`}
        <div class="btns"><button type="button" class="btn" data-a="efHide" data-n="${i}">${f.hidden ? t('重新啟用', 'Turn on') : f.key ? t('停用（舊資料保留）', 'Turn off (data kept)') : t('移除', 'Remove')}</button><button type="button" class="btn" data-a="efAdd" data-n="${i}">${t('在下面加一項', 'Add below')}</button></div></div>` : ''}</div>`)}
    <button type="button" class="btn" data-a="efAdd" data-n="${d.fields.length - 1}">＋ ${t('加一項', 'Add item')}</button>
    ${d.form?.startsWith('c_') && html`<button type="button" class="btn" data-a="edHide">${d.hidden ? t('重新啟用這張清單', 'Turn checklist on') : t('停用這張清單', 'Turn checklist off')}</button>`}`}
    <div class="dock"><span class="dim">${UI.dirty ? t('還沒儲存', 'Not saved') : ''}</span><button class="btn primary big" data-a="edSave">${t('儲存', 'Save')}</button></div></div>`;
}
