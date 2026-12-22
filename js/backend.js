// 저장소 어댑터 — Firebase(실사용)와 localStorage(체험 모드)를 같은 모양으로 감싼다.
// 화면 코드는 이 파일의 함수만 부르고 Firebase를 직접 만지지 않는다.
import { firebaseConfig } from "./config.js";
import { randCode, DAY } from "./util.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const OUTBOX_KEY = "familylog.outbox";
const LOCAL_KEY = "familylog.local";

let mode = "local", uid = "local-me";
let fb = null; // { db, ref, set, remove, onValue, query, orderByChild, startAt }

export const backendMode = () => mode;
export const myUid = () => uid;

export async function initBackend() {
  if (!firebaseConfig.apiKey) { mode = "local"; return { mode, uid }; }
  const [appM, authM, dbM] = await Promise.all([
    import(SDK + "firebase-app.js"), import(SDK + "firebase-auth.js"), import(SDK + "firebase-database.js"),
  ]);
  const app = appM.initializeApp(firebaseConfig);
  const cred = await authM.signInAnonymously(authM.getAuth(app));
  uid = cred.user.uid;
  fb = { db: dbM.getDatabase(app), ...dbM };
  mode = "firebase";
  flushOutbox();
  return { mode, uid };
}

// ---------- 가족 만들기 / 들어가기 ----------
export function parseCode(input) {
  const s = String(input || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s.length === 12 ? { fid: s.slice(0, 6), secret: s.slice(6) } : null;
}
export const formatCode = (fid, secret) => fid + "-" + secret;

export async function createFamily({ name, nick }) {
  for (let i = 0; i < 5; i++) {
    const fid = randCode(6), secret = randCode(6);
    const meta = { name: name || "우리 가족", owner: uid, secret, joinOpen: true, createdAt: Date.now() };
    const me = { nick, code: secret, joinedAt: Date.now() };
    if (mode === "local") {
      const t = loadLocal(); t.families[fid] = { meta, members: { [uid]: me } }; saveLocal(t);
      return { fid };
    }
    try {
      await fb.set(fb.ref(fb.db, `families/${fid}/meta`), meta); // 이미 있는 fid면 규칙이 거절한다
      await fb.set(fb.ref(fb.db, `families/${fid}/members/${uid}`), me);
      return { fid };
    } catch (e) { if (!isDenied(e)) throw e; }
  }
  throw new Error("가족을 만들지 못했어요. 잠시 뒤에 다시 시도해 주세요.");
}

export async function joinFamily({ code, nick }) {
  const c = parseCode(code);
  if (!c) throw new Error("가족 코드는 12자리예요. 다시 확인해 주세요.");
  const me = { nick, code: c.secret, joinedAt: Date.now() };
  if (mode === "local") {
    const t = loadLocal(), f = t.families[c.fid];
    if (!f || f.meta.secret !== c.secret || !f.meta.joinOpen) throw new Error("코드가 맞지 않거나 새 기기 받기가 꺼져 있어요.");
    f.members[uid] = me; saveLocal(t);
    return { fid: c.fid };
  }
  try {
    await fb.set(fb.ref(fb.db, `families/${c.fid}/members/${uid}`), me);
    return { fid: c.fid };
  } catch (e) {
    if (isDenied(e)) throw new Error("코드가 맞지 않거나 새 기기 받기가 꺼져 있어요.");
    throw e;
  }
}

// ---------- 실시간으로 지켜보기 ----------
const localSubs = new Set();
export function watchFamily(fid, onData, onDenied) {
  if (mode === "local") {
    const push = () => {
      const f = loadLocal().families[fid];
      if (!f || !f.members?.[uid]) return onDenied();
      onData({ meta: f.meta || null, members: f.members || {}, people: f.people || {}, meds: f.meds || {}, records: f.records || {} });
    };
    localSubs.add(push); push();
    return () => localSubs.delete(push);
  }
  const base = `families/${fid}/`;
  const err = (e) => { if (isDenied(e)) onDenied(); else console.error(e); };
  const offs = ["meta", "members", "people", "meds"].map((k) =>
    fb.onValue(fb.ref(fb.db, base + k), (s) => onData({ [k]: s.val() || (k === "meta" ? null : {}) }), err));
  const q = fb.query(fb.ref(fb.db, base + "records"), fb.orderByChild("at"), fb.startAt(Date.now() - 365 * DAY));
  offs.push(fb.onValue(q, (s) => onData({ records: s.val() || {} }), err));
  return () => offs.forEach((off) => off());
}

// ---------- 쓰기 (value가 null이면 삭제) ----------
export function save(fid, path, value) {
  if (mode === "local") {
    const t = loadLocal();
    const keys = path.split("/");
    let node = t.families[fid];
    for (const k of keys.slice(0, -1)) node = node[k] ??= {};
    if (value === null) delete node[keys.at(-1)]; else node[keys.at(-1)] = value;
    saveLocal(t);
    localSubs.forEach((fn) => fn());
    return Promise.resolve();
  }
  const item = { id: randCode(8), fid, path, value };
  const box = loadOutbox(); box.push(item); saveOutbox(box);
  return send(item);
}
function send(item) {
  const r = fb.ref(fb.db, `families/${item.fid}/${item.path}`);
  const done = () => saveOutbox(loadOutbox().filter((x) => x.id !== item.id));
  // 통신이 끊겨 있으면 이 약속은 연결될 때까지 기다린다. 그 사이 새로고침되면 outbox에서 다시 보낸다.
  return (item.value === null ? fb.remove(r) : fb.set(r, item.value)).then(done, (e) => { done(); throw e; });
}
function flushOutbox() { loadOutbox().forEach((item) => send(item).catch((e) => console.warn("보내지 못한 기록", e))); }
export const pendingCount = () => (mode === "firebase" ? loadOutbox().length : 0);

// ---------- 내부 ----------
const isDenied = (e) => /permission[_-]denied/i.test(String(e?.code || e?.message || e));
function loadOutbox() { try { return JSON.parse(localStorage.getItem(OUTBOX_KEY)) || []; } catch { return []; } }
function saveOutbox(v) { try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(v)); } catch { /* 저장 공간 부족은 무시 */ } }
function loadLocal() { try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || { families: {} }; } catch { return { families: {} }; } }
function saveLocal(t) { localStorage.setItem(LOCAL_KEY, JSON.stringify(t)); }
export function wipeLocal() { localStorage.removeItem(LOCAL_KEY); }
