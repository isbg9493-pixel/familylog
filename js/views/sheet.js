// 아래에서 올라오는 입력 시트 + 기록 입력 폼 + 알림 띠
import { S, setUI, peopleList, saveRecord, deleteRecord, recsOf, lastOf, medsFor } from "../state.js";
import { TYPES, TYPE_KEYS, MEAL_KINDS, SYMPTOMS, POO_COLORS, icon, tempBands, tempBand, ageLabel, ageMonths } from "../types.js";
import { $, esc, toLocalInput, fromLocalInput, fmtTime, fmtDur, fmtDay, agoAt, MIN, HOUR, round1 } from "../util.js";

const sheetEl = () => $("#sheet"), scrim = () => $("#scrim");
let onClose = null;

export function openSheet(title, html, bind, closeLabel = "취소") {
  const el = sheetEl();
  el.innerHTML = `<div class="grab"></div><div class="sheet-head"><h2>${esc(title)}</h2><button class="close" data-close>${closeLabel}</button></div><div id="sheet-body">${html}</div>`;
  el.scrollTop = 0;
  $("#toast").classList.remove("open");
  el.setAttribute("aria-label", title);
  el.onclick = (e) => { if (e.target.closest("[data-close]")) closeSheet(); };
  scrim().onclick = closeSheet;
  requestAnimationFrame(() => { el.classList.add("open"); scrim().classList.add("open"); });
  scrim().classList.remove("hidden");
  bind?.($("#sheet-body"));
}
export function setSheetBody(html) { $("#sheet-body").innerHTML = html; }
export function closeSheet() {
  sheetEl().classList.remove("open"); scrim().classList.remove("open");
  setTimeout(() => scrim().classList.add("hidden"), 300);
  document.activeElement?.blur?.();
  onClose?.(); onClose = null;
}

let toastTimer = 0;
export function toast(msg, action, onAction) {
  const el = $("#toast");
  el.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button>${esc(action)}</button>` : "");
  el.classList.add("open");
  const hide = () => el.classList.remove("open");
  if (action) el.querySelector("button").onclick = () => { hide(); onAction(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(hide, action ? 6000 : 2600);
}

// ---------- 기록 입력 ----------
const chips = (key, options, value) => `<div class="chips">${options.map((o) => `<button type="button" class="chip" data-set="${key}" data-val="${esc(o)}" aria-pressed="${String(value) === String(o)}">${esc(o)}</button>`).join("")}</div>`;
const ML_KINDS = ["분유", "모유", "물"];

// 약 한 가지의 '마지막 복용'과 '다음 가능 시각' — 간격은 사용자가 등록한 값만 쓴다.
export function medStatus(pid, med, now = Date.now()) {
  const last = recsOf(pid, "med").find((r) => r.mid === med.id && r.at <= now);
  if (!last) return { last: null, text: "아직 기록이 없어요", ok: true };
  if (!med.gapH) return { last, text: agoAt(last.at, now) + " 먹었어요", ok: true };
  const next = last.at + med.gapH * HOUR;
  return next <= now
    ? { last, next, ok: true, text: agoAt(last.at, now) + " 먹었어요 · 등록한 간격 " + med.gapH + "시간이 지났어요" }
    : { last, next, ok: false, text: agoAt(last.at, now) + " 먹었어요 · " + fmtTime(next) + "부터 (" + fmtDur(next - now) + " 남음)" };
}

const HOSP_MED = "병원약";
function defaults(type, pid) {
  const last = lastOf(pid, type), person = S.people[pid];
  const f = { type, pid, at: Date.now() };
  if (type === "temp") Object.assign(f, { v: last?.v ?? 36.5, site: last?.site ?? "" });
  if (type === "meal") { f.kind = last?.kind ?? (person?.kind === "baby" ? "분유" : "밥"); const same = recsOf(pid, "meal").find((r) => r.kind === f.kind && (r.unit !== "ml" || Number(r.amt) > 0)); f.amt = same?.amt ?? ""; }
  if (type === "diaper") Object.assign(f, { pee: true, poo: false });
  if (type === "sleep") f.end = 0;
  if (type === "symptom") f.tags = [];
  if (type === "growth") Object.assign(f, { h: last?.h ?? "", w: last?.w ?? "" });
  return f;
}

// 시각 입력: 오늘이면 날짜 없이 시각만 가운데 크게. 다른 날이면(또는 '다른 날짜'를 누르면) 날짜까지.
const fullDate = new Set();
const isToday = (ts) => new Date(ts).toDateString() === new Date().toDateString();
function timeInput(key, ts, label, bare) {
  if (bare) { // 한 줄에 넣는 짧은 꼴: 오늘이면 시각만, 아니면 날짜까지
    const d = new Date(ts), today = isToday(ts);
    return `<div class="timebig${today ? "" : " full"}"><input class="input" type="${today ? "time" : "datetime-local"}" data-time="${key}" aria-label="${label}" value="${today ? String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") : toLocalInput(ts)}"></div>`;
  }
  if (isToday(ts) && !fullDate.has(key)) {
    const d = new Date(ts), v = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    return `<div class="timebig"><input class="input" type="time" data-time="${key}" aria-label="${label}" value="${v}"><button type="button" class="linkbtn" data-fulldate="${key}">오늘 · 다른 날짜로 바꾸기</button></div>`;
  }
  return `<div class="timebig full"><input class="input" type="datetime-local" data-time="${key}" aria-label="${label}" value="${toLocalInput(ts)}"></div>`;
}
// 눈금자: 옆으로 밀어서 값을 바꾼다. 눈금 한 칸 = TICK px, 가운데 바늘에 걸린 칸이 값.
const TICK = 12, AMT_STEP = 5, AMT_MAX = 400, T_BACK = 180;
const rb = {}; // 시각 눈금자의 기준 시각(0분). 시각을 직접 바꾸면 그 시각이 새 기준이 된다.
function ruler(key, lo, hi, cur, every, fmt) {
  let t = "";
  for (let i = lo; i <= hi; i++) t += `<span class="rt${i % every === 0 ? " maj" : ""}">${i % every === 0 ? fmt(i) : ""}</span>`;
  return `<div class="rwrap" aria-hidden="true"><div class="ruler" data-ruler="${key}" data-lo="${lo}" data-cur="${Math.min(hi, Math.max(lo, cur))}"><div class="rtrack">${t}</div></div><i class="rneedle"></i></div>`;
}
// 시각 블록: 한 줄에 이름·날짜, 그 아래 시각을 가운데 크게, 눈금자로 1분씩. 상자·안내 글 없이 깔끔하게.
function timeBlock(f, label, extra = "") {
  const now = Date.now();
  if (rb.at == null || f.at < rb.at - T_BACK * MIN || f.at > rb.at + T_BACK * MIN) rb.at = f.at;
  const hi = Math.max(0, Math.min(T_BACK, Math.floor((now - rb.at) / MIN)), Math.round((f.at - rb.at) / MIN));
  const full = fullDate.has("at") || !isToday(f.at);
  const d = new Date(f.at), v = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  return `<div class="sec">
    <div class="shead"><span class="flabel">${label}</span>${full
      ? `<span class="datebtn" data-tdate>${esc(fmtDay(f.at))}</span>`
      : `<button type="button" class="datebtn" data-fulldate="at" aria-label="날짜 바꾸기"><span data-tdate>${esc(fmtDay(f.at))}</span> ›</button>`}</div>
    <div class="tgrid"><button type="button" class="pill" data-shift="-60" aria-label="한 시간 앞으로">−1시간</button>
      <input class="tin${full ? " full" : ""}" type="${full ? "datetime-local" : "time"}" data-time="at" aria-label="${label}" value="${full ? toLocalInput(f.at) : v}">
      <button type="button" class="pill" data-ago="0">지금</button></div>
    ${ruler("at", -T_BACK, hi, Math.round((f.at - rb.at) / MIN), 5, (i) => (i > 0 ? "+" + i : String(i)))}${extra}</div>`;
}
// 눈금자를 지금 값 자리에 맞추고, 밀면 값을 바꾼다. 화면을 다시 그릴 때마다 부른다.
function initRulers(body, f, redraw) {
  body.querySelectorAll("[data-ruler]").forEach((el) => {
    const key = el.dataset.ruler, lo = Number(el.dataset.lo);
    const place = () => { el.scrollLeft = (Number(el.dataset.cur) - lo) * TICK; };
    place(); requestAnimationFrame(place);
    const touched = () => { el._t = Date.now(); };
    ["pointerdown", "touchstart", "touchmove", "wheel"].forEach((ev) => el.addEventListener(ev, touched, { passive: true }));
    let timer = 0;
    el.addEventListener("scroll", () => {
      if (!el._t || Date.now() - el._t > 4000) return; // 손으로 민 것만 값으로 받는다(코드가 자리를 맞출 때는 무시)
      const i = lo + Math.round(el.scrollLeft / TICK);
      if (key === "at") {
        const at = rb.at + i * MIN; if (at === f.at) return; f.at = at;
        const inp = body.querySelector("[data-time=at]"), d = new Date(at);
        if (inp) inp.value = inp.type === "time" ? String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") : toLocalInput(at);
        const td = body.querySelector("[data-tdate]"); if (td) td.textContent = fmtDay(at);
      } else {
        const amt = i * AMT_STEP; if (amt === Number(f.amt || 0)) return; f.amt = amt;
        const inp = body.querySelector("[data-in=amt]"); if (inp) inp.value = amt;
      }
      clearTimeout(timer); timer = setTimeout(redraw, 450); // 멈추면 아래 안내 글(○분 동안 먹었어요 등)을 새로 그린다
    }, { passive: true });
  });
}
// 시각만 받은 값("HH:MM")은 원래 날짜에 붙인다
function readTime(t, prev) {
  if (t.type !== "time") return fromLocalInput(t.value);
  const [hh, mm] = (t.value || "").split(":").map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return prev;
  const d = new Date(prev || Date.now()); d.setHours(hh, mm, 0, 0); return d.getTime();
}

function formHTML(f, editing) {
  const pid = f.pid;
  let h = "";
  if (!editing) {
    const who = eligible(f.type);
    if (who.length > 1) h += `<span class="flabel" style="margin-top:6px">누구 기록인가요?</span><div class="who" role="group" aria-label="누구 기록인지 고르기">${who.map((p) => `<button type="button" class="chip" data-who="${p.id}" aria-pressed="${p.id === pid}"><span class="em">${esc(p.emoji || "🙂")}</span>${esc(p.nick)}${ageLabel(p) ? `<small>${ageLabel(p)}</small>` : ""}</button>`).join("")}</div>`;
    const types = TYPE_KEYS.filter((t) => S.people[pid]?.types?.[t]);
    if (types.length > 1) h += `<div class="typebar" role="group" aria-label="기록 종류">${types.map((t) => `<button type="button" class="chip" data-switch="${t}" style="--c:var(--c-${t})" aria-pressed="${f.type === t}">${icon(t)}${TYPES[t].label}</button>`).join("")}</div>`;
  }
  if (f.type === "temp") {
    h += `<div class="bignum"><button type="button" class="step" data-step="-0.1" aria-label="0.1도 내리기">−</button><div><span class="num" id="tempnum">${Number(f.v).toFixed(1)}</span></div><span class="unit">℃</span><button type="button" class="step" data-step="0.1" aria-label="0.1도 올리기">+</button></div>
      <input type="range" min="${T_MIN}" max="${T_MAX}" step="0.1" value="${f.v}" data-in="v" aria-label="체온">
      ${bandBar()}<div id="bandnow">${bandNow(f)}</div>
      <div class="field"><span class="flabel">잰 곳</span>${chips("site", ["귀", "이마", "겨드랑이"], f.site)}</div>`;
    const fm = editing ? [] : medsFor(pid).filter((m) => m.fever);
    if (fm.length) h += `<div class="linkbox">` + fm.map((m) => {
      const st = medStatus(pid, m, f.at);
      return `<label class="toggle"><span><b style="font-weight:600">${esc(m.name)}${m.dose ? " " + esc(m.dose) : ""} 함께 기록</b><br><span style="font-size:0.8125rem;${st.ok ? "color:var(--label-2)" : "color:var(--label);font-weight:600"}">${esc(st.text)}</span></span><input type="checkbox" data-withmed="${m.id}" ${f.withMed === m.id ? "checked" : ""}></label>`;
    }).join("") + `</div>`;
  }
  if (f.type === "med") {
    const meds = medsFor(pid);
    // '병원약': 등록하지 않아도 한 번에 고르는 처방약. 이름만 "병원약"으로 남긴다(용량·간격은 앱이 정하지 않는다).
    const isHosp = !f.mid && !f.custom && f.name === HOSP_MED;
    h += `<div class="field"><span class="flabel">약 고르기</span><div class="chips">${meds.map((m) => `<button type="button" class="chip" data-med="${m.id}" aria-pressed="${f.mid === m.id}">${esc(m.name)}</button>`).join("")}<button type="button" class="chip" data-hosp aria-pressed="${isHosp}">${HOSP_MED}</button><button type="button" class="chip" data-med="" aria-pressed="${!f.mid && f.custom === true}">직접 쓰기</button></div></div>`;
    const med = meds.find((m) => m.id === f.mid);
    if (med) {
      const st = medStatus(pid, med, f.at);
      h += `<p class="note" style="${st.ok ? "" : "color:var(--label);font-weight:600"}">${esc(st.text)}</p>`;
    }
    if (isHosp) h += `<p class="note">처방받은 약을 먹었다고만 남겨요. 먹은 양은 비워 둬도 돼요.</p>`;
    if (!f.mid && !isHosp && (f.custom || !meds.length)) h += `<label class="field"><span>약 이름</span><input class="input" data-in="name" value="${esc(f.name || "")}" placeholder="예: 감기약"></label>`;
    h += `<label class="field"><span>먹은 양</span><input class="input" data-in="dose" value="${esc(f.dose || "")}" placeholder="예: 5ml, 1알"></label>`;
    if (!meds.length) h += `<p class="note">설정의 약 목록에 등록해 두면 다음부터 한 번에 고를 수 있어요.</p>`;
  }
  if (f.type === "meal") {
    const isMl = ML_KINDS.includes(f.kind);
    h += `<div class="field"><span class="flabel">무엇을</span>${chips("kind", MEAL_KINDS.includes(f.kind) ? MEAL_KINDS : [...MEAL_KINDS, f.kind], f.kind)}</div>`;
    if (isMl) {
      // 분유·모유: 참고 화면(베이비타임)처럼 시각이 맨 위, 그 아래 양
      const today = f.end && isToday(f.end), e = new Date(f.end || 0);
      h += timeBlock(f, "먹기 시작", f.end
        ? `<div class="endrow"><span class="elabel">다 먹은 시각</span><input class="tin sm${today ? "" : " full"}" type="${today ? "time" : "datetime-local"}" data-time="end" aria-label="다 먹은 시각" value="${today ? String(e.getHours()).padStart(2, "0") + ":" + String(e.getMinutes()).padStart(2, "0") : toLocalInput(f.end)}"><span class="dur">${f.end > f.at ? fmtDur(f.end - f.at) + " 동안" : "시작보다 빨라요"}</span><button type="button" class="xbtn" data-endclear aria-label="다 먹은 시각 지우기">×</button></div>`
        : `<button type="button" class="addrow" data-endnow>＋ 지금 다 먹었어요</button>`);
      // 지난 기록에서 자주 쓴 양 (앱이 정한 숫자가 아니라 우리 집 기록에서 뽑는다)
      const past = [...new Set(recsOf(pid, "meal").filter((r) => r.unit === "ml" && Number(r.amt) > 0).slice(0, 30).map((r) => Number(r.amt)))].slice(0, 4).sort((a, b) => a - b);
      h += `<div class="sec"><div class="shead"><span class="flabel">먹은 양</span></div>
        <div class="amtbig"><input class="tin" type="number" inputmode="numeric" min="0" data-in="amt" aria-label="먹은 양 (ml)" value="${esc(f.amt === 0 ? "0" : f.amt || "")}" placeholder="0"><span class="unit">ml</span></div>
        ${ruler("amt", 0, AMT_MAX / AMT_STEP, Math.round((Number(f.amt) || 0) / AMT_STEP), 4, (i) => String(i * AMT_STEP))}
        ${past.length ? `<div class="pastrow">${past.map((n) => `<button type="button" class="pill" data-amt="${n}" aria-pressed="${Number(f.amt) === n}">${n}</button>`).join("")}</div>` : ""}</div>`;
    } else h += `<div class="field"><span class="flabel">먹은 양</span>${chips("amt", ["조금", "보통", "많이"], f.amt)}</div>`;
  }
  if (f.type === "diaper") {
    const v = f.pee && f.poo ? "둘 다" : f.poo ? "대변" : "소변";
    h += `<div class="field"><span class="flabel">무엇을</span>${chips("dkind", ["소변", "대변", "둘 다"], v)}</div>`;
    if (f.poo) h += `<div class="field"><span class="flabel">대변 색</span>${chips("color", POO_COLORS.map((c) => c.name), f.color || "")}</div><div class="field"><span class="flabel">대변 상태</span>${chips("state", ["보통", "묽음", "단단함"], f.state || "")}</div>`;
  }
  if (f.type === "sleep") {
    const asleep = !editing && lastOf(pid, "sleep");
    if (asleep && !asleep.end) h += `<div class="linkbox" style="padding:12px 14px"><b style="font-weight:600">${esc(S.people[pid]?.nick || "")} · 지금 자는 중이에요 (${fmtDur(Date.now() - asleep.at)}째)</b><button type="button" class="btn tint block small" style="margin-top:8px" data-wake>일어난 시각 기록하기</button></div>`;
    h += `<label class="toggle field"><span style="margin:0;font-size:1rem;color:var(--label);font-weight:500">아직 자는 중</span><input type="checkbox" data-check="ongoing" ${f.end ? "" : "checked"}></label>`;
    if (f.end) h += `<div class="field"><span class="flabel">일어난 시각</span>${timeInput("end", f.end, "일어난 시각")}</div><p class="note">${f.end > f.at ? fmtDur(f.end - f.at) + " 잤어요" : "일어난 시각이 잠든 시각보다 빨라요"}</p>`;
  }
  if (f.type === "symptom") {
    h += `<div class="field"><span class="flabel">증상 (여러 개 고를 수 있어요)</span><div class="chips">${SYMPTOMS.map((s) => `<button type="button" class="chip" data-tag="${s}" aria-pressed="${f.tags.includes(s)}">${s}</button>`).join("")}</div></div>`;
  }
  if (f.type === "growth") {
    h += `<label class="field"><span>키 (cm)</span><input class="input" type="number" inputmode="decimal" step="0.1" data-in="h" value="${esc(f.h)}"></label>
      <label class="field"><span>몸무게 (kg)</span><input class="input" type="number" inputmode="decimal" step="0.1" data-in="w" value="${esc(f.w)}"></label>`;
  }
  if (!(f.type === "meal" && ML_KINDS.includes(f.kind))) h += timeBlock(f, f.type === "sleep" ? "잠든 시각" : "시각");
  h += `<label class="field"><span>메모</span><textarea class="input" data-in="memo" placeholder="${f.type === "hospital" ? "진료 내용, 처방, 다음 방문일" : "남길 말이 있으면 적어요"}">${esc(f.memo || "")}</textarea></label>`;
  const saveLabel = f.type === "sleep" && !f.end && !editing ? "잠들었어요" : editing ? "저장" : "기록 저장하기";
  h += `<div class="actions">${editing ? `<button type="button" class="btn danger" data-del>삭제</button>` : ""}<button type="button" class="btn primary" data-save>${saveLabel}</button></div>`;
  return h;
}

// 그 종류를 기록하는 구성원 (없으면 모두)
function eligible(type) { const all = peopleList(); const on = all.filter((p) => p.types?.[type]); return on.length ? on : all; }

const T_MIN = 35, T_MAX = 41.5;
function bandBar() {
  const b = tempBands(S.meta), pct = (v) => ((v - T_MIN) / (T_MAX - T_MIN)) * 100;
  const cols = `--a:${pct(b.mild).toFixed(1)}%;--b:${(pct(b.high) - pct(b.mild)).toFixed(1)}%`;
  const below = (v) => (v - 0.1).toFixed(1);
  return `<div class="bands" style="${cols}" aria-hidden="true"><i class="ok"></i><i class="warm"></i><i class="hot"></i></div>
    <div class="bandlabels" style="${cols}"><span><b>정상</b>~${below(b.mild)}</span><span><b>미열</b></span><span><b>고열</b>${b.high.toFixed(1)}~</span></div>`;
}
function bandNow(f) {
  const band = tempBand(Number(f.v), S.meta), b = tempBands(S.meta);
  const range = band.key === "ok" ? b.mild.toFixed(1) + "℃ 미만" : band.key === "warm" ? b.mild.toFixed(1) + "~" + (b.high - 0.1).toFixed(1) + "℃" : b.high.toFixed(1) + "℃ 이상";
  const m = ageMonths(S.people[f.pid], f.at);
  const baby = m !== null && m < 3 && Number(f.v) >= 38 ? `<p class="note" style="color:var(--danger);font-weight:600;padding-left:0">생후 3개월 미만 아기가 38℃ 이상이면 컨디션과 상관없이 바로 응급실 진료를 받으라고 질병관리청이 안내해요.</p>` : "";
  return `<p class="bandnow"><i class="banddot ${band.key}"></i>${band.label} <span style="color:var(--label-2);font-weight:500">${range}</span></p>${baby}`;
}

// pid를 주지 않으면 마지막으로 기록한 구성원(S.sel)이 먼저 골라져 있다.
export function openRecord(type, pid = S.sel, rec, preset = {}) {
  const editing = !!rec;
  fullDate.clear(); rb.at = null;
  if (!editing) { const who = eligible(type); if (!who.some((p) => p.id === pid)) pid = who[0]?.id; }
  const f = rec ? { ...rec, tags: [...(rec.tags || [])] } : { ...defaults(type, pid), ...preset };
  const titleOf = () => (S.people[f.pid] ? S.people[f.pid].nick + " · " : "") + TYPES[f.type].label;
  const redraw = () => { setSheetBody(formHTML(f, editing)); initRulers($("#sheet-body"), f, redraw); };
  const reset = (nextType, nextPid) => { // 종류나 사람을 바꾸면 그 사람의 지난 값으로 다시 채운다. 시각은 유지.
    const at = f.at; Object.keys(f).forEach((k) => delete f[k]); Object.assign(f, defaults(nextType, nextPid), { at });
    $("#sheet h2").textContent = titleOf(); redraw();
  };

  openSheet(titleOf(), formHTML(f, editing), (body) => {
    initRulers(body, f, redraw);
    body.oninput = (e) => {
      const t = e.target;
      if (t.dataset.in) {
        f[t.dataset.in] = t.type === "number" || t.type === "range" ? (t.value === "" ? "" : Number(t.value)) : t.value;
        if (t.dataset.in === "amt") { const r = body.querySelector("[data-ruler=amt]"); if (r) { r._t = 0; r.scrollLeft = Math.round((Number(f.amt) || 0) / AMT_STEP) * TICK; } }
        if (t.dataset.in === "v") { $("#tempnum").textContent = Number(f.v).toFixed(1); $("#bandnow").innerHTML = bandNow(f); }
      }
    };
    body.onchange = (e) => {
      const t = e.target;
      if (t.dataset.time) { f[t.dataset.time] = readTime(t, f[t.dataset.time]); if (t.dataset.time === "at") rb.at = f.at; if (f.type === "sleep" || f.type === "med" || f.type === "meal") redraw(); }
      if (t.dataset.withmed) { f.withMed = t.checked ? t.dataset.withmed : ""; redraw(); }
      if (t.dataset.check === "ongoing") { f.end = t.checked ? 0 : Math.max(Date.now(), f.at + MIN); redraw(); }
    };
    body.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const d = b.dataset, pid = f.pid;
      if (d.who) { if (d.who !== pid) reset(S.people[d.who]?.types?.[f.type] ? f.type : f.type, d.who); }
      else if (d.switch) { if (d.switch !== f.type) reset(d.switch, pid); }
      else if ("wake" in d) { const last = lastOf(pid, "sleep"); if (last && !last.end) openRecord("sleep", pid, { ...last, end: Date.now() }); }
      else if (d.fulldate) { fullDate.add(d.fulldate); redraw(); }
      else if (d.ago) { f.at = Date.now() - Number(d.ago) * MIN; rb.at = f.at; redraw(); }
      else if (d.shift) { f.at += Number(d.shift) * MIN; rb.at = f.at; redraw(); }
      else if (d.step) { f.v = Math.min(42.5, Math.max(34, round1(Number(f.v) + Number(d.step)))); redraw(); }
      else if (d.set === "dkind") { f.pee = d.val !== "대변"; f.poo = d.val !== "소변"; redraw(); }
      else if (d.set === "kind") { if (ML_KINDS.includes(d.val) !== ML_KINDS.includes(f.kind)) f.amt = ""; f.kind = d.val; redraw(); }
      else if (d.set) { f[d.set] = f[d.set] === d.val ? "" : d.val; redraw(); }
      else if (d.amt) { f.amt = Number(d.amt); redraw(); }
      else if ("endnow" in d) { f.end = Math.max(Date.now(), f.at + MIN); redraw(); }
      else if ("endclear" in d) { delete f.end; redraw(); }
      else if (d.add) { f.amt = Math.max(0, (Number(f.amt) || 0) + Number(d.add)); redraw(); }
      else if (d.tag) { f.tags = f.tags.includes(d.tag) ? f.tags.filter((x) => x !== d.tag) : [...f.tags, d.tag]; redraw(); }
      else if ("hosp" in d) { Object.assign(f, { mid: "", name: HOSP_MED, dose: "", custom: false }); redraw(); }
      else if ("med" in d) {
        const m = medsFor(pid).find((x) => x.id === d.med);
        if (m) Object.assign(f, { mid: m.id, name: m.name, dose: m.dose || "", custom: false });
        else Object.assign(f, { mid: "", name: "", dose: "", custom: true });
        redraw();
      }
      else if ("del" in d) { if (confirm("이 기록을 삭제할까요?")) { deleteRecord(f.id); closeSheet(); toast("삭제했어요"); } }
      else if ("save" in d) submit(f, editing);
    };
  });
}

function submit(f, editing) {
  const err = validate(f);
  if (err) return toast(err);
  if (!editing) {
    const dup = recsOf(f.pid, f.type).find((r) => Math.abs(r.at - f.at) < 2 * MIN);
    if (dup && !confirm("2분 안에 같은 종류의 기록이 이미 있어요. 그래도 저장할까요?")) return;
  }
  const { custom, withMed, ...rec } = f; void custom;
  if (rec.type === "diaper" && !rec.poo) { delete rec.state; delete rec.color; }
  if (rec.type === "med") rec.name = rec.name || "약";
  if (rec.type === "meal") { rec.unit = ML_KINDS.includes(rec.kind) && rec.amt !== "" ? "ml" : ""; if (!ML_KINDS.includes(rec.kind)) delete rec.end; }
  const ids = [saveRecord(rec)];
  const med = withMed && S.meds[withMed];
  if (med && !editing) ids.push(saveRecord({ type: "med", pid: f.pid, at: f.at, mid: withMed, name: med.name, dose: med.dose }));
  closeSheet();
  if (!editing) { setUI({ sel: f.pid, flash: ids[0] }); setTimeout(() => { if (S.flash === ids[0]) setUI({ flash: null }); }, 2600); } // 방금 기록한 사람이 다음 기록의 기본값
  const who = S.people[f.pid]?.nick ? S.people[f.pid].nick + " · " : "";
  if (editing) toast("고쳤어요"); else toast(who + TYPES[f.type].label + (med ? " + " + med.name : "") + " 기록했어요", "되돌리기", () => ids.forEach(deleteRecord));
}

function validate(f) {
  if (f.type === "med" && !f.mid && !(f.name || "").trim()) return "약을 고르거나 이름을 적어 주세요";
  if (f.type === "meal" && ML_KINDS.includes(f.kind) && f.amt !== "" && !(Number(f.amt) >= 0)) return "양을 숫자로 적어 주세요";
  if (f.type === "sleep" && f.end && f.end <= f.at) return "일어난 시각이 잠든 시각보다 늦어야 해요";
  if (f.type === "meal" && f.end && f.end <= f.at) return "다 먹은 시각이 시작보다 늦어야 해요";
  if (f.type === "symptom" && !f.tags.length && !(f.memo || "").trim()) return "증상을 고르거나 메모를 적어 주세요";
  if (f.type === "growth" && !f.h && !f.w) return "키나 몸무게 중 하나는 적어 주세요";
  if (f.at > Date.now() + 5 * MIN) return "아직 오지 않은 시각이에요. 시각을 확인해 주세요";
  return "";
}
export { icon };
