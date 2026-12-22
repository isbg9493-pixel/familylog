// 시작점 — 탭 전환과 화면 그리기만 맡는다.
import { S, onChange, onRemoteRecords, boot, setUI, typesOf, peopleList } from "./state.js";
import { icon, TYPES } from "./types.js";
import { openRecord, toast } from "./views/sheet.js";
import { openPersonEditor } from "./views/settings.js";
import { $ } from "./util.js";
import { renderHome } from "./views/home.js";
import { renderTimeline } from "./views/timeline.js";
import { renderAnalysis } from "./views/analysis.js";
import { renderSettings } from "./views/settings.js";
import { renderOnboarding } from "./views/onboarding.js";
import { renderBoard, keepAwake } from "./views/board.js";
import { renderSummary } from "./views/summary.js";

const FULL = { board: renderBoard, summary: renderSummary }; // 탭 막대 없이 화면 전체를 쓰는 곳

const TABS = [["home", "홈", "home", renderHome], ["timeline", "타임라인", "list", renderTimeline], ["analysis", "분석", "chart", renderAnalysis], ["settings", "설정", "gear", renderSettings]];
const view = $("#view"), tabbar = $("#tabbar");
let lastTab = "";

function render() {
  if (!S.fid) { tabbar.classList.add("hidden"); view.onclick = view.onchange = null; return renderOnboarding(view); }
  if (!S.loaded) { tabbar.classList.add("hidden"); view.innerHTML = `<div class="empty" style="padding-top:30dvh">불러오는 중이에요…</div>`; return; }
  view.onclick = view.onchange = view.ontouchstart = view.ontouchend = view.onpointerdown = view.onpointerup = view.onpointercancel = view.onpointerleave = view.onpointermove = view.oncontextmenu = null;
  document.body.classList.toggle("boardmode", S.tab === "board");
  if (FULL[S.tab]) { tabbar.classList.add("hidden"); FULL[S.tab](view); if (lastTab !== S.tab) { window.scrollTo(0, 0); lastTab = S.tab; } return; }
  keepAwake(false);
  tabbar.classList.remove("hidden");
  const tabBtn = ([k, label, ic]) => `<button data-tab="${k}" ${S.tab === k ? 'aria-current="page"' : ""}>${icon(ic)}${label}</button>`;
  tabbar.innerHTML = TABS.slice(0, 2).map(tabBtn).join("") + `<button class="fab" data-fab aria-label="기록하기"><span>${icon("plus")}</span>기록</button>` + TABS.slice(2).map(tabBtn).join("");
  TABS.find(([k]) => k === S.tab)[3](view);
  if (lastTab !== S.tab) { window.scrollTo(0, 0); lastTab = S.tab; }
}
tabbar.onclick = (e) => {
  const b = e.target.closest("[data-tab],[data-fab]"); if (!b) return;
  if (b.dataset.tab) return setUI({ tab: b.dataset.tab });
  if (!peopleList().length) return openPersonEditor();
  const person = S.people[S.sel] || peopleList()[0];
  openRecord(typesOf(person).filter((t) => TYPES[t])[0] || "temp");
};
onChange(render);
// 앱이 열려 있을 때 가족이 기록하면 알림 띠로 알려 준다
onRemoteRecords((list) => {
  const r = list[0], who = S.people[r.pid]?.nick;
  if (!who || !TYPES[r.type] || $("#sheet").classList.contains("open")) return;
  toast((r.byNick || "가족") + " 님이 " + who + " " + TYPES[r.type].label + (list.length > 1 ? " 외 " + (list.length - 1) + "개" : "") + " 기록을 남겼어요");
});
setInterval(() => { if (S.fid && S.loaded && (S.tab === "home" || S.tab === "board") && !$("#sheet").classList.contains("open")) render(); }, 30000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.fid && S.loaded) render(); });

if (new URLSearchParams(location.search).get("board") === "1") S.tab = "board"; // 주소 끝에 ?board=1 을 붙이면 보드 모드로 바로 열린다
boot().catch((e) => {
  console.error(e);
  view.innerHTML = `<div class="onb"><h1>연결하지 못했어요</h1><p>인터넷 연결을 확인하고 다시 열어 주세요.</p><div class="stack"><button class="btn primary block" onclick="location.reload()">다시 시도</button></div></div>`;
});
