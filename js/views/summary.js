// 병원용 요약 — 진료실에서 보여 주거나 화면을 찍어 두는 한 장. 최근 3일/7일의 체온·약·증상·먹고 잔 것.
import { S, setUI, recsOf, medsFor } from "../state.js";
import { TYPES, tempBand, tempBands, ageLabel, icon } from "../types.js";
import { lineChart } from "../charts.js";
import { tgSend } from "../notify.js";
import { esc, fmtTime, fmtShortDay, fmtDur, startOfDay, DAY, HOUR } from "../util.js";
import { typeChip, bandBadge } from "./common.js";
import { toast } from "./sheet.js";

const V = { days: 3 };
const plain = (h) => String(h).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const when = (ts) => fmtShortDay(ts) + " " + fmtTime(ts);

function gather(pid, now) {
  const from = startOfDay(now) - (V.days - 1) * DAY;
  const inR = recsOf(pid).filter((r) => r.at >= from && r.at <= now).reverse(); // 오래된 것부터
  const of = (t) => inR.filter((r) => r.type === t);
  const feverIds = new Set(medsFor(pid).filter((m) => m.fever).map((m) => m.id));
  const days = [];
  for (let d = from; d <= startOfDay(now); d += DAY) {
    const day = inR.filter((r) => r.at >= d && r.at < d + DAY);
    const meals = day.filter((r) => r.type === "meal"), ml = meals.reduce((a, r) => a + (r.unit === "ml" ? Number(r.amt) || 0 : 0), 0);
    const dia = day.filter((r) => r.type === "diaper");
    const sleep = recsOf(pid, "sleep").filter((r) => r.end && r.end >= d && r.end < d + DAY).reduce((a, r) => a + (r.end - r.at), 0);
    const temps = day.filter((r) => r.type === "temp").map((r) => Number(r.v));
    days.push({ d, maxT: temps.length ? Math.max(...temps) : null, meal: meals.length ? (ml ? ml + "ml · " : "") + meals.length + "번" : "–", pee: dia.filter((r) => r.pee).length, poo: dia.filter((r) => r.poo).length, hasDia: dia.length > 0, sleep });
  }
  return { from, temps: of("temp"), meds: of("med"), feverIds, symptoms: of("symptom"), visits: of("hospital"), days };
}

function asText(pid, now) {
  const p = S.people[pid], g = gather(pid, now), L = [];
  L.push("[" + p.nick + (ageLabel(p) ? " " + ageLabel(p) : "") + "] 최근 " + V.days + "일 요약 (" + when(now) + " 기준)");
  if (g.temps.length) { L.push("", "■ 체온"); g.temps.forEach((r) => L.push(when(r.at) + "  " + Number(r.v).toFixed(1) + "℃ (" + tempBand(Number(r.v), S.meta).label + ")" + (r.site ? " " + r.site : ""))); }
  if (g.meds.length) { L.push("", "■ 약"); g.meds.forEach((r) => L.push(when(r.at) + "  " + plain(TYPES.med.summary(r)))); }
  if (g.symptoms.length) { L.push("", "■ 증상"); g.symptoms.forEach((r) => L.push(when(r.at) + "  " + ((r.tags || []).join(", ") || "메모") + (r.memo ? " — " + r.memo : ""))); }
  if (g.visits.length) { L.push("", "■ 병원"); g.visits.forEach((r) => L.push(when(r.at) + (r.memo ? "  " + r.memo : ""))); }
  L.push("", "■ 날짜별");
  g.days.forEach((d) => L.push(fmtShortDay(d.d) + "  최고 " + (d.maxT ? d.maxT.toFixed(1) + "℃" : "–") + " · 식사 " + d.meal + (d.hasDia ? " · 소변 " + d.pee + " 대변 " + d.poo : "") + (d.sleep ? " · 수면 " + fmtDur(d.sleep) : "")));
  return L.join("\n");
}

export function renderSummary(el) {
  const pid = S.sel, p = S.people[pid], now = Date.now();
  if (!p) return setUI({ tab: "home" });
  const g = gather(pid, now);
  const xMin = g.from, xMax = startOfDay(now) + DAY;
  const pts = g.temps.map((r) => ({ x: r.at, y: Number(r.v) }));
  const ys = pts.map((q) => q.y);
  const marks = g.meds.filter((r) => g.feverIds.has(r.mid)).map((r) => r.at);
  const labels = []; for (let i = 0; i < V.days; i += V.days > 4 ? 2 : 1) labels.push({ x: xMin + i * DAY + 12 * HOUR, text: fmtShortDay(xMin + i * DAY) });
  const chart = pts.length >= 2 ? lineChart({ points: pts, xMin, xMax, yMin: Math.min(36, Math.floor(Math.min(...ys))), yMax: Math.max(39, Math.ceil(Math.max(...ys) + 0.1)), color: "var(--c-temp)", refY: tempBands(S.meta).high, marks, xLabels: labels, label: "체온 그래프" }) + `<p class="note" style="padding:6px 0 0">점선은 고열 기준 ${tempBands(S.meta).high.toFixed(1)}℃${marks.length ? " · 보라색 세모는 해열제" : ""}</p>` : "";
  const list = (type, rows, fn) => rows.length ? `<div class="card"><div class="card-title"><span style="display:flex;align-items:center;gap:8px">${typeChip(type)}${TYPES[type].label} ${rows.length}번</span></div><div class="sumrows">${rows.map(fn).join("")}</div></div>` : "";
  const row = (ts, main, sub = "") => `<div class="sumrow"><span class="st">${when(ts)}</span><span class="sm">${main}${sub ? `<br><span class="t2">${sub}</span>` : ""}</span></div>`;

  el.innerHTML = `<div class="narrow summary">
    <div class="head"><div><div class="sub">${when(now)} 기준</div><h1>${esc(p.emoji || "")} ${esc(p.nick)}${ageLabel(p) ? ` <small style="font-size:1rem;color:var(--label-2);font-weight:500">${ageLabel(p)}</small>` : ""} · 최근 ${V.days}일</h1></div><button class="headbtn" data-back aria-label="홈으로">${icon("home")}<span>홈</span></button></div>
    <div class="seg" role="group" aria-label="기간" style="margin-bottom:12px">${[3, 7].map((n) => `<button data-days="${n}" aria-pressed="${V.days === n}">최근 ${n}일</button>`).join("")}</div>
    ${g.temps.length ? `<div class="card"><div class="card-title"><span style="display:flex;align-items:center;gap:8px">${typeChip("temp")}체온 ${g.temps.length}번 · 최고 ${Math.max(...ys).toFixed(1)}℃</span></div>${chart}<div class="sumrows" style="margin-top:8px">${g.temps.slice().reverse().map((r) => row(r.at, Number(r.v).toFixed(1) + "℃" + bandBadge(r.v) + (r.site ? ` <span class="t2">${esc(r.site)}</span>` : ""), r.memo ? esc(r.memo) : "")).join("")}</div></div>` : ""}
    ${list("med", g.meds.slice().reverse(), (r) => row(r.at, TYPES.med.summary(r) + (g.feverIds.has(r.mid) ? `<span class="badge">해열제</span>` : ""), r.memo ? esc(r.memo) : ""))}
    ${list("symptom", g.symptoms.slice().reverse(), (r) => row(r.at, (r.tags || []).map(esc).join(", ") || "메모", r.memo ? esc(r.memo) : ""))}
    ${list("hospital", g.visits.slice().reverse(), (r) => row(r.at, "병원 다녀옴", r.memo ? esc(r.memo) : ""))}
    <div class="card"><div class="card-title"><span>날짜별</span></div>
      <table class="sumtable"><thead><tr><th>날짜</th><th>최고 체온</th><th>식사</th><th>소변·대변</th><th>수면</th></tr></thead><tbody>
      ${g.days.slice().reverse().map((d) => `<tr><td>${fmtShortDay(d.d)}</td><td>${d.maxT ? d.maxT.toFixed(1) + "℃" : "–"}</td><td>${d.meal}</td><td>${d.hasDia ? d.pee + " · " + d.poo : "–"}</td><td>${d.sleep ? fmtDur(d.sleep) : "–"}</td></tr>`).join("")}
      </tbody></table></div>
    ${!g.temps.length && !g.meds.length && !g.symptoms.length ? `<p class="note">이 기간에 체온·약·증상 기록은 없어요.</p>` : ""}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button class="btn tint" data-share>글로 보내기</button><button class="btn" data-copy>글 복사</button>${S.meta?.tgToken && S.meta?.tgChat ? `<button class="btn" data-tg>가족방으로</button>` : ""}</div>
    <p class="note">화면을 찍어 두면 진료실에서 바로 보여 줄 수 있어요. 기록을 모아 보여 주는 화면이고 진단은 아니에요.</p></div>`;
  el.onclick = (e) => {
    const t = e.target.closest("[data-days],[data-back],[data-share],[data-copy],[data-tg]"); if (!t) return;
    const d = t.dataset, text = asText(pid, Date.now());
    if (d.days) { V.days = Number(d.days); renderSummary(el); }
    else if ("back" in d) setUI({ tab: "home" });
    else if ("copy" in d) navigator.clipboard?.writeText(text).then(() => toast("복사했어요"), () => toast("복사하지 못했어요"));
    else if ("share" in d) { if (navigator.share) navigator.share({ text }).catch(() => {}); else navigator.clipboard?.writeText(text).then(() => toast("공유를 쓸 수 없어서 복사했어요")); }
    else if ("tg" in d) tgSend(S.meta.tgToken, S.meta.tgChat, text).then((r) => toast(r.ok ? "가족방으로 보냈어요" : "보내지 못했어요: " + r.why));
  };
}
