// 쇼츠픽 Pro — 링크에서 본문·사진 가져오기
// 정적 호스팅(GitHub Pages)이라 서버가 없으므로, 브라우저에서 열리는 공개 프록시를 순서대로 시도한다.
//   0) 단축 링크(naver.me 등)는 먼저 원래 주소로 풀어낸다
//   1) 직접 요청(CORS 허용 사이트)  2) r.jina.ai 리더(본문·이미지 마크다운)  3) allorigins  4) codetabs
// 사진은 images.weserv.nl 이미지 프록시를 거쳐 받아 캔버스에 안전하게 그린다(CORS 오염 방지).
//
// 2026-12-17: 네이버 단축 링크(naver.me)는 307로 link.naver.com/bridge 또는 카페·블로그로 넘어간다.
//   브라우저 fetch는 CORS 때문에 그 최종 주소를 읽을 수 없어서, 리다이렉트 추적 API로 최종 주소를 받아
//   네이버 블로그/카페 전용 파서로 넘긴다. 로딩·차단·에러 안내 페이지는 본문으로 인정하지 않는다.

const STEP_TIMEOUT = 16000;
const MIN_CHARS = 40;
// 성공으로 볼 최소 분량 — 오류·로딩 안내 페이지를 본문으로 착각하지 않게 넉넉히 잡는다
const MIN_GOOD = 60;
// 사진이 여러 장 붙은 글(모집 포스터 등)은 글자가 짧아도 정상 글로 본다
const MIN_IMG_ONLY = 8;
const MAX_HOPS = 3;

// 링크 글에서 가져올 사진 최대 장수 — 글에 이보다 많으면 앞·중간·끝을 골고루 골라 이만큼만 받는다.
// (직접 올리는 사진도 50장까지라 앱 전체 상한과 같은 값으로 맞춘다)
export const MAX_LINK_PHOTOS = 50;

/**
 * 글 전체에서 처음·중간·끝이 골고루 들어가게 max장을 균등 간격으로 고른다.
 * 사진 100장짜리 글에서 앞쪽 비슷한 사진만 잘려 오던 문제를 없앤다.
 * max >= list.length 이면 원본 순서 그대로 전부 돌려준다.
 */
export function pickEvenly(list, max = MAX_LINK_PHOTOS) {
  const arr = Array.isArray(list) ? list : [];
  const n = arr.length;
  const k = Math.floor(max) || 0;
  if (!n || k <= 0) return [];
  if (k >= n) return arr.slice();
  if (k === 1) return [arr[0]];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < k; i++) {
    const at = Math.round((i * (n - 1)) / (k - 1));
    if (seen.has(at)) continue;
    seen.add(at);
    out.push(arr[at]);
  }
  return out;
}

const RE_IMG_EXT = /\.(jpe?g|png|webp|gif|bmp)(\?|$)/i;
const RE_SKIP_IMG = /(sprite|icon|logo|blank|spacer|btn_|emoticon|sticker|profile|badge|1x1|pixel|default_thumb)/i;

const cleanUrl = (u) => String(u || '').trim().replace(/^\/\//, 'https://');

function timeout(ms, msg = '응답이 너무 늦어요') {
  return new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms));
}
const race = (p, ms) => Promise.race([p, timeout(ms)]);

/* ───────────── 사이트 인식 ───────────── */
const SHORT_HOST = /^(?:www\.)?(naver\.me|me2\.do|m\.site\.naver\.com|bit\.ly|bitly\.com|han\.gl|url\.kr|vo\.la|buly\.kr|kko\.to|t\.co|tinyurl\.com|is\.gd|shorturl\.at)$/i;

export function isShortUrl(url) {
  try { return SHORT_HOST.test(new URL(String(url).trim()).hostname); } catch (e) { return false; }
}
function isBridgeUrl(url) {
  try {
    const u = new URL(String(url).trim());
    return /(^|\.)link\.naver\.com$/i.test(u.hostname) && /\/bridge/i.test(u.pathname);
  } catch (e) { return false; }
}

export function detectSite(url) {
  let h = '';
  try { h = new URL(url.trim()).hostname; } catch (e) { return null; }
  const T = [
    [/(^|\.)blog\.naver\.com$/, '네이버 블로그'], [/(^|\.)m\.blog\.naver\.com$/, '네이버 블로그'],
    [/(^|\.)cafe\.naver\.com$/, '네이버 카페'], [/(^|\.)post\.naver\.com$/, '네이버 포스트'],
    [/(^|\.)instagram\.com$/, '인스타그램'], [/(^|\.)tistory\.com$/, '티스토리'],
    [/(^|\.)brunch\.co\.kr$/, '브런치'], [/(^|\.)cafe\.daum\.net$/, '다음 카페'],
    [/(^|\.)youtu\.?be(\.com)?$/, '유튜브'],
    [/(^|\.)(place|map)\.naver\.com$/, '네이버 플레이스'], [/(^|\.)smartstore\.naver\.com$/, '네이버 스마트스토어'],
    [/^link\.naver\.com$/, '네이버 공유 링크'], [/^naver\.me$/i, '네이버 단축 링크'],
  ];
  for (const [re, name] of T) if (re.test(h)) return name;
  if (isShortUrl(url)) return '단축 링크';
  if (/(coupang\.com|naver\.com\/.*products?|smartstore|11st|gmarket|auction)/i.test(url)) return '쇼핑 상품';
  return '웹페이지';
}

/* ───────────── 텍스트 정리 ───────────── */
function tidyText(t) {
  return String(t || '')
    .replace(/​/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .split('\n').map((l) => l.trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/* ───────────── 오류·로딩 페이지 걸러내기 ───────────── */
// 이런 문구가 본문에 있으면 글이 아니라 '안내/차단' 화면이다. (예: naver.me 로딩 화면, 네이버 단축URL 오류)
const BAD_SIGNALS = [
  /without JavaScript enabled/i,
  /enable\s+it\s+to\s+continue/i,
  /JavaScript\s*(가|를)?\s*(필요|켜)/,
  /로딩\s*중입니다/,
  /네트워크\s*문제로\s*연결되지/,
  /잠시\s*후에?\s*다시\s*시도/,
  /서비스\s*접속이\s*불가/,
  /동시에\s*접속하는\s*이용자/,
  /페이지를\s*찾을\s*수\s*없습니다/,
  /요청하신\s*페이지를\s*찾을\s*수\s*없/,
  /접근이?\s*(제한|차단|거부)되었/,
  /액세스가\s*거부/,
  /일시적인\s*(서비스\s*)?장애/,
  /비정상적인\s*접근/,
  /잠시\s*후\s*다시\s*이용해/,
  /(^|\n)\s*(404|403)\s*(Not\s*Found|Forbidden)/i,
];
const JUNK_CONTAINERS = '.error_content, .error_page, #error_page, .error-box, #errorWrap';

function junkHits(text) {
  let n = 0;
  for (const re of BAD_SIGNALS) if (re.test(text)) n++;
  return n;
}
/** 본문으로 쓸 만한가 — { ok, reason } */
export function checkBody(parsed) {
  const text = String((parsed && parsed.text) || '');
  const imgs = ((parsed && parsed.images) || []).length;
  const n = text.replace(/\s/g, '').length;
  const hits = junkHits(text);
  // 오류/로딩 안내가 여러 개면 무조건 실패, 하나면 짧을 때만 실패
  if (hits >= 2 || (hits >= 1 && n < 250)) return { ok: false, reason: 'blocked', chars: n };
  if (n >= MIN_GOOD) return { ok: true, chars: n };
  if (imgs >= 2 && n >= MIN_IMG_ONLY) return { ok: true, chars: n };
  return { ok: false, reason: 'short', chars: n };
}

/* ───────────── jina 리더 markdown → 평문 + 이미지 ───────────── */
function trimCafeMd(md) {
  // 카페 페이지 리더 결과에서 글 머리(메뉴·작성자·조회)부터 댓글/전체글 앞까지만 남긴다
  const lines = String(md || '').split('\n');
  let start = lines.findIndex((l) => /^작성일\s*\d{4}\.\d{2}\.\d{2}/.test(l.trim()));
  if (start < 0) start = 0; else start += 1;
  let end = lines.findIndex((l, i) => i > start && /^#{2,4}\s*\[?\s*(댓글|전체글|많이\s*본\s*글)|^\[목록으로\]/.test(l.trim()));
  if (end < 0) end = lines.length;
  return lines.slice(start, end).join('\n');
}

function parseMarkdown(raw, site) {
  let md = String(raw || '');
  const cut = md.indexOf('Markdown Content:');
  if (cut >= 0) md = md.slice(cut + 'Markdown Content:'.length);
  if (site === '네이버 카페') md = trimCafeMd(md);
  const images = [];
  const imgRe = /!\[[^\]]*\]\(\s*(https?:\/\/[^)\s]+)\s*\)/g;
  let m;
  while ((m = imgRe.exec(md))) images.push(cleanUrl(m[1].split(' ')[0]));
  let text = md
    .replace(imgRe, '\n')
    .replace(/\[([^\]]{1,120})\]\(\s*https?:\/\/[^)\s]+\s*\)/g, '$1') // 링크 → 글자만
    .replace(/^\s*>\s?/gm, '')            // 인용
    .replace(/^\s*[-*+]\s+/gm, '· ')       // 목록
    .replace(/^\s*#{1,6}\s*/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`{1,3}([^`]*)`{1,3}/g, '$1')
    .replace(/<[^>]{1,80}>/g, ' ')
    .replace(/^\s*[A-Za-z ]{0,20}Source:.*$/gim, '')
    .replace(/^\s*Title:.*$/im, '')
    .replace(/^\s*(URL Source|Final URL|Published Time):.*$/gim, '');
  text = tidyText(text);
  // 같은 문단이 두 번 반복되는 리더 특유의 중복을 한 번만 남긴다
  const lines = text.split('\n');
  const out = [];
  for (const l of lines) {
    if (out[out.length - 1] === l) continue;
    if (site === '네이버 카페' && CAFE_NAV.test(l)) continue;
    out.push(l);
  }
  return { text: tidyText(out.join('\n')), images: [...new Set(images)] };
}
const CAFE_NAV = /^(구독|좋아요([ _]|$).*|투표는 표시되지 않습니다\.?|클린봇.*|지금 가입하고.*|새 글, 새 댓글을.*|카페앱으로 이용해보세요\.?|댓글 ?[0-9_]*|전체글|많이 본 글|목록으로|카페홈|가입|검색|채팅|카페앱|본문 기타 기능|스크랩|신고)$/;

function parseReaderTitle(raw) {
  const m = /^Title:\s*(.+)$/m.exec(String(raw || ''));
  if (!m) return '';
  return tidyText(m[1]).replace(/\s*:\s*(네이버\s*(카페|블로그|포스트|플레이스))\s*$/, '');
}

/* ───────────── HTML → 평문 + 이미지 ───────────── */
const TEXT_ROOTS = ['.se-main-container', '#postViewArea', '#post-view', '.post-view', '.tt_article_useless_p_margin', '.entry-content', 'article', '.post', 'main', '[role=main]', '#content'];
const JUNK_LINE = /^(본문 폰트|폰트 크기|공유하기|URL ?복사|신고하기|이웃추가|구독하기|블로그 홈|카테고리|전체보기|스크랩|인쇄|TOP$|조회수|댓글 ?[0-9]*$|이전 ?글|다음 ?글|목록보기|카페홈|가입|검색|채팅|카페앱|본문 기타 기능)$/;
const IMG_SKIP_HOST = /(blogpfthumb|profile|static\.blog|ssl\.pstatic\.net\/static|blog\.naver\.com\/img)/i;

function textOf(root) {
  const lines = [...root.querySelectorAll('h1,h2,h3,h4,p,li,blockquote,td,span.se-fs-')]
    .map((n) => n.textContent.replace(/\s+/g, ' ').trim())
    .filter((x) => x.length > 1 && !JUNK_LINE.test(x));
  const out = [];
  for (const l of lines) if (out[out.length - 1] !== l) out.push(l);
  return tidyText(out.join('\n'));
}
function parseHtml(html, baseUrl) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  doc.querySelectorAll(`script,style,noscript,iframe,svg,nav,header,footer,aside,form,button,${JUNK_CONTAINERS}`).forEach((n) => n.remove());
  // 본문: 후보 중 가장 긴 텍스트를 주는 영역
  let best = '', bestRoot = null;
  for (const sel of TEXT_ROOTS) {
    for (const el of doc.querySelectorAll(sel)) {
      const t = textOf(el);
      if (t.length > best.length) { best = t; bestRoot = el; }
    }
  }
  if (!bestRoot || best.replace(/\s/g, '').length < MIN_CHARS) {
    const t = doc.body ? tidyText(doc.body.textContent) : '';
    if (t.length > best.length) best = t.slice(0, 12000);
  }
  // 이미지: 문서 전체에서 진짜 주소만 (지연로딩 data-src 우선)
  const inRoot = new Set(bestRoot ? [...bestRoot.querySelectorAll('img')] : []);
  const pool = [...(bestRoot ? [...bestRoot.querySelectorAll('img')] : []), ...doc.querySelectorAll('img')];
  const images = [];
  for (const im of pool) {
    const cand = [im.getAttribute('data-lazy-src'), im.getAttribute('data-src'), im.getAttribute('src')]
      .map((s) => cleanUrl(s || ''))
      .find((s) => /^https?:\/\//.test(s));
    if (!cand) continue;
    const num = (v) => (/^\d+$/.test(String(v || '').trim()) ? parseInt(v, 10) : 0);
    const w = num(im.getAttribute('width')), h = num(im.getAttribute('height'));
    if ((w > 0 && w < 160) || (h > 0 && h < 110)) continue;
    if (IMG_SKIP_HOST.test(cand) || RE_SKIP_IMG.test(cand)) continue;
    if (!RE_IMG_EXT.test(cand.split('?')[0] + '?') && !/pstatic\.net/.test(cand)) continue;
    images.push(cand);
  }
  const uniq = [...new Set(images)];
  const ordered = [...uniq.filter((u) => [...inRoot].some((im) => (im.getAttribute('data-src') || im.getAttribute('src') || '').includes(u.split('?')[0]))), ...uniq];
  return { text: best, images: [...new Set(ordered)] };
}

/* ───────────── 단축 링크 풀기 ───────────── */
/** link.naver.com/bridge?url=…&dst=… → 안쪽 실제 주소 */
export function bridgeTarget(url) {
  try {
    const u = new URL(String(url).trim());
    if (!/(^|\.)link\.naver\.com$/i.test(u.hostname)) return cleanUrl(url);
    const direct = u.searchParams.get('url');
    if (direct) return cleanUrl(direct);
    const dst = u.searchParams.get('dst') || '';
    const m = /[?&]url=([^&]+)/.exec(dst);
    if (m) return cleanUrl(decodeURIComponent(m[1]));
  } catch (e) { /* noop */ }
  return cleanUrl(url);
}

// 리다이렉트 추적 API(브라우저 CORS 허용). 최종 주소와 마지막 상태코드를 준다.
const RESOLVERS = [
  {
    id: 'redirectcheck',
    url: () => 'https://www.redirectcheck.org/api/check',
    init: (u) => ({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: u, followMetaRefresh: true }),
    }),
    pick: (j) => (j && j.final_result && j.final_result.final_url) || '',
    chain: (j) => (j && j.redirects) || [],
    status: (j) => (j && j.final_result && j.final_result.status_code) || 0,
  },
  {
    id: 'unshortenme',
    url: (u) => `https://unshorten.me/json/${encodeURIComponent(u)}`,
    pick: (j) => (j && j.success ? j.resolved_url : '') || '',
    chain: () => [],
  },
];

/**
 * 단축 링크 → 실제 주소.
 * 반환: { url, via, status } | { dead:true, via, status } | { url:'', tried:[...] }
 */
export async function resolveShortUrl(start) {
  const tried = [];
  for (const r of RESOLVERS) {
    try {
      const res = await race(fetch(r.url(start), { mode: 'cors', cache: 'no-store', ...(r.init ? r.init(start) : {}) }), STEP_TIMEOUT);
      if (!res.ok) { tried.push([r.id, `HTTP ${res.status}`]); continue; }
      const j = JSON.parse(await race(res.text(), STEP_TIMEOUT));
      const final = r.pick(j) || '';
      const chain = r.chain(j) || [];
      const last = chain[chain.length - 1] || {};
      const status = r.status ? r.status(j) : (last.status_code || last.status || 0);
      if (!final) { tried.push([r.id, 'no-url']); continue; }
      if (status === 404 || status === 410) return { dead: true, via: r.id, status, url: final };
      if (final === start && chain.length < 2) { tried.push([r.id, 'same']); continue; }
      return { url: bridgeTarget(final), via: r.id, status };
    } catch (e) {
      tried.push([r.id, String(e.message || e).slice(0, 60)]);
    }
  }
  return { url: '', tried };
}

/* ───────────── 네이버 카페 글 ───────────── */
/** cafe.naver.com 주소 → { cafeId, cafeUrlId, articleId } */
function decodeJwtPart(part) {
  const s = String(part || '').trim();
  if (!s || s.length < 12 || !/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const j = JSON.parse(new TextDecoder().decode(bytes));
    return j && typeof j === 'object' ? j : null;
  } catch (e) { return null; }
}
export function cafeInfo(url) {
  let u;
  try { u = new URL(String(url).trim()); } catch (e) { return null; }
  if (!/(^|\.)cafe\.naver\.com$/i.test(u.hostname)) return null;
  const out = { cafeId: 0, cafeUrlId: '', articleId: 0 };
  const p = u.pathname;
  let m;
  if ((m = /\/cafes\/(\d+)\/articles\/(\d+)/.exec(p))) { out.cafeId = +m[1]; out.articleId = +m[2]; }
  else if ((m = /\/cafes\/([A-Za-z0-9_-]+)\/articles\/(\d+)/.exec(p))) { out.cafeUrlId = m[1]; out.articleId = +m[2]; }
  else if ((m = /\/([A-Za-z0-9_-]+)\/(\d+)\/?$/.exec(p))) { out.cafeUrlId = m[1]; out.articleId = +m[2]; }
  else if ((m = /\/(\d+)\/?$/.exec(p))) { out.articleId = +m[1]; }
  const q = u.searchParams;
  if (!out.articleId && q.get('articleid')) out.articleId = +q.get('articleid');
  if (!out.cafeId && q.get('cafeid')) out.cafeId = +q.get('cafeid');
  // 공유 토큰(art=접두사.JWT)에 cafeId·articleId가 들어 있다. JWT 조각 중 해당하는 것을 찾아 읽는다
  const art = q.get('art');
  if (art) {
    for (const part of String(art).split('.')) {
      const j = decodeJwtPart(part);
      if (!j) continue;
      if (j.cafeId) out.cafeId = +j.cafeId;
      if (j.articleId && !out.articleId) out.articleId = +j.articleId;
      if (out.cafeId) break;
    }
  }
  if (!out.articleId) return out.cafeId || out.cafeUrlId ? out : null;
  return out;
}

/** 카페 글 API JSON(jina 경유) → { text, images, title } */
function parseCafeJson(raw) {
  const s = String(raw || '');
  const i = s.indexOf('{');
  const e = s.lastIndexOf('}');
  if (i < 0 || e <= i) throw new Error('카페 글 형식이 아니에요');
  let j;
  try { j = JSON.parse(s.slice(i, e + 1)); } catch (err) { throw new Error('카페 글을 읽지 못했어요'); }
  const a = j && j.result && (j.result.article || j.result);
  if (!a || (!a.subject && !a.contentHtml)) {
    const err = new Error('카페 글을 받지 못했어요');
    err.reason = 'notarticle';
    throw err;
  }
  const title = tidyText(a.subject || '');
  const html = a.contentHtml || '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const images = [];
  for (const im of doc.querySelectorAll('img')) {
    const src = cleanUrl(im.getAttribute('data-src') || im.getAttribute('src') || '');
    if (!/^https?:\/\//.test(src)) continue;
    if (RE_SKIP_IMG.test(src) || /(^|\.)ca-fe\.pstatic\.net/i.test(src)) continue;
    if (!RE_IMG_EXT.test(src.split('?')[0] + '?') && !/pstatic\.net/.test(src)) continue;
    images.push(src);
  }
  doc.querySelectorAll('script,style,noscript,iframe,svg').forEach((n) => n.remove());
  const body = tidyText((doc.body && doc.body.textContent) || '').replace(/[ \t]+\n/g, '\n');
  const text = tidyText([title, body].filter(Boolean).join('\n\n'));
  return { text, images: [...new Set(images)], title };
}

/* ───────────── 프록시 체인 ───────────── */
function naverBlogId(url) {
  const m = /(?:blog|m\.blog)\.naver\.com\/([A-Za-z0-9_-]+)/.exec(url);
  if (m) return m[1];
  try {
    const u = new URL(url);
    if (/blog\.naver\.com$/.test(u.hostname)) {
      const bid = u.searchParams.get('blogId');
      if (bid) return bid;
    }
  } catch (e) { /* noop */ }
  return '';
}

const PROXIES = [
  {
    id: 'direct',
    label: '원문에서 바로 읽는 중',
    url: (u) => u,
    kind: 'html',
  },
  {
    id: 'microlink',
    label: '본문 불러오는 중 (1/3)',
    url: (u) => `https://api.microlink.io/?url=${encodeURIComponent(u)}&meta=false&data.content.selector=body`,
    kind: 'microlink',
    weight: 2,
  },
  {
    id: 'naver-rss',
    label: '본문 불러오는 중 (2/3)',
    url: (u) => {
      const id = naverBlogId(u);
      return id ? `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(`https://rss.blog.naver.com/${id}.xml`)}&count=30` : '';
    },
    kind: 'rssjson',
    weight: 2,
  },
  {
    id: 'jina',
    label: '본문 불러오는 중 (3/3)',
    url: (u) => `https://r.jina.ai/${u}`,
    kind: 'md',
    weight: 2,
  },
  {
    id: 'allorigins',
    label: '본문 불러오는 중 (예비)',
    url: (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    kind: 'html',
  },
  {
    id: 'codetabs',
    label: '본문 불러오는 중 (예비)',
    url: (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
    kind: 'html',
  },
];

/** 이 주소에 맞는 시도 순서 (카페 글은 카페 API를 맨 앞에) */
function chainFor(target, site) {
  const cafe = cafeInfo(target);
  if (cafe) {
    const head = [];
    if (cafe.cafeId && cafe.articleId) {
      for (const id of ['cafe-api', 'cafe-api-b']) {
        head.push({
          id,
          label: id === 'cafe-api' ? '카페 글 불러오는 중 (1/3)' : '카페 글 한 번 더 불러오는 중',
          kind: 'cafejson',
          weight: 3,
          url: () => `https://r.jina.ai/https://apis.naver.com/cafe-web/cafe-articleapi/v2.1/cafes/${cafe.cafeId}/articles/${cafe.articleId}?useCafeId=true&requestFrom=A`,
        });
      }
    }
    head.push({ ...PROXIES.find((p) => p.id === 'jina'), label: '카페 글 불러오는 중 (2/3)' });
    return { list: head, site };
  }
  try {
    const host = new URL(target).hostname;
    // 원래 CORS를 거의 안 열어주는 사이트는 직접 요청을 건너뛰어 콘솔 오류를 줄인다
    const SKIP_DIRECT = /(^|\.)(blog\.naver\.com|m\.blog\.naver\.com|cafe\.naver\.com|post\.naver\.com|instagram\.com|facebook\.com|coupang\.com|daum\.net)$/i;
    return { list: SKIP_DIRECT.test(host) ? PROXIES.filter((p) => p.id !== 'direct') : PROXIES, site };
  } catch (e) {
    return { list: PROXIES, site };
  }
}

function parseMicro(raw) {
  let j = null;
  try { j = JSON.parse(raw); } catch (e) { throw new Error('읽기 형식 오류'); }
  if (j.status !== 'success') throw new Error(j.message || j.code || '불러오기 실패');
  const html = (j.data && j.data.content) || '';
  if (!html || html.length < 200) throw new Error('내용이 비어 있어요');
  return html;
}
function parseRssJson(raw, url) {
  let j = null;
  try { j = JSON.parse(raw); } catch (e) { throw new Error('읽기 형식 오류'); }
  if (j.status !== 'ok' || !Array.isArray(j.items) || !j.items.length) throw new Error('RSS 글을 받지 못했어요');
  const logNo = (/(\d{6,})/.exec(url) || [])[1] || '';
  const key = (it) => String(it.link || '') + ' ' + String(it.guid || '');
  // 굴에서 정확히 이 글을 찾을 때만 쓴다. 다른 글을 슬쩍 가져오면 안 된다.
  const item = logNo ? j.items.find((it) => key(it).includes(logNo)) : j.items[0];
  if (!item) throw new Error('이 글은 블로그 RSS 목록에 없어요');
  const html = item.content || item.description || '';
  if (!html || html.replace(/<[^>]+>/g, '').trim().length < MIN_CHARS) throw new Error('본문이 짧아요');
  return html;
}

async function one(proxy, target, site) {
  const url = proxy.url(target);
  if (!url) throw new Error('해당 사이트는 지원하지 않아요');
  const res = await race(fetch(url, {
    mode: 'cors',
    cache: 'no-store',
    headers: proxy.headers || {},
  }), STEP_TIMEOUT + (proxy.weight || 1) * 6000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const raw = await race(res.text(), STEP_TIMEOUT);
  if (!raw || raw.length < 120) throw new Error('내용이 비어 있어요');
  let parsed;
  if (proxy.kind === 'md') {
    // 카페는 글 화면이어야 한다 — 목록·홈 화면을 글처럼 가져오면 안 된다
    if (site === '네이버 카페' && !/작성일\s*\d{4}\./.test(raw)) {
      const err = new Error('카페 글 화면이 아니에요');
      err.reason = 'notarticle';
      throw err;
    }
    parsed = parseMarkdown(raw, site);
    const title = parseReaderTitle(raw);
    if (site === '네이버 카페' && title && !parsed.text.startsWith(title)) parsed.text = tidyText(`${title}\n\n${parsed.text}`);
  } else if (proxy.kind === 'cafejson') parsed = parseCafeJson(raw);
  else if (proxy.kind === 'microlink') parsed = parseHtml(parseMicro(raw), target);
  else if (proxy.kind === 'rssjson') parsed = parseHtml(parseRssJson(raw, target), target);
  else parsed = parseHtml(raw, target);
  const q = checkBody(parsed);
  if (!q.ok) {
    const err = new Error(q.reason === 'blocked' ? '본문 대신 안내·차단 화면이 왔어요' : '본문을 찾지 못했어요');
    err.reason = q.reason;
    throw err;
  }
  return { ...parsed, via: proxy.id };
}

/**
 * 링크 → { text, images, via, site, resolvedUrl }
 * 모든 경로가 실패하면 throw. err.code = SHORT_DEAD | SHORT_FAIL | BAD_PAGE | NO_BODY
 */
export async function fetchArticle(url, onStage) {
  const site0 = detectSite(url);
  if (site0 === null) throw new Error('올바른 링크가 아니에요. https:// 로 시작하는 주소를 넣어 주세요.');

  let target = cleanUrl(url);
  let resolvedUrl = '';
  let via = '';

  // 1) 네이버 공유 브리지 주소는 안쪽 주소를 꺼낸다
  if (isBridgeUrl(target)) { target = bridgeTarget(target); resolvedUrl = target; via = 'bridge'; }

  // 2) 단축 링크(naver.me 등)는 실제 주소로 푼다 — 풀지 않으면 로딩 화면만 긁는다
  for (let hop = 0; hop < MAX_HOPS && (isShortUrl(target) || isBridgeUrl(target)); hop++) {
    onStage && onStage(hop === 0 ? '단축 링크의 원래 주소를 확인하는 중' : '주소를 한 번 더 확인하는 중', 'resolve');
    const r = await resolveShortUrl(target);
    if (r.dead) {
      const err = new Error('short-dead');
      err.code = 'SHORT_DEAD';
      err.status = r.status;
      throw err;
    }
    if (!r.url) {
      const err = new Error('short-fail');
      err.code = 'SHORT_FAIL';
      err.tried = r.tried;
      throw err;
    }
    target = isBridgeUrl(r.url) ? bridgeTarget(r.url) : r.url;
    resolvedUrl = target;
    via = `resolve:${r.via}`;
  }

  const site = detectSite(target) || site0;
  if (isShortUrl(target)) {
    const err = new Error('short-loop');
    err.code = 'SHORT_FAIL';
    throw err;
  }

  const { list } = chainFor(target, site);
  let last = null;
  let badPage = false;
  let noArticle = false;
  for (const p of list) {
    try {
      onStage && onStage(p.label, p.id);
      const r = await one(p, target, site);
      return { ...r, site, resolvedUrl: resolvedUrl || target, sourceUrl: url, resolvedVia: via };
    } catch (e) {
      if (e && e.reason === 'blocked') badPage = true;
      if (e && e.reason === 'notarticle') noArticle = true;
      last = e;
      // 직접 요청 실패는 정상 흐름(대부분의 사이트가 CORS를 막는다) — 조용히 다음으로
    }
  }
  const err = new Error(last && /HTTP 429/.test(last.message)
    ? '지금 링크를 너무 많이 열었어요. 1분 뒤 다시 시도해 주세요.'
    : '이 링크에서는 본문을 자동으로 읽지 못했어요.');
  err.code = noArticle ? 'NO_ARTICLE' : badPage ? 'BAD_PAGE' : 'NO_BODY';
  err.cause = last;
  throw err;
}

/* ───────────── 이미지 ───────────── */
/** 원격 이미지를 CORS가 열린 이미지 프록시 주소로 바꾼다(캔버스 오염 방지 + 용량 축소) */
export function proxiedImage(src, width = 1200, host = 'images.weserv.nl') {
  if (/^(data:|blob:)/.test(String(src || ''))) return src;
  const raw = String(src || '').replace(/^https?:\/\//, '');
  if (!raw) return '';
  return `https://${host}/?url=${encodeURIComponent(raw)}&w=${width}&output=jpg&q=80`;
}

function loadOnce(src, withCors, timeoutMs) {
  return new Promise((resolve) => {
    const img = new Image();
    if (withCors) img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    const done = (v) => { clearTimeout(to); img.onload = null; img.onerror = null; resolve(v); };
    const to = setTimeout(() => done(null), timeoutMs);
    img.onload = () => done(img.naturalWidth >= 120 ? img : null);
    img.onerror = () => done(null);
    img.src = src;
  });
}

/** 한 장 받기 — 프록시(1) → 프록시(2) → 프록시(1) 재시도 → 원본 직접. 모두 실패하면 null */
export async function loadProxied(src, timeoutMs = 15000) {
  const tries = [
    () => loadOnce(proxiedImage(src, 1200, 'images.weserv.nl'), true, timeoutMs),
    () => loadOnce(proxiedImage(src, 1200, 'wsrv.nl'), true, timeoutMs),
    () => loadOnce(proxiedImage(src, 1200, 'images.weserv.nl'), true, timeoutMs),
    () => loadOnce(src, true, timeoutMs),
  ];
  for (const t of tries) {
    // eslint-disable-next-line no-await-in-loop
    const im = await t();
    if (im) return im;
    // eslint-disable-next-line no-await-in-loop
    await new Promise((r) => setTimeout(r, 320));
  }
  return null;
}
