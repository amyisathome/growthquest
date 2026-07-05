// ==========================================
// engine.js — 키성장 퀘스트 앱 엔진
// 담당: 개발자
// ==========================================

const COIN_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" style="vertical-align:middle;margin-right:2px;"><circle cx="12" cy="12" r="9" fill="#f6c945" stroke="#a86a00" stroke-width="2"/><circle cx="12" cy="12" r="4.5" fill="#ffe089"/></svg>`;

let STATE = getDefaultState();
let currentPinBuffer = '';
let pendingScreen = null;
let activeQuestId = null;
let pendingPhotoData = null;

// 이벤트 팝업 큐
let eventQueue = [];
let eventShowing = false;

// ═══════════════════════════════════════
// PERSISTENCE (Firebase)
// ═══════════════════════════════════════
let saveDisabled = false; // 로드 실패 시 true — 빈 상태로 서버를 덮어쓰는 사고 방지
function saveState() {
  if (saveDisabled) { console.warn('[저장 차단] 데이터 로드 실패 상태 — 저장하지 않음'); return; }
  fbSaveState(STATE);
}
async function loadState() {
  const remote = await fbLoadState();
  if (remote && remote.__loadError) {
    saveDisabled = true;
    alert('데이터를 불러오지 못했습니다.\n네트워크 확인 후 앱을 다시 실행해주세요.\n(데이터 보호를 위해 저장이 잠시 중단됩니다)');
    return;
  }
  if (remote) {
    STATE = {...getDefaultState(), ...remote};
    // 기존 유저 joinDate 소급 적용
    if (!STATE.profile.joinDate && STATE.profile.name) {
      STATE.profile.joinDate = today();
      saveState();
    }
    STATE._meta = STATE._meta || { migrations: [] };
    cleanupDuplicateRecordRewards();
    repairEarnedPoints();
  } else {
    try {
      const raw = localStorage.getItem('growthquest_v2');
      if (raw) {
        STATE = {...getDefaultState(), ...JSON.parse(raw)};
        saveState();
        localStorage.removeItem('growthquest_v2');
      }
    } catch(e) {}
  }
}

// 과거 버그로 같은 주에 중복 승인된 신체기록 보상(__record__)을 정리하고 초과 지급 포인트를 회수
// 주당 첫 건만 남김 — 정리 후에는 남은 게 없어 재실행해도 안전(멱등)
function cleanupDuplicateRecordRewards() {
  const seenWeeks = new Set();
  const removed = [];
  STATE.questLog = (STATE.questLog || []).filter(l => {
    if (l.questId !== '__record__') return true;
    const wk = getWeekKey(l.date);
    if (seenWeeks.has(wk)) { removed.push(l); return false; }
    seenWeeks.add(wk);
    return true;
  });
  if (removed.length === 0) return;

  let deducted = 0;
  removed.forEach(l => {
    deducted += l.pointsAwarded || 0;
    if (l._fid) fbRemoveQuestLog(l._fid);
    else if (l.timestamp) fbRemoveQuestLogByTimestamp(l.timestamp);
  });
  STATE.profile.points = Math.max(0, (STATE.profile.points || 0) - deducted);
  STATE.profile.totalEarnedPoints = Math.max(0, (STATE.profile.totalEarnedPoints || 0) - deducted);
  saveState();
  console.log(`[정리] 중복 신체기록 보상 ${removed.length}건 제거, ${deducted}P 회수`);
}

// 누적 획득 포인트(경험치 기준값)가 잔여 포인트 + 상점 사용액보다 작으면 복구
// (과거 정리 로직의 과다 차감, 누적치 미저장 계정 등으로 경험치가 실제보다 낮게 표시되던 오류)
function repairEarnedPoints() {
  const allItems = [...SHOP_ITEMS.daily, ...SHOP_ITEMS.mid, ...SHOP_ITEMS.final];
  const spent = (STATE.purchasedItems || []).reduce((sum, pi) => {
    const it = allItems.find(i => i.id === pi.itemId);
    return sum + (it ? it.cost : 0);
  }, 0);
  const minEarned = (STATE.profile.points || 0) + spent;
  if ((STATE.profile.totalEarnedPoints || 0) < minEarned) {
    console.log(`[정리] 누적 포인트 복구: ${STATE.profile.totalEarnedPoints||0} → ${minEarned}`);
    STATE.profile.totalEarnedPoints = minEarned;
    saveState();
  }
}

// ═══════════════════════════════════════
// INIT
// ═══════════════════════════════════════
async function init() {
  document.getElementById('inDate').value = today();

  // 저장된 로그인 이름이 있으면 자동 로그인
  const savedName = localStorage.getItem('gq_user_name');
  if (savedName) {
    await loadState();
    if (STATE.profile.name) { render(); return; }
  }

  // 로그인 화면 표시
  document.getElementById('loginScreen').classList.remove('hidden');
}

async function loginWithName() {
  const name = document.getElementById('loginName').value.trim();
  if (!name) { showToast('이름을 입력해주세요!'); return; }

  document.getElementById('loginName').disabled = true;
  showToast('확인 중...');

  setUid(name);
  const exists = await fbCheckUserExists(name);

  if (exists === null) {
    // 확인 실패(네트워크 오류 등) — 신규 유저로 잘못 판단해 기존 데이터를 덮어쓰는 사고를 막기 위해
    // 온보딩으로 진행하지 않고 재시도 안내
    showToast('네트워크 확인에 실패했습니다. 다시 시도해주세요.');
    document.getElementById('loginName').disabled = false;
    return;
  }

  if (exists) {
    // 기존 유저 → 데이터 로드
    await loadState();
    document.getElementById('loginScreen').classList.add('hidden');
    render();
  } else {
    // 신규 유저 → 온보딩
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('onboardNameDisplay').textContent = name;
    document.getElementById('onboard').classList.remove('hidden');
  }
  document.getElementById('loginName').disabled = false;
}

function finishOnboard() {
  const name = localStorage.getItem('gq_user_name');
  const h = parseFloat(document.getElementById('onboardHeight').value);
  const w = parseFloat(document.getElementById('onboardWeight').value);
  const pin = document.getElementById('onboardPin').value.trim();
  if (!pin || pin.length < 4) { alert('PIN 4자리를 입력해주세요!'); return; }
  STATE.profile.name = name;
  STATE.profile.pin = pin;
  if (!STATE.profile.joinDate) STATE.profile.joinDate = today();
  if (!isNaN(h) && h > 0) { const d = today(); STATE.heightHistory.push({date: d, value: h}); fbSetHeight(d, h); }
  if (!isNaN(w) && w > 0) { const d = today(); STATE.weightHistory.push({date: d, value: w}); fbSetWeight(d, w); }
  saveState();
  fbSavePin(pin);
  document.getElementById('onboard').classList.add('hidden');
  render();
}

// ═══════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════
function toLocalDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function today() {
  return toLocalDateStr(new Date());
}
function todayLabel() {
  const d = new Date();
  return `${d.getMonth()+1}/${d.getDate()}`;
}
function isWeekend() {
  const d = new Date().getDay();
  return d === 0 || d === 6;
}
function rand(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
function randomPts(quest) {
  return quest.pts;
}
function getCurrentHeight() {
  if (!STATE.heightHistory.length) return 0;
  return STATE.heightHistory[STATE.heightHistory.length-1].value;
}
function getCurrentWeight() {
  if (!STATE.weightHistory.length) return 0;
  return STATE.weightHistory[STATE.weightHistory.length-1].value;
}
function starsStr(n) {
  return '★'.repeat(n);
}
function getTodayApproved() {
  const t = today();
  return STATE.questLog.filter(l => l.date === t);
}
function getQuestStatusToday(questId) {
  if (STATE.pendingApprovals.find(p => p.questId === questId && p.date === today())) return 'pending';
  if (STATE.questLog.find(l => l.questId === questId && l.date === today())) return 'approved';
  return 'available';
}

// ═══════════════════════════════════════
// DAILY QUEST SELECTION
// ═══════════════════════════════════════
// ── 일일 퀘스트 구성 원칙 ──
// 하루 정확히 3개 슬롯으로 고정:
//   슬롯1(매일 고정): 우유(c1)
//   슬롯2: 레어 활성 시 → 레어 / 주말 → 성장호르몬 주사(w2) / 평일 → 영양(core) 로테이션
//   슬롯3: 주말 → 운동(exercise) 로테이션 / 평일 → 웜업(취침 w1·스트레칭 w4) 로테이션
// 부모 지정(manualQuestOverride)이 오늘 날짜로 존재하면 위 자동 구성을 무시하고 지정된 목록만 노출.
function getDailyQuests() {
  const t = today();
  const dayIdx = Math.floor(new Date(t).getTime() / 86400000); // 날짜 기반 인덱스 — 로테이션 풀 전체 순회

  // ── 1. 레어 캠페인 만료 처리 (완료했거나 5일 경과 시 종료)
  if (STATE.rareCampaign) {
    const daysSinceStart = Math.floor((new Date(t) - new Date(STATE.rareCampaign.startDate)) / 86400000);
    const completed = (STATE.questLog||[]).some(l => l.questId === STATE.rareCampaign.questId && l.date >= STATE.rareCampaign.startDate);
    if (completed || daysSinceStart >= 5) {
      STATE.rareCampaign = null;
      saveState();
    }
  }

  // ── 2. 부모 지정 오버라이드 — 오늘 날짜와 일치할 때만 유효 (다음날 자동 소멸)
  const ov = STATE.manualQuestOverride;
  if (ov && ov.date === t && Array.isArray(ov.questIds) && ov.questIds.length > 0) {
    const picked = ov.questIds
      .map(id => QUEST_POOL.find(q => q.id === id))
      .filter(Boolean);
    if (picked.length > 0) return categorizeQuests(picked);
  }

  // ── 3. 레어 출현 판정 — 캠페인 없을 때 하루 1회, 결석일수록 확률 증가 (기본 12%, 최대 50%)
  if (!STATE.rareCampaign && (!STATE.dailyRoll || STATE.dailyRoll.date !== t)) {
    STATE.dailyRoll = { date: t };
    const missDays = calcMissDays();
    const rareChance = Math.min(0.5, 0.12 + missDays * 0.08);
    if (Math.random() < rareChance) {
      const rarePool = QUEST_POOL.filter(q => q.cat === 'rare');
      const pickedRare = rarePool[Math.floor(Math.random() * rarePool.length)];
      STATE.rareCampaign = { questId: pickedRare.id, startDate: t, notified: false };
    }
    saveState();
  }
  const rareQuest = STATE.rareCampaign
    ? QUEST_POOL.find(q => q.id === STATE.rareCampaign.questId) || null
    : null;

  // 레어 출현 시 캠페인 시작일에 최초 1회만 팝업 알림 (실제 노출되는 날에만 발동)
  if (STATE.rareCampaign && !STATE.rareCampaign.notified && rareQuest) {
    STATE.rareCampaign.notified = true;
    saveState();
    setTimeout(() => pushEvent('rareQuestAppear', { questName: rareQuest.name }), 800);
  }

  // ── 4. 하루 3슬롯 구성
  const slots = [];

  // 슬롯1 — 우유: 매일 고정
  slots.push(QUEST_POOL.find(q => q.id === 'c1'));

  // 슬롯2 — 레어 > (주말) 성장호르몬 주사 > (평일) 영양 로테이션
  if (rareQuest) {
    slots.push(rareQuest);
  } else if (isWeekend()) {
    slots.push(QUEST_POOL.find(q => q.id === 'w2'));
  } else {
    const coreRotation = QUEST_POOL.filter(q => q.cat === 'core' && q.id !== 'c1');
    slots.push(coreRotation[dayIdx % coreRotation.length]);
  }

  // 슬롯3 — (주말) 운동 로테이션 / (평일) 웜업 로테이션(취침·스트레칭 격일)
  if (isWeekend()) {
    const exPool = QUEST_POOL.filter(q => q.cat === 'exercise');
    slots.push(exPool[dayIdx % exPool.length]);
  } else {
    const warmupRotation = ['w1', 'w4'].map(id => QUEST_POOL.find(q => q.id === id)).filter(Boolean);
    slots.push(warmupRotation[dayIdx % warmupRotation.length]);
  }

  // ── 5. 부모가 오늘 목록에서 제거한 퀘스트 걸러내기 (승인 기록과 무관, 오늘 노출만 제외)
  const excluded = (STATE.excludedQuests && STATE.excludedQuests.date === t) ? STATE.excludedQuests.ids : [];
  const finalSlots = slots.filter(Boolean).filter(q => !excluded.includes(q.id));

  return categorizeQuests(finalSlots);
}

// 부모뷰에서 오늘의 퀘스트 목록 중 하나를 즉시 제거(승인 기록/포인트에는 영향 없음)
function removeQuestFromToday(questId) {
  const t = today();
  if (!STATE.excludedQuests || STATE.excludedQuests.date !== t) {
    STATE.excludedQuests = { date: t, ids: [] };
  }
  if (!STATE.excludedQuests.ids.includes(questId)) {
    STATE.excludedQuests.ids.push(questId);
  }
  saveState();
  showToast('[시스템] 오늘의 퀘스트 목록에서 제거되었습니다.');
  renderParentScreen();
  renderHomeScreen();
}

// 퀘스트 배열을 홈 화면 섹션 구조 {warmup, core, exercise, rare}로 분류
function categorizeQuests(quests) {
  return {
    warmup:   quests.filter(q => q.cat === 'warmup'),
    core:     quests.filter(q => q.cat === 'core'),
    exercise: quests.filter(q => q.cat === 'exercise'),
    rare:     quests.filter(q => q.cat === 'rare'),
  };
}

function calcMissDays() {
  if (!STATE.profile.lastActiveDate) return 0;
  const last = new Date(STATE.profile.lastActiveDate);
  const now = new Date();
  return Math.floor((now - last) / 86400000);
}

// ═══════════════════════════════════════
// STREAK & CYCLE
// ═══════════════════════════════════════
function updateStreak() {
  const t = today();
  const todayApproved = getTodayApproved();
  if (todayApproved.length === 0) return;
  if (STATE.profile.lastActiveDate === t) return;

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yStr = toLocalDateStr(yesterday);

  if (STATE.profile.lastActiveDate === yStr) {
    STATE.profile.streak = (STATE.profile.streak || 0) + 1;
  } else if (STATE.profile.lastActiveDate !== t) {
    STATE.profile.streak = 1;
  }
  STATE.profile.lastActiveDate = t;
}

function checkWeeklyCycle() {
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const weekStart = toLocalDateStr(monday);

  if (STATE.weekCycle.startDate !== weekStart) {
    STATE.weekCycle = {startDate: weekStart, completedDays: [], weeklyRewardPending: false, weeklyRewardClaimed: false, weeklyBonusUsed: false};
    STATE.profile.currentNickname = null;
    saveState();
  }

  const t = today();
  const todayApproved = getTodayApproved();
  if (todayApproved.length > 0 && !STATE.weekCycle.completedDays.includes(t)) {
    STATE.weekCycle.completedDays.push(t);
  }

  if (STATE.weekCycle.completedDays.length >= 5 && !STATE.weekCycle.weeklyRewardClaimed) {
    STATE.weekCycle.weeklyRewardPending = true;
  }
}

// ═══════════════════════════════════════
// DYNAMIC NICKNAME
// ═══════════════════════════════════════
function getDynamicNick() {
  const now = new Date();
  const weekAgo = now - 7 * 86400000;
  const recent = STATE.questLog.filter(l => new Date(l.date) >= weekAgo);
  const catCount = {};
  recent.forEach(l => {
    const q = QUEST_POOL.find(q => q.id === l.questId);
    if (q) catCount[q.cat] = (catCount[q.cat] || 0) + 1;
  });

  const name = STATE.profile.name || localStorage.getItem('gq_user_name') || '용사';

  // 이번 주 칭호가 아직 없을 때만 새로 뽑아서 저장 (확정 후 고정)
  if (!STATE.profile.currentNickname) {
    const weekSeed = STATE.weekCycle?.startDate || today();
    const newNick = getWeeklyNickname(catCount, weekSeed);
    if (newNick) {
      pushEvent('newNickname', { nickname: newNick });
      STATE.profile.currentNickname = newNick;
      saveState();
    }
  }

  const nick = STATE.profile.currentNickname;
  if (nick) return `${nick} ${name}`;
  if (STATE.profile.streak >= 7) return `${name} — 7일 연속 달성자`;
  if (STATE.profile.totalApproved >= 20) return `성장에 진심인 ${name}`;
  return `성장을 시작한 ${name}`;
}

// ═══════════════════════════════════════
// RENDER
// ═══════════════════════════════════════
function render() {
  renderTopbar();
  renderHomeScreen();
  fbSyncGachaQueue().then(() => renderGachaScreen());
  renderReportScreen();
  renderMailboxBadge();
}

function renderTopbar() {
  const coinEl = document.getElementById('coinDisplay');
  if (coinEl) coinEl.textContent = (STATE.profile.totalEarnedPoints || 0).toLocaleString();
  const titleEl = document.getElementById('topbarTitle');
  if (titleEl) titleEl.textContent = "Jake's Epic Journey";

  // 가챠 대기 뱃지
  const badge = document.getElementById('gachaBadge');
  if (badge) {
    const count = STATE.gachaQueue || 0;
    if (count > 0) {
      badge.textContent = count;
      badge.style.display = 'inline-block';
    } else {
      badge.style.display = 'none';
    }
  }
}

function renderStoryCard() {
  const t = today();
  if (!STATE.profile.todayStory || STATE.profile.todayStory.date !== t || STATE.profile.todayStory.v !== STORY_POOL_VERSION) {
    const story = getStoryByStreak(STATE.profile.streak || 0);
    STATE.profile.todayStory = { date: t, v: STORY_POOL_VERSION, icon: story.icon, title: story.title, msg: story.msg };
    saveState();
  }
  const s = STATE.profile.todayStory;
  document.getElementById('storyIcon').textContent = s.icon;
  document.getElementById('storyTitle').textContent = s.title;
  document.getElementById('storyMsg').textContent = s.msg;
}

function flushPendingEvents() {
  if (STATE.parentUnlocked) return;
  const events = STATE.pendingEvents || [];
  if (events.length === 0) return;
  STATE.pendingEvents = [];
  saveState();
  events.forEach(e => pushEvent(e.type, e.vars));
}

function getJoinCycleKey() {
  // 가입일 기준 7일 단위 사이클 번호 반환
  const joinDate = STATE.profile.joinDate || today();
  const diff = Math.floor((new Date(today()) - new Date(joinDate)) / 86400000);
  const cycle = Math.floor(diff / 7);
  return `${joinDate}-c${cycle}`;
}

function checkBodyRecordReminder() {
  const cycleKey = getJoinCycleKey();
  // 이번 사이클에 기록이 있으면 skip
  const cycleStart = new Date(STATE.profile.joinDate || today());
  const diff = Math.floor((new Date(today()) - cycleStart) / 86400000);
  const cycleStartOffset = Math.floor(diff / 7) * 7;
  const cycleStartDate = new Date(cycleStart);
  cycleStartDate.setDate(cycleStartDate.getDate() + cycleStartOffset);
  const cycleStartStr = toLocalDateStr(cycleStartDate);
  const cycleEndDate = new Date(cycleStartDate);
  cycleEndDate.setDate(cycleEndDate.getDate() + 6);
  const cycleEndStr = toLocalDateStr(cycleEndDate);

  const hasRecord = (STATE.questLog||[]).some(l =>
    l.questId === '__record__' && l.date >= cycleStartStr && l.date <= cycleEndStr
  );
  if (hasRecord) return;
  // 매주 토요일에만 알림
  if (new Date(today()).getDay() !== 6) return;
  if (STATE.bodyReminderCycle === cycleKey) return;
  STATE.bodyReminderCycle = cycleKey;
  saveState();
  setTimeout(() => pushEvent('bodyRecordReminder'), 1200);
}

function checkAndGrantDailyGacha() {
  const t = today();
  if (STATE.profile.gachaGivenDate === t) return;
  const {warmup, core, exercise, rare} = getDailyQuests();
  const todayQuests = [...warmup, ...core, ...exercise, ...rare];
  if (todayQuests.length === 0) return;
  const allApproved = todayQuests.every(q => (STATE.questLog||[]).find(l => l.questId === q.id && l.date === t));
  if (allApproved) {
    STATE.gachaQueue = (STATE.gachaQueue||0) + 1;
    STATE.profile.gachaGivenDate = t;
    saveState();
    renderTopbar();
  }
}

function renderHomeScreen() {
  flushPendingEvents();
  checkBodyRecordReminder();
  checkAndGrantDailyGacha();
  const pts = STATE.profile.points || 0;
  const totalPts = STATE.profile.totalEarnedPoints || pts;
  const lvInfo = getLevelByPts(totalPts);
  const xp = getXpProgress(totalPts);
  const h = getCurrentHeight();
  const w = getCurrentWeight();

  document.getElementById('charLvBadge').textContent = `LV.${lvInfo.lv}`;
  const charRankEl = document.getElementById('charRank');
  if (charRankEl) charRankEl.textContent = lvInfo.title;
  const tierBadgeEl = document.getElementById('tierBadgeEl');
  if (tierBadgeEl) tierBadgeEl.src = `images/badge_tier_${Math.ceil(lvInfo.lv/5)}.png`;
  document.getElementById('charNick').textContent = getDynamicNick();

  document.getElementById('statHeight').innerHTML = (h ? h : '0') + '<span class="sv-unit">cm</span>';
  document.getElementById('statWeight').innerHTML = (w ? w : '0') + '<span class="sv-unit">kg</span>';
  const ptsVal = pts >= 1000 ? (pts/1000).toFixed(1)+'k' : pts;
  document.getElementById('statPoints').innerHTML = ptsVal + '<span class="sv-unit">p</span>';

  // XP 바 (픽셀 세그먼트)
  const xpTrack = document.getElementById('xpTrack');
  const SEG = 10;
  const filled = xp.nextLv ? Math.round(xp.pct / 100 * SEG) : SEG;
  xpTrack.innerHTML = Array.from({length:SEG},(_,i)=>{
    let cls = 'xp-seg';
    if(i < filled){ cls += i < SEG*0.4 ? ' on' : i < SEG*0.7 ? ' on-c' : ' on-g'; }
    return `<div class="${cls}"></div>`;
  }).join('');
  // 빛줄기 스윕이 채워진 칸까지만 지나가도록 채움 비율 전달
  xpTrack.style.setProperty('--xp-fill', (filled / SEG * 100) + '%');
  if (xp.nextLv) {
    document.getElementById('xpLabel').textContent = '다음 진급까지 남은 경험치';
    document.getElementById('xpNext').textContent = `${xp.current.toLocaleString()} / ${xp.needed.toLocaleString()}P`;
  } else {
    document.getElementById('xpLabel').textContent = '👑 전설의 정예병 — 최고 계급';
    document.getElementById('xpNext').textContent = `${pts.toLocaleString()}P`;
  }

  // 아바타
  const avatarEl = document.getElementById('avatarEl');
  if (avatarEl && STATE.profile.avatar) {
    avatarEl.src = STATE.profile.avatar;
  }

  renderStoryCard();

  // 일일 퀘스트
  const {warmup, core, exercise, rare} = getDailyQuests();
  let totalQ = warmup.length + core.length + exercise.length + rare.length;
  let doneQ = 0;

  function renderQuestList(containerId, quests) {
    const el = document.getElementById(containerId);
    el.innerHTML = '';
    quests.forEach(q => {
      const status = getQuestStatusToday(q.id);
      if (status === 'approved') { doneQ++; return; }
      el.appendChild(makeQuestCard(q, status));
    });
  }

  renderQuestList('warmupQuests', warmup);
  renderQuestList('coreQuests', core);

  const allDoneEl = document.getElementById('allQuestsDone');

  const exSec = document.getElementById('exerciseSection');
  if (exercise.length > 0) {
    exSec.classList.remove('hidden');
    renderQuestList('exerciseQuests', exercise);
  } else {
    exSec.classList.add('hidden');
  }

  const rareSec = document.getElementById('rareSection');
  if (rare.length > 0) {
    rareSec.classList.remove('hidden');
    renderQuestList('rareQuests', rare);
  } else {
    rareSec.classList.add('hidden');
  }

  if (allDoneEl) {
    if (totalQ > 0 && doneQ === totalQ) {
      allDoneEl.classList.remove('hidden');
      if (STATE.dailyAllClearDate !== today()) {
        STATE.dailyAllClearDate = today();
        saveState();
        pushEvent('dailyAllClear');
      }
    } else {
      allDoneEl.classList.add('hidden');
    }
  }

  // 오늘 진행률
  const pct = totalQ > 0 ? Math.round(doneQ/totalQ*100) : 0;
  const progressFill = document.getElementById('homeProgress');
  const progressLabel = document.getElementById('homeProgressLabel');
  if (progressFill) progressFill.style.width = pct + '%';
  if (progressLabel) progressLabel.textContent = `오늘의 진행률 ${pct}%`;

  checkWeeklyCycle();
  const banner = document.getElementById('weeklyBanner');
  if (STATE.weekCycle.weeklyRewardPending && !STATE.weekCycle.weeklyRewardClaimed) {
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}

function makeQuestCard(q, status) {
  const div = document.createElement('div');
  let cls = 'quest-card';
  if (q.cat === 'rare') cls += ' rare';
  if (status === 'approved') cls += ' approved';
  if (status === 'pending') cls += ' pending';

  let badgeHtml = '';
  if (status === 'pending') badgeHtml = '<span class="q-badge pending">대기중</span>';
  if (status === 'approved') badgeHtml = '<span class="q-badge approved">✓ 승인</span>';

  div.className = cls;
  const rareBadge = q.cat==='rare' ? '<span class="q-rare-badge">RARE</span>' : '';
  const giveUpBtn = (q.cat === 'rare' && status === 'available')
    ? `<button class="q-giveup-btn" onclick="event.stopPropagation();giveUpRareQuest('${q.id}')">포기</button>`
    : '';
  div.innerHTML = `
    <div class="q-icon cat-${q.cat}">${questIconHtml(q)}</div>
    <div class="q-body">
      <div style="display:flex;align-items:center;gap:5px;margin-bottom:2px;">
        <span class="q-name">${q.name}</span>${rareBadge}
      </div>
      <div style="font-size:11px;color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${q.desc.split('\n\n')[0]}</div>
      ${badgeHtml ? `<div style="margin-top:4px;">${badgeHtml}</div>` : ''}
    </div>
    <div style="text-align:right;flex-shrink:0;">
      <div class="q-pts">+${q.pts}P</div>
      <span class="q-stars">${starsStr(q.stars)}</span>
      ${giveUpBtn}
    </div>
  `;
  if (status === 'available') {
    div.onclick = () => openQuestModal(q.id);
  }
  return div;
}

// 레어 퀘스트 포기 — 캠페인을 즉시 종료하고 오늘 새 레어가 다시 뽑힐 수 있게 함
function giveUpRareQuest(questId) {
  if (!STATE.rareCampaign || STATE.rareCampaign.questId !== questId) return;
  const q = QUEST_POOL.find(q => q.id === questId);
  if (!q) return;

  document.getElementById('giveUpModalTitle').textContent = `정말 "${q.name}"을(를) 포기하시겠습니까?`;
  document.getElementById('giveUpModalMsg').textContent =
    `이건 흔치 않은 레어 임무입니다. 지금 포기하면 ${starsStr(q.stars)} 난이도에 걸맞은 +${q.pts}P 보상이 통째로 날아가고,\n다음에 언제 다시 만날지는 아무도 모릅니다.\n\n그래도 포기하시겠습니까?`;

  document.getElementById('giveUpModalConfirm').onclick = () => {
    STATE.rareCampaign = null;
    saveState();
    closeGiveUpModal();
    showToast('[시스템] 레어 임무를 포기했습니다.');
    renderHomeScreen();
  };
  document.getElementById('giveUpModal').classList.remove('hidden');
}
function closeGiveUpModal() {
  document.getElementById('giveUpModal').classList.add('hidden');
}

// ── 가챠 화면 ──
function renderGachaScreen() {
  const count = STATE.gachaQueue || 0;

  // 도착 메시지 (선물상자 아래)
  const arrivalEl = document.getElementById('gachaArrivalMsg');
  if (arrivalEl) {
    if (count > 0) {
      arrivalEl.textContent = `임무 완수 포상으로 보급품 ${count}개가 지급 대기 중입니다. 충성!`;
      arrivalEl.classList.remove('hidden');
    } else {
      arrivalEl.classList.add('hidden');
    }
  }

  // 상자+버튼 vs 빈 메시지 전환
  const stageEl = document.getElementById('gachaStageWithBox');
  const emptyEl = document.getElementById('gachaEmptyMsg');
  if (stageEl) stageEl.classList.toggle('hidden', count === 0);
  if (emptyEl) emptyEl.classList.toggle('hidden', count > 0);

  document.getElementById('gachaBtn').disabled = count === 0;
  document.getElementById('gachaSection').style.display = '';

  const shopPtsEl = document.getElementById('shopPointsDisplay');
  if (shopPtsEl) shopPtsEl.textContent = ((STATE.profile.points || 0).toLocaleString()) + 'P';

  const shopEl = document.getElementById('shopList');
  shopEl.innerHTML = '';
  const allShopItems = [...SHOP_ITEMS.final, ...SHOP_ITEMS.mid, ...SHOP_ITEMS.daily]
    .sort((a, b) => b.cost - a.cost);
  allShopItems.forEach(item => {
      const can = (STATE.profile.points || 0) >= item.cost;
      const isFinal = SHOP_ITEMS.final.some(f => f.id === item.id);
      const isMid = SHOP_ITEMS.mid.some(f => f.id === item.id);
      const div = document.createElement('div');
      div.className = isFinal ? 'shop-card final' : isMid ? 'shop-card mid' : 'shop-card';
      div.innerHTML = `
        <div class="shop-icon">${item.icon}</div>
        <div class="shop-body">
          <div class="shop-name">${item.name}</div>
          <div class="shop-cost">${COIN_SVG} ${item.cost.toLocaleString()}P</div>
        </div>
        <button class="shop-btn" ${can?'':'disabled'} onclick="purchaseItem('${item.id}')">교환</button>
      `;
      shopEl.appendChild(div);
  });

  const histEl = document.getElementById('rewardHistory');
  histEl.innerHTML = '';
  const hist = [...(STATE.rewardHistory||[])].reverse().slice(0,10);
  if (hist.length === 0) {
    histEl.innerHTML = '<div style="text-align:center;color:var(--text4);font-size:16px;padding:12px;">아직 보상 기록이 없어요</div>';
  }
  hist.forEach(r => {
    const div = document.createElement('div');
    div.className = 'reward-row';
    div.innerHTML = `<span style="font-size:22px;">${r.icon}</span><span style="flex:1;">${r.name}</span><span style="font-size:14px;color:var(--text3);">${r.date}</span><span class="pt">${r.pts < 0 ? '' : '+'}${r.pts}P</span>`;
    histEl.appendChild(div);
  });
}

// ── 리포트 화면 ──
function renderReportScreen() {
}

function getWeekStartStr(dateStr) {
  const d = new Date(dateStr);
  const dow = (d.getDay() + 6) % 7; // 0=월요일
  d.setDate(d.getDate() - dow);
  return toLocalDateStr(d);
}

function drawCharts() {
  // 주간 단위로 묶어서 평균값 표시 (한 주에 여러 기록이 있으면 평균)
  function getWeeklyAvgData(history) {
    const groups = {};
    // 연도 오타(예: 0026-07-02) 등 비정상 날짜는 차트에서 제외 — 폭 계산이 수십만 px로 튀는 것 방지
    (history || []).filter(h => /^\d{4}-\d{2}-\d{2}$/.test(h.date) && h.date >= '2020-01-01' && h.date <= '2099-12-31').forEach(h => {
      const wk = getWeekStartStr(h.date);
      (groups[wk] = groups[wk] || []).push(h.value);
    });
    return Object.keys(groups).sort().map(wk => {
      const vals = groups[wk];
      const avg = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
      const m = parseInt(wk.slice(5, 7)), d = parseInt(wk.slice(8, 10));
      return { label: `${m}/${d}`, value: avg, date: wk };
    });
  }

  // 누적 활동포인트 타임라인 (날짜순 누적합)
  function buildCumulativeTimeline() {
    const sorted = [...(STATE.questLog || [])].sort((a, b) => a.date.localeCompare(b.date));
    let running = 0;
    return sorted.map(l => { running += (l.pointsAwarded || 0); return { date: l.date, cum: running }; });
  }
  function cumulativeAt(timeline, date) {
    let result = 0;
    for (const t of timeline) {
      if (t.date <= date) result = t.cum; else break;
    }
    return result;
  }

  const timeline = buildCumulativeTimeline();
  const hData = getWeeklyAvgData(STATE.heightHistory).map(d => ({ ...d, act: cumulativeAt(timeline, d.date) }));
  const wData = getWeeklyAvgData(STATE.weightHistory);

  if (hData.length >= 1) drawLineChart('heightChart', hData, '#9a6400', true, 'cm');
  if (wData.length >= 1) drawLineChart('weightChart', wData, '#93361f', false, 'kg');
}

function showChartTooltip(el, text) {
  let tip = document.getElementById('chartTooltip');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'chartTooltip';
    tip.className = 'chart-tooltip';
    document.body.appendChild(tip);
  }
  const rect = el.getBoundingClientRect();
  tip.textContent = text;
  tip.style.left = (rect.left + rect.width / 2) + 'px';
  tip.style.top = (rect.top - 8) + 'px';
  tip.classList.add('show');
  clearTimeout(tip._hideTimer);
  tip._hideTimer = setTimeout(() => tip.classList.remove('show'), 2000);
}

function drawLineChart(svgId, data, color, showActivity, unit) {
  const svg = document.getElementById(svgId);
  if (!svg) return;
  const scrollEl = svg.parentElement;
  const containerW = scrollEl.getBoundingClientRect().width || 340;
  const H = 200;
  const padL = 14, padR = 14, padT = 26, padB = 26;
  const n = data.length;
  if (n === 0) return;

  // 주간 단위 간격: 한 주당 픽셀 폭을 좁게 고정
  const PX_PER_WEEK = 9;
  const dayMs = 86400000;
  const minDate = new Date(data[0].date).getTime();
  const maxDate = new Date(data[n - 1].date).getTime();
  const spanWeeks = Math.min(520, Math.max(1, Math.round((maxDate - minDate) / (dayMs * 7)))); // 10년 상한 — 이상 데이터로 SVG 폭 폭주 방지
  const innerWNeeded = spanWeeks * PX_PER_WEEK;
  const W = Math.max(containerW, padL + padR + innerWNeeded);
  const innerW = W - padL - padR, innerH = H - padT - padB;

  // Y축: 실제 데이터 범위에 맞춰 위아래 여백을 최소화
  const vals = data.map(d => d.value);
  const minVal = Math.min(...vals), maxVal = Math.max(...vals);
  const valSpan = Math.max(maxVal - minVal, 1);
  const yPad = valSpan * 0.18;
  const yMin = minVal - yPad;
  const yMax = maxVal + yPad;
  const yRange = yMax - yMin;

  const toY = v => padT + innerH * (1 - (v - yMin) / yRange);
  const xs = n === 1
    ? [padL + innerW / 2]
    : data.map(d => padL + innerW * ((new Date(d.date).getTime() - minDate) / Math.max(1, maxDate - minDate)));
  const ys = vals.map(toY);

  let s = '';

  // 가로 보조선 (세로축 라인/숫자는 없음)
  [yMin, yMin + yRange / 2, yMax].forEach(v => {
    const y = toY(v);
    s += `<line x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}" stroke="rgba(60,40,20,.18)" stroke-width="1"/>`;
  });

  // 누적 활동포인트 보조선 (보조축 0~5000 고정)
  if (showActivity && n > 1) {
    const ACT_MIN = 0, ACT_MAX = 5000;
    const actVals = data.map(d => Math.min(d.act || 0, ACT_MAX));
    const ysA = actVals.map(p => padT + innerH * (1 - (p - ACT_MIN) / (ACT_MAX - ACT_MIN)));
    const actPoints = xs.map((x, i) => `${x},${ysA[i]}`).join(' ');
    s += `<polyline points="${actPoints}" fill="none" stroke="#35602e" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    xs.forEach((x, i) => {
      s += `<circle cx="${x}" cy="${ysA[i]}" r="5" fill="#4a7c42" opacity="0" style="cursor:pointer;" onclick="showChartTooltip(this,'누적 ${data[i].act||0}P (${data[i].label})')"/>`;
      s += `<circle cx="${x}" cy="${ysA[i]}" r="2" fill="#35602e" style="pointer-events:none;"/>`;
    });
  }

  // 메인 라인
  if (n > 1) {
    const linePoints = xs.map((x, i) => `${x},${ys[i]}`).join(' ');
    s += `<polyline points="${linePoints}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  // 데이터 포인트 — 값은 클릭했을 때만 툴팁으로 표시, 날짜는 점 아래 항상 표시(너무 가까우면 생략)
  const MIN_LABEL_GAP = 26;
  let lastLabelX = -Infinity;
  xs.forEach((x, i) => {
    const isFirst = i === 0;
    const isLast = i === n - 1;
    const anchor = isFirst ? 'start' : isLast ? 'end' : 'middle';
    s += `<circle cx="${x}" cy="${ys[i]}" r="9" fill="transparent" style="cursor:pointer;" onclick="showChartTooltip(this,'${data[i].value}${unit||''} (${data[i].label})')"/>`;
    s += `<circle cx="${x}" cy="${ys[i]}" r="${isLast ? 4 : 3}" fill="${color}" style="pointer-events:none;"/>`;
    if (isLast || x - lastLabelX >= MIN_LABEL_GAP) {
      s += `<text x="${x}" y="${H - 6}" font-size="8" fill="#3a2c18" text-anchor="${anchor}">${data[i].label}</text>`;
      lastLabelX = x;
    }
  });

  svg.setAttribute('width', W);
  svg.style.width = W + 'px';

  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = s;

  // 최신 데이터(오른쪽 끝)가 기본으로 보이도록 스크롤
  requestAnimationFrame(() => { scrollEl.scrollLeft = scrollEl.scrollWidth; });
}

function renderWeekBars() {
  const barsEl = document.getElementById('weekBars');
  barsEl.innerHTML = '';
  const days = ['월','화','수','목','금','토','일'];
  const now = new Date();
  const dow = (now.getDay()+6)%7;

  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - dow);

  let maxCount = 1;
  const counts = days.map((_,i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    const dStr = d.toISOString().slice(0,10);
    const c = STATE.questLog.filter(l=>l.date===dStr).length;
    if (c > maxCount) maxCount = c;
    return {label: days[i], count: c, isToday: i === dow};
  });

  counts.forEach(({label, count, isToday}) => {
    const pct = Math.round(count/maxCount*100);
    const div = document.createElement('div');
    div.className = 'week-bar-wrap';
    div.innerHTML = `
      <div class="week-bar${isToday?' today':''}" style="height:${Math.max(4,pct*0.5)}px;"></div>
      <div class="week-bar-label">${label}${count>0?`<br><b style="color:var(--text2);">${count}</b>`:''}</div>
    `;
    barsEl.appendChild(div);
  });

  const insightEl = document.getElementById('weekInsight');
  const weekApproved = STATE.weekCycle.completedDays.length;
  if (weekApproved >= 3) {
    insightEl.classList.remove('hidden');
    insightEl.innerHTML = `이번 주 <b>${weekApproved}일</b> 퀘스트 완료! ${weekApproved>=5?'<b>주간 보상 달성! 🎉</b>':'5일 달성하면 주간 보상을 받아요!'}`;
  } else {
    insightEl.classList.add('hidden');
  }
}

// ── 부모 화면 ──
function renderParentScreen() {
  const el = document.getElementById('parentContent');
  const pending = STATE.pendingApprovals || [];
  const lvInfo = getLevelByPts(STATE.profile.totalEarnedPoints||STATE.profile.points||0);
  const weekPct = Math.round((STATE.weekCycle.completedDays.length/7)*100);

  let html = '';

  // ① 기본 정보 (최상단)
  html += `
    <div class="char-card" style="margin-top:12px;">
      <div class="char-title">${tierBadgeHtml(lvInfo, '24px')} ${lvInfo.title}</div>
      <div class="char-nick">${getDynamicNick()}</div>
      <div class="day-row"><span>이번주 이행일</span><span>${STATE.weekCycle.completedDays.length}일 / 7일</span></div>
      <div class="progress-track"><div class="progress-fill" style="width:${weekPct}%"></div></div>
      <div class="progress-label">${weekPct}% — 5일 이상이면 주간 보상!</div>
    </div>
  `;

  // ①-1 오늘의 퀘스트 목록에서 제거 — 승인 기록/포인트와 무관하게 오늘 노출만 제외
  const {warmup: todayWarmup, core: todayCore, exercise: todayExercise, rare: todayRare} = getDailyQuests();
  const todayBoardQuests = [...todayWarmup, ...todayCore, ...todayExercise, ...todayRare]
    .filter(q => getQuestStatusToday(q.id) === 'available');
  html += `<div class="section-label" style="margin-top:18px;">🗑️ 오늘의 퀘스트 목록에서 제거</div>`;
  if (todayBoardQuests.length === 0) {
    html += `<div style="text-align:center;color:var(--text4);font-size:15px;padding:14px;">오늘 목록에 남은 퀘스트가 없습니다.</div>`;
  } else {
    html += `<div style="padding:6px 14px;background:rgba(255,255,255,.05);border-radius:14px;">`;
    todayBoardQuests.forEach(q => {
      html += `
        <div style="display:flex;align-items:center;gap:8px;padding:7px 2px;font-size:14px;">
          <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${q.icon} ${q.name}</span>
          <span style="flex-shrink:0;font-size:12px;color:var(--gold);">+${q.pts}P</span>
          <button onclick="removeQuestFromToday('${q.id}')" style="flex-shrink:0;background:rgba(248,113,113,.15);border:1px solid rgba(248,113,113,.4);color:#f87171;font-size:12px;font-weight:700;border-radius:8px;padding:5px 9px;cursor:pointer;">제거</button>
        </div>`;
    });
    html += `</div>`;
  }

  // ①-2 오늘의 퀘스트 지정 — 자동 로테이션 대신 부모가 직접 오늘 퀘스트를 고정
  const ov = STATE.manualQuestOverride;
  const ovActive = !!(ov && ov.date === today() && (ov.questIds||[]).length > 0);
  const catLabels = { warmup:'🌙 웜업', core:'🍚 영양', exercise:'🏃 운동 (기본: 주말)', rare:'⭐ 레어' };
  html += `<div class="section-label" style="margin-top:18px;">🎯 오늘의 퀘스트 지정</div>`;
  html += `
    <div style="padding:12px 14px;background:rgba(255,255,255,.05);border-radius:14px;">
      <div style="font-size:13px;color:var(--text3);margin-bottom:6px;line-height:1.5;">
        ${ovActive
          ? `현재 <b style="color:var(--gold);">부모 지정 적용 중</b> (${ov.questIds.length}개) — 내일부터는 자동 구성으로 복귀합니다.`
          : `현재 <b>자동 구성 적용 중</b> — 아래에서 최대 3개를 선택해 오늘의 퀘스트를 직접 지정할 수 있습니다.`}
      </div>`;
  ['warmup','core','exercise','rare'].forEach(cat => {
    const list = QUEST_POOL.filter(q => q.cat === cat);
    if (list.length === 0) return;
    html += `<div style="font-size:12px;font-weight:700;color:var(--text3);margin:10px 0 2px;">${catLabels[cat]}</div>`;
    list.forEach(q => {
      const checked = ovActive && ov.questIds.includes(q.id) ? 'checked' : '';
      html += `
        <label style="display:flex;align-items:center;gap:8px;padding:5px 2px;font-size:14px;cursor:pointer;">
          <input type="checkbox" class="ovQuestChk" value="${q.id}" ${checked} onchange="limitOverridePicks(this)" style="width:16px;height:16px;accent-color:var(--gold);flex-shrink:0;">
          <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${q.icon} ${q.name}</span>
          <span style="flex-shrink:0;font-size:12px;color:var(--gold);">+${q.pts}P</span>
        </label>`;
    });
  });
  html += `
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button onclick="applyQuestOverride()" style="flex:1;background:linear-gradient(135deg,var(--purple),var(--violet));color:#fff;font-size:14px;font-weight:700;border:none;border-radius:10px;padding:10px;cursor:pointer;">오늘 이걸로 고정</button>
        ${ovActive ? `<button onclick="clearQuestOverride()" style="flex-shrink:0;background:rgba(248,113,113,.15);border:1px solid rgba(248,113,113,.4);color:#f87171;font-size:14px;font-weight:700;border-radius:10px;padding:10px 14px;cursor:pointer;">지정 취소</button>` : ''}
      </div>
    </div>
  `;

  // ② 승인 대기 — 퀘스트 승인 + 신체 기록 보상 승인을 한 목록으로 통합
  const validPending = pending.filter(p => QUEST_POOL.find(q => q.id === p.questId));
  const recordPending = pending.filter(p => p.type === 'record');
  html += `<div class="section-label" style="margin-top:18px;">✅ 승인 대기 (${validPending.length + recordPending.length}건)</div>`;
  if (validPending.length === 0 && recordPending.length === 0) {
    html += `<div style="text-align:center;color:var(--text4);font-size:15px;padding:14px;">승인 대기 중인 항목이 없습니다.</div>`;
  } else {
    validPending.forEach(p => {
      const q = QUEST_POOL.find(q=>q.id===p.questId);
      html += `
        <div class="approve-row" onclick="showPhotoModal('${p.id}')" style="cursor:pointer;">
          <div class="thumb">${p.photo ? `<img src="${p.photo}">` : q.icon}</div>
          <div style="flex:1;">
            <div style="font-size:16px;font-weight:700;">${q.name}</div>
            <div style="font-size:14px;color:var(--text3);">${p.date} ${p.submittedAt}</div>
            ${p.photo ? `<div style="font-size:12px;color:var(--gold);margin-top:2px;">📷 사진 있음 — 탭하여 확인</div>` : `<div style="font-size:12px;color:var(--text4);margin-top:2px;">사진 없음</div>`}
          </div>
          <button class="reject-btn" onclick="event.stopPropagation();rejectQuest('${p.id}')">✕</button>
          <button class="approve-btn" onclick="event.stopPropagation();approveQuest('${p.id}')">승인 ✓</button>
        </div>
      `;
    });
    recordPending.forEach(p => {
      const parts = [];
      if (p.height != null) parts.push(`키 ${p.height}cm`);
      if (p.weight != null) parts.push(`몸무게 ${p.weight}kg`);
      html += `
        <div class="approve-row">
          <div class="thumb">📏</div>
          <div style="flex:1;">
            <div style="font-size:16px;font-weight:700;">${parts.join(' · ')}</div>
            <div style="font-size:14px;color:var(--text3);">${p.date} ${p.submittedAt}</div>
            <div style="font-size:12px;color:var(--gold);margin-top:2px;">보상 +${p.pts}P</div>
          </div>
          <button class="reject-btn" onclick="rejectRecord('${p.id}')">✕</button>
          <button class="approve-btn" onclick="approveRecord('${p.id}')">승인 ✓</button>
        </div>
      `;
    });
  }

  const seen = new Set();
  const recentLog = [...(STATE.questLog||[])].reverse().filter(l => {
    const key = `${l.date}-${l.questId}`;
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).slice(0,5);
  html += `<div class="section-label">📋 최근 승인 기록</div>`;
  if (recentLog.length === 0) {
    html += `<div style="text-align:center;color:var(--text4);font-size:15px;padding:14px;">승인된 퀘스트 기록이 없습니다.</div>`;
  } else {
    recentLog.forEach(l => {
      const q = QUEST_POOL.find(q=>q.id===l.questId);
      if (!q) return;
      html += `<div class="reward-row">
        <span style="font-size:22px;">${q.icon}</span>
        <span style="flex:1;">${q.name}</span>
        <span style="font-size:14px;color:var(--text3);">${l.date}</span>
        <span class="pt">+${l.pointsAwarded}P</span>
        <button onclick="deleteQuestLog('${l.timestamp}')" style="margin-left:8px;background:rgba(248,113,113,.15);border:1px solid rgba(248,113,113,.4);color:#f87171;font-size:12px;font-weight:700;border-radius:8px;padding:4px 8px;cursor:pointer;">삭제</button>
      </div>`;
    });
  }

  const recentRewards = [...(STATE.rewardHistory||[])].reverse().slice(0,5);
  html += `<div class="section-label">🎁 최근 보상 사용 기록</div>`;
  if (recentRewards.length === 0) {
    html += `<div style="text-align:center;color:var(--text4);font-size:15px;padding:14px;">아직 사용된 보상이 없습니다.</div>`;
  } else {
    recentRewards.forEach(r => {
      const ptColor = r.pts < 0 ? '#f87171' : 'var(--gold)';
      const ptText = r.pts < 0 ? `${r.pts}P` : `+${r.pts}P`;
      html += `<div class="reward-row">
        <span style="font-size:22px;">${r.icon}</span>
        <span style="flex:1;">${r.name}</span>
        <span style="font-size:14px;color:var(--text3);">${r.date}</span>
        <span class="pt" style="color:${ptColor};">${ptText}</span>
        <button onclick="deleteRewardLog('${r.timestamp||r.date+r.name}')" style="margin-left:8px;background:rgba(248,113,113,.15);border:1px solid rgba(248,113,113,.4);color:#f87171;font-size:12px;font-weight:700;border-radius:8px;padding:4px 8px;cursor:pointer;">삭제</button>
      </div>`;
    });
  }

  html += `
    <div style="margin-top:20px;padding:14px;background:rgba(255,255,255,.05);border-radius:14px;">
      <div style="font-size:16px;font-weight:700;margin-bottom:8px;">⚙️ 부모 설정</div>
      <div style="font-size:15px;color:var(--text3);margin-bottom:8px;">현재 PIN: ${'*'.repeat((STATE.profile.pin||'').length)}</div>
      <div style="display:flex;gap:8px;box-sizing:border-box;width:100%;">
        <input id="newPin" type="text" inputmode="numeric" maxlength="4" placeholder="새 PIN 4자리" style="flex:1;min-width:0;box-sizing:border-box;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.15);border-radius:9px;padding:8px;color:#fff;font-size:16px;font-family:inherit;">
        <button onclick="changePin()" style="flex-shrink:0;background:linear-gradient(135deg,var(--purple),var(--violet));color:#fff;font-size:15px;font-weight:700;border:none;border-radius:10px;padding:8px 13px;cursor:pointer;">변경</button>
      </div>
      <div style="margin-top:20px;padding-top:16px;border-top:1px solid rgba(255,255,255,.1);">
        <div style="font-size:13px;color:var(--text3);margin-bottom:10px;">누적 포인트를 직접 수정합니다. (현재: ${(STATE.profile.totalEarnedPoints||0).toLocaleString()}P)</div>
        <div style="display:flex;gap:8px;box-sizing:border-box;width:100%;">
          <input id="manualPoints" type="number" placeholder="누적 포인트 값" style="flex:1;min-width:0;box-sizing:border-box;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.15);border-radius:9px;padding:8px;color:#fff;font-size:16px;font-family:inherit;">
          <button onclick="setPointsManually()" style="flex-shrink:0;background:linear-gradient(135deg,var(--purple),var(--violet));color:#fff;font-size:15px;font-weight:700;border:none;border-radius:10px;padding:8px 13px;cursor:pointer;">설정</button>
        </div>
      </div>
      <div style="margin-top:20px;padding-top:16px;border-top:1px solid rgba(255,255,255,.1);">
        <div style="font-size:13px;color:var(--text3);margin-bottom:10px;">오늘 승인된 퀘스트 기록을 모두 삭제합니다. (포인트도 함께 차감)</div>
        <button onclick="clearTodayQuestLog()" style="width:100%;background:rgba(248,113,113,.15);border:1px solid rgba(248,113,113,.4);color:#f87171;font-size:15px;font-weight:700;border-radius:10px;padding:10px;cursor:pointer;">오늘의 퀘스트 기록 삭제</button>
      </div>
      <div style="margin-top:20px;padding-top:16px;border-top:1px solid rgba(255,255,255,.1);">
        <div style="font-size:13px;color:var(--text3);margin-bottom:10px;">⚠️ 모든 데이터(퀘스트 기록, 포인트, 신체 기록 등)가 삭제됩니다.</div>
        <button onclick="resetAllData()" style="width:100%;background:linear-gradient(135deg,#c0392b,#e74c3c);color:#fff;font-size:15px;font-weight:700;border:none;border-radius:10px;padding:10px;cursor:pointer;">🗑️ 데이터 초기화</button>
      </div>
    </div>
  `;

  el.innerHTML = html;
}

// ═══════════════════════════════════════
// PARENT QUEST OVERRIDE (오늘의 퀘스트 지정)
// ═══════════════════════════════════════
// 체크박스 최대 3개 제한
function limitOverridePicks(chk) {
  const checked = document.querySelectorAll('.ovQuestChk:checked');
  if (checked.length > 3) {
    chk.checked = false;
    showToast('퀘스트는 최대 3개까지 지정할 수 있습니다.');
  }
}

function applyQuestOverride() {
  const ids = Array.from(document.querySelectorAll('.ovQuestChk:checked')).map(c => c.value);
  if (ids.length === 0) { showToast('지정할 퀘스트를 1개 이상 선택해주세요.'); return; }
  STATE.manualQuestOverride = { date: today(), questIds: ids };
  saveState();
  showToast(`[시스템] 오늘의 퀘스트 ${ids.length}개가 지정되었습니다.`);
  renderParentScreen();
  renderHomeScreen(); // 자녀 홈 즉시 반영 + 올클리어/가챠 상태 재판정
}

function clearQuestOverride() {
  STATE.manualQuestOverride = null;
  saveState();
  showToast('[시스템] 지정이 해제되어 자동 구성으로 복귀합니다.');
  renderParentScreen();
  renderHomeScreen();
}

// ═══════════════════════════════════════
// NAVIGATION
// ═══════════════════════════════════════
function switchScreen(name, navEl) {
  if (name === 'parent' && !STATE.parentUnlocked) {
    pendingScreen = name;
    showPin();
    return;
  }
  doSwitchScreen(name, navEl);
}

function doSwitchScreen(name, navEl) {
  if (name !== 'parent') STATE.parentUnlocked = false;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById(`screen-${name}`).classList.add('active');
  if (navEl) navEl.classList.add('active');
  else {
    document.querySelectorAll('.nav-item').forEach(n => {
      if (n.dataset.screen === name) n.classList.add('active');
    });
  }

  if (name === 'home') renderHomeScreen();
  if (name === 'gacha') { fbSyncGachaQueue().then(() => renderGachaScreen()); }
  if (name === 'report') { renderReportScreen(); setTimeout(drawCharts, 50); }
  if (name === 'parent') { STATE.parentUnlocked = true; renderParentScreen(); }
}

// ═══════════════════════════════════════
// PIN
// ═══════════════════════════════════════
function showPin() {
  currentPinBuffer = '';
  updatePinDots();
  document.getElementById('pinErr').textContent = '';
  document.getElementById('pinOverlay').classList.remove('hidden');
}
function cancelPin() {
  document.getElementById('pinOverlay').classList.add('hidden');
  pendingScreen = null;
}
function pinInput(key) {
  if (key === 'del') {
    currentPinBuffer = currentPinBuffer.slice(0,-1);
  } else if (key === 'ok') {
    checkPin();
    return;
  } else {
    if (currentPinBuffer.length >= 4) return;
    currentPinBuffer += key;
    if (currentPinBuffer.length === 4) setTimeout(checkPin, 100);
  }
  updatePinDots();
}
function updatePinDots() {
  document.querySelectorAll('.pin-dot').forEach((d,i) => {
    d.classList.toggle('filled', i < currentPinBuffer.length);
  });
}
function checkPin() {
  if (currentPinBuffer === STATE.profile.pin) {
    document.getElementById('pinOverlay').classList.add('hidden');
    if (pendingScreen) { doSwitchScreen(pendingScreen, null); pendingScreen = null; }
  } else {
    document.getElementById('pinErr').textContent = '잘못된 PIN이에요. 다시 입력해주세요.';
    currentPinBuffer = '';
    updatePinDots();
  }
}
function changePin() {
  const np = document.getElementById('newPin').value.trim();
  if (np.length !== 4 || isNaN(np)) { showToast('PIN은 4자리 숫자여야 해요'); return; }
  STATE.profile.pin = np;
  saveState();
  fbSavePin(np);
  showToast('PIN이 변경됐어요! 🔐');
  renderParentScreen();
}

async function resetAllData() {
  if (!confirm('정말로 모든 데이터를 초기화할까요?\n이 작업은 되돌릴 수 없습니다.')) return;
  try {
    await fbResetUser();
  } catch(e) {
    console.warn('Firebase 초기화 실패, 로컬만 초기화:', e);
  }
  localStorage.removeItem('gq_user_name');
  showToast('초기화 완료! 앱을 다시 시작합니다.');
  setTimeout(() => location.reload(), 1500);
}

// ═══════════════════════════════════════
// QUEST MODAL
// ═══════════════════════════════════════
function openQuestModal(questId) {
  const q = QUEST_POOL.find(q=>q.id===questId);
  if (!q) return;
  activeQuestId = questId;
  pendingPhotoData = null;
  document.getElementById('questModalTitle').textContent = `${q.icon} ${q.name}`;
  document.getElementById('questModalDesc').innerHTML = q.desc.replace(/\n/g, '<br>') + `<br><br>보상: ${COIN_SVG} ${q.pts}P`;
  document.getElementById('photoPreview').style.display = 'none';
  document.getElementById('photoPreview').src = '';
  document.getElementById('questPhoto').value = '';
  document.getElementById('questModal').classList.remove('hidden');
}
function closeQuestModal() {
  document.getElementById('questModal').classList.add('hidden');
  activeQuestId = null;
  pendingPhotoData = null;
}
function previewPhoto(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    pendingPhotoData = e.target.result;
    const prev = document.getElementById('photoPreview');
    prev.src = pendingPhotoData;
    prev.style.display = 'block';
    document.getElementById('photoUploadBtn').textContent = '📷 사진 변경';
  };
  reader.readAsDataURL(file);
}
function compressImage(dataUrl, maxSize = 800, quality = 0.7) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let w = img.width, h = img.height;
      if (w > maxSize || h > maxSize) {
        if (w > h) { h = Math.round(h * maxSize / w); w = maxSize; }
        else { w = Math.round(w * maxSize / h); h = maxSize; }
      }
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function compressImageSmall(dataUrl) {
  return compressImage(dataUrl, 400, 0.5);
}

async function submitQuest() {
  if (submitQuest._busy) return; // 업로드 대기 중 재탭으로 인한 중복 제출 방지
  if (!activeQuestId) return;
  const q = QUEST_POOL.find(q=>q.id===activeQuestId);
  if (!q) return;

  if (!pendingPhotoData) {
    showToast('사진을 등록해야 임무 보고가 가능해요 📷');
    return;
  }

  // 같은 퀘스트가 이미 오늘 대기 중이면 중복 생성하지 않음
  if ((STATE.pendingApprovals||[]).some(p => p.questId === activeQuestId && p.date === today())) {
    closeQuestModal();
    showToast('[시스템] 이미 검토 대기 중인 보고입니다.');
    return;
  }

  submitQuest._busy = true;
  try {
    const approvalId = Date.now().toString();
    let photoUrl = null;

    if (pendingPhotoData) {
      showToast('[시스템] 사진 업로드 중...');
      try {
        const compressed = await compressImage(pendingPhotoData);
        const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000));
        photoUrl = await Promise.race([uploadPhoto(compressed, approvalId), timeout]);
      } catch(e) {
        console.warn('[Firebase] Storage 업로드 실패 — 압축 base64로 저장:', e.message);
        try { photoUrl = await compressImageSmall(pendingPhotoData); } catch(_) {}
      }
    }

    const approvalEntry = {
      id: approvalId,
      questId: activeQuestId,
      photo: photoUrl,
      date: today(),
      submittedAt: new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}),
    };
    STATE.pendingApprovals = STATE.pendingApprovals || [];
    const fid = await fbAddPendingApproval(approvalEntry);
    if (fid) approvalEntry.id = fid;
    STATE.pendingApprovals.push(approvalEntry);
    saveState();
    if (window.fxQuestClear) fxQuestClear();
  } catch(e) {
    console.error('[submitQuest] 오류:', e);
  } finally {
    submitQuest._busy = false;
    closeQuestModal();
    showToast('[시스템] 과업 완수 보고서가 제출되었습니다. 상급자 검토를 대기하십시오.');
    renderHomeScreen();
  }
}

// ═══════════════════════════════════════
// APPROVAL
// ═══════════════════════════════════════
function showPhotoModal(approvalId) {
  const p = STATE.pendingApprovals.find(p => p.id === approvalId);
  if (!p) return;
  const q = QUEST_POOL.find(q => q.id === p.questId);
  const modal = document.getElementById('photoModal');
  document.getElementById('photoModalImg').src = p.photo || '';
  document.getElementById('photoModalImg').style.display = p.photo ? 'block' : 'none';
  document.getElementById('photoModalNoImg').style.display = p.photo ? 'none' : 'block';
  document.getElementById('photoModalTitle').textContent = q ? q.name : '';
  document.getElementById('photoModalApprove').onclick = () => { closePhotoModal(); approveQuest(approvalId); };
  document.getElementById('photoModalReject').onclick = () => { closePhotoModal(); rejectQuest(approvalId); };
  modal.classList.remove('hidden');
}
function closePhotoModal() {
  document.getElementById('photoModal').classList.add('hidden');
}

// 포인트 획득 후 레벨업이 발생했으면 pendingEvents에 팝업 예약
// (부모 화면에서 벗어나 홈 화면이 렌더링될 때 flushPendingEvents로 표시됨)
function queueLevelUpEvent(prevPts) {
  const lvEvent = getLevelUpEventType(prevPts, STATE.profile.totalEarnedPoints || 0);
  if (!lvEvent) return;
  STATE.pendingEvents = STATE.pendingEvents || [];
  if (lvEvent.type === 'tierUp') {
    STATE.pendingEvents.push({ type: 'tierUp', vars: { nextLevelTitle: lvEvent.nextLevelTitle, nextLevelRank: lvEvent.nextLevelRank, tier: lvEvent.tier } });
  } else {
    STATE.pendingEvents.push({ type: 'subLevelUp', vars: { nextLv: lvEvent.nextLv } });
  }
}

function approveQuest(approvalId) {
  const idx = STATE.pendingApprovals.findIndex(p=>p.id===approvalId);
  if (idx === -1) return;
  const approval = STATE.pendingApprovals[idx];
  const q = QUEST_POOL.find(q=>q.id===approval.questId);
  if (!q) return;

  const pts = randomPts(q);
  const logEntry = {date: approval.date, questId: approval.questId, pointsAwarded: pts, timestamp: Date.now()};
  STATE.questLog = STATE.questLog || [];
  STATE.questLog.push(logEntry);
  fbAddQuestLog(logEntry);
  const prevPts = STATE.profile.totalEarnedPoints || 0;
  STATE.profile.points = (STATE.profile.points||0) + pts;
  STATE.profile.totalEarnedPoints = (STATE.profile.totalEarnedPoints||0) + pts;
  STATE.profile.totalApproved = (STATE.profile.totalApproved||0) + 1;
  fbRemovePendingApproval(approval.id);
  STATE.pendingApprovals.splice(idx, 1);

  updateStreak();
  checkWeeklyCycle();

  // 오늘 모든 퀘스트 완료 시 가챠 1회 지급 (하루 1번만)
  const t = today();
  if (STATE.profile.gachaGivenDate !== t) {
    const {warmup, core, exercise, rare} = getDailyQuests();
    const todayQuests = [...warmup, ...core, ...exercise, ...rare];
    const allApproved = todayQuests.every(q => STATE.questLog.find(l => l.questId === q.id && l.date === t));
    if (allApproved) {
      STATE.gachaQueue = (STATE.gachaQueue||0) + 1;
      STATE.profile.gachaGivenDate = t;
    }
  }

  queueLevelUpEvent(prevPts);
  if (q.cat === 'rare') {
    STATE.pendingEvents = STATE.pendingEvents || [];
    STATE.pendingEvents.push({ type: 'rareQuestClear', vars: { questName: q.name, points: pts, stars: q.stars } });
  }

  saveState();

  showToast(`[시스템] 과업 완수가 확인되었습니다. 기여도 +${pts}P가 반영됩니다.`);
  renderParentScreen();
  renderTopbar();
  renderGachaScreen();
}

function rejectQuest(approvalId) {
  const idx = STATE.pendingApprovals.findIndex(p=>p.id===approvalId);
  if (idx !== -1) {
    fbRemovePendingApproval(approvalId);
    STATE.pendingApprovals.splice(idx, 1);
    saveState();
    showToast('[시스템] 해당 과업 완수가 반려되었습니다. 재수행 후 재보고하십시오.');
    renderParentScreen();
  }
}

function approveRecord(approvalId) {
  const idx = STATE.pendingApprovals.findIndex(p=>p.id===approvalId);
  if (idx === -1) return;
  const approval = STATE.pendingApprovals[idx];
  const pts = approval.pts || 0;

  // 같은 주에 이미 승인된 기록 보상이 있으면 포인트 없이 대기 건만 제거 (중복 지급 방지)
  const weekKey = getWeekKey(approval.date);
  const alreadyRewarded = (STATE.questLog||[]).some(l => l.questId === '__record__' && getWeekKey(l.date) === weekKey);
  if (alreadyRewarded) {
    fbRemovePendingApproval(approval.id);
    STATE.pendingApprovals.splice(idx, 1);
    saveState();
    showToast('[시스템] 이번 주 기록 보상은 이미 지급되어 중복 건은 지급 없이 처리했습니다.');
    renderParentScreen();
    renderTopbar();
    return;
  }

  const recordEntry = {date: approval.date, questId:'__record__', pointsAwarded:pts, timestamp:Date.now()};
  STATE.questLog = STATE.questLog || [];
  STATE.questLog.push(recordEntry);
  fbAddQuestLog(recordEntry);

  const prevPts = STATE.profile.totalEarnedPoints || 0;
  STATE.profile.points = (STATE.profile.points||0) + pts;
  STATE.profile.totalEarnedPoints = (STATE.profile.totalEarnedPoints||0) + pts;
  fbRemovePendingApproval(approval.id);
  STATE.pendingApprovals.splice(idx, 1);

  queueLevelUpEvent(prevPts);
  saveState();
  pushEvent('reportSubmitted', { points: pts });
  showToast(`[시스템] 신체 기록 보상이 승인되었습니다. +${pts}P가 반영됩니다.`);
  renderParentScreen();
  renderTopbar();
}

function rejectRecord(approvalId) {
  const idx = STATE.pendingApprovals.findIndex(p=>p.id===approvalId);
  if (idx !== -1) {
    fbRemovePendingApproval(approvalId);
    STATE.pendingApprovals.splice(idx, 1);
    saveState();
    showToast('[시스템] 신체 기록 보상이 반려되었습니다.');
    renderParentScreen();
  }
}

function setPointsManually() {
  const input = document.getElementById('manualPoints');
  const val = Number(input.value);
  if (!input.value || isNaN(val) || val < 0) { showToast('올바른 포인트 값을 입력해주세요.'); return; }
  if (!confirm(`누적 포인트를 ${val.toLocaleString()}P로 설정하시겠습니까?`)) return;
  STATE.profile.points = val;
  STATE.profile.totalEarnedPoints = val;
  saveState();
  showToast(`[시스템] 누적 포인트가 ${val.toLocaleString()}P로 설정되었습니다.`);
  renderParentScreen();
  renderHomeScreen();
}

function clearTodayQuestLog() {
  const t = today();
  const todayEntries = (STATE.questLog||[]).filter(l => l.date === t);
  if (todayEntries.length === 0) { showToast('오늘 삭제할 퀘스트 기록이 없습니다.'); return; }
  if (!confirm(`오늘 승인된 퀘스트 기록 ${todayEntries.length}건을 삭제하면 포인트가 차감됩니다. 삭제하시겠습니까?`)) return;
  todayEntries.forEach(entry => {
    STATE.profile.points = Math.max(0, (STATE.profile.points||0) - (entry.pointsAwarded||0));
    STATE.profile.totalEarnedPoints = Math.max(0, (STATE.profile.totalEarnedPoints||0) - (entry.pointsAwarded||0));
    if (entry._fid) fbRemoveQuestLog(entry._fid);
    else fbRemoveQuestLogByTimestamp(entry.timestamp);
  });
  STATE.questLog = (STATE.questLog||[]).filter(l => l.date !== t);
  STATE.gachaQueue = Math.max(0, (STATE.gachaQueue||0) - (STATE.profile.gachaGivenDate === t ? 1 : 0));
  STATE.profile.gachaGivenDate = '';
  STATE.dailyAllClearDate = '';
  saveState();
  showToast('[시스템] 오늘의 퀘스트 기록이 모두 삭제되었습니다.');
  renderParentScreen();
  renderHomeScreen();
}

function deleteQuestLog(timestamp) {
  if (!confirm('이 퀘스트 기록을 삭제하면 포인트가 차감됩니다. 삭제하시겠습니까?')) return;
  const ts = Number(timestamp);
  const idx = (STATE.questLog||[]).findIndex(l => l.timestamp === ts);
  if (idx === -1) return;
  const entry = STATE.questLog[idx];
  // 포인트 원복
  STATE.profile.points = Math.max(0, (STATE.profile.points||0) - (entry.pointsAwarded||0));
  STATE.profile.totalEarnedPoints = Math.max(0, (STATE.profile.totalEarnedPoints||0) - (entry.pointsAwarded||0));
  STATE.questLog.splice(idx, 1);
  if (entry._fid) fbRemoveQuestLog(entry._fid);
  else fbRemoveQuestLogByTimestamp(entry.timestamp);

  // 삭제된 퀘스트가 오늘 것이고, 올클리어 보상이 이미 지급됐으면 회수
  if (entry.date === today() && STATE.profile.gachaGivenDate === today()) {
    const {warmup, core, exercise, rare} = getDailyQuests();
    const todayQuests = [...warmup, ...core, ...exercise, ...rare];
    const stillAllClear = todayQuests.every(q => (STATE.questLog||[]).find(l => l.questId === q.id && l.date === today()));
    if (!stillAllClear) {
      STATE.gachaQueue = Math.max(0, (STATE.gachaQueue||0) - 1);
      STATE.profile.gachaGivenDate = '';
    }
  }

  saveState();
  renderParentScreen();
  renderTopbar();
  renderGachaScreen();
  showToast('[시스템] 기록이 삭제되고 포인트가 원복되었습니다.');
}

function deleteRewardLog(timestamp) {
  if (!confirm('이 보상 사용 기록을 삭제하면 포인트가 원복됩니다. 삭제하시겠습니까?')) return;
  const ts = Number(timestamp);
  const idx = (STATE.rewardHistory||[]).findIndex(r => r.timestamp === ts || (r.date+r.name) === timestamp);
  if (idx === -1) return;
  const entry = STATE.rewardHistory[idx];
  // 사용된 포인트 원복 (pts가 음수면 그만큼 복구)
  STATE.profile.points = (STATE.profile.points||0) - (entry.pts||0);
  STATE.rewardHistory.splice(idx, 1);
  if (entry._fid) fbRemoveReward(entry._fid);
  saveState();
  renderParentScreen();
  renderTopbar();
  showToast('[시스템] 보상 기록이 삭제되고 포인트가 원복되었습니다.');
}

// ═══════════════════════════════════════
// GACHA
// ═══════════════════════════════════════
function openGacha() {
  if ((STATE.gachaQueue||0) === 0) return;

  // 7일 풀클리어 당일 첫 번째 오픈 시 위클리 보너스 풀 사용
  const isWeeklyBonus = (STATE.weekCycle.completedDays || []).length === 7
    && !STATE.weekCycle.weeklyBonusUsed;
  const pool = isWeeklyBonus ? GACHA_POOL_WEEKLY : GACHA_POOL_DAILY;
  if (isWeeklyBonus) STATE.weekCycle.weeklyBonusUsed = true;

  const result = drawGacha(pool);
  const tier = result?.tier || 'miss';

  STATE.gachaQueue = Math.max(0, (STATE.gachaQueue||0) - 1);

  let pts = 0;
  let icon = '✨';
  let title = '';
  let msg = '';
  let physicalReward = null;

  if (tier === 'jackpot') {
    physicalReward = drawGachaReward();
    const m = rand(GACHA_MESSAGES.jackpot);
    icon = m.icon; title = m.title; msg = m.msg;
    pts = physicalReward.type === 'points' ? (physicalReward.amount || 0) : 0;
  } else if (tier === 'rare') {
    pts = pool.rare.points;
    const m = rand(GACHA_MESSAGES.rare);
    icon = m.icon; title = m.title; msg = m.msg;
  } else if (tier === 'common') {
    const [min, max] = pool.common.pointsRange;
    pts = Math.round(min + Math.random() * (max - min));
    const m = rand(GACHA_MESSAGES.common);
    icon = m.icon; title = m.title; msg = m.msg;
  } else {
    pts = pool.miss.points;
    const m = rand(GACHA_MESSAGES.miss);
    icon = m.icon; title = m.title; msg = m.msg;
  }

  const prevPts = STATE.profile.totalEarnedPoints || 0;
  STATE.profile.points = (STATE.profile.points||0) + pts;
  STATE.profile.totalEarnedPoints = (STATE.profile.totalEarnedPoints||0) + pts;
  queueLevelUpEvent(prevPts);
  STATE.rewardHistory = STATE.rewardHistory || [];
  const rewardName = physicalReward ? physicalReward.name : `보급품 도착 — ${title}`;
  const rewardIcon = physicalReward ? physicalReward.icon : icon;
  const gachaReward = {icon: rewardIcon, name: rewardName, pts, date: todayLabel(), timestamp: Date.now()};
  STATE.rewardHistory.push(gachaReward);
  fbAddReward(gachaReward);
  saveState();

  const box = document.getElementById('gachaBox');
  box.classList.add('spin');
  setTimeout(() => box.classList.remove('spin'), 600);

  document.getElementById('gachaRevealIcon').textContent = physicalReward ? physicalReward.icon : icon;
  document.getElementById('gachaRevealPts').textContent = pts > 0 ? `+${pts}P` : physicalReward?.name || '';
  document.getElementById('gachaRevealMsg').textContent = physicalReward ? (physicalReward.note || msg) : msg;
  document.getElementById('gachaRevealQuest').innerHTML = `총 포인트: ${COIN_SVG} ${(STATE.profile.points).toLocaleString()}P`;
  document.getElementById('gachaModal').classList.remove('hidden');

  renderGachaScreen();
  renderTopbar();
}
function closeGachaModal() {
  document.getElementById('gachaModal').classList.add('hidden');
}

function claimWeeklyReward() {
  const pts = 500;
  const prevPts = STATE.profile.totalEarnedPoints || 0;
  STATE.profile.points = (STATE.profile.points||0) + pts;
  STATE.profile.totalEarnedPoints = (STATE.profile.totalEarnedPoints||0) + pts;
  queueLevelUpEvent(prevPts);
  STATE.weekCycle.weeklyRewardClaimed = true;
  STATE.weekCycle.weeklyRewardPending = false;
  STATE.gachaQueue = (STATE.gachaQueue||0) + 3;
  STATE.rewardHistory = STATE.rewardHistory||[];
  const weekReward = {icon:'🏆', name:'주간 달성 보상', pts, date:todayLabel(), timestamp: Date.now()};
  STATE.rewardHistory.push(weekReward);
  fbAddReward(weekReward);
  saveState();
  showToast('[시스템] 주간 과업 완수 확인. 특별 보급품 3개 및 기여도 +500P가 지급되었습니다.');
  renderHomeScreen();
  renderTopbar();
}

function purchaseItem(itemId) {
  const item = [...SHOP_ITEMS.daily, ...SHOP_ITEMS.mid, ...SHOP_ITEMS.final].find(i=>i.id===itemId);
  if (!item) return;
  if ((STATE.profile.points||0) < item.cost) { showToast('[시스템] 기여도가 부족합니다.'); return; }
  if (!confirm(`"${item.name}"을(를) ${item.cost.toLocaleString()}P로 교환할까요?`)) return;
  STATE.profile.points -= item.cost;
  STATE.purchasedItems = STATE.purchasedItems||[];
  STATE.purchasedItems.push({itemId, date: today()});
  STATE.rewardHistory = STATE.rewardHistory||[];
  const purchaseReward = {icon:item.icon, name:item.name+' 교환', pts: -item.cost, date:todayLabel(), timestamp: Date.now()};
  STATE.rewardHistory.push(purchaseReward);
  fbAddReward(purchaseReward);
  saveState();
  showToast(`[시스템] "${item.name}" 보급 신청이 완료되었습니다.`);
  renderGachaScreen();
  renderTopbar();
}

// ═══════════════════════════════════════
// RECORD SAVE
// ═══════════════════════════════════════
async function saveRecord() {
  if (saveRecord._busy) return; // 저장 중 재탭으로 인한 중복 제출 방지
  const date = document.getElementById('inDate').value;
  const h = parseFloat(document.getElementById('inHeight').value);
  const w = parseFloat(document.getElementById('inWeight').value);
  const toast = document.getElementById('toast');

  if (!date) { toast.style.color='var(--red)'; toast.textContent='날짜를 입력해주세요'; return; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < '2020-01-01' || date > today()) {
    toast.style.color='var(--red)'; toast.textContent='날짜를 다시 확인해주세요 (미래·과거 연도 불가)'; return;
  }
  if (isNaN(h) && isNaN(w)) { toast.style.color='var(--red)'; toast.textContent='키 또는 몸무게를 입력해주세요'; return; }
  if (!isNaN(h) && (h < 50 || h >= 200)) { toast.style.color='var(--red)'; toast.textContent='키는 50~200cm 사이로 입력해주세요'; return; }
  if (!isNaN(w) && (w < 5 || w >= 100)) { toast.style.color='var(--red)'; toast.textContent='몸무게는 5~100kg 사이로 입력해주세요'; return; }

  saveRecord._busy = true;
  try {
  if (!isNaN(h) && h > 0) {
    STATE.heightHistory = STATE.heightHistory||[];
    STATE.heightHistory = STATE.heightHistory.filter(e=>e.date!==date);
    STATE.heightHistory.push({date, value:h});
    STATE.heightHistory.sort((a,b)=>a.date.localeCompare(b.date));
    fbSetHeight(date, h);
  }
  if (!isNaN(w) && w > 0) {
    STATE.weightHistory = STATE.weightHistory||[];
    STATE.weightHistory = STATE.weightHistory.filter(e=>e.date!==date);
    STATE.weightHistory.push({date, value:w});
    STATE.weightHistory.sort((a,b)=>a.date.localeCompare(b.date));
    fbSetWeight(date, w);
  }

  const weekKey = getWeekKey(date);
  const hasApprovedThisWeek = (STATE.questLog||[]).some(l=>getWeekKey(l.date)===weekKey && l.questId==='__record__');
  const hasPendingThisWeek = (STATE.pendingApprovals||[]).some(p=>p.type==='record' && getWeekKey(p.date)===weekKey);

  if (hasApprovedThisWeek) {
    toast.style.color = 'var(--text2)';
    toast.textContent = '저장 완료! (이번 주 기록 보상은 이미 받았어요)';
  } else if (hasPendingThisWeek) {
    toast.style.color = 'var(--text2)';
    toast.textContent = '저장 완료! (이번 주 기록 보상은 승인 대기 중이에요)';
  } else {
    const bonus = 300;
    const approvalEntry = {
      id: Date.now().toString(),
      type: 'record',
      date,
      height: !isNaN(h) ? h : null,
      weight: !isNaN(w) ? w : null,
      pts: bonus,
      submittedAt: new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}),
    };
    const fid = await fbAddPendingApproval(approvalEntry);
    if (fid) approvalEntry.id = fid;
    STATE.pendingApprovals = STATE.pendingApprovals || [];
    STATE.pendingApprovals.push(approvalEntry);
    toast.style.color = 'var(--green)';
    toast.textContent = `저장 완료! 이번 주 기록 보상(+${bonus}P)이 승인 대기 중이에요 📋`;
  }

  saveState();
  document.getElementById('inHeight').value = '';
  document.getElementById('inWeight').value = '';
  renderReportScreen();
  setTimeout(drawCharts, 50);
  renderTopbar();
  } finally {
    saveRecord._busy = false;
  }
}

function getWeekKey(dateStr) {
  const d = new Date(dateStr);
  const jan1 = new Date(d.getFullYear(),0,1);
  const week = Math.ceil(((d-jan1)/86400000 + jan1.getDay()+1)/7);
  return `${d.getFullYear()}-W${week}`;
}

// ═══════════════════════════════════════
// AVATAR
// ═══════════════════════════════════════
function changeAvatar(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async e => {
    // Firestore 문서(1MB 한도)에 저장되므로 소형으로 압축
    let dataUrl = e.target.result;
    try { dataUrl = await compressImage(dataUrl, 256, 0.75); } catch(_) {}
    STATE.profile.avatar = dataUrl;
    saveState();
    const el = document.getElementById('avatarEl');
    if (el) el.src = dataUrl;
  };
  reader.readAsDataURL(file);
}

// ═══════════════════════════════════════
// EVENT POPUP QUEUE
// ═══════════════════════════════════════
function fillEventVars(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, k) => vars[k] !== undefined ? vars[k] : `{${k}}`);
}

function saveEventToMailbox(title, msg) {
  if (!STATE.mailbox) STATE.mailbox = [];
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 7);
  STATE.mailbox = STATE.mailbox.filter(m => new Date(m.date) >= cutoff);
  const alreadyExists = STATE.mailbox.some(m => m.title === title && m.date === today());
  if (alreadyExists) return;
  STATE.mailbox.unshift({
    id: Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    title, msg,
    date: today(),
    timestamp: Date.now(),
    read: false,
  });
  saveState();
  renderMailboxBadge();
}

function pushEvent(type, vars = {}) {
  if (type === 'subLevelUp') {
    showToast(`⬆️ Lv.${vars.nextLv} 달성! 계속 정진하십시오.`);
    return;
  }
  if (type === 'tierUp') {
    const def = TIER_LEVELUP_MESSAGES[`tier${vars.tier}`];
    if (!def) return;
    const title = fillEventVars(def.title, vars);
    const msg   = fillEventVars(def.msg, vars);
    // 일반 레벨업보다 우선순위 높게: 큐 맨 앞에 삽입
    eventQueue.unshift({ title, msg, tierUp: true });
    if (!eventShowing) showNextEvent();
    saveEventToMailbox(title, msg);
    return;
  }
  const def = EVENT_MESSAGES[type];
  if (!def) return;
  const title = fillEventVars(def.title, vars);
  const msg   = fillEventVars(def.msg, vars);
  eventQueue.push({ title, msg });
  if (!eventShowing) showNextEvent();
  saveEventToMailbox(title, msg);
}

function showNextEvent() {
  if (eventQueue.length === 0) { eventShowing = false; return; }
  eventShowing = true;
  const ev = eventQueue.shift();
  if (ev.tierUp) { showTierUpModal(ev); return; }
  const iconMatch = ev.title.match(/^(\p{Emoji}[️]?)\s*/u);
  document.getElementById('eventModalIcon').textContent = iconMatch ? iconMatch[1] : '🎯';
  document.getElementById('eventModalTitle').textContent = ev.title.replace(/^(\p{Emoji}[️]?)\s*/u, '');
  document.getElementById('eventModalMsg').textContent = ev.msg;
  document.getElementById('eventModal').classList.remove('hidden');
}

function closeEventModal() {
  document.getElementById('eventModal').classList.add('hidden');
  showNextEvent();
}

function showTierUpModal(ev) {
  const iconMatch = ev.title.match(/^(\p{Emoji}[️]?)\s*/u);
  document.getElementById('tierUpIcon').textContent = iconMatch ? iconMatch[1] : '🎉';
  document.getElementById('tierUpTitle').textContent = ev.title.replace(/^(\p{Emoji}[️]?)\s*/u, '');
  document.getElementById('tierUpMsg').textContent = ev.msg;
  spawnTierConfetti();
  const modal = document.getElementById('tierUpModal');
  modal.classList.remove('hidden');
  modal.classList.add('shake');
  setTimeout(() => modal.classList.remove('shake'), 250);
}

function closeTierUpModal() {
  document.getElementById('tierUpModal').classList.add('hidden');
  document.getElementById('tierUpConfetti').innerHTML = '';
  showNextEvent();
}

function spawnTierConfetti() {
  const wrap = document.getElementById('tierUpConfetti');
  wrap.innerHTML = '';
  const colors = ['#f6c945', '#fff7d6', '#ffe79a', '#ffffff'];
  const N = 60;
  for (let i = 0; i < N; i++) {
    const p = document.createElement('div');
    p.className = 'confetti-piece';
    p.style.left = Math.random() * 100 + '%';
    p.style.background = colors[Math.floor(Math.random() * colors.length)];
    p.style.animationDelay = (Math.random() * 0.4) + 's';
    p.style.animationDuration = (1.6 + Math.random() * 1.2) + 's';
    p.style.setProperty('--drift', (Math.random() * 80 - 40) + 'px');
    wrap.appendChild(p);
  }
}

// ═══════════════════════════════════════
// MAILBOX
// ═══════════════════════════════════════
function renderMailboxBadge() {
  const unread = (STATE.mailbox || []).filter(m => !m.read).length;
  let badge = document.getElementById('mailboxBadge');
  if (!badge) {
    const wrap = document.getElementById('mailboxWrap');
    if (!wrap) return;
    badge = document.createElement('span');
    badge.id = 'mailboxBadge';
    badge.className = 'mailbox-badge';
    wrap.appendChild(badge);
  }
  badge.classList.toggle('hidden', unread === 0);
}

function openMailbox() {
  document.getElementById('mailboxModal').classList.remove('hidden');
  showMailboxList();
}

function closeMailboxModal() {
  document.getElementById('mailboxModal').classList.add('hidden');
}

function showMailboxList() {
  document.getElementById('mailboxListView').classList.remove('hidden');
  document.getElementById('mailboxDetailView').classList.add('hidden');

  const list = document.getElementById('mailboxList');
  const items = (STATE.mailbox || []).slice(0, 7);

  if (items.length === 0) {
    list.innerHTML = '<div class="mailbox-empty">수신된 메시지가 없습니다</div>';
    return;
  }

  list.innerHTML = items.map(m => {
    const iconMatch = m.title.match(/^(\p{Emoji}[️]?)\s*/u);
    const icon  = iconMatch ? iconMatch[1] : '📋';
    const label = m.title.replace(/^(\p{Emoji}[️]?)\s*/u, '');
    return `
      <div class="mailbox-item" onclick="openMailboxItem('${m.id}')">
        <div class="mailbox-item-icon">${icon}</div>
        <div class="mailbox-item-body">
          <div class="mailbox-item-title" style="color:${m.read ? 'var(--text3)' : 'var(--text1)'}">${label}</div>
          <div class="mailbox-item-date">${m.date}</div>
        </div>
        <span class="mailbox-item-status ${m.read ? 'read' : 'unread'}">${m.read ? '읽음' : '안읽음'}</span>
      </div>`;
  }).join('');
}

function openMailboxItem(id) {
  const item = (STATE.mailbox || []).find(m => m.id === id);
  if (!item) return;

  // 읽음 처리
  if (!item.read) {
    item.read = true;
    saveState();
    renderMailboxBadge();
  }

  const iconMatch = item.title.match(/^(\p{Emoji}[️]?)\s*/u);
  const icon  = iconMatch ? iconMatch[1] : '📋';
  const label = item.title.replace(/^(\p{Emoji}[️]?)\s*/u, '');

  document.getElementById('mailboxDetailTitle').textContent = icon + ' ' + label;
  document.getElementById('mailboxDetailMsg').textContent   = item.msg;
  document.getElementById('mailboxDetailDate').textContent  = item.date + ' 수신';

  document.getElementById('mailboxListView').classList.add('hidden');
  document.getElementById('mailboxDetailView').classList.remove('hidden');
}

// ═══════════════════════════════════════
// TOAST
// ═══════════════════════════════════════
let toastTimer = null;
function showToast(msg) {
  const t = document.getElementById('toastPopup');
  t.textContent = msg;
  t.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
}

function showCoinInfo() {
  const earned = (STATE.profile.totalEarnedPoints||0).toLocaleString();
  const remain = (STATE.profile.points||0).toLocaleString();
  showToast(`누적 ${earned}P · 잔여 ${remain}P`);
}


// 모바일 :active 대체 — iOS Safari는 touchstart 없이 :active 미작동
document.addEventListener('touchstart', function(e) {
  const btn = e.target.closest('.pin-key, .quest-card');
  if (!btn) return;
  btn.classList.add('pressed');
  const end = () => { btn.classList.remove('pressed'); btn.removeEventListener('touchend', end); btn.removeEventListener('touchcancel', end); };
  btn.addEventListener('touchend', end);
  btn.addEventListener('touchcancel', end);
}, { passive: true });

// ── START ──
init();
