// 보드 모드 — 집에 켜 두는 아이패드용. 큰 버튼을 한 번 누르면 바로 기록된다(식사는 지난번과 같은 양).
import { setUI, peopleList, lastOf, recsOf } from "../state.js";
import { TYPES, icon, ageLabel } from "../types.js";
import { nextFeedAt, remindReady } from "../remind.js";
import { quickMeal, quickDiaper, quickSleep, isBaby, feedingOf, startFeed, finishFeed } from "../quick.js";
import { esc, ago, fmtDur, fmtTime, fmtDay } from "../util.js";
import { openRecord } from "./sheet.js";
import { openDiaperQuick } from "./quicksheet.js";

let lock = null;
// 화면이 꺼지지 않게 (지원하는 기기에서만). 화면을 다시 볼 때마다 새로 건다.
export async function keepAwake(on) {
  try {
    if (on && !lock && "wakeLock" in navigator && !document.hidden) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); }
    if (!on && lock) { await lock.release(); lock = null; }
  } catch { lock = null; }
}

export function renderBoard(el) {
  const now = Date.now();
  const list = peopleList().filter((p) => ["meal", "diaper", "sleep"].some((t) => p.types?.[t]));
  keepAwake(true);
  const cards = list.map((p) => {
    const meal = lastOf(p.id, "meal"), sl = lastOf(p.id, "sleep"), asleep = sl && !sl.end;
    const lastPee = recsOf(p.id, "diaper").find((r) => r.pee), lastPoo = recsOf(p.id, "diaper").find((r) => r.poo);
    const next = remindReady() ? nextFeedAt(p.id, now) : 0;
    const btn = (act, type, title, sub, extra = "") => `<button class="bbtn ${extra}" data-act="${act}" data-pid="${p.id}" style="--c:var(--c-${type})">${icon(type)}<span class="bt">${title}</span><span class="bs">${sub}</span></button>`;
    let h = `<section class="bcard"><h2><span class="em">${esc(p.emoji || "🙂")}</span>${esc(p.nick)}${ageLabel(p) ? `<small>${ageLabel(p)}</small>` : ""}</h2>`;
    const feed = isBaby(p.id) ? feedingOf(p.id) : null;
    if (p.types?.meal) h += (isBaby(p.id)
      ? (feed ? btn("meal", "meal", "먹는 중", fmtDur(now - feed.at) + "째 · 누르면 다 먹음(양 입력)", "on") : btn("meal", "meal", "수유 시작", (meal ? TYPES.meal.summary(meal) + " · " + ago(meal.at, now) : "기록 없음") + (next ? " · 다음 알림 " + fmtTime(next) : "")))
      : btn("meal", "meal", meal ? TYPES.meal.summary(meal) : "식사 기록", (meal ? ago(meal.at, now) : "기록 없음") + (next ? " · 다음 알림 " + fmtTime(next) : ""))) + `<button class="blink" data-act="mealedit" data-pid="${p.id}">${isBaby(p.id) ? "직접 입력" : "양 바꿔서 기록"}</button>`;
    if (p.types?.diaper) h += `<div class="brow">${btn("pee", "diaper", "소변", lastPee ? ago(lastPee.at, now) : "기록 없음")}${btn("poo", "diaper", "대변", lastPoo ? ago(lastPoo.at, now) : "기록 없음")}</div>`;
    if (p.types?.sleep) h += btn("sleep", "sleep", asleep ? "자는 중" : "잠들었어요", asleep ? fmtDur(now - sl.at) + "째 · 누르면 일어남" : sl ? ago(sl.end, now) + "에 일어남" : "기록 없음", asleep ? "on" : "");
    return h + `</section>`;
  }).join("");
  el.innerHTML = `<div class="board">
    <div class="bhead"><div><div class="bclock">${fmtTime(now)}</div><div class="sub">${esc(fmtDay(now).replace("오늘 · ", ""))} · 누르면 바로 기록돼요</div></div><button class="headbtn" data-act="exit" aria-label="보드 모드 닫기">${icon("home")}<span>홈</span></button></div>
    ${cards ? `<div class="bgrid" style="--n:${Math.min(3, list.length)}">${cards}</div>` : `<div class="card empty">식사·기저귀·수면을 기록하는 구성원이 없어요.<br>설정에서 구성원의 기록 종류를 켜 주세요.</div>`}
  </div>`;
  el.onclick = (e) => {
    const t = e.target.closest("[data-act]"); if (!t) return;
    const { act, pid } = t.dataset;
    if (act === "exit") { keepAwake(false); setUI({ tab: "home" }); }
    else if (act === "meal") { if (isBaby(pid)) { feedingOf(pid) ? finishFeed(pid) : startFeed(pid); } else quickMeal(pid); }
    else if (act === "mealedit") openRecord("meal", pid);
    else if (act === "pee") quickDiaper(pid, "pee");
    else if (act === "poo") openDiaperQuick(pid, "color"); // 대변은 색을 고른 뒤 저장
    else if (act === "sleep") quickSleep(pid);
  };
}
