// 시작점 — 탭 전환과 화면 그리기만 맡는다.
import { S, onChange, boot, setUI } from "./state.js";
import { icon } from "./types.js";
import { $ } from "./util.js";
import { renderHome } from "./views/home.js";
import { renderTimeline } from "./views/timeline.js";
import { renderAnalysis } from "./views/analysis.js";
import { renderSettings } from "./views/settings.js";
import { renderOnboarding } from "./views/onboarding.js";

const TABS = [["home", "홈", "home", renderHome], ["timeline", "기록", "list", renderTimeline], ["analysis", "분석", "chart", renderAnalysis], ["settings", "설정", "gear", renderSettings]];
const view = $("#view"), tabbar = $("#tabbar");
let lastTab = "";

function render() {
  if (!S.fid) { tabbar.classList.add("hidden"); view.onclick = view.onchange = null; return renderOnboarding(view); }
  if (!S.loaded) { tabbar.classList.add("hidden"); view.innerHTML = `<div class="empty" style="padding-top:30dvh">불러오는 중이에요…</div>`; return; }
  tabbar.classList.remove("hidden");
  tabbar.innerHTML = TABS.map(([k, label, ic]) => `<button data-tab="${k}" ${S.tab === k ? 'aria-current="page"' : ""}>${icon(ic)}${label}</button>`).join("");
  view.onclick = view.onchange = null;
  TABS.find(([k]) => k === S.tab)[3](view);
  if (lastTab !== S.tab) { window.scrollTo(0, 0); lastTab = S.tab; }
}
tabbar.onclick = (e) => { const b = e.target.closest("[data-tab]"); if (b) setUI({ tab: b.dataset.tab }); };
onChange(render);
setInterval(() => { if (S.fid && S.loaded && S.tab === "home" && !$("#sheet").classList.contains("open")) render(); }, 30000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.fid && S.loaded) render(); });

boot().catch((e) => {
  console.error(e);
  view.innerHTML = `<div class="onb"><h1>연결하지 못했어요</h1><p>인터넷 연결을 확인하고 다시 열어 주세요.</p><div class="stack"><button class="btn primary block" onclick="location.reload()">다시 시도</button></div></div>`;
});
