// 共用小工具：文字、時間、HTML、瀏覽器資料庫、後端連線
export const API_URL = 'https://script.google.com/macros/s/AKfycbwvsd4fRN4qgWBL2ku7E_r-DekIiVtikpvjyVLRqOiGWPPb1sts3Mj10bMiX9n_zoO1tw/exec';

export const prefs = { lang: localStorage.getItem('elab_lang') || 'ZH' };
export const t = (zh, en) => (prefs.lang === 'EN' && en ? en : zh);
export const nameOf = o => (o ? t(o.label || o.name || '', o.label_en || o.name_en) : '');
export function setLang(l) { prefs.lang = l; localStorage.setItem('elab_lang', l); document.documentElement.lang = l === 'EN' ? 'en' : 'zh-Hant'; }

// ---- 時間：一律用台北時間的「yyyy-MM-dd HH:mm:ss」 ----
const pad = n => String(n).padStart(2, '0');
export function fmt(ms) {
  const d = new Date(ms + 8 * 36e5);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}
export const now = () => fmt(Date.now());
export const today = (offset = 0) => fmt(Date.now() + offset * 864e5).slice(0, 10);
export const ms = s => (s && s.length >= 16 ? Date.parse(s.replace(' ', 'T') + '+08:00') : NaN);
export const hm = s => (s ? s.slice(11, 16) : '');
export function dayLabel(d) {
  if (d === today()) return t('今天', 'Today');
  if (d === today(1)) return t('明天', 'Tomorrow');
  if (d === today(-1)) return t('昨天', 'Yesterday');
  return d.slice(0, 4) === today().slice(0, 4) ? d.slice(5).replace('-', '/') : d.replace(/-/g, '/');
}
export function clock(sec) {
  sec = Math.max(0, Math.floor(sec));
  return `${Math.floor(sec / 3600)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;
}
export function duration(a, b) {
  const m = Math.round((ms(b) - ms(a)) / 6e4);
  if (!(m >= 0)) return '';
  return m < 60 ? t(`${m} 分鐘`, `${m} min`) : t(`${Math.floor(m / 60)} 小時 ${m % 60} 分`, `${Math.floor(m / 60)} h ${m % 60} min`);
}

let seq = 0;
export const uid = () => Date.now().toString(36).padStart(9, '0') + (seq = (seq + 1) % 1296).toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 7);

// ---- HTML：預設跳脫所有文字 ----
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const out = v => (v instanceof Html ? v.s : Array.isArray(v) ? v.map(out).join('') : v === false || v === null || v === undefined ? '' : esc(v));
export const html = (st, ...v) => new Html(st.reduce((a, s, i) => a + s + (i < v.length ? out(v[i]) : ''), ''));

// ---- IndexedDB：草稿、待上傳的動作與檔案都放這裡，關掉頁面也不會不見 ----
let dbp;
const open = () => dbp || (dbp = new Promise((ok, no) => {
  const r = indexedDB.open('elabnote', 1);
  r.onupgradeneeded = () => ['kv', 'ops', 'files'].forEach(s => r.result.createObjectStore(s));
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
}));
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const x = db.transaction(store, mode), req = fn(x.objectStore(store));
    x.oncomplete = () => ok(req && req.result);
    x.onerror = x.onabort = () => no(x.error);
  });
}
export const db = {
  get: (s, k) => tx(s, 'readonly', o => o.get(k)),
  all: s => tx(s, 'readonly', o => o.getAll()),
  put: (s, k, v) => tx(s, 'readwrite', o => o.put(v, k)),
  del: (s, k) => tx(s, 'readwrite', o => o.delete(k)),
  clear: s => tx(s, 'readwrite', o => o.clear())
};

// ---- 後端 ----
export class ApiError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
export async function api(action, payload = {}, timeout = 60000) {
  const token = localStorage.getItem('elab_token') || '';
  const body = JSON.stringify({ action, token, ...payload });
  let json;
  if (window.ELAB_TRANSPORT) json = await window.ELAB_TRANSPORT(body);
  else {
    const c = new AbortController(), timer = setTimeout(() => c.abort(), timeout);
    let res;
    try {
      // text/plain 不會觸發瀏覽器的預先檢查，Apps Script 才收得到
      res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, signal: c.signal });
      json = JSON.parse(await res.text());
    } catch (e) {
      throw new ApiError('NETWORK', res ? t('伺服器回應不正常，稍後會再試', 'Unexpected server response') : t('連不上網路，內容已存在這台裝置', 'Offline. Your input is kept on this device.'));
    } finally { clearTimeout(timer); }
  }
  if (json.status !== 'success') {
    if (json.code === 'UNKNOWN_ACTION') throw new ApiError('OLD_BACKEND', t('後端程式還沒更新到新版，請先完成部署', 'The backend has not been updated yet'));
    throw new ApiError(json.code || 'SERVER_ERROR', json.message || t('伺服器處理失敗', 'Server error'));
  }
  return json;
}
