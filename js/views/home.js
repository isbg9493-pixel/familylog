// 홈 — 가족 탭 → 간편 기록(누르면 입력, 길게 누르면 지난번처럼 바로 기록) → 오늘 현황 → 약 → 일정 → 오늘 타임라인
import { S, setUI, peopleList, recsOf, lastOf, medsFor, saveRecord, deleteRecord, recs, plansOf } from "../state.js";
import { TYPES, icon, orderedTypes, ageLabel } from "../types.js";
import { insights } from "../insights.js";
import { nextFeedAt, remindReady } from "../remind.js";
import { quickFor, QUICK_TYPES, isBaby, feedingOf, startFeed, finishFeed } from "../quick.js";
import { esc, ago, agoAt, fmtDur, fmtDay, fmtTime, fmtShortDay, startOfDay, DAY, HOUR, dayKey } from "../util.js";
import { peopleBar, typeChip, recordRow, bandBadge } from "./common.js";
import { openRecord, medStatus, toast } from "./sheet.js";
import { openPersonEditor } from "./settings.js";
import { setTimelineFilter } from "./timeline.js";
import { openPlanEditor } from "./plans.js";

const STAT_TYPES = ["temp", "med", "meal", "diaper", "sleep", "symptom"];
const FOLD_KEY = "familylog.fold";
const TL_SHORT = 5;
let lastShown = null, touch = null, showAll = false, press = null, pressed = false;
const folded = () => { try { return localStorage.getItem(FOLD_KEY) === "1"; } catch { return false; } };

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
  if (type === "meal") {
    const next = remindReady() ? nextFeedAt(pid, now) : 0;
    if (!today.length) return next ? { ...none, sub: "다음 알림 " + fmtTime(next) } : none;
    const ml = today.reduce((a, r) => a + (r.unit === "ml" ? Number(r.amt) || 0 : 0), 0);
    return { val: ml ? ml + "ml" : today.length + "번", sub: next ? "다음 알림 " + fmtTime(next) : (ml ? today.length + "번 · " : "") + lastAt };
  }
  if (!today.length) return none;
  if (type === "med") return { val: today.length + "번", sub: TYPES.med.summary(today[0]) + " · " + fmtTime(today[0].at) };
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
    // 남은 간격을 막대로 보여 준다(등록한 간격이 있을 때만)
    const pct = m.gapH ? Math.min(100, Math.round(((now - st.last.at) / (m.gapH * HOUR)) * 100)) : 0;
    const bar = m.gapH ? `<span class="gapbar" role="img" aria-label="등록한 간격의 ${pct}퍼센트 지남"><i style="width:${pct}%" class="${st.ok ? "done" : ""}"></i></span>` : "";
    return `<div class="row">${typeChip("med")}<span class="main"><span class="t1">${esc(m.name)}${m.dose ? " " + esc(m.dose) : ""}</span><br><span class="t2">${esc(st.text)}</span>${bar}</span>
      <button class="check" data-medrec="${m.id}" aria-label="${esc(m.name)} 기록">${icon("plus")}</button></div>`;
  }).join("");
  return rows.trim() ? `<div class="sec-title">약</div><div class="card"><div class="rows">${rows}</div></div>` : "";
}

function planCard(pid, now) {
  const list = plansOf(pid).filter((p) => p.at >= startOfDay(now) - DAY);
  const rows = list.slice(0, 4).map((p) => {
    const days = Math.round((startOfDay(p.at) - startOfDay(now)) / DAY);
    const when = days < 0 ? "지남" : days === 0 ? "오늘" : days === 1 ? "내일" : days + "일 뒤";
    return `<button class="row" data-plan="${p.id}">${typeChip("hospital")}<span class="main"><span class="t1">${esc(p.title)}</span><br><span class="t2">${fmtDay(p.at, now).replace("오늘 · ", "")} ${fmtTime(p.at)}${p.memo ? " · " + esc(p.memo) : ""}</span></span><span class="badge" style="margin:0">${when}</span></button>`;
  }).join("");
  return `<div class="sec-title" style="display:flex;justify-content:space-between;align-items:center"><span>일정</span><button class="link" data-addplan style="color:var(--accent-text);font-size:0.9375rem;font-weight:600;min-height:44px;margin:-12px 0">일정 추가</button></div>
    <div class="card" ${rows ? "" : 'style="padding:14px 16px"'}>${rows ? `<div class="rows">${rows}</div>` : `<span style="color:var(--label-2);font-size:0.9375rem">예방접종·검진·진료 날짜를 넣어 두면 전날 저녁에 알려요.</span>`}</div>`;
}

// 마지막 수유(식사)에서 흐른 시간 — 아기이거나 식사 간격을 정해 둔 구성원에게 맨 위에 크게 보여 준다.
function feedCard(pid, now) {
  const p = S.people[pid];
  if (!p.types?.meal || !(isBaby(pid) || p.feedH)) return "";
  const last = lastOf(pid, "meal");
  if (!last) return "";
  const feed = isBaby(pid) ? feedingOf(pid) : null;
  const gap = p.feedH ? p.feedH * HOUR : 0, passed = now - last.at;
  const pct = gap ? Math.min(100, Math.round((passed / gap) * 100)) : 0;
  const next = remindReady() ? nextFeedAt(pid, now) : 0;
  const over = gap && passed >= gap;
  const sub = [fmtTime(last.at) + (startOfDay(last.at) < startOfDay(now) ? " (" + fmtShortDay(last.at) + ")" : "") + " " + TYPES.meal.summary(last), gap ? (over ? "정해 둔 간격 " + fmtDur(gap) + " 지남" : "간격까지 " + fmtDur(gap - passed) + " 남음") : "", next ? "알림 " + fmtTime(next) : ""].filter(Boolean).join(" · ");
  return `<button class="feedcard${feed ? " on" : ""}" data-type="meal" style="--c:var(--c-meal)" aria-label="마지막 ${isBaby(pid) ? "수유" : "식사"} 후 ${fmtDur(passed)}">
    <span class="fl">${typeChip("meal")}<span>${feed ? "먹는 중" : "마지막 " + (isBaby(pid) ? "수유" : "식사") + " 후"}</span></span>
    <span class="fv">${fmtDur(passed)}${feed ? "<small>째</small>" : ""}</span>
    <span class="fs">${sub}</span>
    ${gap ? `<span class="gapbar wide" aria-hidden="true"><i style="width:${pct}%" class="${over ? "over" : ""}"></i></span>` : ""}
  </button>`;
}

// 아이패드에서만 보이는 '가족 한눈에 보기'
function overview(list, now) {
  const cell = (pid, type) => {
    const r = lastOf(pid, type); if (!r) return "–";
    if (type === "temp") return Number(r.v).toFixed(1) + "℃ · " + ago(r.at, now);
    if (type === "sleep") return r.end ? ago(r.end, now) + " 일어남" : "자는 중 " + fmtDur(now - r.at);
    return ago(r.at, now);
  };
  return `<div class="overview"><div class="sec-title" style="padding-top:4px">가족 한눈에 보기</div><div class="card"><div class="rows">${list.map((p) => `<button class="row" data-person="${p.id}"><span class="avatar sm">${esc(p.emoji || "🙂")}</span><span class="main"><span class="t1">${esc(p.nick)}${ageLabel(p) ? ` <small style="font-weight:500;color:var(--label-2)">${ageLabel(p)}</small>` : ""}</span><br><span class="t2">${orderedTypes(p).filter((t) => ["temp", "meal", "diaper", "sleep"].includes(t)).map((t) => TYPES[t].label + " " + cell(p.id, t)).join(" · ") || "기록 종류를 켜 주세요"}</span></span></button>`).join("")}</div></div></div>`;
}

export function renderHome(el) {
  const now = Date.now();
  const list = peopleList();
  const head = `<div class="head"><div><div class="sub">${esc(fmtDay(now).replace("오늘 · ", ""))}</div><h1>${esc(S.meta?.name || "우리 가족")} 건강기록</h1></div>${list.length ? `<button class="headbtn" data-goto="board" aria-label="보드 모드 열기">${icon("board")}<span>보드</span></button>` : ""}</div>`;
  if (!list.length) {
    el.innerHTML = head + `<div class="card empty">가족 구성원을 먼저 추가해 주세요.<br>이름 대신 별명으로 적으면 돼요.<br><button class="btn primary" data-addperson>구성원 추가</button></div>`;
    el.onclick = (e) => { if (e.target.closest("[data-addperson]")) openPersonEditor(); };
    return;
  }
  const pid = S.sel, person = S.people[pid];
  if (lastShown !== pid) showAll = false;
  // 간편 기록은 지금 탭의 구성원 설정(아기·어린이·어른)과 정해 둔 순서를 따른다.
  const types = orderedTypes(person), baby = isBaby(pid);
  const quick = types.map((t) => {
    const last = lastOf(pid, t), asleep = t === "sleep" && last && !last.end;
    const feed = t === "meal" && baby ? feedingOf(pid) : null;
    const label = asleep ? "일어남" : feed ? "다 먹음" : t === "meal" && baby ? "수유 시작" : TYPES[t].label;
    const sub = !last ? "기록 없음" : asleep ? fmtDur(now - last.at) + "째 자는 중" : feed ? fmtDur(now - feed.at) + "째 먹는 중" : ago(t === "sleep" ? last.end : last.at, now);
    return `<button class="qtile${asleep || feed ? " on" : ""}" data-type="${t}" style="--c:var(--c-${t})" aria-label="${asleep ? "일어남 기록" : feed ? "다 먹음 기록" : TYPES[t].verb}">${icon(t)}<span class="ql">${label}</span><span class="qs">${sub}</span></button>`;
  }).join("");
  const stats = STAT_TYPES.filter((t) => person.types?.[t]).map((t) => {
    const v = stat(t, pid, now);
    return `<button class="stat" data-stat="${t}" style="--c:var(--c-${t})"><span class="sl">${icon(t)}${TYPES[t].label}</span><span class="sv ${v.none ? "none" : ""}">${v.val}</span><span class="ss">${v.sub}</span></button>`;
  }).join("");
  const today = recsOf(pid).filter((r) => r.at >= startOfDay(now));
  const top = insights(pid, now)[0];
  const shown = showAll ? today.slice(0, 60) : today.slice(0, TL_SHORT);
  const todayList = today.length
    ? `<div class="rows">${shown.map((r) => recordRow(r)).join("")}</div>${today.length > shown.length ? `<button class="btn small block" data-more style="margin:6px 0 8px">오늘 기록 ${today.length - shown.length}개 더 보기</button>` : ""}`
    : `<div class="empty">오늘은 아직 기록이 없어요.<br>간편 기록을 눌러 바로 남겨 보세요.</div>`;
  const hasQuick = types.some((t) => QUICK_TYPES.includes(t));
  const fold = folded();

  const order = list.map((p) => p.id), moved = lastShown && lastShown !== pid;
  const dx = moved ? (order.indexOf(pid) > order.indexOf(lastShown) ? "18px" : "-18px") : "0";
  lastShown = pid;
  el.innerHTML = head + peopleBar(false, S.sel, true) + `<div class="cols ${moved ? "tabin" : ""}" style="--dx:${dx}"><div>
      ${feedCard(pid, now)}
      ${top ? `<div class="notebar">${typeChip(top.type)}<span>${esc(person.nick)} · ${esc(top.t1)}</span></div>` : ""}
      <div class="sec-title" style="padding-top:${top ? 14 : 4}px">간편 기록${hasQuick ? `<small class="hint">${baby && person.types?.meal ? "수유는 누르면 바로 시작 · 길게 누르면 직접 입력" : "길게 누르면 지난번처럼 바로 기록"}</small>` : ""}</div>
      <div class="quick">${quick}</div>
      <div class="sec-title" style="display:flex;justify-content:space-between;align-items:center"><button data-fold class="foldbtn" aria-expanded="${!fold}">${esc(person.nick)}의 오늘 <span class="${fold ? "" : "open"}">${icon("chev")}</span></button><button class="link" data-goto="summary" style="color:var(--accent-text);font-size:0.9375rem;font-weight:600;min-height:44px;margin:-12px 0">병원용 요약</button></div>
      ${fold ? "" : `<div class="card" style="padding:12px 16px 10px;margin-bottom:8px">${ribbon(pid, now)}</div><div class="stats">${stats}</div>`}
      ${medCard(pid, now)}
      ${planCard(pid, now)}
    </div><div>
      ${list.length > 1 ? overview(list, now) : ""}
      <div class="sec-title" style="display:flex;justify-content:space-between;align-items:center"><span>오늘 타임라인</span><button class="link" data-goto="timeline" style="color:var(--accent-text);font-size:0.9375rem;font-weight:600;min-height:44px;margin:-12px 0">전체 보기</button></div>
      <div class="card" style="padding:6px 14px">${todayList}</div>
    </div></div>`;

  el.onclick = (e) => {
    const t = e.target.closest("[data-person],[data-addperson],[data-type],[data-stat],[data-rec],[data-daily],[data-medrec],[data-goto],[data-fold],[data-more],[data-plan],[data-addplan]");
    if (!t) return;
    const d = t.dataset;
    if (d.person) setUI({ sel: d.person });
    else if ("addperson" in d) openPersonEditor();
    else if ("fold" in d) { try { localStorage.setItem(FOLD_KEY, fold ? "0" : "1"); } catch { /* 저장 못 해도 동작은 한다 */ } renderHome(el); }
    else if ("more" in d) { showAll = true; renderHome(el); }
    else if ("addplan" in d) openPlanEditor(pid);
    else if (d.plan) openPlanEditor(pid, d.plan);
    else if (d.goto === "timeline") { setTimelineFilter("all", "all"); setUI({ tab: "timeline" }); }
    else if (d.goto) setUI({ tab: d.goto });
    else if (d.stat) {
      const asleep = d.stat === "sleep" && lastOf(pid, "sleep");
      if (asleep && !asleep.end) return openRecord("sleep", pid, { ...asleep, end: Date.now() }); // 자는 중이면 바로 '일어남'
      setTimelineFilter(pid, d.stat); setUI({ tab: "timeline" });
    }
    else if (d.rec) { const r = recs().find((x) => x.id === d.rec); if (r) openRecord(r.type, r.pid, r); }
    else if (d.type) {
      if (pressed) { pressed = false; return; } // 길게 눌러 이미 기록했으면 입력창을 열지 않는다
      const asleep = d.type === "sleep" && lastOf(pid, "sleep");
      if (asleep && !asleep.end) return openRecord("sleep", pid, { ...asleep, end: Date.now() });
      if (d.type === "meal" && baby) return feedingOf(pid) ? finishFeed(pid) : startFeed(pid); // 아기 수유: 누르면 0ml로 시작, 다시 누르면 양·끝난 시각 입력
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
  // 길게 누르기(0.55초): 식사·기저귀·수면은 지난번처럼 바로 기록
  const cancel = () => { clearTimeout(press); press = null; };
  el.onpointerdown = (e) => {
    const t = e.target.closest(".qtile"); cancel(); pressed = false;
    if (!t || !QUICK_TYPES.includes(t.dataset.type)) return;
    press = setTimeout(() => {
      pressed = true; navigator.vibrate?.(12);
      if (t.dataset.type === "meal" && baby) openRecord("meal", pid); // 아기 수유는 반대로: 길게 누르면 직접 입력
      else quickFor(t.dataset.type, pid);
    }, 550);
  };
  el.onpointerup = el.onpointercancel = el.onpointerleave = cancel;
  el.onpointermove = (e) => { if (press && (Math.abs(e.movementX) > 6 || Math.abs(e.movementY) > 6)) cancel(); };
  el.oncontextmenu = (e) => { if (e.target.closest(".qtile")) e.preventDefault(); };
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
