// 앱 상태 한곳 — 화면은 S를 읽기만 하고, 바꿀 때는 아래 함수를 쓴다.
import * as be from "./backend.js";
import { newId, MIN } from "./util.js";
import { KINDS } from "./types.js";
import { notifyRecord } from "./notify.js";
import { resched, reschedAll } from "./remind.js";
const later = (fn) => setTimeout(fn, 400); // 저장이 상태에 반영된 뒤에 예약을 다시 건다

export const S = {
  mode: "local", uid: "", fid: null, loaded: false,
  meta: null, members: {}, people: {}, meds: {}, records: {},
  sel: null,       // 지금 보고 있는 구성원 id
  flash: null,     // 방금 저장한 기록 id (타임라인에서 잠깐 강조)
  tab: "home",
};
const SESSION_KEY = "familylog.session";
const listeners = new Set();
let sorted = null, unwatch = null;

export const onChange = (fn) => listeners.add(fn);
const remoteListeners = new Set();
export const onRemoteRecords = (fn) => remoteListeners.add(fn);
const emit = () => listeners.forEach((fn) => fn());
export function setUI(patch) { Object.assign(S, patch); if (patch.sel) persist(); emit(); }

function persist() { localStorage.setItem(SESSION_KEY, JSON.stringify({ fid: S.fid, sel: S.sel })); }
export function loadSession() { try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || {}; } catch { return {}; } }

export async function boot() {
  const r = await be.initBackend();
  S.mode = r.mode; S.uid = r.uid;
  const ses = loadSession();
  if (ses.fid) enter(ses.fid, ses.sel);
  else emit();
}
export function enter(fid, sel = null) {
  S.fid = fid; S.sel = sel; S.loaded = false; persist();
  unwatch?.();
  const need = new Set(["meta", "members", "people", "meds", "records"]);
  unwatch = be.watchFamily(fid, (part) => {
    if (part.records && S.loaded) { // 다른 기기에서 새로 들어온 기록을 알려 준다
      const fresh = Object.entries(part.records).filter(([id, r]) => !S.records[id] && r.by && r.by !== S.uid).map(([id, r]) => ({ id, ...r }));
      if (fresh.length && fresh.length <= 3) remoteListeners.forEach((fn) => fn(fresh));
    }
    Object.assign(S, part);
    if (part.records) sorted = null;
    Object.keys(part).forEach((k) => need.delete(k));
    if (!need.size) S.loaded = true;
    const list = peopleList();
    if (list.length && !S.people[S.sel]) S.sel = list[0].id;
    emit();
  }, leave);
  emit();
}
export function leave() {
  unwatch?.(); unwatch = null;
  Object.assign(S, { fid: null, loaded: false, meta: null, members: {}, people: {}, meds: {}, records: {}, sel: null, tab: "home" });
  sorted = null;
  localStorage.removeItem(SESSION_KEY);
  emit();
}

// ---------- 읽기 ----------
export const peopleList = () => Object.entries(S.people).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.order || 0) - (b.order || 0));
export const medList = () => Object.entries(S.meds).map(([id, m]) => ({ id, ...m })).sort((a, b) => a.name.localeCompare(b.name, "ko"));
export const medsFor = (pid) => medList().filter((m) => !m.pid || m.pid === pid);
export function recs() { // 최신순
  if (!sorted) sorted = Object.entries(S.records).map(([id, r]) => ({ id, ...r })).sort((a, b) => b.at - a.at);
  return sorted;
}
export const recsOf = (pid, type) => recs().filter((r) => r.pid === pid && (!type || r.type === type));
export const lastOf = (pid, type) => recs().find((r) => r.pid === pid && r.type === type && r.at <= Date.now() + MIN);
export const typesOf = (p) => Object.keys(p?.types || {}).filter((k) => p.types[k]);
export const myNick = () => S.members[S.uid]?.nick || "";

// ---------- 쓰기 ----------
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== null));
export function saveRecord(rec) {
  const isNew = !rec.id, before = rec.id ? S.records[rec.id] : null;
  const { id = newId(), ...body } = rec;
  const full = clean({ ...body, by: S.uid, byNick: myNick() });
  be.save(S.fid, "records/" + id, full).catch(console.error);
  const woke = !isNew && full.type === "sleep" && before && !before.end && !!full.end;
  if (full.type === "meal" || full.type === "med") later(() => resched(full.pid));
  const fed = !isNew && full.type === "meal" && before && !before.end && !Number(before.amt) && before.unit === "ml" && (!!full.end || Number(full.amt) > 0); // 먹는 중 → 다 먹음
  if (isNew || woke || fed) notifyRecord(full, woke || fed); // 새 기록, '일어남', '다 먹음'만 알린다. 그 밖의 고치기·삭제는 알리지 않는다.
  return id;
}
export function deleteRecord(id) {
  const pid = S.records[id]?.pid;
  if (pid) later(() => resched(pid));
  return be.save(S.fid, "records/" + id, null).catch(console.error);
}
export function savePerson(p) {
  const { id = newId(), ...body } = p;
  if (!body.types) body.types = Object.fromEntries(KINDS[body.kind].types.map((t) => [t, true]));
  if (!body.order) body.order = Date.now();
  be.save(S.fid, "people/" + id, clean(body)).catch(console.error);
  later(reschedAll);
  return id;
}
export const deletePerson = (id) => be.save(S.fid, "people/" + id, null).catch(console.error);
export function saveMed(m) { const { id = newId(), ...body } = m; be.save(S.fid, "meds/" + id, clean(body)).catch(console.error); later(reschedAll); return id; }
export const deleteMed = (id) => be.save(S.fid, "meds/" + id, null).catch(console.error);
// 일정(예방접종·검진·진료) — 구성원 아래에 둔다: people/{pid}/plans/{id} = { title, at, memo }
export const plansOf = (pid) => Object.entries(S.people[pid]?.plans || {}).map(([id, p]) => ({ id, pid, ...p })).sort((a, b) => a.at - b.at);
export function savePlan(pid, plan) {
  const { id = newId(), ...body } = plan;
  be.save(S.fid, "people/" + pid + "/plans/" + id, clean(body)).catch(console.error);
  later(reschedAll);
  return id;
}
export function deletePlan(pid, id) { be.save(S.fid, "people/" + pid + "/plans/" + id, null).catch(console.error); later(reschedAll); }
export const saveMeta = (patch) => be.save(S.fid, "meta", { ...S.meta, ...patch }).catch(console.error);
export const removeMember = (uid) => be.save(S.fid, "members/" + uid, null).catch(console.error);
