// 설정 — 가족 코드, 함께 쓰는 기기, 구성원, 약 목록, 내보내기
import { S, peopleList, medList, savePerson, deletePerson, saveMed, deleteMed, saveMeta, removeMember, leave, recs, typesOf } from "../state.js";
import { formatCode, wipeLocal } from "../backend.js";
import { TYPES, TYPE_KEYS, KINDS, EMOJIS, icon, ageLabel, tempBands, orderedTypes } from "../types.js";
import { esc, randCode, toLocalInput } from "../util.js";
import { openSheet, setSheetBody, closeSheet, toast } from "./sheet.js";
import { seedDemo } from "../demo.js";
import { tgSend, tgFindChats, tgTypeOn, cleanToken } from "../notify.js";
import { cleanGasUrl, remindReady, remindTest, reschedAll } from "../remind.js";

const chev = icon("chev", "chev");

export function renderSettings(el) {
  const code = S.meta ? formatCode(S.fid, S.meta.secret) : "";
  const members = Object.entries(S.members);
  el.innerHTML = `<div class="narrow"><div class="head"><h1>설정</h1></div>
    ${S.mode === "local" ? `<div class="banner">체험 모드예요. 기록이 이 기기에만 저장되고 가족과 공유되지 않아요.</div>` : ""}
    <div class="sec-title" style="padding-top:4px">구성원</div>
    <div class="card"><div class="rows">${peopleList().map((p) => `<button class="row" data-person="${p.id}"><span class="avatar sm">${esc(p.emoji || "🙂")}</span><span class="main"><span class="t1">${esc(p.nick)}</span><br><span class="t2">${[KINDS[p.kind]?.label, ageLabel(p), "기록 " + typesOf(p).length + "종류"].filter(Boolean).join(" · ")}</span></span>${chev}</button>`).join("")}
      <button class="row" data-person="" style="color:var(--accent-text);font-weight:600">${icon("plus")}<span class="main">구성원 추가</span></button></div></div>

    <div class="sec-title">약 목록</div>
    <div class="card"><div class="rows">${medList().map((m) => `<button class="row" data-med="${m.id}"><span class="main"><span class="t1">${esc(m.name)}${m.dose ? " " + esc(m.dose) : ""}</span><br><span class="t2">${[m.pid && S.people[m.pid] ? esc(S.people[m.pid].nick) : "모두", m.daily ? "매일 먹는 약" : "필요할 때", m.gapH ? "간격 " + m.gapH + "시간" : ""].filter(Boolean).join(" · ")}</span></span>${chev}</button>`).join("")}
      <button class="row" data-med="" style="color:var(--accent-text);font-weight:600">${icon("plus")}<span class="main">약 추가</span></button></div></div>

    <div class="sec-title">체온 표시 기준</div>
    <div class="card">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <label><span class="flabel">미열 시작 (℃)</span><input class="input" type="number" inputmode="decimal" step="0.1" min="36" max="40" data-band="t1" value="${tempBands(S.meta).mild.toFixed(1)}"></label>
        <label><span class="flabel">고열 시작 (℃)</span><input class="input" type="number" inputmode="decimal" step="0.1" min="36" max="41" data-band="t2" value="${tempBands(S.meta).high.toFixed(1)}"></label>
      </div>
      <p class="t2" style="color:var(--label-2);font-size:0.8125rem;margin-top:10px">그보다 낮으면 정상으로 표시해요. 재는 곳과 나이에 따라 기준이 다를 수 있어서 우리 집에 맞게 바꿀 수 있어요. 숫자보다 아이 컨디션이 더 중요해요.</p>
    </div>

    <div class="sec-title">텔레그램 알림</div>
    <div class="card">
      <label class="toggle"><span><b style="font-weight:600">기록하면 가족방에 알리기</b><br><span style="color:var(--label-2);font-size:0.8125rem">누가 기록하든 텔레그램 가족방으로 한 줄이 가요.</span></span><input type="checkbox" data-act="tgon" ${S.meta?.tgOn ? "checked" : ""}></label>
      <label class="field" style="margin-top:8px"><span>봇 토큰</span><input class="input" data-tg="tgToken" value="${esc(S.meta?.tgToken || "")}" placeholder="BotFather가 준 토큰" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <label class="field"><span>방 번호</span><input class="input" data-tg="tgChat" value="${esc(S.meta?.tgChat || "")}" placeholder="방 찾기를 누르면 채워져요" autocomplete="off" inputmode="text"></label>
      <div style="display:flex;gap:8px;margin-top:12px"><button class="btn small tint" data-act="tgfind">방 찾기</button><button class="btn small" data-act="tgtest">시험 삼아 보내기</button></div>
      <div id="tgchats"></div>
      <div class="field"><span class="flabel">알릴 기록</span><div class="chips">${TYPE_KEYS.map((t) => `<button type="button" class="chip" data-tgtype="${t}" aria-pressed="${tgTypeOn(t)}">${TYPES[t].label}</button>`).join("")}</div></div>
      <details style="margin-top:12px"><summary style="min-height:44px;display:flex;align-items:center;color:var(--accent-text);font-weight:600">처음 설정하는 방법</summary>
        <ol style="margin:4px 0 0;padding-left:1.3em;color:var(--label-2);font-size:0.9375rem;line-height:1.7">
          <li>텔레그램에서 BotFather를 찾아 <b>/newbot</b> 으로 봇을 만들고, 받은 토큰을 위에 붙여 넣어요.</li>
          <li>가족 단체방을 만들고 그 봇을 초대해요.</li>
          <li>단체방에서 <b>/start</b> 라고 한 번 보내요.</li>
          <li>여기서 <b>방 찾기</b>를 누르고 가족방을 골라요.</li>
          <li><b>시험 삼아 보내기</b>로 확인한 뒤 맨 위 스위치를 켜요.</li>
        </ol></details>
    </div>

    <div class="sec-title">간격 알림</div>
    <div class="card">
      <p style="font-size:0.9375rem;color:var(--label-2)">마지막 식사나 약에서 우리가 정한 시간이 지나면 가족방으로 알려 줘요. 간격은 구성원(식사)과 약 목록(약)에서 정해요.</p>
      <label class="field"><span>알림 시계 주소</span><input class="input" data-tg="gasUrl" value="${esc(S.meta?.gasUrl || "")}" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="url"></label>
      <div style="display:flex;gap:8px;margin-top:12px;align-items:center"><button class="btn small" data-act="remindtest">간격 알림 시험</button><span style="font-size:0.8125rem;color:var(--label-2)">${remindReady() ? "켜져 있어요" : "텔레그램 설정과 주소가 모두 있어야 켜져요"}</span></div>
    </div>

    <div class="sec-title">가족 코드</div>
    <div class="card">
      <div class="code">${esc(code)}</div>
      <p class="t2" style="color:var(--label-2);font-size:0.9375rem;margin-top:6px">다른 기기에서 이 코드를 넣으면 같은 기록을 함께 써요. 가족 말고는 알려 주지 마세요.</p>
      <div style="display:flex;gap:8px;margin-top:12px"><button class="btn small tint" data-act="copy">코드 복사</button><button class="btn small" data-act="recode">코드 새로 만들기</button></div>
      <label class="toggle" style="margin-top:10px;border-top:0.5px solid var(--separator);padding-top:8px"><span><b style="font-weight:600">새 기기 받기</b><br><span style="color:var(--label-2);font-size:0.8125rem">가족 기기가 다 들어오면 꺼 두세요. 꺼져 있으면 코드를 알아도 못 들어와요.</span></span><input type="checkbox" data-act="joinopen" ${S.meta?.joinOpen ? "checked" : ""}></label>
    </div>

    <div class="sec-title">함께 쓰는 기기</div>
    <div class="card"><div class="rows">${members.map(([uid, m]) => `<div class="row"><span class="main"><span class="t1">${esc(m.nick)}${uid === S.uid ? " (이 기기)" : ""}</span><br><span class="t2">${toLocalInput(m.joinedAt || 0).slice(0, 10)} 들어옴</span></span>${uid === S.uid ? "" : `<button class="btn small danger" data-kick="${uid}">내보내기</button>`}</div>`).join("")}</div></div>

    <div class="sec-title">데이터</div>
    <div class="card"><div class="rows">
      <button class="row" data-act="csv"><span class="main"><span class="t1">기록 내보내기 (CSV)</span><br><span class="t2">넘버스나 엑셀에서 열 수 있어요</span></span>${chev}</button>
      ${S.mode === "local" ? `<button class="row" data-act="seed"><span class="main"><span class="t1">예시 기록 넣기</span><br><span class="t2">화면이 어떻게 보이는지 미리 볼 수 있어요</span></span>${chev}</button>` : ""}
      <button class="row" data-act="leave" style="color:var(--danger)"><span class="main"><span class="t1">이 기기에서 나가기</span></span></button>
    </div></div>
    <p class="note">가족 기록 · 실명, 생년월일, 사진은 저장하지 않아요.</p></div>`;

  el.onclick = (e) => {
    const t = e.target.closest("[data-person],[data-med],[data-act],[data-kick],[data-tgtype],[data-tgpick]"); if (!t) return;
    if (t.tagName === "INPUT") return; // 스위치는 onchange에서 처리
    const d = t.dataset;
    if ("person" in d) openPersonEditor(d.person);
    else if ("med" in d) openMedEditor(d.med);
    else if (d.kick) { if (confirm("이 기기를 내보낼까요? 다시 들어오려면 가족 코드가 필요해요.")) removeMember(d.kick); }
    else if (d.act === "copy") navigator.clipboard?.writeText(code).then(() => toast("코드를 복사했어요"), () => toast("복사하지 못했어요. 코드를 길게 눌러 복사해 주세요"));
    else if (d.act === "recode") { if (confirm("코드를 새로 만들까요? 예전 코드로는 더 들어올 수 없어요. 이미 들어온 기기는 그대로 써요.")) saveMeta({ secret: randCode(6) }); }
    else if (d.act === "csv") exportCsv();
    else if (d.act === "remindtest") {
      if (!remindReady()) return toast("텔레그램 설정과 알림 시계 주소를 먼저 넣어 주세요");
      remindTest().then((ok) => toast(ok ? "보냈어요. 가족방에 왔는지 확인해 주세요" : "보내지 못했어요. 인터넷 연결을 확인해 주세요"));
    }
    else if (d.tgtype) saveMeta({ tgTypes: { ...(S.meta?.tgTypes || {}), [d.tgtype]: !tgTypeOn(d.tgtype) } });
    else if (d.tgpick) { saveMeta({ tgChat: d.tgpick }); toast("가족방을 골랐어요"); }
    else if (d.act === "tgfind") {
      const box = document.getElementById("tgchats");
      const token = cleanToken(el.querySelector("[data-tg=tgToken]")?.value || S.meta?.tgToken);
      if (!token) return toast("토큰 형식이 아니에요. 숫자:긴 글자 모양인지 확인해 주세요");
      if (token !== S.meta?.tgToken) saveMeta({ tgToken: token });
      box.innerHTML = `<p class="note" style="padding-left:0">찾는 중이에요…</p>`;
      tgFindChats(token).then((chats) => {
        box.innerHTML = chats.length
          ? `<div class="chips" style="margin-top:10px">${chats.map((c) => `<button class="chip" data-tgpick="${esc(c.id)}">${esc(c.title)}</button>`).join("")}</div>`
          : `<p class="note" style="padding-left:0">방을 못 찾았어요. 가족방에 봇을 초대하고 /start 를 보낸 뒤 다시 눌러 주세요.</p>`;
      }, (e) => { box.innerHTML = `<p class="note" style="padding-left:0;color:var(--danger)">${esc(e.message === "Failed to fetch" || e.name === "TypeError" ? "텔레그램에 연결하지 못했어요. 인터넷 연결과 토큰을 확인해 주세요." : e.message)}</p>`; });
    }
    else if (d.act === "tgtest") {
      const m = S.meta || {};
      if (!m.tgToken || !m.tgChat) return toast("봇 토큰과 방 번호를 먼저 넣어 주세요");
      tgSend(m.tgToken, m.tgChat, "✅ 가족 기록 알림 시험이에요. 이 메시지가 보이면 설정이 끝났어요.").then((r) => toast(r.ok ? (r.unsure ? "보냈어요. 가족방에 왔는지 확인해 주세요" : "보냈어요. 가족방을 확인해 주세요") : "보내지 못했어요: " + r.why));
    }
    else if (d.act === "seed") { seedDemo(); toast("예시 기록을 넣었어요"); }
    else if (d.act === "leave") {
      if (!confirm(S.mode === "local" ? "나가면 이 기기의 체험 기록이 모두 지워져요. 나갈까요?" : "이 기기에서 나갈까요? 기록은 가족에게 그대로 남아요.")) return;
      if (S.mode === "local") wipeLocal(); else removeMember(S.uid);
      leave();
    }
  };
  el.onchange = (e) => {
    const t = e.target;
    if (t.dataset.act === "joinopen") saveMeta({ joinOpen: t.checked });
    if (t.dataset.tg === "tgToken") {
      const token = cleanToken(t.value);
      if (t.value.trim() && !token) { toast("토큰 형식이 아니에요. 숫자:긴 글자 모양인지 확인해 주세요"); return; }
      saveMeta({ tgToken: token });
    } else if (t.dataset.tg === "gasUrl") {
      const url = cleanGasUrl(t.value);
      if (t.value.trim() && !url) { toast("주소가 script.google.com 으로 시작하고 /exec 로 끝나야 해요"); return; }
      saveMeta({ gasUrl: url }); setTimeout(reschedAll, 400);
    } else if (t.dataset.tg) saveMeta({ [t.dataset.tg]: t.value.trim() });
    if (t.dataset.act === "tgon") {
      if (t.checked && !(S.meta?.tgToken && S.meta?.tgChat)) { toast("봇 토큰과 방 번호를 먼저 넣어 주세요"); t.checked = false; return; }
      saveMeta({ tgOn: t.checked });
    }
    if (t.dataset.band) {
      const cur = tempBands(S.meta), next = { t1: cur.mild, t2: cur.high, [t.dataset.band]: Math.round(Number(t.value) * 10) / 10 };
      if (!(next.t1 >= 36 && next.t2 <= 41 && next.t1 < next.t2)) { toast("미열 시작이 고열 시작보다 낮아야 해요"); return renderSettings(el); }
      saveMeta(next); toast("체온 표시 기준을 바꿨어요");
    }
  };
}

// ---------- 구성원 편집 ----------
export function openPersonEditor(id) {
  const old = id ? S.people[id] : null;
  const f = old ? { ...old, types: { ...old.types } } : { nick: "", emoji: EMOJIS[peopleList().length % EMOJIS.length], kind: "baby", types: null };
  const typesNow = () => f.types || Object.fromEntries(KINDS[f.kind].types.map((t) => [t, true]));
  const html = () => `
    <label class="field"><span>별명</span><input class="input" data-in="nick" maxlength="12" value="${esc(f.nick)}" placeholder="예: 첫째, 콩이, 아빠"></label>
    <div class="field"><span class="flabel">얼굴</span><div class="chips">${EMOJIS.map((x) => `<button type="button" class="chip" style="padding:0;width:48px;font-size:1.5rem" data-emoji="${x}" aria-pressed="${f.emoji === x}">${x}</button>`).join("")}</div></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <label class="field"><span>태어난 해 (선택)</span><input class="input" type="number" inputmode="numeric" data-in="by" min="1920" max="2100" value="${esc(f.by || "")}" placeholder="예: 2024"></label>
      <label class="field"><span>태어난 달 (선택)</span><input class="input" type="number" inputmode="numeric" data-in="bm" min="1" max="12" value="${esc(f.bm || "")}" placeholder="1~12"></label>
    </div>
    <p class="note" style="padding-left:0">나이 표시에만 써요. 달까지 넣으면 두 돌 전에는 개월 수로 보여요. 날짜는 받지 않아요.</p>
    <div class="field"><span class="flabel">나이대</span><div class="seg">${Object.entries(KINDS).map(([k, v]) => `<button type="button" data-kind="${k}" aria-pressed="${f.kind === k}">${v.label}</button>`).join("")}</div></div>
    <label class="field"><span>식사 간격 알림 (시간, 선택)</span><input class="input" type="number" inputmode="decimal" step="0.25" min="0" max="24" data-in="feedH" value="${esc(f.feedH || "")}" placeholder="예: 3 또는 2.5 · 비워 두면 알리지 않아요"></label>
    <p class="note" style="padding-left:0">마지막 식사(수유) 기록에서 이 시간이 지나면 가족방으로 알려요.</p>
    <div class="field"><span class="flabel">홈에 보일 기록</span><div class="chips">${TYPE_KEYS.map((t) => `<button type="button" class="chip" data-type="${t}" aria-pressed="${!!typesNow()[t]}">${TYPES[t].label}</button>`).join("")}</div></div>
    <div class="field"><span class="flabel">홈 타일 순서 (앞으로 보낼 것을 눌러요)</span><div class="chips">${orderedTypes({ types: typesNow(), torder: f.torder }).map((t, i) => `<button type="button" class="chip" data-first="${t}" ${i === 0 ? 'aria-pressed="true"' : ""}>${i + 1}. ${TYPES[t].label}</button>`).join("")}</div></div>
    <div class="actions">${old ? `<button type="button" class="btn danger" data-del>삭제</button>` : ""}<button type="button" class="btn primary" data-save>${old ? "저장" : "추가"}</button></div>`;
  openSheet(old ? "구성원 고치기" : "구성원 추가", html(), (body) => {
    body.oninput = (e) => { if (e.target.dataset.in) f[e.target.dataset.in] = e.target.value; };
    body.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.emoji) f.emoji = d.emoji;
      else if (d.kind) { f.kind = d.kind; if (!old) f.types = null; }
      else if (d.type) { f.types = typesNow(); f.types[d.type] = !f.types[d.type]; }
      else if (d.first) { // 누른 것을 한 칸 앞으로
        const cur = orderedTypes({ types: typesNow(), torder: f.torder }), i = cur.indexOf(d.first);
        if (i > 0) { [cur[i - 1], cur[i]] = [cur[i], cur[i - 1]]; f.torder = cur; }
      }
      else if ("del" in d) { if (confirm(f.nick + "의 기록도 함께 보이지 않게 돼요. 삭제할까요?")) { deletePerson(id); closeSheet(); } return; }
      else if ("save" in d) {
        if (!f.nick.trim()) return toast("별명을 적어 주세요");
        const by = Number(f.by) || "", bm = Number(f.bm) || "", yNow = new Date().getFullYear();
        if (by && (by < 1900 || by > yNow)) return toast("태어난 해를 확인해 주세요");
        if (bm && (bm < 1 || bm > 12)) return toast("태어난 달은 1부터 12까지예요");
        savePerson({ ...f, id: id || undefined, nick: f.nick.trim(), types: typesNow(), by, bm: by ? bm : "", feedH: Number(f.feedH) > 0 ? Math.min(24, Number(f.feedH)) : "", torder: orderedTypes({ types: typesNow(), torder: f.torder }) }); closeSheet(); return;
      } else return;
      setSheetBody(html());
    };
  });
}

// ---------- 약 편집 ----------
function openMedEditor(id) {
  const old = id ? S.meds[id] : null;
  const f = old ? { ...old } : { name: "", dose: "", pid: "", daily: false, gapH: "", fever: false };
  const html = () => `
    <label class="field"><span>약 이름</span><input class="input" data-in="name" maxlength="20" value="${esc(f.name)}" placeholder="예: 해열제(빨간 병), 비타민"></label>
    <label class="field"><span>한 번 먹는 양</span><input class="input" data-in="dose" maxlength="12" value="${esc(f.dose || "")}" placeholder="예: 5ml, 1알"></label>
    <div class="field"><span class="flabel">누가 먹나요</span><div class="chips"><button type="button" class="chip" data-pid="" aria-pressed="${!f.pid}">모두</button>${peopleList().map((p) => `<button type="button" class="chip" data-pid="${p.id}" aria-pressed="${f.pid === p.id}">${esc(p.emoji || "")} ${esc(p.nick)}</button>`).join("")}</div></div>
    <div class="field"><span class="flabel">언제 먹나요</span><div class="seg"><button type="button" data-daily="0" aria-pressed="${!f.daily}">필요할 때</button><button type="button" data-daily="1" aria-pressed="${!!f.daily}">매일</button></div></div>
    ${f.daily ? "" : `<label class="field"><span>최소 간격 (시간)</span><input class="input" type="number" inputmode="decimal" min="0" step="0.5" data-in="gapH" value="${esc(f.gapH ?? "")}" placeholder="비워 두면 간격을 안내하지 않아요"></label>
    <p class="note">양과 간격은 약 상자나 처방전에 적힌 대로 넣어 주세요. 앱은 넣은 숫자로 시간만 계산해요.</p>
    <label class="toggle field"><span style="margin:0;font-size:1rem;color:var(--label);font-weight:500">간격이 지나면 가족방에 알리기</span><input type="checkbox" data-check="remind" ${f.remind !== false ? "checked" : ""}></label>
    <label class="toggle"><span style="margin:0;font-size:1rem;color:var(--label);font-weight:500">해열제예요 (체온 그래프에 표시)</span><input type="checkbox" data-check="fever" ${f.fever ? "checked" : ""}></label>`}
    <div class="actions">${old ? `<button type="button" class="btn danger" data-del>삭제</button>` : ""}<button type="button" class="btn primary" data-save>${old ? "저장" : "추가"}</button></div>`;
  openSheet(old ? "약 고치기" : "약 추가", html(), (body) => {
    body.oninput = (e) => { const t = e.target; if (t.dataset.in) f[t.dataset.in] = t.type === "number" ? (t.value === "" ? "" : Number(t.value)) : t.value; };
    body.onchange = (e) => { if (e.target.dataset.check) f[e.target.dataset.check] = e.target.checked; };
    body.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if ("pid" in d) f.pid = d.pid;
      else if ("daily" in d) f.daily = d.daily === "1";
      else if ("del" in d) { if (confirm("약 목록에서 삭제할까요? 이미 남긴 복약 기록은 그대로 있어요.")) { deleteMed(id); closeSheet(); } return; }
      else if ("save" in d) {
        if (!f.name.trim()) return toast("약 이름을 적어 주세요");
        saveMed({ id: id || undefined, name: f.name.trim(), dose: (f.dose || "").trim(), pid: f.pid, daily: !!f.daily, gapH: f.daily ? "" : f.gapH > 0 ? f.gapH : "", fever: !f.daily && !!f.fever, remind: f.remind !== false });
        closeSheet(); return;
      } else return;
      setSheetBody(html());
    };
  });
}

function exportCsv() {
  const q = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const lines = [["시각", "구성원", "종류", "내용", "메모", "기록한 사람"].map(q).join(",")];
  for (const r of [...recs()].reverse()) {
    const p = S.people[r.pid]; if (!p || !TYPES[r.type]) continue;
    const text = TYPES[r.type].summary(r).replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    lines.push([toLocalInput(r.at).replace("T", " "), p.nick, TYPES[r.type].label, text, r.memo, r.byNick].map(q).join(","));
  }
  const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "가족기록-" + toLocalInput(Date.now()).slice(0, 10) + ".csv";
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
