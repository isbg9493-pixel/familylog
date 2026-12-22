// 분석 — 쌓인 기록을 문장과 그래프로 보여 준다.
import { S, setUI, recsOf, medsFor, peopleList } from "../state.js";
import { insights, dailySeries, fever } from "../insights.js";
import { lineChart, barChart } from "../charts.js";
import { esc, DAY, HOUR, startOfDay, fmtShortDay, round1 } from "../util.js";
import { peopleBar, typeChip } from "./common.js";
import { episodes } from "../episodes.js";

const V = { days: 7 };

function tempChart(pid, now) {
  const span = V.days === 7 ? 3 : 14;
  const xMin = startOfDay(now) - (span - 1) * DAY, xMax = startOfDay(now) + DAY;
  const pts = recsOf(pid, "temp").filter((r) => r.at >= xMin && r.at <= xMax).reverse().map((r) => ({ x: r.at, y: Number(r.v) }));
  if (pts.length < 2) return "";
  const ys = pts.map((p) => p.y);
  const yMin = Math.min(36, Math.floor(Math.min(...ys))), yMax = Math.max(39, Math.ceil(Math.max(...ys) + 0.1));
  const feverMeds = new Set(medsFor(pid).filter((m) => m.fever).map((m) => m.id));
  const marks = recsOf(pid, "med").filter((r) => feverMeds.has(r.mid)).map((r) => r.at);
  const xLabels = []; for (let i = 0; i < span; i += span > 7 ? 3 : 1) xLabels.push({ x: xMin + i * DAY + 12 * HOUR, text: fmtShortDay(xMin + i * DAY) });
  return card("temp", "체온 · 최근 " + span + "일", lineChart({ points: pts, xMin, xMax, yMin, yMax, color: "var(--c-temp)", refY: fever(), marks, xLabels, label: "체온 그래프" })
    + `<p class="note" style="padding:6px 0 0">점선은 고열 기준 ${fever().toFixed(1)}℃${marks.length ? " · 보라색 세모는 해열제를 먹은 때" : ""}</p>`);
}
function bars(pid, type, title, valueOf, fmt, filter = () => true) {
  const list = recsOf(pid, type).filter(filter);
  const series = dailySeries(list, V.days, Date.now(), valueOf);
  if (series.filter((d) => d.value > 0).length < 2) return "";
  const every = V.days > 7 ? 5 : 1;
  return card(type, title + " · 최근 " + V.days + "일", barChart({ bars: series.map((d, i) => ({ value: d.value, label: i % every === 0 || i === series.length - 1 ? fmtShortDay(d.start) : "" })), color: `var(--c-${type})`, fmt, label: title + " 막대그래프" }));
}
function growthChart(pid, key, unit, name) {
  const pts = recsOf(pid, "growth").filter((r) => r[key]).reverse().map((r) => ({ x: r.at, y: Number(r[key]) }));
  if (pts.length < 2) return "";
  const ys = pts.map((p) => p.y), pad = Math.max(0.5, (Math.max(...ys) - Math.min(...ys)) * 0.2);
  return card("growth", name + " (" + unit + ")", lineChart({ points: pts, xMin: pts[0].x, xMax: pts.at(-1).x, yMin: Math.min(...ys) - pad, yMax: Math.max(...ys) + pad, color: "var(--c-growth)", xLabels: [{ x: pts[0].x, text: fmtShortDay(pts[0].x) }, { x: pts.at(-1).x, text: fmtShortDay(pts.at(-1).x) }], label: name + " 그래프" }));
}
// 아팠던 기간: 이 사람의 묶음 목록 + 가족 전체 흐름(최근 60일 띠)
function episodeCards(pid, now) {
  const mine = episodes(pid).slice(0, 5);
  const line = (e) => [e.days + "일", e.maxTemp ? "최고 " + e.maxTemp.toFixed(1) + "℃" : "", e.feverMedCount ? "해열제 " + e.feverMedCount + "번" : "", e.visits ? "병원 " + e.visits + "번" : ""].filter(Boolean).join(" · ");
  const list = mine.length ? mine.map((e) => `<div class="insight">${typeChip("symptom")}<div><div class="t1">${fmtShortDay(e.start)}${e.days > 1 ? " ~ " + fmtShortDay(e.end) : ""}${e.ongoing ? `<span class="badge">이어지는 중</span>` : ""}</div><div class="t2">${line(e)}${e.tags.length ? "<br>" + e.tags.map(esc).join(", ") : ""}</div></div></div>`).join("") : `<div class="empty">아팠던 기록이 아직 없어요.</div>`;
  const SPAN = 60, from = startOfDay(now) - (SPAN - 1) * DAY, pct = (t) => Math.max(0, Math.min(100, ((t - from) / (SPAN * DAY)) * 100));
  const rows = peopleList().map((p) => ({ p, eps: episodes(p.id).filter((e) => e.end >= from) }));
  const flow = rows.some((r) => r.eps.length) && rows.length > 1 ? `<div class="card"><div class="card-title"><span>가족 흐름 · 최근 ${SPAN}일</span></div>
    ${rows.map((r) => `<div class="flowrow"><span class="fn">${esc(r.p.emoji || "")} ${esc(r.p.nick)}</span><span class="ft">${r.eps.map((e) => `<i style="left:${pct(e.start)}%;width:${Math.max(2, pct(e.end + DAY) - pct(e.start))}%" title="${fmtShortDay(e.start)}"></i>`).join("")}</span></div>`).join("")}
    <div class="flowrow"><span class="fn"></span><span class="fx"><span>${fmtShortDay(from)}</span><span>${fmtShortDay(from + 30 * DAY)}</span><span>오늘</span></span></div>
    <p class="note" style="padding:4px 0 0">분홍 띠는 고열이나 증상 기록이 이어진 기간이에요.</p></div>` : "";
  return `<div class="card"><div class="card-title"><span>${esc(S.people[pid].nick)} · 아팠던 기간</span></div>${list}</div>${flow}`;
}
const card = (type, title, body) => `<div class="card"><div class="card-title"><span style="display:flex;align-items:center;gap:8px">${typeChip(type)}${esc(title)}</span></div>${body}</div>`;

export function renderAnalysis(el) {
  const head = `<div class="head"><h1>분석</h1></div>`;
  if (!peopleList().length) { el.innerHTML = `<div class="narrow">${head}<div class="card empty">구성원을 추가하고 기록을 남기면 여기에서 흐름을 볼 수 있어요.</div></div>`; return; }
  const pid = S.sel, now = Date.now();
  const ins = insights(pid, now);
  const insHTML = ins.length
    ? ins.map((i) => `<div class="insight">${typeChip(i.type)}<div><div class="t1">${esc(i.t1)}</div><div class="t2">${esc(i.t2)}</div></div></div>`).join("")
    : `<div class="empty">기록이 며칠 더 쌓이면 흐름을 정리해서 알려 드릴게요.</div>`;
  const ml = (r) => (r.unit === "ml" ? Number(r.amt) || 0 : 0);
  const hasMl = recsOf(pid, "meal").some((r) => r.unit === "ml" && r.amt);
  const charts = [
    tempChart(pid, now),
    bars(pid, "sleep", "하루 수면 시간", (r) => (r.end - r.at) / HOUR, (v) => round1(v), (r) => r.end),
    hasMl ? bars(pid, "meal", "하루 수유량 (ml)", ml, (v) => Math.round(v)) : bars(pid, "meal", "하루 식사 횟수", () => 1, (v) => v),
    bars(pid, "diaper", "하루 기저귀 횟수", () => 1, (v) => v),
    growthChart(pid, "w", "kg", "몸무게"), growthChart(pid, "h", "cm", "키"),
  ].filter(Boolean).join("");
  el.innerHTML = `${head}${peopleBar()}
    <div class="cols"><div>
      <div class="card"><div class="card-title"><span>${esc(S.people[pid].nick)} · 한눈에 보기</span></div>${insHTML}</div>
      ${episodeCards(pid, now)}
      <p class="note">기록을 계산해서 보여 주는 참고 정보예요. 걱정되는 점이 있으면 병원이나 약국에 물어봐 주세요.</p>
    </div><div>
      <div class="seg" style="margin:12px 0" role="group" aria-label="기간">${[7, 30].map((n) => `<button data-days="${n}" aria-pressed="${V.days === n}">최근 ${n}일</button>`).join("")}</div>
      ${charts || `<div class="card empty">그래프로 그릴 기록이 아직 부족해요.</div>`}
    </div></div>`;
  el.onclick = (e) => {
    const t = e.target.closest("[data-person],[data-days]"); if (!t) return;
    if (t.dataset.person) setUI({ sel: t.dataset.person });
    else { V.days = Number(t.dataset.days); renderAnalysis(el); }
  };
}
