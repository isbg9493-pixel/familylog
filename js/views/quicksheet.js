// 빨리 기록하는 작은 시트 두 가지 — 기저귀(소변/대변 → 대변이면 색)와 체온(숫자판으로 바로 입력).
// 자세한 입력(시각·메모 등)은 타일을 길게 누르거나 여기의 '자세히 입력'으로 간다.
import { S, setUI, saveRecord, deleteRecord, lastOf } from "../state.js";
import { icon, tempBand, POO_COLORS } from "../types.js";
import { quickDiaper } from "../quick.js";
import { openSheet, setSheetBody, closeSheet, toast, openRecord } from "./sheet.js";

const nick = (pid) => S.people[pid]?.nick || "";
const detail = `<button type="button" class="btn block" style="margin-top:14px" data-detail>자세히 입력 (시각·메모)</button>`;

// ---------- 기저귀 ----------
export function openDiaperQuick(pid, step = "kind") {
  let what = "poo";
  const html = () => step === "kind"
    ? `<div class="bigrow">
        <button type="button" class="bigbtn" data-what="pee" style="--c:var(--c-diaper)">${icon("diaper")}<span>소변</span></button>
        <button type="button" class="bigbtn" data-what="poo" style="--c:var(--c-meal)">${icon("diaper")}<span>대변</span></button>
        <button type="button" class="bigbtn" data-what="both" style="--c:var(--c-growth)">${icon("diaper")}<span>둘 다</span></button>
      </div>${detail}`
    : `<span class="flabel" style="margin-top:6px">대변 색을 골라요</span>
      <div class="colorgrid">${POO_COLORS.map((c) => `<button type="button" class="colorbtn" data-color="${c.name}"><i style="background:${c.hex}"></i>${c.name}</button>`).join("")}</div>
      <button type="button" class="btn block" style="margin-top:12px" data-color="">색 없이 저장</button>`;
  openSheet(nick(pid) + " · 기저귀", html(), (body) => {
    body.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if ("detail" in d) return openRecord("diaper", pid);
      if (d.what === "pee") { closeSheet(); return quickDiaper(pid, "pee"); }
      if (d.what) { what = d.what; step = "color"; return setSheetBody(html()); }
      if ("color" in d) { closeSheet(); quickDiaper(pid, what, d.color); }
    };
  });
}

// ---------- 체온: 숫자판 ----------
export function openTempQuick(pid) {
  let digits = "";
  const value = () => (digits.length === 3 ? Number(digits.slice(0, 2) + "." + digits[2]) : null);
  const shown = () => (digits[0] || "_") + (digits[1] || "_") + "." + (digits[2] || "_");
  const html = () => {
    const v = value(), band = v ? tempBand(v, S.meta) : null;
    return `<div class="bignum" style="padding-top:2px"><span class="num" style="min-width:4.2ch;letter-spacing:0.02em">${shown()}</span><span class="unit" style="margin-left:-6px">℃</span></div>
      <p class="bandnow" style="justify-content:center;min-height:24px;margin-top:2px">${band ? `<i class="banddot ${band.key}"></i>${band.label}` : `<span style="color:var(--label-2);font-weight:500">숫자 세 개를 눌러요 (예: 3 7 5)</span>`}</p>
      <div class="keypad">${["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((k) => `<button type="button" data-key="${k}">${k}</button>`).join("")}<button type="button" data-key="back" aria-label="지우기">⌫</button><button type="button" data-key="0">0</button><button type="button" class="ok" data-key="ok" ${v ? "" : "disabled"}>저장</button></div>${detail.replace("시각·메모", "잰 곳·시각·해열제")}`;
  };
  openSheet(nick(pid) + " · 체온", html(), (body) => {
    body.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if ("detail" in d) return openRecord("temp", pid);
      if (!d.key) return;
      if (d.key === "back") digits = digits.slice(0, -1);
      else if (d.key === "ok") {
        const v = value();
        if (!v || v < 34 || v > 42.5) return toast("34.0부터 42.5 사이로 넣어 주세요");
        const id = saveRecord({ type: "temp", pid, at: Date.now(), v, site: lastOf(pid, "temp")?.site });
        closeSheet();
        setUI({ sel: pid, flash: id }); setTimeout(() => { if (S.flash === id) setUI({ flash: null }); }, 2600);
        return toast(nick(pid) + " · 체온 " + v.toFixed(1) + "℃ (" + tempBand(v, S.meta).label + ") 기록했어요", "되돌리기", () => deleteRecord(id));
      }
      else if (digits.length < 3) digits += d.key;
      setSheetBody(html());
    };
  });
}
