// 아팠던 기간 묶기 — 고열 기준 이상의 체온이나 증상 기록이 있는 날을 이어 붙여 한 묶음으로 본다.
// 기록에서 센 사실만 쓴다(며칠, 최고 체온, 약 횟수, 증상). 병 이름을 짐작하지 않는다.
import { S, recsOf, medsFor } from "./state.js";
import { tempBands } from "./types.js";
import { startOfDay, DAY } from "./util.js";

const GAP_DAYS = 2; // 이틀까지 비어도 같은 묶음으로 본다

export function episodes(pid) {
  const high = tempBands(S.meta).high;
  const all = recsOf(pid);
  const sick = all.filter((r) => (r.type === "temp" && Number(r.v) >= high) || (r.type === "symptom" && (r.tags || []).length));
  const days = [...new Set(sick.map((r) => startOfDay(r.at)))].sort((a, b) => a - b);
  const feverMeds = new Set(medsFor(pid).filter((m) => m.fever).map((m) => m.id));
  const out = [];
  let cur = null;
  for (const d of days) {
    if (cur && d - cur.end <= (GAP_DAYS + 1) * DAY) cur.end = d;
    else { cur = { pid, start: d, end: d }; out.push(cur); }
  }
  for (const e of out) {
    const inR = all.filter((r) => r.at >= e.start && r.at < e.end + DAY);
    const temps = inR.filter((r) => r.type === "temp").map((r) => Number(r.v));
    e.days = Math.round((e.end - e.start) / DAY) + 1;
    e.maxTemp = temps.length ? Math.max(...temps) : null;
    e.feverDays = new Set(inR.filter((r) => r.type === "temp" && Number(r.v) >= high).map((r) => startOfDay(r.at))).size;
    e.feverMedCount = inR.filter((r) => r.type === "med" && feverMeds.has(r.mid)).length;
    const counts = {};
    inR.filter((r) => r.type === "symptom").forEach((r) => (r.tags || []).forEach((t) => (counts[t] = (counts[t] || 0) + 1)));
    e.tags = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([t]) => t);
    e.visits = inR.filter((r) => r.type === "hospital").length;
    e.ongoing = Date.now() - e.end < (GAP_DAYS + 1) * DAY;
  }
  return out.reverse(); // 최근 것부터
}
