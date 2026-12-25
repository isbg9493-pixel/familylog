// 기록 종류 정의 — 새 종류를 넣을 때는 여기와 views/sheet.js의 FORMS만 고치면 된다.
import { esc, fmtDur } from "./util.js";

const P = {
  temp: '<path d="M14 14.76V5a2 2 0 0 0-4 0v9.76a4 4 0 1 0 4 0z"/>',
  med: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7z"/><path d="m8.5 8.5 7 7"/>',
  meal: '<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M9.5 4c0 1.5 1 1.5 1 3M13.5 4c0 1.5 1 1.5 1 3"/>',
  diaper: '<path d="M12 3s6 6.2 6 10.5a6 6 0 0 1-12 0C6 9.2 12 3 12 3z"/>',
  sleep: '<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/>',
  symptom: '<path d="M3 12h4l2.5-6 4 12 2.5-6h5"/>',
  hospital: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>',
  growth: '<path d="M4 18l5-5 4 3 7-8"/><path d="M15.5 8H20v4.5"/>',
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  chart: '<path d="M5 20v-9M12 20V4M19 20v-6"/>',
  gear: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  board: '<rect x="3.5" y="4.5" width="17" height="12" rx="2.5"/><path d="M9 20h6M12 16.5V20"/>',
  doc: '<path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20z"/><path d="M14 3.5v4h4M10 12h5M10 15.5h5"/>',
  cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  up: '<path d="M6 14l6-6 6 6"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
};
export const icon = (name, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ""}</svg>`;

// 먹는 중: ml로 재는 식사인데 양이 0이고 끝난 시각이 없고, 시작한 지 2시간이 안 된 기록
export const FEED_OPEN_MS = 2 * 3600000;
export const isFeeding = (r, now = Date.now()) => !!r && r.type !== undefined && r.unit === "ml" && !Number(r.amt) && !r.end && now - r.at < FEED_OPEN_MS && (r.type === "meal");
export const MEAL_KINDS = ["분유", "모유", "이유식", "밥", "간식"]; // "물"은 2026-12-25에 뺐다(옛 기록은 그대로 보인다)
// 대변 색 — 본 대로 고르는 기록용 이름이다. 색에 대한 판단은 앱이 하지 않는다.
export const POO_COLORS = [{ name: "노란색", hex: "#e3b530" }, { name: "갈색", hex: "#8a5a2b" }, { name: "초록색", hex: "#5d8a3a" }, { name: "검은색", hex: "#2b2622" }, { name: "붉은색", hex: "#b23a2e" }, { name: "흰색·회색", hex: "#d9d6cf" }];
export const SYMPTOMS = ["기침", "콧물", "구토", "설사", "발진", "두통", "복통", "목 아픔", "기운 없음"];

// summary(rec): 목록에 보이는 한 줄. 사용자 글은 반드시 esc()로 감싼다.
export const TYPES = {
  temp: { label: "체온", verb: "체온 기록", summary: (r) => Number(r.v).toFixed(1) + "℃" + (r.site ? " · " + esc(r.site) : "") },
  med: { label: "복약", verb: "약 기록", summary: (r) => esc(r.name || "약") + (r.dose ? " " + esc(r.dose) : "") },
  meal: { label: "식사", verb: "식사 기록", summary: (r) => {
    const k = esc(r.kind || "식사");
    if (isFeeding(r)) return k + " 먹는 중";                      // 시작만 누르고 아직 양을 안 넣은 수유
    if (r.unit === "ml" && !Number(r.amt)) return k + (r.end ? "" : " · 양 안 적음") + (r.end - r.at >= 60000 ? " · " + fmtDur(r.end - r.at) : "");
    return k + (r.amt ? " " + esc(r.amt) + (r.unit || "") : "") + (r.end - r.at >= 60000 ? " · " + fmtDur(r.end - r.at) : "");
  } },
  diaper: { label: "기저귀", verb: "기저귀 기록", summary: (r) => (r.pee && r.poo ? "소변 + 대변" : r.poo ? "대변" : "소변") + (r.color && r.poo ? " · " + esc(r.color) : "") + (r.state && r.poo ? " · " + esc(r.state) : "") },
  sleep: { label: "수면", verb: "수면 기록", summary: (r) => (r.end ? fmtDur(r.end - r.at) + " 잤어요" : "자는 중") },
  symptom: { label: "증상", verb: "증상 기록", summary: (r) => (r.tags || []).map(esc).join(", ") || "증상 메모" },
  hospital: { label: "병원", verb: "병원 방문 기록", summary: () => "병원 다녀옴" },
  growth: { label: "키·몸무게", verb: "키·몸무게 기록", summary: (r) => [r.h ? r.h + "cm" : "", r.w ? r.w + "kg" : ""].filter(Boolean).join(" · ") },
};
export const TYPE_KEYS = Object.keys(TYPES);

// 구성원 유형별로 처음에 켜 두는 기록 종류 (설정에서 사람마다 바꿀 수 있다)
export const KINDS = {
  baby: { label: "아기", types: ["temp", "med", "meal", "diaper", "sleep", "symptom", "hospital", "growth"] },
  kid: { label: "어린이", types: ["temp", "med", "meal", "sleep", "symptom", "hospital", "growth"] },
  adult: { label: "어른", types: ["temp", "med", "symptom", "hospital", "growth"] },
};
export const EMOJIS = ["🐻", "🐰", "🐱", "🐶", "🦊", "🐼", "🐯", "🐥", "🐳", "🦁", "🐨", "🐹", "🐸", "🦄", "🐢", "🌻"];

// 체온 표시 구간 — 기본값은 미열 37.3℃, 고열 38.0℃. 설정에서 가족이 바꿀 수 있다(meta.t1, meta.t2).
export function tempBands(meta) {
  const mild = Number(meta?.t1) || 37.3, high = Number(meta?.t2) || 38.0;
  return { mild, high: Math.max(high, mild + 0.1) };
}
export function tempBand(v, meta) {
  const b = tempBands(meta);
  return v >= b.high ? { key: "hot", label: "고열" } : v >= b.mild ? { key: "warm", label: "미열" } : { key: "ok", label: "정상" };
}
// 나이 — 태어난 해(by)와 달(bm, 선택)만 저장한다. 날짜는 받지 않는다.
export function ageMonths(p, now = Date.now()) {
  if (!p?.by || !p?.bm) return null;
  const d = new Date(now);
  return (d.getFullYear() - p.by) * 12 + (d.getMonth() + 1 - p.bm);
}
export function ageLabel(p, now = Date.now()) {
  if (!p?.by) return "";
  const m = ageMonths(p, now);
  if (m === null) return Math.max(0, new Date(now).getFullYear() - p.by) + "세";
  return m < 24 ? Math.max(0, m) + "개월" : Math.floor(m / 12) + "세";
}

// 홈 타일 순서 — 구성원이 정한 순서(torder)가 먼저, 나머지는 기본 순서
export function orderedTypes(p) {
  const on = TYPE_KEYS.filter((t) => p?.types?.[t]);
  const first = (p?.torder || []).filter((t) => on.includes(t));
  return [...first, ...on.filter((t) => !first.includes(t))];
}
