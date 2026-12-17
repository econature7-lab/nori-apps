// 쇼츠픽 Pro — 링크에서 본문·사진 가져오기
// 정적 호스팅(GitHub Pages)이라 서버가 없으므로, 브라우저에서 열리는 공개 프록시를 순서대로 시도한다.
//   1) 직접 요청(CORS 허용 사이트)  2) r.jina.ai 리더(본문·이미지 마크다운)  3) allorigins  4) codetabs
// 사진은 images.weserv.nl 이미지 프록시를 거쳐 받아 캔버스에 안전하게 그린다(CORS 오염 방지).

const STEP_TIMEOUT = 16000;
const MIN_CHARS = 40;

const RE_IMG_EXT = /\.(jpe?g|png|webp|gif|bmp)(\?|$)/i;
const RE_SKIP_IMG = /(sprite|icon|logo|blank|spacer|btn_|emoticon|sticker|profile|badge|1x1|pixel)/i;

const cleanUrl = (u) => String(u || '').trim().replace(/^\/\//, 'https://');

function timeout(ms, msg = '응답이 너무 늦어요') {
  return new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms));
}
const race = (p, ms) => Promise.race([p, timeout(ms)]);

export function detectSite(url) {
  let h = '';
  try { h = new URL(url.trim()).hostname; } catch (e) { return null; }
  const T = [
    [/(^|\.)blog\.naver\.com$/, '네이버 블로그'], [/(^|\.)m\.blog\.naver\.com$/, '네이버 블로그'],
    [/(^|\.)cafe\.naver\.com$/, '네이버 카페'], [/(^|\.)post\.naver\.com$/, '네이버 포스트'],
    [/(^|\.)instagram\.com$/, '인스타그램'], [/(^|\.)tistory\.com$/, '티스토리'],
    [/(^|\.)brunch\.co\.kr$/, '브런치'], [/(^|\.)cafe\.daum\.net$/, '다음 카페'],
    [/(^|\.)youtu\.?be(\.com)?$/, '유튜브'],
  ];
  for (const [re, name] of T) if (re.test(h)) return name;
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

// jina 리더 markdown → 평문 + 이미지
function parseMarkdown(raw) {
  let md = String(raw || '');
  const cut = md.indexOf('Markdown Content:');
  if (cut >= 0) md = md.slice(cut + 'Markdown Content:'.length);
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
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`{1,3}([^`]*)`{1,3}/g, '$1')
    .replace(/<[^>]{1,80}>/g, ' ')
    .replace(/^\s*[A-Za-z ]{0,20}Source:.*$/gim, '')
    .replace(/^\s*Title:.*$/im, '');
  text = tidyText(text);
  // 같은 문단이 두 번 반복되는 리더 특유의 중복을 한 번만 남긴다
  const lines = text.split('\n');
  const out = [];
  for (const l of lines) if (!l || out[out.length - 1] !== l) out.push(l);
  return { text: tidyText(out.join('\n')), images: [...new Set(images)] };
}

// HTML → 평문 + 이미지
const TEXT_ROOTS = ['.se-main-container', '#postViewArea', '#post-view', '.post-view', '.tt_article_useless_p_margin', '.entry-content', 'article', '.post', 'main', '[role=main]', '#content'];
const JUNK_LINE = /^(본문 폰트|폰트 크기|공유하기|URL ?복사|신고하기|이웃추가|구독하기|블로그 홈|카테고리|전체보기|스크랩|인쇄|TOP$|조회수|댓글 ?[0-9]*$|이전 ?글|다음 ?글|목록보기)/;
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
  doc.querySelectorAll('script,style,noscript,iframe,svg,nav,header,footer,aside,form,button').forEach((n) => n.remove());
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

/* ───────────── 프론시 체인 ───────────── */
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

/** macrolink 응답 → { html }
 *  rss2json 응답 → 그 글의 description/html */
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

async function one(proxy, url) {
  const target = proxy.url(url);
  if (!target) throw new Error('해당 사이트는 지원하지 않아요');
  const res = await race(fetch(target, {
    mode: 'cors',
    cache: 'no-store',
    headers: proxy.headers || {},
  }), STEP_TIMEOUT + (proxy.weight || 1) * 6000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const raw = await race(res.text(), STEP_TIMEOUT);
  if (!raw || raw.length < 120) throw new Error('내용이 비어 있어요');
  let parsed;
  if (proxy.kind === 'md') parsed = parseMarkdown(raw);
  else if (proxy.kind === 'microlink') parsed = parseHtml(parseMicro(raw), url);
  else if (proxy.kind === 'rssjson') parsed = parseHtml(parseRssJson(raw, url), url);
  else parsed = parseHtml(raw, url);
  if (!parsed.text || parsed.text.replace(/\s/g, '').length < MIN_CHARS) throw new Error('본문을 찾지 못했어요');
  return { ...parsed, via: proxy.id };
}

/**
 * 링크 → { text, images, via, site }
 * 모든 경로가 실패하면 throw (호출부에서 수동 붙여넣기를 안내)
 */
export async function fetchArticle(url, onStage) {
  const site = detectSite(url);
  if (site === null) throw new Error('올바른 링크가 아니에요. https:// 로 시작하는 주소를 넣어 주세요.');
  let host = '';
  try { host = new URL(url).hostname; } catch (e) { /* noop */ }
  // 원래 CORS를 거의 안 열어주는 사이트는 직접 요청을 건너뛰어 콘솔 오류를 줄인다
  const SKIP_DIRECT = /(^|\.)(blog\.naver\.com|m\.blog\.naver\.com|cafe\.naver\.com|post\.naver\.com|instagram\.com|facebook\.com|coupang\.com|daum\.net)$/i;
  const list = SKIP_DIRECT.test(host) ? PROXIES.filter((p) => p.id !== 'direct') : PROXIES;
  let last = null;
  for (const p of list) {
    try {
      onStage && onStage(p.label, p.id);
      const r = await one(p, url);
      return { ...r, site };
    } catch (e) {
      last = e;
      // 직접 요청 실패는 정상 흐름(대부분의 사이트가 CORS를 막는다) — 조용히 다음으로
    }
  }
  const err = new Error(last && /HTTP 429/.test(last.message)
    ? '지금 링크를 너무 많이 열었어요. 1분 뒤 다시 시도해 주세요.'
    : '이 링크에서는 본문을 자동으로 읽지 못했어요.');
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
