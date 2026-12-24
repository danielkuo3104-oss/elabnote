// 實驗流程：目前狀態 → 下一步。死亡是一個獨立狀態，不會再把後面的步驟拉回來。
import { t, now, uid, today, ms } from './core.js';
import { S, push } from './store.js';

export const EN = { 已預約: 'Reserved', 準備中: 'Preparing', 準備完成: 'Ready', 手術中: 'Surgery', 休息中: 'Resting', 訊號蒐集中: 'Recording', 訊號蒐集完成: 'Recorded', 已死亡: 'Deceased', 犧牲中: 'Sacrificing', 實驗善後: 'Clean-up', 實驗完成: 'Completed', 已取消: 'Cancelled' };
export const st = s => t(s, EN[s]);
export const isOpen = e => !e.deleted_at && !['實驗完成', '已取消'].includes(e.status);
export const isLate = e => isOpen(e) && e.date < today();
export const exps = () => Object.values(S.snap.exps).filter(e => !e.deleted_at);
export const eventsOf = id => (S.snap.events[id] || []).slice().sort((a, b) => (a.at || '9').localeCompare(b.at || '9'));
export const eventAt = (id, name) => eventsOf(id).find(e => e.name === name && e.at)?.at;

/** 準備清單：實驗已有資料的那張優先；控制組用無探頭版 */
export function prepForm(e) {
  const forms = ['prep_probe', 'prep_plain'].filter(f => S.snap.config.forms.some(x => x.form === f));
  return forms.find(f => S.snap.data[f]?.[e.id]) || (/控制組|control/i.test(e.purpose || '') && forms[1]) || forms[0];
}
const A = (label, en, o) => ({ label: t(label, en), ...o });
/** 每個狀態最重要的一件事放第一個 */
export function nextSteps(e) {
  const dead = A('大鼠死亡', 'Rat died', { to: '已死亡', danger: 1, confirm: 1 }), keep = A('保留延伸（不犧牲）', 'Keep for extension', { keep: 1 });
  switch (e.status) {
    case '已預約': return [A('開始準備', 'Start preparing', { to: '準備中', form: prepForm(e) }), A('已準備好', 'Already prepared', { to: '準備完成' })];
    case '準備中': return [A('填準備清單', 'Open checklist', { form: prepForm(e) }), A('準備完成', 'Preparation done', { to: '準備完成' })];
    case '準備完成': return [A('開始手術', 'Start surgery', { to: '手術中' }), A('準備清單', 'Checklist', { form: prepForm(e) }), A('接續同一隻大鼠', 'Continue same rat', { extend: 1 })];
    case '手術中': return [A('結束手術', 'End surgery', { end: 1 }), A('手術紀錄', 'Surgery record', { form: 'surgery' })];
    case '休息中': return [A('開始蒐集訊號', 'Start recording', { to: '訊號蒐集中', form: 'signal' }), A('手術紀錄', 'Surgery record', { form: 'surgery' }), A('跳過，直接犧牲', 'Skip to sacrifice', { to: '犧牲中', form: 'sacrifice' }), dead];
    case '訊號蒐集中': return [A('蒐集完成', 'Recording done', { to: '訊號蒐集完成' }), A('訊號紀錄', 'Signal record', { form: 'signal' }), dead];
    case '訊號蒐集完成': return [A('開始犧牲', 'Start sacrifice', { to: '犧牲中', form: 'sacrifice' }), A('訊號紀錄', 'Signal record', { form: 'signal' }), keep, dead];
    case '已死亡': return [A('進入善後', 'Go to clean-up', { to: '實驗善後', form: 'cleanup' }), A('記錄組織保存', 'Record tissue', { form: 'sacrifice' })];
    case '犧牲中': return [A('犧牲完成，進入善後', 'Done, go to clean-up', { to: '實驗善後', form: 'cleanup' }), A('犧牲與組織', 'Sacrifice record', { form: 'sacrifice' }), keep];
    case '實驗善後': return [A('填善後清單', 'Open clean-up list', { form: 'cleanup' }), A('完成實驗', 'Finish experiment', { to: '實驗完成' })];
    default: return [];
  }
}
/** 在表單頁按「完成」之後要做什麼 */
export function doneStep(e, form) {
  if (/^prep_/.test(form) && ['已預約', '準備中'].includes(e.status)) return A('準備完成', 'Preparation done', { to: '準備完成' });
  if (form === 'surgery' && e.status === '手術中') return A('結束手術', 'End surgery', { end: 1 });
  if (form === 'signal' && e.status === '訊號蒐集中') return A('蒐集完成', 'Recording done', { to: '訊號蒐集完成' });
  if (form === 'sacrifice' && ['犧牲中', '已死亡'].includes(e.status)) return A('進入善後', 'Go to clean-up', { to: '實驗善後', form: 'cleanup' });
  if (form === 'cleanup' && e.status === '實驗善後') return A('完成實驗', 'Finish experiment', { to: '實驗完成' });
  return null;
}
/** 改狀態並記下時間；回傳可用來復原的資訊 */
export function setStatus(id, to, at = now(), kind = '即時', force = false) {
  const prev = S.snap.exps[id].status, eventId = 'E-' + uid();
  push({ type: 'status', id, to, at, kind, eventId, force });
  return { id, prev, eventId, name: to, died: to === '已死亡' };
}
export function undo(u) {
  push({ type: 'eventDelete', id: u.id, eventId: u.eventId });
  if (u.died) { const e = S.snap.exps[u.id]; push({ type: 'exp', id: u.id, set: { died_at: '' }, base: { died_at: e.died_at } }); }
  push({ type: 'status', id: u.id, to: u.prev, force: true });
}
export const surgeryRunning = () => exps().filter(e => e.status === '手術中').map(e => ({ e, from: eventAt(e.id, '手術中') })).filter(x => x.from && Date.now() - ms(x.from) < 24 * 36e5);
export function surgeryTime(id) {
  const a = eventAt(id, '手術中'), b = eventAt(id, '休息中') || eventAt(id, '已死亡');
  return a && b && b > a ? [a, b] : null;
}
