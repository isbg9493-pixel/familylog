// 처음 화면 — 가족 만들기 또는 코드로 들어가기
import { S, enter } from "../state.js";
import { createFamily, joinFamily } from "../backend.js";
import { icon } from "../types.js";
import { $, esc } from "../util.js";

let step = "welcome", busy = false, error = "";

export function renderOnboarding(el) {
  const top = `<div class="logo">${icon("heart")}</div>`;
  const err = error ? `<p style="color:var(--danger);font-weight:600" role="alert">${esc(error)}</p>` : "";
  if (step === "welcome") {
    el.innerHTML = `<div class="onb">${top}<h1>가족 기록</h1><p>약, 식사, 기저귀, 체온을 누르기만 하면 남고, 가족이 함께 봐요.</p>
      ${S.mode === "local" ? `<div class="banner" style="margin-top:18px">아직 서버 연결 전이라 체험 모드로 열려요. 기록은 이 기기에만 저장돼요.</div>` : ""}
      <div class="stack"><button class="btn primary block" data-go="create">새 가족 만들기</button><button class="btn block" data-go="join">가족 코드로 들어가기</button></div></div>`;
  } else {
    const create = step === "create";
    el.innerHTML = `<div class="onb">${top}<h1>${create ? "새 가족 만들기" : "가족 코드로 들어가기"}</h1>
      ${create ? `<label class="field"><span>가족 이름</span><input class="input" id="f-name" maxlength="14" placeholder="예: 우리 가족" value="우리 가족"></label>`
        : `<label class="field"><span>가족 코드 (12자리)</span><input class="input code" id="f-code" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABCDEF-GHJKMN" style="font-size:1.25rem"></label>`}
      <label class="field"><span>내 별명</span><input class="input" id="f-nick" maxlength="10" placeholder="예: 아빠, 엄마" autocomplete="off"></label>
      <p class="note" style="padding-left:0">실명 대신 별명을 써 주세요. 누가 기록했는지 보여 줄 때 써요.</p>
      ${err}
      <div class="stack"><button class="btn primary block" data-submit ${busy ? "disabled" : ""}>${busy ? "잠시만요…" : create ? "만들기" : "들어가기"}</button><button class="btn block" data-go="welcome">뒤로</button></div></div>`;
  }
  el.onclick = async (e) => {
    const t = e.target.closest("[data-go],[data-submit]"); if (!t || busy) return;
    if (t.dataset.go) { step = t.dataset.go; error = ""; return renderOnboarding(el); }
    const nick = $("#f-nick").value.trim();
    const name = $("#f-name")?.value.trim(), code = $("#f-code")?.value;
    if (!nick) { error = "내 별명을 적어 주세요."; return renderOnboarding(el); }
    busy = true; error = ""; renderOnboarding(el);
    try {
      const r = step === "create" ? await createFamily({ name, nick }) : await joinFamily({ code, nick });
      busy = false; step = "welcome";
      enter(r.fid);
    } catch (ex) {
      busy = false; error = ex.message || "문제가 생겼어요. 인터넷 연결을 확인하고 다시 시도해 주세요.";
      renderOnboarding(el);
      if (name != null) $("#f-name").value = name; if (code != null) $("#f-code").value = code; $("#f-nick").value = nick;
    }
  };
}
