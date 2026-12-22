/**
 * 가족 기록 — 간격 알림 시계 (구글 앱스 스크립트)
 *
 * 하는 일: 앱이 "몇 시에 이 문구를 가족방에 보내 줘"라고 예약을 걸면,
 *          1분마다 예약을 확인해서 시각이 지난 것을 텔레그램으로 보낸다.
 * 저장하는 것: 보낼 시각, 보낼 문구, 봇 토큰, 방 번호 (스크립트 속성). 건강 기록 전체는 받지 않는다.
 *
 * 처음 한 번: 1) 이 코드를 붙여 넣고 저장  2) setup 함수를 실행(권한 허용)
 *            3) 배포 > 새 배포 > 웹 앱(실행: 나, 액세스: 모든 사용자)  4) 웹 앱 주소를 앱 설정에 붙여 넣기
 */

var PROP = PropertiesService.getScriptProperties();
var LATE_LIMIT_MS = 60 * 60 * 1000; // 1시간 넘게 늦은 예약은 보내지 않고 지운다

// 앱이 부르는 곳
function doPost(e) {
  var out = { ok: false };
  try {
    var d = JSON.parse(e.postData.contents);
    if (!d.token || !d.chat) throw new Error('토큰과 방 번호가 필요합니다');
    checkOwner_(d.token);

    if (d.action === 'test') {
      send_(d.token, d.chat, d.text || '간격 알림 시험입니다.');
    } else if (d.action === 'set') {
      if (!d.key || !d.at || !d.text) throw new Error('예약 내용이 빠졌습니다');
      PROP.setProperty('job_' + d.key, JSON.stringify({ at: Number(d.at), text: String(d.text), token: String(d.token), chat: String(d.chat) }));
    } else if (d.action === 'cancel') {
      PROP.deleteProperty('job_' + d.key);
    } else {
      throw new Error('모르는 요청입니다');
    }
    out.ok = true;
  } catch (err) {
    out.error = String(err);
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// 주소를 브라우저로 열었을 때 보이는 확인 문구
function doGet() {
  return ContentService.createTextOutput('가족 기록 간격 알림 시계가 켜져 있습니다.');
}

// 1분마다 도는 함수 (setup이 등록한다)
function tick() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    var all = PROP.getProperties();
    var now = Date.now();
    for (var k in all) {
      if (k.indexOf('job_') !== 0) continue;
      var job;
      try { job = JSON.parse(all[k]); } catch (err) { PROP.deleteProperty(k); continue; }
      if (job.at > now) continue;
      if (now - job.at <= LATE_LIMIT_MS) send_(job.token, job.chat, job.text);
      PROP.deleteProperty(k);
    }
  } finally {
    lock.releaseLock();
  }
}

// 처음 한 번 실행: 1분마다 tick이 돌도록 등록한다. 여러 번 실행해도 하나만 남는다.
function setup() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(triggers[i]);
  }
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(1).create();
  Logger.log('준비 끝: 1분마다 예약을 확인합니다.');
}

// 봇을 새로 만들어 토큰이 바뀌었을 때 한 번 실행
function resetOwner() {
  PROP.deleteProperty('OWNER');
  Logger.log('주인 정보를 지웠습니다. 앱에서 간격 알림 시험을 다시 눌러 주세요.');
}

// 지금 걸려 있는 예약 보기 (문구와 시각만 기록에 찍는다)
function showJobs() {
  var all = PROP.getProperties();
  for (var k in all) {
    if (k.indexOf('job_') !== 0) continue;
    var job = JSON.parse(all[k]);
    Logger.log(k + ' → ' + new Date(job.at) + ' / ' + job.text);
  }
}

// ---------- 내부 ----------

// 처음 요청한 봇 토큰을 주인으로 기억하고, 다른 토큰으로 온 요청은 거절한다.
function checkOwner_(token) {
  var h = hash_(token);
  var owner = PROP.getProperty('OWNER');
  if (!owner) { PROP.setProperty('OWNER', h); return; }
  if (owner !== h) throw new Error('등록된 봇이 아닙니다');
}

function hash_(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = (bytes[i] + 256) % 256;
    hex += (b < 16 ? '0' : '') + b.toString(16);
  }
  return hex;
}

function send_(token, chat, text) {
  UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
    method: 'post',
    payload: { chat_id: String(chat), text: String(text) },
    muteHttpExceptions: true
  });
}
