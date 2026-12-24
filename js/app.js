// 進入點：路由、畫面更新、所有按鈕的動作
import { html, t, api, db, setLang, prefs, uid, now, today, hm, clock, ms } from './core.js';
import * as D from './store.js';
import * as F from './forms.js';
import * as W from './flow.js';
import * as V from './views.js';
import * as U from './upload.js';
const { S } = D, { UI } = V, $ = s => document.querySelector(s);

// ---- 路由與畫面 ----
const route = () => location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
let ready = false, reg = false, composing = false, lastHash = null, fatal = '';
function view() {
  if (!S.user || (S.needLogin && !S.snap.config)) return V.login(reg);
  if (!S.snap.config) return html`<div class="page center"><div class="spin"></div><p>${fatal || S.error || t('讀取資料中…', 'Loading…')}</p>${(fatal || S.error) && html`<button class="btn" data-a="reload">${t('再試一次', 'Try again')}</button><button class="btn" data-a="logout">${t('登出', 'Sign out')}</button>`}</div>`;
  const [p, a, b] = route();
  if (p === 'exp') return V.exp(D.realId(a));
  if (p === 'form') return V.form(a, D.realId(b));
  if (p === 'list') return V.form(a, b);
  if (p === 'late') return V.late(D.realId(a));
  if (p === 'new') { UI.neu ||= blankNew(); return V.neu(); }
  if (p === 'check') return V.check();
  if (p === 'db') return V.dbPage();
  if (p === 'settings') return V.settings();
  if (p === 'edit' && S.admin.is) { if (UI.editing !== a) startEdit(a); return V.edit(a); }
  return V.home();
}
function render() {
  if (!ready || composing) return;
  const main = $('#main'), act = document.activeElement, id = act?.id, sel = act && 'selectionStart' in act ? [act.selectionStart, act.selectionEnd] : null, key = location.hash + '|' + UI.page, same = lastHash === key, y = scroller().scrollTop;
  const open = same ? [...main.querySelectorAll('details')].map(d => d.open) : null;
  main.innerHTML = view().toString();
  if (open) main.querySelectorAll('details').forEach((d, i) => { if (open[i] !== undefined) d.open = d.open || open[i]; });
  scroller().scrollTop = same ? y : 0; lastHash = key;
  if (id && same) { const n = document.getElementById(id); if (n) { n.focus({ preventScroll: true }); try { if (sel && sel[0] !== null) n.setSelectionRange(...sel); } catch { /* 日期欄沒有游標 */ } } }
  chrome();
}
const scroller = () => $('#main .fcontent') || $('#main');
function chrome() {
  const inApp = S.user && S.snap.config, page = route()[0];
  $('#top').hidden = !inApp || ['exp', 'form', 'list', 'late', 'new', 'edit'].includes(page);
  if (!inApp) { $('#timers').innerHTML = ''; return; }
  $('#top').innerHTML = V.header(page); $('#timers').innerHTML = V.timers().join('');
  const sv = $('#saved'); if (sv) sv.textContent = S.failed.length + S.conflicts.length ? t('有項目要處理，請回首頁點右上角', 'Needs review: see the home page') : S.queue.length ? t('已存在這台裝置，等待上傳', 'Saved on this device') : t('已自動儲存', 'Saved');
}
let raf;
const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); };
const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && $('#main').contains(a) && !/^(checkbox|file)$/.test(a.type); };
D.S.listeners.add(why => {
  if (why === 'sync' || why === 'typing') return chrome();
  if (why === 'files') { const [p, a] = route(), box = $('#files'); if (p === 'exp' && box && S.snap.exps[D.realId(a)]) box.outerHTML = V.filesBox(S.snap.exps[D.realId(a)], S.user?.role === '訪客').toString(); return chrome(); }
  // 正在打字時先不重畫，離開欄位後再更新
  if (typing()) { pendingDraw = true; chrome(); } else later();
});
let pendingDraw = false;
document.addEventListener('focusout', () => setTimeout(() => { if (pendingDraw && !typing()) { pendingDraw = false; render(); } }, 120));
document.addEventListener('compositionstart', () => { composing = true; });
document.addEventListener('compositionend', () => { composing = false; });
window.addEventListener('hashchange', () => { if (UI.dirty && route()[0] !== 'edit') UI.dirty = false; if (route()[0] !== 'edit') { UI.editing = null; UI.open = null; } UI.onlyMissing = false; UI.page = 0; UI.fab = false; closeDialog(null); render(); });

// ---- 對話框、提示 ----
let resolver = null;
export function dialog({ title, body, ok = t('確定', 'OK'), cancel = t('取消', 'Cancel'), danger, choices }) {
  closeDialog(null);
  const d = $('#dlg');
  d.innerHTML = html`<form method="dialog"><h2>${title}</h2><div>${body}</div>${choices ? html`<div class="choices">${choices.map(([v, l, c]) => html`<button type="button" class="btn big ${c || ''}" data-a="dlg" data-v="${v}">${l}</button>`)}</div>` : ''}<div class="btns end">${cancel && html`<button type="button" class="btn" data-a="dlg" data-v="">${cancel}</button>`}${!choices && html`<button type="submit" class="btn ${danger ? 'danger' : 'primary'}">${ok}</button>`}</div></form>`.toString();
  d.showModal();
  d.querySelector('input,textarea,select')?.focus();
  return new Promise(r => { resolver = r; });
}
function closeDialog(v) { const d = $('#dlg'); if (d.open) d.close(); const r = resolver; resolver = null; if (r) r(v); }
$('#dlg').addEventListener('submit', e => { e.preventDefault(); closeDialog(Object.fromEntries(new FormData(e.target))); });
$('#dlg').addEventListener('cancel', e => { e.preventDefault(); closeDialog(null); });
const ask = async (title, label, value = '') => { const r = await dialog({ title, body: html`<label>${label}<input name="v" value="${value}" required autocomplete="off"></label>` }); return r?.v?.trim(); };
const sure = (title, body, ok, danger = true) => dialog({ title, body: html`<p>${body}</p>`, ok, danger });
let toastTimer;
function toast(msg, actions = [], keep = actions.length ? 7000 : 3500) {
  const el = $('#toast');
  el.classList.toggle('plain', !actions.length);
  el.innerHTML = html`<span>${msg}</span>${actions.map(([l], i) => html`<button data-i="${i}">${l}</button>`)}`.toString();
  el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, keep);
  el.onclick = ev => { const b = ev.target.closest('button'); if (b) { el.hidden = true; actions[b.dataset.i][1](); } };
}
const busy = async (btn, fn) => { if (btn.disabled) return; btn.disabled = true; try { await fn(); } catch (e) { toast(e.message, [], 9000); } finally { if (btn.isConnected) btn.disabled = false; } };

// ---- 狀態與時間 ----
const askTime = async (title, at, day) => {
  const mins = [0, 5, 10, 15, 30, 60];
  const r = await dialog({ title, body: html`<div class="chips">${day === today() && mins.map(m => html`<button type="button" class="chip" data-a="quickTime" data-v="${m}">${m ? t(`${m} 分鐘前`, `${m} min ago`) : t('現在', 'Now')}</button>`)}</div><label>${t('時間', 'Time')}<input type="datetime-local" step="1" name="at" value="${(at || '').replace(' ', 'T')}"></label><p class="hint">${t('不記得可以清空，只記狀態。', 'Leave empty if you do not remember.')}</p>` });
  return r ? fixTime(r.at) : null;
};
const fixTime = v => { v = (v || '').replace('T', ' '); return v && v.length === 16 ? v + ':00' : v; };
async function move(id, to, form) {
  const e = S.snap.exps[id]; let u;
  if (e.date < today()) { // 補登過去的實驗：問時間，不用「現在」
    const at = await askTime(W.st(to), '', e.date); if (at === null) return false;
    u = W.setStatus(id, to, at, '補登');
  } else u = W.setStatus(id, to);
  toast(t(`已記錄「${to}」${hm(S.snap.events[id].find(x => x.id === u.eventId)?.at)}`, `Logged: ${W.st(to)}`), [[t('改時間', 'Edit time'), async () => {
    const rid = D.realId(id), ev = S.snap.events[rid].find(x => x.id === u.eventId), at = ev && await askTime(W.st(to), ev.at, e.date);
    if (at !== null && at !== undefined && ev) { D.push({ type: 'event', id: rid, eventId: ev.id, name: ev.name, at, kind: ev.kind }); if (to === '已死亡') D.setExp(rid, { died_at: at }); }
  }], [t('復原', 'Undo'), () => { u.id = D.realId(id); W.undo(u); }]]);
  if (form) go(`#/form/${form}/${D.realId(id)}`);
  return true;
}
const go = h => { if (location.hash === h) render(); else location.hash = h; };
async function endSurgery(id) {
  const v = await dialog({ title: t('手術結束，大鼠狀態？', 'Surgery ended. How is the rat?'), body: '', choices: [['休息中', t('休息中', 'Resting'), 'primary'], ['已死亡', t('已死亡', 'Deceased'), 'danger']] });
  if (!v) return;
  if (await move(id, v)) { D.setValue(D.realId(id), 'surgery', { after_state: v }); go('#/exp/' + D.realId(id)); }
}
const newOn = date => { UI.neu = { ...blankNew(), date }; go('#/new'); };
/** 直接打開目前階段的表單；要先按「開始」的階段就到詳細頁 */
const openAt = id => { const s = W.nextSteps(S.snap.exps[id])[0]; go(s?.form && !s.to ? `#/form/${s.form}/${id}` : '#/exp/' + id); };
function blankNew(from) {
  const src = from || W.exps().filter(e => e.user === S.user.name).sort((a, b) => b.date.localeCompare(a.date))[0], outs = S.snap.config.outlines.filter(o => !o.hidden);
  const n = { date: today(), outline: from?.outline || src?.outline || outs[0]?.label || '', purpose: from?.purpose || '', user: S.user.name, note: '', no_us: false, us: {} };
  fillUs(n, from); return n;
}
/** 超音波參數沿用同目的的上一次 */
function fillUs(n, from) {
  const prev = from || W.exps().filter(e => e.purpose === n.purpose && F.rowOf('basic', e.id)?.us_freq).sort((a, b) => (b.user === S.user.name) - (a.user === S.user.name) || b.date.localeCompare(a.date))[0], row = prev && F.rowOf('basic', prev.id);
  n.from = row && n.purpose ? prev.id : ''; n.no_us = !!(n.from && row.no_us);
  (F.formDef('basic')?.fields || []).filter(f => /^us_/.test(f.key) && f.type === 'number').forEach(f => { n.us[f.key] = n.from ? row[f.key] ?? '' : f.default || ''; });
}
function ensureCheck(id, form) {
  if (S.snap.checks[id]) return;
  D.push({ type: 'check', id, form, set: { started_at: now(), checker: S.user.name } });
}
const saveField = (el, v, opts) => { const { form, id, key } = el.dataset; if (id.startsWith('CHK-')) ensureCheck(id, form); F.save(form, id, key, v, opts); };
function refreshCalc(el) {
  const { form, id } = el.dataset;
  document.querySelectorAll('[data-formula]').forEach(o => { if (o.dataset.form === form) o.textContent = F.formulaOf(form, id, F.formDef(form).fields.find(f => f.key === o.dataset.formula)) || '—'; });
}
const stagesOf = el => { const { form, id, key } = el.dataset; return F.parseStages(F.valueOf(form, id, { key })); };
const putStages = (el, l) => { saveField(el, F.joinStages(l)); };

// ---- 按鈕 ----
const act = {
  dlg: el => closeDialog(el.dataset.v || null),
  quickTime: el => { $('#dlg [name=at]').value = new Date(Date.now() + 8 * 36e5 - el.dataset.v * 6e4).toISOString().slice(0, 19); },
  goBack: () => (history.length > 1 ? history.back() : go('#/settings')),
  refresh: el => busy(el, async () => { el.classList.add('spinning'); D.flush(); U.run(); await D.sync(true); toast(t('已更新', 'Updated')); }),
  fab: () => { UI.fab = !UI.fab; render(); },
  stats: () => { UI.stats = !UI.stats; render(); },
  find: el => { UI.search = el.dataset.v; UI.db = 40; render(); document.getElementById('q').scrollIntoView({ block: 'start' }); },
  toPage: el => { UI.page = +el.dataset.n; render(); },
  // 首頁四個按鈕
  async goToday() {
    const l = W.exps().filter(e => W.isOpen(e) && e.date === today()); if (!l.length) return newOn(today());
    const id = l.length === 1 ? l[0].id : await pickExp(t('選擇今日實驗', 'Choose an experiment'), l, [['new', `＋ ${t('再開一個今日實驗', 'Start another')}`, 'blue']]);
    if (id === 'new') newOn(today()); else if (id) openAt(id);
  },
  async goTomorrow() {
    const l = W.exps().filter(e => W.isOpen(e) && e.date === today(1)); if (!l.length) return newOn(today(1));
    const id = l.length === 1 ? l[0].id : await pickExp(t('選擇明日實驗', 'Choose an experiment'), l); if (id) go(`#/form/${W.prepForm(S.snap.exps[id])}/${id}`);
  },
  reserve: () => newOn(today(1)),
  async makeup() {
    const v = await pickExp(t('選擇補登實驗', 'Choose an experiment to catch up'), W.exps().filter(e => W.isLate(e)), [['new', `＋ ${t('新增過去的實驗', 'Add a past experiment')}`, 'amber']]);
    if (v === 'new') newOn(today(-1)); else if (v) go('#/late/' + v);
  },
  authMode: () => { reg = !reg; render(); },
  lang: () => { setLang(prefs.lang === 'EN' ? 'ZH' : 'EN'); shell(); render(); },
  reload: () => { fatal = ''; first(); },
  async syncInfo() {
    const names = { form: t('表單內容', 'Form'), status: t('狀態', 'Status'), create: t('新實驗', 'New experiment'), exp: t('實驗資訊', 'Details'), event: t('時間', 'Time'), check: t('檢查清單', 'Checklist'), attach: t('掛上清單', 'Attach list'), delete: t('刪除', 'Delete') };
    const v = await dialog({ title: t('同步狀態', 'Sync'), cancel: t('關閉', 'Close'), body: html`
      ${S.error && html`<p class="err">${S.error}</p>`}
      ${S.conflicts.map((c, i) => html`<div class="note"><b>${t('別人也改了', 'Also changed by someone else')}：${c.label}</b><p>${c.id}</p><p>${t('你的', 'Yours')}：${c.mine || '—'}<br>${c.by || t('對方', 'Theirs')}：${c.theirs || '—'}</p><div class="btns"><button type="button" class="btn" data-a="conf" data-n="${i}" data-v="1">${t('用我的', 'Use mine')}</button><button type="button" class="btn" data-a="conf" data-n="${i}">${t('保留對方的', 'Keep theirs')}</button></div></div>`)}
      ${S.failed.map((f, i) => html`<div class="note"><b>${names[f.op.type] || f.op.type}：${f.op.id || f.op.clientId || ''}</b><p>${f.message}</p><div class="btns"><button type="button" class="btn" data-a="failRetry" data-n="${i}">${t('重試', 'Retry')}</button><button type="button" class="btn" data-a="failDrop" data-n="${i}">${t('放棄這項', 'Discard')}</button></div></div>`)}
      ${U.uploads.list.filter(f => f.status === 'stop').map(f => html`<div class="note"><b>${t('檔案沒傳成功', 'Upload stopped')}：${f.name}</b><p>${f.error}</p><div class="btns"><button type="button" class="btn" data-a="upRetry" data-u="${f.id}">${t('重試', 'Retry')}</button><button type="button" class="btn" data-a="upCancel" data-u="${f.id}">${t('放棄這項', 'Discard')}</button></div></div>`)}
      <p>${S.queue.length ? t(`${S.queue.length} 項已存在這台裝置，連上網路後會自動上傳。`, `${S.queue.length} saved on this device; will upload when online.`) : t('所有修改都已上傳。', 'Everything is uploaded.')}</p>${S.snap.syncedAt && html`<p class="dim">${t('上次更新', 'Last update')} ${new Date(S.snap.syncedAt).toLocaleTimeString()}</p>`}`, choices: [['sync', t('立即更新', 'Update now'), 'primary']] });
    if (v === 'sync') { D.flush(); U.run(); try { await D.sync(true); toast(t('已更新', 'Updated')); } catch (e) { toast(e.message); } }
  },
  conf: el => { D.resolveConflict(+el.dataset.n, !!el.dataset.v); closeDialog(null); },
  failRetry: el => { D.retryFailed(+el.dataset.n); closeDialog(null); },
  failDrop: el => { D.dropFailed(+el.dataset.n); closeDialog(null); },
  // 實驗
  async step(el) {
    const { id, to, form, end, keep, extend, confirm } = el.dataset;
    if (end) return endSurgery(id);
    if (extend) return extendFrom(id);
    if (keep) { if (await sure(t('保留給下一個實驗？', 'Keep this rat?'), t('會略過犧牲，直接完成這個實驗。之後可以從新的實驗接續。', 'Skips sacrifice and completes this experiment.'), t('保留並完成', 'Keep and finish'), false)) { D.setExp(id, { kept: '✓' }); await move(id, '實驗完成'); go('#/exp/' + D.realId(id)); } return; }
    if (confirm && !await sure(t('大鼠死亡？', 'Rat died?'), t('會記下死亡時間，接著可以記錄組織，或直接進入善後。', 'Logs the time. Then record tissue or go to clean-up.'), t('記錄死亡', 'Log death'))) return;
    if (to) return move(id, to, form);
    go(`#/form/${form}/${id}`);
  },
  async mark(el) { const n = el.dataset.v || await ask(t('記一個時間', 'Log a time'), t('步驟名稱', 'Step')); if (!n) return; const eventId = 'E-' + uid(), id = el.dataset.id; D.push({ type: 'event', id, eventId, name: n, at: now(), kind: '即時' }); toast(t(`已記錄「${n}」${hm(now())}`, `Logged ${n} ${hm(now())}`), [[t('復原', 'Undo'), () => D.push({ type: 'eventDelete', id: D.realId(id), eventId })]]); },
  async editEvent(el) {
    const { id, ev } = el.dataset, x = (S.snap.events[id] || []).find(e => e.id === ev), names = [...D.STATUS, ...S.snap.config.settings.step_names.split('\n').map(s => s.trim()).filter(Boolean)];
    const r = await dialog({ title: x ? t('改時間', 'Edit time') : t('補一個時間', 'Add a time'), ok: t('儲存', 'Save'), body: html`<label>${t('項目', 'Item')}<input name="name" list="evn" value="${x?.name || ''}" required ${x && D.STATUS.includes(x.name) && 'readonly'}><datalist id="evn">${names.map(n => html`<option value="${n}">`)}</datalist></label><label>${t('時間', 'Time')}<input type="datetime-local" step="1" name="at" value="${(x?.at || S.snap.exps[id].date + ' 09:00:00').replace(' ', 'T')}"></label>${x && html`<button type="button" class="btn danger" data-a="dlg" data-v="del">${t('刪除這個時間', 'Delete')}</button>`}` });
    if (r === 'del') return D.push({ type: 'eventDelete', id, eventId: ev });
    if (r) { const at = fixTime(r.at); D.push({ type: 'event', id, eventId: ev || 'E-' + uid(), name: r.name.trim(), at, kind: x && x.kind !== '補登' && x.at ? x.kind : '補登' }); if (r.name === '已死亡') D.setExp(id, { died_at: at }); }
  },
  async fixStatus(el) {
    const { id } = el.dataset, e = S.snap.exps[id], v = await dialog({ title: t('更正狀態', 'Correct status'), body: '', choices: D.STATUS.filter(s => s !== e.status).map(s => [s, W.st(s)]) });
    if (v) { D.push({ type: 'status', id, to: v, force: true, at: v === '已死亡' ? now() : '', eventId: '' }); if (e.died_at && D.STATUS.indexOf(v) < D.STATUS.indexOf('已死亡')) D.setExp(id, { died_at: '' }); }
  },
  async cancel(el) { if (await sure(t('取消這個實驗？', 'Cancel this experiment?'), t('資料會保留，之後可以用「更正狀態」改回來。', 'Data is kept and the status can be corrected later.'), t('取消實驗', 'Cancel experiment'))) D.push({ type: 'status', id: el.dataset.id, to: '已取消', at: now(), kind: '即時', eventId: 'E-' + uid() }); },
  async del(el) { if (await sure(t('刪除這筆實驗？', 'Delete this experiment?'), t('會移到「已刪除」，之後可以復原。雲端檔案不會刪。', 'Moves to Deleted; can be restored. Drive files stay.'), t('刪除', 'Delete'))) { D.push({ type: 'delete', id: el.dataset.id }); go('#/'); } },
  restore: el => D.push({ type: 'restore', id: el.dataset.id }),
  copyExp: el => { UI.neu = blankNew(S.snap.exps[el.dataset.id]); go('#/new'); },
  // 開新實驗
  neu: el => { const { k, v } = el.dataset; UI.neu[k] = v; if (k === 'outline') UI.neu.purpose = ''; if (k !== 'date') fillUs(UI.neu); render(); },
  async neuOther(el) { const v = await ask(el.dataset.k === 'outline' ? t('新的大綱', 'New outline') : t('新的目的', 'New purpose'), t('名稱（會加進選項）', 'Name (added to the options)')); if (v) act.neu({ dataset: { k: el.dataset.k, v } }); },
  neuNoUs: () => { UI.neu.no_us = !UI.neu.no_us; UI.neu.open = true; render(); },
  create() {
    const n = UI.neu; if (!n.outline || !n.purpose) return toast(t('請選大綱和目的', 'Choose an outline and a purpose')); if (!n.date) return toast(t('請選日期', 'Choose a date'));
    const id = 'NEW-' + uid(), past = n.date < today(), status = n.date > today() ? '已預約' : '準備中';
    D.push({ type: 'create', clientId: id, date: n.date, user: n.user, outline: n.outline, purpose: n.purpose, note: n.note, status, at: past ? '' : now(), kind: past ? '補登' : '即時', eventId: 'E-' + uid() });
    if (F.formDef('basic')) D.setValue(id, 'basic', n.no_us ? { no_us: '✓' } : Object.fromEntries(Object.entries(n.us).filter(([, v]) => v !== '')));
    UI.neu = null; go(past ? '#/late/' + id : status === '已預約' ? '#/exp/' + id : `#/form/${W.prepForm(S.snap.exps[id])}/${id}`);
    toast(status === '已預約' ? t('已預約', 'Reserved') : t('已建立', 'Created'));
  },
  // 表單
  toggle: el => { saveField(el, el.classList.contains('on') ? '' : '✓'); render(); },
  pick(el) {
    const { form, id, key, v } = el.dataset, cur = F.lines(F.valueOf(form, id, F.formDef(form).fields.find(f => f.key === key))), multi = 'multi' in el.dataset;
    saveField(el, multi ? (cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v]).join('\n') : cur.includes(v) ? '' : v); render();
  },
  async customOption(el) {
    const v = await ask(t('新增選項', 'New option'), t('名稱（之後可以直接點選）', 'Name (available next time)')); if (!v) return;
    const { form, id, key } = el.dataset, cur = F.lines(F.valueOf(form, id, { key }));
    saveField(el, 'multi' in el.dataset ? [...new Set([...cur, v])].join('\n') : v, [{ field: key, label: v }]); render();
  },
  neg: el => { const i = document.getElementById(el.dataset.for); i.value = i.value.startsWith('-') ? i.value.slice(1) : '-' + i.value; i.dispatchEvent(new Event('input', { bubbles: true })); },
  stageAdd: el => { putStages(el, [...stagesOf(el), { name: el.dataset.v, time: '', stim: el.dataset.v === 'Stimulate' }]); render(); },
  stageRepeat: el => { const l = stagesOf(el); putStages(el, [...l, ...l.slice(-2).map(s => ({ ...s }))]); render(); },
  stageDel: el => { const l = stagesOf(el); l.splice(+el.dataset.n, 1); putStages(el, l); render(); },
  onlyMissing: () => { UI.onlyMissing = !UI.onlyMissing; render(); },
  async formDone(el) {
    const { form, id } = el.dataset, chk = id.startsWith('CHK-'), e = S.snap.exps[id], def = F.formDef(form), p = F.progress(form, id);
    if (def.kind === 'check' && p.missing.length && (!chk || S.snap.checks[id])) {
      const ok = await dialog({ title: t(`還有 ${p.missing.length} 項沒勾`, `${p.missing.length} items unchecked`), body: html`<ul class="miss">${p.missing.slice(0, 40).map(f => html`<li>${f.label}</li>`)}</ul>`, ok: t('仍然完成', 'Finish anyway'), cancel: t('回去檢查', 'Go back') }); if (!ok) { UI.onlyMissing = true; UI.page = Math.max(0, V.pagesOf(form, id).findIndex(x => x.fs.some(f => p.missing.includes(f)))); return render(); }
    }
    if (chk) { if (S.snap.checks[id]) { D.push({ type: 'check', id, form, set: { done_at: now() } }); toast(t('清單已完成', 'Checklist done')); } return go('#/check'); }
    F.saveDefaults(form, id);
    const s = W.doneStep(e, form); if (!s) return go('#/exp/' + id);
    if (s.end) return endSurgery(id);
    if (await move(id, s.to, s.form) && !s.form) go('#/exp/' + D.realId(id));
  },
  async copy(el) { try { await navigator.clipboard.writeText(el.dataset.v); toast(t('已複製', 'Copied')); } catch { toast(t('無法自動複製，請長按文字複製', 'Copy failed. Select the text instead.')); } },
  // 補登
  lateDead(el) {
    const id = el.dataset.id, e = S.snap.exps[id];
    if (e.died_at) { D.setExp(id, { died_at: '' }); (S.snap.events[id] || []).filter(x => x.name === '已死亡').forEach(x => D.push({ type: 'eventDelete', id, eventId: x.id })); D.setValue(id, 'surgery', { after_state: '' }); }
    else { D.setExp(id, { died_at: e.date }); D.setValue(id, 'surgery', { after_state: '已死亡' }); }
    render();
  },
  closeLate(el) { const { id } = el.dataset; W.setStatus(id, '實驗完成', '', '補登'); toast(t('已結案', 'Closed')); go('#/exp/' + id); },
  // 清單
  openList: el => go(`#/list/${el.dataset.form}/CHK-${uid().toUpperCase()}`),
  async listMenu(el) {
    const id = el.dataset.id, c = S.snap.checks[id], v = await dialog({ title: c.title || '', body: '', choices: [['copy', t('照這份再開一張', 'Duplicate')], ['attach', t('掛到實驗', 'Attach to experiment')], ['del', t('刪除', 'Delete'), 'danger']] });
    if (v === 'copy') { const n = 'CHK-' + uid().toUpperCase(); D.push({ type: 'check', id: n, form: c.form, set: { started_at: now(), checker: S.user.name, for_who: c.for_who || '' } }); const row = { ...F.rowOf(c.form, id) }; ['id', 'updated_at', 'updated_by'].forEach(k => delete row[k]); D.setValue(n, c.form, row); go(`#/list/${c.form}/${n}`); }
    if (v === 'del') D.push({ type: 'check', id, form: c.form, set: { deleted_at: now() } });
    if (v === 'attach') { const x = await pickExp(t('掛到哪個實驗？', 'Attach to which experiment?'), W.exps().filter(e => e.status !== '已取消')); if (x) { D.push({ type: 'attach', id, expId: x }); toast(t('已掛上，勾選結果也帶過去了', 'Attached with its ticks')); } }
  },
  // 資料庫
  filter: el => { UI.filter = el.dataset.v; UI.db = 40; render(); },
  moreDb: () => { UI.db += 60; render(); },
  csv() {
    const c = S.snap.config, forms = c.forms, cols = forms.flatMap(f => f.fields.filter(F.isData).map(x => [f, x])), q = v => `"${String(v ?? '').replace(/"/g, '""').replace(/^[=+\-@](?!\d)/, "'$&")}"`;
    const rows = [[...['編號', '日期', '負責人', '狀態', '大綱', '目的', '備註', '死亡時間', '手術開始', '手術結束'], ...cols.map(([f, x]) => `${f.name}/${x.col_label || x.label}`)]];
    V.found().forEach(e => { const s = W.surgeryTime(e.id) || [W.eventAt(e.id, '手術中') || '', '']; rows.push([e.id, e.date, e.user, e.status, e.outline, e.purpose, e.note, e.died_at, ...s, ...cols.map(([f, x]) => (F.rowOf(f.form, e.id) ? F.display(f.form, e.id, x) : ''))]); });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `elabnote_${today()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  listFiles: el => busy(el, () => U.listFiles(el.dataset.id)),
  upRetry: el => { U.retry(el.dataset.u); if (el.closest('dialog')) closeDialog(null); }, upCancel: el => { U.cancel(el.dataset.u); if (el.closest('dialog')) closeDialog(null); },
  // 設定
  async logout() {
    const n = S.queue.length + U.uploads.list.filter(f => f.status !== 'done').length;
    if (!await sure(t('登出？', 'Sign out?'), n ? t(`還有 ${n} 項沒上傳，登出會遺失。建議先連上網路等它傳完。`, `${n} items are not uploaded and will be lost.`) : t('這台裝置上的資料會清除，雲端資料不受影響。', 'Clears this device only.'), t('登出', 'Sign out'))) return;
    U.uploads.list = []; await D.logout(); go('#/'); render();
  },
  async pwd() { const r = await dialog({ title: t('改密碼', 'Change password'), ok: t('儲存', 'Save'), body: html`<label>${t('目前密碼', 'Current')}<input type="password" name="oldPassword" autocomplete="current-password" required></label><label>${t('新密碼（至少 6 個字）', 'New (6+ characters)')}<input type="password" name="newPassword" minlength="6" autocomplete="new-password" required></label>` }); if (r) try { const x = await api('v3.changePassword', r); localStorage.setItem('elab_token', x.token); toast(t('密碼已更新，其他裝置需要重新登入', 'Updated. Other devices must sign in again.')); } catch (e) { toast(e.message); } },
  loadMembers: el => busy(el, async () => { UI.members = (await api('v3.members')).members; render(); }),
  async member(el) {
    const name = el.dataset.v, m = UI.members.find(x => x.name === name), v = await dialog({ title: name, body: html`<p class="dim">${m.email}・${m.role}</p>`, choices: [...(m.role === '待審核' ? [['協作會員', t('核准', 'Approve'), 'primary']] : [['協作會員', t('設為協作會員', 'Make collaborator')], ['訪客', t('設為訪客（只能看）', 'Make guest (read only)')], ['管理員', t('設為管理員', 'Make admin')]].filter(x => x[0] !== m.role)), ['reset', t('重設密碼', 'Reset password')]] });
    if (!v) return;
    try { const r = await api('v3.updateMember', v === 'reset' ? { name, resetPassword: true } : { name, role: v }); UI.members = (await api('v3.members')).members; render(); if (r.tempPassword) await dialog({ title: t('臨時密碼', 'Temporary password'), cancel: '', body: html`<p class="mono big">${r.tempPassword}</p><p>${t(`請交給 ${name}，登入後到設定改掉。只會顯示這一次。`, `Give this to ${name}. Shown once.`)}</p>` }); } catch (e) { toast(e.message); }
  },
  async finish(el) {
    if (!await sure(t('完成切換？', 'Finish the switch?'), t('舊頁面會停用。舊工作表原樣保留。', 'Old pages stop working. Old sheets stay.'), t('完成切換', 'Finish'), false)) return;
    busy(el, async () => { const r = await api('v3.finishSwitch', {}, 300000); S.needLogin = true; await dialog({ title: t('切換完成', 'Done'), cancel: '', body: html`<p>${t(`補轉 ${r.added} 筆，${r.passwords} 個密碼已加密。請用原本的密碼重新登入一次。`, `${r.added} imported, ${r.passwords} passwords encrypted. Sign in again.`)}</p>` }); S.snap.config = null; render(); });
  },
  // 改表單
  newForm: () => { UI.edit = { form: '', name: '', name_en: '', fields: [{ type: 'checkbox', label: '' }] }; UI.editing = 'new'; UI.dirty = true; UI.open = null; go('#/edit/new'); },
  efOpen: el => { const n = +el.dataset.n; UI.open = UI.open === n ? null : n; render(); },
  efUp: el => swap(UI.edit.fields, +el.dataset.n, -1), efDown: el => swap(UI.edit.fields, +el.dataset.n, 1),
  efHide: el => { const n = +el.dataset.n, f = UI.edit.fields[n]; if (f.key) f.hidden = f.hidden ? '' : '✓'; else { UI.edit.fields.splice(n, 1); UI.open = null; } dirty(); },
  efQuick: el => { const f = UI.edit.fields[el.dataset.n]; f.quick = f.quick ? '' : '✓'; dirty(); },
  efAdd: el => { const n = +el.dataset.n, prev = UI.edit.fields[n]; UI.edit.fields.splice(n + 1, 0, { type: prev && ['checkbox', 'number', 'text'].includes(prev.type) ? prev.type : 'checkbox', label: '', group: prev?.group || '' }); UI.open = null; dirty(); document.getElementById('e-' + (n + 1))?.focus(); },
  eoAdd: el => { const f = UI.edit.fields[el.dataset.n]; f.options.push({ label: '', parent: f.parentName || '' }); dirty(); document.getElementById(`o-${el.dataset.n}-${f.options.length - 1}`)?.focus(); },
  eoUp: el => swap(UI.edit.fields[el.dataset.n].options, +el.dataset.m, -1),
  eoHide: el => { const l = UI.edit.fields[el.dataset.n].options, o = l[el.dataset.m]; if (o.was) o.hidden = o.hidden ? '' : '✓'; else l.splice(el.dataset.m, 1); dirty(); },
  edHide: () => { UI.edit.hidden = UI.edit.hidden ? '' : '✓'; dirty(); },
  edSave: el => busy(el, saveEdit)
};
const dirty = () => { UI.dirty = true; render(); };
function swap(l, i, d) { const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; if (l === UI.edit.fields && UI.open === i) UI.open = j; dirty(); }
async function pickExp(title, list, first = []) {
  return dialog({ title, body: '', choices: [...first, ...list.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60).map(e => [e.id, `${e.date.slice(5)}  ${V.title(e)}・${e.user}・${W.st(e.status)}`])] });
}
async function extendFrom(id) {
  const from = await pickExp(t('接續哪一次的大鼠？', 'Which earlier experiment?'), W.exps().filter(e => e.id !== id && e.status !== '已取消')); if (!from) return;
  D.setExp(id, { extended_from: from });
  const src = { ...F.rowOf('surgery', from) }; ['id', 'updated_at', 'updated_by', 'after_state', 'surgery_note'].forEach(k => delete src[k]);
  D.setValue(id, 'surgery', src); await move(id, '訊號蒐集中', 'signal');
}
// ---- 改表單 ----
function startEdit(a) {
  if (a === 'new') { UI.editing = a; UI.edit ||= { form: '', name: '', fields: [{ type: 'checkbox', label: '' }] }; return; }
  const c = S.snap.config, copy = x => JSON.parse(JSON.stringify(x)), opts = l => l.map(o => ({ ...copy(o), was: o.label, wasParent: o.parent || '' }));
  UI.editing = a; UI.open = null; UI.dirty = false; UI.base = c.version;
  if (a === 'exp') { const parents = [...new Set(c.outlines.map(o => o.label))]; UI.edit = { form: 'exp', fields: [{ key: 'outline', options: opts(c.outlines) }, ...parents.map(p => ({ key: 'purpose', parentName: p, options: opts(c.purposes.filter(o => (o.parent || parents[0]) === p)) }))] }; return; }
  const f = F.formDef(a); if (!f) { UI.edit = null; return; }
  UI.edit = copy(f); UI.names = Object.fromEntries(f.fields.map(x => [x.col_label || x.label, x.key])); UI.edit.fields.forEach(x => { if (x.options) x.options = opts(x.options); if (x.type === 'formula') x.formulaText = (x.formula || '').replace(/\{([^}]+)\}/g, (_, k) => `{${V.fieldName(f, k)}}`); });
}
async function saveEdit() {
  const d = JSON.parse(JSON.stringify(UI.edit)), renames = [], isNew = UI.editing === 'new';
  for (const f of d.fields) {
    if (['radio', 'multi'].includes(f.type) || d.form === 'exp') f.options = (f.options || []).filter(o => o.label.trim()); else delete f.options;
    (f.options || []).forEach(o => { o.label = o.label.trim(); if (o.was && o.was !== o.label) renames.push({ field: f.key, from: o.was, to: o.label }); });
    if (f.type === 'formula') { let bad = ''; f.formula = (f.formulaText || '').replace(/\{([^}]+)\}/g, (m, n) => { const x = d.fields.find(y => (y.col_label || y.label) === n.trim() || y.key === n.trim()) || d.fields.find(y => y.key && y.key === UI.names?.[n.trim()]); if (!x) bad = n; return x ? `{${x.key}}` : m; }); if (bad) throw new Error(t(`公式裡找不到「${bad}」這個欄位`, `Unknown field in formula: ${bad}`)); }
  }
  if (d.form !== 'exp') d.fields = d.fields.filter(f => f.label.trim());
  if (d.form === 'exp') { const all = d.fields.filter(f => f.key === 'purpose').flatMap(f => f.options); d.fields = [d.fields[0], { key: 'purpose', options: all }]; }
  let apply = [];
  if (renames.length) {
    const v = await dialog({ title: t('舊紀錄也一起改名嗎？', 'Rename in old records too?'), body: html`<p>${renames.map(r => `${r.from} → ${r.to}`).join('；')}</p>`, choices: [['yes', t('新舊紀錄都用新名稱', 'Rename everywhere'), 'primary'], ['no', t('只改之後的，舊紀錄保留原名', 'Only new records')]] });
    if (!v) return; if (v === 'yes') apply = renames;
    if (d.form === 'exp') { const ren = Object.fromEntries(renames.filter(r => r.field === 'outline').map(r => [r.from, r.to])); d.fields[1].options.forEach(o => { if (ren[o.parent]) o.parent = ren[o.parent]; }); }
  }
  await D.flush();
  const r = await api('v3.saveForm', { def: d, baseVersion: isNew ? S.snap.config.version : UI.base, renames: apply }, 120000);
  UI.dirty = false; UI.editing = null; UI.edit = null; await D.sync(true);
  toast(t('已儲存，所有人下次同步就會看到', 'Saved. Everyone gets it on next sync.')); go(isNew ? '#/check' : '#/settings');
}

// ---- 事件 ----
const input = {
  field: el => { let v = el.value; if ('num' in el.dataset) v = v.replace(/[０-９．－]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/,/g, '').trim(); saveField(el, v); refreshCalc(el); },
  stage: el => { const l = stagesOf(el), n = +el.dataset.n; if (l[n]) { l[n][el.dataset.p] = el.value.trim(); putStages(el, l); const b = el.closest('.field').querySelector('[data-bar]'); b.innerHTML = F.stageBar(l).toString(); } },
  chk: el => { const { id, k } = el.dataset, form = route()[1]; ensureCheck(id, form); D.setCheck(id, form, { [k]: el.value }); },
  expNote: el => { const { id } = el.dataset, v = el.value, e = S.snap.exps[id]; if (!notes[id]) notes[id] = { base: e.note || '' }; notes[id].v = v; clearTimeout(notes[id].t); db.put('kv', 'note:' + id, { id, base: notes[id].base, v }); notes[id].t = setTimeout(() => saveNote(id), 800); },
  search: el => { UI.search = el.value; UI.db = 40; if (!composing) render(); },
  neuUs: el => { UI.neu.us[el.dataset.k] = el.value.trim(); }, neuNote: el => { UI.neu.note = el.value; },
  ed: el => { UI.edit[el.dataset.k] = el.value; UI.dirty = true; }, ef: el => { UI.edit.fields[el.dataset.n][el.dataset.k] = el.value; UI.dirty = true; },
  eo: el => { UI.edit.fields[el.dataset.n].options[el.dataset.m].label = el.value; UI.dirty = true; }
};
const notes = {};
function saveNote(id) {
  const n = notes[id]; if (!n) return; delete notes[id]; id = D.realId(id);
  if (S.snap.exps[id]) D.push({ type: 'exp', id, set: { note: n.v }, base: { note: n.base } });
  db.del('kv', 'note:' + id);
}
const addFiles = async (id, f) => { const e = await U.addFiles(id, f); if (e.length) toast(t(`沒有上傳空白檔案：${e.join('、')}`, `Skipped empty files: ${e.join(', ')}`), [], 9000); };
const change = {
  neu: el => { if (el.value === '__other') { el.value = UI.neu.outline; return act.neuOther(el); } act.neu({ dataset: { k: el.dataset.k, v: el.value } }); },
  async expSet(el) { const { id, k } = el.dataset; let v = el.value; if (v === '__other') { v = await ask(k === 'outline' ? t('新的大綱', 'New outline') : t('新的目的', 'New purpose'), t('名稱（會加進選項）', 'Name')); if (!v) return render(); } if (k === 'died_at') v = fixTime(v); if (k === 'date' && !v) return render(); D.setExp(id, { [k]: v }); },
  pickFiles: el => { const f = [...el.files]; el.value = ''; if (f.length) addFiles(el.dataset.id, f); },
  efType: el => { const f = UI.edit.fields[el.dataset.n]; f.type = el.value; if (['radio', 'multi'].includes(f.type)) f.options ||= []; dirty(); },
  lateTime(el) {
    const { id, name } = el.dataset, e = S.snap.exps[id], at = el.value ? `${e.date} ${el.value}:00` : '', old = (S.snap.events[id] || []).find(x => x.name === name);
    D.push({ type: 'event', id, eventId: old?.id || 'E-' + uid(), name, at, kind: '補登' }); if (name === '已死亡') D.setExp(id, { died_at: at || e.date });
  }
};
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (!el || el.disabled) return; const f = act[el.dataset.a]; if (f) { if (el.tagName === 'A') e.preventDefault(); Promise.resolve(f(el)).catch(err => { console.error(err); toast(err.message); }); } });
document.addEventListener('input', e => { const f = input[e.target.dataset.i]; if (f) f(e.target); });
document.addEventListener('change', e => { const f = change[e.target.dataset.c]; if (f) f(e.target); });
document.addEventListener('submit', async e => {
  const k = e.target.dataset.s; if (!k) return; e.preventDefault();
  const v = Object.fromEntries(new FormData(e.target)), b = e.target.querySelector('.primary'); if (b.disabled) return; b.disabled = true;
  try {
    if (k === 'login') { await D.login(v.name.trim(), v.password); U.run(); render(); }
    if (k === 'register') { const r = await api('v3.register', { ...v, lang: prefs.lang }); reg = false; render(); toast(r.message, [], 10000); }
    if (k === 'settings') { await api('v3.settings', { set: { ...v, app_url: location.origin + location.pathname } }); await D.sync(); toast(t('已儲存', 'Saved')); }
  } catch (err) { const x = $('#authErr'); if (x) x.textContent = err.message; else toast(err.message); } finally { if (b.isConnected) b.disabled = false; }
});
['dragover', 'drop'].forEach(n => document.addEventListener(n, e => { const d = e.target.closest?.('[data-drop]'); if (!d) return; e.preventDefault(); if (n === 'drop') addFiles(d.dataset.drop, [...e.dataTransfer.files]); }));

// ---- 計時 ----
const alarmed = new Set();
setInterval(() => {
  if (!S.snap.config) return;
  document.querySelectorAll('[data-since]').forEach(b => { b.textContent = clock((Date.now() - b.dataset.since) / 1000); });
  const c = S.snap.config.settings;
  W.surgeryRunning().forEach(({ e, from }) => ['surgery_limit_min', 'surgery_warn_min'].some(k => {
    const m = Number(c[k]), key = e.id + k + from; if (!m || Date.now() - ms(from) < m * 6e4) return false;
    if (!alarmed.has(key)) { alarmed.add(key); chrome(); beep(); toast(k === 'surgery_limit_min' ? t(`${V.title(e)}：手術超過 ${m} 分鐘`, `${V.title(e)}: over ${m} min`) : t(`${V.title(e)}：手術已 ${m} 分鐘`, `${V.title(e)}: ${m} min`), [], 15000); }
    return true;
  }));
}, 1000);
function beep() { try { navigator.vibrate?.([300, 150, 300]); const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(); o.connect(g).connect(a.destination); g.gain.value = .15; o.frequency.value = 880; o.start(); o.stop(a.currentTime + .5); } catch { /* 沒有聲音也沒關係，畫面會變色 */ } }

// ---- 啟動 ----
function shell() { document.title = t('智慧實驗日誌 E-labnote', 'E-labnote'); }
async function first() { render(); try { await D.sync(!S.snap.config); } catch (e) { fatal = e.message; render(); } }
(async () => {
  setLang(prefs.lang); shell();
  try {
    await D.load();
    for (const n of (await db.all('kv')).filter(x => x && x.v !== undefined && x.base !== undefined && x.id)) { notes[n.id] = n; if (S.snap.exps[D.realId(n.id)]) saveNote(n.id); }
  } catch (e) { console.error(e); fatal = t('這個瀏覽器不能儲存資料（可能是無痕模式），請換一般視窗', 'This browser blocks storage. Use a normal window.'); }
  ready = true; await first(); D.flush(); U.loadUploads();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !window.ELAB_TRANSPORT) navigator.serviceWorker.register('sw.js').catch(console.warn);
})();
