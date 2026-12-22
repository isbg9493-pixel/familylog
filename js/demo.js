// 체험 모드용 예시 기록 — 실제 가족 정보가 아니라 지어낸 값이다.
import { S, savePerson, saveMed, saveRecord, peopleList } from "./state.js";
import { DAY, HOUR, MIN, startOfDay } from "./util.js";

export function seedDemo() {
  if (S.mode !== "local") return;
  const now = Date.now(), d0 = startOfDay(now);
  const y = new Date(now).getFullYear(), mo = new Date(now).getMonth() + 1;
  const baby = savePerson({ nick: "콩이", emoji: "🐥", kind: "baby", order: 1, by: mo > 8 ? y : y - 1, bm: ((mo - 8 + 11) % 12) + 1 });
  const kid = savePerson({ nick: "첫째", emoji: "🐰", kind: "kid", order: 2, by: y - 5, bm: 3 });
  const dad = savePerson({ nick: "아빠", emoji: "🐻", kind: "adult", order: 3 });
  const fever = saveMed({ name: "해열제", dose: "4ml", pid: baby, daily: false, gapH: 4, fever: true });
  const vita = saveMed({ name: "비타민", dose: "1알", pid: dad, daily: true });
  const rec = (pid, type, at, o = {}) => at < now && saveRecord({ pid, type, at, ...o });
  for (let i = 13; i >= 0; i--) {
    const d = d0 - i * DAY, wob = (n) => Math.round(Math.sin(i * 1.7 + n) * 20);
    [7, 10.5, 14, 17.5, 21].forEach((h, k) => rec(baby, "meal", d + h * HOUR + wob(k) * MIN, { kind: "분유", amt: 150 + wob(k), unit: "ml" }));
    [7.3, 9.5, 12, 15, 18, 21.2].forEach((h, k) => rec(baby, "diaper", d + h * HOUR + wob(k) * MIN, { pee: true, poo: k === 1 || (k === 4 && i % 2 === 0), state: "보통" }));
    rec(baby, "sleep", d + 12.5 * HOUR, { end: d + 14 * HOUR + wob(1) * MIN });
    rec(baby, "sleep", d - 3 * HOUR, { end: d + 6.5 * HOUR + wob(2) * MIN });
    rec(kid, "sleep", d - 2.5 * HOUR, { end: d + 7 * HOUR + wob(3) * MIN });
    rec(kid, "meal", d + 8 * HOUR, { kind: "밥", amt: i % 3 ? "보통" : "조금" });
    rec(kid, "meal", d + 18.5 * HOUR, { kind: "밥", amt: "보통" });
    if (i !== 4 && i !== 9) rec(dad, "med", d + 8 * HOUR + wob(4) * MIN, { mid: vita, name: "비타민", dose: "1알" });
  }
  const t = [[50, 37.4], [44, 38.3], [40, 38.9], [34, 38.1], [26, 38.6], [20, 37.9], [8, 37.6], [2, 37.2]];
  t.forEach(([h, v]) => rec(baby, "temp", now - h * HOUR, { v, site: "귀" }));
  [44, 39.5, 26].forEach((h) => rec(baby, "med", now - h * HOUR + 5 * MIN, { mid: fever, name: "해열제", dose: "4ml" }));
  rec(baby, "med", now - 2.5 * HOUR, { mid: fever, name: "해열제", dose: "4ml" });
  rec(baby, "symptom", now - 43 * HOUR, { tags: ["콧물", "기침"], memo: "밤에 기침이 잦음" });
  rec(baby, "symptom", now - 20 * HOUR, { tags: ["콧물"] });
  rec(baby, "hospital", now - 30 * HOUR, { memo: "감기 진료, 3일 뒤 다시 방문" });
  rec(baby, "growth", now - 40 * DAY, { h: 70.5, w: 8.6 });
  rec(baby, "growth", now - 5 * DAY, { h: 72, w: 9.1 });
  rec(kid, "temp", now - 5 * HOUR, { v: 36.6, site: "이마" });
  if (!S.sel) S.sel = peopleList()[0]?.id;
}
