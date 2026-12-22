// 기록이 쌓이면 보여 주는 '한눈에 보기' 문장.
// 원칙: 기록에서 계산한 사실만 말한다. 진단·용량 같은 의료 판단은 하지 않는다.
import { recsOf, medsFor, S } from "./state.js";
import { tempBands } from "./types.js";
import { DAY, HOUR, startOfDay, fmtDur, fmtShortDay, avg, round1, dayKey } from "./util.js";

export const fever = () => tempBands(S.meta).high; // 설정의 '고열' 시작 온도. 그래프 점선과 같은 값

function perDay(list, days, now, valueOf = () => 1, from = 0) {
  // 오늘 포함 days일 치를 날짜별로 더한다. from=1이면 그 앞 기간.
  const out = [];
  const today = startOfDay(now);
  for (let i = days - 1; i >= 0; i--) {
    const start = today - (i + from * days) * DAY;
    out.push({ start, value: list.filter((r) => r.at >= start && r.at < start + DAY).reduce((a, r) => a + valueOf(r), 0) });
  }
  return out;
}
export const dailySeries = perDay;

export function insights(pid, now = Date.now()) {
  const out = [], FEVER = fever();
  const all = recsOf(pid);
  const of = (t) => all.filter((r) => r.type === t);
  const within = (list, ms) => list.filter((r) => r.at >= now - ms && r.at <= now);

  // ----- 체온 -----
  const temps = of("temp");
  const t48 = within(temps, 48 * HOUR).reverse(); // 오래된 것부터
  if (t48.length >= 2) {
    const last3 = t48.slice(-3), diff = last3.at(-1).v - last3[0].v;
    const trend = diff >= 0.3 ? "오르는 중이에요" : diff <= -0.3 ? "내려가는 중이에요" : "비슷하게 유지되고 있어요";
    const max24 = Math.max(...within(temps, 24 * HOUR).map((r) => r.v), -Infinity);
    out.push({ type: "temp", t1: "체온이 " + trend, t2: "최근 측정 " + last3.map((r) => Number(r.v).toFixed(1)).join(" → ") + "℃" + (Number.isFinite(max24) ? " · 24시간 최고 " + max24.toFixed(1) + "℃" : "") });
  }
  let feverDays = 0;
  for (let i = 0; i < 14; i++) {
    const start = startOfDay(now) - i * DAY;
    const hot = temps.some((r) => r.at >= start && r.at < start + DAY && r.v >= FEVER);
    if (hot) feverDays++; else if (i > 0) break; // 오늘은 아직 안 쟀을 수 있으니 건너뛴다
  }
  if (feverDays >= 3) out.push({ type: "temp", t1: FEVER.toFixed(1) + "℃ 이상이 " + feverDays + "일째 기록됐어요", t2: "병원에 갈 때 분석 화면의 체온 그래프를 보여 주면 설명하기 쉬워요." });

  // ----- 복약 -----
  const meds = of("med");
  for (const m of medsFor(pid)) {
    const mine = meds.filter((r) => r.mid === m.id);
    if (m.daily) {
      const days = new Set(within(mine, 7 * DAY).map((r) => dayKey(r.at)));
      const span = Math.min(7, Math.floor((now - (mine.at(-1)?.at ?? now)) / DAY) + 1);
      if (mine.length) out.push({ type: "med", t1: m.name + " · 지난 " + span + "일 중 " + Math.min(days.size, span) + "일 챙겼어요", t2: days.size >= span ? "빠진 날이 없어요." : "빠진 날이 있어요. 타임라인에서 확인해 보세요." });
    } else if (m.gapH) {
      const recent = within(mine, 30 * DAY).reverse();
      let early = 0; const gaps = [];
      for (let i = 1; i < recent.length; i++) { const g = recent[i].at - recent[i - 1].at; if (g < m.gapH * HOUR) early++; if (g < DAY) gaps.push(g); }
      if (early) out.push({ type: "med", t1: m.name + " · 등록한 간격보다 일찍 먹은 적이 " + early + "번 있어요", t2: "등록한 최소 간격은 " + m.gapH + "시간이에요. 최근 30일 기록 기준." });
      else if (gaps.length >= 2) out.push({ type: "med", t1: m.name + " · 평균 " + fmtDur(avg(gaps)) + " 간격으로 먹었어요", t2: "등록한 최소 간격 " + m.gapH + "시간을 지켰어요." });
    }
  }

  // ----- 수면 -----
  const sleeps = of("sleep").filter((r) => r.end);
  const dur = (r) => r.end - r.at;
  const s7 = perDay(sleeps, 7, now, dur).filter((d) => d.value > 0);
  const sPrev = perDay(sleeps, 7, now, dur, 1).filter((d) => d.value > 0);
  if (s7.length >= 3) {
    const a = avg(s7.map((d) => d.value));
    let t2 = "최근 7일 중 기록한 " + s7.length + "일 기준이에요.";
    if (sPrev.length >= 3) { const d = a - avg(sPrev.map((x) => x.value)); t2 = Math.abs(d) < 20 * 60000 ? "그 전 주와 비슷해요." : "그 전 주보다 " + fmtDur(Math.abs(d)) + (d > 0 ? " 늘었어요." : " 줄었어요."); }
    out.push({ type: "sleep", t1: "하루 평균 " + fmtDur(a) + " 잤어요", t2 });
  }

  // ----- 기저귀 -----
  const diapers = of("diaper");
  const d7 = perDay(diapers, 7, now).filter((d) => d.value > 0);
  if (d7.length >= 3) {
    const lastPoo = diapers.find((r) => r.poo);
    out.push({ type: "diaper", t1: "기저귀를 하루 평균 " + round1(avg(d7.map((d) => d.value))) + "번 갈았어요", t2: lastPoo ? "마지막 대변은 " + (now - lastPoo.at < DAY ? fmtDur(now - lastPoo.at) + " 전" : fmtShortDay(lastPoo.at)) + "이에요." : "최근 대변 기록이 없어요." });
  }

  // ----- 식사 -----
  const meals = of("meal");
  const ml = (r) => (r.unit === "ml" ? Number(r.amt) || 0 : 0);
  const m7 = perDay(meals, 7, now, ml).filter((d) => d.value > 0);
  const mPrev = perDay(meals, 7, now, ml, 1).filter((d) => d.value > 0);
  if (m7.length >= 3) {
    const a = avg(m7.map((d) => d.value));
    let t2 = "최근 7일 중 기록한 " + m7.length + "일 기준이에요.";
    if (mPrev.length >= 3) { const d = a - avg(mPrev.map((x) => x.value)); t2 = Math.abs(d) < 30 ? "그 전 주와 비슷해요." : "그 전 주보다 하루 " + Math.round(Math.abs(d)) + "ml " + (d > 0 ? "늘었어요." : "줄었어요."); }
    out.push({ type: "meal", t1: "수유량은 하루 평균 " + Math.round(a) + "ml예요", t2 });
  } else {
    const c7 = perDay(meals, 7, now).filter((d) => d.value > 0);
    if (c7.length >= 3) out.push({ type: "meal", t1: "식사를 하루 평균 " + round1(avg(c7.map((d) => d.value))) + "번 기록했어요", t2: "최근 7일 중 기록한 " + c7.length + "일 기준이에요." });
  }

  // ----- 키·몸무게 -----
  const g = of("growth");
  for (const [k, unit, name] of [["w", "kg", "몸무게"], ["h", "cm", "키"]]) {
    const pts = g.filter((r) => r[k]);
    if (pts.length >= 2) { const d = round1(pts[0][k] - pts[1][k]); out.push({ type: "growth", t1: name + " " + pts[0][k] + unit, t2: fmtShortDay(pts[1].at) + " 기록보다 " + (d > 0 ? "+" : "") + d + unit }); }
  }

  // ----- 증상 -----
  const counts = {};
  within(of("symptom"), 30 * DAY).forEach((r) => (r.tags || []).forEach((t) => (counts[t] = (counts[t] || 0) + 1)));
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (top.length && top[0][1] >= 2) out.push({ type: "symptom", t1: "최근 30일 동안 " + top[0][0] + " 기록이 가장 많았어요", t2: top.map(([t, n]) => t + " " + n + "번").join(" · ") });
  const visits = within(of("hospital"), 90 * DAY).length;
  if (visits >= 2) out.push({ type: "hospital", t1: "최근 90일 동안 병원에 " + visits + "번 다녀왔어요", t2: "마지막 방문은 " + fmtShortDay(of("hospital")[0].at) + "이에요." });

  return out;
}
