// 보드 모드 — 집에 켜 두는 아이패드용. 위에 사람 탭(브라우저 탭 모양), 아래에 그 사람의 간편 기록. 누르면 바로 기록된다.
import { S, setUI, peopleList, lastOf } from "../state.js";
import { TYPES, icon, ageLabel, orderedTypes, tempBand } from "../types.js";
import { nextFeedAt, remindReady } from "../remind.js";
import { quickMeal, quickDiaper, quickSleep, isBaby, feedingOf, startFeed, finishFeed } from "../quick.js";
import { esc, ago, fmtDur, fmtTime, fmtDay } from "../util.js";
import { openRecord } from "./sheet.js";
import { openDiaperQuick, openTempQuick } from "./quicksheet.js";

let lock = null;
// 화면이 꺼지지 않게 (지원하는 기기에서만). 화면을 다시 볼 때마다 새로 건다.
export async function keepAwake(on) {
  try {
    if (on && !lock && "wakeLock" in navigator && !document.hidden) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); }
    if (!on && lock) { await lock.release(); lock = null; }
  } catch { lock = null; }
}

let press = null, pressed = false;

export function renderBoard(el) {
  const now = Date.now();
  const list = peopleList();
  keepAwake(true);
  const p = list.find((x) => x.id === S.sel) || list[0];
  const tabs = list.map((x) => `<button class="btab" role="tab" data-btab="${x.id}" aria-selected="${x.id === p.id}"><span class="em">${esc(x.emoji || "🙂")}</span><span class="bn">${esc(x.nick)}${ageLabel(x) ? `<small>${ageLabel(x)}</small>` : ""}</span></button>`).join("");
  let tiles = "";
  if (p) {
    const pid = p.id, baby = isBaby(pid), next = remindReady() ? nextFeedAt(pid, now) : 0;
    tiles = orderedTypes(p).map((t) => {
      const last = lastOf(pid, t), asleep = t === "sleep" && last && !last.end, feed = t === "meal" && baby ? feedingOf(pid) : null;
      // 큰 글씨는 지금 상태(또는 종류), 작은 글씨는 마지막 기록과 누르면 일어나는 일
      const title = asleep ? "자는 중" : feed ? "먹는 중" : t === "meal" && baby ? "수유 시작" : TYPES[t].label;
      // 둘째 줄(굵게): 얼마 전인지·얼마째인지. 셋째 줄(작게): 무엇을 기록했는지·누르면 일어나는 일
      const main = asleep ? fmtDur(now - last.at) + "째" : feed ? fmtDur(now - feed.at) + "째" : !last ? "기록 없음" : ago(t === "sleep" ? last.end : last.at, now);
      let sub = asleep ? "누르면 일어남" : feed ? "누르면 다 먹음" : !last ? "" : t === "sleep" ? "일어남"
        : t === "temp" ? Number(last.v).toFixed(1) + "℃ " + tempBand(Number(last.v), S.meta).label
        : t === "meal" || t === "med" || t === "diaper" ? TYPES[t].summary(last) : "";
      if (t === "meal" && next && !feed) sub += (sub ? " · " : "") + "다음 알림 " + fmtTime(next);
      return `<button class="btile${asleep || feed ? " on" : ""}${last ? "" : " none"}" data-bt="${t}" style="--c:var(--c-${t})">${icon(t)}<span class="bt">${title}</span><span class="bm">${main}</span><span class="bs">${sub}</span></button>`;
    }).join("");
  }
  el.innerHTML = `<div class="board">
    <div class="bhead"><div><div class="bclock">${fmtTime(now)}</div><div class="sub">${esc(fmtDay(now).replace("오늘 · ", ""))}</div></div><button class="headbtn" data-act="exit" aria-label="보드 모드 닫기">${icon("home")}<span>홈</span></button></div>
    ${p ? `<div class="btabs" role="tablist" aria-label="가족">${tabs}</div>
    <div class="bpanel">${tiles ? `<div class="btiles">${tiles}</div><p class="bhint">누르면 바로 기록돼요 · 길게 누르면 자세히 입력</p>` : `<div class="empty">${esc(p.nick)}의 기록 종류가 꺼져 있어요.<br>설정에서 켜 주세요.</div>`}</div>`
      : `<div class="card empty">가족 구성원을 먼저 추가해 주세요.</div>`}
  </div>`;
  const pid = p?.id;
  el.onclick = (e) => {
    if (e.target.closest("[data-act=exit]")) { keepAwake(false); return setUI({ tab: "home" }); }
    const tab = e.target.closest("[data-btab]"); if (tab) return setUI({ sel: tab.dataset.btab });
    const t = e.target.closest("[data-bt]")?.dataset.bt; if (!t) return;
    if (pressed) { pressed = false; return; } // 길게 눌러 이미 입력창을 열었다
    if (t === "sleep") quickSleep(pid);
    else if (t === "diaper") openDiaperQuick(pid);
    else if (t === "temp") openTempQuick(pid);
    else if (t === "meal") { if (isBaby(pid)) { feedingOf(pid) ? finishFeed(pid) : startFeed(pid); } else quickMeal(pid); }
    else openRecord(t, pid);
  };
  const cancel = () => { clearTimeout(press); press = null; };
  el.onpointerdown = (e) => {
    const t = e.target.closest("[data-bt]")?.dataset.bt; cancel(); pressed = false; if (!t) return;
    press = setTimeout(() => { pressed = true; navigator.vibrate?.(12); openRecord(t, pid); }, 550);
  };
  el.onpointerup = el.onpointercancel = el.onpointerleave = cancel;
  el.onpointermove = (e) => { if (press && (Math.abs(e.movementX) > 6 || Math.abs(e.movementY) > 6)) cancel(); };
  el.oncontextmenu = (e) => { if (e.target.closest("[data-bt]")) e.preventDefault(); };
}
