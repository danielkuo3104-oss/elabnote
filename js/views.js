// 每一頁的畫面
import { html, t, nameOf, today, dayLabel, hm, duration, clock, ms, prefs, fmt } from './core.js';
import { S, STATUS } from './store.js';
import * as F from './forms.js';
import * as W from './flow.js';
import { uploads } from './upload.js';

export const UI = { search: '', filter: 'all', onlyMissing: false, page: 0, fab: false, stats: true, db: 40, edit: null, neu: null, members: null };
const cfg = () => S.snap.config;
const setting = k => cfg()?.settings[k] || '';
const role = r => t(r, { 管理員: 'Admin', 協作會員: 'Collaborator', 訪客: 'Guest', 待審核: 'Pending' }[r]);
export const person = n => S.snap.people.find(p => p.name === n);
const canWrite = () => S.user?.role !== '訪客';
const label = (kind, v) => nameOf(cfg()?.[kind].find(o => o.label === v)) || v || '';
export const title = e => label('purposes', e.purpose) || label('outlines', e.outline) || t('未填目的', 'No purpose');
const badge = s => html`<span class="badge s${STATUS.indexOf(s)}">${W.st(s)}</span>`;
/** 大綱 - 目的，和試算表的寫法一致 */
export const full = e => [label('outlines', e.outline), label('purposes', e.purpose)].filter(Boolean).join(' - ') || t('實驗專案', 'Experiment');
const upTag = e => e.status === '實驗完成' && html`<span class="uptag ${e.folder ? 'yes' : ''}">${e.folder ? t('已上傳', 'Uploaded') : t('待上傳', 'Pending')}</span>`;
const ICON = html`<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.5-4L3 10M3 4v6h6M4 13a8 8 0 0 0 14.5 4L21 14M21 20v-6h-6"/></svg>`;
const X = (href, a) => html`<a class="x" href="${href}" ${a && html`data-a="${a}"`} aria-label="${t('關閉', 'Close')}">✕</a>`;
const fhead = (h, sub, href, a, extra) => html`<header class="fhead"><div><h1>${h}</h1>${sub && html`<p>${sub}</p>`}</div>${extra}${X(href, a)}</header>`;
const divider = x => html`<h2 class="divider"><span>${x}</span></h2>`;
const langBtn = () => html`<button class="langbtn" data-a="lang" aria-label="${prefs.lang === 'EN' ? '切換成中文' : 'Switch to English'}">${prefs.lang === 'EN' ? 'EN' : 'ZH'}</button>`;
/** 頂部：首頁是標題列，其他頁有「返回主頁」 */
export function header(page) {
  const names = { db: t('實驗紀錄資料庫', 'Record database'), check: t('檢查清單', 'Checklists'), settings: t('個人資訊與設定', 'Profile and settings') }, sub = names[page];
  return html`<div class="brand"><h1>${sub || t('智慧實驗日誌', 'Smart E-labnote')}</h1>${!sub && html`<small>E-LABNOTE</small>`}</div>
    <div class="hright"><div class="hbtns">${sub ? html`${langBtn()}<a class="backbtn" href="#/">${t('返回主頁', 'Home')}</a>` : html`<a class="who big" style="--c:${color(S.user.name)}" href="#/settings">${S.user.name}</a>${langBtn()}<button class="refresh" data-a="refresh">${ICON}${t('更新', 'Refresh')}</button>`}</div><div id="sync">${syncPill()}</div></div>`;
}
const color = n => (/^#[0-9a-f]{3,8}$/i.test(person(n)?.color || '') ? person(n).color : '#f1f5f9');
const who = n => html`<span class="who" style="--c:${color(n)}">${n}</span>`;
const tempId = id => id.startsWith('NEW-') ? t('等待編號', 'ID pending') : id;
const stepBtn = (e, s, main) => html`<button class="btn ${main ? 'primary' : ''} ${s.danger ? 'danger' : ''}" data-a="step" data-id="${e.id}" data-to="${s.to || ''}" data-form="${s.form || ''}" data-end="${s.end || ''}" data-keep="${s.keep || ''}" data-extend="${s.extend || ''}" data-confirm="${s.confirm || ''}">${s.label}</button>`;
const empty = (a, b) => html`<div class="empty"><b>${a}</b>${b && html`<p>${b}</p>`}</div>`;

export function syncPill() {
  const n = S.queue.length + uploads.list.filter(f => f.status === 'wait').length, bad = S.failed.length + S.conflicts.length + uploads.list.filter(f => f.status === 'stop').length;
  const [c, x] = bad ? ['bad', t(`${bad} 項要處理`, `${bad} to review`)] : S.needLogin ? ['bad', t('請重新登入', 'Sign in again')]
    : !navigator.onLine || S.net === 'offline' ? ['wait', n ? t(`離線，${n} 項待上傳`, `Offline, ${n} waiting`) : t('離線', 'Offline')]
    : S.net === 'retry' ? ['wait', n ? t(`${n} 項待上傳，重試中`, `${n} waiting, retrying`) : t('連線不穩，重試中', 'Reconnecting')]
    : n ? ['wait', t(`上傳中 ${n} 項`, `Uploading ${n}`)] : ['ok', `${t('已同步', 'Synced')}${S.snap.syncedAt ? ' ' + fmt(S.snap.syncedAt).slice(0, 16) : ''}`];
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
  return html`<div class="auth"><div class="authlang">${langBtn()}</div><h1>${t('智慧實驗日誌 E-labnote', 'Smart E-labnote')}</h1>
  <div class="authtabs"><button class="${reg ? '' : 'on'}" ${reg && 'data-a="authMode"'}>${t('登入', 'Login')}</button><button class="${reg ? 'on' : ''}" ${!reg && 'data-a="authMode"'}>${t('註冊', 'Register')}</button></div>
  <form data-s="${reg ? 'register' : 'login'}">${S.needLogin && !reg && html`<p class="note">${t('登入已到期。已填的內容都還在，登入後會繼續上傳。', 'Session expired. Your entries are safe and will upload after you sign in.')}</p>`}
    <label>${t('會員名稱', 'Member name')}<input id="l-name" name="name" autocomplete="username" autocapitalize="none" value="${reg ? '' : S.user?.name || name}" required></label>
    ${reg && html`<label>${t('自訂識別簡碼（限 3 碼英數字）', 'User code (3 letters or numbers)')}<input name="userCode" maxlength="3" pattern="[A-Za-z0-9]{3}" autocapitalize="characters" placeholder="${t('例如：ABC', 'e.g. ABC')}" required></label><label>${t('電子信箱', 'Email')}<input name="email" type="email" required></label>`}
    <label>${t('識別密碼', 'Password')}<input id="l-pwd" name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" ${reg && html`minlength="6"`} required></label>
    <p class="err" id="authErr" role="alert"></p><button class="btn blue primary wide">${reg ? t('註冊新帳號', 'Register account') : t('登入', 'Login')}</button></form>
    <p class="hint center">${reg ? t('註冊後由管理員核准即可登入', 'An admin approves new accounts') : t('登入一次，60 天內不用再登入', 'Stay signed in for 60 days')}</p>${copyright}</div>`;
}
const copyright = html`<p class="copyright">© DanielGuo. All Rights Reserved. v3.1</p>`;

// ---- 首頁 ----
const activeCard = e => { const [a, b] = W.nextSteps(e); return html`<article class="active"><a href="#/exp/${e.id}"><div class="between">${badge(e.status)}<span class="code">${tempId(e.id)}</span></div><h3>${full(e)}</h3><div class="between meta"><span>${t('負責人', 'Owner')}：${who(e.user)}</span><span>${t('日期', 'Date')}：${e.date}</span></div></a>${canWrite() && html`<div class="btns">${stepBtn(e, a, 1)}${b && stepBtn(e, b)}</div>`}</article>`; };
/** 歷史時間軸，首頁和資料庫共用 */
export const timeline = (list, bar) => html`<div class="timeline">${list.map(e => { const p = bar && phases(e.id); return html`<a class="titem s${STATUS.indexOf(e.status)}" href="#/exp/${e.id}"><i></i><div class="tcard ${e.date === today() ? 'today' : ''}"><div class="between"><span class="tdate"><b>${e.date}</b>${who(e.user)}${p && html`<small>${t('總耗時', 'Total')} ${duration(p.from, p.to)}</small>`}</span><span class="tstat">${badge(e.status)}${upTag(e)}</span></div><h3>${full(e)}</h3>${p && html`<div class="pbar">${p.parts.map(x => html`<u class="s${STATUS.indexOf(x.name)}" style="flex:${x.min * 1000}"></u>`)}</div>`}<p class="tid">${t('編號', 'ID')}: ${tempId(e.id)}</p>${bar && e.note && html`<p class="clip">${e.note}</p>`}</div></a>`; })}</div>`;
/** 從開始準備到最後一個時間點，各階段花了多久 */
function phases(id) {
  const l = W.eventsOf(id).filter(x => x.at?.length >= 16 && STATUS.includes(x.name) && x.name !== '已預約'), a = l[0], z = l[l.length - 1];
  if (!a || a === z || ms(z.at) - ms(a.at) > 864e5) return null;
  return { from: a.at, to: z.at, parts: l.slice(0, -1).map((x, i) => ({ name: x.name, min: Math.max(0, (ms(l[i + 1].at) - ms(x.at)) / 6e4) })).filter(x => x.min > 0) };
}
export function home() {
  const all = W.exps().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), mine = e => e.user === S.user.name, day = today();
  const late = all.filter(e => W.isLate(e)), act = all.filter(e => W.isOpen(e) && e.date === day).sort((a, b) => mine(b) - mine(a)), next = all.filter(e => W.isOpen(e) && e.date > day);
  const hist = [...next.slice(0, 3).reverse(), ...all.filter(e => e.date === day), ...all.filter(e => e.date < day).reverse().slice(0, 4)], ro = !canWrite();
  return html`<div class="page">
    <section class="panel"><h2 class="cap"><i class="pulse"></i>${t('今日進行中項目 / ACTIVE EXPERIMENTS', 'ACTIVE EXPERIMENTS TODAY')}</h2>
      ${act.length ? act.map(activeCard) : html`<p class="none">${t('目前無進行中實驗', 'No active experiments')}</p>`}
      <hr><h2 class="cap">${t('未來排程（最靠近兩筆）', 'UPCOMING (NEXT 2)')}</h2>
      ${next.length ? next.slice(0, 2).map(e => html`<a class="sched" href="#/exp/${e.id}"><b>${e.date.slice(5)}</b><span>${full(e)}</span>${who(e.user)}</a>`) : html`<p class="none">${t('無未來預約排程', 'No upcoming schedule')}</p>`}</section>
    <div class="actions"><button class="btn green" data-a="goToday" ${ro && 'disabled'}>${t('今日實驗登錄', 'Today')}</button><button class="btn blue" data-a="goTomorrow" ${ro && 'disabled'}>${t('明日準備', 'Tomorrow prep')}</button><button class="btn" data-a="reserve" ${ro && 'disabled'}>${t('實驗預約', 'Reserve')}</button><button class="btn amber" data-a="makeup" ${ro && 'disabled'}>${t('實驗補登', 'Catch up')}${late.length > 0 && html`<em>${late.length}</em>`}</button><a class="btn span" href="#/check">${t('檢查清單', 'Checklists')}<small>${t('不用開實驗', 'no experiment needed')}</small></a></div>
    ${divider(t('實驗歷史紀錄 / HISTORY LOG', 'HISTORY LOG'))}
    <section class="panel"><h2 class="cap">${t('最近歷史紀錄', 'RECENT LOGS')}</h2>${hist.length ? timeline(hist) : html`<p class="none">${t('無歷史實驗紀錄', 'No records')}</p>`}<a class="btn blue wide" href="#/db">${t('前往資料庫 / Go to Database', 'Go to Database')}</a></section>
    ${S.admin.legacyOn && html`<a class="note link" href="#/settings">${t('新頁面都確認沒問題後，到設定按「完成切換」', 'When everything looks right, finish the switch in Settings')}</a>`}
    ${copyright}</div>
    ${UI.fab && html`<div class="fabmenu" data-a="fab"><a href="#/db">${t('前往資料庫', 'Database')}</a><a href="#/check">${t('檢查清單', 'Checklists')}</a><a href="#/settings">${t('個人資訊與設定', 'Profile and settings')}</a><button class="red" data-a="logout">${t('登出系統', 'Logout')}</button></div>`}
    <button class="fab ${UI.fab ? 'on' : ''}" data-a="fab" aria-expanded="${UI.fab ? 'true' : 'false'}" aria-label="${t('選單', 'Menu')}">+</button>`;
}

// ---- 開新實驗 ----
export function neu() {
  const n = UI.neu, c = cfg(), purposes = c.purposes.filter(p => !p.hidden && (!p.parent || p.parent === n.outline)), us = F.formDef('basic')?.fields.filter(f => /^us_/.test(f.key) && f.type === 'number' && !f.hidden) || [];
  const days = [[today(), t('今天', 'Today')], [today(1), t('明天', 'Tomorrow')]];
  const other = (l, v) => v && !l.some(o => o.label === v), action = n.date > today() ? t('預約', 'Reserve') : n.date < today() ? t('建立並補登', 'Create and catch up') : t('建立，開始準備', 'Create and prepare');
  return html`<div class="fpanel">${fhead(n.date < today() ? t('實驗補登', 'Catch up') : n.date > today() ? t('實驗預約', 'Reserve') : t('今日實驗', 'Experiment today'), '', '#/')}<div class="fbody"><nav class="side"><button class="on">${t('實驗基本資訊', 'Basic info')}</button></nav><div class="fcontent"><h2 class="ptitle">${t('實驗基本資訊', 'Basic info')}</h2>
    <div class="field"><label for="n-date">${t('日期 / Date', 'Date')}</label><div class="chips">${days.map(([d, l]) => html`<button class="chip ${n.date === d ? 'on' : ''}" data-a="neu" data-k="date" data-v="${d}">${l}</button>`)}</div><input id="n-date" type="date" value="${n.date}" data-c="neu" data-k="date"></div>
    <div class="field"><label for="n-out">${t('實驗大綱 / Experiment Outline', 'Experiment outline')}</label><select id="n-out" data-c="neu" data-k="outline"><option value="">${t('請選擇實驗大綱…', 'Choose…')}</option>${c.outlines.filter(o => !o.hidden).map(o => html`<option value="${o.label}" ${o.label === n.outline && 'selected'}>${nameOf(o)}</option>`)}${other(c.outlines, n.outline) && html`<option selected>${n.outline}</option>`}<option value="__other">＋ ${t('其他', 'Other')}…</option></select></div>
    <div class="field"><div class="flabel">${t('本次目的 / Purpose', 'Purpose')}</div>${purposes.map(o => html`<button class="opt1 ${n.purpose === o.label ? 'on' : ''}" role="radio" aria-checked="${n.purpose === o.label ? 'true' : 'false'}" data-a="neu" data-k="purpose" data-v="${o.label}"><i></i><span>${nameOf(o)}</span></button>`)}${other(purposes, n.purpose) && html`<button class="opt1 on"><i></i><span>${n.purpose}</span></button>`}<button class="opt1 add" data-a="neuOther" data-k="purpose">＋ ${t('其他', 'Other')}</button></div>
    <div class="field"><label for="n-note">${t('備註 / Notes', 'Notes')}</label><textarea id="n-note" rows="2" placeholder="${t('請輸入備註…', 'Notes…')}" data-i="neuNote">${n.note}</textarea></div>
    <div class="field"><label for="n-user">${t('負責人 / Person in Charge', 'Person in charge')}</label><select id="n-user" data-c="neu" data-k="user">${S.snap.people.filter(p => p.role !== '訪客').map(p => html`<option ${p.name === n.user && 'selected'}>${p.name}</option>`)}</select></div>
    ${us.length > 0 && html`<details class="more" ${n.open && 'open'}><summary>${t('超音波參數', 'Ultrasound settings')}</summary><p class="hint">${n.from ? t(`沿用 ${n.from}`, `Copied from ${n.from}`) : t('目前是預設值', 'Default values')}</p><button type="button" class="opt1 sq ${n.no_us ? 'on' : ''}" role="checkbox" aria-checked="${n.no_us ? 'true' : 'false'}" data-a="neuNoUs"><i></i><span>${t('不使用超音波', 'No ultrasound')}</span></button>
      ${!n.no_us && us.map(f => html`<div class="field"><label for="n-${f.key}">${nameOf(f)}${f.unit && ` (${f.unit})`}</label><input id="n-${f.key}" inputmode="decimal" value="${n.us[f.key] || ''}" data-i="neuUs" data-k="${f.key}"></div>`)}</details>`}</div></div>
    <footer class="ffoot"><span></span><button class="btn primary" data-a="create">${action}</button></footer></div>`;
}

// ---- 單一實驗 ----
export function exp(id) {
  const e = S.snap.exps[id]; if (!e) return missing();
  const ro = !canWrite() || e.deleted_at, steps = W.nextSteps(e), ev = W.eventsOf(id), dur = W.surgeryTime(id), late = W.isLate(e);
  const kids = W.exps().filter(x => x.extended_from === id);
  const row = (k, v, c) => html`<div class="${c || ''}"><dt>${k}</dt><dd>${v}</dd></div>`;
  return html`<div class="fpanel">${fhead(t('實驗詳細資訊', 'Experiment details'), '', '#/', 'goBack')}<div class="fcontent solo">
    ${e.deleted_at && html`<div class="note"><b>${t('這筆已刪除', 'Deleted')}</b> <button class="btn" data-a="restore" data-id="${id}">${t('復原', 'Restore')}</button></div>`}
    <dl class="detail">${row(t('實驗編號', 'ID'), html`<span class="mono blue">${tempId(id)}</span>`)}${row(t('當前狀態', 'Status'), badge(e.status))}${row(t('大綱與目的', 'Outline and purpose'), full(e))}${row(t('負責人', 'Owner'), who(e.user))}${row(t('實驗日期', 'Date'), e.date)}${dur && row(t('手術用時', 'Surgery time'), duration(...dur), 'red')}</dl>
    ${!ro && steps.length > 0 && html`<section class="next">${late && html`<a class="btn amber wide" href="#/late/${id}">${t('一次補完這筆', 'Catch up on one page')}</a>`}${stepBtn(e, steps[0], !late)}<div class="btns">${steps.slice(1).map(s => stepBtn(e, s))}</div>
      ${e.status === '手術中' && html`<div class="flabel">${t('一鍵記時間', 'Log a step')}</div><div class="chips">${setting('step_names').split('\n').filter(Boolean).map(n => html`<button class="chip" data-a="mark" data-id="${id}" data-v="${n.trim()}">${n.trim()}</button>`)}<button class="chip add" data-a="mark" data-id="${id}" data-v="">＋ ${t('其他', 'Other')}</button></div>`}</section>`}
    <h2 class="sec">${t('狀態歷程時間', 'Status times')}</h2>
    <div class="vlog">${ev.map(x => html`<button class="s${STATUS.indexOf(x.name)}" data-a="editEvent" data-id="${id}" data-ev="${x.id}" ${ro && 'disabled'}><i></i><span>${W.st(x.name)}${x.kind === '補登' && html` <small class="tagx">${t('補登', 'Late entry')}</small>`}${x.note && html` <small class="dim">${x.note}</small>`}</span><span class="mono">${x.at ? (x.at.slice(0, 10) === e.date ? x.at.slice(11, 19) : x.at.slice(5, 16)) : t('未記時間', 'No time')}</span></button>`)}</div>${!ro && html`<button class="link" data-a="editEvent" data-id="${id}" data-ev="">＋ ${t('補一個時間', 'Add a time')}</button>`}
    <h2 class="sec">${t('各階段表單', 'Forms')}</h2><div class="list">${cfg().forms.filter(f => !f.hidden && (f.kind === 'flow' || f.form === 'cleanup' || f.form === W.prepForm(e) || S.snap.data[f.form]?.[id])).map(f => { const p = F.progress(f.form, id), has = F.rowOf(f.form, id); return html`<a href="#/form/${f.form}/${id}"><span>${nameOf(f)}</span><span class="dim">${has ? (f.kind === 'check' ? `${p.done}/${p.total}` : p.done ? t(`已填 ${p.done} 項`, `${p.done} filled`) : '—') : t('未填', 'Empty')} ›</span></a>`; })}</div>
    ${summary(id)}
    <h2 class="sec">${t('備註與基本資料', 'Notes and basic info')}</h2>${info(e, ro)}
    ${e.extended_from && html`<p>${t('延伸自', 'Continues')} <a href="#/exp/${e.extended_from}">${e.extended_from}</a></p>`}${kids.map(k => html`<p>${t('延伸實驗', 'Extended by')} <a href="#/exp/${k.id}">${k.id}</a></p>`)}
    <h2 class="sec">${t('檔案上傳', 'Files')}</h2>${filesBox(e, ro)}
    ${!ro && html`<div class="btns even"><button class="btn blue" data-a="fixStatus" data-id="${id}">${t('更正狀態', 'Correct status')}</button><button class="btn" data-a="copyExp" data-id="${id}">${t('照這筆再開', 'Duplicate')}</button>${W.isOpen(e) && html`<button class="btn danger" data-a="cancel" data-id="${id}">${t('取消實驗', 'Cancel experiment')}</button>`}<button class="btn danger" data-a="del" data-id="${id}">${t('刪除', 'Delete')}</button></div>`}</div></div>`;
}
const missing = () => html`<div class="page">${empty(t('找不到這筆資料', 'Not found'), t('可能已被移除，或還沒同步下來。', 'It may have been removed or not synced yet.'))}<a class="btn" href="#/">${t('回首頁', 'Home')}</a></div>`;
function summary(id) {
  const rows = [];
  cfg().forms.filter(f => f.kind === 'flow').forEach(f => { if (F.rowOf(f.form, id)) F.visible(f.form, id).filter(F.isData).forEach(x => { const v = F.pretty(f.form, id, x); if (v && x.key !== 'after_state') rows.push([t(x.col_label || x.label, x.label_en), x.type === 'checkbox' ? '✓' : v, x]); }); });
  const s = F.parseStages(F.rowOf('signal', id)?.stages);
  return rows.length ? html`<h2 class="sec">${t('填寫數據明細', 'Recorded data')}</h2><div class="filled"><dl class="detail">${rows.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>${F.stageBar(s)}</div>` : '';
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
/** 依「分頁」切開，左邊書籤切換 */
export function pagesOf(formId, id) {
  const out = []; F.visible(formId, id).forEach(f => { if (f.type === 'page' || !out.length) out.push({ name: f.type === 'page' ? nameOf(f) : nameOf(F.formDef(formId)), fs: [] }); if (f.type !== 'page') out[out.length - 1].fs.push(f); });
  return out.length ? out : [{ name: nameOf(F.formDef(formId)), fs: [] }];
}
const unchecked = (fs, row) => { fs = fs.filter(f => !F.isData(f) || !row[f.key]); return fs.filter((f, i) => F.isData(f) || (fs[i + 1] && F.isData(fs[i + 1]))); };
export function form(formId, id) {
  const def = F.formDef(formId), chk = id.startsWith('CHK-'), e = S.snap.exps[id]; if (!def || (!chk && !e)) return missing();
  const ro = !canWrite() || (e && e.deleted_at), c = S.snap.checks[id] || {}, isList = def.kind === 'check', p = F.progress(formId, id), row = F.rowOf(formId, id) || {};
  const pages = pagesOf(formId, id), at = Math.min(UI.page, pages.length - 1), last = at === pages.length - 1, step = e && W.doneStep(e, formId), left = pg => pg.fs.filter(f => F.isData(f) && !['formula', 'note'].includes(f.type) && !f.hidden && !row[f.key]).length;
  const fs = isList && UI.onlyMissing ? unchecked(pages[at].fs, row) : pages[at].fs;
  return html`<div class="fpanel">${fhead(nameOf(def), chk ? t('獨立清單，不會建立實驗', 'Standalone, no experiment created') : `${tempId(id)}・${title(e)}`, chk ? '#/check' : '#/exp/' + id, '', isList && html`<b class="count">${p.done}/${p.total}</b>`)}
    <div class="fbody"><nav class="side">${pages.map((x, i) => html`<button class="${i === at ? 'on' : ''}" data-a="toPage" data-n="${i}" aria-current="${i === at ? 'page' : 'false'}">${x.name}${isList && html`<small>${left(x) ? t(`剩 ${left(x)}`, `${left(x)} left`) : '✓'}</small>`}</button>`)}</nav>
    <div class="fcontent"><h2 class="ptitle">${pages[at].name}</h2>
    ${isList && html`<button class="chip mini ${UI.onlyMissing ? 'on' : ''}" data-a="onlyMissing" aria-pressed="${UI.onlyMissing ? 'true' : 'false'}">${t('只看未勾', 'Unchecked only')}</button>`}
    ${chk && at === 0 && html`<details class="more" ${(c.for_who || c.note) && 'open'}><summary>${t('幫誰準備、檢查者、備註', 'For whom, checker, notes')}</summary><div class="field"><label for="c-for">${t('幫誰準備', 'Prepared for')}</label><input id="c-for" list="people" value="${c.for_who || ''}" data-i="chk" data-k="for_who" data-id="${id}" ${ro && 'disabled'}><datalist id="people">${S.snap.people.map(x => html`<option value="${x.name}">`)}</datalist></div><div class="field"><label for="c-by">${t('檢查者', 'Checked by')}</label><input id="c-by" list="people" value="${c.checker ?? S.user.name}" data-i="chk" data-k="checker" data-id="${id}" ${ro && 'disabled'}></div><div class="field"><label for="c-note">${t('備註', 'Notes')}</label><textarea id="c-note" rows="2" data-i="chk" data-k="note" data-id="${id}" ${ro && 'disabled'}>${c.note || ''}</textarea></div></details>`}
    ${formId === 'sacrifice' && at === 0 && e?.died_at && html`<div class="note"><b>${t('大鼠已死亡', 'Rat is deceased')}</b><p>${t('犧牲方式可以不填，只記要保存的組織就好。', 'Sacrifice method is optional.')}</p></div>`}
    ${formId === 'cleanup' && last && !chk && usage(id)}
    ${fs.map(f => F.field(formId, id, f, ro))}
    ${isList && UI.onlyMissing && !fs.some(F.isData) && empty(t('這頁都勾完了', 'All done here'), '')}
    ${S.admin.is && last && html`<p class="center"><a class="link" href="#/edit/${formId}">${t('修改這張表單的項目', 'Edit this form')}</a></p>`}</div></div>
    <footer class="ffoot">${at > 0 ? html`<button class="btn" data-a="toPage" data-n="${at - 1}">${t('上一頁', 'Previous')}</button>` : html`<span class="dim" id="saved">${!ro && t('自動儲存', 'Autosave')}</span>`}${last ? !ro && html`<button class="btn primary" data-a="formDone" data-form="${formId}" data-id="${id}">${step ? step.label : t('完成', 'Done')}</button>` : html`<button class="btn primary" data-a="toPage" data-n="${at + 1}">${t('下一頁', 'Next')}</button>`}</footer></div>`;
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
  const dead = !!e.died_at, forms = cfg().forms.filter(f => f.kind === 'flow' && !f.hidden), time = (name, l) => html`<div class="field"><label for="lt-${name}">${l}</label><input id="lt-${name}" type="time" value="${hm(W.eventAt(id, name))}" data-c="lateTime" data-id="${id}" data-name="${name}"></div>`;
  return html`<div class="fpanel">${fhead(t('實驗補登', 'Catch up'), `${tempId(id)}・${title(e)}・${dayLabel(e.date)}`, '#/exp/' + id)}<div class="fcontent solo">
    <p class="hint">${t('只列常用欄位，不記得的留空就好。填的內容會自動儲存。', 'Common fields only. Leave blanks if unsure. Saves automatically.')}</p>
    <h2 class="ptitle">${t('時間', 'Times')}</h2>${time('手術中', t('手術開始', 'Surgery start'))}${!dead && time('休息中', t('手術結束', 'Surgery end'))}
    <button type="button" class="opt1 sq ${dead ? 'on' : ''}" role="checkbox" aria-checked="${dead ? 'true' : 'false'}" data-a="lateDead" data-id="${id}"><i></i><span>${t('大鼠在過程中死亡', 'The rat died during the experiment')}</span></button>${dead && time('已死亡', t('死亡時間', 'Time of death'))}
    ${forms.map(f => { const q = F.visible(f.form, id).filter(x => x.quick && x.type !== 'note'); return q.length ? html`<h2 class="ptitle">${nameOf(f)}</h2>${q.map(x => F.field(f.form, id, x))}` : ''; })}
    <h2 class="ptitle">${t('備註', 'Notes')}</h2><div class="field"><textarea id="i-note" aria-label="${t('備註', 'Notes')}" rows="3" data-i="expNote" data-id="${id}">${e.note || ''}</textarea></div>
    </div><footer class="ffoot"><span class="dim" id="saved">${t('自動儲存', 'Autosave')}</span><button class="btn primary" data-a="closeLate" data-id="${id}">${t('儲存並結案', 'Save and close')}</button></footer></div>`;
}

// ---- 檢查清單 ----
export function check() {
  const forms = cfg().forms.filter(f => f.kind === 'check' && !f.hidden), recs = Object.values(S.snap.checks).filter(c => !c.deleted_at).sort((a, b) => (b.started_at || '').localeCompare(a.started_at || ''));
  return html`<div class="page"><p class="dim">${t('直接打開就能勾，不用開實驗。之後需要時可以掛到某個實驗上。', 'Open and tick. No experiment needed; attach one later if you want.')}</p>
    ${forms.map(f => html`<button class="btn left" data-a="openList" data-form="${f.form}"><span>${nameOf(f)}</span><span class="dim">${t(`${F.progress(f.form, '').total} 項`, `${F.progress(f.form, '').total} items`)}</span></button>`)}
    ${S.admin.is && html`<button class="btn" data-a="newForm">＋ ${t('新增清單範本', 'New template')}</button>`}
    ${recs.length > 0 && html`${divider(t('最近的清單', 'Recent'))}<section class="panel rows">${recs.slice(0, 20).map(c => { const d = F.formDef(c.form), p = d ? F.progress(c.form, c.id) : { done: 0, total: 0 }; return html`<div class="lrow"><a href="#/list/${c.form}/${c.id}"><b>${nameOf(d) || c.title}</b><span class="dim">${c.started_at?.slice(5, 16)}${c.for_who && `・${t('幫', 'for')} ${c.for_who}`}・${c.done_at ? t('已完成', 'Done') : `${p.done}/${p.total}`}${c.exp_id && `・${c.exp_id}`}</span></a>${canWrite() && html`<button class="icon" data-a="listMenu" data-id="${c.id}" aria-label="${t('更多', 'More')}">⋯</button>`}</div>`; })}</section>`}</div>`;
}

// ---- 資料庫 ----
export function found() {
  const q = UI.search.trim().toLowerCase().split(/\s+/).filter(Boolean), f = UI.filter;
  return Object.values(S.snap.exps).filter(e => (f === 'deleted' ? e.deleted_at : !e.deleted_at) && (f === 'all' || f === 'deleted' || (f === 'open' ? W.isOpen(e) : f === 'mine' ? e.user === S.user.name : f === 'nofile' ? !e.folder && e.status === '實驗完成' : true)))
    .filter(e => { const s = [e.id, e.user, e.date, e.status, W.EN[e.status], e.outline, e.purpose, e.note, title(e)].join(' ').toLowerCase(); return q.every(x => s.includes(x)); }).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}
export function dbPage() {
  const list = found(), all = W.exps(), chips = [['all', t('全部', 'All')], ['open', t('未完成', 'Open')], ['nofile', t('待上傳', 'No files')], ['deleted', t('已刪除', 'Deleted')]], people = S.snap.people.filter(p => all.some(e => e.user === p.name));
  const by = {}; all.forEach(e => { const k = full(e); (by[k] = by[k] || { n: 0, q: e.purpose || e.outline }).n++; });
  return html`<div class="page wide">
    <section class="panel"><button class="cap toggle" data-a="stats" aria-expanded="${UI.stats ? 'true' : 'false'}">${t('會員專案與題目個案統計', 'MEMBERS AND TOPICS')}<span>${UI.stats ? '▼' : '◀'}</span></button>
      ${UI.stats && html`<p class="hint">${t('人員執行專案（點擊搜尋）', 'By member (tap to search)')}</p><div class="chips">${people.map(p => html`<button class="stat" data-a="find" data-v="${p.name}">${who(p.name)}<b>${t(`${all.filter(e => e.user === p.name).length} 件`, all.filter(e => e.user === p.name).length)}</b></button>`)}</div>
      <p class="hint">${t('實驗題目個案累積（點擊搜尋）', 'By topic (tap to search)')}</p>${Object.entries(by).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => html`<button class="stat row" data-a="find" data-v="${v.q}"><span>${k}</span><b>${t(`${v.n} 個案`, v.n)}</b></button>`)}`}</section>
    <input id="q" class="search" type="search" placeholder="${t('搜尋負責人、大綱、狀態、編號、備註…', 'Search owner, outline, status, ID, notes…')}" value="${UI.search}" data-i="search">
    <div class="chips small">${chips.map(([k, l]) => html`<button class="chip ${UI.filter === k ? 'on' : ''}" data-a="filter" data-v="${k}">${l}</button>`)}${UI.search && html`<button class="chip add" data-a="find" data-v="">${t('清除搜尋', 'Clear search')}</button>`}</div>
    <div class="between"><span class="dim">${t(`${list.length} 筆`, `${list.length} records`)}</span><button class="link" data-a="csv">${t('匯出 CSV', 'Export CSV')}</button></div>
    ${list.length ? timeline(list.slice(0, UI.db), true) : empty(t('沒有符合的紀錄', 'No matches'), '')}${list.length > UI.db && html`<button class="btn wide" data-a="moreDb">${t('顯示更多', 'Show more')}</button>`}</div>`;
}

// ---- 設定 ----
export function settings() {
  const s = cfg()?.settings || {};
  return html`<div class="page">
    <p class="meta">${who(S.user.name)} <span class="dim">${role(S.user.role)}</span></p>
    <div class="btns"><button class="btn" data-a="pwd">${t('改密碼', 'Change password')}</button><button class="btn" data-a="logout">${t('登出', 'Sign out')}</button></div>
    ${S.admin.is && html`${divider(t('改表單', 'Edit forms'))}<p class="dim">${t('名稱、項目、選項都在這裡改，不用進試算表。', 'Edit names, items and options here.')}</p>
    <div class="list"><a href="#/edit/exp"><span>${t('實驗大綱與目的', 'Outlines and purposes')}</span><span class="dim">›</span></a>${cfg().forms.map(f => html`<a href="#/edit/${f.form}"><span>${nameOf(f)}</span><span class="dim">${f.hidden && t('已停用', 'Off')} ›</span></a>`)}<button data-a="newForm"><span class="act">＋ ${t('新增清單範本', 'New checklist template')}</span></button></div>
    ${divider(t('手術計時與提醒', 'Surgery timer and reminders'))}<form data-s="settings">
      <div class="field row"><label for="s-w">${t('幾分鐘變黃', 'Yellow after')}</label><input id="s-w" name="surgery_warn_min" inputmode="numeric" value="${s.surgery_warn_min || ''}" placeholder="${t('不提醒', 'Off')}"><span class="unit">min</span></div>
      <div class="field row"><label for="s-l">${t('幾分鐘變紅', 'Red after')}</label><input id="s-l" name="surgery_limit_min" inputmode="numeric" value="${s.surgery_limit_min || ''}" placeholder="${t('不提醒', 'Off')}"><span class="unit">min</span></div>
      <div class="field"><label for="s-s">${t('手術中一鍵記時間的步驟（一行一個）', 'One-tap surgery steps (one per line)')}</label><textarea id="s-s" name="step_names" rows="4">${s.step_names || ''}</textarea></div>
      <div class="field"><label for="s-r">${t('每天寄信提醒還沒登完的實驗', 'Daily e-mail about unfinished experiments')}</label><select id="s-r" name="reminder_hour"><option value="">${t('不寄', 'Off')}</option>${Array.from({ length: 24 }, (_, h) => html`<option value="${h}" ${String(s.reminder_hour) === String(h) && 'selected'}>${h}:00</option>`)}</select><p class="hint">${t('只寄給負責人自己，沒有未完成的實驗就不寄。', 'Sent to each owner, only when something is open.')}</p></div>
      <button class="btn primary">${t('儲存', 'Save')}</button></form>
    ${divider(t('會員', 'Members'))}${UI.members ? html`<div class="list">${UI.members.map(m => html`<button data-a="member" data-v="${m.name}"><span>${m.name} <small class="dim">${m.userCode}</small></span><span class="${m.role === '待審核' ? 'act' : 'dim'}">${role(m.role)} ›</span></button>`)}</div>` : html`<button class="btn" data-a="loadMembers">${t('管理會員', 'Manage members')}</button>`}
    ${S.admin.legacyOn && html`${divider(t('完成切換', 'Finish the switch'))}<p>${t('把舊頁面最後的資料補轉過來、停用舊頁面，並把明碼密碼改成加密。舊工作表會原樣保留。', 'Imports the last old entries, turns off the old pages and encrypts passwords. Old sheets stay as they are.')}</p><button class="btn primary" data-a="finish">${t('完成切換', 'Finish switch')}</button>`}`}
    ${copyright}</div>`;
}

// ---- 改表單 ----
const TYPES = { checkbox: ['勾選', 'Checkbox'], number: ['數字', 'Number'], text: ['短文字', 'Text'], note: ['備註', 'Notes'], radio: ['單選', 'Single choice'], multi: ['複選', 'Multiple choice'], date: ['日期', 'Date'], stages: ['時間區段', 'Stages'], formula: ['自動計算', 'Formula'], section: ['小標題', 'Heading'], page: ['分頁', 'Page'] };
const typeName = k => t(...TYPES[k]);
export const fieldName = (def, k) => { const f = def.fields.find(x => x.key === k); return f ? f.col_label || f.label : k; };
export function edit(id) {
  const d = UI.edit; if (!d) return missing();
  const optsOf = (f, i) => html`<div class="opts">${f.options.map((o, j) => html`<div class="opt ${o.hidden ? 'off' : ''}"><input id="o-${i}-${j}" aria-label="${t('選項名稱', 'Option')}" value="${o.label}" data-i="eo" data-n="${i}" data-m="${j}" data-k="label"><button type="button" class="icon" data-a="eoUp" data-n="${i}" data-m="${j}" aria-label="${t('上移', 'Up')}" ${j === 0 && 'disabled'}>↑</button><button type="button" class="icon" data-a="eoHide" data-n="${i}" data-m="${j}">${o.hidden ? t('啟用', 'On') : t('停用', 'Off')}</button></div>`)}<button type="button" class="chip add" data-a="eoAdd" data-n="${i}">＋ ${t('加選項', 'Add option')}</button></div>`;
  return html`<div class="fpanel">${fhead(id === 'exp' ? t('大綱與目的', 'Outlines and purposes') : d.form ? t('改表單', 'Edit form') : t('新增清單', 'New checklist'), d.name || '', '#/settings', 'goBack')}<div class="fcontent solo">
    ${id === 'exp' ? html`${d.fields.map((f, i) => html`<h2>${f.key === 'outline' ? t('實驗大綱', 'Outlines') : html`${t('本次目的', 'Purposes')}<small class="dim"> ${f.parentName}</small>`}</h2>${optsOf(f, i)}`)}`
    : html`<div class="field"><label for="e-name">${t('表單名稱', 'Form name')}</label><input id="e-name" value="${d.name}" data-i="ed" data-k="name"></div><div class="field"><label for="e-en">${t('英文名稱（可不填）', 'English name (optional)')}</label><input id="e-en" value="${d.name_en || ''}" data-i="ed" data-k="name_en"></div>
    ${d.fields.map((f, i) => html`<div class="efield ${f.hidden ? 'off' : ''} t-${f.type}"><div class="erow"><input id="e-${i}" aria-label="${t('項目名稱', 'Item name')}" value="${f.label}" data-i="ef" data-n="${i}" data-k="label"><button type="button" class="icon" data-a="efUp" data-n="${i}" aria-label="${t('上移', 'Up')}" ${i === 0 && 'disabled'}>↑</button><button type="button" class="icon" data-a="efDown" data-n="${i}" aria-label="${t('下移', 'Down')}" ${i === d.fields.length - 1 && 'disabled'}>↓</button><button type="button" class="icon" data-a="efOpen" data-n="${i}" aria-expanded="${UI.open === i ? 'true' : 'false'}" aria-label="${t('細項', 'Details')}">⋯</button></div>
      ${UI.open === i ? html`<div class="edetail">${f.key ? html`<p class="dim">${typeName(f.type)}</p>` : html`<div class="field"><label for="et-${i}">${t('類型', 'Type')}</label><select id="et-${i}" data-c="efType" data-n="${i}">${Object.keys(TYPES).filter(k => k !== 'stages' && k !== 'formula').map(k => html`<option value="${k}" ${k === f.type && 'selected'}>${typeName(k)}</option>`)}</select></div>`}
        ${[['label_en', t('英文名稱', 'English')], ...(f.type === 'number' || f.type === 'formula' ? [['unit', t('單位', 'Unit')]] : []), ...(['number', 'text'].includes(f.type) ? [['default', t('預設值', 'Default')]] : []), ...(F.isData(f) ? [['hint', t('說明', 'Hint')]] : []), ...(f.type === 'formula' ? [['formulaText', t('公式', 'Formula')]] : [])].map(([k, l]) => html`<div class="field"><label for="e-${i}-${k}">${l}</label><input id="e-${i}-${k}" value="${f[k] || ''}" data-i="ef" data-n="${i}" data-k="${k}"></div>`)}
        ${f.type === 'formula' && html`<p class="hint">${t('可用欄位：', 'Fields: ')}${d.fields.filter(x => x.type === 'number').map(x => `{${x.col_label || x.label}}`).join(' ')}</p>`}
        ${f.options && optsOf(f, i)}${F.isData(f) && html`<button type="button" class="opt1 sq ${f.quick ? 'on' : ''}" role="checkbox" aria-checked="${f.quick ? 'true' : 'false'}" data-a="efQuick" data-n="${i}"><i></i><span>${t('補登時也顯示', 'Show when catching up')}</span></button>`}
        <div class="btns"><button type="button" class="btn" data-a="efHide" data-n="${i}">${f.hidden ? t('重新啟用', 'Turn on') : f.key ? t('停用（舊資料保留）', 'Turn off (data kept)') : t('移除', 'Remove')}</button><button type="button" class="btn" data-a="efAdd" data-n="${i}">${t('在下面加一項', 'Add below')}</button></div></div>` : ''}</div>`)}
    <button type="button" class="btn" data-a="efAdd" data-n="${d.fields.length - 1}">＋ ${t('加一項', 'Add item')}</button>
    ${d.form?.startsWith('c_') && html`<button type="button" class="btn" data-a="edHide">${d.hidden ? t('重新啟用這張清單', 'Turn checklist on') : t('停用這張清單', 'Turn checklist off')}</button>`}`}
    </div><footer class="ffoot"><span class="dim">${UI.dirty ? t('還沒儲存', 'Not saved') : ''}</span><button class="btn primary" data-a="edSave">${t('儲存', 'Save')}</button></footer></div>`;
}
