// 여러 화면이 함께 쓰는 조각
import { S, peopleList } from "../state.js";
import { TYPES, icon, ageLabel, tempBand } from "../types.js";
import { esc, fmtTime } from "../util.js";

export function peopleBar(extraAll = false, selected = S.sel, withAdd = false) {
  const list = peopleList();
  if (!list.length) return "";
  const all = extraAll ? `<button class="person" data-person="all" aria-pressed="${selected === "all"}"><span class="avatar">👪</span>모두</button>` : "";
  return `<div class="people" role="group" aria-label="가족 구성원">${all}${list.map((p) => `<button class="person" data-person="${p.id}" aria-pressed="${p.id === selected}"><span class="avatar">${esc(p.emoji || "🙂")}</span>${esc(p.nick)}${ageLabel(p) ? `<small>${ageLabel(p)}</small>` : ""}</button>`).join("")}${withAdd ? `<button class="person add" data-addperson><span class="avatar">${icon("plus")}</span>추가</button>` : ""}</div>`;
}
export function bandBadge(v) { const b = tempBand(Number(v), S.meta); return `<span class="badge"><i class="banddot ${b.key}"></i>${b.label}</span>`; }
export const typeChip = (type, sm = true) => `<span class="chip-ic ${sm ? "sm" : ""}" style="--c:var(--c-${type})">${icon(type)}</span>`;

export function recordRow(r, showPerson = false) {
  const p = S.people[r.pid];
  const mine = S.members[S.uid]?.nick;
  const sub = [showPerson && p ? esc(p.nick) : "", r.memo ? esc(r.memo) : "", r.byNick && r.byNick !== mine ? esc(r.byNick) + " 기록" : ""].filter(Boolean).join(" · ");
  return `<button class="tl" data-rec="${r.id}" style="--c:var(--c-${r.type})"><span class="tt">${fmtTime(r.at)}</span><span class="td"></span><span class="tm"><b>${TYPES[r.type].label}</b>${TYPES[r.type].summary(r)}${r.type === "temp" ? bandBadge(r.v) : ""}${sub ? ` <span class="t2">· ${sub}</span>` : ""}</span></button>`;
}
