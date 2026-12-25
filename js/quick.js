// 한 번에 기록하기 — 길게 누르기(홈)와 보드 모드에서 쓴다. 입력창 없이 '지난번과 같게' 저장한다.
import { S, lastOf, recsOf, saveRecord, deleteRecord, setUI } from "./state.js";
import { TYPES, isFeeding } from "./types.js";
import { toast, openRecord } from "./views/sheet.js";
import { fmtDur } from "./util.js";

const flash = (id) => { setUI({ flash: id }); setTimeout(() => { if (S.flash === id) setUI({ flash: null }); }, 2600); };
const nick = (pid) => S.people[pid]?.nick || "";

// 아기 수유: 누르면 0ml로 먼저 기록(먹기 시작). 다 먹으면 그 기록을 열어 양과 끝난 시각을 넣는다.
export const isBaby = (pid) => S.people[pid]?.kind === "baby";
export const feedingOf = (pid) => { const r = lastOf(pid, "meal"); return isFeeding(r) ? r : null; };
export function startFeed(pid) {
  const kind = recsOf(pid, "meal").find((r) => r.unit === "ml")?.kind || "분유";
  const id = saveRecord({ type: "meal", pid, at: Date.now(), kind, amt: 0, unit: "ml" });
  flash(id);
  toast(nick(pid) + " · " + kind + " 먹기 시작", "되돌리기", () => deleteRecord(id));
}
export const finishFeed = (pid) => { const r = feedingOf(pid); if (r) openRecord("meal", pid, { ...r, end: Date.now(), amt: "" }); };

// 식사: 지난번과 같은 종류·양. 지난 기록이 없으면 입력창을 연다.
export function quickMeal(pid) {
  const last = recsOf(pid, "meal").find((r) => r.unit !== "ml" || Number(r.amt) > 0);
  if (!last) return openRecord("meal", pid);
  const id = saveRecord({ type: "meal", pid, at: Date.now(), kind: last.kind, amt: last.amt, unit: last.unit });
  flash(id);
  toast(nick(pid) + " · " + (last.kind || "식사") + (last.amt ? " " + last.amt + (last.unit || "") : "") + " 기록했어요", "되돌리기", () => deleteRecord(id));
}
// 기저귀: what = "pee" | "poo"
// what = "pee" | "poo" | "both", color = 대변 색 이름(없어도 됨)
export function quickDiaper(pid, what = "pee", color = "") {
  const poo = what !== "pee";
  const id = saveRecord({ type: "diaper", pid, at: Date.now(), pee: what !== "poo", poo, color: poo ? color : "" });
  flash(id);
  toast(nick(pid) + " · " + (what === "both" ? "소변 + 대변" : poo ? "대변" : "소변") + (poo && color ? " (" + color + ")" : "") + " 기록했어요", "되돌리기", () => deleteRecord(id));
}
// 수면: 자는 중이면 '일어남', 아니면 '잠듦'
export function quickSleep(pid) {
  const last = lastOf(pid, "sleep"), now = Date.now();
  if (last && !last.end) {
    const { id, ...body } = last;
    saveRecord({ id, ...body, end: now });
    flash(id);
    toast(nick(pid) + " · 일어났어요 (" + fmtDur(now - last.at) + ")", "되돌리기", () => saveRecord({ id, ...body, end: 0 }));
  } else {
    const id = saveRecord({ type: "sleep", pid, at: now, end: 0 });
    flash(id);
    toast(nick(pid) + " · 잠들었어요", "되돌리기", () => deleteRecord(id));
  }
}
// 홈에서 타일을 길게 눌렀을 때. 바로 기록할 수 없는 종류는 false.
export function quickFor(type, pid) {
  if (type === "meal") quickMeal(pid);
  else if (type === "diaper") { const last = lastOf(pid, "diaper"); quickDiaper(pid, last && last.poo && !last.pee ? "poo" : "pee"); }
  else if (type === "sleep") quickSleep(pid);
  else return false;
  return true;
}
export const QUICK_TYPES = ["meal", "diaper", "sleep"];
export const quickHint = (type, pid) => {
  const last = lastOf(pid, type);
  if (type === "meal") return last ? TYPES.meal.summary(last) : "";
  return "";
};
