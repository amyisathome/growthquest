// ==========================================
// data.js — 키성장 퀘스트 앱 콘텐츠 데이터
// 세계관: 왕립 성장 관리 길드 × 예언 속의 용사 (v2)
// ==========================================

// ---------- 이미지 경로 ----------
const IMAGES = {
  avatar: 'images/avatar.png',
};

// 퀘스트 아이콘 이미지 경로 매핑 (없는 항목은 이모지 폴백)
const QUEST_ICON_IMAGES = {
  w1: 'images/quest_icon_w1.png',
  w2: 'images/quest_icon_w2.png',
  w4: 'images/quest_icon_w4.png',
  c1: 'images/quest_icon_c1.png',
  c2: 'images/quest_icon_c2.png',
  c3: 'images/quest_icon_c3.png',
  c4: 'images/quest_icon_c4.png',
  c5: 'images/quest_icon_c5.png',
  c6: 'images/quest_icon_c6.png',
  c7: 'images/quest_icon_c7.png',
  c8: 'images/quest_icon_c8.png',
  c9: 'images/quest_icon_c9.png',
  c10: 'images/quest_icon_c10.png',
  e1: 'images/quest_icon_e1.png',
  e2: 'images/quest_icon_e2.png',
  e3: 'images/quest_icon_e3.png',
  e4: 'images/quest_icon_e4.png',
  e5: 'images/quest_icon_e5.png',
  r1: 'images/quest_icon_r1.png',
  r2: 'images/quest_icon_r2.png',
  r3: 'images/quest_icon_r3.png',
};

// 이미지가 있으면 <img>, 없으면 이모지 텍스트 반환
function questIconHtml(q) {
  const src = QUEST_ICON_IMAGES[q.id];
  if (src) return `<img src="${src}" alt="${q.name}" style="width:90%;height:90%;object-fit:contain;">`;
  return q.icon;
}

// 티어 배지 이미지 헬퍼 (lv 1~30 → tier 1~6)
function tierBadgeHtml(lvInfo, size = '20px') {
  const tier = Math.ceil(lvInfo.lv / 5);
  const src = `images/badge_tier_${tier}.png`;
  return `<img src="${src}" alt="${lvInfo.title}" style="width:${size};height:${size};object-fit:contain;vertical-align:middle;">`;
}

const QUEST_POOL = [
  // warmup
  {id:'w1',cat:'warmup',name:'마나 회복 의식 — 취침 9시간',icon:'🌙',stars:1,desc:'【정기 의식】 마나 회복의 제단(침대) 9시간 주둔\n\n용사의 봉인은 잠든 사이 가장 빠르게 풀린다는 것이 왕립 연구소의 공식 관측 결과입니다. 제단에 누워 눈을 감기만 하면 완수되는, 왕국에서 가장 평화로운 의뢰입니다.',pts:100},
  {id:'w2',cat:'warmup',name:'용의 정수 주입 의식',icon:'✨',stars:1,desc:'【고위 의식】 용의 정수 주입\n\n매일 밤 치러지는 왕국 최고 등급의 의식입니다. 이 의식을 견딜 수 있는 자는 왕국에서 용사님뿐이라고 기록되어 있습니다. 오늘도 의연하게 완수하십시오.',pts:100},
  {id:'w4', cat:'warmup', name:'수련 — 전신 이완술 10분', icon:'🤸', stars:1,
   desc:'【수련】 전신 이완술 10분\n\n굳은 몸으로는 성장의 기운이 흐르지 못합니다. 관절과 척추의 기맥을 10분간 열어 봉인 해제에 대비하십시오. 고대의 용사들도 아침마다 했다고 전해집니다. 아마도요.',
   pts:100},
  // core nutrition
  {id:'c1',cat:'core',name:'암브로시아 1잔 마시기',icon:'🥛',stars:2,desc:'【의뢰】 암브로시아 1잔 복용\n\n신들이 마시던 성수로, 뼈에 축복을 내리는 효능이 왕립 연구소에서 확인되었습니다. 인간계에서는 ‘우유’라는 이름으로 봉인되어 냉기의 던전(냉장고) 최상층에 보관 중입니다.',pts:200},
  {id:'c2',cat:'core',name:'황금 마나석(계란노른자) 토벌',icon:'🍳',stars:2,desc:'【의뢰】 황금 마나석 섭취\n\n태양의 정수가 응축된 광물이 토벌 필드(식탁)에 출현했습니다. 숟가락이라는 성스러운 무기의 사용이 허가되어 있습니다. 한입 베어무는 것만으로도 토벌 성공으로 인정됩니다.',pts:200},
  {id:'c3',cat:'core',name:'달의 파편(치즈) 한 조각',icon:'🧀',stars:2,desc:'【의뢰】 응축된 달의 파편 섭취\n\n암브로시아가 오랜 세월 굳어 만들어진 상위 광물입니다. 작은 조각이지만 아연의 기운이 짙게 응축되어 있습니다. 한 조각이면 충분합니다.',pts:200},
  {id:'c4',cat:'core',name:'백옥 결정(두부) 섭취',icon:'🫘',stars:2,desc:'【의뢰】 백옥 결정 토벌\n\n부드러워 보이지만 단백의 기운이 응축된 결정체입니다. 방심은 금물입니다. 젓가락 조작이 어려울 경우 숟가락 사용이 허가되어 있습니다.',pts:200},
  {id:'c5',cat:'core',name:'붉은 대륙의 살점(소고기)',icon:'🥩',stars:3,desc:'【희귀 드랍】 붉은 대륙의 살점 섭취\n\n철과 아연의 기운이 집약된 최상급 전투 식량입니다. 봉인 해제에 직결되는 귀한 보급품으로, 등장 빈도가 낮으니 출현 시 놓치지 마십시오.',pts:280},
  {id:'c6',cat:'core',name:'고대 나무의 정수(견과류) 한 줌',icon:'🥜',stars:2,desc:'【의뢰】 고대 나무의 정수 섭취\n\n딱딱한 외피 속에 아연의 기운이 봉인되어 있습니다. 크기가 작다고 얕보면 안 됩니다. 고대 나무는 자존심이 셉니다.',pts:200},
  {id:'c7',cat:'core',name:'새싹 정령의 수프(콩나물국)',icon:'🥣',stars:2,desc:'【의뢰】 새싹 정령의 수프 복용\n\n장내 대륙의 길을 정비해 영양의 기운이 잘 흐르도록 돕는 수프입니다. 성장의 기운도 길이 닦여야 목적지에 도달합니다. 국물까지 완수하면 더욱 좋습니다.',pts:200},
  {id:'c8', cat:'core', name:'은빛 심해 결정(멸치)', icon:'🐟', stars:2,
   desc:'【의뢰】 은빛 심해 결정 섭취\n\n심해에서 건져 올린 초소형 칼슘 결정체로, 뼈를 갑옷처럼 단단하게 만듭니다. 작지만 왕국 대장장이들이 공인한 광물입니다.',
   pts:200},
  {id:'c9', cat:'core', name:'화염 발효초(김치) 한 접시', icon:'🥬', stars:2,
   desc:'【의뢰】 화염 발효초 섭취\n\n오랜 발효로 비타민K의 기운이 응축된 붉은 약초입니다. 매콤한 화염 속성은 원래 사양의 일부이니 놀라지 마십시오.',
   pts:200},
  {id:'c10', cat:'core', name:'초원의 약초(나물) 한 접시', icon:'🥗', stars:2,
   desc:'【의뢰】 초원의 약초 모둠 섭취\n\n여러 미네랄의 기운이 한 접시에 채집된 복합 약초입니다. 종류는 매일 달라질 수 있으나 의뢰의 본질은 동일합니다 — 한 접시 완수.',
   pts:200},
  // exercise (weekend)
  {id:'e1',cat:'exercise',name:'물의 신전 정화 — 수영 30분',icon:'🏊',stars:3,desc:'【의뢰】 물의 신전 정화 의식 (30분)\n\n물의 신전(수영장)에 정체된 기운이 감지되었습니다. 용사님의 팔다리 휘젓기 검법으로 정화가 가능합니다. 30분간 신전을 누비십시오.',pts:300,weekend:true},
  {id:'e2',cat:'exercise',name:'바깥 대륙 순찰 — 산책·달리기',icon:'🏃',stars:2,desc:'【의뢰】 대륙 순찰\n\n대지를 딛는 걸음마다 골격에 성장의 진동이 전달됩니다. 지정 구역을 순찰하고 무사 귀환하십시오. 참고로 역대 순찰 생존율은 100%입니다.',pts:250,weekend:true},
  {id:'e3',cat:'exercise',name:'대마법사와의 결투 — 배드민턴',icon:'🏸',stars:4,desc:'【결투 신청】 대마법사(어머님)가 결투를 신청했습니다\n\n종목은 배드민턴. 대마법사는 오늘도 자신만만합니다. 셔틀콕이라는 이름의 마법탄을 받아쳐 코를 납작하게 해주십시오. 승리 시 추가 골드가 지급됩니다.',pts:400,weekend:true},
  {id:'e4', cat:'exercise', name:'수련 — 도약술 100회', icon:'🪢', stars:3,
   desc:'【수련】 도약술 100회\n\n대지를 박차고 오를 때의 충격이 성장판이라는 고대 기관을 깨웁니다. 100회의 도약으로 봉인에 진동을 가하십시오.',
   pts:280, weekend:true},
  {id:'e5', cat:'exercise', name:'태양의 축복 받기 — 오전 산책', icon:'🌳', stars:2,
   desc:'【의뢰】 태양의 축복 수집\n\n비타민D라는 축복은 오전의 태양 아래서만 내려집니다. 바깥 대륙(공원)으로 나가 축복을 수집해 오십시오. 그늘에만 숨어 있으면 효과가 없습니다.',
   pts:250, weekend:true},
  // rare
  {id:'r1',cat:'rare',name:'지혜의 탑 — 고대 마법서 해독 10분',icon:'📖',stars:5,desc:'【S급 의뢰】 고대 마법서 해독 (지혜의 탑, 10분)\n\n역대 용사 중 이 의뢰를 완수한 자는 극소수. 탑의 수문장(사서)에게 정체를 들키지 않도록 조용히 수행하십시오. 완수자에게만 최상급 보상이 수여됩니다.',pts:700},
  {id:'r2',cat:'rare',name:'물의 신전 대원정',icon:'🌊',stars:4,desc:'【S급 의뢰】 바깥 대륙 원정 — 물의 신전 편\n\n장거리 원정 의뢰가 발령되었습니다. 신전 전역을 누비며 전신의 기운을 극한까지 끌어올리십시오. 참고로 역대 원정 생존율은 100%입니다. 안심하십시오.',pts:600},
  {id:'r3',cat:'rare',name:'얼음 대륙 대원정',icon:'⛸️',stars:5,desc:'【S급 의뢰】 바깥 대륙 원정 — 얼음 대륙 편\n\n최고 난이도의 원정입니다. 미끄러운 빙판 위에서 균형의 오의를 터득하십시오. 넘어짐은 실패가 아니라 빙판의 인사법입니다.',pts:700},
];

// ==========================================
// 격려형 메시지 (배경 텍스트, 비강제 노출)
// streak(연속일) 구간에 따라 다른 풀에서 선택
// ==========================================

// 구간 A. 도입기 (streak 0~2일)
const STORY_POOL_INTRO = [
  {icon:'📜', title:'오늘의 의뢰 게시판', tone:'정보형',
   msg:'금일 의뢰가 게시판에 정상 게시되었습니다.\n수락 순서는 용사님의 자유입니다.\n길드는 강요하지 않습니다.\n다만 완수 소식을 기다릴 뿐입니다.'},
  {icon:'🆕', title:'용사 등록 완료', tone:'동기부여형',
   msg:'예언 속의 용사가 마침내 길드에 등록되었습니다.\n모든 전설의 1페이지는 이렇게 평범하게 시작됩니다.\n오늘의 의뢰가 바로 그 1페이지입니다.'},
  {icon:'🔮', title:'왕립 연구소 첫 관측', tone:'정보형',
   msg:'용사님의 활동이 관측 수정구에 기록되기 시작했습니다.\n아직 데이터가 부족해 연구원들이 수정구만 들여다보고 있습니다.\n오늘의 기록을 기대하겠습니다.'},
  {icon:'☕', title:'길드 휴게실 소문', tone:'유머형',
   msg:'"이번 용사님은 어떤 분일까?" — 길드 직원 3명이 수군거리는 중입니다.\n직접 증명해 보이면 될 일입니다.\n오늘의 의뢰, 가볍게 시작해봅시다.'},
  {icon:'🗝️', title:'첫 관문', tone:'동기부여형',
   msg:'모든 전설의 용사에게도 첫 의뢰가 있었습니다.\n등급도 칭호도 없는 지금이 가장 가능성으로 가득한 시기입니다.\n오늘의 의뢰가 그 첫 관문입니다.'},
];

// 구간 B. 유지기 (streak 3~6일)
const STORY_POOL_SUSTAIN = [
  {icon:'🏰', title:'장로회 전언', tone:'동기부여형',
   msg:'꾸준히 의뢰를 완수하는 용사만이 봉인의 정점에 도달합니다.\n장로회(구성원 1명)가 용사님의 행보를 흐뭇하게 지켜보고 있습니다.\n오늘도 평소처럼만 하시면 됩니다.'},
  {icon:'📊', title:'봉인 해제 경과 보고', tone:'정보형',
   msg:'의뢰 완수 기록이 봉인 해제 수치에 정상 반영 중입니다.\n모든 전설의 용사도 처음엔 이름 없는 견습이었습니다.\n오늘의 의뢰가 내일의 등급을 결정합니다.'},
  {icon:'⚗️', title:'왕립 연구소 조언', tone:'정보형',
   msg:'성장의 봉인은 세 가지 열쇠로 풀립니다.\n영양의 열쇠, 수련의 열쇠, 마나 회복의 열쇠 —\n세 열쇠를 고르게 모으는 용사가 가장 빠릅니다.'},
  {icon:'⛰️', title:'고비의 언덕', tone:'동기부여형',
   msg:'전설에 따르면, 많은 용사가 이 구간에서 여관에 눌러앉았다고 합니다.\n첫 긴장이 풀리고 권태의 마물이 슬쩍 찾아오는 시기입니다.\n이 언덕만 넘으면 풍경이 달라집니다.'},
  {icon:'🗣️', title:'길드 휴게실 소문', tone:'유머형',
   msg:'"이번 용사님, 진짜인 것 같은데?" — 길드 직원 3명의 최근 화제입니다.\n소문이 공식 기록이 되는 건 한 끗 차이입니다.\n오늘도 증명해봅시다.'},
];

// 구간 C. 정예기 (streak 7일+)
const STORY_POOL_ELITE = [
  {icon:'👑', title:'왕국 연대기 등재', tone:'동기부여형',
   msg:'용사님의 이름이 왕국 연대기에 오르기 시작했습니다.\n아무나 오를 수 있는 페이지가 아닙니다.\n오늘도 연대기에 한 줄을 추가하십시오.'},
  {icon:'📈', title:'봉인 해제 누적 보고', tone:'정보형',
   msg:'완수 기록이 꾸준히 누적되고 있습니다.\n겉으로 변화가 보이지 않는 날에도\n봉인은 안쪽에서부터 조용히 풀리고 있습니다.\n왕립 연구소가 보증합니다.'},
  {icon:'🔔', title:'길드의 아침 종소리', tone:'정보형',
   msg:'길드의 아침 종이 울렸습니다.\n의뢰를 완수한 하루하루가 쌓여 훗날의 신장을 만듭니다.\n오늘의 게시판이 갱신되었습니다.'},
  {icon:'🛡️', title:'전설의 무게', tone:'동기부여형',
   msg:'전설이란, 평범한 하루의 완수가 쌓인 것의 다른 이름입니다.\n용사님은 이미 그 길 위에 있습니다.\n오늘도 늘 하던 대로.'},
  {icon:'😎', title:'길드 휴게실 소문', tone:'유머형',
   msg:'"이제 저분 없으면 길드 운영이 안 돼." — 직원 3명의 공통 의견입니다.\n용사님은 이미 길드의 자랑입니다.\n오늘도 전설의 하루를 시작합니다.'},
];

const STORY_POOL = {
  intro:   STORY_POOL_INTRO,    // streak 0~2일
  sustain: STORY_POOL_SUSTAIN,  // streak 3~6일
  elite:   STORY_POOL_ELITE,    // streak 7일+
};

// 세계관/문구 개편 시 값을 올려 캐시된 todayStory를 강제 무효화 (날짜만으로는 콘텐츠 변경을 감지 못함)
const STORY_POOL_VERSION = 2;

// streak에 맞는 구간에서 랜덤으로 격려 메시지 1개 선택
function getStoryByStreak(streak) {
  if (streak <= 2) return STORY_POOL.intro[Math.floor(Math.random() * STORY_POOL.intro.length)];
  if (streak <= 6) return STORY_POOL.sustain[Math.floor(Math.random() * STORY_POOL.sustain.length)];
  return STORY_POOL.elite[Math.floor(Math.random() * STORY_POOL.elite.length)];
}

// ==========================================
// 성과형 메시지 (즉각 팝업, 인터럽트)
// levelUp / reportSubmitted / dailyAllClear / rareQuestClear
// 동시 발생 시 순차 팝업(큐)으로 처리
// ==========================================
const EVENT_MESSAGES = {

  // ① 계급(타이틀) 진급 시 — {nextLevelTitle} (타이틀이 바뀔 때만, 즉각 팝업)
  "levelUp": {
    "title": "🎉 등급 승격 선포!",
    "msg": "수많은 의뢰 완수를 통해 봉인 해제의 진전이 증명되었습니다.\n왕국은 이 시간부로 [{nextLevelTitle}] 승격을 선포합니다!\n새 장비와 칭호가 하사되었으니 확인하십시오."
  },

  // ①-2 같은 타이틀 내 레벨 상승 — {nextLv} (팝업이 아닌 경량 토스트/배지 알림용, 타이틀 불변)
  "subLevelUp": {
    "title": "⬆️ Lv.{nextLv}",
    "msg": "봉인 해제 수치가 상승했습니다. 다음 승격까지 계속 정진하십시오."
  },

  // ② 키/몸무게 리포트 입력 시 — {points}
  "reportSubmitted": {
    "title": "📏 봉인 해제 관측 완료",
    "msg": "현재 신장·체중 데이터가 왕립 연구소의 관측 수정구에 정상 기록되었습니다.\n정밀 관측 협조 포상으로 [{points} XP]가 즉시 지급되었습니다.\n기록의 축적은 봉인 해제의 지름길입니다."
  },

  // ③ 오늘의 필수 퀘스트 올 클리어 시 (변수 없음, 가챠 준비 알림 포함)
  "dailyAllClear": {
    "title": "🔥 금일 의뢰 전량 완수!",
    "msg": "훌륭합니다! 오늘 게시된 모든 의뢰를 완벽하게 완수하셨습니다.\n길드 직원 3명이 기립 박수를 보내는 중입니다.\n🎁 운명의 여신이 전리품 상자를 준비했습니다. 확인해보십시오!\n오늘 밤은 마나 회복의 제단에서 편히 쉬십시오. 내일 게시판에서 뵙겠습니다!"
  },

  // ④-0 rare 퀘스트 출현 시 — {questName}
  "rareQuestAppear": {
    "title": "🚨 S급 의뢰 발생!",
    "msg": "최상위 등급의 희귀 의뢰 [{questName}]이(가) 게시판에 나붙었습니다.\n이런 의뢰는 게시판에 오래 붙어 있지 않습니다.\n수락은 자유입니다. 길드는 강요하지 않습니다.\n다만 몹시 기대하고 있을 뿐입니다."
  },

  // ④ rare 등급 퀘스트 클리어 시 (매회 동일 노출) — {questName}, {points}, {stars}
  "rareQuestClear": {
    "title": "⭐ S급 의뢰 완수 보고",
    "msg": "[{questName}] 의뢰가 성공적으로 완수되었습니다.\n난이도 {stars}성급 의뢰를 완수한 자에게만 주어지는 특별 포상으로\n[{points} XP]가 즉시 지급되었습니다.\n이 업적, 길드 연대기에 기록해 두겠습니다."
  },

  // ⑤-0 주간 신체 기록 미입력 알림 (주 1회)
  "bodyRecordReminder": {
    "title": "📏 봉인 해제 관측 요청",
    "msg": "이번 주 신장·체중 관측 기록이 아직 수정구에 도착하지 않았습니다.\n왕립 연구소 연구원들이 수정구 앞에서 대기 중입니다.\n\n리포트 탭으로 이동하여 키·몸무게를 입력해 주십시오.\n관측 협조 포상 [300P]가 즉시 지급됩니다."
  },

  // ⑤ 주간 칭호(닉네임) 변경 시 — {nickname} (이전 주와 칭호가 달라졌을 때만 노출)
  "newNickname": {
    "title": "🏅 신규 칭호 수여!",
    "msg": "지난 한 주간의 활약 기록을 분석한 결과,\n장로회가 새로운 칭호 [{nickname}]을(를) 만장일치(1표)로 승인했습니다.\n이번 주에도 칭호에 걸맞은 활약을 기대합니다!"
  }

};

// 티어 전환(타이틀 변경) 시 풀스크린 모달에 쓰이는 전용 메시지 — {nextLevelTitle}, {nextLevelRank}
const TIER_LEVELUP_MESSAGES = {
  tier1: {
    title: "🎉 승격 선포!",
    msg: "길드 접수원의 1차 심사를 통과했습니다.\n이 시간부로 [{nextLevelTitle}({nextLevelRank})] 승격을 선포합니다!\n새 보급품을 수령하십시오.\n\n왕국의 축복이 함께하기를!"
  },
  tier2: {
    title: "🎉 승격 선포!",
    msg: "꾸준한 의뢰 완수 능력이 입증되었습니다.\n이 시간부로 [{nextLevelTitle}({nextLevelRank})] 승격을 선포합니다!\n상위 의뢰 열람 권한이 확대 부여됩니다.\n\n왕국의 축복이 함께하기를!"
  },
  tier3: {
    title: "🎉 특별 승격 선포!",
    msg: "장로회가 용사님의 기록을 직접 검토했습니다.\n이 시간부로 [{nextLevelTitle}({nextLevelRank})] 승격을 선포합니다!\n상급 용사 전용 장비 및 칭호 사용 권한이 발효됩니다.\n\n왕국의 축복이 함께하기를!"
  },
  tier4: {
    title: "🎉 왕실 직속 승격!",
    msg: "용사님의 전적이 왕국 연대기에 정식 등재되었습니다.\n이 시간부로 [{nextLevelTitle}({nextLevelRank})] 승격을 선포합니다!\n후대 용사들에게 모범 사례로 전해질 것입니다.\n\n왕국의 축복이 함께하기를!"
  },
  tier5: {
    title: "🎉 대륙 회의 승인 승격!",
    msg: "대륙 용사 회의가 용사님의 기록을 전체 회의에서 검토했습니다.\n이 시간부로 [{nextLevelTitle}({nextLevelRank})] 승격을 선포합니다!\n대륙 전역에 축포가 올랐습니다.\n\n왕국의 축복이 함께하기를!"
  },
  tier6: {
    title: "🎉 전설 등극!",
    msg: "왕국과 대륙이 만장일치로 용사님을 인정했습니다.\n이 시간부로 [{nextLevelTitle}({nextLevelRank})] 등극을 선포합니다!\n용사님의 이름은 연대기에 영구히 기록됩니다.\n\n왕국의 축복이 함께하기를!"
  }
};

const SHOP_ITEMS = {
  daily: [ // 즉시소비형 — 자주, 소액으로 구매
    {id:'s1', icon:'🎮', name:'이계 원정 허가증 — 게임 1시간', cost:1500, desc:'오늘 하루 게임 1시간 추가'},
    {id:'s2', icon:'📺', name:'수정구 시청권 — TV 1시간', cost:1000, desc:'오늘 하루 TV 시청 1시간 추가'},
    {id:'s5', icon:'🤸', name:'대마법사 동행권 — 1시간', cost:1000, desc:'엄마와 함께 1시간 놀기 찬스'},
  ],
  mid: [ // 중기목표형 — 모아서 구매
    {id:'s3', icon:'💸', name:'이계 화폐 환전 — 현질 5,000원', cost:10000, desc:'한 달 최대 30,000원'},
  ],
  final: [ // 최종목표형 — 장기 목표
    {id:'s4', icon:'🐹', name:'전설의 동반 짐승 — 햄스터 영접', cost:50000, desc:'🏆 최종 목표 보상! 함께 키우자!'},
  ],
};

// Level thresholds (by accumulated points)
// 타이틀 6개 × 레벨 5단계 = 총 30레벨. 같은 타이틀 안에서도 레벨이 오르며,
// 구간 폭이 뒤로 갈수록 넓어지는 곡선(초반엔 자주 레벨업, 후반엔 꾸준함 요구)
const LEVEL_TABLE = [
  // 견습 용사 (1~5)
  {lv:1,  minPts:0,      maxPts:999,    title:'견습 용사', emoji:'🌱'},
  {lv:2,  minPts:1000,   maxPts:2499,   title:'견습 용사', emoji:'🌱'},
  {lv:3,  minPts:2500,   maxPts:4499,   title:'견습 용사', emoji:'🌱'},
  {lv:4,  minPts:4500,   maxPts:6999,   title:'견습 용사', emoji:'🌱'},
  {lv:5,  minPts:7000,   maxPts:9999,   title:'견습 용사', emoji:'🌱'},
  // 수련 용사 (6~10)
  {lv:6,  minPts:10000,  maxPts:13499,  title:'수련 용사',   emoji:'🌿'},
  {lv:7,  minPts:13500,  maxPts:17499,  title:'수련 용사',   emoji:'🌿'},
  {lv:8,  minPts:17500,  maxPts:21999,  title:'수련 용사',   emoji:'🌿'},
  {lv:9,  minPts:22000,  maxPts:26999,  title:'수련 용사',   emoji:'🌿'},
  {lv:10, minPts:27000,  maxPts:32499,  title:'수련 용사',   emoji:'🌿'},
  // 정식 용사 (11~15)
  {lv:11, minPts:32500,  maxPts:38499,  title:'정식 용사',   emoji:'⚡'},
  {lv:12, minPts:38500,  maxPts:44999,  title:'정식 용사',   emoji:'⚡'},
  {lv:13, minPts:45000,  maxPts:51999,  title:'정식 용사',   emoji:'⚡'},
  {lv:14, minPts:52000,  maxPts:59499,  title:'정식 용사',   emoji:'⚡'},
  {lv:15, minPts:59500,  maxPts:67499,  title:'정식 용사',   emoji:'⚡'},
  // 왕국 공인 용사 (16~20)
  {lv:16, minPts:67500,  maxPts:75999,  title:'왕국 공인 용사',   emoji:'🌙'},
  {lv:17, minPts:76000,  maxPts:84999,  title:'왕국 공인 용사',   emoji:'🌙'},
  {lv:18, minPts:85000,  maxPts:94499,  title:'왕국 공인 용사',   emoji:'🌙'},
  {lv:19, minPts:94500,  maxPts:104499, title:'왕국 공인 용사',   emoji:'🌙'},
  {lv:20, minPts:104500, maxPts:114999, title:'왕국 공인 용사',   emoji:'🌙'},
  // 대륙급 용사 (21~25)
  {lv:21, minPts:115000, maxPts:125999, title:'대륙급 용사',   emoji:'🌟'},
  {lv:22, minPts:126000, maxPts:137499, title:'대륙급 용사',   emoji:'🌟'},
  {lv:23, minPts:137500, maxPts:149499, title:'대륙급 용사',   emoji:'🌟'},
  {lv:24, minPts:149500, maxPts:161999, title:'대륙급 용사',   emoji:'🌟'},
  {lv:25, minPts:162000, maxPts:174999, title:'대륙급 용사',   emoji:'🌟'},
  // 전설의 용사 (26~30, 마지막 구간은 상한 없음)
  {lv:26, minPts:175000, maxPts:188499, title:'전설의 용사', emoji:'👑'},
  {lv:27, minPts:188500, maxPts:202499, title:'전설의 용사', emoji:'👑'},
  {lv:28, minPts:202500, maxPts:216999, title:'전설의 용사', emoji:'👑'},
  {lv:29, minPts:217000, maxPts:231999, title:'전설의 용사', emoji:'👑'},
  {lv:30, minPts:232000, maxPts:Infinity, title:'전설의 용사', emoji:'👑'},
];
function getLevelByPts(pts) {
  for (let i = LEVEL_TABLE.length-1; i >= 0; i--) {
    if (pts >= LEVEL_TABLE[i].minPts) return LEVEL_TABLE[i];
  }
  return LEVEL_TABLE[0];
}
function getXpProgress(pts) {
  const lv = getLevelByPts(pts);
  const next = LEVEL_TABLE.find(l => l.lv === lv.lv + 1);
  if (!next) return {pct:100, current:pts, needed:0, nextLv:null};
  const inLevel = pts - lv.minPts;
  const needed = next.minPts - lv.minPts;
  return {pct: Math.round(inLevel/needed*100), current:inLevel, needed, nextLv:next};
}

// 레벨업 발생 시 어떤 이벤트를 띄울지 판별
// - 타이틀이 바뀌는 5단계 경계(티어 전환)면 'tierUp' (풀스크린 팝업, {nextLevelTitle},{nextLevelRank},tier)
// - 같은 타이틀 안에서 레벨만 오르면 'subLevelUp' (경량 알림, {nextLv})
function getLevelUpEventType(prevPts, newPts) {
  const prevLv = getLevelByPts(prevPts);
  const newLv = getLevelByPts(newPts);
  if (newLv.lv === prevLv.lv) return null; // 레벨업 없음
  if (newLv.title !== prevLv.title) {
    return { type: 'tierUp', nextLevelTitle: newLv.title, nextLevelRank: `Lv.${newLv.lv}`, tier: Math.ceil(newLv.lv / 5) };
  }
  return { type: 'subLevelUp', nextLv: newLv.lv };
}

// 주간 카테고리 집계 기반 닉네임 (옵션 B)
// 카테고리당 3개 후보 — 같은 카테고리가 1위여도 매주 다른 표현이 나올 수 있도록
const NICK_PATTERNS = {
  warmup:   ['마나 회복의 달인', '용의 정수를 견디는 자', '제단의 수호자'],
  core:     ['암브로시아 원샷러', '마나석 사냥꾼', '토벌 필드의 지배자'],
  exercise: ['대마법사 킬러', '신전 정화 장인', '도약술의 달인'],
  rare:     ['S급 의뢰 전문가', '지혜의 탑 정복자', '전설의 원정대장'],
};

// 주간 카테고리별 완료 횟수(예: {warmup:2, core:5, exercise:1, rare:0})를 받아
// 닉네임 1개를 결정. 주간 총 활동이 3회 미만이면 null(칭호 부여 보류, 기본 칭호로 대체)
// 주 시작일을 시드로 사용 — 같은 주는 항상 같은 닉네임
function _seededInt(seed, max) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = Math.imul(31, h) + seed.charCodeAt(i) | 0;
  return Math.abs(h) % max;
}
function getWeeklyNickname(categoryCounts, weekSeed) {
  const total = Object.values(categoryCounts).reduce((a,b)=>a+b, 0);
  if (total < 3) return null;
  const maxCount = Math.max(...Object.values(categoryCounts));
  const topCats = Object.entries(categoryCounts)
    .filter(([,count]) => count === maxCount)
    .map(([cat]) => cat);
  const seed = weekSeed || 'default';
  const chosenCat = topCats[_seededInt(seed, topCats.length)];
  const pool = NICK_PATTERNS[chosenCat];
  return pool[_seededInt(seed + chosenCat, pool.length)];
}

// 이전 주 칭호와 비교해 변경됐을 때만 true 반환 (true일 때 EVENT_MESSAGES.newNickname 팝업 트리거)
function hasNicknameChanged(prevNickname, newNickname) {
  return newNickname !== null && newNickname !== prevNickname;
}

function getDefaultState() {
  return {
    profile: {name:'',pin:'1234',points:0,totalEarnedPoints:0,streak:0,lastActiveDate:null,avatar:null,totalApproved:0,currentNickname:null},
    heightHistory:[],
    weightHistory:[],
    questLog:[],       // {date, questId, pointsAwarded, timestamp}
    pendingApprovals:[], // {id, questId, photo, submittedAt}
    rewardHistory:[],  // {icon, name, pts, date}
    weekCycle:{startDate:null,completedDays:[],weeklyRewardPending:false,weeklyRewardClaimed:false},
    gachaQueue:0,      // number of gachas ready to open
    purchasedItems:[],
    parentUnlocked:false,
    mailbox:[],        // {id, title, msg, date, timestamp, read}
    rareCampaign:null, // {questId, startDate, notified} — 출현 시 최대 5일 유지
    manualQuestOverride:null, // {date, questIds:[..]} — 부모가 오늘 퀘스트를 직접 지정한 경우 (날짜 불일치 시 자동 무효)
    pendingEvents:[],  // {type, vars} — 부모 화면에서 발생한 레벨업 등 이벤트, 홈 이동 시 표시
    dailyAllClearDate:'', // 올클리어 팝업을 이미 띄운 날짜 (재실행 시 중복 방지)
  };
}

// 등급별 가챠 결과 멘트
const GACHA_MESSAGES = {
  jackpot: [
    {icon:'🎊', title:'여신의 초특급 변덕!', msg:'운명의 여신이 오늘 기분이 대단히 좋았던 모양입니다!\n최상급 전리품이 당첨되었습니다. 축하드립니다, 용사님!'},
  ],
  rare: [
    {icon:'🎁', title:'여신의 미소!', msg:'운명의 여신이 미소를 지었습니다.\n[500 XP] 보너스가 즉시 지급되었습니다!'},
  ],
  common: [
    {icon:'✨', title:'정상 지급', msg:'평범하지만 알찬 전리품입니다.\n오늘도 수고하셨습니다, 용사님!'},
    {icon:'🔥', title:'전리품 수령', msg:'꾸준함이 곧 전설의 재료입니다.\n전리품을 챙기고 내일의 의뢰를 준비하십시오.'},
    {icon:'⚡', title:'마나 충전', msg:'소소하지만 확실한 전리품입니다.\n여신이 내일을 기약했습니다.'},
  ],
  miss: [
    {icon:'💧', title:'여신의 낮잠', msg:'여신이 깜빡 조는 바람에 상자가 비어 있었습니다.\n대신 위로금이 지급되었습니다. 길드가 여신을 대신해 사과드립니다.\n내일의 상자는 다를 겁니다!'},
  ],
};

// 대박(jackpot) 등급 당첨 시 추첨할 실물/포인트 보상 풀
const GACHA_REWARDS = [
  {id:'gr1', icon:'🍜', name:'금단의 성찬 — 라면',         type:'item',   note:'평소엔 못 먹는 라면 찬스'},
  {id:'gr2', icon:'🍗', name:'금단의 성찬 — 치킨',         type:'item',   note:'주말 치킨 찬스'},
  {id:'gr3', icon:'🌶️', name:'금단의 성찬 — 떡볶이',       type:'item',   note:'분식 자유 찬스'},
  {id:'gr4', icon:'🍿', name:'금단의 성찬 — 과자',         type:'item',   note:'편의점/마트 과자 1개'},
  {id:'gr5', icon:'🍦', name:'금단의 성찬 — 아이스크림',   type:'item',   note:'편의점/마트 아이스크림 1개'},
  {id:'gr6', icon:'🎮', name:'이계 원정 허가증 2시간 (게임)', type:'item', note:'평소 1시간보다 2배'},
  {id:'gr7', icon:'📺', name:'수정구 시청권 2시간 (TV)',  type:'item',  note:'주말 시청 찬스'},
  {id:'gr8', icon:'💰', name:'여신의 보너스 골드 +200',  type:'points', amount:200},
  {id:'gr9', icon:'💰', name:'여신의 보너스 골드 +250',  type:'points', amount:250},
  {id:'gr10',icon:'💎', name:'여신의 보너스 골드 +300',  type:'points', amount:300},
];

// 대박 당첨 시 GACHA_REWARDS에서 랜덤 1개 추첨
function drawGachaReward() {
  return GACHA_REWARDS[Math.floor(Math.random() * GACHA_REWARDS.length)];
}

// ==========================================
// 가챠 보상 테이블
// - 데일리: 매일 dailyAllClear 달성 시 1회
// - 위클리 보너스: 7일 연속 풀클리어 달성한 날, 데일리 가챠에 더해 추가 1회
//   (대박/럭키 등급은 위클리 보너스 풀에서만 등장)
// ==========================================

// 데일리 가챠 풀 — 대박(실물)/럭키도 낮은 확률로 등장
const GACHA_POOL_DAILY = {
  jackpot: { rate: 0.08, label: '대박', type: 'physical' }, // GACHA_REWARDS에서 랜덤 1개
  rare:    { rate: 0.14, label: '럭키', points: 300 },
  common:  { rate: 0.58, label: '평타', pointsRange: [100, 200] },
  miss:    { rate: 0.20, label: '꽝',   points: 50 },
};

// 위클리 보너스 가챠 풀 — 7일 풀클리어 달성일 한정
const GACHA_POOL_WEEKLY = {
  jackpot: { rate: 0.10, label: '대박', type: 'physical' }, // 실물 보상 — GACHA_REWARDS 별도 정의 필요
  rare:    { rate: 0.30, label: '럭키', points: 500 },
  common:  { rate: 0.50, label: '평타', pointsRange: [100, 200] },
  miss:    { rate: 0.10, label: '꽝',   points: 50 },
};

// 풀(pool)에서 확률에 따라 등급 1개를 추첨
function drawGacha(pool) {
  const roll = Math.random();
  let cum = 0;
  for (const [key, tier] of Object.entries(pool)) {
    cum += tier.rate;
    if (roll <= cum) return { tier: key, ...tier };
  }
  return null; // fallback (확률 합 오차 방지용)
}

// 그날 적용할 가챠 풀 목록 반환 (7일 풀클리어 달성일은 데일리+위클리 2회)
function getGachaPoolsForToday(weekCycle) {
  const pools = [GACHA_POOL_DAILY];
  if (weekCycle && weekCycle.completedDays && weekCycle.completedDays.length === 7) {
    pools.push(GACHA_POOL_WEEKLY);
  }
  return pools;
}
