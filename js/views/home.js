// 홈 — 간편 기록(한 번 눌러 입력) → 오늘 현황(오늘 치 요약) → 약 → 오늘 타임라인
import { S, setUI, peopleList, recsOf, lastOf, typesOf, medsFor, saveRecord, deleteRecord, recs } from "../state.js";
import { TYPES, TYPE_KEYS, icon } from "../types.js";
import { insights } from "../insights.js";
import { nextFeedAt, remindReady } from "../remind.js";
import { esc, ago, agoAt, fmtDur, fmtDay, fmtTime, fmtShortDay, startOfDay, DAY, dayKey } from "../util.js";
import { peopleBar, typeChip, recordRow, bandBadge } from "./common.js";
import { openRecord, medStatus, toast } from "./sheet.js";
import { openPersonEditor } from "./settings.js";
import { setTimelineFilter } from "./timeline.js";

const STAT_TYPES = ["temp", "med", "meal", "diaper", "sleep", "symptom"];

// 오늘 치 요약 한 칸: { val, sub, none }
function stat(type, pid, now) {
  const start = startOfDay(now);
  const all = recsOf(pid, type), today = all.filter((r) => r.at >= start), last = all[0];
  const lastAt = last ? "마지막 " + (last.at >= start ? fmtTime(last.at) : fmtShortDay(last.at)) : "아직 기록이 없어요";
  const none = { val: "–", sub: last ? lastAt : "아직 기록이 없어요", none: true };
  if (type === "temp") return last ? { val: Number(last.v).toFixed(1) + "℃" + bandBadge(last.v), sub: ago(last.at, now) + " 측정" + (today.length > 1 ? " · 오늘 " + today.length + "번" : "") } : none;
  if (type === "sleep") {
    if (last && !last.end) return { val: "자는 중", sub: fmtDur(now - last.at) + "째 · 눌러서 일어남 기록" };
    const done = all.filter((r) => r.end && r.end >= start);
    return done.length ? { val: fmtDur(done.reduce((a, r) => a + (r.end - r.at), 0)), sub: done.length + "번 · " + fmtTime(done[0].end) + "에 일어남" } : none;
  }
  if (!today.length) return none;
  if (type === "med") return { val: today.length + "번", sub: TYPES.med.summary(today[0]) + " · " + fmtTime(today[0].at) };
  if (type === "meal") {
    const ml = today.reduce((a, r) => a + (r.unit === "ml" ? Number(r.amt) || 0 : 0), 0);
    const next = remindReady() ? nextFeedAt(pid, now) : 0;
    return { val: ml ? ml + "ml" : today.length + "번", sub: next ? "다음 알림 " + fmtTime(next) : (ml ? today.length + "번 · " : "") + lastAt };
  }
  if (type === "diaper") return { val: "소변 " + today.filter((r) => r.pee).length + " · 대변 " + today.filter((r) => r.poo).length, sub: lastAt };
  if (type === "symptom") { const tags = [...new Set(today.flatMap((r) => r.tags || []))]; return { val: tags.map(esc).join(", ") || "메모 " + today.length + "개", sub: lastAt }; }
  return none;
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
  const todayKey = dayKey(now);
  const rows = medsFor(pid).map((m) => {
    if (m.daily) {
      const done = recsOf(pid, "med").find((r) => r.mid === m.id && dayKey(r.at) === todayKey);
      return `<div class="row">${typeChip("med")}<span class="main"><span class="t1">${esc(m.name)}${m.dose ? " " + esc(m.dose) : ""}</span><br><span class="t2">${done ? "오늘 " + agoAt(done.at, now) + " 먹었어요" : "오늘 아직 안 먹었어요"}</span></span>
        <button class="check ${done ? "on" : ""}" data-daily="${m.id}" aria-label="${esc(m.name)} ${done ? "먹음, 눌러서 고치기" : "먹었다고 기록"}">${icon("check")}</button></div>`;
    }
    const st = medStatus(pid, m, now);
    if (!st.last || now - st.last.at > DAY) return "";
    return `<div class="row">${typeChip("med")}<span class="main"><span class="t1">${esc(m.name)}${m.dose ? " " + esc(m.dose) : ""}</span><br><span class="t2" style="${st.ok ? "" : "color:var(--danger);font-weight:600"}">${esc(st.text)}</span></span>
      <button class="check" data-medrec="${m.id}" aria-label="${esc(m.name)} 기록">${icon("plus")}</button></div>`;
  }).join("");
  return rows.trim() ? `<div class="sec-title">약</div><div class="card"><div class="rows">${rows}</div></div>` : "";
}

let lastShown = null, touch = null;

export function renderHome(el) {
  const now = Date.now();
  const list = peopleList();
  const head = `<div class="head"><div><div class="sub">${esc(fmtDay(now).replace("오늘 · ", ""))}</div><h1>${esc(S.meta?.name || "우리 가족")} 건강기록</h1></div></div>`;
  if (!list.length) {
    el.innerHTML = head + `<div class="card empty">가족 구성원을 먼저 추가해 주세요.<br>이름 대신 별명으로 적으면 돼요.<br><button class="btn primary" data-addperson>구성원 추가</button></div>`;
    el.onclick = (e) => { if (e.target.closest("[data-addperson]")) openPersonEditor(); };
    return;
  }
  const pid = S.sel, person = S.people[pid];
  // 간편 기록은 지금 탭의 구성원 설정(아기·어린이·어른)에 맞는 종류만 보인다.
  const types = TYPE_KEYS.filter((t) => person.types?.[t]);
  const quick = types.map((t) => {
    const last = lastOf(pid, t), asleep = t === "sleep" && last && !last.end;
    return `<button class="qtile" data-type="${t}" style="--c:var(--c-${t})" aria-label="${asleep ? "일어남 기록" : TYPES[t].verb}">${icon(t)}<span class="ql">${asleep ? "일어남" : TYPES[t].label}</span><span class="qs">${last ? (asleep ? fmtDur(now - last.at) + "째 자는 중" : ago(t === "sleep" ? last.end : last.at, now)) : "기록 없음"}</span></button>`;
  }).join("");
  const stats = STAT_TYPES.filter((t) => person.types?.[t]).map((t) => {
    const v = stat(t, pid, now);
    return `<button class="stat" data-stat="${t}" style="--c:var(--c-${t})"><span class="sl">${icon(t)}${TYPES[t].label}</span><span class="sv ${v.none ? "none" : ""}">${v.val}</span><span class="ss">${v.sub}</span></button>`;
  }).join("");
  const today = recsOf(pid).filter((r) => r.at >= startOfDay(now));
  const top = insights(pid, now)[0];
  const todayList = today.length ? `<div class="rows">${today.slice(0, 40).map((r) => recordRow(r)).join("")}</div>` : `<div class="empty">오늘은 아직 기록이 없어요.<br>간편 기록을 눌러 바로 남겨 보세요.</div>`;

  const order = list.map((p) => p.id), moved = lastShown && lastShown !== pid;
  const dx = moved ? (order.indexOf(pid) > order.indexOf(lastShown) ? "18px" : "-18px") : "0";
  lastShown = pid;
  el.innerHTML = head + peopleBar(false, S.sel, true) + `<div class="cols ${moved ? "tabin" : ""}" style="--dx:${dx}"><div>
      ${top ? `<div class="notebar">${typeChip(top.type)}<span>${esc(person.nick)} · ${esc(top.t1)}</span></div>` : ""}
      <div class="sec-title" style="padding-top:${top ? 14 : 4}px">간편 기록</div>
      <div class="quick">${quick}</div>
      <div class="sec-title">${esc(person.nick)}의 오늘</div>
      <div class="card" style="padding:12px 16px 10px;margin-bottom:8px">${ribbon(pid, now)}</div>
      <div class="stats">${stats}</div>
      ${medCard(pid, now)}
    </div><div>
      <div class="sec-title" style="display:flex;justify-content:space-between;align-items:center"><span>오늘 타임라인</span><button class="link" data-goto="timeline" style="color:var(--accent-text);font-size:0.9375rem;font-weight:600;min-height:44px;margin:-12px 0">전체 보기</button></div>
      <div class="card" style="padding:6px 14px">${todayList}</div>
    </div></div>`;

  el.onclick = (e) => {
    const t = e.target.closest("[data-person],[data-addperson],[data-type],[data-stat],[data-rec],[data-daily],[data-medrec],[data-goto]");
    if (!t) return;
    const d = t.dataset;
    if (d.person) setUI({ sel: d.person });
    else if ("addperson" in d) openPersonEditor();
    else if (d.goto) { setTimelineFilter("all", "all"); setUI({ tab: d.goto }); }
    else if (d.stat) {
      const asleep = d.stat === "sleep" && lastOf(pid, "sleep");
      if (asleep && !asleep.end) return openRecord("sleep", pid, { ...asleep, end: Date.now() }); // 자는 중이면 바로 '일어남'
      setTimelineFilter(pid, d.stat); setUI({ tab: "timeline" });
    }
    else if (d.rec) { const r = recs().find((x) => x.id === d.rec); if (r) openRecord(r.type, r.pid, r); }
    else if (d.type) {
      const asleep = d.type === "sleep" && lastOf(pid, "sleep");
      if (asleep && !asleep.end) return openRecord("sleep", pid, { ...asleep, end: Date.now() });
      openRecord(d.type, pid);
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
  // 옆으로 밀어서 가족 탭 넘기기 (탭 줄·하루 띠 위에서는 동작하지 않게)
  el.ontouchstart = (e) => { touch = e.target.closest(".ptabs,.ribbon") ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  el.ontouchend = (e) => {
    if (!touch) return;
    const dx2 = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y; touch = null;
    if (Math.abs(dx2) < 70 || Math.abs(dy) > 40) return;
    const next = order[order.indexOf(pid) + (dx2 < 0 ? 1 : -1)];
    if (next) setUI({ sel: next });
  };
}
