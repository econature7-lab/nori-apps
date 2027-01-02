/* ☕ 추억다방 — 매일 두뇌체조 & 마음 쉼터 (app.js · v1 · 2027-01-02)
   순수 브라우저 JS + localStorage. 서버 전송·외부 API 0건. */
(function () {
  'use strict';

  /* ══════════════════════ 기본 유틸 ══════════════════════ */
  var app = document.getElementById('app');
  var YT_URL = 'https://www.youtube.com/@chueok_quiz';
  var YT_CARD_TITLE = '☕ 추억퀴즈다방 유튜브 보러 가기';
  var YT_CARD_SUB = '영상으로 속담·초성·숫자 기억 퀴즈 더 풀어 보기 (매주 월·수·금 새 퀴즈!)';
  var LS_KEY = 'chueok_dabang_v1';

  function pad2(n) { return String(n).padStart(2, '0'); }
  function dateKey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseKey(k) { var p = String(k).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function diffDays(a, b) { return Math.round((parseKey(b) - parseKey(a)) / 86400000); }
  var DOW_KO = ['일', '월', '화', '수', '목', '금', '토'];
  function fmtDateKo(d) { d = d || new Date(); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DOW_KO[d.getDay()] + '요일'; }
  function fmtShort(k) { var d = parseKey(k); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }
  function fmtShortDow(k) { var d = parseKey(k); return fmtShort(k) + ' (' + DOW_KO[d.getDay()] + ')'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function withNim(n) { n = String(n || ''); return /님$/.test(n) ? n : n + '님'; }
  function rnd(n) { return Math.floor(Math.random() * n); }
  function rndInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function shuffle(arr) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function seededShuffle(arr, seed) {
    var a = arr.slice(); var s = (seed >>> 0) || 1;
    for (var i = a.length - 1; i > 0; i--) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; var j = s % (i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function dayNumber(k) { var d = parseKey(k); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ══════════════════════ 저장 상태 ══════════════════════ */
  function defaultState() {
    return { v: 1, name: '', bigText: 0, pin: '', totalGames: 0, streak: 0, bestStreak: 0, lastPlay: null, days: {}, mmse: [], createdAt: new Date().toISOString() };
  }
  function normalizeState(o) {
    var s = defaultState();
    if (!o || typeof o !== 'object') return s;
    ['name', 'pin', 'createdAt'].forEach(function (k) { if (typeof o[k] === 'string') s[k] = o[k]; });
    ['bigText', 'totalGames', 'streak', 'bestStreak'].forEach(function (k) { if (typeof o[k] === 'number' && isFinite(o[k])) s[k] = o[k]; });
    if (typeof o.lastPlay === 'string' || o.lastPlay === null) s.lastPlay = o.lastPlay || null;
    if (o.days && typeof o.days === 'object') s.days = o.days;
    if (Array.isArray(o.mmse)) s.mmse = o.mmse;
    s.bigText = clamp(Math.round(s.bigText || 0), 0, 2);
    return s;
  }
  function loadState() {
    try { var raw = localStorage.getItem(LS_KEY); if (raw) return normalizeState(JSON.parse(raw)); } catch (e) { }
    return defaultState();
  }
  var S = loadState();
  function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) { } }
  function ensureDay(k) {
    k = k || dateKey();
    if (!S.days[k] || typeof S.days[k] !== 'object') S.days[k] = {};
    return S.days[k];
  }
  function hasAnyRecord(rec) {
    if (!rec) return false;
    return !!(rec.mood || rec.diary || (rec.thanks && rec.thanks.some(function (t) { return t; })) || rec.games || rec.quiz || rec.mmse || rec.breath);
  }
  function liveStreak() {
    if (!S.lastPlay) return 0;
    var d = diffDays(S.lastPlay, dateKey());
    return (d === 0 || d === 1) ? (S.streak || 0) : 0;
  }
  function levelOf() { return 1 + Math.floor((S.totalGames || 0) / 5); }
  function recordPlay(k) {
    if (S.lastPlay === k) return;
    if (S.lastPlay && diffDays(S.lastPlay, k) === 1) S.streak = (S.streak || 0) + 1;
    else S.streak = 1;
    S.lastPlay = k;
    if (S.streak > (S.bestStreak || 0)) S.bestStreak = S.streak;
  }
  function applyFs() { document.documentElement.setAttribute('data-fs', String(S.bigText || 0)); }

  /* ══════════════════════ 화면 라우터 ══════════════════════ */
  var timers = [];
  var cur = { name: 'home', params: {} };
  var SCREENS = {};
  function clearTimers() { timers.forEach(function (t) { clearTimeout(t); clearInterval(t); }); timers = []; }
  function after(ms, fn) { var id = setTimeout(fn, ms); timers.push(id); return id; }
  function every(ms, fn) { var id = setInterval(fn, ms); timers.push(id); return id; }
  function go(name, params) {
    clearTimers();
    closeAllModals();
    cur = { name: name, params: params || {} };
    window.scrollTo(0, 0);
    renderCurrent();
  }
  function renderCurrent() {
    var fn = SCREENS[cur.name] || SCREENS.home;
    fn(cur.params);
  }
  function goKeepScroll(name, params) {
    var y = window.scrollY;
    var keep = cur;
    cur = { name: name, params: params || {} };
    renderCurrent();
    cur = keep;
    window.scrollTo(0, y);
  }

  /* ══════════════════════ 토스트·모달 ══════════════════════ */
  var toastEl = null, toastTimer = null;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }
  function showModal(inner) {
    var w = document.createElement('div');
    w.className = 'modal';
    w.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true">' + inner + '</div>';
    w.addEventListener('click', function (e) { if (e.target === w) w.remove(); });
    document.body.appendChild(w);
    return w;
  }
  function closeAllModals() { $all('.modal').forEach(function (m) { m.remove(); }); }

  /* 이름 입력(선택) 모달 */
  function openNameModal() {
    var w = showModal(
      '<div class="modal-ico">☕</div>' +
      '<div class="modal-title">성함을 알려주실래요?</div>' +
      '<p class="modal-desc">알려주시면 다정하게 인사드릴게요.<br>건너뛰어도 괜찮아요!</p>' +
      '<input class="modal-input" id="nameInput" maxlength="10" placeholder="예) 홍길동" autocomplete="off" value="' + esc(S.name || '') + '">' +
      '<div class="modal-row"><button class="btn btn-ghost btn-sm" id="nameSkip">건너뛰기</button><button class="btn btn-primary btn-sm" id="nameSave">저장하기 ✓</button></div>'
    );
    var inp = $('#nameInput', w);
    setTimeout(function () { try { inp.focus(); } catch (e) { } }, 120);
    function doSave() {
      var v = inp.value.trim();
      if (!v) { toast('이름을 적어 주시면 더 다정하게 인사드릴게요 ☕'); return; }
      S.name = v; save(); w.remove(); toast(withNim(v) + ', 반가워요 ☕'); redraw();
    }
    $('#nameSkip', w).onclick = function () { w.remove(); };
    $('#nameSave', w).onclick = doSave;
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') doSave(); });
  }
  function redraw() {
    var y = window.scrollY;
    renderCurrent();
    window.scrollTo(0, y);
  }

  /* 클립보드·다운로드 */
  function copyText(text) {
    return new Promise(function (resolve) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { resolve(true); }, function () { resolve(fallbackCopy(text)); });
      } else resolve(fallbackCopy(text));
    });
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.left = '-9999px'; document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  }
  function downloadFile(name, text, type) {
    try {
      var blob = new Blob([text], { type: type || 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000); return true;
    } catch (e) { return false; }
  }

  /* ══════════════════════ 문구·데이터 ══════════════════════ */
  var QUOTES = [
    '어서 오세요, 오늘의 커피 한 잔 드릴게요 ☕',
    '오늘도 봄날처럼 화창하게 보내세요 🌸',
    '마음이 따뜻한 하루 되세요 ☀️',
    '오늘도 건강하고 즐거운 하루! 🌺',
    '꽃처럼 환하게 웃으세요 💐',
    '봄바람처럼 상쾌한 하루 되세요 🌿',
    '천천히 해도 괜찮아요. 오늘 하루도 잘하고 계세요 🌷',
    '웃음 한 번이 마음의 보약이래요. 오늘도 한 번 크게 웃어 봐요 😊',
    '어제보다 오늘 한 걸음만 더. 그걸로 충분해요 🌱',
    '따뜻한 차 한 잔처럼, 마음도 몸도 포근하게 지내요 🍵',
    '잘하고 있어요. 오늘도 스스로를 칭찬해 주세요 🌺',
    '느려도 괜찮아요. 꾸준함이 제일 커요 🐢✨',
    '오늘 만난 사람에게 미소 한 번 건네 보세요 🌸',
    '깊게 숨 쉬고, 오늘의 좋은 순간을 천천히 즐겨요 🍃',
    '작은 행복은 가까이 있어요. 오늘 그걸 찾아봐요 🔍💛',
    '기억은 꽃이에요. 오늘도 한 송이 피워 볼까요? 🌷',
    '당신이 계셔서 가족의 오늘이 참 다정해요 👨‍👩‍👧',
    '스트레칭 한 번! 어깨를 쭉 펴고 기지개 켜 봐요 🙆',
    '오늘도 밥 맛있게 드시고, 물 한 잔 자주 드세요 🍚💧',
    '누구나 어려울 때가 있어요. 그래도 봄은 꼭 와요 🌱',
    '어제의 나보다 오늘의 내가 조금 더 자라요 🌻',
    '오늘 고마운 일 세 가지를 떠올려 보세요 🙏',
    '머리도 마음도 가끔 놀이가 필요해요. 오늘은 즐겁게! 🎲',
    '말 한마디, 웃음 한 번, 그게 오늘의 큰 선물이에요 🎁',
    '바람이 불어도 꽃은 피어요. 마음도 그래요 🌸',
    '오늘은 어떤 하루였나요? 추억다방은 늘 열려 있어요 ☕',
    '기지개 한 번, 숨 한 번, 그리고 따뜻한 웃음 한 번 😊',
    '손주 이름도, 그 시절 노래도, 다 그대로 소중한 기억이에요 🎵',
    '편안한 마음이 최고의 건강이에요. 오늘도 평안하세요 🏡',
    '오늘 하루도 수고 많으셨어요. 내일도 따뜻한 차 한 잔 준비해 둘게요 ☕'
  ];

  var MOODS = [
    { v: 1, e: '😢', label: '많이 힘들어요', color: '#6D7CB8', msg: '오늘 마음이 많이 무거우셨군요. 잠깐 숨을 고르고, 따뜻한 차 한 잔 해요 ☕', tip: 'breath' },
    { v: 2, e: '😔', label: '조금 힘들어요', color: '#7C8CC2', msg: '조금 지치셨군요. 마음 쉼표 호흡으로 숨을 천천히 고르고 와요 🌬️', tip: 'breath' },
    { v: 3, e: '😐', label: '그저 그래요', color: '#B4A18B', msg: '그럭저럭 괜찮은 날이네요. 따뜻한 한 잔처럼 오늘도 편하게 지내요 ☕' },
    { v: 4, e: '🙂', label: '좋아요', color: '#D68C4A', msg: '기분이 좋으시군요! 그 마음 그대로 하루를 보내요 ☕' },
    { v: 5, e: '😄', label: '아주 좋아요', color: '#C9694A', msg: '오늘 마음이 환하게 빛나네요! 손님의 웃음이 다방에도 가득해요 ✨' }
  ];
  function moodObj(v) { for (var i = 0; i < MOODS.length; i++) if (MOODS[i].v === v) return MOODS[i]; return null; }

  /* ── 오늘의 두뇌체조 3잔: 속담(모닝커피) · 초성(쌍화차) · 사자성어(녹차) ── */
  var POKEUM = [
    { q: '가는 말이 고와야 오는 말이 ( )', opts: ['곱다', '예쁘다', '밝다', '좋다'], a: '곱다', ex: '남에게 좋게 말하면 나에게도 좋게 돌아온다는 뜻이에요.' },
    { q: '백지장도 ( ) 들면 낫다', opts: ['맞들면', '혼자서', '빌려서', '접어서'], a: '맞들면', ex: '혼자보다 둘이 힘을 합치면 훨씬 쉽다는 뜻이에요.' },
    { q: '티끌 모아 ( )', opts: ['태산', '바다', '구름', '동산'], a: '태산', ex: '작은 것도 모으면 아주 커진다는 뜻이에요.' },
    { q: '고생 끝에 ( ) 온다', opts: ['낙', '봄', '꿈', '복'], a: '낙', ex: '어려운 일이 지나가면 좋은 일이 온다는 뜻이에요.' },
    { q: '가랑비에 ( ) 젖는다', opts: ['옷', '신발', '나무', '흙'], a: '옷', ex: '작은 일이라도 반복하면 나중에 큰일이 된다는 뜻이에요.' },
    { q: '우물 안 ( )', opts: ['개구리', '물고기', '달', '하늘'], a: '개구리', ex: '넓은 세상을 모르고 자기 좁은 생각만 가진 사람을 이르는 말이에요.' },
    { q: '세 살 버릇 ( )까지 간다', opts: ['여든', '스무', '예순', '서른'], a: '여든', ex: '어릴 때 생긴 버릇은 늙어서까지 이어진다는 뜻이에요.' },
    { q: '낮말은 새가 듣고 ( )는 쥐가 듣는다', opts: ['밤말', '아침말', '꿈말', '수다'], a: '밤말', ex: '아무도 안 볼 것 같아도 말은 조심하라는 뜻이에요.' },
    { q: '돌다리도 ( ) 보고 건너라', opts: ['두드려', '살펴', '밟아', '뛰어'], a: '두드려', ex: '잘 아는 일이라도 다시 한번 조심해서 하라는 뜻이에요.' },
    { q: '원숭이도 ( )가 지면 떨어진다', opts: ['나무', '바위', '줄', '매'], a: '나무', ex: '아무리 잘하는 사람도 실수할 수 있다는 뜻이에요.' },
    { q: '호랑이도 ( ) 하면 간다', opts: ['제 말', '큰 소리', '웃으면', '울면'], a: '제 말', ex: '다른 사람의 말을 잘 들어주면 일이 잘 풀린다는 뜻이에요.' },
    { q: '남의 ( )이 더 커 보인다', opts: ['떡', '밥', '집', '옷'], a: '떡', ex: '남의 것은 언제나 더 좋아 보인다는 뜻이에요.' },
    { q: '첫술에 ( ) 말고', opts: ['배부르랴', '배고프랴', '달라', '마라'], a: '배부르랴', ex: '한 번 했다고 다 잘되는 건 아니니 천천히 해 보라는 뜻이에요.' },
    { q: '등잔 밑이 ( )', opts: ['어둡다', '밝다', '깨끗하다', '따뜻하다'], a: '어둡다', ex: '가까이에 있어서 오히려 잘 모르는 것을 이르는 말이에요.' },
    { q: '소 잃고 ( ) 고친다', opts: ['외양간', '울타리', '지붕', '대문'], a: '외양간', ex: '일이 잘못된 뒤에야 정신차리고 고치는 것을 이르는 말이에요.' },
    { q: '개천에서 ( ) 난다', opts: ['용', '구름', '꽃', '별'], a: '용', ex: '어려운 환경에서도 훌륭한 사람이 나온다는 뜻이에요.' },
    { q: '떡 본 ( )에 제사 지낸다', opts: ['김', '날', '집', '때'], a: '김', ex: '우연히 좋은 기회를 만나면 일을 바로 해 버린다는 뜻이에요.' }
  ];
  var CHOSEONG = [
    { cho: 'ㄱㅊ', a: '김치', hint: '배추를 소금에 절여 양념에 버무린 우리나라 대표 음식', opts: ['김치', '고추', '김밥', '기차'] },
    { cho: 'ㅇㄱ', a: '옹기', hint: '밥이나 장을 담아 두던, 윤이 나는 검은 항아리', opts: ['옹기', '아기', '야구', '연기'] },
    { cho: 'ㅎㅂ', a: '한복', hint: '설날·추석 같은 명절에 입는 아름다운 우리 옷', opts: ['한복', '하늘', '호박', '한식'] },
    { cho: 'ㅇㄴㅇ', a: '윷놀이', hint: '정월 대보름에 네 개의 윷가락을 던지며 하는 우리 놀이', opts: ['윷놀이', '숨바꼭질', '제기차기', '팽이치기'] },
    { cho: 'ㅂㅂㅂ', a: '비빔밥', hint: '여러 나물과 고기를 밥에 넣고 슥슥 비벼 먹는 음식', opts: ['비빔밥', '볶음밥', '김밥', '비빔면'] },
    { cho: 'ㄱㄱㅁ', a: '고구마', hint: '땅속에서 자라는 달콤한 뿌리', opts: ['고구마', '감자', '당근', '무'] },
    { cho: 'ㄲㄱ', a: '꽃게', hint: '봄에 참 맛있는, 뾰족한 껍데기의 바다 게', opts: ['꽃게', '대게', '새우', '조개'] },
    { cho: 'ㅁㄹㅂㅇ', a: '물레방아', hint: '물의 힘으로 빙글빙글 돌아가는 옛날 방아', opts: ['물레방아', '풍차', '디딜방아', '연자방아'] },
    { cho: 'ㅈㄷㄷ', a: '장독대', hint: '장 항아리를 정리해 두는 집 마당의 자리', opts: ['장독대', '뒷간', '광', '부엌'] },
    { cho: 'ㅂㄹㄷ', a: '보름달', hint: '정월 대보름에 마음을 환하게 밝혀 주는 둥근 달', opts: ['보름달', '초승달', '반달', '온달'] },
    { cho: 'ㅎㄱㅇ', a: '한가위', hint: '추석의 또 다른 우리말 이름', opts: ['한가위', '설날', '단오', '정월'] },
    { cho: 'ㅅㅁㄴㅇ', a: '사물놀이', hint: '꽹과리·징·장구·북, 네 악기로 하는 우리 전통 연주', opts: ['사물놀이', '탈춤', '판소리', '줄타기'] },
    { cho: 'ㅌㄱㄱ', a: '태극기', hint: '흰 바탕에 빨강·파랑 무늬와 네 개의 검은 괘가 있는 우리나라 국기', opts: ['태극기', '무궁화', '애국가', '오성홍기'] },
    { cho: 'ㅃㅌㄱ', a: '뻥튀기', hint: '쌀을 통에 넣고 ‘뻥’ 소리와 함께 불려 만든 과자', opts: ['뻥튀기', '솜사탕', '약과', '엿'] },
    { cho: 'ㄱㄱㄴㅇ', a: '공기놀이', hint: '작은 돌 다섯 개를 던지고 받으며 하는 놀이', opts: ['공기놀이', '딱지치기', '구슬치기', '비석치기'] },
    { cho: 'ㅇㄴㄹㄱ', a: '연날리기', hint: '바람 부는 겨울에 하늘 높이 띄우는 놀이', opts: ['연날리기', '팽이치기', '썰매타기', '그네뛰기'] }
  ];
  var SAJA = [
    { meaning: '어려운 일이 지나가면 좋은 일이 온다', a: '고진감래', hanja: '苦盡甘來', opts: ['고진감래', '다사다난', '유비무환', '오매불망'] },
    { meaning: '돌 하나로 새 두 마리를 잡는다', a: '일석이조', hanja: '一石二鳥', opts: ['일석이조', '새옹지마', '다사다난', '오매불망'] },
    { meaning: '인생의 좋은 일과 나쁜 일은 미리 알 수 없다', a: '새옹지마', hanja: '塞翁之馬', opts: ['새옹지마', '고진감래', '금상첨화', '유비무환'] },
    { meaning: '미리 준비하면 걱정이 없다', a: '유비무환', hanja: '有備無患', opts: ['유비무환', '일석이조', '우공이산', '설상가상'] },
    { meaning: '어리석어 보여도 꾸준히 하면 큰일을 이룬다', a: '우공이산', hanja: '愚公移山', opts: ['우공이산', '오매불망', '금상첨화', '다사다난'] },
    { meaning: '잠잘 때나 깰 때나 늘 생각하며 잊지 못한다', a: '오매불망', hanja: '寤寐不忘', opts: ['오매불망', '일석이조', '새옹지마', '유비무환'] },
    { meaning: '좋은 일에 또 좋은 일이 겹친다', a: '금상첨화', hanja: '錦上添花', opts: ['금상첨화', '설상가상', '고진감래', '다사다난'] },
    { meaning: '어려운 일에 또 어려운 일이 겹친다', a: '설상가상', hanja: '雪上加霜', opts: ['설상가상', '금상첨화', '새옹지마', '우공이산'] },
    { meaning: '한 해 동안 여러 가지 일이 많고 어렵다', a: '다사다난', hanja: '多事多難', opts: ['다사다난', '금상첨화', '일석이조', '만수무강'] },
    { meaning: '사람이 산과 바다처럼 아주 많이 모였다', a: '인산인해', hanja: '人山人海', opts: ['인산인해', '오매불망', '금상첨화', '다사다난'] },
    { meaning: '하늘은 높고 말은 살찌는 가을철', a: '천고마비', hanja: '天高馬肥', opts: ['천고마비', '인산인해', '다사다난', '설상가상'] },
    { meaning: '한없이 오래오래 건강하게 사신다', a: '만수무강', hanja: '萬壽無疆', opts: ['만수무강', '다사다난', '설상가상', '인산인해'] },
    { meaning: '병 없이 오래오래 산다', a: '무병장수', hanja: '無病長壽', opts: ['무병장수', '금상첨화', '일석이조', '오매불망'] },
    { meaning: '고생도 즐거움도 함께 나눈다', a: '동고동락', hanja: '同苦同樂', opts: ['동고동락', '새옹지마', '금상첨화', '우공이산'] },
    { meaning: '말하지 않아도 마음이 서로 통한다', a: '이심전심', hanja: '以心傳心', opts: ['이심전심', '오매불망', '인산인해', '설상가상'] },
    { meaning: '부모의 도움 없이 스스로 성공한다', a: '자수성가', hanja: '自手成家', opts: ['자수성가', '우공이산', '금상첨화', '다사다난'] },
    { meaning: '날마다 달마다 실력이 쑥쑥 자란다', a: '일취월장', hanja: '日就月將', opts: ['일취월장', '다사다난', '천고마비', '만수무강'] },
    { meaning: '쏘는 대로 다 맞힌다', a: '백발백중', hanja: '百發百中', opts: ['백발백중', '일석이조', '우공이산', '금상첨화'] }
  ];

  var MENU_NAMES = [
    { icon: '☕', menu: '☕ 모닝커피', kind: '속담 빈칸' },
    { icon: '🍵', menu: '🍵 쌍화차', kind: '초성 퀴즈' },
    { icon: '🍃', menu: '🍃 녹차', kind: '사자성어' }
  ];

  function quoteOfDay(k) { return QUOTES[dayNumber(k) % QUOTES.length]; }

  function dailyQuiz(k) {
    var seed = dayNumber(k);
    var items = [];
    // ☕ 모닝커피 — 속담
    (function () {
      var it = POKEUM[seed % POKEUM.length];
      items.push({ menu: MENU_NAMES[0].menu, kind: MENU_NAMES[0].kind, icon: '☕', q: it.q, a: it.a, ex: it.ex, opts: seededShuffle(it.opts, seed + 11).map(function (o) { return { k: o, label: o }; }) });
    })();
    // 🍵 쌍화차 — 초성
    (function () {
      var it = CHOSEONG[(seed + 5) % CHOSEONG.length];
      items.push({ menu: MENU_NAMES[1].menu, kind: MENU_NAMES[1].kind, icon: '🍵', q: it.hint + '\n\n초성 힌트: ' + it.cho, a: it.a, ex: '‘' + it.a + '’의 초성은 ' + it.cho + '예요.', opts: seededShuffle(it.opts, seed + 23).map(function (o) { return { k: o, label: o }; }) });
    })();
    // 🍃 녹차 — 사자성어
    (function () {
      var it = SAJA[(seed + 3) % SAJA.length];
      items.push({ menu: MENU_NAMES[2].menu, kind: MENU_NAMES[2].kind, icon: '🍃', q: '‘' + it.meaning + '’\n\n이 뜻에 맞는 사자성어는?', a: it.a, ex: it.a + '(' + it.hanja + ') — ' + it.meaning, opts: seededShuffle(it.opts, seed + 37).map(function (o) { return { k: o, label: o }; }) });
    })();
    // 날짜마다 세 잔의 순서를 바꿔요
    var rot = seed % 3;
    return items.slice(rot).concat(items.slice(0, rot));
  }

  /* ══════════════════════ 홈 ══════════════════════ */
  SCREENS.home = function () {
    var now = new Date(); var k = dateKey(now);
    var day = S.days[k] || {};
    var qz = day.quiz || null;
    var mo = moodObj(day.mood);
    var lv = levelOf(); var st = liveStreak();
    var fsLabel = ['보통', '크게', '아주 크게'][S.bigText || 0];

    var html = '';
    html += '<div class="screen home">';
    // 히어로
    html += '<header class="hero">';
    html += '<div class="hero-top"><h1 class="h1-brand">☕ 추억다방</h1><button class="fs-btn" id="fsBtn" aria-label="글씨 크기 바꾸기"><span class="fs-pre">가+ </span>글씨 ' + fsLabel + '</button></div>';
    html += '<div class="hero-date">🗓 ' + fmtDateKo(now) + '</div>';
    if (S.name) {
      html += '<div class="hero-greet"><span class="name">' + esc(S.name) + '</span>' + (/님$/.test(S.name) ? ', 어서 오세요 ☕' : '님, 어서 오세요 ☕') + '</div>';
    } else {
      html += '<div class="hero-greet">어서 오세요, 오늘도 문 열었어요 ☕</div>';
    }
    if (!S.name) {
      html += '<div style="text-align:center;position:relative;z-index:1"><button class="hero-name-btn" id="nameBtn">✏️ 이름 알려주기 (선택)</button></div>';
    }
    html += '<div class="hero-quote">🌷 ' + esc(quoteOfDay(k)) + '</div>';
    html += '</header>';

    // 훅 카드
    html += '<section class="hook-wrap" aria-label="오늘의 두뇌체조">';
    html += '<div class="hook">';
    html += '<span class="hook-badge">☕ 오늘의 두뇌체조 3잔</span>';
    html += '<h2 class="hook-title">오늘 내 두뇌 나이는 몇 살?</h2>';
    html += '<p class="hook-sub">매일 3분 두뇌체조 &amp; 마음 쉼터</p>';
    html += '<div class="menu-chips"><span class="menu-chip">☕ 모닝커피 · 속담 빈칸</span><span class="menu-chip">🍵 쌍화차 · 초성</span><span class="menu-chip">🍃 녹차 · 사자성어</span></div>';
    if (qz) {
      html += '<div class="hook-done">오늘의 두뇌 나이 <b>' + qz.age + '세</b> <span style="font-size:.85rem;font-weight:700">(' + qz.total + '문제 중 ' + qz.score + '문제)</span></div>';
      html += '<button class="btn btn-primary" data-act="quiz-result">☕ 오늘의 두뇌 나이 다시 보기</button>';
      html += '<div class="hook-linkrow"><button class="link-btn" data-act="quiz-practice">한 번 더 연습하기</button><a class="link-btn" href="' + YT_URL + '" target="_blank" rel="noopener noreferrer">영상으로 20문제 더 풀기 →</a></div>';
    } else {
      html += '<button class="btn btn-primary" data-act="quiz-start">☕ 바로 퀴즈 3문제 풀어보기</button>';
      html += '<div class="hook-linkrow"><span style="font-size:.82rem;color:var(--muted);font-weight:700">이름·가입 없이 바로 시작!</span></div>';
    }
    html += '</div></section>';

    // 통계 스트립
    html += '<div class="stat-strip">' +
      '<div class="stat-item"><div class="stat-ico">🫖</div><div class="stat-val" style="color:var(--primary)">' + (S.totalGames || 0) + '</div><div class="stat-lbl">총 활동</div></div>' +
      '<div class="stat-item"><div class="stat-ico">🔥</div><div class="stat-val" style="color:#C97C2E">' + st + '일</div><div class="stat-lbl">연속</div></div>' +
      '<div class="stat-item"><div class="stat-ico">⭐</div><div class="stat-val" style="color:#B07A14">Lv.' + lv + '</div><div class="stat-lbl">레벨</div></div>' +
      '</div>';

    // 오늘의 기분
    html += '<section class="card mood-card" aria-label="오늘의 기분">';
    html += '<p class="mood-q">🍵 오늘 마음은 어느 잔 같나요?</p>';
    html += '<div class="mood-row">';
    MOODS.forEach(function (m) {
      html += '<button class="mood-btn" data-mood="' + m.v + '" aria-pressed="' + (day.mood === m.v ? 'true' : 'false') + '"><span class="em">' + m.e + '</span><span class="lb">' + m.label + '</span></button>';
    });
    html += '</div>';
    if (mo) {
      html += '<div class="mood-resp">' + esc(mo.msg) + '</div>';
      html += '<div class="mood-actions"><button class="btn btn-soft btn-sm" data-go="diary" style="flex:1">✏️ 한 줄 더 적기</button>' + (mo.tip === 'breath' ? '<button class="btn btn-ghost btn-sm" data-go="breath" style="flex:1">🌬️ 마음 쉼표 호흡</button>' : '') + '</div>';
    }
    html += '</section>';

    // 오늘의 메뉴
    html += '<div class="screen-pad"><h2 class="sec-title">오늘의 메뉴 <small>골라서 한 잔 ☕</small></h2></div>';
    html += '<div class="menu-grid">' +
      '<button class="menu-btn m1" data-go="games"><span class="mi">🎮</span><span class="mt">두뇌 활동 게임</span><span class="ms">6가지 두뇌 놀이</span></button>' +
      '<button class="menu-btn m2" data-go="mmse"><span class="mi">🌼</span><span class="mt">마음 건강 확인</span><span class="ms">간이 인지 검사</span></button>' +
      '<button class="menu-btn m3" data-go="breath"><span class="mi">🌬️</span><span class="mt">마음 쉼표 호흡</span><span class="ms">4-4-6 호흡 3번</span></button>' +
      '<button class="menu-btn m4" data-go="diary"><span class="mi">📔</span><span class="mt">마음 한 줄 기록</span><span class="ms">기분·감사·달력</span></button>' +
      '<button class="menu-btn m5" data-go="profile"><span class="mi">🌱</span><span class="mt">단골 수첩</span><span class="ms">내 기록 &amp; 진도</span></button>' +
      '<button class="menu-btn m6" data-go="caregiver"><span class="mi">🤝</span><span class="mt">보호자 모드</span><span class="ms">가족이 함께 보기</span></button>' +
      '</div>';

    // 감사 세 줄 (스크롤해서 감사 칸으로 바로 이동)
    html += '<button class="thanks-card" id="thanksGo"><span class="ti">🙏</span><span><span class="tt">오늘의 감사 세 줄</span><br><span class="ts">고마운 일 세 가지를 적어 두면 마음이 따뜻해져요 · 적어 보기 →</span></span></button>';

    // 추억퀴즈다방 유튜브 카드
    html += '<a class="yt-card" href="' + YT_URL + '" target="_blank" rel="noopener noreferrer" aria-label="추억퀴즈다방 유튜브 보러 가기">' +
      '<span class="yt-ico" aria-hidden="true">▶</span>' +
      '<span><span class="yt-t">' + YT_CARD_TITLE + '</span><span class="yt-s" style="display:block">' + YT_CARD_SUB + '</span></span>' +
      '<span class="yt-go" aria-hidden="true">↗</span></a>';

    // 사장님 팁
    html += '<div class="tip-card"><span class="tc-i">☕</span><div><div class="tc-t">사장님의 팁</div><div class="tc-b">매일 10~15분 두뇌 활동이 기억을 건강하게 지켜 드려요. 오늘도 천천히, 즐겁게! 커피 한 잔 옆에 두고 시작해 보세요.</div></div></div>';

    // 이용 안내
    html += '<details class="faq"><summary>☕ 추억다방 이용 안내 &amp; 자주 묻는 질문</summary><div class="faq-body">' +
      '<p><b>추억다방</b>은 큰 글씨로 편하게 즐기는 무료 두뇌체조 &amp; 마음 쉼터예요. 매일 새로 바뀌는 세 잔의 두뇌체조(☕ 모닝커피·속담 빈칸, 🍵 쌍화차·초성 퀴즈, 🍃 녹차·사자성어)로 <b>오늘의 두뇌 나이</b>를 재미로 확인하고, 두뇌 활동 게임 6가지·마음 쉼표 호흡(4-4-6)·기분과 감사 한 줄 기록·간이 인지 기능 검사(MMSE 스타일)를 이용할 수 있어요.</p>' +
      '<h3>자주 묻는 질문</h3><dl>' +
      '<dt>Q. 기록이 서버로 보내지나요?</dt><dd>아니요. 이름·기분·일기·점수는 모두 이 휴대폰(브라우저)에만 저장되고 어디에도 보내지 않아요. 가입도 필요 없어요.</dd>' +
      '<dt>Q. 기기를 바꾸면 기록이 남아 있나요?</dt><dd>기록은 이 브라우저에 저장돼요. <b>단골 수첩 → 기록 백업</b>에서 파일로 저장하거나 복사해 두면 새 기기로 옮길 수 있어요.</dd>' +
      '<dt>Q. 두뇌 나이와 마음 건강 확인은 진단인가요?</dt><dd>아니요. 모두 <b>재미로 보는 참고용</b>이에요. 건강이 걱정되면 꼭 전문 의료기관에서 상담받으세요.</dd>' +
      '<dt>Q. 매일 언제 새로운 퀴즈가 바뀌나요?</dt><dd>날짜가 바뀌면 오늘의 두뇌체조 3문제가 새로 바뀌어요. 영상으로 더 풀고 싶다면 <a href="' + YT_URL + '" target="_blank" rel="noopener noreferrer">추억퀴즈다방 유튜브</a>(매주 월·수·금 새 퀴즈!)를 찾아 주세요.</dd>' +
      '</dl></div></details>';

    html += '</div>';

    app.innerHTML = html;

    // 바인딩
    var fsBtn = $('#fsBtn', app);
    if (fsBtn) fsBtn.onclick = function () { S.bigText = ((S.bigText || 0) + 1) % 3; save(); applyFs(); redraw(); };
    var nameBtn = $('#nameBtn', app);
    if (nameBtn) nameBtn.onclick = openNameModal;
    var qs = $('[data-act="quiz-start"]', app);
    if (qs) qs.onclick = function () { startQuiz(false); go('quiz'); };
    var qr = $('[data-act="quiz-result"]', app);
    if (qr) qr.onclick = function () { go('quizResult', { fromDay: true }); };
    var qp = $('[data-act="quiz-practice"]', app);
    if (qp) qp.onclick = function () { startQuiz(true); go('quiz'); };
    var tg = $('#thanksGo', app);
    if (tg) tg.onclick = function () { go('diary', { focus: 'thanks' }); };
    $all('[data-mood]', app).forEach(function (b) {
      b.onclick = function () {
        var v = +b.dataset.mood; var day = ensureDay(dateKey());
        day.mood = v; save(); redraw();
      };
    });
  };

  /* ══════════════════════ 오늘의 두뇌체조(퀴즈) ══════════════════════ */
  var QZ = null;
  function startQuiz(practice) {
    QZ = { items: dailyQuiz(dateKey()), idx: 0, score: 0, chosen: null, marks: [], practice: !!practice, startTs: Date.now() };
  }
  function quizAge(score, secs) {
    var age = 74 - score * 11 + (3 - score) * 5;
    var bonus = secs <= 30 ? 4 : secs <= 45 ? 2 : 0;
    return clamp(age - bonus, 30, 90);
  }
  function ageInfo(age) {
    if (age <= 45) return { emoji: '✨', msg: '머리가 반짝반짝! 오늘 두뇌는 30~40대 못지않게 쌩쌩해요!', color: '#3F8A5A' };
    if (age <= 60) return { emoji: '😊', msg: '아주 좋아요! 오늘 두뇌가 기분 좋게 깨어났어요.', color: '#B07A14' };
    if (age <= 75) return { emoji: '🙂', msg: '좋아요! 매일 한 잔씩 두뇌체조를 하면 더 젊어져요.', color: '#B85C38' };
    return { emoji: '🌱', msg: '괜찮아요! 오늘부터 매일 3분, 두뇌는 쓸수록 젊어져요.', color: '#6F5A9E' };
  }

  SCREENS.quiz = function () {
    if (!QZ) { startQuiz(false); }
    paintQuiz();
  };
  function paintQuiz() {
    if (!QZ) return;
    var it = QZ.items[QZ.idx];
    var total = QZ.items.length;
    var answered = QZ.chosen !== null;
    var ok = answered && QZ.chosen === it.a;
    var html = '';
    html += '<div class="sub-hero"><button class="back-pill" data-go="home">← 다방으로</button><h2 class="sub-title">' + it.icon + ' 오늘의 두뇌체조</h2><p class="sub-sub">' + it.menu + ' · ' + it.kind + '</p></div>';
    html += '<div class="quiz-wrap">';
    html += '<div class="q-card">';
    html += '<div class="q-top"><span class="q-type">' + it.icon + ' ' + it.kind + '</span><span class="q-count">' + (QZ.idx + 1) + ' / ' + total + '잔</span></div>';
    html += '<div class="q-progress"><i style="width:' + Math.round(QZ.idx / total * 100) + '%"></i></div>';
    html += '<p class="q-text">' + esc(it.q) + '</p>';
    html += '</div>';
    html += '<div class="opts">';
    it.opts.forEach(function (o, i) {
      var cls = '';
      if (answered) {
        if (o.k === it.a) cls = 'correct';
        else if (o.k === QZ.chosen) cls = 'wrong';
        else cls = 'dim';
      }
      html += '<button class="opt ' + cls + '" data-opt="' + esc(o.k) + '"' + (answered ? ' disabled' : '') + '><span class="num">' + (i + 1) + '</span>' + esc(o.label) + '</button>';
    });
    html += '</div>';
    if (answered) {
      html += '<div class="fb ' + (ok ? 'ok' : 'no') + '">' + (ok ? '🎉 정답이에요!' : '아쉬워요! 정답은 ‘' + esc(it.a) + '’') + (it.ex ? '<span class="fb-small">' + esc(it.ex) + '</span>' : '') + '</div>';
      html += '<div class="fb-actions"><button class="btn btn-primary" id="qNext">' + (QZ.idx + 1 >= total ? '☕ 오늘의 두뇌 나이 보기' : '다음 잔 →') + '</button></div>';
    }
    html += '</div>';
    app.innerHTML = html;

    $all('[data-opt]', app).forEach(function (b) {
      b.onclick = function () {
        if (QZ.chosen !== null) return;
        QZ.chosen = b.dataset.opt;
        var okk = QZ.chosen === QZ.items[QZ.idx].a;
        if (okk) QZ.score++;
        QZ.marks.push(okk);
        paintQuiz();
        var next = $('#qNext', app); if (next) next.focus({ preventScroll: true });
      };
    });
    var nx = $('#qNext', app);
    if (nx) nx.onclick = function () {
      if (QZ.idx + 1 >= QZ.items.length) { finishQuiz(); return; }
      QZ.idx++; QZ.chosen = null; paintQuiz();
    };
  }
  function finishQuiz() {
    var secs = Math.round((Date.now() - QZ.startTs) / 1000);
    var k = dateKey(); var day = ensureDay(k);
    var age = quizAge(QZ.score, secs);
    var res = { score: QZ.score, total: QZ.items.length, seconds: secs, age: age, practice: QZ.practice, marks: QZ.marks.slice(), items: QZ.items.map(function (it) { return { menu: it.menu, kind: it.kind, icon: it.icon, a: it.a }; }), saved: false, already: false };
    if (!QZ.practice) {
      if (!day.quiz) { day.quiz = { score: QZ.score, total: 3, seconds: secs, age: age }; recordPlay(k); save(); res.saved = true; }
      else { res.already = true; }
    }
    go('quizResult', res);
  }
  function prevQuizBefore(k) {
    var keys = Object.keys(S.days).filter(function (x) { return x < k && S.days[x] && S.days[x].quiz; }).sort();
    if (!keys.length) return null;
    var pk = keys[keys.length - 1];
    return { k: pk, q: S.days[pk].quiz };
  }

  SCREENS.quizResult = function (p) {
    p = p || {};
    var k = dateKey();
    var res;
    if (p.fromDay) {
      var qz = (S.days[k] || {}).quiz;
      if (!qz) { go('home'); return; }
      res = { score: qz.score, total: qz.total, seconds: qz.seconds, age: qz.age, fromDay: true };
    } else res = p;
    var info = ageInfo(res.age);
    var deg = Math.round(clamp((90 - res.age) / 60, 0, 1) * 360);
    var prev = prevQuizBefore(k);
    var compareHtml = '';
    if (prev) {
      var diff = prev.q.age - res.age;
      var txt = diff > 0 ? '지난번(' + fmtShort(prev.k) + ')보다 ' + diff + '살 어려졌어요! 👏' : diff < 0 ? '지난번보다 ' + (-diff) + '살 많아졌어요. 내일 다시 도전해요!' : '지난번과 똑같아요! 매일 한 잔씩 이어가요 ☕';
      compareHtml = '<p class="age-msg" style="color:var(--primary-d)">' + txt + '</p>';
    }
    var html = '';
    html += '<div class="sub-hero"><button class="back-pill" data-go="home">← 다방으로</button><h2 class="sub-title">오늘의 두뇌 나이 ☕</h2><p class="sub-sub">' + fmtDateKo() + ' · 오늘의 두뇌체조 3잔</p></div>';
    html += '<div class="quiz-wrap">';
    html += '<div class="age-card">';
    html += '<div class="age-ring" style="--deg:' + deg + 'deg"><div class="in"><div class="val">' + res.age + '</div><div class="unit">세</div></div></div>';
    html += '<span class="age-label">' + info.emoji + ' 오늘의 두뇌 나이</span>';
    html += '<p class="age-msg">' + info.msg + '</p>';
    html += compareHtml;
    html += '<p class="age-note">재미로 보는 수치예요. 건강 상태를 진단하는 검사가 아니에요.</p>';
    html += '</div>';

    html += '<div class="kv-list">';
    if (res.items && res.marks) {
      res.items.forEach(function (it, i) {
        html += '<div class="kv"><span class="k">' + it.menu + ' · ' + it.kind + '</span><span class="v">' + (res.marks[i] ? '✅ 맞힘' : '❌ 정답 ' + esc(it.a)) + '</span></div>';
      });
    } else {
      html += '<div class="kv"><span class="k">☕ 모닝커피 · 🍵 쌍화차 · 🍃 녹차</span><span class="v">3문제 중 ' + res.score + '문제</span></div>';
    }
    html += '<div class="kv"><span class="k">푼 시간</span><span class="v">' + res.seconds + '초</span></div>';
    html += '<div class="kv"><span class="k">오늘 기록</span><span class="v">' + (res.practice ? '연습(저장 안 함)' : res.already ? '처음 결과로 저장됨' : '저장했어요 ✓') + '</span></div>';
    html += '</div>';

    if (res.practice) html += '<p class="age-note" style="margin-top:.6rem">연습 결과는 오늘 기록에 저장되지 않아요.</p>';

    html += '<a class="yt-inline" href="' + YT_URL + '" target="_blank" rel="noopener noreferrer"><span class="yt-ico" aria-hidden="true">▶</span><span>영상으로 20문제 더 풀기<small>추억퀴즈다방 유튜브 · 매주 월·수·금 새 퀴즈!</small></span><span class="arrow" aria-hidden="true">→</span></a>';

    html += '<div class="btn-stack">';
    html += '<button class="btn btn-primary" data-go="games">🎮 두뇌 활동 게임 하러 가기</button>';
    html += '<button class="btn btn-ghost" data-go="home">🏠 다방으로 돌아가기</button>';
    html += '</div></div>';
    app.innerHTML = html;
  };

  /* ══════════════════════ 두뇌 활동 게임 목록 ══════════════════════ */
  var GAME_LIST = [
    { id: 'memory', icon: '🃏', name: '카드 짝 맞추기', desc: '같은 그림 카드를 찾아보세요', badge: '중급', bg: 'linear-gradient(135deg,#F6C1A8,#E8956C)', bc: '#8A4526', bb: '#FBE6D8' },
    { id: 'number', icon: '🔢', name: '숫자 기억하기', desc: '숫자를 기억하고 맞춰보세요', badge: '중급', bg: 'linear-gradient(135deg,#F2B880,#E0904C)', bc: '#8A4F12', bb: '#FCEBD8' },
    { id: 'color', icon: '🎨', name: '색깔 & 모양', desc: '색깔과 모양을 맞춰보세요', badge: '초급', bg: 'linear-gradient(135deg,#9CC7A6,#6CA57E)', bc: '#2F6642', bb: '#E4F2E8' },
    { id: 'word', icon: '📖', name: '단어 연상', desc: '연관된 단어를 찾아보세요', badge: '초급', bg: 'linear-gradient(135deg,#BFAEDF,#9886C6)', bc: '#5A468C', bb: '#EFEAF9' },
    { id: 'math', icon: '🧮', name: '즐거운 계산', desc: '덧셈·뺄셈·곱셈을 풀어보세요', badge: '중급', bg: 'linear-gradient(135deg,#F5CC7E,#E5AC48)', bc: '#7E5608', bb: '#FCF1D4' },
    { id: 'picture', icon: '🖼️', name: '그림 이름 맞추기', desc: '그림을 보고 이름을 맞추세요', badge: '초급', bg: 'linear-gradient(135deg,#9CC5E0,#6FA5CB)', bc: '#2C5A80', bb: '#E4EFF8' }
  ];
  SCREENS.games = function () {
    var html = '<div class="sub-hero"><button class="back-pill" data-go="home">← 다방으로</button><h2 class="sub-title">두뇌 활동 게임 🎮</h2><p class="sub-sub">6가지 두뇌 놀이 중 마음에 드는 걸 골라 보세요</p></div>';
    html += '<div class="game-list">';
    GAME_LIST.forEach(function (g) {
      html += '<button class="game-card" data-game="' + g.id + '"><span class="gi" style="background:' + g.bg + '">' + g.icon + '</span><span class="gb"><span class="gn">' + g.name + ' <span class="badge" style="background:' + g.bb + ';color:' + g.bc + '">' + g.badge + '</span></span><span class="gd" style="display:block">' + g.desc + '</span></span><span class="ga" aria-hidden="true">›</span></button>';
    });
    html += '</div>';
    html += '<div class="tip-card" style="margin-top:1rem"><span class="tc-i">☕</span><div><div class="tc-t">사장님의 한마디</div><div class="tc-b">게임은 한 판 끝나면 점수가 자동으로 기록돼요. 하루에 1~2판이면 충분해요!</div></div></div>';
    html += '<div class="screen-pad" style="margin-top:1rem"><a class="yt-inline" href="' + YT_URL + '" target="_blank" rel="noopener noreferrer"><span class="yt-ico" aria-hidden="true">▶</span><span>영상으로 20문제 더 풀기<small>추억퀴즈다방 유튜브 · 매주 월·수·금 새 퀴즈!</small></span><span class="arrow" aria-hidden="true">→</span></a></div>';
    app.innerHTML = html;
    $all('[data-game]', app).forEach(function (b) { b.onclick = function () { go('game', { id: b.dataset.game }); }; });
  };

  /* 게임 공통: 결과 기록 */
  function finishGame(r) {
    var k = dateKey();
    S.totalGames = (S.totalGames || 0) + 1;
    recordPlay(k);
    var d = ensureDay(k);
    d.games = (d.games || 0) + 1;
    d.score = (d.score || 0) + r.score;
    d.max = (d.max || 0) + r.max;
    d.seconds = (d.seconds || 0) + (r.time || 0);
    save();
    go('result', r);
  }

  SCREENS.result = function (r) {
    r = r || { name: '두뇌 활동', score: 0, max: 1 };
    var pct = Math.round(r.score / r.max * 100);
    var tier;
    if (pct >= 80) tier = { label: '훌륭해요! 🌟', color: '#3F8A5A', bg: '#E7F3EA', msg: '정말 잘하셨어요! 오늘 두뇌가 반짝반짝해요.' };
    else if (pct >= 60) tier = { label: '잘하셨어요! 🌸', color: '#B85C38', bg: '#FBE9DC', msg: '멋지게 하셨어요! 조금만 더 하면 더 좋아져요.' };
    else if (pct >= 40) tier = { label: '좋아지고 있어요 💐', color: '#B07A14', bg: '#FFF6DC', msg: '꾸준히 하다 보면 금방 늘어요. 포기하지 마세요!' };
    else tier = { label: '또 도전해봐요! 🌱', color: '#6F5A9E', bg: '#F0EBF9', msg: '처음엔 누구나 어렵답니다. 함께 해봐요!' };
    var deg = clamp(pct, 0, 100) * 3.6;
    var scoreTxt = (r.key === 'memory') ? (r.score + '점 / ' + r.max + '점') : (r.score + '개 / ' + r.max + '개');
    var html = '';
    html += '<div class="res-hero"><div class="big">☕</div><h2>활동 완료!</h2><p>수고하셨어요 — 오늘의 한 잔, 잘 마셨어요</p></div>';
    html += '<div class="res-wrap">';
    html += '<div class="res-card" style="--rc:' + tier.color + '">';
    html += '<div class="ring" style="--deg:' + deg + 'deg;--rc:' + tier.color + '"><div class="in"><div class="val" style="color:' + tier.color + '">' + pct + '</div><div class="unit">점</div></div></div>';
    html += '<div class="res-label" style="background:' + tier.bg + ';color:' + tier.color + '">' + tier.label + '</div>';
    html += '<p class="res-msg">' + tier.msg + '</p>';
    html += '</div>';
    html += '<div class="kv-list">' +
      '<div class="kv"><span class="k">활동</span><span class="v">' + esc(r.name) + '</span></div>' +
      '<div class="kv"><span class="k">정답</span><span class="v">' + scoreTxt + '</span></div>' +
      '<div class="kv"><span class="k">소요 시간</span><span class="v">' + (r.time ? r.time + '초' : '-') + '</span></div>' +
      '</div>';
    html += '<a class="yt-inline" href="' + YT_URL + '" target="_blank" rel="noopener noreferrer"><span class="yt-ico" aria-hidden="true">▶</span><span>영상으로 20문제 더 풀기<small>추억퀴즈다방 유튜브 · 매주 월·수·금 새 퀴즈!</small></span><span class="arrow" aria-hidden="true">→</span></a>';
    html += '<div class="btn-stack">';
    html += '<button class="btn btn-primary" id="resAgain">🔄 다시 하기</button>';
    html += '<button class="btn btn-ghost" data-go="games">🎮 다른 활동</button>';
    html += '<button class="btn btn-plain" data-go="home">🏠 다방으로</button>';
    html += '</div></div>';
    app.innerHTML = html;
    var again = $('#resAgain', app);
    if (again) again.onclick = function () { go('game', { id: r.key }); };
  };

  /* 공용: 타이머 색 */
  function timerStyle(t) {
    if (t <= 3) return 'background:#FBE9E6;color:#B5382B';
    if (t <= 6) return 'background:#FFF6DC;color:#8A6212';
    return 'background:#E7F3EA;color:#22573A';
  }
  function subHero(backLabel, title, sub) {
    return '<div class="sub-hero"><button class="back-pill" data-back>← ' + backLabel + '</button><h2 class="sub-title">' + title + '</h2><p class="sub-sub">' + sub + '</p></div>';
  }

  /* ───────── 게임 1: 카드 짝 맞추기 ───────── */
  function mountMemory() {
    var EMOJIS = ['☕', '🍵', '🍰', '🍩', '🌰', '🌸', '📻', '🎵', '🍂', '🍓', '🌙', '⭐'];
    var pairs = 0, cards = [], first = null, lock = false, attempts = 0, matched = 0, startTs = 0, done = false;
    var LEVELS = [
      { label: '쉬움', pairs: 4, desc: '4쌍 (초급)', emoji: '😊', color: '#3F8A5A', bg: '#E7F3EA' },
      { label: '보통', pairs: 6, desc: '6쌍 (중급)', emoji: '🙂', color: '#B07A14', bg: '#FFF6DC' },
      { label: '어려움', pairs: 8, desc: '8쌍 (고급)', emoji: '🔥', color: '#B85C38', bg: '#FBE9DC' }
    ];
    function intro() {
      var html = '<div class="sub-hero"><button class="back-pill" data-go="games">← 두뇌 활동</button><h2 class="sub-title">카드 짝 맞추기 🃏</h2><p class="sub-sub">같은 그림 카드를 찾아보세요</p></div>';
      html += '<div class="game-screen"><p class="num-hint" style="margin-top:.6rem">난이도를 선택하세요</p><div class="pick-list">';
      LEVELS.forEach(function (l, i) {
        html += '<button class="pick-btn" data-lv="' + i + '"><span class="pi" style="background:' + l.bg + ';color:' + l.color + '">' + l.emoji + '</span><span><span class="pl" style="color:' + l.color + '">' + l.label + '</span><br><span class="pd">' + l.desc + '</span></span></button>';
      });
      html += '</div></div>';
      app.innerHTML = html;
      $all('[data-lv]', app).forEach(function (b) { b.onclick = function () { start(LEVELS[+b.dataset.lv].pairs); }; });
    }
    function start(n) {
      pairs = n; matched = 0; attempts = 0; first = null; lock = false; done = false; startTs = Date.now();
      var picks = seededShuffle(EMOJIS, (Date.now() % 99991) + 7).slice(0, n);
      var deck = picks.concat(picks).map(function (e, i) { return { id: i, emoji: e, flipped: false, matched: false }; });
      cards = seededShuffle(deck, (Date.now() % 77773) + 3);
      paint();
    }
    function paint() {
      var cols = pairs <= 4 ? 2 : pairs <= 6 ? 3 : 4;
      var html = '<div class="game-screen">';
      html += '<div class="game-head"><button class="round-btn" data-go="games" aria-label="두뇌 활동으로">←</button><div class="gh-mid"><div class="gh-title">카드 짝 맞추기 🃏</div><div class="gh-sub">맞춘 쌍: ' + matched + ' / ' + pairs + '</div></div><div class="score-badge">' + attempts + '번</div></div>';
      html += '<div class="progress-bar" style="margin-bottom:1rem"><div class="progress-fill" style="width:' + Math.round(matched / pairs * 100) + '%"></div></div>';
      html += '<div class="mem-grid" style="grid-template-columns:repeat(' + cols + ',1fr)">';
      cards.forEach(function (c) {
        var shown = c.flipped || c.matched;
        html += '<button class="mem-card ' + (c.matched ? 'matched' : c.flipped ? 'flipped' : '') + '" data-card="' + c.id + '" aria-label="' + (shown ? c.emoji + ' 카드' : '뒤집힌 카드') + '">' + (shown ? c.emoji : '?') + '</button>';
      });
      html += '</div>';
      html += '<p class="center" style="margin:1rem 0 0;color:var(--muted);font-weight:800;font-size:.95rem">남은 쌍: ' + (pairs - matched) + '개</p>';
      html += '</div>';
      app.innerHTML = html;
      $all('[data-card]', app).forEach(function (b) { b.onclick = function () { flip(+b.dataset.card); }; });
    }
    function flip(id) {
      if (lock || done) return;
      var c = null; for (var i = 0; i < cards.length; i++) if (cards[i].id === id) c = cards[i];
      if (!c || c.flipped || c.matched) return;
      c.flipped = true;
      if (first === null) { first = id; paint(); return; }
      attempts++;
      var a = null; for (var j = 0; j < cards.length; j++) if (cards[j].id === first) a = cards[j];
      if (a.emoji === c.emoji) {
        a.matched = true; c.matched = true; matched++; first = null;
        if (matched === pairs) {
          done = true;
          var secs = Math.round((Date.now() - startTs) / 1000);
          var score = Math.max(10, 100 - attempts * 2 - Math.floor(secs / 10));
          paint();
          after(600, function () { finishGame({ key: 'memory', name: '카드 짝 맞추기', score: score, max: 100, time: secs }); });
          return;
        }
        paint();
      } else {
        lock = true; paint();
        after(900, function () { a.flipped = false; c.flipped = false; first = null; lock = false; paint(); });
      }
    }
    intro();
  }

  /* ───────── 게임 2: 숫자 기억하기 ───────── */
  function mountNumber() {
    var TOTAL = 5;
    var round = 1, digits = 3, num = '', input = '', score = 0, wrong = false, phase = 'intro', showLeft = 0, startTs = 0, tickId = null;
    function clearTick() { if (tickId) { clearInterval(tickId); tickId = null; } }
    function genDigits(n) { var s = String(rndInt(1, 9)); for (var i = 1; i < n; i++) s += String(rnd(10)); return s; }
    function intro() {
      var html = '<div class="sub-hero"><button class="back-pill" data-go="games">← 두뇌 활동</button><h2 class="sub-title">숫자 기억하기 🔢</h2><p class="sub-sub">숫자를 기억하고 맞춰보세요</p></div>';
      html += '<div class="game-screen"><div class="rule-card"><div style="font-size:2.4rem;text-align:center">🔢</div><h3>게임 방법</h3><ul><li>화면에 숫자가 잠깐 보입니다</li><li>숫자가 사라지면 기억해서 입력하세요</li><li>총 ' + TOTAL + '라운드 진행됩니다</li><li>라운드마다 숫자가 길어집니다</li></ul></div>';
      html += '<button class="btn btn-primary" data-start>게임 시작! ☕</button></div>';
      app.innerHTML = html;
      $('[data-start]', app).onclick = begin;
    }
    function begin() { round = 1; digits = 3; score = 0; wrong = false; input = ''; startTs = Date.now(); newRound(); }
    function newRound() {
      num = genDigits(digits); input = ''; wrong = false; phase = 'show'; showLeft = Math.max(2, digits);
      paint();
      clearTick();
      tickId = every(1000, function () {
        showLeft--;
        var el = $('[data-showleft]', app); if (el) el.textContent = Math.max(0, showLeft);
        if (showLeft <= 0) { clearTick(); phase = 'input'; paint(); }
      });
    }
    function headHtml() {
      return '<div class="game-head"><button class="round-btn" data-go="games" aria-label="두뇌 활동으로">←</button><div class="gh-mid"><div class="gh-title">숫자 기억하기 🔢</div><div class="gh-sub">' + round + ' / ' + TOTAL + ' 라운드</div></div><div class="score-badge">' + round + '/' + TOTAL + ' 라운드</div></div>' +
        '<div class="progress-bar" style="margin-bottom:.8rem"><div class="progress-fill" style="width:' + Math.round((round - 1) / TOTAL * 100) + '%"></div></div>';
    }
    function paint() {
      var html = '<div class="game-screen">';
      if (phase === 'show') {
        html += headHtml();
        html += '<p class="center" style="font-weight:800;color:var(--muted);margin:.2rem 0 .6rem">잘 기억하세요! <b style="color:var(--primary-d);font-size:1.25rem" data-showleft>' + showLeft + '</b>초</p>';
        html += '<div class="num-show-card"><div class="num-show">' + num + '</div></div>';
        html += '<p class="num-hint">숫자가 사라지면 기억해서 입력해요 🌸</p>';
        html += '<p class="center" style="font-weight:800;color:var(--muted)">현재 점수: <b style="color:var(--primary-d);font-size:1.15rem">' + score + '점</b></p>';
      } else if (phase === 'ok') {
        html += '<div class="center" style="padding-top:3rem"><div style="font-size:3.4rem">✅</div><p style="font-size:1.5rem;font-weight:900;margin:.4rem 0">정답이에요! ☕</p><p style="color:var(--muted);font-weight:700">다음 숫자는 조금 더 길어져요</p></div>';
      } else {
        html += headHtml();
        html += '<p class="center" style="font-weight:800;color:var(--muted);margin:.2rem 0 .6rem">숫자를 기억해서 눌러 주세요 (' + num.length + '자리)</p>';
        html += '<div class="num-display ' + (wrong ? 'err' : '') + '"><div class="txt">' + (input || '<span class="ghost">' + '?'.repeat(num.length) + '</span>') + '</div></div>';
        if (wrong) html += '<p class="center" style="color:var(--red);font-weight:900;margin:.1rem 0 .6rem">❌ 틀렸어요! 정답: ' + num + '</p>';
        html += '<div class="keypad">';
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].forEach(function (key) {
          html += '<button class="key" data-key="' + key + '"' + (key === '' ? ' disabled' : '') + '>' + key + '</button>';
        });
        html += '</div>';
        html += '<button class="btn btn-primary" id="numOk" style="margin-top:.9rem;max-width:19rem;margin-left:auto;margin-right:auto;' + ((wrong || input.length >= num.length) ? '' : 'opacity:.45') + '"' + ((wrong || input.length >= num.length) ? '' : ' disabled') + '>' + (wrong ? '🔄 다시 시도' : '✅ 확인') + '</button>';
        if (wrong) html += '<button class="btn btn-plain" id="numSkip">다음으로 넘어가기 →</button>';
        html += '<p class="center" style="margin-top:.6rem;font-weight:800;color:var(--muted)">현재 점수: <b style="color:var(--primary-d);font-size:1.15rem">' + score + '점</b></p>';
      }
      html += '</div>';
      app.innerHTML = html;
      if (phase === 'input') {
        $all('[data-key]', app).forEach(function (b) {
          b.onclick = function () {
            var key = b.dataset.key; if (!key) return;
            if (wrong) return;
            if (key === '⌫') { input = input.slice(0, -1); paint(); return; }
            if (input.length < num.length) { input += key; paint(); }
          };
        });
        var okBtn = $('#numOk', app);
        if (okBtn) okBtn.onclick = function () { if (wrong) { wrong = false; input = ''; paint(); } else confirmAnswer(); };
        var skip = $('#numSkip', app);
        if (skip) skip.onclick = skipRound;
      }
    }
    function confirmAnswer() {
      if (input.length < num.length) return;
      if (input === num) {
        score++;
        if (round >= TOTAL) { finish(); return; }
        round++; digits = Math.min(digits + 1, 9);
        phase = 'ok'; paint();
        after(700, newRound);
      } else {
        wrong = true; paint();
      }
    }
    function skipRound() {
      wrong = false; input = '';
      if (round >= TOTAL) { finish(); return; }
      round++; digits = Math.max(3, digits - 1); newRound();
    }
    function finish() {
      var secs = Math.round((Date.now() - startTs) / 1000);
      finishGame({ key: 'number', name: '숫자 기억하기', score: score, max: TOTAL, time: secs });
    }
    intro();
  }

  /* ───────── 공용: 시간제 선택형 게임 엔진 (색깔·모양 / 단어 연상 / 계산 / 그림) ───────── */
  function mountTimed(cfg) {
    var idx = 0, score = 0, q = null, picked = null, chosenKey = null, timeLeft = cfg.seconds, tickId = null, startTs = 0;
    function clearTick() { if (tickId) { clearInterval(tickId); tickId = null; } }
    function paintIntro() {
      app.innerHTML = cfg.intro;
      var bk = $('[data-back]', app); if (bk) bk.onclick = function () { go('games'); };
      $all('[data-start]', app).forEach(function (b) { b.onclick = function () { if (cfg.onStart) cfg.onStart(b); begin(); }; });
    }
    function begin() { idx = 0; score = 0; startTs = Date.now(); nextQ(); }
    function nextQ() { q = cfg.build(); picked = null; chosenKey = null; timeLeft = cfg.seconds; paintQ(); startTick(); }
    function startTick() {
      clearTick();
      tickId = every(1000, function () {
        timeLeft--;
        var tl = $('[data-tl]', app); if (tl) tl.textContent = Math.max(0, timeLeft);
        var chip = $('[data-chip]', app); if (chip) chip.setAttribute('style', timerStyle(timeLeft));
        if (timeLeft <= 0) { clearTick(); choose(null); }
      });
    }
    function choose(o) {
      if (picked !== null) return;
      clearTick();
      chosenKey = o ? o.k : null;
      picked = (o && o.k === q.answer) ? 'correct' : 'wrong';
      if (picked === 'correct') score++;
      paintQ();
      after(cfg.hold || 1200, function () {
        idx++;
        if (idx >= cfg.total) finish(); else nextQ();
      });
    }
    function finish() {
      var secs = Math.round((Date.now() - startTs) / 1000);
      finishGame({ key: cfg.key, name: cfg.name, score: score, max: cfg.total, time: secs });
    }
    function paintQ() {
      var html = '<div class="game-screen">';
      html += '<div class="game-head"><button class="round-btn" data-go="games" aria-label="두뇌 활동으로">←</button><div class="gh-mid"><div class="gh-title">' + cfg.name + ' ' + cfg.icon + '</div><div class="gh-sub">' + (idx + 1) + ' / ' + cfg.total + ' 문제</div></div><div class="score-badge">' + score + '점</div></div>';
      html += '<div class="progress-bar" style="margin-bottom:.8rem"><div class="progress-fill" style="width:' + Math.round(idx / cfg.total * 100) + '%"></div></div>';
      html += '<div class="timer-row"><span class="timer-chip" data-chip style="' + timerStyle(timeLeft) + '">⏱️ <b data-tl>' + Math.max(0, timeLeft) + '</b>초</span></div>';
      html += cfg.card(q, picked, chosenKey);
      html += '<p style="font-size:1.2rem;font-weight:900;text-align:center;margin:.2rem 0 .7rem">' + cfg.prompt(q) + '</p>';
      html += '<div class="' + (cfg.grid ? 'opt-grid' : 'opts') + '">';
      q.opts.forEach(function (o) {
        var cls = '';
        if (picked) { cls = o.k === q.answer ? 'correct' : (o.k === chosenKey ? 'wrong' : 'dim'); }
        html += '<button class="opt ' + (cfg.big ? 'big ' : '') + cls + '" data-opt="' + esc(o.k) + '"' + (picked ? ' disabled' : '') + '>' + (cfg.optHtml ? cfg.optHtml(q, o) : esc(o.label)) + '</button>';
      });
      html += '</div></div>';
      app.innerHTML = html;
      $all('[data-opt]', app).forEach(function (b) {
        b.onclick = function () {
          var o = null; for (var i = 0; i < q.opts.length; i++) if (String(q.opts[i].k) === b.dataset.opt) o = q.opts[i];
          choose(o);
        };
      });
      if (cfg.afterPaint) cfg.afterPaint(q, picked);
    }

    paintIntro();

    // 공개 메서드(외부에서 시작 상태 조절용)
    return { begin: begin };
  }

  /* ───────── 게임 3: 색깔 & 모양 ───────── */
  var COLORS = [
    { name: '빨강', hex: '#D9483B' }, { name: '파랑', hex: '#3A7BC8' }, { name: '초록', hex: '#2E9B63' },
    { name: '노랑', hex: '#D9A514' }, { name: '보라', hex: '#8E57B8' }, { name: '주황', hex: '#E07B2E' }
  ];
  var SHAPES = [
    { name: '원', svg: function (c) { return '<circle cx="50" cy="50" r="44" fill="' + c + '"/>'; } },
    { name: '세모', svg: function (c) { return '<polygon points="50,8 92,90 8,90" fill="' + c + '"/>'; } },
    { name: '네모', svg: function (c) { return '<rect x="8" y="8" width="84" height="84" rx="6" fill="' + c + '"/>'; } },
    { name: '별', svg: function (c) { return '<polygon points="50,5 61,35 95,35 68,57 79,91 50,70 21,91 32,57 5,35 39,35" fill="' + c + '"/>'; } }
  ];
  function shapeSvg(si, hex, remSize) {
    return '<svg viewBox="0 0 100 100" width="' + remSize + 'rem" height="' + remSize + 'rem" style="width:' + remSize + 'rem;height:' + remSize + 'rem;max-width:100%" aria-hidden="true">' + SHAPES[si].svg(hex) + '</svg>';
  }
  function makeColorQ() {
    var ci = rnd(COLORS.length), si = rnd(SHAPES.length);
    var type = Math.random() < 0.5 ? 'color' : 'shape';
    var ans = type === 'color' ? COLORS[ci].name : SHAPES[si].name;
    var pool = (type === 'color' ? COLORS : SHAPES).map(function (x) { return x.name; }).filter(function (n) { return n !== ans; });
    var opts = shuffle(pool).slice(0, 3).map(function (n) { return { k: n, label: n, dot: type === 'color' ? (COLORS.filter(function (c) { return c.name === n; })[0] || {}).hex : null }; });
    opts.push({ k: ans, label: ans, dot: type === 'color' ? COLORS[ci].hex : null });
    return { ci: ci, si: si, type: type, answer: ans, opts: shuffle(opts) };
  }
  function mountColor() {
    var preview = SHAPES.map(function (s, i) { return '<div class="sp">' + shapeSvg(i, COLORS[i % COLORS.length].hex, 2.4) + s.name + '</div>'; }).join('');
    mountTimed({
      key: 'color', name: '색깔 & 모양', icon: '🎨', total: 8, seconds: 10, grid: true,
      intro: '<div class="sub-hero"><button class="back-pill" data-back>← 두뇌 활동</button><h2 class="sub-title">색깔 &amp; 모양 🎨</h2><p class="sub-sub">색깔과 모양을 맞춰보세요</p></div>' +
        '<div class="game-screen"><div class="shape-preview">' + preview + '</div>' +
        '<div class="rule-card"><h3>게임 방법</h3><ul><li>도형의 색깔 또는 모양을 맞추세요</li><li>10초 안에 답을 선택해야 해요</li><li>총 8문제입니다</li></ul></div>' +
        '<button class="btn btn-primary" data-start>게임 시작! 🎨</button></div>',
      build: makeColorQ,
      prompt: function (q) { return q.type === 'color' ? '이 도형의 색깔은?' : '이 도형의 모양은?'; },
      hold: 1050,
      card: function (q, picked, chosenKey) {
        var cap = picked === 'correct' ? '✅ 정답!' : (chosenKey === null ? '⏰ 시간 초과! 정답: ' : '❌ 오답! 정답: ') + esc(q.answer);
        return '<div class="q-figure ' + (picked || '') + '">' + shapeSvg(q.si, COLORS[q.ci].hex, 6.8) +
          (picked ? '<div class="fig-caption ' + (picked === 'correct' ? 'ok' : 'no') + '">' + cap + '</div>' : '') + '</div>';
      },
      optHtml: function (q, o) { return (o.dot ? '<span class="color-dot" style="background:' + o.dot + '"></span>' : '') + esc(o.label); }
    });
  }

  /* ───────── 게임 4: 단어 연상 ───────── */
  var WORD_ITEMS = [
    { word: '🍎 사과', hint: '과일', opts: ['배 🍐', '당근 🥕', '오이 🥒', '고추 🌶️'], answer: '배 🍐', ex: '사과와 배는 모두 과일이에요.' },
    { word: '🐕 강아지', hint: '동물', opts: ['고양이 🐈', '자동차 🚗', '책 📚', '연필 ✏️'], answer: '고양이 🐈', ex: '강아지와 고양이는 모두 동물이에요.' },
    { word: '🌸 봄', hint: '계절', opts: ['여름 ☀️', '겨울 ❄️', '가을 🍂', '편지 ✉️'], answer: '여름 ☀️', ex: '봄 다음에 오는 계절은 여름이에요.' },
    { word: '🏊 수영', hint: '운동', opts: ['자전거 🚲', '요리 🍳', '그림 🎨', '독서 📖'], answer: '자전거 🚲', ex: '수영과 자전거는 몸을 움직이는 운동이에요.' },
    { word: '☕ 커피', hint: '음료', opts: ['차 🍵', '사과 🍎', '빵 🍞', '국수 🍜'], answer: '차 🍵', ex: '커피와 차는 모두 마시는 음료예요.' },
    { word: '📚 책', hint: '공부', opts: ['연필 ✏️', '자동차 🚗', '침대 🛏️', '꽃 🌷'], answer: '연필 ✏️', ex: '책을 읽고 공부할 때 연필을 써요.' },
    { word: '🌙 달', hint: '하늘', opts: ['별 ⭐', '물고기 🐟', '꽃 🌸', '나무 🌳'], answer: '별 ⭐', ex: '달과 별은 모두 하늘에 있어요.' },
    { word: '🍚 밥', hint: '식사', opts: ['국 🍲', '자전거 🚲', '우산 ☂️', '신발 👟'], answer: '국 🍲', ex: '밥과 국은 한 끼 식사로 함께 먹어요.' },
    { word: '🔴 빨강', hint: '색깔', opts: ['파랑 🔵', '원 ⭕', '삼각형 🔺', '별 ⭐'], answer: '파랑 🔵', ex: '빨강과 파랑은 모두 색깔이에요.' },
    { word: '🎵 음악', hint: '예술', opts: ['그림 🎨', '돌 🪨', '물 💧', '불 🔥'], answer: '그림 🎨', ex: '음악과 그림은 모두 예술이에요.' }
  ];
  function mountWord() {
    var queue = [];
    mountTimed({
      key: 'word', name: '단어 연상', icon: '📖', total: WORD_ITEMS.length, seconds: 15, hold: 1200,
      intro: '<div class="sub-hero"><button class="back-pill" data-back>← 두뇌 활동</button><h2 class="sub-title">단어 연상 📖</h2><p class="sub-sub">연관된 단어를 찾아보세요</p></div>' +
        '<div class="game-screen"><div class="rule-card"><div style="font-size:2.4rem;text-align:center">📝</div><h3>게임 방법</h3><ul><li>단어를 보고 연관된 것을 고르세요</li><li>15초 안에 답을 선택해야 해요</li><li>총 10문제입니다</li></ul>' +
        '<div style="margin-top:.8rem;background:#F5EFE4;border-radius:.9rem;padding:.7rem .8rem"><div style="font-size:.82rem;font-weight:900;color:var(--primary-d)">예시)</div><div style="font-weight:700;color:var(--ink-2)">🍎 사과 → 과일 → 🍐 배</div></div></div>' +
        '<button class="btn btn-primary" data-start>게임 시작! ☕</button></div>',
      onStart: function () { queue = shuffle(WORD_ITEMS); },
      build: function () {
        var it = queue.shift();
        return { word: it.word, hint: it.hint, answer: it.answer, ex: it.ex, opts: shuffle(it.opts).map(function (o) { return { k: o, label: o }; }) };
      },
      prompt: function () { return '와 연관된 것은?'; },
      card: function (q, picked, chosenKey) {
        var tail = '<div class="tail">와 연관된 것은?</div>';
        if (picked) {
          var ok = picked === 'correct';
          tail = '<div style="font-size:1.02rem;font-weight:900;margin-top:.25rem">' + (ok ? '✅ 정답! ' + esc(q.ex || '') : (chosenKey === null ? '⏰ 시간 초과! 정답: ' : '❌ 오답! 정답: ') + esc(q.answer) + (q.ex ? ' · ' + esc(q.ex) : '')) + '</div>';
        }
        return '<div class="word-card"><div class="hint">힌트: ' + esc(q.hint) + '</div><div class="word">' + esc(q.word) + '</div>' + tail + '</div>';
      }
    });
  }

  /* ───────── 게임 5: 즐거운 계산 ───────── */
  function genMath(lv) {
    var a, b, op, ans;
    if (lv === 1) { op = '+'; a = rndInt(1, 9); b = rndInt(1, 9); ans = a + b; }
    else if (lv === 2) {
      if (Math.random() < 0.5) { op = '+'; a = rndInt(10, 49); b = rndInt(10, 49); ans = a + b; }
      else { op = '-'; a = rndInt(20, 99); b = rndInt(10, Math.min(a - 1, 49)); ans = a - b; }
    } else {
      var r = Math.random();
      if (r < 0.34) { op = '+'; a = rndInt(10, 89); b = rndInt(10, 49); ans = a + b; }
      else if (r < 0.67) { op = '-'; a = rndInt(30, 99); b = rndInt(10, Math.min(a - 1, 49)); ans = a - b; }
      else { op = '×'; a = rndInt(2, 9); b = rndInt(2, 9); ans = a * b; }
    }
    var set = { }; set[ans] = 1; var cnt = 1;
    var near = [ans + 1, ans - 1, ans + 2, ans - 2, ans + 3, ans - 3, ans + 10, ans - 10, ans + 5, ans - 5, ans + 11, ans - 11];
    var guard = 0;
    while (cnt < 4 && guard++ < 80) {
      var cand;
      if (Math.random() < 0.65) { var good = near.filter(function (x) { return x > 0 && !set[x]; }); if (!good.length) continue; cand = good[rnd(good.length)]; }
      else { var span = Math.max(3, Math.min(15, ans)); cand = ans + rndInt(-span, span); }
      if (cand > 0 && cand !== ans && !set[cand]) { set[cand] = 1; cnt++; }
    }
    var add = 1; while (cnt < 4) { var w = ans + (add++) * 7 + 3; if (!set[w]) { set[w] = 1; cnt++; } }
    var vals = Object.keys(set).map(Number);
    var opts = shuffle(vals.map(function (v) { return { k: String(v), label: String(v) }; }));
    return { a: a, b: b, op: op, answer: String(ans), expr: a + ' ' + op + ' ' + b + ' = ?', opts: opts };
  }
  function mountMath() {
    var lv = 1;
    var picks = [
      { lv: 1, label: '쉬움', desc: '한 자리 덧셈', emoji: '😊', color: '#3F8A5A', bg: '#E7F3EA' },
      { lv: 2, label: '보통', desc: '두 자리 덧셈·뺄셈', emoji: '🙂', color: '#B07A14', bg: '#FFF6DC' },
      { lv: 3, label: '어려움', desc: '덧셈·뺄셈·곱셈', emoji: '🔥', color: '#B85C38', bg: '#FBE9DC' }
    ];
    var intro = '<div class="sub-hero"><button class="back-pill" data-back>← 두뇌 활동</button><h2 class="sub-title">즐거운 계산 🧮</h2><p class="sub-sub">덧셈·뺄셈·곱셈을 풀어보세요</p></div><div class="game-screen"><p class="num-hint" style="margin-top:.6rem">난이도를 선택하세요</p><div class="pick-list">';
    picks.forEach(function (p) {
      intro += '<button class="pick-btn" data-start data-lv="' + p.lv + '"><span class="pi" style="background:' + p.bg + ';color:' + p.color + '">' + p.emoji + '</span><span><span class="pl" style="color:' + p.color + '">' + p.label + '</span><br><span class="pd">' + p.desc + '</span></span></button>';
    });
    intro += '</div></div>';
    mountTimed({
      key: 'math', name: '즐거운 계산', icon: '🧮', total: 10, seconds: 15, grid: true, big: true, hold: 1100,
      intro: intro,
      onStart: function (btn) { lv = +btn.dataset.lv || 1; },
      build: function () { return genMath(lv); },
      prompt: function () { return '정답을 골라 보세요'; },
      card: function (q, picked, chosenKey) {
        return '<div class="math-card ' + (picked || '') + '"><div class="expr">' + q.expr + '</div>' +
          (picked ? '<div class="ans">' + (picked === 'correct' ? '✅ 정답!' : (chosenKey === null ? '⏰ 시간 초과! ' : '❌ ') + '정답: ' + esc(q.answer)) + '</div>' : '') + '</div>';
      },
      optHtml: function (q, o) { return esc(o.label); }
    });
  }

  /* ───────── 게임 6: 그림 이름 맞추기 ───────── */
  var PIC_ITEMS = [
    { emoji: '🍎', name: '사과', choices: ['사과', '배', '딸기', '포도'] },
    { emoji: '🐕', name: '강아지', choices: ['고양이', '강아지', '토끼', '새'] },
    { emoji: '🚗', name: '자동차', choices: ['자전거', '버스', '자동차', '기차'] },
    { emoji: '✈️', name: '비행기', choices: ['배', '헬리콥터', '비행기', '로켓'] },
    { emoji: '🌸', name: '꽃', choices: ['꽃', '나무', '풀', '잎'] },
    { emoji: '📚', name: '책', choices: ['공책', '책', '신문', '잡지'] },
    { emoji: '⌚', name: '시계', choices: ['시계', '반지', '목걸이', '안경'] },
    { emoji: '🎸', name: '기타', choices: ['피아노', '바이올린', '기타', '드럼'] },
    { emoji: '🏀', name: '농구공', choices: ['야구공', '축구공', '농구공', '테니스공'] },
    { emoji: '🌙', name: '달', choices: ['해', '별', '달', '구름'] },
    { emoji: '🍕', name: '피자', choices: ['피자', '햄버거', '떡볶이', '라면'] },
    { emoji: '🦁', name: '사자', choices: ['호랑이', '사자', '곰', '코끼리'] }
  ];
  function mountPicture() {
    var queue = [];
    mountTimed({
      key: 'picture', name: '그림 이름 맞추기', icon: '🖼️', total: PIC_ITEMS.length, seconds: 20,
      intro: '<div class="sub-hero"><button class="back-pill" data-back>← 두뇌 활동</button><h2 class="sub-title">그림 이름 맞추기 🖼️</h2><p class="sub-sub">그림을 보고 이름을 맞추세요</p></div>' +
        '<div class="game-screen"><div class="rule-card"><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:.4rem;font-size:2rem;text-align:center;margin-bottom:.8rem">' + PIC_ITEMS.slice(0, 8).map(function (p) { return '<span>' + p.emoji + '</span>'; }).join('') + '</div><h3>게임 방법</h3><ul><li>그림을 보고 이름을 맞추세요</li><li>20초 안에 답을 선택해야 해요</li><li>그림을 누르면 크게 볼 수 있어요</li><li>총 12문제입니다</li></ul></div>' +
        '<button class="btn btn-primary" data-start>게임 시작! 🖼️</button></div>',
      onStart: function () { queue = shuffle(PIC_ITEMS); },
      build: function () {
        var it = queue.shift();
        return { emoji: it.emoji, name: it.name, answer: it.name, opts: shuffle(it.choices).map(function (c) { return { k: c, label: c }; }) };
      },
      prompt: function () { return '이 그림의 이름은?'; },
      card: function (q, picked, chosenKey) {
        var cap = picked === 'correct' ? '✅ 정답!' : (chosenKey === null ? '⏰ 시간 초과! 정답: ' : '❌ 오답! 정답: ') + esc(q.name);
        return '<button class="pic-figure ' + (picked || '') + '" data-zoom aria-label="그림 크게 보기"><span class="emoji">' + q.emoji + '</span>' +
          (picked ? '<div class="fig-caption ' + (picked === 'correct' ? 'ok' : 'no') + '">' + cap + '</div>' : '<span class="tip">🔍 크게 보려면 눌러 보세요</span>') + '</button>';
      },
      afterPaint: function (q) {
        var z = $('[data-zoom]', app);
        if (z) z.onclick = function () {
          var ov = document.createElement('div'); ov.className = 'zoom'; ov.innerHTML = '<span>' + q.emoji + '</span>';
          ov.onclick = function () { ov.remove(); }; document.body.appendChild(ov);
        };
      }
    });
  }

  SCREENS.game = function (params) {
    var id = params && params.id;
    if (id === 'memory') mountMemory();
    else if (id === 'number') mountNumber();
    else if (id === 'color') mountColor();
    else if (id === 'word') mountWord();
    else if (id === 'math') mountMath();
    else if (id === 'picture') mountPicture();
    else go('games');
  };

  /* ══════════════════════ 마음 건강 확인 (MMSE 스타일) ══════════════════════ */
  function mmseQuestions() {
    var now = new Date();
    var y = now.getFullYear(), m = now.getMonth() + 1;
    var season = (m >= 3 && m <= 5) ? '봄' : (m >= 6 && m <= 8) ? '여름' : (m >= 9 && m <= 11) ? '가을' : '겨울';
    var wd = DOW_KO[now.getDay()] + '요일';
    return [
      { cat: '지남력', q: '오늘은 몇 년도입니까?', type: 'number', a: String(y), pts: 1 },
      { cat: '지남력', q: '지금 계절은 무엇입니까?', type: 'choice', choices: ['봄', '여름', '가을', '겨울'], a: season, pts: 1 },
      { cat: '지남력', q: '오늘은 무슨 요일입니까?', type: 'choice', choices: ['월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일'], a: wd, pts: 1 },
      { cat: '지남력', q: '지금 계신 곳은 어디입니까?\n\n‘집’, ‘병원’처럼 지금 계신 곳을 말씀해 보셨으면 ‘예’를 눌러 주세요.', type: 'yn', yes: '말했어요', pts: 1 },
      { cat: '기억 등록', q: '다음 3개 단어를 기억해 주세요:\n\n🌸 봄꽃  /  ☕ 커피  /  🐦 새\n\n잘 기억하셨나요?', type: 'yn', yes: '기억했어요', pts: 3 },
      { cat: '주의집중', q: '100에서 7을 빼면 얼마인가요?', type: 'number', a: '93', pts: 1 },
      { cat: '주의집중', q: '93에서 7을 빼면 얼마인가요?', type: 'number', a: '86', pts: 1 },
      { cat: '주의집중', q: '86에서 7을 빼면 얼마인가요?', type: 'number', a: '79', pts: 1 },
      { cat: '기억 회상', q: '아까 기억한 첫 번째 단어는 무엇이었나요?', type: 'choice', choices: ['봄꽃', '장미', '튤립', '국화'], a: '봄꽃', pts: 1 },
      { cat: '기억 회상', q: '아까 기억한 두 번째 단어는 무엇이었나요?', type: 'choice', choices: ['주스', '물', '커피', '차'], a: '커피', pts: 1 },
      { cat: '기억 회상', q: '아까 기억한 세 번째 단어는 무엇이었나요?', type: 'choice', choices: ['나비', '새', '물고기', '강아지'], a: '새', pts: 1 },
      { cat: '언어', q: '이것은 무엇인가요?', emoji: '✏️', type: 'choice', choices: ['연필', '볼펜', '사인펜', '크레파스'], a: '연필', pts: 1 },
      { cat: '언어', q: '“간장 공장 공장장”을\n따라 말할 수 있으면 “예”를 눌러 주세요.', type: 'yn', yes: '따라 했어요', pts: 1 },
      { cat: '지시 따르기', q: '다음을 따라해 주세요:\n“눈을 감으세요”\n→ 눈을 감았다가 뜨셨으면 “예”를 눌러 주세요.', type: 'yn', yes: '했어요', pts: 1 },
      { cat: '지시 따르기', q: '“오른손을 들어 주세요”\n→ 오른손을 드셨으면 “예”를 눌러 주세요.', type: 'yn', yes: '들었어요', pts: 1 }
    ];
  }
  var MM = null;
  function mmseMax() { return MM.qs.reduce(function (s, q) { return s + q.pts; }, 0); }
  function mmseIntro() {
    MM = { qs: mmseQuestions(), ans: {}, idx: 0, startTs: 0 };
    var last = S.mmse && S.mmse.length ? S.mmse[0] : null;
    var html = '<div class="sub-hero"><button class="back-pill" data-go="home">← 다방으로</button><h2 class="sub-title">마음 건강 확인 🌼</h2><p class="sub-sub">간이 인지 기능 검사 (MMSE 스타일)</p></div>';
    html += '<div class="quiz-wrap">';
    html += '<div class="mm-info"><h3>📋 검사 안내</h3><ul><li>총 15문항 / ' + mmseMax() + '점 만점</li><li>약 5~10분 걸려요</li><li>조용하고 편안한 곳에서 해 주세요</li><li>천천히 생각하고 편하게 답해 주세요 🌸</li></ul></div>';
    html += '<div class="mm-note"><b>⚠️ 꼭 알아 두세요</b><br>이 검사는 의료적 진단이 아닌 <b>참고용</b>이에요. 정확한 진단은 꼭 전문 의료기관에서 받아 주세요.</div>';
    if (last) html += '<div class="kv-list" style="margin:0 0 1rem"><div class="kv"><span class="k">지난 검사 (' + fmtShort(last.d) + ')</span><span class="v">' + last.score + ' / ' + last.max + '점 · ' + esc(last.label) + '</span></div></div>';
    html += '<button class="btn btn-primary" id="mmStart">검사 시작하기 🌸</button>';
    html += '</div>';
    app.innerHTML = html;
    $('#mmStart', app).onclick = function () { MM.ans = {}; MM.idx = 0; MM.startTs = Date.now(); mmseAsk(); };
  }
  function mmseAsk() {
    var q = MM.qs[MM.idx], total = MM.qs.length;
    var html = '<div class="game-screen">';
    html += '<div class="mm-head"><button class="round-btn" id="mmBack" aria-label="그만두기">←</button><div class="mm-progress"><div class="mm-cat">' + q.cat + ' · ' + (MM.idx + 1) + ' / ' + total + '</div><div class="progress-bar"><div class="progress-fill" style="width:' + Math.round(MM.idx / total * 100) + '%"></div></div></div></div>';
    html += '<div class="mm-qcard"><div class="mm-qno">Q' + (MM.idx + 1) + '. ' + q.cat + '</div>' + (q.emoji ? '<div class="q-big-emoji" aria-hidden="true">' + q.emoji + '</div>' : '') + '<div class="mm-q">' + esc(q.q) + '</div></div>';
    if (q.type === 'choice') {
      html += '<div class="mm-choices">';
      q.choices.forEach(function (c, i) { html += '<button class="opt" data-mm="' + esc(c) + '"><span class="num">' + (i + 1) + '</span>' + esc(c) + '</button>'; });
      html += '</div>';
    } else if (q.type === 'number') {
      html += '<input class="mm-input" id="mmInput" type="text" inputmode="numeric" autocomplete="off" placeholder="숫자로 답해 주세요" aria-label="답 입력"><button class="btn btn-primary" id="mmOk" style="margin-top:.75rem">확인 →</button>';
    } else if (q.type === 'yn') {
      html += '<div class="mm-yn-row"><button class="btn btn-primary" data-yn="1">✅ ' + esc(q.yes || '예') + '</button><button class="btn btn-ghost" data-yn="0">아니오</button></div>';
    }
    html += '</div>';
    app.innerHTML = html;
    $('#mmBack', app).onclick = function () { go('mmse'); };
    $all('[data-mm]', app).forEach(function (b) { b.onclick = function () { mmseAnswer(b.dataset.mm); }; });
    $all('[data-yn]', app).forEach(function (b) { b.onclick = function () { mmseAnswer(b.dataset.yn === '1'); }; });
    var inp = $('#mmInput', app), ok = $('#mmOk', app);
    if (inp && ok) {
      ok.onclick = function () { var v = inp.value.replace(/[^0-9]/g, ''); if (!v) { inp.focus(); return; } mmseAnswer(v); };
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') ok.click(); });
      setTimeout(function () { try { inp.focus(); } catch (e) { } }, 120);
    }
  }
  function mmseAnswer(val) {
    MM.ans[MM.idx] = val;
    MM.idx++;
    if (MM.idx >= MM.qs.length) mmseFinish(); else mmseAsk();
  }
  function mmseFinish() {
    var score = 0;
    MM.qs.forEach(function (q, i) {
      var v = MM.ans[i];
      if (q.type === 'yn') { if (v === true) score += q.pts; return; }
      var norm = function (x) { return String(x == null ? '' : x).replace(/[^0-9가-힣A-Za-z]/g, '').toLowerCase(); };
      var a = norm(v), b = norm(q.a);
      if (a !== '' && a === b) score += q.pts;
    });
    var max = mmseMax();
    var pct = Math.round(score / max * 100);
    var tier;
    if (pct >= 80) tier = { label: '정상 범위', color: '#2F6B45', bg: '#E7F3EA', desc: '기억력과 집중력이 잘 유지되고 있어요. 앞으로도 추억다방에서 즐겁게 두뇌체조 해요!' };
    else if (pct >= 60) tier = { label: '경도 주의', color: '#8A6212', bg: '#FFF6DC', desc: '조금 신경 써 주시면 좋아요. 꾸준한 두뇌 활동이 큰 도움이 돼요!' };
    else tier = { label: '전문의 상담 권장', color: '#B5382B', bg: '#FBE9E6', desc: '가까운 병원이나 보건소에서 상담받아 보시길 권해 드려요. 이 결과는 참고용이에요.' };
    var k = dateKey();
    var prev = (S.mmse && S.mmse.length) ? S.mmse[0] : null;
    S.mmse.unshift({ d: k, score: score, max: max, pct: pct, label: tier.label });
    if (S.mmse.length > 30) S.mmse.length = 30;
    ensureDay(k).mmse = { score: score, max: max, label: tier.label };
    save();
    var secs = Math.round((Date.now() - MM.startTs) / 1000);
    var deg = Math.round(clamp(pct, 0, 100) * 3.6);
    var html = '<div class="sub-hero"><button class="back-pill" data-go="home">← 다방으로</button><h2 class="sub-title">마음 건강 확인 🌼</h2><p class="sub-sub">검사 완료 · ' + fmtDateKo() + '</p></div>';
    html += '<div class="quiz-wrap">';
    html += '<div class="mm-res-card" style="--rc:' + tier.color + '">';
    html += '<div style="font-size:2.4rem;line-height:1.1">🌸</div><div style="font-size:1.3rem;font-weight:900;margin:.2rem 0 .5rem">검사 완료! 수고하셨어요</div>';
    html += '<div class="ring" style="--deg:' + deg + 'deg;--rc:' + tier.color + '"><div class="in"><div class="val" style="color:' + tier.color + '">' + score + '</div><div class="unit">/ ' + max + '점</div></div></div>';
    html += '<span class="res-label" style="background:' + tier.bg + ';color:' + tier.color + '">' + tier.label + '</span>';
    html += '<p class="res-msg">' + tier.desc + '</p>';
    html += '<p class="mm-pct" style="margin-top:.5rem">' + max + '점 중 ' + score + '점 (' + pct + '%) · ' + secs + '초</p>';
    html += '</div>';
    if (prev) html += '<div class="kv-list"><div class="kv"><span class="k">지난 검사 (' + fmtShort(prev.d) + ')</span><span class="v">' + prev.score + ' / ' + prev.max + '점 · ' + esc(prev.label) + '</span></div></div>';
    html += '<div class="mm-note" style="margin-top:1rem"><b>⚠️ 참고용이에요</b><br>이 검사는 의료적 진단이 아니에요. 기억이나 일상생활이 걱정되면 꼭 전문 의료기관에서 상담받아 주세요.</div>';
    html += '<div class="btn-stack"><button class="btn btn-primary" data-go="home">🏠 다방으로 돌아가기</button><button class="btn btn-ghost" data-go="diary">📔 마음 한 줄 기록하기</button></div>';
    html += '</div>';
    app.innerHTML = html;
  }
  SCREENS.mmse = function () { mmseIntro(); };

  /* ══════════════════════ 마음 한 줄 기록 (기분·일기·감사·달력) ══════════════════════ */
  var DD = null;
  SCREENS.diary = function (params) {
    var now = new Date();
    DD = { view: dateKey(now), y: now.getFullYear(), m: now.getMonth() };
    paintDiary();
    if (params && params.focus === 'thanks') {
      setTimeout(function () {
        var el = document.getElementById('ddThanks');
        if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); var f = document.getElementById('ddTh0'); if (f) { try { f.focus({ preventScroll: true }); } catch (e) { } } }
      }, 150);
    }
  };
  function paintDiary() {
    var now = new Date(), today = dateKey(now);
    var y = DD.y, m = DD.m;
    var first = new Date(y, m, 1);
    var startDow = first.getDay();
    var daysIn = new Date(y, m + 1, 0).getDate();
    var prevMonthDisabled = (y > now.getFullYear()) || (y === now.getFullYear() && m >= now.getMonth());

    var cal = '<div class="cal"><div class="cal-top"><button class="cal-nav" id="calPrev" aria-label="이전 달">‹</button><div class="cal-title">' + y + '년 ' + (m + 1) + '월</div><button class="cal-nav" id="calNext" aria-label="다음 달"' + (prevMonthDisabled ? ' disabled' : '') + '>›</button></div><div class="cal-grid">';
    ['일', '월', '화', '수', '목', '금', '토'].forEach(function (d, i) { cal += '<div class="cal-dow ' + (i === 0 ? 'sun' : i === 6 ? 'sat' : '') + '">' + d + '</div>'; });
    for (var i = 0; i < startDow; i++) cal += '<div class="cal-cell empty"></div>';
    for (var d = 1; d <= daysIn; d++) {
      var key = y + '-' + pad2(m + 1) + '-' + pad2(d);
      var rec = S.days[key] || {};
      var has = hasAnyRecord(rec);
      var mo = moodObj(rec.mood);
      var dot = rec.games || rec.quiz || rec.mmse || rec.breath;
      cal += '<button class="cal-cell ' + (has ? 'has ' : '') + (key === today ? 'today ' : '') + (key === DD.view ? 'sel' : '') + '" data-day="' + key + '"' + (key > today ? ' disabled' : '') + ' aria-label="' + fmtShort(key) + (has ? ' 기록 있음' : '') + '"><span class="dnum">' + d + '</span><span class="dmark">' + (mo ? mo.e : '') + '</span>' + (dot ? '<span class="ddot"></span>' : '') + '</button>';
    }
    cal += '</div><div class="cal-legend"><span>😊 기분</span><span>• 활동한 날</span><span>테두리 = 오늘</span></div></div>';

    var detail = '';
    if (DD.view === today) {
      var r = ensureDay(today); if (!r.thanks || !Array.isArray(r.thanks)) r.thanks = ['', '', ''];
      while (r.thanks.length < 3) r.thanks.push('');
      detail += '<div class="diary-editor">';
      detail += '<h3 class="diary-date">' + fmtShortDow(today) + ' <span class="today-tag">오늘</span></h3>';
      detail += '<span class="d-label">🍵 오늘의 기분</span><div class="mood-row">';
      MOODS.forEach(function (mm) { detail += '<button class="mood-btn" data-dmood="' + mm.v + '" aria-pressed="' + (r.mood === mm.v ? 'true' : 'false') + '"><span class="em">' + mm.e + '</span><span class="lb">' + mm.label + '</span></button>'; });
      detail += '</div>';
      detail += '<label class="d-label" for="ddDiary">✏️ 한 줄 마음 기록</label>';
      detail += '<textarea class="d-textarea" id="ddDiary" maxlength="200" placeholder="오늘 마음을 한 줄로 적어 보세요 (예: 손녀가 전화를 해서 기뻤어요)">' + esc(r.diary || '') + '</textarea>';
      detail += '<div id="ddThanks"><span class="d-label">🙏 오늘의 감사 세 줄</span>';
      for (var t = 0; t < 3; t++) detail += '<input class="d-input" id="ddTh' + t + '" maxlength="80" placeholder="오늘 고마운 일 ' + (t + 1) + '" value="' + esc(r.thanks[t] || '') + '" autocomplete="off">';
      detail += '</div>';
      detail += '<div class="d-save-status" id="ddStatus">자동으로 저장돼요 ✓</div>';
      // 오늘 한 일 요약
      detail += '<div class="diary-today-chips">';
      if (r.quiz) detail += '<span class="chip">☕ 두뇌 나이 ' + r.quiz.age + '세 (' + r.quiz.score + '/' + r.quiz.total + ')</span>';
      if (r.games) detail += '<span class="chip">🎮 활동 ' + r.games + '회</span>';
      if (r.mmse) detail += '<span class="chip">🌼 마음 검사 ' + r.mmse.score + '/' + r.mmse.max + '</span>';
      if (r.breath) detail += '<span class="chip">🌬️ 호흡 ' + r.breath + '번</span>';
      if (!(r.quiz || r.games || r.mmse || r.breath)) detail += '<span class="chip">오늘은 아직 활동 기록이 없어요</span>';
      detail += '</div></div>';
    } else {
      var rr = S.days[DD.view] || {};
      var mo2 = moodObj(rr.mood);
      detail += '<div class="diary-editor diary-read">';
      detail += '<h3 class="diary-date">' + fmtShortDow(DD.view) + '</h3>';
      detail += '<span class="d-label">🍵 그날의 기분</span>';
      detail += '<div class="rd-line">' + (mo2 ? mo2.e + ' ' + mo2.label : '기록이 없어요') + '</div>';
      detail += '<span class="d-label">✏️ 한 줄 마음 기록</span>';
      detail += '<div class="rd-line">' + (rr.diary ? esc(rr.diary) : '적어 둔 기록이 없어요') + '</div>';
      var th = (rr.thanks || []).filter(function (x) { return x; });
      detail += '<span class="d-label">🙏 감사한 일</span>';
      detail += th.length ? '<div class="rd-line">' + th.map(function (x) { return '· ' + esc(x); }).join('<br>') + '</div>' : '<div class="diary-empty">적어 둔 감사 기록이 없어요.</div>';
      detail += '<span class="d-label">그날 한 일</span><div class="diary-today-chips">';
      if (rr.quiz) detail += '<span class="chip">☕ 두뇌 나이 ' + rr.quiz.age + '세 (' + rr.quiz.score + '/' + rr.quiz.total + ')</span>';
      if (rr.games) detail += '<span class="chip">🎮 활동 ' + rr.games + '회</span>';
      if (rr.mmse) detail += '<span class="chip">🌼 마음 검사 ' + rr.mmse.score + '/' + rr.mmse.max + '</span>';
      if (rr.breath) detail += '<span class="chip">🌬️ 호흡 ' + rr.breath + '번</span>';
      if (!(rr.quiz || rr.games || rr.mmse || rr.breath)) detail += '<span class="chip">활동 기록이 없어요</span>';
      detail += '</div>';
      detail += '<div class="btn-stack"><button class="btn btn-soft btn-sm" id="ddToday">오늘로 돌아가기</button></div>';
      detail += '</div>';
    }

    var html = '<div class="sub-hero"><button class="back-pill" data-go="home">← 다방으로</button><h2 class="sub-title">마음 한 줄 기록 📔</h2><p class="sub-sub">기분 한 줄 · 감사 세 줄 · 지난 기록 달력</p></div>';
    html += '<div class="diary-wrap">' + cal + detail + '</div>';
    app.innerHTML = html;

    $('#calPrev', app).onclick = function () { DD.m--; if (DD.m < 0) { DD.m = 11; DD.y--; } paintDiary(); };
    var nx = $('#calNext', app); if (nx) nx.onclick = function () { if (nx.disabled) return; DD.m++; if (DD.m > 11) { DD.m = 0; DD.y++; } paintDiary(); };
    $all('[data-day]', app).forEach(function (b) { b.onclick = function () { DD.view = b.dataset.day; paintDiary(); }; });

    if (DD.view === today) {
      $all('[data-dmood]', app).forEach(function (b) {
        b.onclick = function () {
          var r = ensureDay(today); r.mood = +b.dataset.dmood; save();
          var yscroll = window.scrollY; paintDiary(); window.scrollTo(0, yscroll);
        };
      });
      var status = $('#ddStatus', app);
      var flashTimer = null;
      function saved() { if (!status) return; status.textContent = '저장했어요 ✓'; clearTimeout(flashTimer); flashTimer = setTimeout(function () { status.textContent = '자동으로 저장돼요 ✓'; }, 1500); }
      var ta = $('#ddDiary', app);
      if (ta) ta.addEventListener('input', function () { ensureDay(today).diary = ta.value; save(); saved(); });
      for (var i2 = 0; i2 < 3; i2++) {
        (function (i3) {
          var el = $('#ddTh' + i3, app);
          if (el) el.addEventListener('input', function () { var r = ensureDay(today); if (!r.thanks) r.thanks = ['', '', '']; r.thanks[i3] = el.value; save(); saved(); });
        })(i2);
      }
    } else {
      var back = $('#ddToday', app);
      if (back) back.onclick = function () { DD.view = today; paintDiary(); };
    }
  }

  /* ══════════════════════ 마음 쉼표 호흡 (4-4-6) ══════════════════════ */
  function mountBreath() {
    var CYCLES = 3;
    var PHASES = [
      { key: 'in', label: '들이쉬세요', sub: '코로 숨을 깊게 들이쉬어요', dur: 4, from: 0.6, to: 1 },
      { key: 'hold', label: '멈추세요', sub: '숨을 잠시 가만히 참아요', dur: 4, from: 1, to: 1 },
      { key: 'out', label: '내쉬세요', sub: '입으로 천천히 길게 내쉬어요', dur: 6, from: 1, to: 0.6 }
    ];
    var cycle = 0, running = false, brTick = null;

    function introHtml(err) {
      return '<div class="sub-hero"><button class="back-pill" data-go="home">← 다방으로</button><h2 class="sub-title">마음 쉼표 호흡 🌬️</h2><p class="sub-sub">4초 들이쉬고 · 4초 멈추고 · 6초 내쉬어요</p></div>' +
        '<div class="breath-wrap"><div class="breath-stage">' +
        '<div style="font-size:2.6rem">🌬️</div>' +
        '<div style="font-size:1.35rem;font-weight:900;color:#45281A;margin-top:.3rem">숨을 천천히 고르고 올까요?</div>' +
        '<div class="breath-guide">코로 4초 들이쉬고 → 4초 멈추고 → 입으로 6초 내쉬어요.<br>3번만 따라 하면 마음이 한결 가벼워져요.</div>' +
        '</div>' +
        '<div class="btn-stack"><button class="btn btn-primary" id="brStart">🌬️ 호흡 시작하기 (3번)</button><button class="btn btn-ghost" data-go="diary">📔 오늘 마음 적기</button></div>' +
        '</div>';
    }
    function stageShell(ph, left, cycleNum) {
      return '<div class="sub-hero"><button class="back-pill" id="brStop">← 그만하기</button><h2 class="sub-title">마음 쉼표 호흡 🌬️</h2><p class="sub-sub">4-4-6 호흡 · ' + cycleNum + ' / ' + CYCLES + '번</p></div>' +
        '<div class="breath-wrap"><div class="breath-stage">' +
        '<div class="breath-cycle">' + cycleNum + ' / ' + CYCLES + '번</div>' +
        '<div class="breath-orb" id="brOrb"><span id="brLeft" style="font-size:2.6rem;font-weight:900;color:#45281A;text-shadow:0 1px 6px rgba(255,255,255,.6)">' + left + '</span></div>' +
        '<div class="breath-phase" id="brPhase">' + ph.label + '</div>' +
        '<div class="breath-count" id="brSub">' + ph.sub + '</div>' +
        '</div>' +
        '<p class="breath-guide" style="margin-top:.8rem">편안하게 해 주세요. 숨이 차면 조금 작게 쉬어도 괜찮아요.</p>' +
        '</div>';
    }
    function paintIntro() {
      running = false;
      app.innerHTML = introHtml();
      var st = $('#brStart', app); if (st) st.onclick = start;
    }
    function start() { cycle = 1; running = true; runPhase(0); }
    function runPhase(pi) {
      var ph = PHASES[pi];
      if (!running) return;
      app.innerHTML = stageShell(ph, ph.dur, cycle);
      var stop = $('#brStop', app); if (stop) stop.onclick = function () { running = false; go('home'); };
      var orb = $('#brOrb', app);
      if (!orb) return;
      orb.style.transition = 'none';
      orb.style.transform = 'scale(' + ph.from + ')';
      // 강제 reflow 후 전환
      void orb.offsetWidth;
      orb.style.transition = 'transform ' + ph.dur + 's ' + (ph.key === 'in' ? 'ease-out' : ph.key === 'out' ? 'ease-in-out' : 'linear');
      orb.style.transform = 'scale(' + ph.to + ')';
      var endAt = Date.now() + ph.dur * 1000;
      if (brTick) { clearInterval(brTick); brTick = null; }
      brTick = every(200, function () {
        if (!running) return;
        var left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
        var el = document.getElementById('brLeft'); if (el) el.textContent = left;
      });
      after(ph.dur * 1000, function () {
        if (!running) return;
        if (pi < PHASES.length - 1) { runPhase(pi + 1); return; }
        if (cycle < CYCLES) { cycle++; runPhase(0); return; }
        finishBreath();
      });
    }
    function finishBreath() {
      running = false;
      if (brTick) { clearInterval(brTick); brTick = null; }
      var k = dateKey(); var d = ensureDay(k); d.breath = (d.breath || 0) + 1; save();
      app.innerHTML = '<div class="sub-hero"><button class="back-pill" data-go="home">← 다방으로</button><h2 class="sub-title">마음 쉼표 호흡 🌬️</h2><p class="sub-sub">4-4-6 호흡 · 오늘 ' + d.breath + '번째</p></div>' +
        '<div class="breath-wrap"><div class="breath-stage">' +
        '<div style="font-size:3rem">☕🌿</div>' +
        '<div style="font-size:1.45rem;font-weight:900;color:#45281A;margin:.4rem 0 .2rem">수고하셨어요!</div>' +
        '<div class="breath-guide">세 번의 호흡을 잘 마쳤어요.<br>마음이 한결 가벼워졌나요? 오늘도 따뜻한 차 한 잔처럼 편안하세요.</div>' +
        '</div><div class="btn-stack">' +
        '<button class="btn btn-primary" id="brAgain">🌬️ 한 번 더 하기</button>' +
        '<button class="btn btn-ghost" data-go="home">🏠 다방으로 돌아가기</button>' +
        '</div></div>';
      var ag = $('#brAgain', app); if (ag) ag.onclick = start;
    }
    paintIntro();
  }
  SCREENS.breath = function () { mountBreath(); };

  /* ══════════════════════ 단골 수첩 (내 정보·진도·백업) ══════════════════════ */
  function buildSummaryText() {
    var now = new Date();
    var lines = [];
    lines.push('☕ 추억다방 기록 (' + fmtDateKo(now) + ')');
    lines.push('이름: ' + (S.name || '(없음)'));
    lines.push('총 활동 ' + (S.totalGames || 0) + '회 · 연속 ' + liveStreak() + '일 · 최고 연속 ' + (S.bestStreak || 0) + '일 · 레벨 ' + levelOf());
    var keys = Object.keys(S.days).sort();
    var recent = keys.filter(function (k) { return hasAnyRecord(S.days[k]); }).slice(-7).reverse();
    if (recent.length) {
      lines.push('');
      lines.push('[최근 기록]');
      recent.forEach(function (k) {
        var r = S.days[k]; var parts = [];
        var mo = moodObj(r.mood); if (mo) parts.push('기분 ' + mo.e + ' ' + mo.label);
        if (r.quiz) parts.push('두뇌 나이 ' + r.quiz.age + '세(' + r.quiz.score + '/' + r.quiz.total + ')');
        if (r.games) parts.push('활동 ' + r.games + '회');
        if (r.mmse) parts.push('마음 검사 ' + r.mmse.score + '/' + r.mmse.max);
        if (r.breath) parts.push('호흡 ' + r.breath + '번');
        lines.push('- ' + fmtShortDow(k) + ': ' + parts.join(' · '));
        if (r.diary) lines.push('  한 줄: ' + r.diary);
        var ts = (r.thanks || []).filter(function (x) { return x; });
        if (ts.length) lines.push('  감사: ' + ts.join(' / '));
      });
    }
    if (S.mmse && S.mmse.length) {
      lines.push('');
      lines.push('[마음 건강 확인 최근]');
      S.mmse.slice(0, 3).forEach(function (m) { lines.push('- ' + fmtShort(m.d) + ': ' + m.score + '/' + m.max + ' (' + m.label + ')'); });
    }
    lines.push('');
    lines.push('※ 의료 진단이 아닌 재미·참고용 기록입니다. 기록은 이 기기에만 저장돼요.');
    return lines.join('\n');
  }
  function openImportModal() {
    var w = showModal(
      '<div class="modal-ico">📥</div><div class="modal-title">기록 불러오기</div><p class="modal-desc">저장해 둔 백업 파일을 고르거나,<br>복사해 둔 기록을 붙여넣어 주세요.</p>' +
      '<input type="file" id="impFile" accept=".json,application/json" style="font-size:.9rem;margin-bottom:.5rem;width:100%">' +
      '<textarea class="modal-textarea" id="impText" placeholder="또는 복사해 둔 JSON을 여기에 붙여넣기"></textarea>' +
      '<div class="modal-row"><button class="btn btn-ghost btn-sm" id="impCancel">취소</button><button class="btn btn-primary btn-sm" id="impOk">복원하기</button></div>'
    );
    var fileInp = $('#impFile', w), ta = $('#impText', w);
    fileInp.addEventListener('change', function () {
      var f = fileInp.files && fileInp.files[0]; if (!f) return;
      var fr = new FileReader();
      fr.onload = function () { ta.value = String(fr.result || ''); };
      fr.readAsText(f);
    });
    $('#impCancel', w).onclick = function () { w.remove(); };
    $('#impOk', w).onclick = function () {
      var txt = (ta.value || '').trim();
      if (!txt) { toast('불러올 내용이 없어요'); return; }
      try {
        var obj = JSON.parse(txt);
        if (!obj || typeof obj !== 'object' || !obj.days || typeof obj.days !== 'object') throw new Error('bad');
        S = normalizeState(obj); save(); applyFs(); w.remove(); toast('기록을 복원했어요 ☕'); go('home');
      } catch (e) { toast('알아볼 수 없는 백업 내용이에요'); }
    };
  }
  function openClearModal() {
    var w = showModal(
      '<div class="modal-ico">🗑️</div><div class="modal-title">기록을 모두 지울까요?</div><p class="modal-desc">이름·마음일기·점수·검사 기록이<br>모두 사라지고 되돌릴 수 없어요.</p>' +
      '<div class="modal-row"><button class="btn btn-ghost btn-sm" id="clCancel">취소</button><button class="btn btn-danger btn-sm" id="clOk">지우기</button></div>'
    );
    $('#clCancel', w).onclick = function () { w.remove(); };
    $('#clOk', w).onclick = function () {
      var keepFs = S.bigText; S = defaultState(); S.bigText = keepFs; save(); applyFs(); w.remove(); toast('기록을 모두 지웠어요'); go('home');
    };
  }
  SCREENS.profile = function () {
    var total = S.totalGames || 0; var lv = levelOf();
    var inLv = total % 5; var toNext = 5 - inLv;
    var bdg = [
      { icon: '🌱', label: '첫 활동', ok: total >= 1 }, { icon: '🌿', label: '10회 달성', ok: total >= 10 },
      { icon: '🌸', label: '3일 연속', ok: (S.bestStreak || 0) >= 3 }, { icon: '🌺', label: '50회 달성', ok: total >= 50 },
      { icon: '🌻', label: '7일 연속', ok: (S.bestStreak || 0) >= 7 }, { icon: '🌟', label: '100회 달성', ok: total >= 100 }
    ];
    var quizKeys = Object.keys(S.days).filter(function (k) { return S.days[k] && S.days[k].quiz; }).sort().reverse().slice(0, 7);

    var html = '<div class="sub-hero"><button class="back-pill" data-go="home">← 다방으로</button><h2 class="sub-title">단골 수첩 🌱</h2><p class="sub-sub">내 기록 &amp; 진도</p></div>';
    html += '<div class="profile-wrap">';
    html += '<div class="prof-head"><div class="prof-avatar" aria-hidden="true">' + (S.name ? '☕' : '🙂') + '</div><div><div class="prof-name">' + (S.name ? esc(withNim(S.name)) : '이름 없음') + '</div><div class="prof-lv">레벨 ' + lv + ' · 단골 ' + total + '잔째</div></div><button class="btn btn-soft btn-sm" id="pfName">✏️ 이름</button></div>';

    html += '<div class="card" style="margin-top:.85rem"><h3 style="margin:0 0 .2rem;font-size:1.05rem;font-weight:900">📊 나의 기록</h3>';
    html += '<div class="stat3"><div class="s"><div class="i">🫖</div><div class="v" style="color:var(--primary)">' + total + '</div><div class="l">총 활동</div></div><div class="s"><div class="i">🔥</div><div class="v" style="color:#C97C2E">' + liveStreak() + '일</div><div class="l">연속 일수</div></div><div class="s"><div class="i">⭐</div><div class="v" style="color:#B07A14">Lv.' + lv + '</div><div class="l">내 레벨</div></div></div>';
    html += '<div class="lv-bar"><div class="cap"><span>다음 레벨까지</span><span>' + toNext + '잔 남았어요</span></div><div class="progress-bar"><div class="progress-fill" style="width:' + Math.round(inLv / 5 * 100) + '%"></div></div></div></div>';

    html += '<div class="card" style="margin-top:.85rem"><h3 style="margin:0 0 .55rem;font-size:1.05rem;font-weight:900">🏅 나의 컬렉션</h3><div class="badge-grid">';
    bdg.forEach(function (b) { html += '<div class="bdg ' + (b.ok ? 'on' : '') + '"><div class="i">' + b.icon + '</div><div class="t">' + b.label + '</div></div>'; });
    html += '</div></div>';

    html += '<div class="card" style="margin-top:.85rem"><h3 style="margin:0 0 .3rem;font-size:1.05rem;font-weight:900">🧠 오늘의 두뇌 나이 기록</h3>';
    if (quizKeys.length) {
      html += '<ul class="hist-list">';
      quizKeys.forEach(function (k) { var q = S.days[k].quiz; html += '<li><span class="h-l">' + fmtShortDow(k) + '</span><span class="h-r">' + q.age + '세 <small style="color:var(--muted);font-weight:700">(' + q.score + '/' + q.total + ')</small></span></li>'; });
      html += '</ul>';
    } else html += '<p class="diary-empty">아직 기록이 없어요. 홈에서 ‘바로 퀴즈 3문제 풀어보기’를 눌러 보세요!</p>';
    html += '</div>';

    html += '<div class="card" style="margin-top:.85rem"><h3 style="margin:0 0 .3rem;font-size:1.05rem;font-weight:900">🌼 마음 건강 확인 기록</h3>';
    if (S.mmse && S.mmse.length) {
      html += '<ul class="hist-list">';
      S.mmse.slice(0, 5).forEach(function (m) { html += '<li><span class="h-l">' + fmtShortDow(m.d) + '</span><span class="h-r">' + m.score + '/' + m.max + '점 · ' + esc(m.label) + '</span></li>'; });
      html += '</ul>';
    } else html += '<p class="diary-empty">아직 검사 기록이 없어요.</p>';
    html += '</div>';

    html += '<div class="card" style="margin-top:.85rem"><h3 style="margin:0 0 .5rem;font-size:1.05rem;font-weight:900">🔠 글씨 크기</h3><div class="set-row">';
    ['보통', '크게', '아주 크게'].forEach(function (lb, i) { html += '<button class="btn btn-ghost btn-sm ' + ((S.bigText || 0) === i ? 'on' : '') + '" data-fs-set="' + i + '">' + lb + '</button>'; });
    html += '</div><p class="backup-note">글씨를 키우면 버튼과 여백도 함께 커져요. 어르신께는 ‘크게’나 ‘아주 크게’를 추천해요.</p></div>';

    html += '<div class="card" style="margin-top:.85rem"><h3 style="margin:0 0 .55rem;font-size:1.05rem;font-weight:900">💾 기록 백업</h3><div class="backup-grid">' +
      '<button class="btn btn-soft btn-sm" id="bkCopy">📋 기록 복사</button>' +
      '<button class="btn btn-soft btn-sm" id="bkSave">💾 파일로 저장</button>' +
      '<button class="btn btn-ghost btn-sm" id="bkLoad">📥 불러오기</button>' +
      '<button class="btn btn-danger btn-sm" id="bkClear">🗑️ 기록 지우기</button>' +
      '</div><p class="backup-note">기록은 이 휴대폰(브라우저)에만 저장돼요. 기기를 바꾸기 전에 ‘파일로 저장’이나 ‘기록 복사’로 꼭 백업해 두세요.</p></div>';

    html += '</div>';
    app.innerHTML = html;

    $('#pfName', app).onclick = openNameModal;
    $all('[data-fs-set]', app).forEach(function (b) { b.onclick = function () { S.bigText = +b.dataset.fsSet; save(); applyFs(); redraw(); }; });
    $('#bkCopy', app).onclick = function () {
      copyText(buildSummaryText()).then(function (ok) { toast(ok ? '기록을 복사했어요! 메모장에 붙여넣어 보세요' : '복사가 안 됐어요. ‘파일로 저장’을 이용해 주세요'); });
    };
    $('#bkSave', app).onclick = function () {
      var ok = downloadFile('chueok-dabang-backup-' + dateKey() + '.json', JSON.stringify(S, null, 2), 'application/json');
      toast(ok ? '백업 파일을 저장했어요' : '저장이 안 됐어요. ‘기록 복사’를 이용해 주세요');
    };
    $('#bkLoad', app).onclick = openImportModal;
    $('#bkClear', app).onclick = openClearModal;
  };

  /* ══════════════════════ 보호자 모드 ══════════════════════ */
  var CG = null;
  function currentPin() { return (S.pin && /^\d{4}$/.test(S.pin)) ? S.pin : '1234'; }
  function weekDates(now) {
    var dow = (now.getDay() + 6) % 7; // 월요일 기준
    var mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow);
    var out = [];
    for (var i = 0; i < 7; i++) out.push(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i));
    return out;
  }
  function paintCgLock() {
    var hint = (S.pin && /^\d{4}$/.test(S.pin)) ? '보호자 비밀번호 4자리를 눌러 주세요' : '처음 비밀번호는 1234예요. 들어가서 바꿀 수 있어요.';
    var html = '<div class="sub-hero"><button class="back-pill" data-go="home">← 다방으로</button><h2 class="sub-title">보호자 모드 🤝</h2><p class="sub-sub">가족이 함께 보는 활동 현황</p></div>';
    html += '<div class="cg-lock">';
    html += '<div style="font-size:3rem;line-height:1.1">🤝</div><div style="font-size:1.15rem;font-weight:900;margin-top:.15rem">보호자 비밀번호를 눌러 주세요</div>';
    html += '<div class="cg-dots">';
    for (var i = 0; i < 4; i++) html += '<div class="cg-dot ' + (CG.buf.length > i ? 'on' : '') + '">●</div>';
    html += '</div>';
    html += '<div class="cg-err" id="cgErr">' + esc(CG.err || '') + '</div>';
    html += '<div class="cg-hint">' + hint + '</div>';
    html += '<div class="cg-pad">';
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].forEach(function (k) {
      html += '<button class="cg-key ' + (k === '' ? 'blank' : '') + '" data-cg="' + k + '"' + (k === '' ? ' disabled' : '') + '>' + k + '</button>';
    });
    html += '</div></div>';
    app.innerHTML = html;
    $all('[data-cg]', app).forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.cg; if (!k) return;
        if (k === '⌫') { CG.buf = CG.buf.slice(0, -1); CG.err = ''; paintCgLock(); return; }
        if (CG.buf.length >= 4) return;
        CG.buf += k; CG.err = '';
        if (CG.buf.length < 4) { paintCgLock(); return; }
        // 4자리 입력 완료
        var attempt = CG.buf;
        CG.buf = '';
        if (attempt === currentPin()) { CG.unlocked = true; paintCgDash(); }
        else { CG.err = '❌ 비밀번호가 맞지 않아요. 다시 눌러 주세요.'; paintCgLock(); }
      };
    });
  }
  function paintCgDash() {
    var now = new Date();
    var days = weekDates(now);
    var today = dateKey(now);
    var counts = days.map(function (d) { var r0 = S.days[dateKey(d)] || {}; return (r0.games || 0) + (r0.quiz ? 1 : 0) + (r0.mmse ? 1 : 0); });
    var weekGames = counts.reduce(function (a, b) { return a + b; }, 0);
    var maxC = Math.max.apply(null, counts.concat([1]));
    var activeDays = Object.keys(S.days).filter(function (k) { var r = S.days[k]; return r && (r.games || r.quiz || r.mmse); }).length;
    var sumScore = 0, sumMax = 0;
    Object.keys(S.days).forEach(function (k) { var r = S.days[k]; if (r && r.max) { sumScore += (r.score || 0); sumMax += r.max; } });
    var avg = sumMax ? Math.round(sumScore / sumMax * 100) : null;
    var weekQuizDays = days.filter(function (d) { return (S.days[dateKey(d)] || {}).quiz; }).length;

    var html = '<div class="sub-hero"><button class="back-pill" data-go="home">← 다방으로</button><h2 class="sub-title">보호자 모드 🤝</h2><p class="sub-sub">' + ((S.name ? esc(withNim(S.name)) : '손님') + '의 추억다방 활동 현황') + '</p></div>';
    html += '<div class="cg-wrap">';
    html += '<div class="cg-grid">' +
      '<div class="cg-stat s1"><div class="i">🫖</div><div class="v">' + weekGames + '<small>회</small></div><div class="l">이번 주 활동</div></div>' +
      '<div class="cg-stat s2"><div class="i">🔥</div><div class="v">' + liveStreak() + '<small>일</small></div><div class="l">연속 참여</div></div>' +
      '<div class="cg-stat s3"><div class="i">📅</div><div class="v">' + activeDays + '<small>일</small></div><div class="l">누적 활동일</div></div>' +
      '<div class="cg-stat s4"><div class="i">⭐</div><div class="v">' + (avg === null ? '—' : avg + '<small>점</small>') + '</div><div class="l">평균 점수</div></div>' +
      '</div>';

    html += '<div class="cg-section"><h3>📈 이번 주 활동</h3><div class="chart">';
    days.forEach(function (d, i) {
      var c = counts[i]; var isToday = dateKey(d) === today;
      var h = c ? Math.max(14, Math.round(c / maxC * 68)) : 5;
      html += '<div class="col ' + (isToday ? 'today' : '') + '"><span class="cnt">' + (c || '') + '</span><div class="bar ' + (c ? '' : 'zero') + '" style="height:' + h + '%"></div><span class="day">' + ['월', '화', '수', '목', '금', '토', '일'][i] + '</span></div>';
    });
    html += '</div><p class="backup-note">게임 한 판·두뇌체조·마음 검사를 각각 1회로 세어요. 이번 주 두뇌체조는 ' + weekQuizDays + '일 했어요 (' + weekQuizDays + '/7일).</p>';
    html += '<h3 style="margin-top:.9rem">🍵 이번 주 마음</h3><div class="week-moods">';
    days.forEach(function (d, i) {
      var r = S.days[dateKey(d)] || {}; var mo = moodObj(r.mood);
      html += '<div><div class="wm">' + ['월', '화', '수', '목', '금', '토', '일'][i] + '</div><div class="we">' + (mo ? mo.e : '<span style="color:#D8C6B2">·</span>') + '</div></div>';
    });
    html += '</div></div>';

    // 최근 기록
    html += '<div class="cg-section"><h3>🗒️ 최근 기록</h3>';
    var keys = Object.keys(S.days).filter(function (k) { return hasAnyRecord(S.days[k]); }).sort().reverse().slice(0, 6);
    if (keys.length) {
      html += '<ul class="hist-list">';
      keys.forEach(function (k) {
        var r = S.days[k]; var parts = [];
        if (r.games) parts.push('🎮' + r.games + '회');
        if (r.quiz) parts.push('☕' + r.quiz.score + '/' + r.quiz.total + ' (' + r.quiz.age + '세)');
        if (r.mmse) parts.push('🌼' + r.mmse.score + '/' + r.mmse.max);
        if (r.breath) parts.push('🌬️' + r.breath + '번');
        var mo = moodObj(r.mood); if (mo) parts.push(mo.e);
        html += '<li><span class="h-l">' + fmtShortDow(k) + '</span><span class="h-r" style="font-size:.9rem">' + parts.join(' ') + '</span></li>';
      });
      html += '</ul>';
    } else html += '<p class="diary-empty">아직 기록이 없어요.</p>';
    html += '</div>';

    // 최근 검사
    html += '<div class="cg-section"><h3>🌼 최근 마음 건강 검사</h3>';
    if (S.mmse && S.mmse.length) {
      var m0 = S.mmse[0];
      html += '<div class="kv-list" style="box-shadow:none;padding:0;margin:0"><div class="kv"><span class="k">' + fmtShortDow(m0.d) + '</span><span class="v">' + m0.score + ' / ' + m0.max + '점 · ' + esc(m0.label) + '</span></div></div>';
      if (S.mmse.length > 1) {
        html += '<ul class="hist-list">';
        S.mmse.slice(1, 4).forEach(function (mm) { html += '<li><span class="h-l">' + fmtShortDow(mm.d) + '</span><span class="h-r">' + mm.score + '/' + mm.max + '점 · ' + esc(mm.label) + '</span></li>'; });
        html += '</ul>';
      }
      html += '<p class="backup-note">이 검사는 참고용이에요. 정확한 진단은 전문 의료기관에서 받아 주세요.</p>';
    } else html += '<p class="diary-empty">아직 검사 기록이 없어요.</p>';
    html += '</div>';

    // 비밀번호 변경
    html += '<div class="cg-section"><h3>🔐 보호자 비밀번호 바꾸기</h3><div class="pin-form">' +
      '<input class="d-input" id="pinCur" type="password" inputmode="numeric" maxlength="4" placeholder="현재 비밀번호 4자리" autocomplete="off">' +
      '<input class="d-input" id="pinNew" type="password" inputmode="numeric" maxlength="4" placeholder="새 비밀번호 4자리" autocomplete="off">' +
      '<input class="d-input" id="pinNew2" type="password" inputmode="numeric" maxlength="4" placeholder="새 비밀번호 한 번 더" autocomplete="off">' +
      '<button class="btn btn-primary btn-sm" id="pinSave" style="margin-top:.35rem">비밀번호 바꾸기</button>' +
      '<div class="cg-msg" id="pinMsg"></div>' +
      '</div><p class="backup-note">비밀번호는 이 기기에만 저장돼요. 처음 비밀번호는 1234이고, 여기서 바꿀 수 있어요.</p></div>';

    // 팁
    html += '<div class="tip-card" style="margin:1rem 0 0"><span class="tc-i">💛</span><div><div class="tc-t">가족께 한마디</div><div class="tc-b">점수보다 매일 즐겁게 한 판씩 하는 게 제일 좋아요. “오늘 두뇌 나이 몇 살 나왔어?” 하고 다정하게 물어봐 주세요.</div></div></div>';
    html += '</div>';
    app.innerHTML = html;

    var msg = $('#pinMsg', app);
    $('#pinSave', app).onclick = function () {
      var cur = $('#pinCur', app).value.trim(), a = $('#pinNew', app).value.trim(), b = $('#pinNew2', app).value.trim();
      function say(t, err) { msg.textContent = t; msg.className = 'cg-msg' + (err ? ' err' : ''); }
      if (cur !== currentPin()) { say('현재 비밀번호가 맞지 않아요.', true); return; }
      if (!/^\d{4}$/.test(a)) { say('새 비밀번호는 숫자 4자리로 정해 주세요.', true); return; }
      if (a !== b) { say('새 비밀번호가 서로 달라요.', true); return; }
      S.pin = a; save();
      $('#pinCur', app).value = ''; $('#pinNew', app).value = ''; $('#pinNew2', app).value = '';
      say('보호자 비밀번호를 바꿨어요 ☕', false);
      toast('보호자 비밀번호를 바꿨어요');
    };
  }
  SCREENS.caregiver = function () {
    CG = { buf: '', err: '', unlocked: false };
    paintCgLock();
  };

  /* ══════════════════════ 전역 위임·시작 ══════════════════════ */
  app.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-go]') : null;
    if (el && app.contains(el)) { e.preventDefault(); go(el.dataset.go); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeAllModals();
  });

  applyFs();
  go('home');
})();
