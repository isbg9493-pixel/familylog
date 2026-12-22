// 텔레그램 알림 — 기록한 기기가 가족방으로 메시지를 보낸다. 서버는 쓰지 않는다.
// 봇 토큰과 방 번호는 families/{fid}/meta 안에만 둔다(가족 명단에 있는 기기만 읽을 수 있음). 코드나 저장소에 적지 않는다.
import { S } from "./state.js";
import { TYPES, tempBand } from "./types.js";
import { fmtTime, fmtDur } from "./util.js";

const API = "https://api.telegram.org/bot";
const EMOJI = { temp: "🌡️", med: "💊", meal: "🍚", diaper: "💧", sleep: "🌙", symptom: "🤧", hospital: "🏥", growth: "📏" };
const plain = (html) => String(html).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

// 붙여 넣은 글에서 토큰만 골라낸다(앞뒤 글자·띄어쓰기·'bot' 머리말이 섞여도 됨). 형식이 아니면 "".
export function cleanToken(input) {
  const re = /\d{6,}:[A-Za-z0-9_-]{30,}/, raw = String(input || "");
  return (raw.match(re) || raw.replace(/\s+/g, "").match(re) || [""])[0]; // 먼저 그대로 찾고, 없으면 띄어쓰기를 지우고 다시 찾는다
}
const why = (d) => (/not found|unauthorized/i.test(d || "") ? "토큰이 맞지 않아요. BotFather가 준 토큰을 처음부터 끝까지 다시 복사해 주세요." : /chat not found/i.test(d || "") ? "방 번호가 맞지 않아요. 방 찾기를 다시 눌러 주세요." : d || "보내지 못했어요");
export const tgReady = (m = S.meta) => !!(m?.tgOn && m.tgToken && m.tgChat);
export const tgTypeOn = (type, m = S.meta) => !m?.tgTypes || m.tgTypes[type] !== false;

// 보내기. 값은 주소가 아니라 본문에 담는다. 응답을 읽을 수 있으면 성공 여부를, 못 읽으면 "보냄(확인 못 함)"을 돌려준다.
export async function tgSend(token, chat, text) {
  const body = new URLSearchParams({ chat_id: chat, text });
  try {
    const res = await fetch(API + token + "/sendMessage", { method: "POST", body });
    const j = await res.json();
    return j.ok ? { ok: true } : { ok: false, why: why(j.description) };
  } catch {
    try { await fetch(API + token + "/sendMessage", { method: "POST", body, mode: "no-cors" }); return { ok: true, unsure: true }; }
    catch { return { ok: false, why: "인터넷 연결을 확인해 주세요" }; }
  }
}

// 봇이 들어가 있는 방 찾기 — 방에서 /start 를 보낸 뒤에 부른다.
export async function tgFindChats(token) {
  const res = await fetch(API + token + "/getUpdates");
  const j = await res.json();
  if (!j.ok) throw new Error(why(j.description));
  const chats = new Map();
  for (const u of j.result || []) {
    const c = (u.message || u.my_chat_member || u.channel_post || u.edited_message)?.chat;
    if (c) chats.set(String(c.id), c.title || [c.first_name, c.last_name].filter(Boolean).join(" ") || "이름 없는 방");
  }
  return [...chats].map(([id, title]) => ({ id, title }));
}

export function recordText(r, woke = false) {
  const who = S.people[r.pid]?.nick || "가족", t = TYPES[r.type];
  let what = t.label + " " + plain(t.summary(r));
  if (r.type === "temp") what += " (" + tempBand(Number(r.v), S.meta).label + ")";
  if (r.type === "sleep") what = woke ? "일어났어요 (" + fmtDur(r.end - r.at) + " 잤어요)" : r.end ? "수면 " + fmtDur(r.end - r.at) : "잠들었어요";
  if (r.type === "hospital") what = "병원 다녀옴";
  if (r.type === "meal") {
    const k = r.kind || "식사", amt = r.amt ? " " + r.amt + (r.unit || "") : "";
    if (r.unit === "ml" && !Number(r.amt) && !r.end) what = k + " 먹기 시작";
    else if (woke) what = k + amt + " 다 먹었어요" + (r.end - r.at >= 60000 ? " (" + fmtDur(r.end - r.at) + ")" : "");
  }
  const lines = [(r.type === "meal" && r.unit === "ml" ? "🍼" : EMOJI[r.type] || "📝") + " " + who + " · " + what];
  if (r.memo) lines.push("메모: " + r.memo);
  lines.push((r.byNick || "가족") + " 기록 · " + fmtTime(woke && r.end ? r.end : r.at));
  return lines.join("\n");
}

export function notifyRecord(r, woke = false) {
  if (!tgReady() || !tgTypeOn(r.type) || !TYPES[r.type]) return;
  tgSend(S.meta.tgToken, S.meta.tgChat, recordText(r, woke)).catch(() => {}); // 알림 실패가 기록 저장을 막지 않게
}
