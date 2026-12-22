// 일정(예방접종·검진·진료) 넣기 — 날짜는 병원에서 받은 대로 직접 넣는다. 앱이 접종 시기를 정해 주지 않는다.
import { S, plansOf, savePlan, deletePlan, saveRecord } from "../state.js";
import { remindReady, planRemindAt } from "../remind.js";
import { esc, toLocalInput, fromLocalInput, fmtDay, fmtTime, DAY, startOfDay, HOUR } from "../util.js";
import { openSheet, setSheetBody, closeSheet, toast } from "./sheet.js";

const PRESETS = ["예방접종", "영유아 검진", "병원 진료", "치과"];

export function openPlanEditor(pid, id) {
  const old = id ? plansOf(pid).find((p) => p.id === id) : null;
  const f = old ? { title: old.title, at: old.at, memo: old.memo || "" } : { title: "", at: startOfDay(Date.now()) + DAY + 10 * HOUR, memo: "" };
  const html = () => {
    const remind = planRemindAt(f);
    return `
    <div class="field"><span class="flabel">무슨 일정인가요</span><div class="chips">${PRESETS.map((p) => `<button type="button" class="chip" data-preset="${p}" aria-pressed="${f.title === p}">${p}</button>`).join("")}</div></div>
    <label class="field"><span>일정 이름</span><input class="input" data-in="title" maxlength="30" value="${esc(f.title)}" placeholder="예: 예방접종 2차"></label>
    <label class="field"><span>날짜와 시각</span><input class="input" type="datetime-local" data-time="at" value="${toLocalInput(f.at)}"></label>
    <label class="field"><span>메모</span><textarea class="input" data-in="memo" placeholder="준비물, 물어볼 것">${esc(f.memo)}</textarea></label>
    <p class="note" style="padding-left:0">${remindReady() ? (remind > Date.now() ? fmtDay(remind).replace("오늘 · ", "오늘 ") + " " + fmtTime(remind) + "에 가족방으로 알려요." : "전날 저녁 알림 시각이 이미 지나서 알림은 가지 않아요.") : "간격 알림을 설정하면 전날 저녁 8시에 가족방으로 알려요."}</p>
    <div class="actions">${old ? `<button type="button" class="btn danger" data-del>삭제</button>` : ""}<button type="button" class="btn primary" data-save>${old ? "저장" : "일정 추가"}</button></div>
    ${old ? `<button type="button" class="btn tint block" style="margin-top:10px" data-done>다녀왔어요 (병원 기록으로 남기기)</button>` : ""}`;
  };
  openSheet((S.people[pid]?.nick || "") + " · 일정", html(), (body) => {
    body.oninput = (e) => { if (e.target.dataset.in) f[e.target.dataset.in] = e.target.value; };
    body.onchange = (e) => { if (e.target.dataset.time) { f.at = fromLocalInput(e.target.value); setSheetBody(html()); } };
    body.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.preset) { f.title = d.preset; setSheetBody(html()); }
      else if ("del" in d) { if (confirm("이 일정을 삭제할까요?")) { deletePlan(pid, id); closeSheet(); toast("일정을 삭제했어요"); } }
      else if ("done" in d) {
        saveRecord({ type: "hospital", pid, at: Math.min(Date.now(), f.at), memo: [f.title.trim(), f.memo.trim()].filter(Boolean).join(" · ") });
        deletePlan(pid, id); closeSheet(); toast("병원 기록으로 남겼어요");
      }
      else if ("save" in d) {
        if (!f.title.trim()) return toast("일정 이름을 적어 주세요");
        savePlan(pid, { id: id || undefined, title: f.title.trim(), at: f.at, memo: f.memo.trim() });
        closeSheet(); toast(old ? "고쳤어요" : "일정을 넣었어요");
      }
    };
  });
}
