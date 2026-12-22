// 여러 화면이 함께 쓰는 조각
import { S, peopleList } from "../state.js";
import { TYPES, icon, ageLabel, tempBand } from "../types.js";
import { esc, fmtTime } from "../util.js";

// 맨 위 가족 탭 — 누르면 아래 내용이 그 사람 것으로 바뀐다.
export function peopleBar(extraAll = false, selected = S.sel, withAdd = false) {
  const list = peopleList();
  if (!list.length) return "";
  const tab = (id, emoji, nick, age) => `<button class="ptab" role="tab" data-person="${id}" aria-selected="${id === selected}"><span class="em">${emoji}</span><span class="pn">${nick}${age ? `<small>${age}</small>` : ""}</span></button>`;
  return `<div class="ptabs" role="tablist" aria-label="가족 구성원">${extraAll ? tab("all", "👪", "모두", "") : ""}${list.map((p) => tab(p.id, esc(p.emoji || "🙂"), esc(p.nick), ageLabel(p))).join("")}${withAdd ? `<button class="ptab add" data-addperson aria-label="구성원 추가">${icon("plus")}</button>` : ""}</div>`;
}
export function bandBadge(v) { const b = tempBand(Number(v), S.meta); return `<span class="badge"><i class="banddot ${b.key}"></i>${b.label}</span>`; }
export const typeChip = (type, sm = true) => `<span class="chip-ic ${sm ? "sm" : ""}" style="--c:var(--c-${type})">${icon(type)}</span>`;

export function recordRow(r, showPerson = false) {
  const p = S.people[r.pid];
  const mine = S.members[S.uid]?.nick;
  const sub = [showPerson && p ? esc(p.nick) : "", r.memo ? esc(r.memo) : "", r.byNick && r.byNick !== mine ? esc(r.byNick) + " 기록" : ""].filter(Boolean).join(" · ");
  return `<button class="tl${r.id === S.flash ? " flash" : ""}" data-rec="${r.id}" style="--c:var(--c-${r.type})"><span class="tt">${fmtTime(r.at)}</span><span class="td"></span><span class="tm"><b>${TYPES[r.type].label}</b>${TYPES[r.type].summary(r)}${r.type === "temp" ? bandBadge(r.v) : ""}${sub ? ` <span class="t2">· ${sub}</span>` : ""}</span></button>`;
}
