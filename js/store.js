// 資料層：所有修改先存在這台裝置，再依序送到後端。
// 畫面看到的 = 後端資料 + 還沒送出的修改。
import { db, api, uid, now, ApiError, t } from './core.js';

export const STATUS = ['已預約', '準備中', '準備完成', '手術中', '休息中', '訊號蒐集中', '訊號蒐集完成', '已死亡', '犧牲中', '實驗善後', '實驗完成'];
const blank = () => ({ exps: {}, events: {}, data: {}, checks: {}, config: null, people: [], since: 0 });
export const S = {
  user: null, snap: blank(), queue: [], failed: [], conflicts: [],
  net: 'idle', error: '', needLogin: false, admin: {}, listeners: new Set()
};
export const changed = why => S.listeners.forEach(f => f(why));

export async function load() {
  try { S.user = JSON.parse(localStorage.getItem('elab_user') || 'null'); } catch { S.user = null; }
  if (!localStorage.getItem('elab_token')) S.needLogin = !!S.user;
  S.snap = { ...blank(), ...(await db.get('kv', 'snap')) };
  S.failed = (await db.get('kv', 'failed')) || [];
  S.conflicts = (await db.get('kv', 'conflicts')) || [];
  S.queue = (await db.all('ops')).sort((a, b) => (a.op < b.op ? -1 : 1));
  S.queue.forEach(apply);
}

let saveTimer = 0;
const saveSnap = () => { clearTimeout(saveTimer); saveTimer = 0; return db.put('kv', 'snap', S.snap).catch(warnStorage); };
const persist = () => { saveTimer = saveTimer || setTimeout(saveSnap, 300); };
window.addEventListener('pagehide', () => { if (saveTimer) saveSnap(); });
let warned = false;
function warnStorage(e) { console.error(e); if (!warned) { warned = true; S.error = t('這台裝置的儲存空間不足，請先不要關閉頁面', 'Device storage is full. Keep this page open.'); changed('sync'); } }

// ---- 在本機套用一個動作 ----
const touch = id => { const e = S.snap.exps[id] || S.snap.checks[id]; if (e) e.updated_at = now(); };
function putEvent(id, ev) {
  const list = (S.snap.events[id] = S.snap.events[id] || []), hit = list.find(x => x.id === ev.eventId);
  if (hit) Object.assign(hit, { name: ev.name, at: ev.at, kind: ev.kind || hit.kind });
  else list.push({ id: ev.eventId, exp_id: id, name: ev.name, at: ev.at || '', kind: ev.kind || '即時', by: S.user?.name });
}
function apply(op) {
  const { exps, data, checks, events } = S.snap, e = exps[op.id];
  if (op.type === 'create') {
    exps[op.clientId] = exps[op.clientId] || { id: op.clientId, client_id: op.clientId, date: op.date, user: op.user, status: op.status, outline: op.outline, purpose: op.purpose, note: op.note, extended_from: op.extendedFrom };
    putEvent(op.clientId, { eventId: op.eventId, name: op.status, at: op.at, kind: op.kind });
  } else if (op.type === 'form') {
    const f = (data[op.form] = data[op.form] || {});
    f[op.id] = { ...f[op.id], ...op.set };
  } else if (op.type === 'exp' && e) Object.assign(e, op.set);
  else if (op.type === 'status' && e) {
    if (op.eventId) putEvent(op.id, { ...op, name: op.to });
    if (op.to === '已死亡' && !e.died_at) e.died_at = op.at;
    if (op.force || (e.status !== '已取消' && (op.to === '已取消' || STATUS.indexOf(op.to) >= STATUS.indexOf(e.status)))) e.status = op.to;
  } else if (op.type === 'event') putEvent(op.id, op);
  else if (op.type === 'eventDelete') events[op.id] = (events[op.id] || []).filter(x => x.id !== op.eventId);
  else if (op.type === 'delete' && e) e.deleted_at = now();
  else if (op.type === 'restore' && e) e.deleted_at = '';
  else if (op.type === 'check') checks[op.id] = { id: op.id, form: op.form, ...checks[op.id], ...op.set };
  else if (op.type === 'attach') {
    const c = checks[op.id]; if (!c) return;
    c.exp_id = op.expId;
    const f = (data[c.form] = data[c.form] || {}), src = f[op.id] || {}, dst = { ...f[op.expId] };
    Object.keys(src).forEach(k => { if (!dst[k]) dst[k] = src[k]; });
    f[op.expId] = dst;
  }
  touch(op.id);
}

// ---- 佇列 ----
const inflight = new Set();
export function push(op) {
  op.op = uid();
  if (op.id) op.id = realId(op.id);
  if (op.expId) op.expId = realId(op.expId);
  apply(op);
  S.queue.push(op);
  db.put('ops', op.op, op).catch(warnStorage);
  persist(); changed('data'); schedule(200);
  return op;
}
/** 改一格就呼叫一次；還沒送出的同一張表單會合併成一個動作 */
export function setValue(id, form, set, newOptions) {
  id = realId(id);
  const cur = S.snap.data[form]?.[id] || {}, keys = Object.keys(set).filter(k => String(cur[k] ?? '') !== String(set[k] ?? ''));
  if (!keys.length) return;
  const last = [...S.queue].reverse().find(o => o.id === id && o.type !== 'attach');
  let op = last && last.type === 'form' && last.form === form && !inflight.has(last.op) ? last : null;
  if (!op) { op = { op: uid(), type: 'form', id, form, set: {}, base: {} }; S.queue.push(op); }
  keys.forEach(k => { if (!(k in op.set)) op.base[k] = cur[k] ?? ''; op.set[k] = set[k]; });
  if (newOptions) op.newOptions = [...(op.newOptions || []), ...newOptions];
  apply({ type: 'form', id, form, set });
  db.put('ops', op.op, op).catch(warnStorage);
  persist(); changed('typing'); schedule(1200);
}
/** 檢查清單的抬頭資料；和表單一樣每打一個字就存 */
export function setCheck(id, form, set) {
  let op = S.queue.find(o => o.id === id && o.type === 'check' && !inflight.has(o.op));
  if (!op) { op = { op: uid(), type: 'check', id, form, set: {} }; S.queue.push(op); }
  Object.assign(op.set, set); apply({ type: 'check', id, form, set });
  db.put('ops', op.op, op).catch(warnStorage);
  persist(); changed('typing'); schedule(1200);
}
export function setExp(id, set) {
  id = realId(id);
  const e = S.snap.exps[id], base = {};
  Object.keys(set).forEach(k => { base[k] = e[k] ?? ''; });
  push({ type: 'exp', id, set, base });
}

let timer, wait = 0, flushing = false;
function schedule(delay) { clearTimeout(timer); timer = setTimeout(flush, Math.max(delay, 0)); changed('sync'); }
export async function flush() {
  if (flushing || !S.queue.length || S.needLogin || !S.user) return;
  if (!navigator.onLine) { S.net = 'offline'; changed('sync'); return; }
  flushing = true; S.net = 'sending'; changed('sync');
  const ops = S.queue.slice(0, 40);
  ops.forEach(o => inflight.add(o.op));
  try {
    const r = await api('v3.batch', { ops });
    for (const res of r.results) await settle(ops.find(o => o.op === res.op), res);
    settled++; wait = 0; S.net = 'idle'; S.error = '';
    persist(); changed('data');
  } catch (e) {
    if (e.code === 'AUTH_REQUIRED') { S.needLogin = true; S.net = 'idle'; changed('data'); }
    else { S.net = 'retry'; S.error = e.message; wait = Math.min(60000, (wait || 1500) * 2); changed('sync'); }
  } finally {
    ops.forEach(o => inflight.delete(o.op));
    flushing = false;
    if (S.queue.length && !S.needLogin) schedule(wait || 100); else changed('sync');
  }
}
async function settle(op, res) {
  if (!op) return;
  S.queue = S.queue.filter(o => o !== op);
  await db.del('ops', op.op);
  if (!res.ok) {
    S.failed.push({ op, message: res.message }); db.put('kv', 'failed', S.failed); S.snap.since = 0; return;
  }
  if (op.type === 'create' && res.id) remap(op.clientId, res.id);
  (res.conflicts || []).forEach(c => {
    S.conflicts.push({ ...c, id: op.id, form: op.form, type: op.type });
    if (op.type === 'form') S.snap.data[op.form][op.id][c.key] = c.theirs; else if (S.snap.exps[op.id]) S.snap.exps[op.id][c.key] = c.theirs;
  });
  if (res.conflicts) db.put('kv', 'conflicts', S.conflicts);
}
/** 離線建立的實驗拿到正式編號後，把暫時編號全部換掉 */
function remap(from, to) {
  if (from === to || !S.snap.exps[from]) return;
  const s = S.snap;
  s.exps[to] = { ...s.exps[from], id: to }; delete s.exps[from];
  if (s.events[from]) { s.events[to] = s.events[from].map(e => ({ ...e, exp_id: to })); delete s.events[from]; }
  Object.values(s.data).forEach(f => { if (f[from]) { f[to] = f[from]; delete f[from]; } });
  Object.values(s.checks).forEach(c => { if (c.exp_id === from) c.exp_id = to; });
  S.queue.forEach(o => { if (o.id === from) o.id = to; if (o.expId === from) o.expId = to; if (o.id === to || o.expId === to) db.put('ops', o.op, o); });
  S.remapped = { ...S.remapped, [from]: to };
  if (location.hash.includes(from)) history.replaceState(null, '', location.hash.replace(from, to));
}
export const realId = id => S.remapped?.[id] || (String(id).startsWith('NEW-') && Object.values(S.snap.exps).find(e => e.client_id === id && e.id !== id)?.id) || id;

export function retryFailed(i) { const [f] = S.failed.splice(i, 1); db.put('kv', 'failed', S.failed); if (f) { delete f.op.op; push(f.op); } }
export function dropFailed(i) { S.failed.splice(i, 1); db.put('kv', 'failed', S.failed); sync(true); changed('data'); }
export function resolveConflict(i, mine) {
  const [c] = S.conflicts.splice(i, 1); db.put('kv', 'conflicts', S.conflicts);
  if (mine) { if (c.type === 'form') setValue(c.id, c.form, { [c.key]: c.mine }); else setExp(c.id, { [c.key]: c.mine }); }
  changed('data');
}

// ---- 讀取 ----
let syncing = null;
export function sync(full = false) {
  if (syncing) return syncing;
  if (!S.user || S.needLogin) return Promise.resolve();
  return (syncing = doSync(full).finally(() => { syncing = null; }));
}
let settled = 0; // 每處理完一批寫入就加一
async function doSync(full) {
  const s = S.snap, before = settled;
  try {
    const r = await api('v3.sync', { since: full ? 0 : s.since, configVersion: s.config && !full ? s.config.version : '' });
    if (before !== settled) return doSync(full); // 讀取途中剛好有寫入完成，這份可能是舊的，重讀
    if (r.token) localStorage.setItem('elab_token', r.token);
    S.admin = { is: r.isAdmin, legacyOn: r.legacyOn }; S.user.role = r.role;
    if (r.config) s.config = r.config;
    if (r.people) s.people = r.people;
    s.since = r.serverTime; s.syncedAt = Date.now();
    if (!r.unchanged) {
      if (r.full) { s.exps = {}; s.events = {}; s.data = {}; s.checks = {}; }
      r.exps.forEach(e => { s.exps[e.id] = e; s.events[e.id] = []; });
      r.checks.forEach(c => { s.checks[c.id] = c; });
      r.events.forEach(e => { (s.events[e.exp_id] = s.events[e.exp_id] || []).push(e); });
      Object.keys(r.data).forEach(f => { s.data[f] = { ...s.data[f], ...r.data[f] }; });
      S.queue.forEach(apply); // 還沒送出的修改疊回去，畫面不會跳回舊值
    }
    S.error = ''; if (S.net !== 'sending') S.net = 'idle';
    if (S.user) await saveSnap(); changed(r.unchanged && !r.config ? 'sync' : 'data');
  } catch (e) {
    if (e.code === 'AUTH_REQUIRED') { S.needLogin = true; changed('data'); return; }
    S.error = e.message; if (S.net !== 'sending') S.net = navigator.onLine ? 'retry' : 'offline';
    changed(s.config ? 'sync' : 'data');
    if (full) throw e;
  }
}

// ---- 登入 ----
export async function login(name, password) {
  const r = await api('v3.login', { name, password });
  if (S.user && S.user.name !== r.user.name) {
    if (S.queue.length) throw new ApiError('PENDING_OPS', t(`這台裝置還有 ${S.user.name} 沒送出的紀錄，請先用 ${S.user.name} 登入`, `Unsent entries belong to ${S.user.name}. Sign in as them first.`));
    S.snap = blank();
  }
  S.user = r.user; S.needLogin = false;
  localStorage.setItem('elab_token', r.token);
  localStorage.setItem('elab_user', JSON.stringify(r.user));
  localStorage.setItem('elab_lastname', r.user.name);
  await sync(!S.snap.config); schedule(0); changed('data');
}
export async function logout() {
  try { await api('v3.logout', {}, 8000); } catch { /* 離線也允許登出 */ }
  ['elab_token', 'elab_user', 'elabnote_user', 'elabnote_token'].forEach(k => localStorage.removeItem(k));
  S.user = null; S.snap = blank(); S.queue = []; S.failed = []; S.conflicts = []; S.needLogin = false;
  await Promise.all(['kv', 'ops', 'files'].map(db.clear));
  changed('data');
}

window.addEventListener('online', () => { wait = 0; schedule(0); sync(); });
window.addEventListener('offline', () => { S.net = 'offline'; changed('sync'); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { schedule(0); sync(); } });
setInterval(() => { if (document.visibilityState === 'visible' && !S.queue.length) sync(); }, 60000);
