// 쇼츠픽 Pro — 렌더/대본/자막 엔진 (순수 로직 + Canvas 2D). 외부 의존성 없음.
export const W = 1080, H = 1920;
export const TITLE_TOP = 180, TITLE_BOTTOM = 420;
export const SUB_BOTTOM = 1560, SUB_MAX_TOP = 1420;
export const CUE_MIN = 9, CUE_MAX = 15;
export const CUE_SEC_PER_CHAR = 0.16, CUE_MIN_SEC = 1.1, CUE_MAX_SEC = 3.0;
export const INTRO_SEC = 3;
export const SENTENCE_MAX = 45;

/* ── 사진 템포 ──
   사진이 많을 때(20~50장) 한 장이 3초씩 머물면 쇼츠답지 않다.
   장면(자막·목소리) 길이는 그대로 두고, 그 안에서 사진만 0.6~1.0초 간격으로 톡톡 넘긴다.
   이렇게 하면 사용자가 남긴 사진이 한 장도 빠짐없이 영상에 들어간다. */
export const PHOTO_SEC_MIN = 0.6;    // 아주 많을 때의 하한 — 50장이면 30초에 꼭 맞는다
export const PHOTO_SEC_MAX = 1.0;    // 사진이 많을 때(8장~)의 상한 — 이보다 느리면 다시 '길게 끄는' 영상이 된다
export const PHOTO_SEC_SPARSE = 2.0; // 사진이 몇 장 없을 때(4~7장)의 상한 — 한 장을 2초까지만 보여 준다
export const PHOTO_SCALE_MAX = 1.4;  // (예전) 사진을 다 담으려고 장면을 늘리던 최대 배율 — 지금은 장면을 늘리지 않는다
export const PHOTO_CYCLE_FROM = 4;   // 이 장수부터는 장면 수와 상관없이 사진을 순서대로 넘긴다

export const LAYOUTS = [
  { id: 'full', name: '전체화면 9:16', desc: '사진을 꽉 채우고 위·아래 그라데이션' },
  { id: 'mint', name: '바이럴민트 3:4', desc: '검정 배경 + 민트 키워드 제목' },
  { id: 'info', name: '정보성 1:1', desc: '크림 배경 + 먹색 제목·자막' },
  { id: 'dark', name: '정보성 다크 1:1', desc: '블랙 배경 + 반투명 pill 자막' },
  { id: 'card', name: '카드형 1:1', desc: '그라데이션 위 라운드 카드' },
];
export const PRESETS = [
  { id: 'shadow', name: '그림자형', tag: '기본' },
  { id: 'strip', name: '검정 스트립' },
  { id: 'round', name: '반투명 라운드' },
  { id: 'red', name: '예능 레드' },
  { id: 'neon', name: '네온 글로우' },
  { id: 'gold', name: '골드' },
  { id: 'memo', name: '옐로 메모' },
  { id: 'lime', name: '라임 펀치' },
  { id: 'serif', name: '클래식 세리프' },
  { id: 'keyword', name: '키워드 컬러' },
];
/* 통합 디자인 세트 6종 — 레이아웃 + 자막 + 폰트를 한 번에 */
export const DESIGN_SETS = [
  { id: 'viral', name: '바이럴 풀화면', desc: '사진 꽉 채움 · 그림자 자막', layout: 'full', preset: 'shadow', font: 'Pretendard' },
  { id: 'mint', name: '민트 임팩트', desc: '검정 배경 · 민트 제목', layout: 'mint', preset: 'strip', font: 'BlackHanSans' },
  { id: 'info', name: '정보 카드', desc: '크림 배경 · 또렷한 먹자막', layout: 'info', preset: 'ink', font: 'Pretendard' },
  { id: 'night', name: '다크 필름', desc: '블랙 배경 · 반투명 자막', layout: 'dark', preset: 'pill', font: 'DoHyeon' },
  { id: 'pastel', name: '파스텔 카드', desc: '연한 그라데이션 · 라운드', layout: 'card', preset: 'round', font: 'Jua' },
  { id: 'movie', name: '무비 세리프', desc: '사진 꽉 채움 · 클래식 세리프', layout: 'full', preset: 'serif', font: 'GowunDodum' },
];
export const setOf = (id) => DESIGN_SETS.find((s) => s.id === id) || DESIGN_SETS[0];

export const FONTS = [
  { id: 'Pretendard', name: '프리텐다드', family: '"Pretendard Variable", Pretendard', weight: 800, scale: 1 },
  { id: 'BlackHanSans', name: '검은고딕', family: '"Black Han Sans"', weight: 400, scale: 1 },
  { id: 'DoHyeon', name: '도현', family: '"Do Hyeon"', weight: 400, scale: 1.04 },
  { id: 'Jua', name: '주아', family: 'Jua', weight: 400, scale: 1 },
  { id: 'GowunDodum', name: '고운돋움', family: '"Gowun Dodum"', weight: 400, scale: 1 },
  { id: 'NanumBrush', name: '나눔 붓글씨', family: '"Nanum Brush Script"', weight: 400, scale: 1.25 },
  { id: 'NanumPen', name: '나눔 펜글씨', family: '"Nanum Pen Script"', weight: 400, scale: 1.25 },
];
const SERIF = { id: 'serif', family: '"Nanum Myeongjo"', weight: 800, scale: 0.94 };
export const TRANSITIONS = [
  { id: 'cut', name: '컷' }, { id: 'fade', name: '페이드' }, { id: 'slide', name: '슬라이드' }, { id: 'zoom', name: '줌' },
];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const charLen = (s) => String(s || '').replace(/\s/g, '').length;
export const fontOf = (id) => FONTS.find((f) => f.id === id) || FONTS[0];
const FALLBACK = ', "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
export const fontCss = (f, px) => `${f.weight} ${Math.round(px)}px ${f.family}${FALLBACK}`;
function setLS(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = (-0.02 * px).toFixed(2) + 'px'; }

/** 폰트 로드 대기 (unicode-range 서브셋까지 실제 글자 기준으로 로드) */
export async function ensureFonts(text = '', ids = []) {
  if (!document.fonts || !document.fonts.load) return;
  const chars = [...new Set(String(text) + '가나다라마바사아자차카타파하쇼츠픽0123456789ABCabc!?·')].join('');
  const list = [...new Set(['Pretendard', ...ids])].map(fontOf);
  list.push(SERIF);
  await Promise.all(list.map((f) => document.fonts.load(`${f.weight} 62px ${f.family}`, chars).catch(() => null)));
  try { await document.fonts.ready; } catch (e) { /* noop */ }
}

/* ───────────────────────── 텍스트 / 대본 ───────────────────────── */
export function normalizeText(s) {
  return String(s || '')
    .replace(/\r/g, '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\u2026+|\.{3,}|·{3,}|‥/g, ' ')
    .replace(/#[^\s#]+/g, ' ')
    .replace(/[ \t\u00a0\u200b]+/g, ' ')
    .split('\n').map((l) => l.trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n').trim();
}

export function splitSentences(text) {
  const t = normalizeText(text).replace(/(\d)\.(\d)/g, '$1\u2024$2');
  const out = [];
  for (const para of t.split(/\n+/)) {
    const p = para.trim();
    if (!p) continue;
    const m = p.match(/[^.!?。！？]+(?:[.!?。！？]+["'”’)\]]*|$)/g) || [p];
    for (let s of m) {
      s = s.replace(/\u2024/g, '.').trim();
      if (s.replace(/[^가-힣a-zA-Z0-9]/g, '').length < 2) continue;
      out.push(s);
    }
  }
  return out;
}

const CONNECT = /(고|며|서|지만|는데|은데|던데|면|니까|어서|아서|해서|으며|라서|다가|거나|든지|면서|도록|려고)$/;
/** 문장이 끝난 형태인지 (연결어미로 끝난 조각과 구분) */
const SENT_END = /[.!?。！？]$|(요|다|죠|네|음|함|까)$/;
/** 45자 초과 문장을 어절 경계(연결어미·쉼표 우선)에서 나눔. "…" 절단 없음 */
export function splitLong(s, max = SENTENCE_MAX) {
  s = s.trim();
  if (s.length <= max) return [s];
  const words = s.split(' ');
  if (words.length < 2) return [s];
  const total = s.length;
  let best = -1, bestScore = -Infinity, acc = 0;
  for (let i = 0; i < words.length - 1; i++) {
    acc += words[i].length + (i ? 1 : 0);
    const left = acc, right = total - acc - 1;
    if (left < 6 || right < 6) continue;
    const bare = words[i].replace(/[.!?]$/, '');
    const comma = /[,，]$/.test(words[i]);
    const conn = CONNECT.test(bare);
    // 쉼표·연결어미 뒤에서만 자른다. 그 밖의 자리(예: "도움이 | 된다는")는 문장이 토막 나므로 후보에서 뺀다.
    if (!comma && !conn) continue;
    let sc = -Math.abs(left - right) / total * 10;
    if (comma) sc += 4; else if (conn) sc += 3;
    if (left > max) sc -= 3;
    if (right > max) sc -= 1;
    if (sc > bestScore) { bestScore = sc; best = i; }
  }
  if (best < 0) return [s];
  const a = words.slice(0, best + 1).join(' ');
  const b = words.slice(best + 1).join(' ');
  return [...splitLong(a, max), ...splitLong(b, max)];
}

const PARTICLE = /(에서는|에서도|으로는|에게서|까지는|부터는|이라도|이라는|라는|에서|에게|한테|으로|까지|부터|처럼|보다|이랑|하고|은|는|이|가|을|를|에|로|와|과|도|만|의|랑)$/;
const STOP = new Set(['그리고', '그래서', '하지만', '그런데', '정말', '진짜', '너무', '이번', '오늘', '우리', '저는', '제가', '이건', '그냥', '많이', '있는', '있어요', '합니다', '했어요', '입니다', '이에요', '거예요', '하면', '같은', '이렇게', '정도', '바로', '가장', '훨씬', '보세요', '좋아요']);
function tokens(s) {
  return s.replace(/[^가-힣a-zA-Z0-9\s]/g, ' ').split(/\s+/).filter(Boolean)
    .map((w) => (w.length > 2 ? w.replace(PARTICLE, '') : w)).filter((w) => w.length >= 2);
}

// 말투 변환표: [평서(다), 해요, 습니다, 반말, 커뮤니티]
const TONE_ROWS = [
  ['했다', '했어요', '했습니다', '했어', '했음'], ['한다', '해요', '합니다', '해', '함'], ['하다', '해요', '합니다', '해', '함'],
  ['됐다', '됐어요', '됐습니다', '됐어', '됐음'], ['된다', '돼요', '됩니다', '돼', '됨'],
  ['있다', '있어요', '있습니다', '있어', '있음'], ['없다', '없어요', '없습니다', '없어', '없음'],
  ['좋다', '좋아요', '좋습니다', '좋아', '좋음'], ['같다', '같아요', '같습니다', '같아', '같음'],
  ['많다', '많아요', '많습니다', '많아', '많음'], ['겠다', '겠어요', '겠습니다', '겠어', '겠음'],
  ['었다', '었어요', '었습니다', '었어', '었음'], ['았다', '았어요', '았습니다', '았어', '았음'],
  ['였다', '였어요', '였습니다', '였어', '였음'], ['봤다', '봤어요', '봤습니다', '봤어', '봤음'],
  ['간다', '가요', '갑니다', '가', '감'], ['온다', '와요', '옵니다', '와', '옴'],
  ['싶다', '싶어요', '싶습니다', '싶어', '싶음'], ['보자', '봐요', '봅시다', '보자', 'ㄱㄱ'],
];
const TONE_COL = { haeyo: 1, seumnida: 2, banmal: 3, community: 4 };
const TONE_FORMS = (() => {
  const seen = new Set(), list = [];
  TONE_ROWS.forEach((row, r) => row.forEach((f, c) => { if (f.length >= 2 && !seen.has(f)) { seen.add(f); list.push([f, r]); } }));
  return list.sort((a, b) => b[0].length - a[0].length);
})();
function hasBatchim(ch) { const c = (ch || '').charCodeAt(0) - 0xac00; return c >= 0 && c <= 11171 && c % 28 !== 0; }
export function resolveTone(plan) {
  if (plan.tone && plan.tone !== 'auto') return plan.tone;
  return { info: 'haeyo', story: 'banmal', clip: 'haeyo' }[plan.type] || 'haeyo';
}
export function convertTone(s, tone) {
  const col = TONE_COL[tone];
  if (!col) return s;
  const m = s.match(/^(.*?)([\s.!?~。！？"'”’)]*)$/);
  let core = m[1], tail = m[2] || '';
  if (!core) return s;
  let done = false;
  for (const [f, r] of TONE_FORMS) {
    if (core.endsWith(f) && core.length > f.length) {
      const target = TONE_ROWS[r][col];
      if (target === 'ㄱㄱ') break;
      core = core.slice(0, -f.length) + target; done = true; break;
    }
  }
  if (!done) {
    const c = core.match(/(이에요|예요|이야|이다)$/);
    if (c && core.length > c[1].length) {
      const stem = core.slice(0, -c[1].length);
      const bat = hasBatchim(stem.slice(-1));
      const map = { haeyo: bat ? '이에요' : '예요', seumnida: '입니다', banmal: bat ? '이야' : '야', community: '임' };
      core = stem + map[tone]; done = true;
    }
  }
  if (!done && /요$/.test(core) && (tone === 'banmal' || tone === 'community')) core = core.slice(0, -1);
  if (tone === 'community') tail = tail.replace(/\./g, '');
  return core + tail;
}

/** 내장 규칙 기반 대본 생성: 문장 점수 + 원문 순서 유지 → 장면 문자열 배열 */
export function buildScript(source, plan) {
  const sents = splitSentences(source).flatMap((s) => splitLong(s));
  if (!sents.length) return [];
  const tone = resolveTone(plan);
  const toks = sents.map(tokens);
  const freq = new Map();
  toks.forEach((ts) => new Set(ts).forEach((t) => { if (!STOP.has(t)) freq.set(t, (freq.get(t) || 0) + 1); }));
  const n = sents.length;
  let sc = sents.map((s, i) => {
    const ts = toks[i];
    let v = 0;
    ts.forEach((t) => { const f = freq.get(t) || 0; if (f > 1) v += Math.log(1 + f); });
    v = v / Math.sqrt(ts.length + 1);
    const L = charLen(s);
    if (/\d/.test(s)) v += plan.type === 'info' ? 1.4 : 0.6;
    if (i === 0) v += 2.2;
    if (i === n - 1) v += 0.8;
    if (/[!?]/.test(s)) v += 0.4;
    if (/^(첫째|둘째|셋째|넷째|다섯째|여섯째|일곱째|마지막|먼저|특히|결론|꿀팁)/.test(s)) v += plan.type === 'info' ? 1.1 : 0.3;
    if (L < 6) v -= 2; else if (L <= 40) v += 0.5;
    if (plan.type === 'clip') v -= Math.max(0, L - 26) * 0.08;
    return v;
  });
  if (plan.type === 'story') { const b = sc.slice(); sc = b.map((v, i) => v + 0.35 * (((b[i - 1] ?? v) + (b[i + 1] ?? v)) / 2)); }
  // 흐름 보정 — 앞 문장 없이 "그래서/하지만/또" 같은 말로 시작하면 토막 난 느낌이 되므로 감점, 끝맺음 문장은 살짝 가산
  const OPENERS = /^(그래서|그러니까|그런데|하지만|그리고|또는|또 |이때|그때|이곳|이날|그날|여기서|그래도|따라서|결국|그럼|한편|반면|예를 들면|특히)/;
  const ENDS_TONE = /(요|다|네요|죠|습니다|입니다|해요|이에요|예요|까)[.!?~\s]*$/;
  for (let i = 1; i < n; i++) {
    if (OPENERS.test(sents[i]) && sc[i - 1] < sc[i] - 0.4) sc[i] -= 1.6;
  }
  if (n > 1 && ENDS_TONE.test(sents[n - 1]) && charLen(sents[n - 1]) >= 8) sc[n - 1] += 1.1;
  const budget = Math.max(40, ((plan.length || 30) - INTRO_SEC) / CUE_SEC_PER_CHAR * 0.9);
  const order = sents.map((_, i) => i).sort((a, b) => sc[b] - sc[a]);
  const chosen = new Set();
  let used = 0;
  for (const i of order) {
    if (used >= budget) break;
    const c = charLen(sents[i]);
    if (used + c > budget * 1.08 && chosen.size >= 3) continue;
    chosen.add(i); used += c;
    // 연결어미로 끝난 조각은 바로 뒷문장까지 함께 담아 문장이 토막 나지 않게 한다
    if (!SENT_END.test(sents[i]) && sents[i + 1] != null && !chosen.has(i + 1)) {
      chosen.add(i + 1); used += charLen(sents[i + 1]);
    }
  }
  const sel = [...chosen].sort((a, b) => a - b);
  const scenes = [];
  let prev = -1;
  for (const i of sel) {
    // 연결어로 시작하는데 바로 앞 문장이 빠졌다면 장면 흐름이 끊기므로 건너뛴다
    if (OPENERS.test(sents[i]) && prev !== i - 1 && !chosen.has(i - 1)) continue;
    const s = convertTone(sents[i], tone);
    const last = scenes[scenes.length - 1];
    const left = last ? last[last.length - 1] : '';
    const unfinished = !!last && !SENT_END.test(left);
    // 바로 앞뒤 문장이고 둘 다 짧을 때만 한 장면으로 합친다 (관계없는 문장끼리 붙지 않도록)
    const shortPair = plan.type !== 'clip' && !!last && prev === i - 1 && last.length === 1 && charLen(left + ' ' + s) <= 64;
    if (last && (unfinished || shortPair) && charLen(left + ' ' + s) <= 90) last.push(s);
    else scenes.push([s]);
    prev = i;
  }
  return scenes.map((p) => p.join(' '));
}

/** AI/수동 대본 후처리: 45자 분할, 말줄임표 제거 */
export function tidyScenes(list) {
  return list.map((s) => normalizeText(s).replace(/\n+/g, ' ')).filter(Boolean)
    .flatMap((s) => { const parts = splitSentences(s).flatMap((x) => splitLong(x)); return parts.length > 1 && s.length > SENTENCE_MAX ? parts : [parts.join(' ') || s]; });
}

export function suggestTitle(src, plan) {
  const sents = splitSentences(src);
  const first = (sents[0] || '').replace(/[.!?。！？,，]+$/, '');
  const words = first.split(' ');
  let l1 = '';
  for (const w of words) { if ((l1 + ' ' + w).trim().length > 14) break; l1 = (l1 + ' ' + w).trim(); }
  l1 = (l1 || words[0] || '오늘의 쇼츠').replace(/[,，]$/, '');
  const freq = new Map();
  sents.forEach((s) => tokens(s).forEach((t) => { if (!STOP.has(t) && !/\d/.test(t)) freq.set(t, (freq.get(t) || 0) + 1); }));
  const kw = [...freq.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0] || '';
  const suf = { info: '핵심 정리', story: '실화 썰', clip: '하이라이트' }[plan.type] || '핵심 정리';
  return [l1, kw && !l1.includes(kw) ? `${kw} ${suf}` : suf];
}

/* ───────────────────────── 말하기 톤 (글 분위기 자동 분석) ───────────────────────── */
/**
 * 내레이션 말하기 톤 — 사람이 입력하지 않고 대본의 주제·분위기를 보고 자동으로 고른다.
 * label: 화면에 보여 줄 우리말, en: Gemini TTS style 지시문에 넣는 영어 표현.
 */
export const SPEECH_TONES = {
  bright: { label: '밝고 경쾌하게', en: 'a bright, cheerful and upbeat tone' },
  clear: { label: '또렷하고 신뢰감 있게', en: 'a clear, confident and trustworthy tone' },
  warm: { label: '따뜻하고 차분하게', en: 'a warm, gentle and calm tone' },
  lively: { label: '활기차고 힘 있게', en: 'an energetic, lively and confident tone' },
  calm: { label: '담담하고 차분하게', en: 'a calm, steady and low-key tone' },
};
export const DEFAULT_SPEECH_TONE = 'bright';
// 대본에 이 말이 나오면 그 분위기로 센다 (긴 낱말일수록 점수를 더 준다)
const TONE_HINTS = {
  bright: ['여행', '휴가', '나들이', '주말', '맛집', '카페', '브이로그', '일상', '산책', '데이트', '축제', '놀러', '즐거', '신나', '새로', '오픈', '선물', '체험', '숲', '아이들'],
  clear: ['부동산', '매매', '전세', '월세', '시세', '대출', '계약', '세금', '지원금', '신청', '절차', '방법', '조건', '꿀팁', '정보', '안내', '주의', '확인', '서류', '등기', '중개', '아파트', '상가', '주택', '투자', '수익', '비교', '정리', '가격', '얼마'],
  warm: ['후기', '솔직', '추억', '기억', '마음', '위로', '가족', '엄마', '아빠', '그리움', '감성', '힐링', '고마', '함께', '편지', '사랑', '아이'],
  lively: ['도전', '열정', '운동', '루틴', '습관', '갓생', '마라톤', '목표', '성공', '시작', '용기', '해냈'],
  calm: ['명상', '수면', '차분', '새벽', '고요', '사색', '독서', '책', '쉼', '천천히'],
};
export function speechTone(id) {
  const key = Object.prototype.hasOwnProperty.call(SPEECH_TONES, id) ? id : DEFAULT_SPEECH_TONE;
  return { id: key, ...SPEECH_TONES[key] };
}
/** TTS 지시문에 넣을 영어 스타일 문구 — 속도는 지시문이 아니라 버퍼를 늘리고 줄여서 낸다(timeStretch) */
export function speechToneStyle(id) {
  return speechTone(id).en;
}
/** AI가 고른 톤 값(영문 id 또는 우리말)을 id로 맞춘다. 알아보지 못하면 '' */
export function normalizeSpeechTone(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  const low = s.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(SPEECH_TONES, low)) return low;
  const ids = Object.keys(SPEECH_TONES);
  const exact = ids.find((id) => SPEECH_TONES[id].label === s);
  if (exact) return exact;
  // '밝고 경쾌한 톤'처럼 조금 다르게 와도 앞 두 글자로 알아본다
  return ids.find((id) => s.includes(SPEECH_TONES[id].label.slice(0, 2))) || '';
}
/** 대본 글 분위기로 말하기 톤 고르기 (API 호출 없이 내장 규칙) */
export function analyzeTone(text, plan) {
  const t = String(text || '');
  const score = {};
  Object.keys(SPEECH_TONES).forEach((id) => { score[id] = 0; });
  Object.keys(TONE_HINTS).forEach((id) => {
    TONE_HINTS[id].forEach((w) => { if (t.includes(w)) score[id] += Math.min(3, w.length); });
  });
  const byType = { info: 'clear', story: 'warm', clip: 'bright' }[(plan && plan.type) || ''] || '';
  if (byType) score[byType] += 2;
  const best = Object.keys(score).reduce((a, b) => (score[b] > score[a] ? b : a), DEFAULT_SPEECH_TONE);
  return score[best] > 0 ? best : (byType || DEFAULT_SPEECH_TONE);
}

/* ───────────────────────── 자막 큐 ───────────────────────── */
/** 한 줄(문장)을 9~15자 큐로 — 어절 단위 누적, 어절 중간 절단 금지 */
export function chunkLine(s) {
  s = String(s).replace(/\s+/g, ' ').trim().replace(/[.,。，]+$/, '');
  if (!s) return [];
  const words = s.split(' ');
  const out = [];
  let cur = '';
  for (const w of words) {
    if (!cur) { cur = w; continue; }
    if ((cur + ' ' + w).length <= CUE_MAX) cur += ' ' + w;
    else { out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < out.length - 1; i++) {
      const a = out[i].split(' ');
      if (a.length < 2) continue;
      const mv = a[a.length - 1];
      const na = a.slice(0, -1).join(' '), nb = mv + ' ' + out[i + 1];
      if (nb.length <= CUE_MAX && na.length >= 4 && Math.abs(na.length - nb.length) < Math.abs(out[i].length - out[i + 1].length)) {
        out[i] = na; out[i + 1] = nb;
      }
    }
  }
  return out.map((x) => x.replace(/[,，.·]+$/, ''));
}
export function chunkScene(text) { return splitSentences(text).flatMap(chunkLine).filter(Boolean); }
export const cueDur = (text) => clamp(charLen(text) * CUE_SEC_PER_CHAR, CUE_MIN_SEC, CUE_MAX_SEC);
/** 목소리 버퍼에서 "쉬는 지점"(RMS 최소)을 찾는다 — 자막이 실제 말이 멈추는 자리에서 바뀌도록 */
function quietBoundary(data, sr, approx, lo, hi) {
  const win = Math.max(1, Math.round(sr * 0.03));
  const a = Math.max(0, Math.round(lo * sr)), b = Math.min(data.length - win, Math.round(hi * sr));
  if (b <= a) return approx;
  let best = approx, bv = Infinity;
  const step = Math.max(1, Math.round(win / 3));
  for (let p = a; p <= b; p += step) {
    let e = 0;
    for (let k = 0; k < win; k += 2) e += data[p + k] * data[p + k];
    e *= 1 + Math.abs(p / sr - approx) / Math.max(0.05, hi - lo) * 0.4;
    if (e < bv) { bv = e; best = p / sr; }
  }
  return best;
}

/** 장면 + 큐 타임라인. voice: {durations:[], buffers?:[]} (장면별 음성 길이·버퍼) */
export function buildTimeline(P, pool, voice) {
  const intro = P.design.intro ? INTRO_SEC : 0;
  const all = (pool && (pool.all || pool)) || [];
  const n = all.length;
  const list = P.scenes || [];

  // 1) 장면 길이 — 음성·자막 길이 그대로 (여기는 예전과 같다)
  //    목소리 사이 쉼(0.3초)도 속도에 비례해 줄여, 속도를 바꿔도 같은 시간축 위에서 똑같이 움직이게 한다
  const vSpeed = Math.max(0.5, Math.min(3, Number(voice && voice.speed) || 1));
  const gap = 0.3 / vSpeed;
  const plan = list.map((sc, i) => {
    const texts = sc.cues && sc.cues.length ? sc.cues.map((x) => String(x).trim()).filter(Boolean) : chunkScene(sc.text || '');
    const durs = texts.map(cueDur);
    const base = durs.reduce((a, b) => a + b, 0);
    const vd = (voice && voice.durations && voice.durations[i]) || 0;
    const dur = sc.dur > 0 ? +sc.dur : vd ? Math.max(vd + gap, 1.2 / vSpeed) : texts.length ? base : 2;
    const cues = [];
    if (texts.length) {
      if (vd) {
        const span = Math.min(vd, dur);
        const tot = texts.reduce((a, x) => a + Math.max(1, charLen(x)), 0);
        const vbuf = voice && voice.buffers ? voice.buffers[i] : null;
        if (vbuf && typeof vbuf.getChannelData === 'function' && texts.length > 1) {
          // 글자 수 비례 위치 근처에서 실제 목소리가 쉬는 지점을 찾아 자막을 바꾼다 (자막·목소리 동기화)
          const data = vbuf.getChannelData(0), sr = vbuf.sampleRate || 24000;
          let prev = 0, acc = 0;
          texts.forEach((x, idx) => {
            const w = Math.max(1, charLen(x));
            acc += w;
            let end;
            if (idx === texts.length - 1) end = span;
            else {
              const approx = span * acc / tot;
              const lo = Math.max(prev + 0.25, approx - 0.45), hi = Math.min(span - 0.25, approx + 0.45);
              end = hi > lo ? quietBoundary(data, sr, approx, lo, hi) : approx;
              if (end <= prev + 0.2) end = Math.min(Math.max(prev + 0.2, span - 0.2), prev + 0.3);
            }
            end = clamp(end, prev + 0.05, span);
            cues.push({ text: x, start: prev, end });
            prev = end;
          });
        } else {
          let c = 0;
          texts.forEach((x) => { const d = span * Math.max(1, charLen(x)) / tot; cues.push({ text: x, start: c, end: c + d }); c += d; });
        }
      } else {
        const k = base > dur ? dur / base : 1;
        let c = 0;
        texts.forEach((x, j) => { const d = durs[j] * k; cues.push({ text: x, start: c, end: c + d }); c += d; });
      }
      const last = cues[cues.length - 1];
      if (last && dur - last.end < 0.8) last.end = dur;
    }
    return { dur, cues };
  });
  let total = plan.reduce((a, p) => a + p.dur, 0);

  // 2) 사진 간격 — 장면 길이(음성·자막)는 절대 임의로 늘리지 않는다.
  //    장면을 늘려 사진을 맞추면 목소리·자막보다 사진이 뒤늦게 흘러 '내용과 사진이 따로 노는' 영상이 된다.
  //    고른 사진 1~N을 본문 시간축(인트로 뒤 ~ 마지막 자막 끝)에 고르게 배분해, 마지막 사진이 내용과 함께 끝난다.
  const cycle = !!n && (n >= PHOTO_CYCLE_FROM || n > plan.length);
  const perMax = n >= 8 ? PHOTO_SEC_MAX : PHOTO_SEC_SPARSE;
  // 사진은 본문 시간(장면 길이의 합 = 인트로 제외) 안에만 배분한다 — 인트로 몫까지 세면 마지막 사진들이
  // 영상 끝에서 순서가 돌아가며 반복되어 내용과 사진이 따로 놀게 된다.
  // (여기서 total 은 아직 인트로를 더하기 전 값이다)
  const body = Math.max(0.2, total);
  let per = 0;
  if (cycle && body > 0) {
    // 사진이 시간보다 적으면 perMax 간격으로 돌려 쓰고(반복), 많으면 본문 길이를 사진 수로 나누어
    // n*per 이 본문 길이를 넘지 않게 한다 — 마지막 사진이 마지막 자막과 함께 정확히 끝난다.
    per = Math.max(0.05, Math.min(body / n, perMax));
  }

  // 3) 장면마다 그 시간에 화면에 걸리는 사진 목록
  const scenes = [];
  const used = [];
  let t = intro;
  plan.forEach((p, i) => {
    const sc = list[i];
    const picks = [];
    let off = 0;   // 장면 시작에서 첫 사진 전환까지 남은 시간 — 장면마다 위상이 틀어지지 않게
    if (cycle) {
      const k0 = Math.floor((t - intro) / per + 1e-6);
      // 장면 끝과 정확히 맞아떨어지는 사진은 다음 장면 것으로 넘긴다 (같은 사진이 두 번 보이지 않게)
      const k1 = Math.max(k0, Math.ceil((t + p.dur - intro) / per - 1e-6) - 1);
      for (let k = k0; k <= k1; k++) picks.push(all[((k % n) + n) % n].id);
      off = (t - intro) - k0 * per;
      // 직접 고른 사진은 이 장면의 첫 장으로 (그 장면만 위상을 새로 시작한다)
      if (sc.photoId && all.some((x) => x.id === sc.photoId) && picks[0] !== sc.photoId) { picks[0] = sc.photoId; off = 0; }
    } else {
      const pick = (sc.photoId && all.find((x) => x.id === sc.photoId)) || (n ? all[i % n] : null);
      if (pick) picks.push(pick.id);
    }
    const photos = picks.filter((id, k) => k === 0 || id !== picks[k - 1]);
    photos.forEach((id) => { if (!used.includes(id)) used.push(id); });
    scenes.push({ i, id: sc.id, start: t, dur: p.dur, end: t + p.dur, cues: p.cues, photos, photoId: photos[0] || null, photoPer: per || p.dur, photoOffset: off, transition: sc.transition || 'cut' });
    t += p.dur;
  });
  return { intro, scenes, total: Math.max(t, intro + 0.5), photoPer: per, photoCount: used.length, photoTotal: n };
}

/** 장면 안에서 local 초에 화면에 보여야 할 사진 한 장 (사진이 여러 장이면 순서대로 넘어간다)
 *  photoOffset: 장면 시작에서 첫 전환까지 남은 시간 — 전체 시간축과 같은 위상으로 넘어가게 한다 */
export function photoAt(sc, local) {
  const list = (sc && sc.photos) || (sc && sc.photoId ? [sc.photoId] : []);
  if (!list.length) return { id: null, i: 0, n: 0, dur: sc ? sc.dur : 1, local };
  if (list.length === 1) return { id: list[0], i: 0, n: 1, dur: sc.dur, local };
  const per = sc.photoPer > 0 ? sc.photoPer : sc.dur / list.length;
  const off = sc.photoOffset > 0 ? sc.photoOffset : 0;
  const k = clamp(Math.floor((local + off) / per), 0, list.length - 1);
  return { id: list[k], i: k, n: list.length, dur: per, local: local + off - k * per };
}
export function sceneIndexAt(tl, t) {
  const s = tl.scenes;
  if (!s.length) return -1;
  if (t < s[0].start) return 0;
  let lo = 0, hi = s.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (s[mid].start <= t) lo = mid; else hi = mid - 1; }
  return lo;
}
export function pickKeyword(text) {
  const words = text.split(' ');
  let best = 0, bv = -Infinity;
  words.forEach((w, i) => {
    const bare = w.replace(/[^가-힣a-zA-Z0-9]/g, '');
    const core = bare.length > 2 ? bare.replace(PARTICLE, '') : bare;
    let v = core.length;
    if (/\d/.test(w)) v += 10;
    if (STOP.has(core) || STOP.has(bare)) v -= 6;
    if (v > bv) { bv = v; best = i; }
  });
  return best;
}

/* ───────────────────────── 그리기 유틸 ───────────────────────── */
export function rr(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
let _tiny = null;
/** 얼굴 블러 — 감지된 얼굴 박스 전체(가로·세로 100% 타원)를 가린다.
 *  이전 버전은 80%만 가려 얼굴 가장자리가 비쳐 보였다.
 *  사진을 아주 작게 줄였다가 두 번에 걸쳐 다시 늘리는 모자이크 블러 — 이목구비를 알아볼 수 없게 한다. */
let _mid = null;
function blurRegion(ctx, img, f, iw, ih, fx, fy, fw, fh) {
  _tiny = _tiny || document.createElement('canvas');
  _mid = _mid || document.createElement('canvas');
  const tw = Math.max(3, Math.round(fw / 80)), th = Math.max(3, Math.round(fh / 80));
  _tiny.width = tw; _tiny.height = th;
  const t = _tiny.getContext('2d');
  t.imageSmoothingEnabled = true;
  t.drawImage(img, f.x * iw, f.y * ih, Math.max(1, f.w * iw), Math.max(1, f.h * ih), 0, 0, tw, th);
  // 한 번 중간 크기로 늘렸다가 다시 늘리면 픽셀 사각거림이 사라지고 남작한 덩어리만 남는다
  const mw = Math.max(5, Math.round(tw * 2.4)), mh = Math.max(5, Math.round(th * 2.4));
  _mid.width = mw; _mid.height = mh;
  const t2 = _mid.getContext('2d');
  t2.imageSmoothingEnabled = true;
  t2.drawImage(_tiny, 0, 0, tw, th, 0, 0, mw, mh);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(fx + fw / 2, fy + fh / 2, fw / 2, fh / 2, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(_mid, 0, 0, mw, mh, fx, fy, fw, fh);
  ctx.restore();
}
/** 얼굴 가리기 스티커 — 가면 10종(눈만 가려 입·미소는 살린다) + 얼굴 전체 스티커 5종.
 *  이모지 대신 캔버스 도형으로 그린다. (기기마다 이모지 모양·색이 달라지거나 아예 안 그려지는 경우가 있어 영상 결과가 달라진다) */
export const MASK_STICKERS = [
  { id: 'venetian', name: '베네치아 골드 가면', short: '베네치아' },
  { id: 'navy', name: '로열 네이비 가면', short: '네이비' },
  { id: 'rose', name: '로즈 깃털 가면', short: '로즈' },
  { id: 'fox', name: '숲속 여우 가면', short: '여우' },
  { id: 'owl', name: '지혜 부엉이 가면', short: '부엉이' },
  { id: 'butterfly', name: '봄나비 가면', short: '나비' },
  { id: 'leaf', name: '나뭇잎 요정 가면', short: '나뭇잎' },
  { id: 'cat', name: '고양이·치타 가면', short: '고양이' },
  { id: 'hero', name: '히어로 블랙 가면', short: '히어로' },
  { id: 'starlight', name: '별빛 파티 가면', short: '별빛' },
];
export const FACE_STICKERS = [
  { id: 'smile', name: '웃는 얼굴', short: '웃는얼굴' },
  { id: 'rabbit', name: '토끼', short: '토끼' },
  { id: 'bear', name: '곰', short: '곰' },
  { id: 'star', name: '별', short: '별' },
  { id: 'flower', name: '꽃', short: '꽃' },
];
export const STICKERS = [...MASK_STICKERS, ...FACE_STICKERS];
export const isMaskSticker = (id) => MASK_STICKERS.some((s) => s.id === id);
export const stickerOf = (id) => STICKERS.find((s) => s.id === id) || FACE_STICKERS[0];
/** 얼굴 박스 대비 스티커 지름 — 얼굴 앞면이 전혀 비치지 않게 박스에 꽉 차게 덮는다 (별은 눈 위치에 맞춰 따로 계산) */
const STICKER_SCALE = { smile: 1.07, rabbit: 1.08, bear: 1.08, flower: 1.08 };

/** 가면 10종 — 눈·눈썹·눈꼬리를 빈틈없이 덮는다. 눈구멍은 뚫지 않고(뚫으면 실제 눈이 보인다)
 *  속눈썹·반짝임·무늬로 채워 장식한다. (cx, cy) 중심에 가로 w·세로 h·기울기 rot 로 그린다.
 *  아래 가운데는 콧등만큼만 완만하게 파여 코끝과 입·미소는 그대로 보인다. 고개를 숙인 사진에서도
 *  양쪽 눈이 아래로 삐져나오지 않도록 가운데 파임을 낮추고(아래끝 Y(0.30)) 완만하게 만들었다. */
function drawEyeMask(ctx, id, cx, cy, w, h, rot) {
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot);
  const X = (v) => v * w, Y = (v) => v * h;
  const ex = 0.205;   // 눈 중심 가로 위치(가면 중심 기준, 얼굴 박스 폭 단위)
  const ey = 0.04;    // 눈 중심 세로 위치(가면 높이 단위)
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,.32)'; ctx.shadowBlur = h * 0.16; ctx.shadowOffsetY = h * 0.05;

  // 속눈썹 장식 — 눈 위로 3가닥씩 (눈구멍 대신 가면에 채워 넣는 장식)
  const lashes = (color, lw = 0.03, top = -0.10) => {
    ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.1, h * lw);
    [-1, 1].forEach((s) => {
      for (let i = -1; i <= 1; i++) {
        const bx = X(s * ex) + i * w * 0.055;
        ctx.beginPath(); ctx.moveTo(bx, Y(0.14)); ctx.quadraticCurveTo(bx + s * w * 0.02, Y(-0.02), bx + s * w * 0.055, Y(top)); ctx.stroke();
      }
    });
  };
  // 반짝임 별 (네 갈래)
  const sparkle = (sx, sy, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(sx, sy - r); ctx.quadraticCurveTo(sx, sy, sx + r, sy); ctx.quadraticCurveTo(sx, sy, sx, sy + r);
    ctx.quadraticCurveTo(sx, sy, sx - r, sy); ctx.quadraticCurveTo(sx, sy, sx, sy - r);
    ctx.closePath(); ctx.fill();
  };
  // 서양 무도회 가면(베네치아형) 공통 몸통
  const wingShape = () => {
    ctx.beginPath();
    ctx.moveTo(X(0), Y(-0.24));
    ctx.bezierCurveTo(X(0.08), Y(-0.30), X(0.14), Y(-0.36), X(0.19), Y(-0.44));
    ctx.bezierCurveTo(X(0.28), Y(-0.62), X(0.44), Y(-0.64), X(0.52), Y(-0.44));
    ctx.bezierCurveTo(X(0.56), Y(-0.22), X(0.50), Y(0.02), X(0.44), Y(0.16));
    ctx.bezierCurveTo(X(0.36), Y(0.34), X(0.24), Y(0.44), X(0.14), Y(0.36));
    ctx.bezierCurveTo(X(0.08), Y(0.31), X(0.04), Y(0.30), X(0), Y(0.30));
    ctx.bezierCurveTo(X(-0.04), Y(0.30), X(-0.08), Y(0.31), X(-0.14), Y(0.36));
    ctx.bezierCurveTo(X(-0.24), Y(0.44), X(-0.36), Y(0.34), X(-0.44), Y(0.16));
    ctx.bezierCurveTo(X(-0.50), Y(0.02), X(-0.56), Y(-0.22), X(-0.52), Y(-0.44));
    ctx.bezierCurveTo(X(-0.44), Y(-0.64), X(-0.28), Y(-0.62), X(-0.19), Y(-0.44));
    ctx.bezierCurveTo(X(-0.14), Y(-0.36), X(-0.08), Y(-0.30), X(0), Y(-0.24));
    ctx.closePath();
  };

  if (id === 'venetian' || id === 'navy' || id === 'rose') {
    // ① 베네치아 골드 · ② 로열 네이비 · ③ 로즈 깃털 — 무도회 가면 (색·장식만 다르다)
    const pal = {
      venetian: { c0: '#FFF6DC', c1: '#F1D188', c2: '#D2A24A', line: '#A5731C', fil: 'rgba(140,92,20,.55)', lash: '#A5731C', jewel: '#D93A5E', dot: '#FFFDF2', sheen: 'rgba(255,255,255,.6)' },
      navy: { c0: '#3552A3', c1: '#1C2F75', c2: '#0B1640', line: '#D5DEF0', fil: 'rgba(213,222,240,.5)', lash: '#E6ECF8', jewel: '#6FD0FF', dot: '#E6ECF8', sheen: 'rgba(255,255,255,.3)' },
      rose: { c0: '#FBC7D6', c1: '#EE8CA9', c2: '#C95A7F', line: '#FFF1F5', fil: 'rgba(255,241,245,.65)', lash: '#FFF4F7', jewel: '#F6D26B', dot: '#FFF7E0', sheen: 'rgba(255,255,255,.42)' },
    }[id];
    if (id === 'rose') {
      // 깃털은 가면 뒤에서 위로 솟는다 — 먼저 그린다
      [-1, 1].forEach((s) => {
        [[0.50, 0.17, -0.60, '#F9C3D3'], [0.58, 0.16, -0.40, '#F08BA8'], [0.44, 0.13, -0.22, '#FFE3EC']].forEach(([fx, fw2, fy2, col]) => {
          ctx.save();
          ctx.translate(X(s * fx), Y(-0.46));
          ctx.rotate(s * fy2);
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.ellipse(0, -h * 0.28, w * fw2 * 0.5, h * 0.36, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(184,69,104,.5)'; ctx.lineWidth = Math.max(0.8, h * 0.02);
          ctx.beginPath(); ctx.moveTo(0, h * 0.06); ctx.lineTo(0, -h * 0.56); ctx.stroke();
          ctx.restore();
        });
      });
    }
    wingShape();
    const g = ctx.createLinearGradient(0, Y(-0.62), 0, Y(0.45));
    g.addColorStop(0, pal.c0); g.addColorStop(0.55, pal.c1); g.addColorStop(1, pal.c2);
    ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1.2, h * 0.05); ctx.strokeStyle = pal.line; ctx.stroke();
    // 실 장식 물결
    ctx.strokeStyle = pal.fil; ctx.lineWidth = Math.max(1, h * 0.022);
    [-1, 1].forEach((s) => {
      ctx.beginPath(); ctx.moveTo(X(s * 0.42), Y(-0.20)); ctx.bezierCurveTo(X(s * 0.36), Y(-0.44), X(s * 0.20), Y(-0.46), X(s * 0.08), Y(-0.30)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(s * 0.20), Y(0.06)); ctx.quadraticCurveTo(X(s * 0.32), Y(0.20), X(s * 0.40), Y(0.14)); ctx.stroke();
    });
    lashes(pal.lash, 0.03);
    // 이마 보석 + 테
    ctx.fillStyle = pal.line;
    ctx.beginPath(); ctx.moveTo(X(0), Y(-0.44)); ctx.lineTo(X(0.07), Y(-0.26)); ctx.lineTo(X(0), Y(-0.08)); ctx.lineTo(X(-0.07), Y(-0.26)); ctx.closePath(); ctx.fill();
    ctx.fillStyle = pal.jewel;
    ctx.beginPath(); ctx.moveTo(X(0), Y(-0.37)); ctx.lineTo(X(0.042), Y(-0.26)); ctx.lineTo(X(0), Y(-0.15)); ctx.lineTo(X(-0.042), Y(-0.26)); ctx.closePath(); ctx.fill();
    // 진주 점 장식
    ctx.fillStyle = pal.dot;
    [-1, 1].forEach((s) => {
      [[0.12, -0.30], [0.22, -0.40], [0.34, -0.46], [0.44, -0.38]].forEach(([px, py]) => { ctx.beginPath(); ctx.arc(X(s * px), Y(py), w * 0.011, 0, Math.PI * 2); ctx.fill(); });
    });
    ctx.strokeStyle = pal.sheen; ctx.lineWidth = Math.max(1, h * 0.03);
    ctx.beginPath(); ctx.moveTo(X(-0.46), Y(-0.30)); ctx.quadraticCurveTo(X(-0.40), Y(-0.48), X(-0.26), Y(-0.52)); ctx.stroke();
  } else if (id === 'fox') {
    // ④ 숲속 여우 — 따뜻한 주황빛 얼굴, 뾰족한 귀, 복슬복슬한 볼 털과 크림빛 얼굴 무늬
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(X(0), Y(-0.20));
      ctx.bezierCurveTo(X(0.06), Y(-0.28), X(0.13), Y(-0.32), X(0.19), Y(-0.38));
      ctx.lineTo(X(0.32), Y(-0.86));
      ctx.lineTo(X(0.43), Y(-0.42));
      ctx.bezierCurveTo(X(0.50), Y(-0.24), X(0.52), Y(-0.06), X(0.54), Y(0.06));
      ctx.lineTo(X(0.60), Y(0.14)); ctx.lineTo(X(0.50), Y(0.18)); ctx.lineTo(X(0.55), Y(0.30)); ctx.lineTo(X(0.42), Y(0.28));
      ctx.bezierCurveTo(X(0.32), Y(0.42), X(0.18), Y(0.44), X(0.11), Y(0.36));
      ctx.bezierCurveTo(X(0.066), Y(0.31), X(0.04), Y(0.30), X(0), Y(0.30));
      ctx.bezierCurveTo(X(-0.04), Y(0.30), X(-0.066), Y(0.31), X(-0.11), Y(0.36));
      ctx.bezierCurveTo(X(-0.18), Y(0.44), X(-0.32), Y(0.42), X(-0.42), Y(0.28));
      ctx.lineTo(X(-0.55), Y(0.30)); ctx.lineTo(X(-0.50), Y(0.18)); ctx.lineTo(X(-0.60), Y(0.14)); ctx.lineTo(X(-0.54), Y(0.06));
      ctx.bezierCurveTo(X(-0.52), Y(-0.06), X(-0.50), Y(-0.24), X(-0.43), Y(-0.42));
      ctx.lineTo(X(-0.32), Y(-0.86));
      ctx.lineTo(X(-0.19), Y(-0.38));
      ctx.bezierCurveTo(X(-0.13), Y(-0.32), X(-0.06), Y(-0.28), X(0), Y(-0.20));
      ctx.closePath();
    };
    shape();
    const g = ctx.createLinearGradient(0, Y(-0.7), 0, Y(0.45));
    g.addColorStop(0, '#F7A254'); g.addColorStop(0.6, '#EC7D2D'); g.addColorStop(1, '#C95F1E');
    ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1.4, h * 0.045); ctx.strokeStyle = '#6E3A17'; ctx.stroke();
    // 안쪽 귀(크림빛)
    ctx.fillStyle = '#FFE6CC';
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.moveTo(X(s * 0.27), Y(-0.46)); ctx.lineTo(X(s * 0.315), Y(-0.75)); ctx.lineTo(X(s * 0.39), Y(-0.44));
      ctx.closePath(); ctx.fill();
    });
    // 크림빛 얼굴 무늬 — 눈 아래 콧등 쪽과 볼 (몸통 안에만 칠한다)
    ctx.save(); shape(); ctx.clip();
    ctx.fillStyle = '#FFF1DC';
    ctx.beginPath(); ctx.ellipse(X(0), Y(0.42), w * 0.20, h * 0.30, 0, 0, Math.PI * 2); ctx.fill();
    [-1, 1].forEach((s) => {
      ctx.beginPath(); ctx.ellipse(X(s * 0.30), Y(0.36), w * 0.15, h * 0.16, s * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFE2C2';
      ctx.beginPath(); ctx.ellipse(X(s * ex), Y(-0.18), w * 0.085, h * 0.06, s * 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFF1DC';
    });
    ctx.restore();
    // 여우 코 — 콧등 위, 진짜 코끝은 아래에 그대로 보인다
    ctx.fillStyle = '#3B2113';
    ctx.beginPath(); ctx.moveTo(X(-0.055), Y(0.10)); ctx.quadraticCurveTo(X(0), Y(0.06), X(0.055), Y(0.10)); ctx.quadraticCurveTo(X(0.03), Y(0.18), X(0), Y(0.19)); ctx.quadraticCurveTo(X(-0.03), Y(0.18), X(-0.055), Y(0.10)); ctx.closePath(); ctx.fill();
    lashes('#FFF4E4', 0.034);
    ctx.strokeStyle = 'rgba(255,244,228,.9)'; ctx.lineWidth = Math.max(1, h * 0.03); ctx.lineCap = 'round';
    [-1, 1].forEach((s) => {
      [-0.02, 0.12].forEach((dy) => {
        ctx.beginPath(); ctx.moveTo(X(s * 0.44), Y(dy)); ctx.quadraticCurveTo(X(s * 0.55), Y(dy - 0.02), X(s * 0.64), Y(dy + 0.03)); ctx.stroke();
      });
    });
  } else if (id === 'owl') {
    // ⑤ 지혜로운 부엉이 — 큰 깃털 얼굴 원판 두 개, 둥근 금테 안경, 주황 부리, 귀깃
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(X(0), Y(-0.20));
      ctx.bezierCurveTo(X(0.10), Y(-0.34), X(0.22), Y(-0.40), X(0.34), Y(-0.40));
      ctx.lineTo(X(0.40), Y(-0.84));
      ctx.lineTo(X(0.48), Y(-0.34));
      ctx.bezierCurveTo(X(0.56), Y(-0.12), X(0.55), Y(0.10), X(0.46), Y(0.24));
      ctx.bezierCurveTo(X(0.36), Y(0.40), X(0.20), Y(0.46), X(0.10), Y(0.36));
      ctx.bezierCurveTo(X(0.06), Y(0.31), X(0.04), Y(0.30), X(0), Y(0.30));
      ctx.bezierCurveTo(X(-0.04), Y(0.30), X(-0.06), Y(0.31), X(-0.10), Y(0.36));
      ctx.bezierCurveTo(X(-0.20), Y(0.46), X(-0.36), Y(0.40), X(-0.46), Y(0.24));
      ctx.bezierCurveTo(X(-0.55), Y(0.10), X(-0.56), Y(-0.12), X(-0.48), Y(-0.34));
      ctx.lineTo(X(-0.40), Y(-0.84));
      ctx.lineTo(X(-0.34), Y(-0.40));
      ctx.bezierCurveTo(X(-0.22), Y(-0.40), X(-0.10), Y(-0.34), X(0), Y(-0.20));
      ctx.closePath();
    };
    shape();
    const g = ctx.createLinearGradient(0, Y(-0.7), 0, Y(0.45));
    g.addColorStop(0, '#A87644'); g.addColorStop(0.55, '#7D4F26'); g.addColorStop(1, '#59330F');
    ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1.4, h * 0.045); ctx.strokeStyle = '#3F2410'; ctx.stroke();
    // 큰 얼굴 원판(밝은 베이지) — 눈을 통째로 덮는다
    ctx.save(); shape(); ctx.clip();
    const R = w * 0.225;
    [-1, 1].forEach((s) => {
      ctx.fillStyle = '#EDCB98';
      ctx.beginPath(); ctx.arc(X(s * ex), Y(ey), R, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#B8874F'; ctx.lineWidth = Math.max(1.2, h * 0.035);
      ctx.beginPath(); ctx.arc(X(s * ex), Y(ey), R * 0.66, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.restore();
    // 귀깃 안쪽
    ctx.fillStyle = '#EDCB98';
    [-1, 1].forEach((s) => {
      ctx.beginPath(); ctx.moveTo(X(s * 0.345), Y(-0.48)); ctx.lineTo(X(s * 0.385), Y(-0.74)); ctx.lineTo(X(s * 0.44), Y(-0.42)); ctx.closePath(); ctx.fill();
    });
    // 지혜의 둥근 금테 안경
    ctx.strokeStyle = '#F3CF86'; ctx.lineWidth = Math.max(1.3, h * 0.04);
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(X(s * ex), Y(ey), R * 0.80, 0, Math.PI * 2); ctx.stroke(); });
    ctx.beginPath(); ctx.moveTo(X(-ex + 0.05), Y(ey - 0.01)); ctx.quadraticCurveTo(X(0), Y(ey - 0.09), X(ex - 0.05), Y(ey - 0.01)); ctx.stroke();
    lashes('#4A2A12', 0.035, -0.09);
    // 부리 (주황) — 콧등 위
    ctx.fillStyle = '#F2A23C'; ctx.strokeStyle = '#8A5416'; ctx.lineWidth = Math.max(1, h * 0.03);
    ctx.beginPath();
    ctx.moveTo(X(0), Y(0.02)); ctx.quadraticCurveTo(X(0.075), Y(0.16), X(0), Y(0.30)); ctx.quadraticCurveTo(X(-0.075), Y(0.16), X(0), Y(0.02));
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // 깃털 무늬
    ctx.strokeStyle = 'rgba(63,36,16,.45)'; ctx.lineWidth = Math.max(1, h * 0.025);
    [[-0.30, -0.28], [0.30, -0.28], [-0.22, -0.34], [0.22, -0.34]].forEach(([px, py]) => {
      ctx.beginPath(); ctx.arc(X(px), Y(py), w * 0.035, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    });
  } else if (id === 'butterfly') {
    // ⑥ 봄나비 — 라일락·핑크빛 봄 날개, 잎맥 무늬, 더듬이
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(X(0), Y(-0.30));
      ctx.bezierCurveTo(X(0.10), Y(-0.54), X(0.30), Y(-0.70), X(0.50), Y(-0.58));
      ctx.bezierCurveTo(X(0.61), Y(-0.36), X(0.57), Y(-0.06), X(0.46), Y(0.08));
      ctx.bezierCurveTo(X(0.52), Y(0.24), X(0.43), Y(0.42), X(0.28), Y(0.44));
      ctx.bezierCurveTo(X(0.16), Y(0.44), X(0.11), Y(0.40), X(0.09), Y(0.33));
      ctx.bezierCurveTo(X(0.062), Y(0.31), X(0.04), Y(0.30), X(0), Y(0.30));
      ctx.bezierCurveTo(X(-0.04), Y(0.30), X(-0.062), Y(0.31), X(-0.09), Y(0.33));
      ctx.bezierCurveTo(X(-0.10), Y(0.34), X(-0.16), Y(0.44), X(-0.28), Y(0.44));
      ctx.bezierCurveTo(X(-0.43), Y(0.42), X(-0.52), Y(0.24), X(-0.46), Y(0.08));
      ctx.bezierCurveTo(X(-0.57), Y(-0.06), X(-0.61), Y(-0.36), X(-0.50), Y(-0.58));
      ctx.bezierCurveTo(X(-0.30), Y(-0.70), X(-0.10), Y(-0.54), X(0), Y(-0.30));
      ctx.closePath();
    };
    shape();
    const g = ctx.createLinearGradient(X(-0.5), Y(-0.6), X(0.5), Y(0.45));
    g.addColorStop(0, '#FFD3EA'); g.addColorStop(0.45, '#D3B0F5'); g.addColorStop(1, '#8E9FF0');
    ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1.4, h * 0.045); ctx.strokeStyle = '#6E55A8'; ctx.stroke();
    // 날개 잎맥 무늬와 점 (몸통 안에만)
    ctx.save(); shape(); ctx.clip();
    ctx.strokeStyle = 'rgba(110,85,168,.5)'; ctx.lineWidth = Math.max(1, h * 0.03); ctx.lineCap = 'round';
    [-1, 1].forEach((s) => {
      ctx.beginPath(); ctx.moveTo(X(s * 0.12), Y(-0.16)); ctx.quadraticCurveTo(X(s * 0.32), Y(-0.44), X(s * 0.50), Y(-0.50)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(s * 0.12), Y(0.02)); ctx.quadraticCurveTo(X(s * 0.30), Y(0.14), X(s * 0.42), Y(0.30)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(s * 0.24), Y(-0.30)); ctx.lineTo(X(s * 0.30), Y(-0.44)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(s * 0.34), Y(-0.40)); ctx.lineTo(X(s * 0.46), Y(-0.34)); ctx.stroke();
      ctx.fillStyle = '#FFF2B8';
      [[0.36, -0.36], [0.44, -0.20], [0.34, 0.22]].forEach(([px, py]) => { ctx.beginPath(); ctx.arc(X(s * px), Y(py), w * 0.028, 0, Math.PI * 2); ctx.fill(); });
    });
    ctx.restore();
    // 더듬이 두 개
    ctx.strokeStyle = '#6E55A8'; ctx.lineWidth = Math.max(1.2, h * 0.035); ctx.lineCap = 'round';
    [-1, 1].forEach((s) => {
      ctx.beginPath(); ctx.moveTo(X(s * 0.04), Y(-0.28)); ctx.quadraticCurveTo(X(s * 0.10), Y(-0.58), X(s * 0.22), Y(-0.64)); ctx.stroke();
      ctx.fillStyle = '#FFF2B8'; ctx.beginPath(); ctx.arc(X(s * 0.22), Y(-0.64), w * 0.025, 0, Math.PI * 2); ctx.fill();
    });
    lashes('rgba(255,255,255,.92)', 0.032);
  } else if (id === 'leaf') {
    // ⑦ 초록 나뭇잎 요정 — 가로로 길게 뻗은 잎 모양, 잎맥과 새순 잎 두 장
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(X(0), Y(-0.42));
      ctx.bezierCurveTo(X(0.14), Y(-0.48), X(0.34), Y(-0.36), X(0.54), Y(-0.04));
      ctx.bezierCurveTo(X(0.56), Y(0.06), X(0.50), Y(0.16), X(0.42), Y(0.24));
      ctx.bezierCurveTo(X(0.32), Y(0.40), X(0.18), Y(0.42), X(0.11), Y(0.35));
      ctx.bezierCurveTo(X(0.065), Y(0.31), X(0.04), Y(0.30), X(0), Y(0.30));
      ctx.bezierCurveTo(X(-0.04), Y(0.30), X(-0.065), Y(0.31), X(-0.11), Y(0.35));
      ctx.bezierCurveTo(X(-0.18), Y(0.42), X(-0.32), Y(0.40), X(-0.42), Y(0.24));
      ctx.bezierCurveTo(X(-0.50), Y(0.16), X(-0.56), Y(0.06), X(-0.54), Y(-0.04));
      ctx.bezierCurveTo(X(-0.34), Y(-0.36), X(-0.14), Y(-0.48), X(0), Y(-0.42));
      ctx.closePath();
    };
    // 새순 잎 두 장 (위쪽 양옆에서 돋는다)
    const sprout = (s) => {
      ctx.save();
      ctx.translate(X(s * 0.26), Y(-0.36));
      ctx.rotate(s * 0.75);
      ctx.fillStyle = '#B9E88C'; ctx.strokeStyle = '#2A6B3F'; ctx.lineWidth = Math.max(1.2, h * 0.035);
      ctx.beginPath(); ctx.ellipse(0, -h * 0.28, w * 0.075, h * 0.30, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(42,107,63,.55)'; ctx.lineWidth = Math.max(0.9, h * 0.022);
      ctx.beginPath(); ctx.moveTo(0, h * 0.0); ctx.lineTo(0, -h * 0.50); ctx.stroke();
      ctx.restore();
    };
    sprout(-1); sprout(1);
    shape();
    const g = ctx.createLinearGradient(X(-0.5), Y(-0.5), X(0.5), Y(0.4));
    g.addColorStop(0, '#D2F29C'); g.addColorStop(0.45, '#7DCB6E'); g.addColorStop(1, '#3C9A56');
    ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1.4, h * 0.045); ctx.strokeStyle = '#256B3D'; ctx.stroke();
    // 잎맥
    ctx.save(); shape(); ctx.clip();
    ctx.strokeStyle = 'rgba(37,107,61,.55)'; ctx.lineWidth = Math.max(1.1, h * 0.032); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(X(0), Y(-0.40)); ctx.lineTo(X(0), Y(0.08)); ctx.stroke();
    [-1, 1].forEach((s) => {
      ctx.beginPath(); ctx.moveTo(X(0), Y(-0.22)); ctx.quadraticCurveTo(X(s * 0.18), Y(-0.30), X(s * 0.40), Y(-0.26)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(0), Y(-0.06)); ctx.quadraticCurveTo(X(s * 0.22), Y(0.02), X(s * 0.44), Y(0.06)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(0), Y(0.06)); ctx.quadraticCurveTo(X(s * 0.18), Y(0.20), X(s * 0.30), Y(0.30)); ctx.stroke();
      ctx.fillStyle = '#FFF6C8';
      [[0.20, -0.36], [0.34, -0.24], [0.26, 0.16], [0.38, 0.14]].forEach(([px, py]) => { ctx.beginPath(); ctx.arc(X(s * px), Y(py), w * 0.02, 0, Math.PI * 2); ctx.fill(); });
    });
    ctx.restore();
    lashes('#F6FFE4', 0.034);
  } else if (id === 'cat') {
    // ⑧ 고양이·치타 — 금빛 재규어 털에 갈색 점박이, 뾰족한 귀와 수염
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(X(0), Y(-0.24));
      ctx.bezierCurveTo(X(0.06), Y(-0.32), X(0.15), Y(-0.36), X(0.22), Y(-0.40));
      ctx.lineTo(X(0.31), Y(-0.86));
      ctx.bezierCurveTo(X(0.41), Y(-0.62), X(0.45), Y(-0.36), X(0.48), Y(-0.15));
      ctx.bezierCurveTo(X(0.54), Y(0.03), X(0.50), Y(0.20), X(0.40), Y(0.28));
      ctx.bezierCurveTo(X(0.30), Y(0.42), X(0.16), Y(0.44), X(0.10), Y(0.35));
      ctx.bezierCurveTo(X(0.06), Y(0.31), X(0.04), Y(0.30), X(0), Y(0.30));
      ctx.bezierCurveTo(X(-0.04), Y(0.30), X(-0.06), Y(0.31), X(-0.10), Y(0.35));
      ctx.bezierCurveTo(X(-0.16), Y(0.44), X(-0.30), Y(0.42), X(-0.40), Y(0.28));
      ctx.bezierCurveTo(X(-0.50), Y(0.20), X(-0.54), Y(0.03), X(-0.48), Y(-0.15));
      ctx.bezierCurveTo(X(-0.45), Y(-0.36), X(-0.41), Y(-0.62), X(-0.31), Y(-0.86));
      ctx.lineTo(X(-0.22), Y(-0.40));
      ctx.bezierCurveTo(X(-0.15), Y(-0.36), X(-0.06), Y(-0.32), X(0), Y(-0.24));
      ctx.closePath();
    };
    shape();
    const g = ctx.createLinearGradient(0, Y(-0.7), 0, Y(0.45));
    g.addColorStop(0, '#F8CC7A'); g.addColorStop(0.55, '#E7A043'); g.addColorStop(1, '#BE7728');
    ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1.4, h * 0.045); ctx.strokeStyle = '#5E3413'; ctx.stroke();
    // 갈색 점박이 (몸통 안에만)
    ctx.save(); shape(); ctx.clip();
    ctx.fillStyle = 'rgba(74,42,16,.85)';
    [[-0.38, -0.26, 0.032], [-0.30, -0.12, 0.026], [-0.42, 0.08, 0.028], [-0.26, -0.34, 0.022], [-0.12, -0.36, 0.018],
     [0.38, -0.26, 0.032], [0.30, -0.12, 0.026], [0.42, 0.08, 0.028], [0.26, -0.34, 0.022], [0.12, -0.36, 0.018],
     [-0.34, 0.22, 0.022], [0.34, 0.22, 0.022]].forEach(([px, py, pr]) => {
      ctx.beginPath(); ctx.ellipse(X(px), Y(py), w * pr, w * pr * 0.8, 0.3, 0, Math.PI * 2); ctx.fill();
    });
    // 크림빛 입가 무늬
    ctx.fillStyle = '#FFF3DC';
    ctx.beginPath(); ctx.ellipse(X(0), Y(0.42), w * 0.19, h * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // 안쪽 귀
    ctx.fillStyle = '#F7A9A0';
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.moveTo(X(s * 0.255), Y(-0.47)); ctx.lineTo(X(s * 0.305), Y(-0.76)); ctx.lineTo(X(s * 0.39), Y(-0.44));
      ctx.closePath(); ctx.fill();
    });
    lashes('#3B2113', 0.035);
    // 고양이 코
    ctx.fillStyle = '#5E3413';
    ctx.beginPath(); ctx.moveTo(X(-0.04), Y(0.11)); ctx.lineTo(X(0.04), Y(0.11)); ctx.lineTo(X(0), Y(0.165)); ctx.closePath(); ctx.fill();
    // 수염
    ctx.strokeStyle = 'rgba(255,248,232,.9)'; ctx.lineWidth = Math.max(1, h * 0.032); ctx.lineCap = 'round';
    [-1, 1].forEach((s) => {
      [-0.04, 0.10, 0.24].forEach((dy) => {
        ctx.beginPath(); ctx.moveTo(X(s * 0.42), Y(dy)); ctx.quadraticCurveTo(X(s * 0.54), Y(dy - 0.03), X(s * 0.64), Y(dy + (dy > 0.15 ? 0.06 : -0.02))); ctx.stroke();
      });
    });
  } else if (id === 'hero') {
    // ⑨ 히어로 블랙 — 각진 날개, 검정 가죽에 라임빛 테두리
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(X(0), Y(-0.26));
      ctx.bezierCurveTo(X(0.08), Y(-0.36), X(0.16), Y(-0.40), X(0.24), Y(-0.46));
      ctx.bezierCurveTo(X(0.34), Y(-0.53), X(0.46), Y(-0.50), X(0.55), Y(-0.38));
      ctx.bezierCurveTo(X(0.49), Y(-0.22), X(0.49), Y(-0.02), X(0.44), Y(0.14));
      ctx.bezierCurveTo(X(0.36), Y(0.34), X(0.22), Y(0.42), X(0.12), Y(0.35));
      ctx.bezierCurveTo(X(0.07), Y(0.31), X(0.04), Y(0.30), X(0), Y(0.30));
      ctx.bezierCurveTo(X(-0.04), Y(0.30), X(-0.07), Y(0.31), X(-0.12), Y(0.35));
      ctx.bezierCurveTo(X(-0.22), Y(0.42), X(-0.36), Y(0.34), X(-0.44), Y(0.14));
      ctx.bezierCurveTo(X(-0.49), Y(-0.02), X(-0.49), Y(-0.22), X(-0.55), Y(-0.38));
      ctx.bezierCurveTo(X(-0.46), Y(-0.50), X(-0.34), Y(-0.53), X(-0.24), Y(-0.46));
      ctx.bezierCurveTo(X(-0.16), Y(-0.40), X(-0.08), Y(-0.36), X(0), Y(-0.26));
      ctx.closePath();
    };
    shape();
    const g = ctx.createLinearGradient(0, Y(-0.55), 0, Y(0.45));
    g.addColorStop(0, '#3A4152'); g.addColorStop(0.5, '#1B1E28'); g.addColorStop(1, '#08090D');
    ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1.4, h * 0.05); ctx.strokeStyle = '#C8F751'; ctx.stroke();
    // 날카로운 포인트 라인
    ctx.strokeStyle = 'rgba(200,247,81,.55)'; ctx.lineWidth = Math.max(1, h * 0.026); ctx.lineCap = 'round';
    [-1, 1].forEach((s) => {
      ctx.beginPath(); ctx.moveTo(X(s * 0.10), Y(-0.22)); ctx.lineTo(X(s * 0.34), Y(-0.34)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(s * 0.42), Y(-0.28)); ctx.lineTo(X(s * 0.47), Y(-0.36)); ctx.stroke();
    });
    // 이마 엠블럼 (번개)
    ctx.fillStyle = '#C8F751';
    ctx.beginPath(); ctx.moveTo(X(0.015), Y(-0.40)); ctx.lineTo(X(-0.045), Y(-0.24)); ctx.lineTo(X(0.0), Y(-0.24)); ctx.lineTo(X(-0.02), Y(-0.10)); ctx.lineTo(X(0.05), Y(-0.27)); ctx.lineTo(X(0.005), Y(-0.27)); ctx.closePath(); ctx.fill();
    lashes('#C8F751', 0.032);
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = Math.max(1, h * 0.032);
    ctx.beginPath(); ctx.moveTo(X(-0.34), Y(-0.28)); ctx.lineTo(X(-0.16), Y(-0.42)); ctx.stroke();
  } else {
    // ⑩ 별빛 파티 — 밤하늘 보랏빛 가면에 반짝이는 별과 금빛 테두리
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(X(0), Y(-0.28));
      ctx.bezierCurveTo(X(0.10), Y(-0.42), X(0.30), Y(-0.54), X(0.54), Y(-0.50));
      ctx.bezierCurveTo(X(0.48), Y(-0.30), X(0.50), Y(-0.04), X(0.42), Y(0.16));
      ctx.bezierCurveTo(X(0.34), Y(0.34), X(0.20), Y(0.44), X(0.11), Y(0.36));
      ctx.bezierCurveTo(X(0.065), Y(0.31), X(0.04), Y(0.30), X(0), Y(0.30));
      ctx.bezierCurveTo(X(-0.04), Y(0.30), X(-0.065), Y(0.31), X(-0.11), Y(0.36));
      ctx.bezierCurveTo(X(-0.20), Y(0.44), X(-0.34), Y(0.34), X(-0.42), Y(0.16));
      ctx.bezierCurveTo(X(-0.50), Y(-0.04), X(-0.48), Y(-0.30), X(-0.54), Y(-0.50));
      ctx.bezierCurveTo(X(-0.30), Y(-0.54), X(-0.10), Y(-0.42), X(0), Y(-0.28));
      ctx.closePath();
    };
    shape();
    const g = ctx.createLinearGradient(0, Y(-0.55), 0, Y(0.45));
    g.addColorStop(0, '#4E54C8'); g.addColorStop(0.5, '#252C82'); g.addColorStop(1, '#0D1136');
    ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1.4, h * 0.045); ctx.strokeStyle = '#F3D98B'; ctx.stroke();
    // 별빛 점들 (몸통 안에만)
    ctx.save(); shape(); ctx.clip();
    [[-0.34, -0.34, 0.032, '#FFF6D0'], [-0.24, -0.18, 0.018, '#FFE9A8'], [0.34, -0.34, 0.030, '#FFF6D0'], [0.24, -0.18, 0.016, '#FFE9A8'],
     [-0.42, 0.10, 0.022, '#FFF6D0'], [0.42, 0.10, 0.022, '#FFF6D0'], [-0.16, 0.20, 0.016, '#FFFFFF'], [0.16, 0.20, 0.016, '#FFFFFF']].forEach(([px, py, pr, col]) => sparkle(X(px), Y(py), w * pr, col));
    ctx.restore();
    // 이마 별
    sparkle(X(0), Y(-0.26), w * 0.05, '#FFE28A');
    lashes('#FFF3C4', 0.032);
    ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = Math.max(1, h * 0.03);
    ctx.beginPath(); ctx.moveTo(X(-0.44), Y(-0.34)); ctx.quadraticCurveTo(X(-0.36), Y(-0.46), X(-0.22), Y(-0.48)); ctx.stroke();
  }
  ctx.restore();
}

/** 스티커 한 개 — (cx, cy) 중심에 지름 size 로 그린다. 가면은 opt={w,h,rot} 로 가로·세로·기울기를 따로 받는다(없으면 미리보기용 비율) */
export function drawSticker(ctx, id, cx, cy, size, opt) {
  const k = id || 'smile';
  if (isMaskSticker(k)) {
    const w = opt && opt.w ? opt.w : Math.max(8, size);
    const h = opt && opt.h ? opt.h : w * 0.5;
    drawEyeMask(ctx, k, cx, cy, w, h, (opt && opt.rot) || 0);
    return;
  }
  const r = Math.max(4, size / 2);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = r * 0.22; ctx.shadowOffsetY = r * 0.05;
  if (k === 'rabbit') {
    // 귀 두 개 + 동그란 얼굴
    ctx.fillStyle = '#FFF7F2';
    ctx.strokeStyle = '#E4C7BE'; ctx.lineWidth = Math.max(1.5, r * 0.05);
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.ellipse(cx + s * r * 0.42, cy - r * 0.86, r * 0.24, r * 0.52, s * 0.16, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#F8C3CF';
      ctx.beginPath();
      ctx.ellipse(cx + s * r * 0.42, cy - r * 0.86, r * 0.11, r * 0.3, s * 0.16, 0, Math.PI * 2);
      ctx.fill(); ctx.fillStyle = '#FFF7F2';
    });
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3B2C28';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.ellipse(cx + s * r * 0.34, cy - r * 0.12, r * 0.09, r * 0.12, 0, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#F2859A';
    ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.2, r * 0.11, r * 0.08, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(59,44,40,.7)'; ctx.lineWidth = Math.max(1.2, r * 0.04); ctx.lineCap = 'round';
    [-1, 1].forEach((s) => {
      ctx.beginPath(); ctx.moveTo(cx + s * r * 0.16, cy + r * 0.34); ctx.quadraticCurveTo(cx + s * r * 0.34, cy + r * 0.42, cx + s * r * 0.46, cy + r * 0.3); ctx.stroke();
    });
  } else if (k === 'bear') {
    ctx.fillStyle = '#B4805A';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(cx + s * r * 0.72, cy - r * 0.72, r * 0.3, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#C99570';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F0D9BF';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(cx + s * r * 0.72, cy - r * 0.72, r * 0.15, 0, Math.PI * 2); ctx.fill(); });
    ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.34, r * 0.44, r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3B2C28';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(cx + s * r * 0.3, cy - r * 0.16, r * 0.1, 0, Math.PI * 2); ctx.fill(); });
    ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.22, r * 0.15, r * 0.11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3B2C28'; ctx.lineWidth = Math.max(1.2, r * 0.05); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy + r * 0.32); ctx.lineTo(cx, cy + r * 0.44); ctx.stroke();
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(cx + s * r * 0.14, cy + r * 0.44, r * 0.14, s > 0 ? 0 : Math.PI, s > 0 ? Math.PI : 0); ctx.stroke(); });
  } else if (k === 'star') {
    ctx.fillStyle = '#FFD34E';
    ctx.strokeStyle = '#FFF3C4'; ctx.lineWidth = Math.max(1.5, r * 0.07); ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr2 = i % 2 ? r * 0.46 : r;
      const x = cx + Math.cos(a) * rr2, y = cy + Math.sin(a) * rr2;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(59,44,40,.75)';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(cx + s * r * 0.2, cy + r * 0.02, r * 0.06, 0, Math.PI * 2); ctx.fill(); });
  } else if (k === 'flower') {
    ctx.fillStyle = '#F9B7CB';
    // 꽃잎을 크게 겹쳐 그려 꽃잎 사이(눈꼬리 쪽)로 이목구비가 비치지 않게 덮는다 + 가운데 빈틈 방지 바탕
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * r * 0.38, cy + Math.sin(a) * r * 0.38, r * 0.68, r * 0.55, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#FFE08A';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(200,120,60,.6)';
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * 0.13, cy + Math.sin(a) * r * 0.13, r * 0.04, 0, Math.PI * 2); ctx.fill();
    }
  } else { // smile
    ctx.fillStyle = '#FFE08A';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.94, 0, Math.PI * 2); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1.5, r * 0.07); ctx.strokeStyle = '#FFF6D8'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,140,150,.5)';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(cx + s * r * 0.55, cy + r * 0.16, r * 0.14, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#3B2C28';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.ellipse(cx + s * r * 0.33, cy - r * 0.14, r * 0.085, r * 0.12, 0, 0, Math.PI * 2); ctx.fill(); });
    ctx.strokeStyle = '#3B2C28'; ctx.lineWidth = Math.max(1.5, r * 0.075); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy + r * 0.06, r * 0.3, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
  }
  ctx.restore();
}
/** 얼굴 하나의 양쪽 눈 위치와 기울기 — 저장된 눈 좌표(f.eyes)를 쓰고, 없으면(예전 캐시·손으로 지정한 곳) 얼굴 박스 높이의 44% 지점으로 추정한다(고개 숙인 사진에 맞춘 위치). 좌표는 캔버스 px. */
export function faceEyeLine(f, fx, fy, fw, fh) {
  let e0, e1;
  const es = f && f.eyes;
  if (Array.isArray(es) && es.length === 2 && es.every((e) => e && Number.isFinite(e.x) && Number.isFinite(e.y))) {
    e0 = { x: fx + ((es[0].x - f.x) / f.w) * fw, y: fy + ((es[0].y - f.y) / f.h) * fh };
    e1 = { x: fx + ((es[1].x - f.x) / f.w) * fw, y: fy + ((es[1].y - f.y) / f.h) * fh };
  } else {
    e0 = { x: fx + fw * 0.32, y: fy + fh * 0.44 };
    e1 = { x: fx + fw * 0.68, y: fy + fh * 0.44 };
  }
  if (e0.x > e1.x) { const t = e0; e0 = e1; e1 = t; }
  return { cx: (e0.x + e1.x) / 2, cy: (e0.y + e1.y) / 2, rot: Math.atan2(e1.y - e0.y, e1.x - e0.x) };
}

/** 얼굴 하나에 스티커를 그릴 자리(캔버스 px).
 *  가면은 양쪽 눈 위치·기울기에 맞춰(눈썹·눈꼬리·아래 눈꺼풀까지 덮게 넉넉한 폭·높이), 별은 눈 선을 가운데로 크게,
 *  나머지 동그란 스티커는 얼굴 박스 가운데에 박스에 꽉 차게 그린다.
 *  faceEyeLine·faceBox 로 눈 선·사각형을 직접 넘길 수도 있다(3단계 장면별 위치 조정용). */
export function stickerPlace(f, fx, fy, fw, fh, id) {
  const k = id || 'smile';
  const mn = Math.min(fw, fh);
  if (isMaskSticker(k)) {
    const e = faceEyeLine(f, fx, fy, fw, fh);
    // 중심을 눈 선보다 살짝 아래(+0.02h)로, 높이를 0.54h로 키워 고개 숙인 사진에서도 눈 아래가 가려지게
    return { cx: e.cx, cy: e.cy + fh * 0.02, rot: e.rot, w: fw * 1.0, h: fh * 0.54, size: 0 };
  }
  if (k === 'star') {
    const e = faceEyeLine(f, fx, fy, fw, fh);
    return { cx: e.cx, cy: e.cy + fh * 0.12, rot: 0, w: 0, h: 0, size: mn * 1.44 };
  }
  return { cx: fx + fw / 2, cy: fy + fh / 2, rot: 0, w: 0, h: 0, size: mn * (STICKER_SCALE[k] || 1.07) };
}

/** 사진 위 한 얼굴 가리기 — 스티커는 얼굴 박스에 꽉 차게(가면은 눈에 맞춰), 블러는 얼굴 박스 전체 타원.
 *  adj = { x, y, s } 를 넘기면 가면·스티커를 얼굴 박스 폭·높이 기준으로 옮기고(x·y) 크기를 배율(s)만큼 바꾼다(3단계 장면별 위치·크기 조정). */
function coverFace(ctx, mode, sticker, img, f, iw, ih, fx, fy, fw, fh, adj) {
  if (mode === 'blur' || mode === 'ai') { blurRegion(ctx, img, f, iw, ih, fx, fy, fw, fh); return; }
  const id = sticker || 'smile';
  const p = stickerPlace(f, fx, fy, fw, fh, id);
  const ax = (adj && Number.isFinite(adj.x)) ? adj.x : 0, ay = (adj && Number.isFinite(adj.y)) ? adj.y : 0;
  const as = (adj && Number.isFinite(adj.s) && adj.s > 0) ? adj.s : 1;
  const cx = p.cx + ax * fw, cy = p.cy + ay * fh;
  if (isMaskSticker(id)) drawSticker(ctx, id, cx, cy, 0, { w: p.w * as, h: p.h * as, rot: p.rot });
  else drawSticker(ctx, id, cx, cy, p.size * as);
}
/** 비교 시트·검사용 · 3단계 위치 편집기 — 사진 좌표(캔버스 px)로 얼굴 하나를 바로 가린다 */
export function drawFaceCover(ctx, mode, sticker, img, f, fx, fy, fw, fh, adj) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  coverFace(ctx, mode, sticker, img, f, iw, ih, fx, fy, fw, fh, adj);
}
function drawPhoto(ctx, A, s, x, y, w, h, scale = 1, alpha = 1) {
  const ph = s && s.photoId ? A.get(s.photoId) : null;
  const img = ph && ph.img;
  const iw = img ? img.naturalWidth || img.width : 0, ih = img ? img.naturalHeight || img.height : 0;
  if (!iw || !ih) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#273042'); g.addColorStop(1, '#10141b');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    return;
  }
  if (!(alpha > 0.002)) return;
  const k = Math.max(w / iw, h / ih) * scale;
  const dw = iw * k, dh = ih * k, dx = x + (w - dw) / 2, dy = y + (h - dh) / 2;
  // 사진 그리기는 반드시 자기 save/restore 안에서, 알파는 곱해서만 적용한다.
  // (호출자가 ctx.globalAlpha를 직접 만지다 0이 남으면 사진이 통째로 사라진다)
  ctx.save();
  if (alpha !== 1) ctx.globalAlpha = ctx.globalAlpha * alpha;
  ctx.drawImage(img, dx, dy, dw, dh);
  // 장면별 따로 가리기(3단계) — A.faceFor(photoId) 가 있으면 그 사진의 설정을, 없으면 전체 설정(A.faceMode)을 쓴다
  const fc = (A.faceFor && s && s.photoId) ? A.faceFor(s.photoId) : null;
  const mode = fc ? fc.mode : A.faceMode;
  const sticker = fc ? fc.sticker : A.faceSticker;
  const adj = fc ? fc.adj : null;
  if (mode && mode !== 'none' && ph.faces && ph.faces.length && !(mode === 'ai' && ph.ai)) {
    for (const f of ph.faces) {
      const fx = dx + f.x * dw, fy = dy + f.y * dh, fw = f.w * dw, fh = f.h * dh;
      if (mode === 'blur' || mode === 'ai') { blurRegion(ctx, img, f, iw, ih, fx, fy, fw, fh); continue; }
      // 얼굴마다 따로 옮긴 위치·크기(f.adj)가 있으면 그것을, 없으면 장면 단위 보정(adj)을 쓴다
      const fadj = f.adj ? { x: +f.adj.x || 0, y: +f.adj.y || 0, s: +f.adj.s || 1 } : adj;
      // 스티커는 위치·크기를 지금 변형(페이드·슬라이드·켠번즈)에 맞춰 기억해 두었다가
      // 레이아웃의 어두운 그라데이션 위에 다시 그린다 — 그래야 스티커 색이 축늘게 죽지 않는다.
      if (A.deferCovers) {
        (A.covers ||= []).push({ m: ctx.getTransform(), a: ctx.globalAlpha, sticker, adj: fadj, img, f, iw, ih, fx, fy, fw, fh });
      } else coverFace(ctx, mode, sticker, img, f, iw, ih, fx, fy, fw, fh, fadj);
    }
  }
  ctx.restore();
}
/** 대기해 둔 스티커를 원래 변형 그대로 다시 그린다 (그라데이션·사진 위, 자막·제목 아래) */
function flushCovers(ctx, A) {
  const list = A.covers;
  if (!list || !list.length) return;
  for (const c of list) {
    ctx.save();
    ctx.setTransform(c.m);
    if (c.a !== 1) ctx.globalAlpha = c.a;
    coverFace(ctx, 'sticker', c.sticker, c.img, c.f, c.iw, c.ih, c.fx, c.fy, c.fw, c.fh, c.adj);
    ctx.restore();
  }
  list.length = 0;
}
const kenBurns = (s, local) => (s.transition === 'zoom' ? 1 + 0.06 * clamp(local / s.dur, 0, 1) : 1);
function drawPhotoArea(ctx, fr, x, y, w, h, r) {
  const { sc, prev, local, A } = fr;
  ctx.save();
  rr(ctx, x, y, w, h, r); ctx.clip();
  ctx.fillStyle = '#151a22'; ctx.fillRect(x, y, w, h);
  if (prev && sc.transition === 'fade' && local < 0.25) {
    drawPhoto(ctx, A, prev, x, y, w, h, kenBurns(prev, prev.dur), 1);
    drawPhoto(ctx, A, sc, x, y, w, h, kenBurns(sc, local), clamp(local / 0.25, 0, 1));
  } else if (prev && sc.transition === 'slide' && local < 0.35) {
    const e = easeOut(local / 0.35);
    ctx.save(); ctx.translate(-w * e, 0); drawPhoto(ctx, A, prev, x, y, w, h, kenBurns(prev, prev.dur)); ctx.restore();
    ctx.save(); ctx.translate(w * (1 - e), 0); drawPhoto(ctx, A, sc, x, y, w, h, kenBurns(sc, local)); ctx.restore();
  } else {
    drawPhoto(ctx, A, sc, x, y, w, h, kenBurns(sc, local));
  }
  ctx.restore();
}

/* ───────────────────────── 레이아웃 5종 (렌더 함수 분리) ───────────────────────── */
function layoutFull(ctx, fr) {
  drawPhotoArea(ctx, fr, 0, 0, W, H, 0);
  let g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, 'rgba(0,0,0,.72)'); g.addColorStop(0.55, 'rgba(0,0,0,.34)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 720);
  g = ctx.createLinearGradient(0, 1150, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.45, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,.8)');
  ctx.fillStyle = g; ctx.fillRect(0, 1150, W, H - 1150);
  return { c1: '#FFFFFF', c2: '#C8F751', kw: '#C8F751', titleShadow: true, subDefault: 'shadow', light: false };
}
function layoutMint(ctx, fr) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  drawPhotoArea(ctx, fr, 90, 460, 900, 1200, 20);
  return { c1: '#FFFFFF', c2: '#2EF2C0', kw: '#2EF2C0', titleShadow: false, subDefault: 'strip', light: false };
}
function layoutInfo(ctx, fr) {
  ctx.fillStyle = '#F7F2E8'; ctx.fillRect(0, 0, W, H);
  // 제목 위 짧은 먹선 — 쇼핑 모드에서는 상단 상품 배지가 그 자리에 오므로 그리지 않는다
  if (!fr.shop) { ctx.fillStyle = '#111418'; ctx.fillRect(470, 120, 140, 6); }
  ctx.save(); ctx.shadowColor = 'rgba(17,20,24,.14)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16;
  ctx.fillStyle = '#fff'; rr(ctx, 60, 470, 960, 960, 28); ctx.fill(); ctx.restore();
  drawPhotoArea(ctx, fr, 60, 470, 960, 960, 28);
  return { c1: '#111418', c2: '#04A784', kw: '#04A784', titleShadow: false, subDefault: 'ink', light: true };
}
function layoutDark(ctx, fr) {
  ctx.fillStyle = '#111111'; ctx.fillRect(0, 0, W, H);
  drawPhotoArea(ctx, fr, 60, 470, 960, 960, 28);
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.lineWidth = 2; rr(ctx, 60, 470, 960, 960, 28); ctx.stroke(); ctx.restore();
  return { c1: '#FFFFFF', c2: '#C8F751', kw: '#C8F751', titleShadow: false, subDefault: 'pill', light: false };
}
function layoutCard(ctx, fr) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#FFE3EC'); g.addColorStop(0.5, '#E3F6F0'); g.addColorStop(1, '#E6E8FF');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const blob = (x, y, r, c) => { const rg = ctx.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, c); rg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
  blob(900, 250, 420, 'rgba(200,247,81,.35)'); blob(150, 1700, 480, 'rgba(6,195,154,.22)');
  ctx.save(); ctx.shadowColor = 'rgba(17,20,24,.18)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
  ctx.fillStyle = '#FFFFFF'; rr(ctx, 60, 450, 960, 1270, 48); ctx.fill(); ctx.restore();
  // 라벨·진행 바 없이 사진 520~1380 · 자막 영역(1404~1576)과 겹치지 않게 위쪽 여백 70px로 맞춘다
  drawPhotoArea(ctx, fr, 110, 520, 860, 860, 32);
  return { c1: '#111418', c2: '#04A784', kw: '#04A784', titleShadow: false, subDefault: 'ink', light: true, subMaxW: 840 };
}
const LAYOUT_FN = { full: layoutFull, mint: layoutMint, info: layoutInfo, dark: layoutDark, card: layoutCard };

/* ───────────────────────── 제목 ───────────────────────── */
const plain = (s) => String(s || '').replace(/\*/g, '');
function drawRich(ctx, text, cx, cy, color, kwColor, stroke) {
  const segs = String(text).split(/\*([^*]+)\*/);
  const total = ctx.measureText(plain(text)).width;
  let x = cx - total / 2;
  ctx.textAlign = 'left';
  segs.forEach((seg, i) => {
    if (!seg) return;
    if (stroke) { ctx.lineWidth = stroke.w; ctx.strokeStyle = stroke.c; ctx.lineJoin = 'round'; ctx.strokeText(seg, x, cy); }
    ctx.fillStyle = i % 2 ? kwColor : color;
    ctx.fillText(seg, x, cy);
    x += ctx.measureText(seg).width;
  });
  ctx.textAlign = 'center';
}
function fitSize(ctx, f, lines, sizes, maxW) {
  for (const s of sizes) {
    ctx.font = fontCss(f, s * f.scale); setLS(ctx, s * f.scale);
    if (lines.every((l) => ctx.measureText(plain(l)).width <= maxW)) return s * f.scale;
  }
  const s = sizes[sizes.length - 1] * f.scale;
  ctx.font = fontCss(f, s); setLS(ctx, s);
  const mw = Math.max(...lines.map((l) => ctx.measureText(plain(l)).width));
  return Math.max(36, Math.floor(s * maxW / mw));
}
function drawTitle(ctx, P, th) {
  const d = P.design;
  const lines = [d.title1, d.title2].map((s, i) => ({ text: String(s || '').trim(), i })).filter((l) => l.text);
  if (!lines.length) return;
  const f = fontOf(d.font);
  ctx.save();
  const fs = fitSize(ctx, f, lines.map((l) => l.text), [84, 72, 64], 960);
  ctx.font = fontCss(f, fs); setLS(ctx, fs);
  ctx.textBaseline = 'middle';
  const lh = fs * 1.15;
  let cy = (TITLE_TOP + TITLE_BOTTOM) / 2 - (lh * lines.length) / 2 + lh / 2;
  if (th.titleShadow) { ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 4; }
  for (const l of lines) {
    const color = l.i === 0 ? d.titleColor1 || th.c1 : d.titleColor2 || th.c2;
    drawRich(ctx, l.text, W / 2, cy, color, d.titleColor2 || th.c2);
    cy += lh;
  }
  ctx.restore();
}

/* ───────────────────────── 자막 (프리셋 10종) ───────────────────────── */
function drawSubtitle(ctx, P, cue, local, th) {
  const d = P.design;
  const preset = d.preset || 'shadow';
  const style = preset === 'shadow' ? th.subDefault || 'shadow' : preset;
  const f = preset === 'serif' ? SERIF : fontOf(d.font);
  let fs = (+d.subSize || 62) * f.scale;
  const maxW = th.subMaxW || 940;
  const text = cue.text;
  ctx.font = fontCss(f, fs); setLS(ctx, fs);
  let lines = [text];
  if (ctx.measureText(text).width > maxW) {
    if (!/\s/.test(text) && text.length > CUE_MAX) { const mid = Math.ceil(text.length / 2); lines = [text.slice(0, mid), text.slice(mid)]; }
    const mw = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (mw > maxW) { fs *= maxW / mw; ctx.font = fontCss(f, fs); setLS(ctx, fs); }
  }
  const n = lines.length;
  let lh = fs * 1.15;
  const pos = d.subPos || 'bottom';
  const bottom = (pos === 'top' ? 760 : pos === 'middle' ? 1180 : SUB_BOTTOM) + (+d.subOffsetY || 0);
  if (pos === 'bottom' && n * lh > bottom - SUB_MAX_TOP) lh = Math.max(fs, (bottom - SUB_MAX_TOP) / n);
  const a = clamp((local - cue.start) / 0.1, 0, 1);
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.translate(0, (1 - a) * 6);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const ys = lines.map((_, k) => bottom - (n - k - 0.5) * lh);
  const maxLW = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const top = bottom - n * lh;
  const box = (px, py, r, fill) => { ctx.fillStyle = fill; rr(ctx, W / 2 - maxLW / 2 - px, top - py, maxLW + px * 2, n * lh + py * 2, r); ctx.fill(); };
  const strokeAll = (c, w) => { ctx.lineJoin = 'round'; ctx.miterLimit = 2; ctx.lineWidth = w; ctx.strokeStyle = c; lines.forEach((l, k) => ctx.strokeText(l, W / 2, ys[k])); };
  const fillAll = (c) => { ctx.fillStyle = c; lines.forEach((l, k) => ctx.fillText(l, W / 2, ys[k])); };
  const shadowOn = (c = 'rgba(0,0,0,.55)', b = 18, y = 3) => { ctx.shadowColor = c; ctx.shadowBlur = b; ctx.shadowOffsetY = y; };
  const shadowOff = () => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; };
  const forceBg = !!d.subBg;
  const ink = th.light;
  switch (style) {
    case 'shadow':
      if (forceBg) box(30, 14, 24, 'rgba(0,0,0,.5)');
      shadowOn(); strokeAll('rgba(0,0,0,.6)', fs * 0.14); shadowOff(); fillAll('#FFFFFF');
      break;
    case 'ink':
      if (forceBg) box(30, 14, 24, 'rgba(255,255,255,.85)');
      fillAll('#111418');
      break;
    case 'strip':
      ctx.fillStyle = 'rgba(0,0,0,.88)'; ctx.fillRect(0, top - 22, W, n * lh + 44);
      fillAll('#FFFFFF');
      break;
    case 'pill':
      box(40, 16, (n * lh + 32) / 2, 'rgba(255,255,255,.16)');
      ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 2; ctx.stroke();
      fillAll('#FFFFFF');
      break;
    case 'round':
      box(34, 16, 28, ink ? 'rgba(17,20,24,.82)' : 'rgba(0,0,0,.58)');
      fillAll('#FFFFFF');
      break;
    case 'red':
      if (forceBg) box(30, 14, 24, 'rgba(0,0,0,.45)');
      shadowOn('rgba(0,0,0,.4)', 10, 4); strokeAll('#1A0000', fs * 0.34); shadowOff();
      strokeAll('#F2262E', fs * 0.22); fillAll('#FFFFFF');
      break;
    case 'neon':
      if (forceBg) box(30, 14, 24, 'rgba(0,0,0,.55)');
      shadowOn('#2BFFD0', 34, 0); fillAll(ink ? '#063B30' : '#F0FFFB'); fillAll(ink ? '#063B30' : '#F0FFFB'); shadowOff();
      strokeAll('rgba(43,255,208,.9)', 2);
      break;
    case 'gold': {
      if (forceBg) box(30, 14, 24, 'rgba(0,0,0,.5)');
      const g = ctx.createLinearGradient(0, top, 0, bottom);
      g.addColorStop(0, '#FFF6C2'); g.addColorStop(0.5, '#F5C842'); g.addColorStop(1, '#B9860C');
      shadowOn('rgba(0,0,0,.5)', 14, 4); strokeAll('#3A2500', fs * 0.15); shadowOff(); fillAll(g);
      break;
    }
    case 'memo': {
      const cy = top + (n * lh) / 2;
      ctx.translate(W / 2, cy); ctx.rotate(-0.025); ctx.translate(-W / 2, -cy);
      shadowOn('rgba(0,0,0,.28)', 18, 8); box(36, 20, 12, '#FFE45C'); shadowOff();
      ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(W / 2 - 70, top - 38, 140, 34);
      fillAll('#1A1A1A');
      break;
    }
    case 'lime':
      shadowOn('rgba(0,0,0,.25)', 14, 6); box(40, 16, (n * lh + 32) / 2, '#C8F751'); shadowOff();
      fillAll('#0B0E13');
      break;
    case 'serif': {
      if (forceBg) box(30, 14, 24, ink ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.5)');
      const c = ink ? '#2B2118' : '#FFF8EC';
      if (!ink) shadowOn('rgba(0,0,0,.6)', 16, 3);
      fillAll(c); shadowOff();
      ctx.fillStyle = ink ? 'rgba(43,33,24,.5)' : 'rgba(255,248,236,.7)';
      const yc = top + (n * lh) / 2;
      ctx.fillRect(W / 2 - maxLW / 2 - 86, yc - 1.5, 56, 3); ctx.fillRect(W / 2 + maxLW / 2 + 30, yc - 1.5, 56, 3);
      break;
    }
    case 'keyword': {
      if (forceBg) box(30, 14, 24, ink ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.5)');
      const base = ink ? '#111418' : '#FFFFFF', kc = d.titleColor2 || th.kw || '#C8F751';
      if (n === 1) {
        const words = text.split(' '), ki = pickKeyword(text);
        const full = ctx.measureText(text).width;
        const x0 = W / 2 - full / 2;
        ctx.textAlign = 'left';
        let off = 0;
        const pass = (strokeIt) => {
          off = 0;
          words.forEach((w, i) => {
            const x = x0 + ctx.measureText(words.slice(0, i).join(' ') + (i ? ' ' : '')).width;
            if (strokeIt) { ctx.lineJoin = 'round'; ctx.lineWidth = fs * 0.14; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(w, x, ys[0]); }
            else { ctx.fillStyle = i === ki ? kc : base; ctx.fillText(w, x, ys[0]); }
          });
        };
        if (!ink) { shadowOn(); pass(true); shadowOff(); }
        pass(false);
      } else { if (!ink) { shadowOn(); strokeAll('rgba(0,0,0,.6)', fs * 0.14); shadowOff(); } fillAll(kc); }
      break;
    }
    default:
      fillAll('#FFFFFF');
  }
  ctx.restore();
}

/* ───────────────────────── 쇼핑 배지 (쇼핑 모드) ─────────────────────────
   쇼츠픽(/shorts/)의 쇼핑 쇼츠 배지를 Pro 렌더러에 맞춰 옮겼다.
   상단: 흰 알약 배지(배지 이름 + 상품명) — 제목(180~420) 위, y 96.
   하단: 금색 가격·혜택 리본 — 자막(1560) 아래, y 1596.
   자막보다 먼저 그려서 자막이 항상 위에 오게 한다(자막을 아래로 끌어도 글자가 이긴다). */
const shopFont = (px, w = 800) => `${w} ${Math.round(px)}px ${FONTS[0].family}${FALLBACK}`;
function shopOf(P) {
  return P && P.source && P.source.mode === 'shop' && P.classic && P.classic.shop ? P.classic.shop : null;
}
function drawShopTop(ctx, s) {
  const name = String(s.name || '').trim();
  const brand = String(s.brand || '').trim();
  if (!name && !brand) return;
  const label = brand || 'SHOP';
  const x = 40, y = 96, h = 58, pad = 18;
  ctx.save();
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.font = shopFont(26, 800);
  const lw = ctx.measureText(label).width;
  let size = 34, tw = 0;
  if (name) {
    ctx.font = shopFont(size, 900);
    tw = ctx.measureText(name).width;
    while (pad * 2 + lw + 14 + tw > W - 80 && size > 20) { size -= 2; ctx.font = shopFont(size, 900); tw = ctx.measureText(name).width; }
  }
  const w = Math.min(W - 80, pad * 2 + lw + (name ? 14 + tw : 0));
  ctx.shadowColor = 'rgba(0,0,0,.22)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
  ctx.fillStyle = 'rgba(255,255,255,.95)';
  rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#ff3d6e';
  ctx.font = shopFont(26, 800);
  ctx.fillText(label, x + pad, y + h / 2 + 1);
  if (name) {
    ctx.fillStyle = '#141826';
    ctx.font = shopFont(size, 900);
    ctx.fillText(name, x + pad + lw + 14, y + h / 2 + 1);
  }
  ctx.restore();
}
function drawShopBottom(ctx, s) {
  const price = String(s.price || '').trim(), deal = String(s.deal || '').trim();
  if (!price && !deal) return;
  const x = 40, y = 1596, w = W - 80, h = 88;
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, 'rgba(255,213,112,.97)'); g.addColorStop(1, 'rgba(255,178,40,.97)');
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.fillStyle = g; rr(ctx, x, y, w, h, 20); ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const px = 24, py = y + h / 2 + 2;
  let priceW = 0;
  if (price) {
    let ps = 48;
    ctx.font = shopFont(ps, 900);
    while (ctx.measureText(price).width > w * 0.55 && ps > 28) { ps -= 2; ctx.font = shopFont(ps, 900); }
    ctx.fillStyle = '#201508'; ctx.fillText(price, x + px, py);
    priceW = ctx.measureText(price).width;
  }
  if (deal) {
    let ds = 28;
    ctx.font = shopFont(ds, 800);
    const sx = x + px + priceW + (priceW ? 18 : 0);
    while (sx + ctx.measureText(deal).width > x + w - 18 && ds > 18) { ds -= 2; ctx.font = shopFont(ds, 800); }
    ctx.fillStyle = '#3a2708'; ctx.fillText(deal, sx, py);
  }
  ctx.restore();
}
/** 쇼핑 모드일 때만 배지를 그린다 (다른 모드에서는 아무것도 하지 않음) */
export function drawShopBadges(ctx, P) {
  const s = shopOf(P);
  if (!s) return;
  if (s.topOn !== false) drawShopTop(ctx, s);
  if (s.bottomOn !== false) drawShopBottom(ctx, s);
}

/* ───────────────────────── 인트로 / 프레임 ───────────────────────── */
function drawIntro(ctx, P, tl, t, A, withBadges = true) {
  const d = P.design;
  ctx.fillStyle = '#0B0E13'; ctx.fillRect(0, 0, W, H);
  const first = tl.scenes[0];
  // 인트로(첫 화면·썸네일) 배경 = 사용자가 고른 대표 사진, 없으면 첫 장면 사진
  const introId = (P.design && P.design.introPhotoId) || (first && first.photoId);
  A.covers = [];
  if (introId) {
    A.deferCovers = true;
    drawPhoto(ctx, A, { photoId: introId }, 0, 0, W, H, 1.1 - 0.04 * clamp(t / Math.max(0.1, tl.intro), 0, 1));
    A.deferCovers = false;
  }
  ctx.fillStyle = 'rgba(8,10,14,.6)'; ctx.fillRect(0, 0, W, H);
  const rg = ctx.createRadialGradient(540, 900, 0, 540, 900, 820);
  rg.addColorStop(0, 'rgba(6,195,154,.28)'); rg.addColorStop(1, 'rgba(6,195,154,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  flushCovers(ctx, A);       // 어둡게 깔린 인트로 배경 위에서도 스티커는 제 색으로
  const e = easeOut(clamp(t / 0.45, 0, 1));
  ctx.save();
  ctx.globalAlpha *= e;
  ctx.translate(540, 900); ctx.scale(0.96 + 0.04 * e, 0.96 + 0.04 * e); ctx.translate(-540, -900);
  const f = fontOf(d.font);
  const lines = [d.title1, d.title2].map((s, i) => ({ text: String(s || '').trim(), i })).filter((l) => l.text);
  // 인트로는 대표 사진 위에 2줄 제목만 — '핵심만 정리' 배지나 안내 문구는 넣지 않는다
  if (lines.length) {
    const fs = fitSize(ctx, f, lines.map((l) => l.text), [132, 116, 100, 88], 960);
    ctx.font = fontCss(f, fs); setLS(ctx, fs);
    const lh = fs * 1.18;
    let cy = 940 - (lh * lines.length) / 2 + lh / 2;
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6;
    for (const l of lines) {
      drawRich(ctx, l.text, 540, cy, l.i === 0 ? d.titleColor1 || '#FFFFFF' : d.titleColor2 || '#C8F751', d.titleColor2 || '#C8F751');
      cy += lh;
    }
    ctx.shadowColor = 'transparent';
  }
  ctx.restore();
  if (withBadges) drawShopBadges(ctx, P);
}
function drawMain(ctx, P, tl, t, A) {
  const idx = sceneIndexAt(tl, t);
  const L = LAYOUT_FN[P.design.layout] || layoutFull;
  A.covers = [];
  if (idx < 0) {
    const fr = { sc: { dur: 1, transition: 'cut', photoId: null }, prev: null, local: 0, idx: 0, tl: { scenes: [1] }, A };
    const th = L(ctx, fr); drawTitle(ctx, P, th); return th;
  }
  A.deferCovers = true;
  const fr = frameAt(tl, idx, t - tl.scenes[idx].start, A);
  fr.shop = !!shopOf(P);
  const th = L(ctx, fr);
  flushCovers(ctx, A);          // 사진·그라데이션 위에 스티커를 제 색으로 다시 그린다
  A.deferCovers = false;
  drawTitle(ctx, P, th);
  drawShopBadges(ctx, P);        // 쇼핑 모드 배지 — 자막보다 먼저 그려 자막이 위에 온다
  const local = t - tl.scenes[idx].start; // 자막 큐는 장면 기준 시간
  const cue = fr.sc.cues.find((c) => local >= c.start && local < c.end);
  if (cue) drawSubtitle(ctx, P, cue, local, th);
  return th;
}
/** 한 장면 안에서 사진이 여러 장이면 지금 시간에 맞는 한 장을 골라 그린다 (사진끼리는 컷으로 톡톡) */
function frameAt(tl, idx, local, A) {
  const sc = tl.scenes[idx];
  const cur = photoAt(sc, local);
  const prevSc = idx > 0 ? tl.scenes[idx - 1] : null;
  let prev = null;
  if (cur.i > 0) prev = { photoId: sc.photos[cur.i - 1], transition: 'cut', dur: sc.photoPer };
  else if (prevSc) {
    const last = photoAt(prevSc, Math.max(0, prevSc.dur - 0.001));
    prev = { photoId: last.id, transition: 'cut', dur: last.dur };
  }
  // 경계에서 앞 사진과 같은 사진이 이어지면 페이드하지 않는다(같은 사진이 번쩍이지 않게)
  const same = !!(prev && prev.photoId && prev.photoId === cur.id);
  if (same) prev = null;
  const sub = { ...sc, photoId: cur.id, dur: cur.dur, transition: cur.i > 0 || same ? 'cut' : sc.transition };
  return { sc: sub, prev, local: cur.local, sceneLocal: local, sceneDur: sc.dur, idx, tl, A };
}
export const WM_LAST_X = 1032, WM_LAST_Y = 1842;
/** 워터마크 — 오른쪽 아래 모서리에 작고 은은하게. 자막(1560)·상단 제목과 겹치지 않고,
 *  문구가 길면 글자를 줄여 화면 폭을 넘지 않게 한다. 넣지 않으면 아무것도 그리지 않는다. */
function drawWatermark(ctx, th, text) {
  const t = String(text || '').trim().slice(0, 30) || '쇼츠픽 Pro';
  const light = !!(th && th.light);
  ctx.save();
  let fs = 30;
  ctx.font = fontCss(FONTS[0], fs); setLS(ctx, fs);
  let mw = ctx.measureText(t).width;
  if (mw > 520) {
    fs = Math.max(18, Math.floor((fs * 520) / mw));
    ctx.font = fontCss(FONTS[0], fs); setLS(ctx, fs);
    mw = ctx.measureText(t).width;
  }
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.shadowColor = light ? 'rgba(255,255,255,.6)' : 'rgba(0,0,0,.45)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = light ? 'rgba(17,20,24,.45)' : 'rgba(255,255,255,.62)';
  ctx.fillText(t, WM_LAST_X, WM_LAST_Y);
  ctx.restore();
}
/** 프레임 1장 렌더 — ctx 좌표계는 호출자가 1080×1920으로 맞춰야 함 */
export function renderFrame(ctx, P, tl, t, A) {
  ctx.save();
  A.deferCovers = false;
  A.covers = [];
  // 프레임마다 그리기 상태를 초기화한다 — 자막 페이드(globalAlpha *= a)나 그림자가
  // 다음 프레임에 남아 사진이 통째로 사라지는 문제를 막는다.
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
  ctx.textBaseline = 'middle';
  let th = null;
  const I = tl.intro;
  if (I > 0 && t < I) {
    if (t > I - 0.25 && tl.scenes.length) {
      th = drawMain(ctx, P, tl, I, A);          // 여기서 쇼핑 배지도 함께 그려진다
      ctx.save(); ctx.globalAlpha = clamp((I - t) / 0.25, 0, 1); drawIntro(ctx, P, tl, t, A, false); ctx.restore();
    } else drawIntro(ctx, P, tl, t, A);
  } else th = drawMain(ctx, P, tl, t, A);
  if (P.design.watermark) drawWatermark(ctx, th, P.design.watermarkText);
  ctx.restore();
}

/* ───────────────────────── 썸네일 — 쇼츠·릴스 표지로 바로 쓰는 세로 9:16 (1080×1920) ─────────────────────────
   대표 사진을 꽉 채우고 그 위에 2줄 제목만 올린다. 앱 로고나 홍보 문구는 넣지 않는다. */
export function renderOG(ctx, P, A, photoId) {
  const d = P.design;
  A.deferCovers = false;
  A.covers = [];
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#0B0E13'; ctx.fillRect(0, 0, W, H);
  if (photoId) drawPhoto(ctx, A, { photoId, transition: 'cut', dur: 1 }, 0, 0, W, H, 1);
  // 글자가 묻히지 않도록 아래쪽만 어둡게 깔아 준다
  const gd = ctx.createLinearGradient(0, H * 0.24, 0, H);
  gd.addColorStop(0, 'rgba(8,10,14,0)'); gd.addColorStop(0.55, 'rgba(8,10,14,.42)'); gd.addColorStop(1, 'rgba(8,10,14,.82)');
  ctx.fillStyle = gd; ctx.fillRect(0, 0, W, H);
  const rg = ctx.createRadialGradient(540, 940, 0, 540, 940, 820);
  rg.addColorStop(0, 'rgba(6,195,154,.2)'); rg.addColorStop(1, 'rgba(6,195,154,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  const f = fontOf(d.font);
  const lines = [d.title1, d.title2].map((s, i) => ({ text: String(s || '').trim(), i })).filter((l) => l.text);
  if (lines.length) {
    const fs = fitSize(ctx, f, lines.map((l) => l.text), [132, 116, 100, 88], 960);
    ctx.font = fontCss(f, fs); setLS(ctx, fs);
    const lh = fs * 1.18;
    let cy = 990 - (lh * lines.length) / 2 + lh / 2;
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 8;
    for (const l of lines) {
      drawRich(ctx, l.text, 540, cy, l.i === 0 ? d.titleColor1 || '#FFFFFF' : d.titleColor2 || '#C8F751', d.titleColor2 || '#C8F751');
      cy += lh;
    }
    ctx.shadowColor = 'transparent';
  }
  ctx.restore();
}

/* ───────────────────────── 샘플 (대본 + 캔버스 이미지 5장) ───────────────────────── */
export const SAMPLE_TITLE = ['처음 가는 제주 3박 4일', '현지인 꿀팁 7가지'];
export const SAMPLE_SCRIPT = `제주도 3박 4일, 처음 가는 분들을 위해 현지인처럼 여행하는 꿀팁을 정리했어요.
첫째, 렌터카는 최소 한 달 전에 예약해야 가격이 절반 가까이 저렴해요. 성수기에는 소형차도 금방 마감되니까 서두르는 게 좋아요.
둘째, 동선은 동쪽과 서쪽을 나눠서 짜야 해요. 하루에 섬을 한 바퀴 돌면 운전만 하다가 끝나거든요.
셋째, 성산일출봉은 해 뜨기 30분 전에 올라가세요. 아침 6시의 하늘은 사진보다 훨씬 예뻐요.
넷째, 협재와 금능 해변은 오후 4시쯤 가면 물빛이 가장 에메랄드색으로 보여요.
다섯째, 감귤 카페는 창가 자리가 명당이라 오픈 시간에 맞춰 가는 걸 추천해요.
여섯째, 흑돼지는 관광지 대로변보다 골목 안쪽 가게가 더 저렴하고 고기 질도 좋은 편이에요.
마지막으로 오름 하나는 꼭 올라가 보세요. 새별오름은 30분이면 정상에 닿고, 바람에 흔들리는 억새 풍경이 정말 끝내줘요.
이 일곱 가지만 기억하면 처음 가는 제주도 여행도 훨씬 여유로워질 거예요. 저장해 두고 여행 갈 때 꺼내 보세요!`;
/* ───────────────────────── 샘플 실사 사진 6장 ─────────────────────────
   앱에 함께 넣은 실제 사진(img/samples, Wikimedia Commons 무료 라이선스 · credits.html).
   처음 그릴 때는 어두운 자리표시자를 쓰고, 사진이 로드되면 같은 캔버스에 다시 그린다. */
const SAMPLE_FILES = ['sample-1.jpg', 'sample-2.jpg', 'sample-3.jpg', 'sample-4.jpg', 'sample-5.jpg', 'sample-6.jpg'];
export const SAMPLE_COUNT = SAMPLE_FILES.length;
export const SAMPLE_LABELS = ['협재 바다', '협재 해변', '제주 해안길', '한라산', '감귤나무', '제주 해안'];
const sampleCanvasCache = new Map();
const sampleImgs = [];
let sampleHook = null;
export function onSampleLoad(fn) { sampleHook = fn; }

function drawSamplePlaceholder(x, i) {
  const w = x.canvas.width, h = x.canvas.height;
  const grd = x.createLinearGradient(0, 0, w, h);
  grd.addColorStop(0, '#1B2430'); grd.addColorStop(1, '#0B0E13');
  x.fillStyle = grd; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(255,255,255,.06)';
  for (let k = 0; k < 500; k++) x.fillRect((k * 97) % w, (k * 233) % h, 2, 2);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(255,255,255,.35)';
  x.font = fontCss(FONTS[0], 40);
  x.fillText(SAMPLE_LABELS[i] || '', w / 2, h / 2);
}

function sampleImg(i) {
  const k = i % SAMPLE_COUNT;
  if (!sampleImgs[k]) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      const c = sampleCanvasCache.get(k);
      if (c) {
        const x = c.getContext('2d');
        x.setTransform(1, 0, 0, 1, 0, 0);
        x.clearRect(0, 0, c.width, c.height);
        x.drawImage(img, 0, 0, c.width, c.height);
      }
      sampleHook && sampleHook(k);
    };
    img.src = new URL(`img/samples/${SAMPLE_FILES[k]}`, document.baseURI).href;
    sampleImgs[k] = img;
  }
  return sampleImgs[k];
}

/* 샘플 사진은 앱 안의 예시일 뿐이라 900×1200이면 충분하다.
   (1200×1600 캔버스 6장은 아이폰에서만 46MB를 계속 잡아먹어 녹화 메모리를 갉아먹었다) */
const SAMPLE_W = 900, SAMPLE_H = 1200;
/** 샘플 사진 1장을 900×1200 캔버스로 (drawImage 대상) */
export function makeSampleImage(i) {
  const k = i % SAMPLE_COUNT;
  let c = sampleCanvasCache.get(k);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = SAMPLE_W; c.height = SAMPLE_H;
  drawSamplePlaceholder(c.getContext('2d'), k);
  sampleCanvasCache.set(k, c);
  const img = sampleImg(k);
  if (img.complete && img.naturalWidth) c.getContext('2d').drawImage(img, 0, 0, SAMPLE_W, SAMPLE_H);
  return c;
}

/** 부팅 시 샘플 사진 미리 받기 (최대 4초 기다림) */
export function preloadSamples() {
  const list = Array.from({ length: SAMPLE_COUNT }, (_, i) => new Promise((res) => {
    const img = sampleImg(i);
    if (img.complete) return res();
    img.addEventListener('load', res, { once: true });
    img.addEventListener('error', res, { once: true });
    setTimeout(res, 4000);
  }));
  return Promise.all(list);
}
