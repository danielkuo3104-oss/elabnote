// 檔案上傳：先存在這台裝置，再分段送到雲端硬碟。斷線、關頁面都會從中斷的地方接著傳。
import { api, db, uid, t } from './core.js';
import { S, changed, realId } from './store.js';

const CHUNK = 4 * 1024 * 1024;
export const uploads = { list: [], remote: {} };
const save = f => db.put('files', f.id, f);

export async function loadUploads() {
  uploads.list = ((await db.all('files')) || []).filter(f => f.status !== 'done');
  uploads.list.forEach(f => { if (f.status === 'stop') return; f.status = 'wait'; });
  run();
}
export async function addFiles(exp, files) {
  const empty = [];
  for (const file of files) {
    if (!file.size) { empty.push(file.name); continue; }
    if (uploads.list.some(f => f.exp === exp && f.name === file.name && f.size === file.size && f.status !== 'done')) continue;
    const f = { id: 'U-' + uid(), exp, name: file.name, size: file.size, mime: file.type || 'application/octet-stream', blob: file, received: 0, status: 'wait', error: '' };
    uploads.list.push(f);
    // 空間不夠存整個檔案時仍可直接上傳，只是關掉頁面後要重選檔案
    try { await save(f); } catch { f.volatile = true; }
  }
  changed('files'); run();
  return empty;
}
export function retry(id) { const f = uploads.list.find(x => x.id === id); if (f) { f.status = 'wait'; f.error = ''; f.tries = 0; run(); changed('files'); } }
export function cancel(id) { const f = uploads.list.find(x => x.id === id); if (f) f.cancelled = true; uploads.list = uploads.list.filter(x => x.id !== id); db.del('files', id); changed('files'); }

const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });

let running = false, timer;
export async function run() {
  if (running) return;
  clearTimeout(timer); running = true;
  try {
    for (;;) {
      if (!navigator.onLine || !S.user || S.needLogin) break;
      const f = uploads.list.find(x => x.status === 'wait' && !(x.next > Date.now()) && !realId(x.exp).startsWith('NEW-'));
      if (!f) break;
      f.exp = realId(f.exp);
      try { await send(f); } catch (e) {
        if (f.cancelled) continue;
        f.error = e.message;
        if (e.name === 'NotReadableError' || e.name === 'NotFoundError') { f.status = 'stop'; f.error = t('讀不到檔案，請重新選擇', 'Cannot read the file. Choose it again.'); }
        else if (['BAD_REQUEST', 'TOO_LARGE', 'FORBIDDEN', 'NOT_FOUND', 'DELETED'].includes(e.code)) f.status = 'stop';
        else if (e.code === 'AUTH_REQUIRED') { S.needLogin = true; changed('data'); }
        else {
          if (e.code === 'UPLOAD_EXPIRED') { const old = f.id; f.id = 'U-' + uid(); f.received = 0; db.del('files', old); }
          f.tries = (f.tries || 0) + 1; f.next = Date.now() + Math.min(60000, 2000 * 2 ** f.tries);
        }
        save(f).catch(() => {}); changed('files');
      }
    }
  } finally {
    running = false;
    const wait = uploads.list.filter(f => f.status === 'wait').map(f => f.next || 0);
    if (wait.length) timer = setTimeout(run, Math.max(1500, Math.min(...wait) - Date.now()));
  }
}
async function send(f) {
  const small = f.size <= CHUNK, base = { uploadId: f.id };
  // 每次都先問後端收到哪裡，再從那裡接著送
  let r = await api('v3.uploadStart', { ...base, id: f.exp, name: f.name, size: f.size, mime: f.mime, ...(small && { data: await b64(f.blob) }) }, 180000);
  while (!r.done) {
    if (f.cancelled) return;
    f.received = r.received; f.error = ''; f.tries = 0; save(f).catch(() => {}); changed('files');
    r = await api('v3.uploadChunk', { ...base, offset: f.received, data: await b64(f.blob.slice(f.received, f.received + CHUNK)) }, 180000);
  }
  f.status = 'done'; f.exists = !!r.exists; f.received = f.size; f.error = ''; delete f.blob;
  if (S.snap.exps[f.exp]) S.snap.exps[f.exp].folder = r.folderUrl;
  delete uploads.remote[f.exp];
  await db.del('files', f.id); changed('files');
}
export async function listFiles(id) {
  uploads.remote[id] = { loading: true }; changed('files');
  try { uploads.remote[id] = await api('v3.files', { id }); } catch (e) { delete uploads.remote[id]; throw e; } finally { changed('files'); }
}
window.addEventListener('online', () => { uploads.list.forEach(f => { f.next = 0; }); run(); });
window.addEventListener('beforeunload', e => { if (uploads.list.some(f => f.volatile && f.status === 'wait')) { e.preventDefault(); e.returnValue = ''; } });
