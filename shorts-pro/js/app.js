// 쇼츠픽 Pro — 앱 컨트롤러 (상태·저장·5단계 UI·편집기·내보내기)
import * as E from './engine.js';
import * as M from './media.js';
import { initAds, refreshAds } from './ads.js';

/* ───────────────────────── 유틸 ───────────────────────── */
const KEY = 'shortspick_pro_v1';
const PKEY = (id) => `${KEY}:project:${id}`;
const MAX_PHOTOS = 50;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = (p = '') => p + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pad2 = (n) => String(n).padStart(2, '0');
const fmtT = (t) => { t = Math.max(0, t || 0); return `${Math.floor(t / 60)}:${pad2(Math.floor(t % 60))}.${Math.floor((t * 10) % 10)}`; };
const fmtDate = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const icon = (id) => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
const safeParse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; }, type === 'err' ? 5200 : 3200);
  setTimeout(() => el.remove(), type === 'err' ? 5600 : 3600);
}

/* ───────────────────────── 저장소 ───────────────────────── */
let root = null;
function loadRoot() {
  const r = safeParse(localStorage.getItem(KEY)) || {};
  return {
    v: 1,
    projects: Array.isArray(r.projects) ? r.projects : [],
    currentId: r.currentId || null,
    lastView: r.lastView || 'landing',
    settings: { voiceStyle: '밝고 편안하게', voiceSpeed: 1, ...(r.settings || {}) },
    apiKey: r.apiKey || '',
  };
}
function trySet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
function saveRoot() { if (!trySet(KEY, JSON.stringify(root))) toast('브라우저 저장 공간이 가득 찼어요. 오래된 프로젝트를 삭제해 주세요.', 'err'); }

const DEFAULT_DESIGN = {
  imageSource: 'mine', voice: 'Kore', layout: 'full', preset: 'shadow', font: 'Pretendard',
  title1: '', title2: '', titleColor1: null, titleColor2: null, titleAuto: true,
  intro: true, watermark: false, subSize: 62, subPos: 'bottom', subBg: false, subOffsetY: 0, appendExtra: true,
};
function newProject(name) {
  const now = Date.now();
  return {
    id: uid('p'), name: name || `새 쇼츠 · ${fmtDate(new Date())}`, createdAt: now, updatedAt: now, step: 1,
    source: { tab: 'link', linkUrl: '', linkText: '', script: '', shop: { url: '', name: '', price: '', f1: '', f2: '', f3: '' } },
    photos: [], faces: {}, ai: {},
    plan: { length: 30, type: 'info', tone: 'auto' },
    scenes: [],
    design: { ...DEFAULT_DESIGN },
    face: { mode: 'none' },
    bgm: { id: 'ukulele', db: -18, fade: true },
    voice: { db: 0 },
  };
}
function normalizeProject(p) {
  const d = newProject();
  const out = { ...d, ...p };
  out.source = { ...d.source, ...(p.source || {}), shop: { ...d.source.shop, ...((p.source || {}).shop || {}) } };
  out.plan = { ...d.plan, ...(p.plan || {}) };
  out.design = { ...d.design, ...(p.design || {}) };
  out.face = { ...d.face, ...(p.face || {}) };
  out.bgm = { ...d.bgm, ...(p.bgm || {}) };
  out.voice = { ...d.voice, ...(p.voice || {}) };
  out.faces = p.faces || {};
  out.ai = p.ai || {};
  out.photos = (p.photos || []).filter((ph) => ph && ph.id && (ph.origin === 'sample' || ph.src));
  out.scenes = (p.scenes || []).map((s) => ({ id: s.id || uid('s'), text: String(s.text || ''), cues: Array.isArray(s.cues) ? s.cues : null, photoId: s.photoId || null, transition: s.transition || 'cut', dur: +s.dur || 0 }));
  if (out.bgm.id === 'custom') out.bgm.id = 'none';
  return out;
}

/* ───────────────────────── 상태 ───────────────────────── */
let P = null; // 현재 프로젝트
const engine = new M.AudioEngine();
const S = {
  step: 1, time: 0, playing: false, session: null, sel: 0, tl: null, pool: null,
  voice: { sig: '', buffers: null }, customBgm: null, dirty: true, exporting: false, cancelExport: false,
  result: null, pps: 30, tlSig: '', voiceOnly: null, preview: null, dragIdx: -1, pastedImgs: [], quotaWarned: false,
};
let fontsReady = Promise.resolve();

/* ───────────────────────── 이미지 자산 ───────────────────────── */
const SAMPLE_PHOTOS = Array.from({ length: E.SAMPLE_COUNT }, (_, i) => ({ id: `sample-${i}`, origin: 'sample', sample: i }));
const sampleCanvases = [];
const sampleThumbs = [];
const sampleCanvas = (i) => (sampleCanvases[i] ||= E.makeSampleImage(i));
function sampleThumb(i) {
  if (!sampleThumbs[i]) {
    const c = document.createElement('canvas'); c.width = 150; c.height = 200;
    c.getContext('2d').drawImage(sampleCanvas(i), 0, 0, 150, 200);
    sampleThumbs[i] = c.toDataURL('image/jpeg', 0.75);
  }
  return sampleThumbs[i];
}
const imgCache = new Map();
function cachedImg(key, src) {
  let c = imgCache.get(key);
  if (!c || c.src !== src) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { S.dirty = true; scheduleThumbs(); };
    img.src = src;
    c = { src, img };
    imgCache.set(key, c);
  }
  return c.img;
}
const photoImg = (ph) => (ph.origin === 'sample' ? sampleCanvas(ph.sample) : cachedImg(ph.id, ph.src));
const thumbSrc = (ph) => (!ph ? '' : ph.origin === 'sample' ? sampleThumb(ph.sample) : ph.src);
function findPhoto(Pr, id) { return Pr.photos.find((p) => p.id === id) || SAMPLE_PHOTOS.find((p) => p.id === id) || null; }
function makeAssets(getP) {
  return {
    faceMode: 'none',
    get(id) {
      const Pr = getP();
      const ph = findPhoto(Pr, id);
      if (!ph) return null;
      const aiSrc = this.faceMode === 'ai' && Pr.ai && Pr.ai[id];
      const ai = aiSrc ? cachedImg('ai:' + id, aiSrc) : null;
      return { img: ai && ai.naturalWidth ? ai : photoImg(ph), faces: (Pr.faces && Pr.faces[id]) || [], ai: !!(ai && ai.naturalWidth) };
    },
  };
}
const A = makeAssets(() => P);
function getPool(Pr) {
  const src = Pr.design.imageSource;
  const mine = Pr.photos.filter((p) => p.origin !== 'source');
  const orig = Pr.photos.filter((p) => p.origin === 'source');
  let list = src === 'original' ? orig : src === 'sample' ? SAMPLE_PHOTOS : mine;
  let fallback = false;
  if (!list.length) { list = SAMPLE_PHOTOS; fallback = src !== 'sample'; }
  list = list.slice();
  list.all = [...Pr.photos, ...SAMPLE_PHOTOS];
  list.fallback = fallback;
  return list;
}
function loadImage(src, cors) {
  return new Promise((res, rej) => {
    const im = new Image();
    if (cors) im.crossOrigin = 'anonymous';
    const to = setTimeout(() => rej(new Error('timeout')), 10000);
    im.onload = () => { clearTimeout(to); res(im); };
    im.onerror = () => { clearTimeout(to); rej(new Error('load')); };
    im.src = src;
  });
}
function imageToDataURL(img, max = 1280, q = 0.82) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const k = Math.min(1, max / Math.max(iw, ih));
  const c = document.createElement('canvas');
  c.width = Math.round(iw * k); c.height = Math.round(ih * k);
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q);
}
async function fileToDataURL(file) {
  const url = URL.createObjectURL(file);
  try { return imageToDataURL(await loadImage(url)); } finally { URL.revokeObjectURL(url); }
}

/* ───────────────────────── 타임라인 / 음성 ───────────────────────── */
function voiceSig() {
  const st = root.settings;
  return [P.design.voice, st.voiceStyle, st.voiceSpeed, ...P.scenes.map((s) => s.text)].join('\u0001');
}
const voiceFresh = () => !!(S.voice.buffers && S.voice.sig === voiceSig() && P.design.voice !== 'none');
function tl() {
  if (!S.tl) {
    S.pool = getPool(P);
    S.tl = E.buildTimeline(P, S.pool, voiceFresh() ? { durations: S.voice.buffers.map((b) => (b ? b.duration : 0)) } : null);
  }
  return S.tl;
}
let uiTimer = 0;
function invalidate() {
  S.tl = null;
  S.dirty = true;
  if (S.playing) S.needRestart = true;
  clearTimeout(uiTimer);
  uiTimer = setTimeout(refreshLive, 60);
}
let saveTimer = 0;
function changed() {
  if (!P) return;
  P.updatedAt = Date.now();
  invalidate();
  setSaveState('저장 중…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 500);
}
function setSaveState(t) { const el = $('#saveState'); if (el) el.textContent = t; }
function projectThumb() {
  try {
    const c = document.createElement('canvas'); c.width = 135; c.height = 240;
    const ctx = c.getContext('2d'); ctx.setTransform(135 / E.W, 0, 0, 240 / E.H, 0, 0);
    const T = tl(); const sc = T.scenes[0];
    A.faceMode = P.face.mode;
    E.renderFrame(ctx, P, T, sc ? sc.start + 0.5 : 0, A);
    return c.toDataURL('image/jpeg', 0.7);
  } catch (e) { return ''; }
}
function saveNow() {
  clearTimeout(saveTimer);
  if (!P) return;
  let ok = trySet(PKEY(P.id), JSON.stringify(P));
  if (!ok) {
    const lite = { ...P, ai: {}, photos: P.photos.map((ph) => (ph.origin === 'sample' ? ph : { ...ph, src: '' })) };
    ok = trySet(PKEY(P.id), JSON.stringify(lite));
    if (!S.quotaWarned) { S.quotaWarned = true; toast('저장 공간이 부족해 사진은 이번 세션에만 유지돼요. 새로고침하면 사진을 다시 넣어야 해요.', 'err'); }
  }
  const meta = { id: P.id, title: P.name, thumb: projectThumb(), updatedAt: P.updatedAt };
  const i = root.projects.findIndex((x) => x.id === P.id);
  if (i >= 0) root.projects[i] = meta; else root.projects.unshift(meta);
  root.currentId = P.id;
  saveRoot();
  setSaveState(ok ? '저장됨' : '저장 실패');
}

/* ───────────────────────── 화면 전환 ───────────────────────── */
function showView(v) {
  const ed = v === 'editor';
  $('#landing').hidden = ed;
  $('#editor').hidden = !ed;
  document.body.classList.toggle('in-editor', ed);
  $('meta[name="theme-color"]').setAttribute('content', ed ? '#0B0E13' : '#FAFAF8');
  root.lastView = v;
  saveRoot();
  window.scrollTo(0, 0);
  if (ed) setTimeout(refreshAds, 400); else { renderProjects(); }
}
async function openProject(id, silent) {
  const body = safeParse(localStorage.getItem(PKEY(id)));
  if (!body) { if (!silent) toast('프로젝트를 찾을 수 없어요.', 'err'); root.projects = root.projects.filter((p) => p.id !== id); saveRoot(); renderProjects(); return; }
  await fontsReady;
  loadProject(normalizeProject(body));
}
function loadProject(p) {
  pause();
  P = p;
  S.voice = { sig: '', buffers: null };
  S.customBgm = null; S.result = null; S.time = 0; S.sel = 0; S.tlSig = ''; S.tl = null;
  root.currentId = P.id;
  showView('editor');
  E.ensureFonts(allText(), [P.design.font]).then(() => { S.dirty = true; scheduleThumbs(); });
  renderAllStatic();
  goStep(P.step || 1, true);
  saveNow();
}
function allText() { return [P.design.title1, P.design.title2, ...P.scenes.map((s) => s.text)].join(' '); }
function goHome() { pause(); stopPreview(); if (P) saveNow(); showView('landing'); }

/* ───────────────────────── 스텝 ───────────────────────── */
const STEP_NAMES = ['', '소스', '기획', '디자인', '편집', '내보내기'];
function goStep(n, initial) {
  n = clamp(n, 1, 5);
  if (S.exporting && n !== 5) { toast('녹화가 끝날 때까지 기다려 주세요.'); return; }
  if (n !== 4) pause();
  if (n >= 3 && !P.scenes.length && sourceText().trim()) {
    buildLocal();
    toast('소스로 대본을 자동으로 만들었어요. 2단계에서 다듬을 수 있어요.', 'ok');
  }
  S.step = n; P.step = n;
  $$('.step').forEach((s) => s.classList.toggle('on', +s.dataset.panel === n));
  $$('#stepper button').forEach((b) => {
    const k = +b.dataset.step;
    b.classList.toggle('on', k === n); b.classList.toggle('done', k < n);
    if (k === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  $('#prevStep').disabled = n === 1;
  $('#nextStep').innerHTML = n === 5 ? `${icon('down')}영상 만들기` : `다음${icon('right')}`;
  $('#stepLabel').textContent = `${n} / 5 ${STEP_NAMES[n]}`;
  if (n === 1) renderStep1();
  if (n === 2) renderStep2();
  if (n === 3) renderStep3();
  if (n === 4) renderStep4();
  if (n === 5) renderStep5();
  S.dirty = true;
  if (!initial) { window.scrollTo({ top: 0, behavior: 'smooth' }); clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 500); }
}
function refreshLive() {
  if (!P || $('#editor').hidden) return;
  if (S.step === 2) updateSceneMeta();
  if (S.step === 3) { scheduleThumbs(); updateDesignNotes(); }
  if (S.step === 4) { renderTimeline(); updateSceneLabel(); }
  if (S.step === 5) renderStep5Info();
}

/* ───────────────────────── 1단계: 소스 ───────────────────────── */
const SITES = [
  [/(^|\.)blog\.naver\.com$/, '네이버 블로그'], [/(^|\.)cafe\.naver\.com$/, '네이버 카페'], [/(^|\.)post\.naver\.com$/, '네이버 포스트'],
  [/(^|\.)instagram\.com$/, '인스타그램'], [/(^|\.)tistory\.com$/, '티스토리'], [/(^|\.)brunch\.co\.kr$/, '브런치'], [/(^|\.)cafe\.daum\.net$/, '다음 카페'],
];
function detectSite(url) {
  try { const h = new URL(url.trim()).hostname; for (const [re, name] of SITES) if (re.test(h)) return name; return 'web'; } catch (e) { return null; }
}
function shopText(s) {
  if (!s) return '';
  const end = (x) => { x = (x || '').trim(); return x && !/[.!?]$/.test(x) ? x + '.' : x; };
  const out = [];
  if (s.name.trim()) out.push(`${s.name.trim()}, 직접 정리해 봤어요.`);
  if (s.price.trim()) { const pr = s.price.trim(); out.push(`가격은 ${pr}${/[0-9]$/.test(pr) ? '원' : ''}이에요.`); }
  [s.f1, s.f2, s.f3].forEach((f) => { if (f && f.trim()) out.push(end(f)); });
  if (out.length) out.push('자세한 정보는 설명란에서 확인해 보세요.');
  return out.join('\n');
}
function sourceText() {
  const s = P.source;
  const by = { link: s.linkText, script: s.script, shop: shopText(s.shop) };
  if (by[s.tab] && by[s.tab].trim()) return by[s.tab];
  return [s.script, s.linkText, by.shop].find((x) => x && x.trim()) || '';
}
function setTab(tab) {
  $$('#editor [data-tab]').forEach((b) => { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
  $$('[data-tabpanel]').forEach((p) => { p.hidden = p.dataset.tabpanel !== tab; });
}
function renderStep1() {
  const s = P.source;
  setTab(s.tab);
  $('#linkUrl').value = s.linkUrl; $('#linkPaste').value = s.linkText; $('#scriptText').value = s.script;
  $('#shopUrl').value = s.shop.url; $('#shopName').value = s.shop.name; $('#shopPrice').value = s.shop.price;
  $('#shopF1').value = s.shop.f1; $('#shopF2').value = s.shop.f2; $('#shopF3').value = s.shop.f3;
  updateLinkDetect(); updatePasteStats(); updateScriptCount(); renderPhotos();
}
function updateLinkDetect() {
  const v = $('#linkUrl').value.trim();
  const el = $('#linkDetect');
  if (!v) { el.textContent = ''; return; }
  const site = detectSite(v);
  el.textContent = site === null ? '올바른 URL 형식이 아니에요.' : site === 'web' ? '일반 웹페이지 링크예요.' : `${site} 링크를 감지했어요.`;
}
function updatePasteStats() {
  const t = $('#linkPaste').value;
  const paras = t.split(/\n\s*\n|\n/).map((x) => x.trim()).filter(Boolean);
  const chars = E.charLen(t);
  $('#linkStats').innerHTML = t.trim() ? `<span>문단 <b>${paras.length}</b>개</span><span>글자 <b>${t.length.toLocaleString()}</b>자 (공백 제외 ${chars.toLocaleString()}자)</span><span>문장 <b>${E.splitSentences(t).length}</b>개</span>` : '';
  const pv = $('#linkPreview');
  pv.hidden = !paras.length;
  pv.innerHTML = paras.slice(0, 40).map((p, i) => `<p data-n="${i + 1}">${esc(p.length > 160 ? p.slice(0, 160) + ' (이하 생략)' : p)}</p>`).join('') + (paras.length > 40 ? `<p data-n="+">외 ${paras.length - 40}문단</p>` : '');
}
function updateScriptCount() { const t = $('#scriptText').value; $('#scriptCount').textContent = `${t.length.toLocaleString()}자 (공백 제외 ${E.charLen(t).toLocaleString()}자)`; }
function linkNotice(html, cls = '') { const n = $('#linkNotice'); n.className = `notice ${cls}`; n.innerHTML = html; n.hidden = !html; }
async function fetchLink() {
  const url = $('#linkUrl').value.trim();
  const site = detectSite(url);
  if (!url || site === null) { toast('https:// 로 시작하는 링크를 넣어 주세요.', 'err'); return; }
  const openBtn = `<div class="row wrap-row mt8"><a class="btn btn-soft btn-sm" href="${esc(url)}" target="_blank" rel="noopener">원문 열기</a></div>`;
  if (site !== 'web') {
    linkNotice(`<b>${site}</b> 글은 브라우저 보안 정책(CORS) 때문에 다른 웹사이트에서 본문을 읽을 수 없어요. 서버 없이 동작하는 앱이라 우회하지 않아요.<br/>원문을 열어 본문을 <b>전체 복사</b>한 뒤 아래 <b>본문 붙여넣기</b> 칸에 넣어 주세요.${openBtn}`);
    $('#linkPaste').focus();
    return;
  }
  const btn = $('#linkFetch'); btn.disabled = true; btn.textContent = '가져오는 중…';
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error('http');
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,style,noscript,nav,header,footer,aside,form').forEach((n) => n.remove());
    const rootEl = doc.querySelector('article, main, [role=main], .se-main-container, #content') || doc.body;
    const lines = [...rootEl.querySelectorAll('h1,h2,h3,p,li')].map((n) => n.textContent.replace(/\s+/g, ' ').trim()).filter((x) => x.length > 1);
    const text = lines.join('\n');
    if (E.charLen(text) < 40) throw new Error('short');
    $('#linkPaste').value = text; P.source.linkText = text; P.source.tab = 'link';
    updatePasteStats(); changed();
    linkNotice('본문을 가져왔어요. 아래에서 확인하고 필요 없는 부분은 지워 주세요.', 'soft');
  } catch (e) {
    linkNotice(`이 사이트는 브라우저에서 직접 읽는 것을 허용하지 않거나(CORS) 본문을 찾지 못했어요. 원문 본문을 복사해 아래 <b>본문 붙여넣기</b>에 넣어 주세요.${openBtn}`);
    $('#linkPaste').focus();
  } finally { btn.disabled = false; btn.textContent = '가져오기'; }
}
function onPasteHtml(e) {
  const html = e.clipboardData && e.clipboardData.getData('text/html');
  if (!html || !/<img/i.test(html)) return;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const srcs = [...new Set([...doc.images].map((im) => im.getAttribute('src') || '').filter((s) => /^(https?:|data:image)/.test(s)))].slice(0, 30);
  if (!srcs.length) return;
  S.pastedImgs = srcs;
  linkNotice(`붙여넣은 글에서 원문 이미지 <b>${srcs.length}장</b>을 발견했어요. 대부분의 블로그는 이미지 외부 사용을 막아 일부만 가져올 수 있어요.<div class="row wrap-row mt8"><button type="button" class="btn btn-soft btn-sm" id="importSrcImgs">원문 이미지 가져오기 시도</button></div>`, 'soft');
}
async function importSourceImages() {
  const btn = $('#importSrcImgs'); if (btn) { btn.disabled = true; btn.textContent = '가져오는 중…'; }
  let ok = 0, fail = 0;
  for (const src of S.pastedImgs) {
    if (P.photos.length >= MAX_PHOTOS) break;
    try {
      const im = await loadImage(src, !src.startsWith('data:'));
      if ((im.naturalWidth || 0) < 200) { fail++; continue; }
      P.photos.push({ id: uid('ph'), origin: 'source', src: imageToDataURL(im) });
      ok++;
    } catch (e) { fail++; }
  }
  if (ok) { P.design.imageSource = 'original'; changed(); renderPhotos(); }
  linkNotice(ok ? `원문 이미지 ${ok}장을 가져왔어요${fail ? ` (${fail}장은 사이트가 막아서 제외)` : ''}. 3단계 이미지 소스가 "원문"으로 설정됐어요.` : `사이트가 이미지 외부 사용을 막아서 가져오지 못했어요(${fail}장). 사진 탭에서 직접 올리거나 샘플 이미지를 써 주세요.`, ok ? 'soft' : '');
}
function renderPhotos() {
  const g = $('#photoGrid');
  const n = P.photos.length;
  $('#photoCount').textContent = `${n} / ${MAX_PHOTOS}장`;
  $('#photoCountTab').textContent = n ? String(n) : '';
  g.innerHTML = P.photos.map((ph, i) => `<li draggable="true" data-i="${i}">
    <img src="${esc(thumbSrc(ph))}" alt="사진 ${i + 1}${ph.origin === 'source' ? ' (원문)' : ph.origin === 'sample' ? ' (샘플)' : ''}" loading="lazy" />
    <span class="no">${i + 1}${ph.origin === 'source' ? ' 원문' : ''}</span>
    <div class="acts">
      <button type="button" data-act="left" aria-label="사진 ${i + 1} 앞으로">${icon('left')}</button>
      <button type="button" data-act="del" aria-label="사진 ${i + 1} 삭제">${icon('x')}</button>
      <button type="button" data-act="right" aria-label="사진 ${i + 1} 뒤로">${icon('right')}</button>
    </div></li>`).join('');
}
function movePhoto(from, to) {
  if (to < 0 || to >= P.photos.length || from === to) return;
  const [x] = P.photos.splice(from, 1);
  P.photos.splice(to, 0, x);
  renderPhotos(); changed();
}
async function importFiles(files) {
  const list = [...files].filter((f) => /^image\//.test(f.type));
  if (!list.length) { toast('이미지 파일만 넣을 수 있어요.', 'err'); return []; }
  const room = MAX_PHOTOS - P.photos.length;
  if (room <= 0) { toast(`사진은 최대 ${MAX_PHOTOS}장까지예요.`, 'err'); return []; }
  if (list.length > room) toast(`최대 ${MAX_PHOTOS}장이라 ${room}장만 추가했어요.`);
  const added = [];
  for (const f of list.slice(0, room)) {
    try { const ph = { id: uid('ph'), origin: 'mine', src: await fileToDataURL(f) }; P.photos.push(ph); added.push(ph); }
    catch (e) { toast(`읽을 수 없는 이미지예요: ${f.name}`, 'err'); }
  }
  if (added.length) {
    if (P.design.imageSource === 'sample') P.design.imageSource = 'mine';
    renderPhotos(); changed();
    toast(`사진 ${added.length}장을 추가했어요.`, 'ok');
    if ('FaceDetector' in window && P.face.mode !== 'none') added.forEach((ph) => autoDetect(ph, true));
  }
  return added;
}
function addSamplePhotos() {
  const room = MAX_PHOTOS - P.photos.length;
  if (room <= 0) { toast(`사진은 최대 ${MAX_PHOTOS}장까지예요.`, 'err'); return; }
  const k = Math.min(room, E.SAMPLE_COUNT);
  for (let i = 0; i < k; i++) P.photos.push({ id: uid('ph'), origin: 'sample', sample: i });
  renderPhotos(); changed();
  toast(`샘플 이미지 ${k}장을 넣었어요.`, 'ok');
}

/* ───────────────────────── 2단계: 기획 ───────────────────────── */
const LENGTHS = [{ v: 30, name: '30초', d: '짧고 굵게' }, { v: 60, name: '60초', d: '표준 쇼츠' }, { v: 180, name: '3분', d: '정보 꽉 채움' }];
const TYPES = [{ v: 'info', name: '핵심정보형', d: '숫자·팁 위주로 정리' }, { v: 'story', name: '썰형', d: '이야기 흐름 그대로' }, { v: 'clip', name: '클립형', d: '짧고 강한 문장만' }];
const TONES = [{ v: 'auto', name: 'AI추천' }, { v: 'haeyo', name: '~해요체' }, { v: 'seumnida', name: '~습니다체' }, { v: 'banmal', name: '반말' }, { v: 'community', name: '커뮤니티체' }];
const estScenes = (len) => Math.max(4, Math.round((len - 3) / 3.6));
function radioCards(el, items, cur, kind) {
  el.innerHTML = items.map((it) => `<button type="button" class="opt" role="radio" aria-checked="${it.v === cur}" data-${kind}="${it.v}"><b>${it.name}</b><span>${it.d}</span></button>`).join('');
}
function renderStep2() {
  radioCards($('#lenCards'), LENGTHS.map((l) => ({ ...l, d: `${l.d} · 약 ${estScenes(l.v)}장면` })), P.plan.length, 'len');
  radioCards($('#typeCards'), TYPES, P.plan.type, 'type');
  $('#toneChips').innerHTML = TONES.map((t) => `<button type="button" class="chip" role="radio" aria-checked="${t.v === P.plan.tone}" data-tone="${t.v}">${t.name}</button>`).join('');
  $('#genMode').textContent = root.apiKey ? 'Gemini 3.8 Flash로 생성 (내 키)' : 'API 키 없음 → 내장 규칙으로 즉시 생성';
  renderSceneList();
}
function buildLocal() {
  const src = sourceText();
  const scenes = E.buildScript(src, P.plan);
  setScenes(scenes, null, src);
  return scenes.length;
}
function setScenes(texts, titles, src) {
  P.scenes = texts.map((text) => ({ id: uid('s'), text, cues: null, photoId: null, transition: 'cut', dur: 0 }));
  if (P.design.titleAuto || !P.design.title1.trim()) {
    const t = titles && titles[0] ? titles.map((x) => E.normalizeText(x || '').replace(/\n/g, ' ').slice(0, 22)) : E.suggestTitle(src, P.plan);
    P.design.title1 = t[0] || ''; P.design.title2 = t[1] || ''; P.design.titleAuto = true;
  }
  S.sel = 0; S.time = 0;
  changed();
}
async function generate() {
  const src = sourceText();
  if (!src.trim()) { toast('먼저 1단계에서 링크 본문·대본·상품 정보 중 하나를 넣어 주세요.', 'err'); goStep(1); return; }
  const btn = $('#genScript'); btn.disabled = true; btn.innerHTML = `${icon('spark')}만드는 중…`;
  const note = $('#genNotice'); note.hidden = true;
  let texts = null, titles = null, msg = '';
  try {
    if (root.apiKey) {
      try {
        const r = await M.geminiScript(root.apiKey, src, P.plan, estScenes(P.plan.length));
        texts = E.tidyScenes(r.scenes); titles = [r.title1, r.title2];
        msg = `Gemini(${r.model})로 만들었어요. 문장을 눌러 바로 고칠 수 있어요.`;
      } catch (e) { msg = `${e.message} 내장 규칙으로 대신 만들었어요.`; note.className = 'notice'; }
    }
    if (!texts || !texts.length) { texts = E.buildScript(src, P.plan); if (!msg) msg = '내장 규칙(문장 점수 + 원문 순서 유지)으로 만들었어요. 문장을 눌러 바로 고칠 수 있어요.'; }
    if (!texts.length) { toast('문장을 찾지 못했어요. 마침표로 끝나는 문장을 넣어 주세요.', 'err'); return; }
    setScenes(texts, titles, src);
    if (!/실패|오류|없어요|못했|한도|권한/.test(msg)) note.className = 'notice soft';
    note.innerHTML = esc(msg); note.hidden = false;
    renderSceneList();
  } finally { btn.disabled = false; btn.innerHTML = `${icon('spark')}대본 만들기`; }
}
function renderSceneList() {
  const list = $('#sceneList');
  const T = tl();
  $('#sceneHead').textContent = P.scenes.length ? `장면 ${P.scenes.length}개 · 약 ${Math.round(T.total)}초` : '장면';
  if (!P.scenes.length) { list.innerHTML = `<li class="empty">아직 대본이 없어요. 위에서 <b>대본 만들기</b>를 눌러 주세요.</li>`; return; }
  list.innerHTML = P.scenes.map((s, i) => {
    const ts = T.scenes.find((x) => x.i === i);
    const ph = ts && findPhoto(P, ts.photoId);
    return `<li class="scene" data-i="${i}">
      ${ph ? `<img src="${esc(thumbSrc(ph))}" alt="" />` : '<span class="ph"></span>'}
      <div><div class="no">장면 ${i + 1} · <span data-dur>${ts ? ts.dur.toFixed(1) : '0'}초</span></div>
      <textarea rows="2" aria-label="장면 ${i + 1} 문장" data-scene-text="${i}">${esc(s.text)}</textarea>
      <div class="cues-prev" data-cues>${(ts ? ts.cues : []).map((c) => `<span>${esc(c.text)}</span>`).join('')}</div></div>
      <div class="tools">
        <button type="button" data-sact="up" aria-label="장면 ${i + 1} 위로">${icon('up')}</button>
        <button type="button" data-sact="down" aria-label="장면 ${i + 1} 아래로">${icon('dn')}</button>
        <button type="button" data-sact="del" aria-label="장면 ${i + 1} 삭제">${icon('trash')}</button>
      </div></li>`;
  }).join('');
  $$('textarea[data-scene-text]', list).forEach(autoGrow);
}
function autoGrow(ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }
function updateSceneMeta() {
  const T = tl();
  $('#sceneHead').textContent = P.scenes.length ? `장면 ${P.scenes.length}개 · 약 ${Math.round(T.total)}초` : '장면';
  $$('#sceneList .scene').forEach((li) => {
    const i = +li.dataset.i, ts = T.scenes.find((x) => x.i === i);
    if (!ts) return;
    const d = $('[data-dur]', li); if (d) d.textContent = `${ts.dur.toFixed(1)}초`;
    const c = $('[data-cues]', li); if (c) c.innerHTML = ts.cues.map((q) => `<span>${esc(q.text)}</span>`).join('');
  });
}

/* ───────────────────────── 3단계: 디자인 ───────────────────────── */
function renderStep3() {
  const mine = P.photos.filter((p) => p.origin !== 'source').length, orig = P.photos.filter((p) => p.origin === 'source').length;
  $('#imgSrcChips').innerHTML = [['original', `원문 이미지 (${orig})`], ['mine', `내 사진 (${mine})`], ['sample', `샘플 (${E.SAMPLE_COUNT})`]]
    .map(([v, n]) => `<button type="button" class="chip" role="radio" aria-checked="${P.design.imageSource === v}" data-imgsrc="${v}">${n}</button>`).join('');
  const vs = [...M.VOICES.map((v) => ({ ...v })), { id: 'none', name: '자막만', gender: '음성 없음', tone: '음성 없이 자막+음악으로 제작' }];
  $('#voiceGrid').innerHTML = vs.map((v) => `<div class="voice" role="radio" tabindex="0" aria-checked="${P.design.voice === v.id}" data-voice="${v.id}">
      <b>${v.name}</b><span class="g">${v.gender}</span><span class="d">${v.tone}</span>
      ${v.id !== 'none' ? `<button type="button" class="pv" data-pv="${v.id}" aria-label="${v.name} 미리듣기">${icon('play')}</button>` : ''}</div>`).join('')
    + `<p class="muted small" style="grid-column:1/-1;margin:4px 0 0">${root.apiKey ? '내 Gemini 키로 실제 AI 목소리를 들려드려요.' : 'API 키가 없어 미리듣기는 브라우저 기본 음성으로 재생되고, <b>영상에는 목소리가 들어가지 않아요.</b> 오른쪽 위 열쇠 아이콘에서 키를 넣을 수 있어요.'}</p>`;
  $('#layoutGrid').innerHTML = E.LAYOUTS.map((l) => `<button type="button" class="lay-opt" role="radio" aria-checked="${P.design.layout === l.id}" data-layout="${l.id}" title="${l.desc}"><canvas width="216" height="384" data-laythumb="${l.id}" aria-hidden="true"></canvas>${l.name}</button>`).join('');
  $('#presetGrid').innerHTML = E.PRESETS.map((p) => `<button type="button" class="preset" role="radio" aria-checked="${P.design.preset === p.id}" data-preset="${p.id}"><canvas width="320" height="180" data-presetthumb="${p.id}" aria-hidden="true"></canvas>${p.name}</button>`).join('');
  $('#fontGrid').innerHTML = E.FONTS.map((f) => `<button type="button" class="chip" role="radio" aria-checked="${P.design.font === f.id}" data-font="${f.id}" style="font-family:${f.family.replace(/"/g, "'")},sans-serif">${f.name}</button>`).join('');
  $('#title1').value = P.design.title1; $('#title2').value = P.design.title2;
  $('#introToggle').checked = P.design.intro; $('#wmToggle').checked = P.design.watermark;
  updateDesignNotes();
  scheduleThumbs(true);
}
function updateDesignNotes() {
  const pool = getPool(P);
  let n = $('#imgSrcNote');
  if (!n) { n = document.createElement('p'); n.id = 'imgSrcNote'; n.className = 'muted small'; $('#imgSrcChips').after(n); }
  n.textContent = pool.fallback ? '선택한 이미지가 없어 샘플 이미지로 대신 보여드려요.' : `${pool.length}장 사용 · 사진이 모자라면 순환하고, 남으면 뒤에 2초씩 붙여요.`;
}
let thumbTimer = 0, presetDone = '';
function scheduleThumbs(now) { clearTimeout(thumbTimer); thumbTimer = setTimeout(renderThumbs, now ? 0 : 160); }
function renderThumbs() {
  if (!P || S.step !== 3) return;
  const pool = getPool(P);
  A.faceMode = P.face.mode;
  $$('[data-laythumb]').forEach((c) => {
    const Pc = { ...P, design: { ...P.design, layout: c.dataset.laythumb, intro: false } };
    const T = E.buildTimeline(Pc, pool, null);
    const ctx = c.getContext('2d'); ctx.setTransform(c.width / E.W, 0, 0, c.height / E.H, 0, 0);
    const sc = T.scenes[0];
    E.renderFrame(ctx, Pc, T, sc ? sc.start + Math.min(0.6, sc.dur / 2) : 0, A);
  });
  const sig = P.design.font + '|' + (P.design.titleColor2 || '');
  if (presetDone !== sig || !$('[data-presetthumb]').dataset.done) {
    presetDone = sig;
    $$('[data-presetthumb]').forEach((c) => { renderPresetThumb(c, c.dataset.presetthumb); c.dataset.done = '1'; });
  }
}
function renderPresetThumb(c, id) {
  const Pp = { plan: P.plan, photos: [], faces: {}, ai: {}, design: { ...P.design, preset: id, layout: 'full', title1: '', title2: '', watermark: false, subPos: 'bottom', subOffsetY: 0, subSize: 62, subBg: false, intro: false } };
  const T = { intro: 0, total: 3, scenes: [{ i: 0, start: 0, dur: 3, end: 3, transition: 'cut', photoId: 'sample-1', cues: [{ text: '핵심만 쏙쏙 골라봤어요', start: 0, end: 3 }] }] };
  const s = c.width / E.W;
  const ctx = c.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
  ctx.setTransform(s, 0, 0, s, 0, c.height / 2 - 1500 * s);
  E.renderFrame(ctx, Pp, T, 1, makeAssets(() => Pp));
}

/* 미리듣기 */
const PREVIEW_TEXT = '안녕하세요, 쇼츠픽 프로 목소리 미리듣기예요. 오늘도 3분 만에 쇼츠 완성해 볼까요?';
const pvCache = new Map();
async function previewVoice(id, btn) {
  const v = M.VOICES.find((x) => x.id === id);
  if (!v) return;
  stopPreview();
  if (root.apiKey) {
    try {
      btn && (btn.disabled = true);
      await engine.resume();
      let buf = pvCache.get(id);
      if (!buf) { buf = await M.geminiTTS(root.apiKey, PREVIEW_TEXT, { voice: id, style: root.settings.voiceStyle, speed: root.settings.voiceSpeed }); pvCache.set(id, buf); }
      S.preview = engine.playBuffer(buf, 0);
      return;
    } catch (e) { toast(`${e.message} 브라우저 음성으로 대신 들려드려요.`, 'err'); }
    finally { btn && (btn.disabled = false); }
  }
  if (!('speechSynthesis' in window)) { toast('이 브라우저는 음성 미리듣기를 지원하지 않아요.', 'err'); return; }
  const u = new SpeechSynthesisUtterance(PREVIEW_TEXT);
  u.lang = 'ko-KR'; u.pitch = v.pitch; u.rate = v.rate;
  const ko = speechSynthesis.getVoices().find((x) => /^ko/i.test(x.lang));
  if (ko) u.voice = ko;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
  if (!root.apiKey) toast('브라우저 기본 음성 미리듣기예요. 키가 없으면 영상에는 목소리가 들어가지 않아요.');
}
function stopPreview() {
  if (S.preview) { try { S.preview.stop(); } catch (e) { /* noop */ } S.preview = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

/* ───────────────────────── 4단계: 편집기 ───────────────────────── */
function renderStep4() {
  const d = P.design;
  $('#title1e').value = d.title1; $('#title2e').value = d.title2;
  syncTitleColors();
  $('#presetSel').innerHTML = E.PRESETS.map((p) => `<option value="${p.id}">${p.name}${p.tag ? ` (${p.tag})` : ''}</option>`).join('');
  $('#presetSel').value = d.preset;
  $('#fontSel').innerHTML = E.FONTS.map((f) => `<option value="${f.id}">${f.name}</option>`).join('');
  $('#fontSel').value = d.font;
  $('#subSize').value = d.subSize; $('#subSizeV').textContent = `${d.subSize}px`;
  setSeg('#subPos', d.subPos);
  $('#subBg').checked = d.subBg;
  $('#layoutChips').innerHTML = E.LAYOUTS.map((l) => `<button type="button" class="chip" role="radio" aria-checked="${d.layout === l.id}" data-layout="${l.id}">${l.name}</button>`).join('');
  setSeg('#faceMode', P.face.mode);
  renderBgmList();
  $('#bgmDb').value = P.bgm.db; $('#bgmDbV').textContent = `${P.bgm.db} dB`; $('#bgmFade').checked = P.bgm.fade;
  $('#bgmCustomName').textContent = S.customBgm ? `업로드됨: ${S.customBgm.name}` : '';
  $('#voiceSel').innerHTML = [...M.VOICES.map((v) => `<option value="${v.id}">${v.name} · ${v.gender} · ${v.tone}</option>`), '<option value="none">자막만 (음성 없음)</option>'].join('');
  $('#voiceSel').value = d.voice;
  $('#voiceDb').value = P.voice.db; $('#voiceDbV').textContent = `${P.voice.db > 0 ? '+' : ''}${P.voice.db} dB`;
  updateVoiceStatus();
  S.tlSig = '';
  renderTimeline();
  renderSceneProp();
  M.getBgmBuffer(P.bgm.id).catch(() => null);
}
function setSeg(sel, v) { $$(`${sel} button`).forEach((b) => b.setAttribute('aria-checked', b.dataset.v === v)); }
function themeDefaults() {
  const map = { full: ['#FFFFFF', '#C8F751'], mint: ['#FFFFFF', '#2EF2C0'], info: ['#111418', '#04A784'], dark: ['#FFFFFF', '#C8F751'], card: ['#111418', '#04A784'] };
  return map[P.design.layout] || map.full;
}
function syncTitleColors() {
  const [c1, c2] = themeDefaults();
  $('#tc1').value = (P.design.titleColor1 || c1).toLowerCase();
  $('#tc2').value = (P.design.titleColor2 || c2).toLowerCase();
}
function renderTimeline() {
  if (S.step !== 4) return;
  const T = tl();
  const box = $('#timeline');
  const w = Math.max(200, box.clientWidth - 16);
  const pps = Math.max(w / T.total, 26);
  const sig = [pps.toFixed(2), T.total.toFixed(3), T.intro, ...T.scenes.map((s) => `${s.start.toFixed(3)}:${s.photoId}:${s.cues.length}`)].join('|');
  if (sig === S.tlSig) { markTimelineSel(); return; }
  S.tlSig = sig; S.pps = pps;
  const width = T.total * pps;
  const sc = $('#tlScenes'), cu = $('#tlCues');
  sc.style.width = cu.style.width = width + 'px';
  let html = T.intro ? `<div class="tl-scene intro" style="left:0;width:${T.intro * pps}px"><span>인트로</span></div>` : '';
  T.scenes.forEach((s, k) => {
    const ph = findPhoto(P, s.photoId);
    const bg = ph ? `background-image:url('${thumbSrc(ph)}')` : '';
    html += `<div class="tl-scene" data-k="${k}" style="left:${s.start * pps}px;width:${Math.max(4, s.dur * pps - 2)}px;${bg}"><span>${s.extra ? '사진' : s.i + 1}</span></div>`;
  });
  sc.innerHTML = html;
  cu.innerHTML = T.scenes.flatMap((s) => s.cues.map((c) => `<div class="tl-cue" style="left:${(s.start + c.start) * pps}px;width:${Math.max(3, (c.end - c.start) * pps - 2)}px" title="${esc(c.text)}"></div>`)).join('');
  markTimelineSel();
}
function markTimelineSel() { $$('#tlScenes .tl-scene[data-k]').forEach((el) => el.classList.toggle('sel', +el.dataset.k === S.sel)); }
function seekFromTimeline(e) {
  const box = $('#timeline');
  const r = box.getBoundingClientRect();
  const x = e.clientX - r.left + box.scrollLeft - 8;
  seek(x / S.pps, true);
}
function seek(t, select) {
  const T = tl();
  S.time = clamp(t, 0, T.total);
  if (select) { const k = E.sceneIndexAt(T, S.time); if (k >= 0 && k !== S.sel) { S.sel = k; renderSceneProp(); markTimelineSel(); } }
  S.dirty = true;
  if (S.playing) S.needRestart = true;
}
function curScene() { const T = tl(); return T.scenes[S.sel] || T.scenes[0] || null; }
function updateSceneLabel() {
  const ts = curScene(); const T = tl();
  $('#sceneLabel').textContent = ts ? `${ts.extra ? '사진' : ts.i + 1} / ${T.scenes.length} · ${ts.dur.toFixed(1)}초` : '';
  const sc = ts && !ts.extra ? P.scenes[ts.i] : null;
  if (sc) $('#sceneDurV').textContent = sc.dur > 0 ? `${(+sc.dur).toFixed(1)}초 (수동)` : `자동 (${ts.dur.toFixed(1)}초)`;
}
function renderSceneProp() {
  if (S.step !== 4) return;
  const T = tl();
  S.sel = clamp(S.sel, 0, Math.max(0, T.scenes.length - 1));
  const ts = curScene();
  const body = $('#sceneProp .prop-body');
  const sc = ts && !ts.extra ? P.scenes[ts.i] : null;
  $$('input,textarea,button,select', body).forEach((el) => { if (el.id !== 'sceneUpload') el.disabled = !sc; });
  $('#sceneUpload').closest('label').style.opacity = sc ? '' : '.45';
  updateSceneLabel();
  const pool = getPool(P).all;
  $('#scenePhotos').innerHTML = pool.map((ph) => `<button type="button" role="radio" aria-checked="${ts && ts.photoId === ph.id}" data-photo="${ph.id}" aria-label="${ph.origin === 'sample' && ph.id.startsWith('sample-') ? '샘플' : '사진'} 선택"><img src="${esc(thumbSrc(ph))}" alt="" loading="lazy" /></button>`).join('');
  $('#sceneTrans').innerHTML = E.TRANSITIONS.map((t) => `<button type="button" role="radio" data-v="${t.id}" aria-checked="${(sc ? sc.transition : 'cut') === t.id}">${t.name}</button>`).join('');
  $('#sceneDur').value = sc ? sc.dur || 0 : 0;
  $('#sceneText').value = sc ? sc.text : '사진만 있는 장면이에요 (남는 사진은 뒤에 2초씩 붙어요).';
  renderCueList();
  renderFaceEditor();
}
function effCues(sc) { return sc.cues && sc.cues.length ? sc.cues.slice() : E.chunkScene(sc.text); }
function renderCueList() {
  const ts = curScene();
  const sc = ts && !ts.extra ? P.scenes[ts.i] : null;
  const ul = $('#cueList');
  if (!sc) { ul.innerHTML = ''; return; }
  const cues = effCues(sc);
  ul.innerHTML = cues.map((c, j) => `<li><div><input class="inp" value="${esc(c)}" data-cue="${j}" aria-label="자막 큐 ${j + 1}" /><span class="len ${c.replace(/\s/g, '').length > E.CUE_MAX ? 'bad' : ''}">${c.length}자 · ${E.cueDur(c).toFixed(1)}초${sc.cues ? ' · 수동' : ''}</span></div>
    <div class="cue-tools"><button type="button" data-cact="split" data-j="${j}" aria-label="큐 ${j + 1} 나누기">${icon('scissors')}</button>
    <button type="button" data-cact="merge" data-j="${j}" aria-label="큐 ${j + 1}을 다음 큐와 합치기" ${j === cues.length - 1 ? 'disabled' : ''}>${icon('dn')}</button>
    <button type="button" data-cact="del" data-j="${j}" aria-label="큐 ${j + 1} 삭제">${icon('trash')}</button></div></li>`).join('')
    + `<li><button type="button" class="btn btn-soft btn-sm" data-cact="add">${icon('plus')}큐 추가</button></li>`;
}
function splitCueText(t) {
  const w = t.split(' ');
  if (w.length < 2) return null; // 어절 중간 절단 금지
  let best = 1, bd = Infinity;
  for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (d < bd) { bd = d; best = i; } }
  return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
}
function cueAction(act, j) {
  const ts = curScene(); const sc = ts && !ts.extra ? P.scenes[ts.i] : null;
  if (!sc) return;
  const cues = effCues(sc);
  if (act === 'split' || act === 'auto') {
    if (act === 'auto') { let best = -1, bl = 0; cues.forEach((c, k) => { if (c.includes(' ') && c.length > bl) { bl = c.length; best = k; } }); j = best; }
    const parts = j >= 0 ? splitCueText(cues[j]) : null;
    if (!parts) { toast('한 어절짜리 큐는 어절을 자르지 않기 위해 나누지 않아요.'); return; }
    cues.splice(j, 1, ...parts);
  } else if (act === 'merge') { if (j >= cues.length - 1) return; cues.splice(j, 2, `${cues[j]} ${cues[j + 1]}`.trim()); }
  else if (act === 'del') { cues.splice(j, 1); }
  else if (act === 'add') { cues.push('새 자막'); }
  sc.cues = cues.length ? cues : null;
  changed(); renderCueList();
}
/* 얼굴 보호 */
let faceDraw = null;
function facePhoto() { const ts = curScene(); return ts ? findPhoto(P, ts.photoId) : null; }
function renderFaceEditor() {
  const c = $('#faceCanvas'); const ph = facePhoto();
  const ctx = c.getContext('2d');
  const img = ph ? photoImg(ph) : null;
  const iw = img ? img.naturalWidth || img.width : 0, ih = img ? img.naturalHeight || img.height : 0;
  if (!iw) { c.width = 600; c.height = 400; ctx.fillStyle = '#0E1219'; ctx.fillRect(0, 0, 600, 400); return; }
  c.width = 600; c.height = Math.round(clamp(600 * ih / iw, 300, 900));
  const k = Math.min(c.width / iw, c.height / ih), dw = iw * k, dh = ih * k, dx = (c.width - dw) / 2, dy = (c.height - dh) / 2;
  c._fit = { dx, dy, dw, dh };
  ctx.fillStyle = '#0E1219'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, dx, dy, dw, dh);
  const faces = [...(P.faces[ph.id] || []), ...(faceDraw ? [faceDraw.rect] : [])];
  ctx.lineWidth = 3; ctx.setLineDash([10, 6]);
  faces.forEach((f) => { ctx.strokeStyle = '#C8F751'; ctx.strokeRect(dx + f.x * dw, dy + f.y * dh, f.w * dw, f.h * dh); });
  ctx.setLineDash([]);
  $('#faceHint').textContent = `${faces.length ? `얼굴 영역 ${faces.length}개 지정됨. ` : ''}현재 장면 사진에서 얼굴 부분을 드래그해 영역을 추가하세요.${'FaceDetector' in window ? '' : ' (이 브라우저는 자동 감지를 지원하지 않아요)'}`;
}
function facePoint(e) {
  const c = $('#faceCanvas'); const r = c.getBoundingClientRect(); const f = c._fit;
  if (!f) return null;
  const x = (e.clientX - r.left) * c.width / r.width, y = (e.clientY - r.top) * c.height / r.height;
  return { x: clamp((x - f.dx) / f.dw, 0, 1), y: clamp((y - f.dy) / f.dh, 0, 1) };
}
async function autoDetect(ph, quiet) {
  if (!('FaceDetector' in window)) { if (!quiet) toast('이 브라우저는 얼굴 자동 감지를 지원하지 않아요. 사진 위를 드래그해 지정해 주세요.'); return; }
  try {
    const img = photoImg(ph);
    if (img.decode) await img.decode().catch(() => null);
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const res = await new window.FaceDetector({ fastMode: true, maxDetectedFaces: 10 }).detect(img);
    const faces = res.map((f) => { const b = f.boundingBox; return { x: clamp((b.x - b.width * 0.1) / iw, 0, 1), y: clamp((b.y - b.height * 0.15) / ih, 0, 1), w: clamp(b.width * 1.2 / iw, 0, 1), h: clamp(b.height * 1.3 / ih, 0, 1) }; });
    if (faces.length) { P.faces[ph.id] = faces; changed(); renderFaceEditor(); }
    if (!quiet) toast(faces.length ? `얼굴 ${faces.length}개를 찾았어요.` : '얼굴을 찾지 못했어요. 드래그로 지정해 주세요.', faces.length ? 'ok' : '');
  } catch (e) { if (!quiet) toast('자동 감지에 실패했어요. 드래그로 지정해 주세요.', 'err'); }
}
async function runFaceAi() {
  const ph = facePhoto();
  if (!ph) return;
  if (!root.apiKey) { toast('AI 변형은 내 Gemini API 키가 필요해요. 열쇠 아이콘에서 키를 넣어 주세요.', 'err'); openSettings(); return; }
  if (!confirm('현재 장면 사진 1장의 얼굴을 AI로 가상 인물로 바꿔요.\n내 Gemini 키로 구글에 약 55원이 청구될 수 있어요. 진행할까요?')) return;
  const btn = $('#faceAi'); btn.disabled = true; btn.textContent = 'AI 변형 중…';
  try {
    const src = ph.origin === 'sample' ? sampleCanvas(ph.sample).toDataURL('image/jpeg', 0.85) : ph.src;
    const out = await M.geminiFaceSwap(root.apiKey, src);
    const im = await loadImage(out);
    P.ai[ph.id] = imageToDataURL(im);
    P.face.mode = 'ai'; setSeg('#faceMode', 'ai');
    changed(); toast('AI 변형을 적용했어요.', 'ok');
  } catch (e) { toast(e.message, 'err'); }
  finally { btn.disabled = false; btn.textContent = 'AI 변형 실행'; }
}
/* BGM */
function renderBgmList() {
  const items = [{ id: 'none', name: '없음', mood: '음악 없이' }, ...M.BGM_PRESETS, ...(S.customBgm ? [{ id: 'custom', name: S.customBgm.name, mood: '내 MP3' }] : [])];
  $('#bgmList').innerHTML = items.map((b) => `<div class="bgm" role="radio" tabindex="0" aria-checked="${P.bgm.id === b.id}" data-bgm="${b.id}">
    ${b.id !== 'none' ? `<button type="button" class="pv" data-bgmpv="${b.id}" aria-label="${esc(b.name)} 미리듣기">${icon('play')}</button>` : ''}
    <span class="tx"><b>${esc(b.name)}</b><small>${esc(b.mood)}</small></span></div>`).join('');
}
async function bgmBuffer(id) {
  if (id === 'none') return null;
  if (id === 'custom') return S.customBgm ? S.customBgm.buffer : null;
  return M.getBgmBuffer(id);
}
async function previewBgm(id) {
  stopPreview(); pause();
  try {
    await engine.resume();
    const buf = await bgmBuffer(id);
    if (!buf) return;
    const src = engine.playBuffer(buf, P.bgm.db);
    S.preview = src;
    setTimeout(() => { if (S.preview === src) stopPreview(); }, 8000);
  } catch (e) { toast('음악을 재생하지 못했어요.', 'err'); }
}
/* 목소리 */
function updateVoiceStatus() {
  const el = $('#voiceStatus'); if (!el) return;
  el.className = 'voice-status';
  if (P.design.voice === 'none') { el.textContent = '자막만 모드예요. 영상에 목소리가 들어가지 않아요.'; return; }
  if (!root.apiKey) { el.innerHTML = 'API 키가 없어 목소리를 만들 수 없어요. 영상은 음악만 들어가요.'; return; }
  if (voiceFresh()) { const sec = S.voice.buffers.reduce((a, b) => a + (b ? b.duration : 0), 0); el.className = 'voice-status ok'; el.textContent = `목소리 준비 완료 · ${sec.toFixed(1)}초 · 자막 타이밍이 음성에 맞춰졌어요.`; return; }
  el.textContent = S.voice.buffers ? '대본이나 목소리 설정이 바뀌었어요. 다시 생성해 주세요.' : '목소리 생성을 누르면 장면별 음성을 만들어요(새로고침하면 다시 생성 필요).';
}
async function generateVoice() {
  if (P.design.voice === 'none') { toast('자막만 모드예요. 목소리를 먼저 선택해 주세요.'); return; }
  if (!root.apiKey) { toast('목소리 생성에는 내 Gemini API 키가 필요해요.', 'err'); openSettings(); return; }
  if (!P.scenes.length) { toast('먼저 대본을 만들어 주세요.', 'err'); return; }
  pause();
  const btn = $('#voiceGen'); btn.disabled = true;
  const el = $('#voiceStatus'); el.className = 'voice-status'; el.textContent = '목소리 만드는 중… 0%';
  try {
    await engine.resume();
    const sig = voiceSig();
    const bufs = await M.synthesizeScenes(root.apiKey, P.scenes.map((s) => s.text), { voice: P.design.voice, style: root.settings.voiceStyle, speed: root.settings.voiceSpeed }, (p) => { el.textContent = `목소리 만드는 중… ${Math.round(p * 100)}%`; });
    S.voice = { sig, buffers: bufs };
    invalidate(); updateVoiceStatus(); toast('목소리를 만들었어요. 재생해 보세요!', 'ok');
  } catch (e) { el.className = 'voice-status err'; el.textContent = e.message; }
  finally { btn.disabled = false; }
}
async function playVoiceOnly() {
  if (S.voiceOnly) { S.voiceOnly.stop(); S.voiceOnly = null; return; }
  if (!voiceFresh()) { toast('먼저 목소리를 생성해 주세요.'); return; }
  pause();
  await engine.resume();
  const T = tl();
  const s = engine.start({ offset: 0, total: T.total, voices: T.scenes.filter((x) => x.i >= 0).map((x) => ({ buffer: S.voice.buffers[x.i], at: x.start })), voiceDb: P.voice.db });
  S.voiceOnly = s;
  setTimeout(() => { if (S.voiceOnly === s) S.voiceOnly = null; }, T.total * 1000 + 300);
}

/* 재생 */
async function play() {
  if (S.playing) { pause(); return; }
  if (S.voiceOnly) { S.voiceOnly.stop(); S.voiceOnly = null; }
  stopPreview();
  const T = tl();
  if (S.time >= T.total - 0.05) S.time = 0;
  S.playing = true; S.needRestart = false; updatePlayBtn();
  await engine.resume();
  let bgm = null;
  try { const b = await bgmBuffer(P.bgm.id); if (b) bgm = { buffer: b, db: P.bgm.db, fade: P.bgm.fade }; } catch (e) { /* 음악 없이 진행 */ }
  if (!S.playing) return;
  const T2 = tl();
  const voices = voiceFresh() ? T2.scenes.filter((s) => s.i >= 0).map((s) => ({ buffer: S.voice.buffers[s.i], at: s.start })) : [];
  S.session = engine.start({ offset: S.time, total: T2.total, bgm, voices, voiceDb: P.voice.db });
}
function pause() {
  S.playing = false;
  if (S.session) { S.session.stop(); S.session = null; }
  updatePlayBtn();
  S.dirty = true;
}
function updatePlayBtn() {
  const b = $('#playBtn'); if (!b) return;
  b.innerHTML = icon(S.playing ? 'pause' : 'play');
  b.setAttribute('aria-label', S.playing ? '일시정지 (스페이스)' : '재생 (스페이스)');
}

/* ───────────────────────── 렌더 루프 ───────────────────────── */
const mainCanvas = () => $('#mainCanvas');
/* 캔버스마다 2D 컨텍스트를 한 번만 만든다. 녹화용 캔버스는 알파 없는(opaque) 컨텍스트로
   만들어 사진·배경이 알파 합성 단계에서 빠지는 경우를 줄인다. */
const ctxCache = new WeakMap();
function ctxOf(canvas) {
  let c = ctxCache.get(canvas);
  if (!c) {
    const opt = canvas.id === 'exportCanvas' ? { alpha: false } : undefined;
    c = canvas.getContext('2d', opt) || canvas.getContext('2d');
    ctxCache.set(canvas, c);
  }
  return c;
}
function renderTo(canvas, t) {
  const ctx = ctxOf(canvas);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.setTransform(canvas.width / E.W, 0, 0, canvas.height / E.H, 0, 0);
  A.faceMode = P.face.mode;
  E.renderFrame(ctx, P, tl(), clamp(t, 0, tl().total), A);
}
function loop() {
  requestAnimationFrame(loop);
  if (!P || $('#editor').hidden || S.exporting) return;
  const T = tl();
  if (S.playing && S.needRestart && S.session) { S.needRestart = false; const t = S.time; pause(); S.time = t; play(); }
  if (S.playing && S.session) {
    S.time = Math.max(0, S.session.now());
    if (S.time >= T.total) { S.time = T.total; pause(); }
    S.dirty = true;
  }
  if (!S.dirty) return;
  S.dirty = false;
  if (S.step === 4) {
    renderTo(mainCanvas(), S.time);
    $('#timeLabel').textContent = `${fmtT(S.time)} / ${fmtT(T.total)}`;
    const head = $('#tlHead'); head.style.left = `${8 + S.time * S.pps}px`;
    if (S.playing) {
      const box = $('#timeline'), x = S.time * S.pps;
      if (x < box.scrollLeft || x > box.scrollLeft + box.clientWidth - 40) box.scrollLeft = Math.max(0, x - 40);
      const k = E.sceneIndexAt(T, S.time);
      if (k >= 0 && k !== S.sel) { S.sel = k; markTimelineSel(); if (!$('#sceneProp').contains(document.activeElement)) renderSceneProp(); }
    }
  } else if (S.step === 3) {
    const sc = T.scenes[0];
    renderTo($('#designCanvas'), sc ? sc.start + Math.min(0.8, sc.dur / 2) : 0);
  } else if (S.step === 5 && !S.result) {
    const sc = T.scenes[0];
    renderTo($('#exportCanvas'), sc ? sc.start + Math.min(0.8, sc.dur / 2) : 0);
  }
}

/* ───────────────────────── 5단계: 내보내기 ───────────────────────── */
function noVoiceReason() {
  if (P.design.voice === 'none') return '자막만(음성 없음) 모드를 선택했어요.';
  if (!root.apiKey) return 'Gemini API 키가 없어 목소리를 만들 수 없어요. 자막과 배경음악만 들어가요.';
  if (!voiceFresh()) return S.voice.buffers ? '대본이 바뀌어 목소리가 맞지 않아요. 4단계에서 목소리를 다시 생성해 주세요.' : '아직 목소리를 생성하지 않았어요. 4단계 → 목소리 → 목소리 생성을 눌러 주세요.';
  return '';
}
function renderStep5() {
  renderStep5Info();
  const done = !!S.result;
  $('#exportIdle').hidden = S.exporting || done;
  $('#exportRun').hidden = !S.exporting;
  $('#exportDone').hidden = !done;
  $('#resultVideo').hidden = !done;
  $('#exportCanvas').hidden = done;
  renderOGCard();
}
function renderStep5Info() {
  if (S.step !== 5) return;
  const T = tl();
  const why = noVoiceReason();
  $('#noVoiceBanner').hidden = !why;
  $('#noVoiceWhy').textContent = why ? ` ${why}` : '';
  // 형식 표기: 녹화가 끝났으면 MediaRecorder가 실제로 만든 형식(codec 포함)을, 아니면 지금 브라우저가
  // 지원하는 형식을 보여 준다. (요청은 MP4인데 저장은 WebM이 되는 경우가 있어 표기가 어긋났다)
  const saved = S.result && (S.result.codecType || S.result.type);
  const predicted = M.pickMime();
  const fmt = saved ? formatName(saved) : predicted === null ? '지원 안 됨' : formatName(predicted);
  const fmtNote = saved ? ' · 저장된 파일 기준' : predicted === null ? '' : ' · 저장 예정';
  const bgm = P.bgm.id === 'none' ? '없음' : P.bgm.id === 'custom' ? (S.customBgm ? S.customBgm.name : '없음') : (M.BGM_PRESETS.find((b) => b.id === P.bgm.id) || {}).name;
  const voice = why ? '<span style="color:#FF8A8C">없음 (음악만)</span>' : `${(M.VOICES.find((v) => v.id === P.design.voice) || {}).name} · 포함`;
  $('#exportInfo').innerHTML = `<dt>길이</dt><dd>${fmtT(T.total)} (${T.scenes.length}장면${T.intro ? ' + 인트로 3초' : ''})</dd>
    <dt>레이아웃</dt><dd>${(E.LAYOUTS.find((l) => l.id === P.design.layout) || {}).name}</dd>
    <dt>자막</dt><dd>${(E.PRESETS.find((p) => p.id === P.design.preset) || {}).name} · ${(E.FONTS.find((f) => f.id === P.design.font) || {}).name}</dd>
    <dt>목소리</dt><dd>${voice}</dd><dt>배경음악</dt><dd>${esc(bgm)}</dd>
    <dt>형식</dt><dd>${fmt}${fmtNote} · 1080×1920 · 30fps (최대 12Mbps)</dd>`;
  if (saved && /webm/i.test(saved)) $('#exportInfo').insertAdjacentHTML('beforeend', '<dt>안내</dt><dd>이 브라우저에서는 MP4 대신 WebM(VP9)으로 저장했어요. 유튜브·인스타그램에 그대로 올릴 수 있어요.</dd>');
  else if (!saved && predicted !== null && !/mp4/i.test(predicted)) $('#exportInfo').insertAdjacentHTML('beforeend', '<dt>안내</dt><dd>이 브라우저에서는 MP4 대신 WebM으로 저장돼요. 파일 이름 뒤 확장자(.webm)를 확인하세요.</dd>');
  const can = predicted !== null && !!HTMLCanvasElement.prototype.captureStream;
  $('#exportBtn').disabled = !can || !P.scenes.length;
  if (!can) $('#exportInfo').insertAdjacentHTML('beforeend', '<dt>안내</dt><dd style="color:#FFB3B4">이 브라우저는 영상 녹화를 지원하지 않아요. PC 크롬·엣지를 이용해 주세요.</dd>');
  else if (!P.scenes.length) $('#exportInfo').insertAdjacentHTML('beforeend', '<dt>안내</dt><dd style="color:#FFD9A0">대본이 없어요. 2단계에서 대본을 만들어 주세요.</dd>');
}
function renderOGCard() {
  const c = $('#ogCanvas'); const ctx = c.getContext('2d');
  A.faceMode = P.face.mode;
  const pool = getPool(P);
  E.renderOG(ctx, P, A, (tl().scenes[0] || {}).photoId || (pool[0] || {}).id);
}
function fileStamp() { const d = new Date(); return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}`; }
function formatName(t) {
  const m = String(t || '').toLowerCase();
  if (!m) return '브라우저 기본 형식';
  if (/mp4/.test(m)) return /avc1|h264/.test(m) ? 'MP4 (H.264 + AAC)' : 'MP4';
  if (/vp9/.test(m)) return 'WebM (VP9 + Opus)';
  if (/vp8/.test(m)) return 'WebM (VP8 + Opus)';
  if (/webm/.test(m)) return 'WebM';
  return t;
}
async function waitImages() {
  const T = tl();
  const ids = [...new Set(T.scenes.map((s) => s.photoId).filter(Boolean))];
  const probe = document.createElement('canvas'); probe.width = 8; probe.height = 8;
  const px = probe.getContext('2d', { willReadFrequently: true }) || probe.getContext('2d');
  for (const id of ids) {
    const a = A.get(id); const im = a && a.img;
    if (!im) continue;
    if (im.decode) { try { await im.decode(); } catch (e) { /* noop */ } }
    // 녹화 첫 프레임에서 사진이 빠지지 않도록 1픽셀이라도 미리 그려 디코드·래스터를 끝내 둔다
    try { px.clearRect(0, 0, 8, 8); px.drawImage(im, 0, 0, 8, 8); px.getImageData(0, 0, 1, 1); } catch (e) { /* noop */ }
  }
  S.dirty = true;
}
async function startExport() {
  if (S.exporting) return;
  if (!P.scenes.length) { toast('대본이 없어요. 2단계에서 대본을 먼저 만들어 주세요.', 'err'); return; }
  pause(); stopPreview();
  S.exporting = true; S.cancelExport = false; S.result = null;
  renderStep5();
  $('#progBar').style.width = '0%'; $('#progPct').textContent = '0%'; $('#progEta').textContent = '준비 중…';
  let wake = null;
  try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch (e) { /* 지원 안 함 */ }
  const unload = (e) => { e.preventDefault(); e.returnValue = ''; };
  window.addEventListener('beforeunload', unload);
  try {
    await withTimeout(E.ensureFonts(allText(), [P.design.font]), 4000);
    await waitImages();
    let bgm = null;
    try { const b = await bgmBuffer(P.bgm.id); if (b) bgm = { buffer: b, db: P.bgm.db, fade: P.bgm.fade }; } catch (e) { /* noop */ }
    const T = tl();
    const voices = voiceFresh() ? T.scenes.filter((s) => s.i >= 0).map((s) => ({ buffer: S.voice.buffers[s.i], at: s.start })) : [];
    const canvas = $('#exportCanvas');
    canvas.width = E.W; canvas.height = E.H;
    const res = await M.recordVideo({
      canvas, engine, total: T.total,
      frame: (t) => renderTo(canvas, t),
      startAudio: (dest) => engine.start({ offset: 0, total: T.total, bgm, voices, voiceDb: P.voice.db, dest }),
      onProgress: (p, elapsed) => {
        $('#progBar').style.width = `${(p * 100).toFixed(1)}%`;
        $('#progPct').textContent = `${Math.floor(p * 100)}%`;
        $('#progEta').textContent = `남은 시간 약 ${Math.max(0, Math.ceil(T.total * (1 - p)))}초`;
      },
      shouldCancel: () => S.cancelExport,
    });
    if (res) {
      if (S.result && S.result.url) URL.revokeObjectURL(S.result.url);
      const url = URL.createObjectURL(res.blob);
      const name = `쇼츠픽Pro_${fileStamp()}.${res.ext}`;
      S.result = { url, name, size: res.blob.size, ext: res.ext, type: res.type, codecType: res.codecType || res.type };
      const a = $('#downloadLink'); a.href = url; a.download = name;
      $('#doneMeta').textContent = `${name} · ${(res.blob.size / 1048576).toFixed(1)}MB · ${formatName(S.result.codecType)}`;
      const v = $('#resultVideo'); v.src = url;
      toast('영상이 완성됐어요! 다운로드를 눌러 저장하세요.', 'ok');
      window.__lastExport = { size: res.blob.size, type: res.type, codecType: res.codecType || res.type, name, duration: T.total };
    } else toast('녹화를 취소했어요.');
  } catch (e) {
    toast(e.message || '녹화에 실패했어요.', 'err');
  } finally {
    S.exporting = false;
    window.removeEventListener('beforeunload', unload);
    try { if (wake) await wake.release(); } catch (e) { /* noop */ }
    renderStep5();
  }
}
function resetExport() {
  if (S.result) { URL.revokeObjectURL(S.result.url); S.result = null; }
  const v = $('#resultVideo'); v.pause(); v.removeAttribute('src'); v.load();
  renderStep5(); S.dirty = true;
}
async function copyScript() {
  const t = [P.design.title1, P.design.title2].filter(Boolean).join(' ') + '\n\n' + P.scenes.map((s, i) => `${i + 1}. ${s.text}`).join('\n');
  try { await navigator.clipboard.writeText(t); toast('대본을 복사했어요.', 'ok'); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('대본을 복사했어요.', 'ok'); } catch (e2) { toast('복사하지 못했어요.', 'err'); }
    ta.remove();
  }
}

/* ───────────────────────── 설정 ───────────────────────── */
function openSettings() {
  const d = $('#settings');
  $('#apiKey').value = root.apiKey; $('#voiceStyle').value = root.settings.voiceStyle;
  $('#voiceSpeed').value = root.settings.voiceSpeed; $('#voiceSpeedV').textContent = `${(+root.settings.voiceSpeed).toFixed(2)}×`;
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}
function closeSettings() { const d = $('#settings'); if (d.close) d.close(); else d.removeAttribute('open'); }

/* ───────────────────────── 렌딩 ───────────────────────── */
function demoProject() {
  const p = newProject('예시 · 제주 꿀팁 쇼츠');
  p.source.tab = 'script';
  p.source.script = E.SAMPLE_SCRIPT;
  p.photos = SAMPLE_PHOTOS.map((s, i) => ({ id: uid('ph'), origin: 'sample', sample: i }));
  p.scenes = E.buildScript(E.SAMPLE_SCRIPT, p.plan).map((text) => ({ id: uid('s'), text, cues: null, photoId: null, transition: 'cut', dur: 0 }));
  p.design.title1 = E.SAMPLE_TITLE[0];
  p.design.title2 = E.SAMPLE_TITLE[1];
  p.design.titleAuto = false;
  p.design.watermark = true;
  return p;
}
async function startDemo() {
  await fontsReady;
  loadProject(demoProject());
  toast('예시가 준비됐어요. 아래 다음 버튼으로 5단계를 차례로 확인해 보세요.', 'ok');
}
async function startNew() { await fontsReady; loadProject(newProject()); }
function renderProjects() {
  const sec = $('#myProjects');
  const list = root.projects.slice().sort((a, b) => b.updatedAt - a.updatedAt);
  sec.hidden = !list.length;
  $('#projGrid').innerHTML = list.map((p) => `<article class="proj">
    ${p.thumb ? `<img src="${esc(p.thumb)}" alt="" loading="lazy" />` : '<div class="ph"></div>'}
    <div class="proj-info"><b>${esc(p.title)}</b><span>${fmtDate(new Date(p.updatedAt))} 수정</span></div>
    <div class="proj-act"><button class="btn btn-ink" type="button" data-pact="open" data-id="${p.id}">이어하기</button>
    <button class="btn btn-soft" type="button" data-pact="dup" data-id="${p.id}" aria-label="${esc(p.title)} 복제">복제</button>
    <button class="btn btn-soft" type="button" data-pact="del" data-id="${p.id}" aria-label="${esc(p.title)} 삭제">${icon('trash')}</button></div></article>`).join('');
}
function projectAction(act, id) {
  if (act === 'open') return openProject(id);
  if (act === 'dup') {
    const body = safeParse(localStorage.getItem(PKEY(id)));
    if (!body) { toast('원본을 찾을 수 없어요.', 'err'); return; }
    const meta = root.projects.find((p) => p.id === id) || {};
    const copy = { ...body, id: uid('p'), name: `${body.name || meta.title} (복사본)`, updatedAt: Date.now() };
    if (!trySet(PKEY(copy.id), JSON.stringify(copy))) { toast('저장 공간이 부족해 복제하지 못했어요.', 'err'); return; }
    root.projects.unshift({ id: copy.id, title: copy.name, thumb: meta.thumb || '', updatedAt: copy.updatedAt });
    saveRoot(); renderProjects(); toast('복제했어요.', 'ok');
  }
  if (act === 'del') {
    const meta = root.projects.find((p) => p.id === id);
    if (!confirm(`"${meta ? meta.title : '프로젝트'}"를 삭제할까요? 되돌릴 수 없어요.`)) return;
    try { localStorage.removeItem(PKEY(id)); } catch (e) { /* noop */ }
    root.projects = root.projects.filter((p) => p.id !== id);
    if (root.currentId === id) root.currentId = null;
    saveRoot(); renderProjects();
  }
}
/* 히어로 캔버스 루프 + 레이아웃 갤러리 */
let heroP = null, heroT = null, heroA = null, heroStart = 0, heroLoopN = -1;
function startHero() {
  heroP = demoProject(); heroP.design.intro = false; heroP.design.watermark = false;
  heroA = makeAssets(() => heroP);
  heroT = E.buildTimeline(heroP, getPool(heroP), null);
  heroStart = performance.now();
  const c = $('#heroCanvas'); const ctx = c.getContext('2d');
  const step = () => {
    requestAnimationFrame(step);
    if ($('#landing').hidden || document.hidden) return;
    const el = (performance.now() - heroStart) / 1000;
    const n = Math.floor(el / heroT.total);
    if (n !== heroLoopN) { heroLoopN = n; heroP.design.layout = E.LAYOUTS[n % E.LAYOUTS.length].id; }
    ctx.setTransform(c.width / E.W, 0, 0, c.height / E.H, 0, 0);
    E.renderFrame(ctx, heroP, heroT, el % heroT.total, heroA);
  };
  requestAnimationFrame(step);
  // 갤러리
  const g = $('#layGallery');
  g.innerHTML = E.LAYOUTS.map((l) => `<figure class="lay-item"><canvas width="360" height="640" data-gal="${l.id}" aria-label="${l.name} 예시"></canvas><figcaption>${l.name}<span>${l.desc}</span></figcaption></figure>`).join('');
  $$('[data-gal]', g).forEach((cv, k) => {
    const Pc = { ...heroP, design: { ...heroP.design, layout: cv.dataset.gal, preset: ['shadow', 'strip', 'keyword', 'round', 'lime'][k] } };
    const T = E.buildTimeline(Pc, getPool(Pc), null);
    const sc = T.scenes[k % T.scenes.length];
    const x = cv.getContext('2d'); x.setTransform(cv.width / E.W, 0, 0, cv.height / E.H, 0, 0);
    E.renderFrame(x, Pc, T, sc.start + Math.min(0.8, sc.dur / 2), heroA);
  });
}

/* ───────────────────────── 이벤트 바인딩 ───────────────────────── */
function renderAllStatic() {
  $('#projName').value = P.name;
  const mc = mainCanvas(); mc.width = 720; mc.height = 1280;
  const dc = $('#designCanvas'); dc.width = 540; dc.height = 960;
  updatePlayBtn();
}
function bind() {
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-new],[data-demo],[data-home],[data-pact]');
    if (!t) return;
    if (t.matches('[data-new]')) { e.preventDefault(); startNew(); }
    else if (t.matches('[data-demo]')) { e.preventDefault(); startDemo(); }
    else if (t.matches('[data-home]')) { e.preventDefault(); if (!$('#editor').hidden) goHome(); else window.scrollTo({ top: 0, behavior: 'smooth' }); }
    else if (t.matches('[data-pact]')) projectAction(t.dataset.pact, t.dataset.id);
  });
  // 상단/하단
  $('#stepper').addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b) goStep(+b.dataset.step); });
  $('#prevStep').addEventListener('click', () => goStep(S.step - 1));
  $('#nextStep').addEventListener('click', () => { if (S.step === 5) { if (S.result) toast('이미 완성됐어요. 다시 만들려면 "다시 만들기"를 눌러 주세요.'); else startExport(); } else goStep(S.step + 1); });
  $('#projName').addEventListener('input', (e) => { P.name = e.target.value.trim() || '이름 없는 쇼츠'; changed(); });
  $('#openSettings').addEventListener('click', openSettings);

  // 1단계
  $$('#editor [data-tab]').forEach((b) => b.addEventListener('click', () => { P.source.tab = b.dataset.tab; setTab(b.dataset.tab); changed(); }));
  $('.tabs').addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const tabs = $$('#editor [data-tab]'); const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); n.click();
  });
  $('#linkUrl').addEventListener('input', (e) => { P.source.linkUrl = e.target.value; updateLinkDetect(); changed(); });
  $('#linkUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fetchLink(); } });
  $('#linkFetch').addEventListener('click', fetchLink);
  $('#linkPaste').addEventListener('paste', onPasteHtml);
  $('#linkPaste').addEventListener('input', (e) => { P.source.linkText = e.target.value; updatePasteStats(); changed(); });
  $('#linkNotice').addEventListener('click', (e) => { if (e.target.closest('#importSrcImgs')) importSourceImages(); });
  $('#scriptText').addEventListener('input', (e) => { P.source.script = e.target.value; updateScriptCount(); changed(); });
  $('#sampleScript').addEventListener('click', () => {
    if (P.source.script.trim() && !confirm('지금 대본을 예시 대본으로 바꿀까요?')) return;
    P.source.script = E.SAMPLE_SCRIPT; $('#scriptText').value = E.SAMPLE_SCRIPT; updateScriptCount(); changed();
  });
  [['shopUrl', 'url'], ['shopName', 'name'], ['shopPrice', 'price'], ['shopF1', 'f1'], ['shopF2', 'f2'], ['shopF3', 'f3']].forEach(([id, k]) => {
    $('#' + id).addEventListener('input', (e) => { P.source.shop[k] = e.target.value; changed(); });
  });
  const dz = $('#dropZone'), pi = $('#photoInput');
  dz.addEventListener('click', () => pi.click());
  dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pi.click(); } });
  pi.addEventListener('change', async () => { await importFiles(pi.files); pi.value = ''; });
  ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); dz.classList.add('over'); } }));
  ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, () => dz.classList.remove('over')));
  dz.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); importFiles(e.dataTransfer.files); } });
  $('#addSamples').addEventListener('click', addSamplePhotos);
  const pg = $('#photoGrid');
  pg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const i = +b.closest('li').dataset.i;
    if (b.dataset.act === 'left') movePhoto(i, i - 1);
    if (b.dataset.act === 'right') movePhoto(i, i + 1);
    if (b.dataset.act === 'del') {
      const [ph] = P.photos.splice(i, 1);
      delete P.faces[ph.id]; delete P.ai[ph.id];
      P.scenes.forEach((s) => { if (s.photoId === ph.id) s.photoId = null; });
      renderPhotos(); changed();
    }
  });
  pg.addEventListener('dragstart', (e) => { const li = e.target.closest('li'); if (!li) return; S.dragIdx = +li.dataset.i; li.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', li.dataset.i); });
  pg.addEventListener('dragend', () => { $$('#photoGrid li').forEach((l) => l.classList.remove('dragging', 'drop-target')); S.dragIdx = -1; });
  pg.addEventListener('dragover', (e) => { const li = e.target.closest('li'); if (S.dragIdx < 0 || !li) return; e.preventDefault(); $$('#photoGrid li').forEach((l) => l.classList.toggle('drop-target', l === li)); });
  pg.addEventListener('drop', (e) => { const li = e.target.closest('li'); if (S.dragIdx < 0 || !li) return; e.preventDefault(); movePhoto(S.dragIdx, +li.dataset.i); });

  // 2단계
  $('#lenCards').addEventListener('click', (e) => { const b = e.target.closest('[data-len]'); if (!b) return; P.plan.length = +b.dataset.len; renderStep2(); changed(); });
  $('#typeCards').addEventListener('click', (e) => { const b = e.target.closest('[data-type]'); if (!b) return; P.plan.type = b.dataset.type; renderStep2(); changed(); });
  $('#toneChips').addEventListener('click', (e) => { const b = e.target.closest('[data-tone]'); if (!b) return; P.plan.tone = b.dataset.tone; renderStep2(); changed(); });
  $('#genScript').addEventListener('click', generate);
  $('#addScene').addEventListener('click', () => { P.scenes.push({ id: uid('s'), text: '새 장면 문장을 입력하세요.', cues: null, photoId: null, transition: 'cut', dur: 0 }); changed(); renderSceneList(); const tas = $$('#sceneList textarea'); const last = tas[tas.length - 1]; if (last) { last.focus(); last.select(); } });
  const sl = $('#sceneList');
  sl.addEventListener('input', (e) => {
    const ta = e.target.closest('[data-scene-text]'); if (!ta) return;
    const i = +ta.dataset.sceneText;
    P.scenes[i].text = ta.value.replace(/\u2026/g, ' ').replace(/\n+/g, ' ');
    P.scenes[i].cues = null;
    autoGrow(ta); changed();
  });
  sl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sact]'); if (!b) return;
    const i = +b.closest('.scene').dataset.i;
    if (b.dataset.sact === 'up' && i > 0) [P.scenes[i - 1], P.scenes[i]] = [P.scenes[i], P.scenes[i - 1]];
    else if (b.dataset.sact === 'down' && i < P.scenes.length - 1) [P.scenes[i + 1], P.scenes[i]] = [P.scenes[i], P.scenes[i + 1]];
    else if (b.dataset.sact === 'del') P.scenes.splice(i, 1);
    else return;
    changed(); renderSceneList();
  });

  // 3단계
  $('#imgSrcChips').addEventListener('click', (e) => { const b = e.target.closest('[data-imgsrc]'); if (!b) return; P.design.imageSource = b.dataset.imgsrc; changed(); renderStep3(); });
  const vg = $('#voiceGrid');
  const pickVoice = (id) => { P.design.voice = id; $$('#voiceGrid [data-voice]').forEach((v) => v.setAttribute('aria-checked', v.dataset.voice === id)); changed(); };
  vg.addEventListener('click', (e) => { const pv = e.target.closest('[data-pv]'); if (pv) { previewVoice(pv.dataset.pv, pv); return; } const v = e.target.closest('[data-voice]'); if (v) pickVoice(v.dataset.voice); });
  vg.addEventListener('keydown', (e) => { const v = e.target.closest('[data-voice]'); if (v && e.target === v && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pickVoice(v.dataset.voice); } });
  const pickLayout = (id) => { P.design.layout = id; changed(); $$('[data-layout]').forEach((b) => b.setAttribute('aria-checked', b.dataset.layout === id)); syncTitleColors(); };
  $('#layoutGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-layout]'); if (b) pickLayout(b.dataset.layout); });
  $('#layoutChips').addEventListener('click', (e) => { const b = e.target.closest('[data-layout]'); if (b) pickLayout(b.dataset.layout); });
  $('#presetGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-preset]'); if (!b) return; P.design.preset = b.dataset.preset; $$('#presetGrid [data-preset]').forEach((x) => x.setAttribute('aria-checked', x === b)); changed(); });
  const pickFont = async (id) => {
    P.design.font = id; changed();
    $$('#fontGrid [data-font]').forEach((x) => x.setAttribute('aria-checked', x.dataset.font === id));
    await withTimeout(E.ensureFonts(allText(), [id]), 4000);
    presetDone = ''; S.dirty = true; scheduleThumbs(true);
  };
  $('#fontGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-font]'); if (b) pickFont(b.dataset.font); });
  const titleInput = (k, other) => (e) => { P.design[k] = e.target.value.replace(/\u2026/g, ''); P.design.titleAuto = false; $(other).value = P.design[k]; changed(); E.ensureFonts(P.design[k], [P.design.font]).then(() => { S.dirty = true; }); };
  $('#title1').addEventListener('input', titleInput('title1', '#title1e'));
  $('#title2').addEventListener('input', titleInput('title2', '#title2e'));
  $('#title1e').addEventListener('input', titleInput('title1', '#title1'));
  $('#title2e').addEventListener('input', titleInput('title2', '#title2'));
  $('#introToggle').addEventListener('change', (e) => { P.design.intro = e.target.checked; changed(); });
  $('#wmToggle').addEventListener('change', (e) => { P.design.watermark = e.target.checked; changed(); });

  // 4단계
  $('#playBtn').addEventListener('click', play);
  $('#tc1').addEventListener('input', (e) => { P.design.titleColor1 = e.target.value; changed(); });
  $('#tc2').addEventListener('input', (e) => { P.design.titleColor2 = e.target.value; presetDone = ''; changed(); });
  $('#tcReset').addEventListener('click', () => { P.design.titleColor1 = null; P.design.titleColor2 = null; syncTitleColors(); changed(); });
  $('#presetSel').addEventListener('change', (e) => { P.design.preset = e.target.value; changed(); });
  $('#fontSel').addEventListener('change', (e) => pickFont(e.target.value));
  $('#subSize').addEventListener('input', (e) => { P.design.subSize = +e.target.value; $('#subSizeV').textContent = `${e.target.value}px`; changed(); });
  $('#subPos').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; P.design.subPos = b.dataset.v; P.design.subOffsetY = 0; setSeg('#subPos', b.dataset.v); changed(); });
  $('#subBg').addEventListener('change', (e) => { P.design.subBg = e.target.checked; changed(); });
  $('#subOffReset').addEventListener('click', () => { P.design.subOffsetY = 0; changed(); });
  const tlBox = $('#timeline');
  let tlDown = false;
  tlBox.addEventListener('pointerdown', (e) => { tlDown = true; seekFromTimeline(e); });
  tlBox.addEventListener('pointermove', (e) => { if (tlDown && e.pointerType === 'mouse') seekFromTimeline(e); });
  window.addEventListener('pointerup', () => { tlDown = false; });
  window.addEventListener('resize', () => { S.tlSig = ''; if (S.step === 4) renderTimeline(); S.dirty = true; });
  // 자막 드래그 미세조정
  const mc = mainCanvas();
  let drag = null;
  mc.addEventListener('pointerdown', (e) => {
    const r = mc.getBoundingClientRect();
    const y = (e.clientY - r.top) / r.height * E.H;
    const base = P.design.subPos === 'top' ? 760 : P.design.subPos === 'middle' ? 1180 : E.SUB_BOTTOM;
    const bottom = base + (P.design.subOffsetY || 0);
    if (y > bottom - 240 && y < bottom + 80) {
      drag = { y0: e.clientY, off0: P.design.subOffsetY || 0, k: E.H / r.height, moved: false };
      mc.setPointerCapture(e.pointerId);
      $('#canvasWrap').classList.add('dragging');
    } else drag = { tap: true };
  });
  mc.addEventListener('pointermove', (e) => {
    if (!drag || drag.tap) return;
    const dy = (e.clientY - drag.y0) * drag.k;
    if (Math.abs(dy) > 4) drag.moved = true;
    P.design.subOffsetY = Math.round(clamp(drag.off0 + dy, -360, 140));
    S.dirty = true;
  });
  mc.addEventListener('pointerup', () => {
    if (drag && !drag.tap && drag.moved) { changed(); toast(`자막 위치 ${P.design.subOffsetY > 0 ? '+' : ''}${P.design.subOffsetY}px 조정`); }
    else if (drag) play();
    drag = null; $('#canvasWrap').classList.remove('dragging');
  });
  // 장면 속성
  $('#scenePhotos').addEventListener('click', (e) => {
    const b = e.target.closest('[data-photo]'); const ts = curScene(); if (!b || !ts || ts.extra) return;
    P.scenes[ts.i].photoId = b.dataset.photo; changed();
    $$('#scenePhotos [data-photo]').forEach((x) => x.setAttribute('aria-checked', x === b));
    S.tlSig = ''; setTimeout(renderFaceEditor, 80);
  });
  $('#sceneUpload').addEventListener('change', async (e) => {
    const ts = curScene(); if (!ts || ts.extra) return;
    const added = await importFiles(e.target.files); e.target.value = '';
    if (added[0]) { P.scenes[ts.i].photoId = added[0].id; changed(); setTimeout(renderSceneProp, 120); }
  });
  $('#sceneTrans').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); const ts = curScene(); if (!b || !ts || ts.extra) return; P.scenes[ts.i].transition = b.dataset.v; setSeg('#sceneTrans', b.dataset.v); changed(); });
  $('#sceneDur').addEventListener('input', (e) => { const ts = curScene(); if (!ts || ts.extra) return; const v = +e.target.value; P.scenes[ts.i].dur = v < 0.8 ? 0 : v; changed(); });
  $('#sceneText').addEventListener('input', (e) => { const ts = curScene(); if (!ts || ts.extra) return; P.scenes[ts.i].text = e.target.value.replace(/\u2026/g, ' ').replace(/\n+/g, ' '); P.scenes[ts.i].cues = null; changed(); clearTimeout(S.cueT); S.cueT = setTimeout(renderCueList, 300); });
  $('#cueList').addEventListener('input', (e) => {
    const inp = e.target.closest('[data-cue]'); const ts = curScene(); if (!inp || !ts || ts.extra) return;
    const sc = P.scenes[ts.i]; const cues = effCues(sc); cues[+inp.dataset.cue] = inp.value.replace(/\u2026/g, ''); sc.cues = cues; changed();
    const len = inp.nextElementSibling; if (len) { len.textContent = `${inp.value.length}자 · ${E.cueDur(inp.value).toFixed(1)}초 · 수동`; len.classList.toggle('bad', inp.value.replace(/\s/g, '').length > E.CUE_MAX); }
  });
  $('#cueList').addEventListener('click', (e) => { const b = e.target.closest('[data-cact]'); if (b) cueAction(b.dataset.cact, +(b.dataset.j || 0)); });
  $('#cueSplitAuto').addEventListener('click', () => cueAction('auto'));
  $('#cueReset').addEventListener('click', () => { const ts = curScene(); if (!ts || ts.extra) return; P.scenes[ts.i].cues = null; changed(); renderCueList(); });
  // 얼굴
  $('#faceMode').addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    P.face.mode = b.dataset.v; setSeg('#faceMode', b.dataset.v); changed();
    if (b.dataset.v !== 'none' && 'FaceDetector' in window) getPool(P).forEach((ph) => { if (!(P.faces[ph.id] || []).length) autoDetect(ph, true); });
  });
  const fc = $('#faceCanvas');
  fc.addEventListener('pointerdown', (e) => { const p = facePoint(e); if (!p) return; faceDraw = { a: p, rect: { x: p.x, y: p.y, w: 0, h: 0 } }; fc.setPointerCapture(e.pointerId); });
  fc.addEventListener('pointermove', (e) => { if (!faceDraw) return; const p = facePoint(e); const a = faceDraw.a; faceDraw.rect = { x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) }; renderFaceEditor(); });
  fc.addEventListener('pointerup', () => {
    if (!faceDraw) return; const r = faceDraw.rect; faceDraw = null;
    const ph = facePhoto();
    if (ph && r.w > 0.02 && r.h > 0.02) {
      (P.faces[ph.id] ||= []).push(r);
      if (P.face.mode === 'none') { P.face.mode = 'sticker'; setSeg('#faceMode', 'sticker'); toast('얼굴 보호를 "스티커"로 켰어요. 방식은 위에서 바꿀 수 있어요.'); }
      changed();
    }
    renderFaceEditor();
  });
  $('#faceAuto').addEventListener('click', () => { const ph = facePhoto(); if (ph) autoDetect(ph); });
  $('#faceClear').addEventListener('click', () => { const ph = facePhoto(); if (!ph) return; delete P.faces[ph.id]; delete P.ai[ph.id]; changed(); renderFaceEditor(); });
  $('#faceAi').addEventListener('click', runFaceAi);
  // BGM
  const bl = $('#bgmList');
  const pickBgm = (id) => { P.bgm.id = id; $$('#bgmList [data-bgm]').forEach((x) => x.setAttribute('aria-checked', x.dataset.bgm === id)); changed(); M.getBgmBuffer(id).catch(() => null); };
  bl.addEventListener('click', (e) => { const pv = e.target.closest('[data-bgmpv]'); if (pv) { previewBgm(pv.dataset.bgmpv); return; } const b = e.target.closest('[data-bgm]'); if (b) pickBgm(b.dataset.bgm); });
  bl.addEventListener('keydown', (e) => { const b = e.target.closest('[data-bgm]'); if (b && e.target === b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pickBgm(b.dataset.bgm); } });
  $('#bgmFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const buf = await engine.decode(await f.arrayBuffer());
      S.customBgm = { name: f.name.replace(/\.[^.]+$/, ''), buffer: buf };
      P.bgm.id = 'custom'; renderBgmList(); changed();
      $('#bgmCustomName').textContent = `업로드됨: ${f.name} (새로고침하면 다시 올려야 해요)`;
      toast('내 음악을 적용했어요.', 'ok');
    } catch (err) { toast('이 오디오 파일을 읽지 못했어요. MP3/M4A/WAV를 사용해 주세요.', 'err'); }
  });
  $('#bgmDb').addEventListener('input', (e) => { P.bgm.db = +e.target.value; $('#bgmDbV').textContent = `${P.bgm.db} dB`; changed(); });
  $('#bgmFade').addEventListener('change', (e) => { P.bgm.fade = e.target.checked; changed(); });
  // 목소리
  $('#voiceSel').addEventListener('change', (e) => { P.design.voice = e.target.value; changed(); updateVoiceStatus(); });
  $('#voiceGen').addEventListener('click', generateVoice);
  $('#voicePlay').addEventListener('click', playVoiceOnly);
  $('#voiceDb').addEventListener('input', (e) => { P.voice.db = +e.target.value; $('#voiceDbV').textContent = `${P.voice.db > 0 ? '+' : ''}${P.voice.db} dB`; changed(); });

  // 5단계
  $('#exportBtn').addEventListener('click', startExport);
  $('#exportCancel').addEventListener('click', () => { S.cancelExport = true; });
  $('#exportAgain').addEventListener('click', resetExport);
  $('#ogDownload').addEventListener('click', () => {
    renderOGCard();
    $('#ogCanvas').toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `쇼츠픽Pro_썸네일_${fileStamp()}.png`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
  });
  $('#copyScript').addEventListener('click', copyScript);

  // 설정
  $('#apiKeySave').addEventListener('click', () => {
    root.apiKey = $('#apiKey').value.trim();
    root.settings.voiceStyle = $('#voiceStyle').value.trim() || '밝고 편안하게';
    root.settings.voiceSpeed = +$('#voiceSpeed').value || 1;
    saveRoot(); closeSettings(); pvCache.clear();
    toast(root.apiKey ? 'API 키를 이 브라우저에 저장했어요.' : '설정을 저장했어요.', 'ok');
    if (P && !$('#editor').hidden) { goStep(S.step, true); invalidate(); }
  });
  $('#apiKeyDel').addEventListener('click', () => { root.apiKey = ''; $('#apiKey').value = ''; saveRoot(); pvCache.clear(); toast('API 키를 삭제했어요.'); if (P && !$('#editor').hidden) { goStep(S.step, true); invalidate(); } });
  $('#voiceSpeed').addEventListener('input', (e) => { $('#voiceSpeedV').textContent = `${(+e.target.value).toFixed(2)}×`; });

  // 단축키: 스페이스 재생/정지
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' && e.key !== ' ') return;
    if ($('#editor').hidden || S.step !== 4) return;
    const t = e.target;
    if (t.closest && t.closest('input, textarea, select, [contenteditable="true"], dialog[open]')) return;
    if (t.closest && t.closest('[role="radio"], #props button')) return;
    e.preventDefault();
    play();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.playing && !S.exporting) pause(); });
  window.addEventListener('pagehide', () => { if (P) saveNow(); });
}

/* ───────────────────────── 시작 ───────────────────────── */
async function boot() {
  root = loadRoot();
  bind();
  renderProjects();
  try { initAds(); } catch (e) { /* 광고 실패는 무시 */ }
  fontsReady = withTimeout(E.ensureFonts(E.SAMPLE_SCRIPT + E.SAMPLE_TITLE.join(' ') + '핵심만 쏙쏙 골라봤어요 CARD SAMPLE 끝까지 보면 이득 실화 썰 하이라이트 정리'), 3500);
  await fontsReady;
  startHero();
  requestAnimationFrame(loop);
  if (root.lastView === 'editor' && root.currentId && localStorage.getItem(PKEY(root.currentId))) await openProject(root.currentId, true);
  if (/[?&]selftest/.test(location.search)) selfTest();
}

/* 자체 점검: ?selftest 로 열면 콘솔에 결과 출력 */
async function selfTest() {
  const log = (...a) => console.log('[SELFTEST]', ...a);
  await startDemo();
  const T = tl();
  const cues = T.scenes.flatMap((s) => s.cues.map((c) => c.text));
  const bad = cues.filter((c) => c.length > E.CUE_MAX && c.includes(' '));
  log('scenes', T.scenes.length, 'total', T.total.toFixed(1), 'cues', cues.length);
  log('cue lengths', cues.map((c) => c.length).join(','));
  log('over15 multiword', bad.length, 'ellipsis', cues.some((c) => /…|\.\.\./.test(c)), 'title', P.design.title1, '/', P.design.title2);
  log('scene texts', P.scenes.map((s) => s.text).join(' | '));
  log('mime', M.pickMime());
  const t0 = performance.now();
  const b = await M.getBgmBuffer('lofi'); log('bgm lofi', b.duration.toFixed(2), 's', Math.round(performance.now() - t0), 'ms');
  for (let s = 1; s <= 5; s++) goStep(s);
  log('steps ok, saved', !!localStorage.getItem(PKEY(P.id)));
}

boot();
