// 작은 도우미 함수 모음
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const MIN = 60000, HOUR = 3600000, DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");

export function newId() {
  const t = Date.now().toString(36);
  const r = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => (b % 36).toString(36)).join("");
  return t + r;
}
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // 헷갈리는 0·O·1·I·L 제외
export function randCode(len) {
  return [...crypto.getRandomValues(new Uint8Array(len))].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
}

export function startOfDay(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
export function dayKey(ts) { const d = new Date(ts); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

export function fmtTime(ts) {
  const d = new Date(ts), h = d.getHours();
  return (h < 12 ? "오전 " : "오후 ") + (h % 12 || 12) + ":" + pad(d.getMinutes());
}
const WD = ["일", "월", "화", "수", "목", "금", "토"];
export function fmtDay(ts, now = Date.now()) {
  const diff = Math.round((startOfDay(now) - startOfDay(ts)) / DAY);
  const d = new Date(ts);
  const base = (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + WD[d.getDay()] + "요일";
  if (diff === 0) return "오늘 · " + base;
  if (diff === 1) return "어제 · " + base;
  return base;
}
export function fmtShortDay(ts) { const d = new Date(ts); return (d.getMonth() + 1) + "/" + d.getDate(); }

export function fmtDur(ms) {
  const m = Math.max(0, Math.round(ms / MIN));
  if (m < 60) return m + "분";
  const h = Math.floor(m / 60), r = m % 60;
  if (h < 48) return r ? h + "시간 " + r + "분" : h + "시간";
  return Math.floor(h / 24) + "일";
}
export function ago(ts, now = Date.now()) {
  const diff = now - ts;
  if (diff < -MIN) return fmtTime(ts) + " 예정";
  if (diff < MIN) return "방금";
  return fmtDur(diff) + " 전";
}
// <input type="datetime-local"> 값 <-> 시각
export function toLocalInput(ts) {
  const d = new Date(ts);
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
}
export function fromLocalInput(v) { const t = new Date(v).getTime(); return Number.isFinite(t) ? t : Date.now(); }
export const round1 = (n) => Math.round(n * 10) / 10;
export const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
// "2시간 전에" / "방금" — 뒤에 '먹었어요' 같은 말을 붙일 때 쓴다.
export function agoAt(ts, now = Date.now()) { const a = ago(ts, now); return a === "방금" ? a : a + "에"; }
