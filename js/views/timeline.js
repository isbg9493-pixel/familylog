// 타임라인 — 날짜별 전체 기록. 사람·종류로 걸러 본다.
import { S, recs } from "../state.js";
import { TYPES, TYPE_KEYS } from "../types.js";
import { fmtDay, dayKey } from "../util.js";
import { peopleBar, recordRow } from "./common.js";
import { openRecord } from "./sheet.js";

const F = { pid: "all", type: "all", limit: 120 };
export function setTimelineFilter(pid, type) { F.pid = pid; F.type = type; F.limit = 120; }

export function renderTimeline(el) {
  if (F.pid !== "all" && !S.people[F.pid]) F.pid = "all";
  const list = recs().filter((r) => S.people[r.pid] && (F.pid === "all" || r.pid === F.pid) && (F.type === "all" || r.type === F.type));
  const shown = list.slice(0, F.limit);
  let html = "", lastKey = "", open = false;
  for (const r of shown) {
    const k = dayKey(r.at);
    if (k !== lastKey) { html += (open ? "</div></div>" : "") + `<div class="daylabel">${fmtDay(r.at)}</div><div class="card"><div class="rows">`; open = true; lastKey = k; }
    html += recordRow(r, F.pid === "all");
  }
  if (open) html += "</div></div>";
  const filters = `<div class="chips" style="padding:0 4px 4px">${[["all", "전체"], ...TYPE_KEYS.map((k) => [k, TYPES[k].label])].map(([k, label]) => `<button class="chip" data-ftype="${k}" aria-pressed="${F.type === k}">${label}</button>`).join("")}</div>`;
  el.innerHTML = `<div class="narrow"><div class="head"><h1>타임라인</h1></div>${peopleBar(true, F.pid)}${filters}
    ${shown.length ? html : `<div class="card empty" style="margin-top:12px">조건에 맞는 기록이 없어요.</div>`}
    ${list.length > shown.length ? `<div style="text-align:center;margin-top:14px"><button class="btn" data-more>이전 기록 더 보기</button></div>` : ""}</div>`;
  el.onclick = (e) => {
    const t = e.target.closest("[data-person],[data-ftype],[data-rec],[data-more]"); if (!t) return;
    const d = t.dataset;
    if (d.person) { F.pid = d.person; F.limit = 120; renderTimeline(el); }
    else if (d.ftype) { F.type = d.ftype; F.limit = 120; renderTimeline(el); }
    else if ("more" in d) { F.limit += 200; renderTimeline(el); }
    else if (d.rec) { const r = recs().find((x) => x.id === d.rec); if (r) openRecord(r.type, r.pid, r); }
  };
}
