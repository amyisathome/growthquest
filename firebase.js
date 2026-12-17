// ==========================================
// firebase.js — Firebase 연결 및 데이터 관리
// 스키마 버전: 2
//
// ┌─ Firestore 구조 ──────────────────────────────────────────────────┐
// │  users/{uid}                       ← 핵심 문서                   │
// │    _v          : number            스키마 버전                    │
// │    profile     : { name, joinDate, pin }                          │
// │    gameState   : { points, totalEarnedPoints, totalApproved,      │
// │                    streak, lastActiveDate, gachaQueue,            │
// │                    gachaGivenDate, weekCycle, dailyRoll,          │
// │                    bodyReminderCycle, currentNickname,            │
// │                    todayStory, purchasedItems, parentUnlocked }   │
// │    _meta       : { migrations: string[] }  패치 플래그 보관      │
// │                                                                   │
// │  users/{uid}/questLog/{auto}                                      │
// │    questId, date, pointsAwarded, timestamp, photoUrl?             │
// │                                                                   │
// │  users/{uid}/bodyMeasurements/{date}   ← 키+몸무게 통합          │
// │    date, height?, weight?, recordedAt                             │
// │                                                                   │
// │  users/{uid}/pendingApprovals/{auto}                              │
// │    questId, date, photo?, submittedAt                             │
// │                                                                   │
// │  users/{uid}/rewards/{auto}           ← 가챠 지급 기록           │
// │    icon, name, pts, date, timestamp                               │
// └───────────────────────────────────────────────────────────────────┘
// ==========================================

// ═══════════════════════════════════════
// INIT
// ═══════════════════════════════════════

const firebaseConfig = {
  apiKey: "AIzaSyBnzNIwNZWST0LQr3ujcwdUtbtPwdm_lt0",
  authDomain: "growthquest-1e1f8.firebaseapp.com",
  projectId: "growthquest-1e1f8",
  storageBucket: "growthquest-1e1f8.firebasestorage.app",
  messagingSenderId: "292996933251",
  appId: "1:292996933251:web:3eb283efeda091a97f9db6"
};

firebase.initializeApp(firebaseConfig);

const db      = firebase.firestore();
const storage = firebase.storage();
const auth    = firebase.auth();

const SCHEMA_VERSION = 2;

// ═══════════════════════════════════════
// AUTH — 익명 로그인
// ═══════════════════════════════════════
// 보안 규칙이 "로그인한 사용자만" 허용으로 바뀌었으므로, 앱은 기기마다 익명 계정으로 로그인해 둔다.
// (uid는 데이터 경로에 쓰지 않음 — 데이터 키는 기존 그대로 users/{이름})
let _authPromise = null;

async function _signInAnonymouslyWithRetry() {
  for (let i = 0; i < 2; i++) {
    try {
      const cred = await auth.signInAnonymously();
      return cred.user;
    } catch(e) {
      console.error('[Firebase] 익명 로그인 실패(' + (i + 1) + '/2):', e);
      if (i === 0) await new Promise(r => setTimeout(r, 1000));
    }
  }
  return null;
}

// 로그인 준비 완료까지 기다리는 함수 — 모든 Firestore/Storage 호출 앞에서 await
function fbAuthReady() {
  if (_authPromise) return _authPromise;
  _authPromise = new Promise((resolve) => {
    let unsub = () => {};
    unsub = auth.onAuthStateChanged(async (user) => {
      unsub();
      resolve(user || await _signInAnonymouslyWithRetry());
    }, async (err) => {
      console.error('[Firebase] 인증 상태 확인 실패:', err);
      resolve(await _signInAnonymouslyWithRetry());
    });
  }).then(user => {
    if (!user) _authPromise = null; // 로그인 실패 — 다음 호출에서 재시도
    return user;
  });
  return _authPromise;
}

// ═══════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════

function getUid() {
  return localStorage.getItem('gq_user_name') || '';
}
function setUid(name) {
  localStorage.setItem('gq_user_name', name);
}
function userRef() {
  return db.collection('users').doc(getUid());
}

// ═══════════════════════════════════════
// AUTH
// ═══════════════════════════════════════

// 반환값: true(기존 유저) / false(신규 유저) / null(확인 실패 — 네트워크 오류 등)
// null을 false로 취급하면 기존 유저가 신규 온보딩을 타서 기존 데이터를 덮어쓰는 사고로 이어지므로
// 호출부에서 반드시 null을 별도 처리해야 함
async function fbCheckUserExists(name) {
  try {
    await fbAuthReady();
    const doc = await db.collection('users').doc(name).get();
    return doc.exists;
  } catch(e) {
    console.error('[Firebase] 유저 확인 실패:', e);
    return null;
  }
}

// ═══════════════════════════════════════
// CORE STATE — 저장 / 불러오기
// ═══════════════════════════════════════

// STATE → 핵심 문서 직렬화
function _serializeCore(state) {
  const p = state.profile || {};
  // profile: 유저 기본정보만
  // pin은 여기 포함하지 않음 — 일반 저장(전체 덮어쓰기) 시 다른 기기의 오래된 pin이
  // 최신 pin을 되돌리는 버그가 있어, pin은 fbSavePin()으로만 기록
  const profile = {
    name:             p.name             || '',
    joinDate:         p.joinDate         || '',
    avatar:           p.avatar           || null,
  };
  // gameState: 게임 진행 상태 전체
  const gameState = {
    points:            p.points            || 0,
    totalEarnedPoints: p.totalEarnedPoints  || 0,
    totalApproved:     p.totalApproved      || 0,
    streak:            p.streak             || 0,
    lastActiveDate:    p.lastActiveDate      || '',
    gachaQueue:        state.gachaQueue      || 0,
    gachaGivenDate:    p.gachaGivenDate      || '',
    weekCycle:         state.weekCycle       || {},
    dailyRoll:         state.dailyRoll       || null,
    bodyReminderCycle: state.bodyReminderCycle || '',
    currentNickname:   p.currentNickname     || null,
    todayStory:        p.todayStory          || null,
    purchasedItems:    state.purchasedItems  || [],
    // parentUnlocked는 세션 전용 상태 — 저장하면 재접속 시 PIN 없이 부모 화면에 진입 가능해져 저장하지 않음
    mailbox:           state.mailbox         || [],
    rareCampaign:      state.rareCampaign    || null,
    manualQuestOverride: state.manualQuestOverride || null,
    pendingEvents:     state.pendingEvents   || [],
    dailyAllClearDate: state.dailyAllClearDate || '',
  };
  return { _v: SCHEMA_VERSION, profile, gameState };
}

// 핵심 문서 → STATE 역직렬화 (구버전 호환 포함)
function _deserializeCore(core) {
  const gs = core.gameState || {};
  const p  = core.profile   || {};

  // 구버전(v1): profile에 게임 상태가 섞여있던 형태
  const isLegacy = !core.gameState;
  const src = isLegacy ? (core.profile || core) : gs;

  return {
    profile: {
      name:              p.name              || core.name              || '',
      joinDate:          p.joinDate          || core.joinDate          || '',
      pin:               p.pin               || core.pin               || '',
      avatar:            p.avatar            || null,
      points:            src.points            || 0,
      totalEarnedPoints: src.totalEarnedPoints  || 0,
      totalApproved:     src.totalApproved      || 0,
      streak:            src.streak             || 0,
      lastActiveDate:    src.lastActiveDate      || '',
      gachaGivenDate:    src.gachaGivenDate      || '',
      currentNickname:   src.currentNickname     || null,
      todayStory:        src.todayStory          || null,
    },
    gachaQueue:        src.gachaQueue        || (isLegacy ? (core.gachaQueue||0) : 0),
    weekCycle:         src.weekCycle         || (isLegacy ? (core.weekCycle||{}) : {}),
    dailyRoll:         src.dailyRoll         || (isLegacy ? (core.dailyRoll||null) : null),
    bodyReminderCycle: src.bodyReminderCycle || (isLegacy ? (core.bodyReminderCycle||'') : ''),
    purchasedItems:    src.purchasedItems    || (isLegacy ? (core.purchasedItems||[]) : []),
    parentUnlocked:    false, // 항상 잠금 상태로 시작 (저장값 무시)
    mailbox:           src.mailbox           || [],
    rareCampaign:      src.rareCampaign      || null,
    manualQuestOverride: src.manualQuestOverride || null,
    pendingEvents:     src.pendingEvents     || [],
    dailyAllClearDate: src.dailyAllClearDate || '',
    _meta:             core._meta            || { migrations: [] },
  };
}

async function fbSaveState(state) {
  try {
    await fbAuthReady();
    const core = _serializeCore(state);
    // _meta 병합 (migrations 플래그 보존)
    core._meta = state._meta || { migrations: [] };
    // merge:true — profile.pin 등 이 문서에 없는 필드를 지우지 않도록 병합 저장
    await userRef().set(core, { merge: true });
  } catch(e) {
    console.error('[Firebase] 저장 실패:', e);
  }
}

// PIN 전용 저장 — 온보딩/PIN 변경 시에만 호출 (일반 saveState는 pin을 건드리지 않음)
async function fbSavePin(pin) {
  try {
    await fbAuthReady();
    await userRef().set({ profile: { pin: pin || '' } }, { merge: true });
  } catch(e) {
    console.error('[Firebase] PIN 저장 실패:', e);
  }
}

// gachaQueue만 재확인 (기기 간 동기화 — 높은 값 우선)
async function fbSyncGachaQueue() {
  try {
    await fbAuthReady();
    const doc = await userRef().get();
    if (doc.exists) {
      const core = doc.data();
      const q = (core.gameState ? core.gameState.gachaQueue : core.gachaQueue) || 0;
      if (q > (STATE.gachaQueue || 0)) STATE.gachaQueue = q;
    }
  } catch(e) {}
}

async function fbLoadState() {
  try {
    await fbAuthReady();
    const ref = userRef();
    const [coreDoc, questSnap, measureSnap, heightSnap, weightSnap,
           pendingSnap, rewardSnap] = await Promise.all([
      ref.get(),
      ref.collection('questLog').orderBy('timestamp').get(),
      ref.collection('bodyMeasurements').orderBy('date').get(),
      ref.collection('heights').orderBy('date').get(),    // 구버전 — 삭제 안 함, 그냥 읽음
      ref.collection('weights').orderBy('date').get(),    // 구버전 — 삭제 안 함, 그냥 읽음
      ref.collection('pendingApprovals').orderBy('submittedAt').get(),
      ref.collection('rewards').orderBy('timestamp', 'desc').limit(100).get(),
    ]);

    if (!coreDoc.exists) return null;

    const core = coreDoc.data();

    // 루트 배열 구버전만 마이그레이션 (heights/weights 컬렉션은 건드리지 않음)
    if (Array.isArray(core.questLog) && core.questLog.length > 0) {
      await _migrateRootArrays(ref, core);
      return fbLoadState();
    }

    // bodyMeasurements(신버전) + heights/weights(구버전) 통합 읽기
    // 구버전 데이터를 먼저 깔고, 신버전이 있으면 덮어씀
    const byDate = {};
    heightSnap.docs.forEach(d => {
      const data = d.data();
      byDate[data.date] = { ...(byDate[data.date]||{}), height: data.value, date: data.date };
    });
    weightSnap.docs.forEach(d => {
      const data = d.data();
      byDate[data.date] = { ...(byDate[data.date]||{}), weight: data.value, date: data.date };
    });
    measureSnap.docs.forEach(d => {
      const data = d.data();
      byDate[data.date] = { ...(byDate[data.date]||{}), ...data };
    });

    // 연도 오타 등 비정상 날짜 기록은 제외하고, 남아있는 오염 문서는 백그라운드로 삭제
    const isValidDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= '2020-01-01' && s <= '2099-12-31';
    Object.keys(byDate).forEach(date => {
      if (!isValidDate(date)) {
        delete byDate[date];
        ref.collection('bodyMeasurements').doc(date).delete().catch(() => {});
      }
    });

    const heightHistory = Object.values(byDate)
      .filter(m => m.height != null)
      .map(m => ({ date: m.date, value: m.height }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const weightHistory = Object.values(byDate)
      .filter(m => m.weight != null)
      .map(m => ({ date: m.date, value: m.weight }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const deserialized = _deserializeCore(core);

    return {
      ...deserialized,
      questLog:         questSnap.docs.map(d => ({ ...d.data(), _fid: d.id })),
      heightHistory,
      weightHistory,
      pendingApprovals: _dedupePendingApprovals(ref, pendingSnap),
      rewardHistory:    rewardSnap.docs.map(d => ({ ...d.data(), _fid: d.id })).reverse(),
    };
  } catch(e) {
    console.error('[Firebase] 불러오기 실패:', e);
    // null(문서 없음 = 신규 유저)과 구분되는 에러 마커 —
    // 로드 실패 상태에서 저장하면 기본값(0P)이 서버 데이터를 덮어쓰므로 호출부에서 저장을 차단해야 함
    return { __loadError: true };
  }
}

// 같은 퀘스트/같은 날짜(기록은 같은 날짜) 중복 대기 건 정리 — 이중 제출로 쌓인 문서는 첫 건만 남기고 삭제
function _dedupePendingApprovals(ref, pendingSnap) {
  const seen = new Set();
  const result = [];
  pendingSnap.docs.forEach(d => {
    const p = { ...d.data(), id: d.id };
    // type 필드 도입 전에 저장된 문서 정규화 — questId가 없으면 신체기록 건
    // (구버전은 기록 건도 기본값 'quest'로 저장됨)
    if (!p.questId) p.type = 'record';
    else if (!p.type) p.type = 'quest';
    const key = (p.type === 'record')
      ? `record:${p.date}`
      : `quest:${p.questId}:${p.date}`;
    if (seen.has(key)) {
      ref.collection('pendingApprovals').doc(d.id).delete().catch(() => {});
      return;
    }
    seen.add(key);
    result.push(p);
  });
  return result;
}

// ═══════════════════════════════════════
// MIGRATIONS
// ═══════════════════════════════════════

// 루트 배열 → 서브컬렉션 마이그레이션만 (heights/weights는 건드리지 않음)
async function _migrateRootArrays(ref, core) {
  try {
    await fbAuthReady();
    const batch = db.batch();

    (core.questLog || []).forEach(e => {
      batch.set(ref.collection('questLog').doc(), {
        questId: e.questId, date: e.date,
        pointsAwarded: e.pointsAwarded, timestamp: e.timestamp || Date.now(),
      });
    });
    (core.pendingApprovals || []).forEach(p => {
      batch.set(ref.collection('pendingApprovals').doc(), {
        questId: p.questId, date: p.date || '', pts: p.pts || 0,
        photo: p.photo || null, submittedAt: p.submittedAt || '',
      });
    });
    (core.rewardHistory || []).forEach(r => {
      batch.set(ref.collection('rewards').doc(), {
        icon: r.icon, name: r.name, pts: r.pts, date: r.date, timestamp: Date.now(),
      });
    });

    const legacyFields = ['questLog','heightHistory','weightHistory','pendingApprovals','rewardHistory'];
    const toDelete = {};
    legacyFields.forEach(f => { if (core[f]) toDelete[f] = firebase.firestore.FieldValue.delete(); });
    if (Object.keys(toDelete).length > 0) batch.update(ref, toDelete);

    await batch.commit();
    console.log('[Firebase] 루트 배열 마이그레이션 완료');
  } catch(e) {
    console.error('[Firebase] 마이그레이션 실패:', e);
  }
}

// ═══════════════════════════════════════
// QUEST LOG
// ═══════════════════════════════════════

async function fbAddQuestLog(entry) {
  try {
    await fbAuthReady();
    await userRef().collection('questLog').add({
      questId:       entry.questId,
      date:          entry.date,
      pointsAwarded: entry.pointsAwarded,
      timestamp:     entry.timestamp,
      photoUrl:      entry.photoUrl || null,
    });
  } catch(e) { console.error('[Firebase] questLog 추가 실패:', e); }
}

async function fbRemoveQuestLog(fid) {
  try {
    await fbAuthReady();
    await userRef().collection('questLog').doc(fid).delete();
  } catch(e) { console.error('[Firebase] questLog 삭제 실패:', e); }
}

async function fbRemoveQuestLogByTimestamp(ts) {
  try {
    await fbAuthReady();
    const snap = await userRef().collection('questLog').where('timestamp', '==', ts).get();
    const batch = db.batch();
    snap.docs.forEach(d => batch.delete(d.ref));
    if (snap.docs.length > 0) await batch.commit();
  } catch(e) { console.error('[Firebase] questLog timestamp 삭제 실패:', e); }
}

// ═══════════════════════════════════════
// BODY MEASUREMENTS (키/몸무게 통합)
// ═══════════════════════════════════════

async function fbSetHeight(date, value) {
  try {
    await fbAuthReady();
    await userRef().collection('bodyMeasurements').doc(date).set(
      { date, height: value, recordedAt: Date.now() },
      { merge: true }
    );
  } catch(e) { console.error('[Firebase] height 저장 실패:', e); }
}

async function fbSetWeight(date, value) {
  try {
    await fbAuthReady();
    await userRef().collection('bodyMeasurements').doc(date).set(
      { date, weight: value, recordedAt: Date.now() },
      { merge: true }
    );
  } catch(e) { console.error('[Firebase] weight 저장 실패:', e); }
}

// ═══════════════════════════════════════
// PENDING APPROVALS
// ═══════════════════════════════════════

async function fbAddPendingApproval(entry) {
  try {
    await fbAuthReady();
    const doc = await userRef().collection('pendingApprovals').add({
      type:        entry.type      || 'quest',
      questId:     entry.questId   || null,
      date:        entry.date,
      pts:         entry.pts       || 0,
      photo:       entry.photo     || null,
      height:      entry.height    ?? null,
      weight:      entry.weight    ?? null,
      submittedAt: entry.submittedAt || '',
    });
    return doc.id;
  } catch(e) {
    console.error('[Firebase] pendingApproval 추가 실패:', e);
    return null;
  }
}

async function fbRemovePendingApproval(firestoreId) {
  try {
    await fbAuthReady();
    await userRef().collection('pendingApprovals').doc(firestoreId).delete();
  } catch(e) { console.error('[Firebase] pendingApproval 삭제 실패:', e); }
}

// ═══════════════════════════════════════
// REWARDS (가챠 지급 기록)
// ═══════════════════════════════════════

async function fbAddReward(entry) {
  try {
    await fbAuthReady();
    await userRef().collection('rewards').add({
      icon:      entry.icon,
      name:      entry.name,
      pts:       entry.pts,
      date:      entry.date,
      timestamp: Date.now(),
    });
  } catch(e) { console.error('[Firebase] reward 추가 실패:', e); }
}

async function fbRemoveReward(fid) {
  try {
    await fbAuthReady();
    await userRef().collection('rewards').doc(fid).delete();
  } catch(e) { console.error('[Firebase] reward 삭제 실패:', e); }
}

// ═══════════════════════════════════════
// ADMIN — 전체 초기화
// ═══════════════════════════════════════

async function fbResetUser() {
  await fbAuthReady();
  const ref = userRef();
  const collections = ['questLog', 'bodyMeasurements', 'pendingApprovals', 'rewards',
                       'heights', 'weights']; // heights/weights: 구버전 잔존 대비
  for (const col of collections) {
    const snap = await ref.collection(col).get();
    if (snap.docs.length === 0) continue;
    const batch = db.batch();
    snap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
  }
  await ref.delete();
}

// ═══════════════════════════════════════
// PHOTO UPLOAD
// ═══════════════════════════════════════

async function uploadPhoto(dataUrl, approvalId) {
  await fbAuthReady();
  const ref = storage.ref(`photos/${getUid()}/${approvalId}`);
  await ref.putString(dataUrl, 'data_url');
  return await ref.getDownloadURL();
}
