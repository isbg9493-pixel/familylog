// 홈 — 구성원을 고르고, 타일을 눌러 바로 기록한다. 타일이 '마지막 기록 요약'이자 '기록 버튼'이다.
import { S, setUI, peopleList, recsOf, lastOf, typesOf, medsFor, saveRecord, deleteRecord, recs } from "../state.js";
import { TYPES, icon } from "../types.js";
import { esc, ago, fmtDur, fmtDay, startOfDay, DAY, dayKey } from "../util.js";
import { peopleBar, typeChip, recordRow } from "./common.js";
import { openRecord, medStatus, toast } from "./sheet.js";
import { openPersonEditor } from "./settings.js";

function tileValue(type, r, now) {
  if (!r) return { val: "기록하기", none: true, sub: "아직 기록이 없어요" };
  if (type === "sleep" && !r.end) return { val: "자는 중", sub: fmtDur(now - r.at) + "째 · 눌러서 깨우기" };
  const ref = type === "sleep" ? r.end : r.at;
  const short = { temp: () => Number(r.v).toFixed(1) + "℃", diaper: () => (r.pee && r.poo ? "소변 + 대변" : r.poo ? "대변" : "소변"), growth: () => (r.w ? r.w + "kg" : r.h + "cm") }[type];
  return { val: short ? short() : TYPES[type].summary(r).replace(" 잤어요", ""), sub: ago(ref, now) + (type === "sleep" ? "에 일어남" : "") };
}

function ribbon(pid, now) {
  const start = startOfDay(now), pct = (t) => Math.min(100, Math.max(0, ((t - start) / DAY) * 100));
  const today = recsOf(pid).filter((r) => (r.type === "sleep" ? (r.end || now) > start && r.at < start + DAY : r.at >= start && r.at < start + DAY));
  const bars = today.filter((r) => r.type === "sleep").map((r) => { const a = pct(r.at), b = pct(r.end || now); return `<span class="sleepbar" style="left:${a}%;width:${Math.max(1.5, b - a)}%"></span>`; }).join("");
  const dots = today.filter((r) => r.type !== "sleep").reverse().map((r) => `<span class="dot" style="left:${pct(r.at)}%;background:var(--c-${r.type})"></span>`).join("");
  return `<div class="ribbon" role="img" aria-label="오늘 기록 ${today.length}개">
    <span class="track"></span>${bars}${dots}<span class="now" style="left:${pct(now)}%"></span>
    <div class="hours"><span>0시</span><span>6</span><span>12</span><span>18</span><span>24시</span></div></div>`;
}

function medCard(pid, now) {
  const meds = medsFor(pid);
  if (!meds.length) return "";
  const todayKey = dayKey(now);
  const rows = meds.map((m) => {
    if (m.daily) {
      const done = recsOf(pid, "med").find((r) => r.mid === m.id && dayKey(r.at) === todayKey);
      return `<div class="row">${typeChip("med")}<span class="main"><span class="t1">${esc(m.name)}${m.dose ? " " + esc(m.dose) : ""}</span><br><span class="t2">${done ? "오늘 " + ago(done.at, now) + "에 먹었어요" : "오늘 아직 안 먹었어요"}</span></span>
        <button class="check ${done ? "on" : ""}" data-daily="${m.id}" aria-label="${esc(m.name)} ${done ? "먹음, 눌러서 고치기" : "먹었다고 기록"}">${icon("check")}</button></div>`;
    }
    const st = medStatus(pid, m, now);
    if (!st.last || now - st.last.at > DAY) return "";
    return `<div class="row">${typeChip("med")}<span class="main"><span class="t1">${esc(m.name)}${m.dose ? " " + esc(m.dose) : ""}</span><br><span class="t2" style="${st.ok ? "" : "color:var(--danger);font-weight:600"}">${esc(st.text)}</span></span>
      <button class="check" data-medrec="${m.id}" aria-label="${esc(m.name)} 기록">${icon("plus")}</button></div>`;
  }).join("");
  return rows.trim() ? `<div class="card"><div class="card-title"><span>약</span></div><div class="rows">${rows}</div></div>` : "";
}

export function renderHome(el) {
  const now = Date.now();
  const list = peopleList();
  const head = `<div class="head"><div><div class="sub">${esc(fmtDay(now).replace("오늘 · ", ""))}</div><h1>${esc(S.meta?.name || "우리 가족")}</h1></div></div>`;
  if (!list.length) {
    el.innerHTML = head + `<div class="card empty">가족 구성원을 먼저 추가해 주세요.<br>이름 대신 별명으로 적으면 돼요.<br><button class="btn primary" data-addperson>구성원 추가</button></div>`;
    el.onclick = (e) => { if (e.target.closest("[data-addperson]")) openPersonEditor(); };
    return;
  }
  const pid = S.sel, person = S.people[pid];
  const tiles = typesOf(person).filter((t) => TYPES[t]).sort((a, b) => Object.keys(TYPES).indexOf(a) - Object.keys(TYPES).indexOf(b)).map((t) => {
    const v = tileValue(t, lastOf(pid, t), now);
    return `<button class="tile" data-type="${t}" aria-label="${TYPES[t].verb}"><span class="top">${typeChip(t, false)}<span class="plus">${icon("plus")}</span></span>
      <span class="name">${TYPES[t].label}</span><span class="val ${v.none ? "none" : ""}">${v.val}</span><span class="ago">${v.sub}</span></button>`;
  }).join("");
  const start = startOfDay(now);
  const today = recsOf(pid).filter((r) => r.at >= start);
  const todayList = today.length ? `<div class="rows">${today.slice(0, 30).map((r) => recordRow(r)).join("")}</div>` : `<div class="empty">오늘은 아직 기록이 없어요.<br>카드를 눌러 바로 기록해 보세요.</div>`;

  el.innerHTML = head + peopleBar() + `<div class="cols"><div>
      <div class="card"><div class="card-title"><span>${esc(person.nick)}의 오늘</span><span>${today.length}개 기록</span></div>${ribbon(pid, now)}</div>
      <div class="tiles" style="margin-top:12px">${tiles}</div>
      ${medCard(pid, now)}
    </div><div>
      <div class="card"><div class="card-title"><span>오늘 기록</span><button class="link" data-goto="timeline">전체 보기</button></div>${todayList}</div>
    </div></div>`;

  el.onclick = (e) => {
    const t = e.target.closest("[data-person],[data-type],[data-rec],[data-daily],[data-medrec],[data-goto]");
    if (!t) return;
    const d = t.dataset;
    if (d.person) setUI({ sel: d.person });
    else if (d.goto) setUI({ tab: d.goto });
    else if (d.rec) { const r = recs().find((x) => x.id === d.rec); if (r) openRecord(r.type, r.pid, r); }
    else if (d.type) {
      const last = lastOf(pid, d.type);
      if (d.type === "sleep" && last && !last.end) openRecord("sleep", pid, { ...last, end: Date.now() }); // 자는 중이면 '일어남'부터
      else openRecord(d.type, pid);
    }
    else if (d.medrec) { const m = S.meds[d.medrec]; openRecord("med", pid, null, { mid: d.medrec, name: m.name, dose: m.dose || "" }); }
    else if (d.daily) {
      const m = S.meds[d.daily];
      const done = recsOf(pid, "med").find((r) => r.mid === d.daily && dayKey(r.at) === dayKey(Date.now()));
      if (done) return openRecord("med", pid, done);
      const id = saveRecord({ type: "med", pid, at: Date.now(), mid: d.daily, name: m.name, dose: m.dose });
      toast(m.name + " 먹었어요", "되돌리기", () => deleteRecord(id));
    }
  };
}
