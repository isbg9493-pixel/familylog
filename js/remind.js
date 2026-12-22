// 간격 알림 — "마지막 수유 후 N시간", "등록한 약 간격"이 지나면 가족방으로 알린다.
// 시각을 재는 일은 구글 앱스 스크립트(gas/Code.gs)가 맡는다. 앱은 기록이 바뀔 때마다 예약을 새로 건다.
// 간격 숫자는 가족이 설정한 값만 쓴다(구성원의 feedH, 약의 gapH).
import { S, recsOf, medsFor } from "./state.js";
import { TYPES } from "./types.js";
import { fmtTime, fmtDur, fmtDay, HOUR, DAY, startOfDay } from "./util.js";

const GAS_RE = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
export const cleanGasUrl = (v) => { const u = String(v || "").trim(); return GAS_RE.test(u) ? u : ""; };
export const remindReady = (m = S.meta) => !!(m?.gasUrl && m.tgToken && m.tgChat);

const sent = new Map(); // 같은 예약을 되풀이해 보내지 않게 (key → 마지막으로 건 시각)
function post(body) {
  if (!remindReady()) return Promise.resolve(false);
  // 응답은 읽지 못한다(no-cors). 값은 주소가 아니라 본문에 담는다.
  return fetch(S.meta.gasUrl, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...body, token: S.meta.tgToken, chat: S.meta.tgChat }) }).then(() => true, () => false);
}
function setJob(key, at, text) { const sig = at + "|" + text; if (sent.get(key) === sig) return; sent.set(key, sig); post({ action: "set", key, at, text }); }
function cancelJob(key) { if (sent.get(key) === 0) return; sent.set(key, 0); post({ action: "cancel", key }); }
const plain = (h) => String(h).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

// 다음 알림 시각 (없으면 0)
export function nextFeedAt(pid, now = Date.now()) {
  const p = S.people[pid], last = recsOf(pid, "meal").find((r) => r.at <= now);
  if (!p?.feedH || !last) return 0;
  const due = last.at + p.feedH * HOUR;
  return due > now ? due : 0;
}

// 한 구성원의 예약을 지금 기록에 맞춰 다시 건다.
export function resched(pid) {
  if (!remindReady() || !S.people[pid]) return;
  const now = Date.now(), p = S.people[pid];
  const lastMeal = recsOf(pid, "meal").find((r) => r.at <= now);
  const feedAt = nextFeedAt(pid, now);
  if (feedAt) setJob("feed_" + pid, feedAt, "🍼 " + p.nick + " · 마지막 식사 후 " + fmtDur(p.feedH * HOUR) + "이 지났어요\n마지막: " + fmtTime(lastMeal.at) + " " + plain(TYPES.meal.summary(lastMeal)));
  else cancelJob("feed_" + pid);

  reschedPlans(pid);
  for (const m of medsFor(pid)) {
    const key = "med_" + pid + "_" + m.id;
    const last = recsOf(pid, "med").find((r) => r.mid === m.id && r.at <= now);
    const due = last && m.gapH && !m.daily && m.remind !== false ? last.at + m.gapH * HOUR : 0;
    if (due > now) setJob(key, due, "💊 " + p.nick + " · " + m.name + " 등록한 간격 " + fmtDur(m.gapH * HOUR) + "이 지났어요\n마지막: " + fmtTime(last.at) + (last.dose ? " " + last.dose : ""));
    else cancelJob(key);
  }
}
// 일정: 전날 저녁 8시에 한 번 알린다. (이미 지난 시각이면 걸지 않는다)
export const planRemindAt = (plan) => startOfDay(plan.at) - DAY + 20 * HOUR;
function reschedPlans(pid) {
  const now = Date.now(), p = S.people[pid];
  for (const [id, plan] of Object.entries(p.plans || {})) {
    const at = planRemindAt(plan);
    if (at > now) setJob("plan_" + id, at, "🗓️ 내일 일정: " + p.nick + " · " + plan.title + "\n" + fmtDay(plan.at, plan.at) + " " + fmtTime(plan.at) + (plan.memo ? "\n메모: " + plan.memo : ""));
    else cancelJob("plan_" + id);
  }
}
export function reschedAll() { sent.clear(); Object.keys(S.people).forEach(resched); }
export const remindTest = () => post({ action: "test", text: "⏰ 간격 알림 시험이에요. 이 메시지가 보이면 간격 알림 설정이 끝났어요." });
