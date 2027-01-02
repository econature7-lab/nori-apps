// 쇼츠픽 Pro — 앱 컨트롤러 (4단계: 1 소스 → 2 디자인 → 3 편집 → 4 내보내기)
import * as E from './engine.js?v=20270102a';
import * as M from './media.js?v=20270102a';
import * as L from './link.js?v=20270102a';
import * as F from './face.js?v=20270102a';
import * as C from './classic.js?v=20270102a';
import { initAds, refreshAds } from './ads.js?v=20270102a';

/* ───────────────────────── 유틸 ───────────────────────── */
const KEY = 'shortspick_pro_v1';
const PKEY = (id) => `${KEY}:project:${id}`;
const MAX_PHOTOS = 50;
const MAX_LINKS = 3;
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
  const settings = { voiceSpeed: 1, ...(r.settings || {}) };
  delete settings.voiceStyle; // 말하기 스타일 입력칸은 없앴다(대본 분위기에 맞춰 자동) — 예전 저장값은 지운다
  return {
    v: 1,
    projects: Array.isArray(r.projects) ? r.projects : [],
    currentId: r.currentId || null,
    lastView: r.lastView || 'landing',
    settings,
    apiKey: r.apiKey || '',
  };
}
function trySet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }

/* ───────────────────────── 사진 저장소 (IndexedDB) ─────────────────────────
   localStorage는 5MB가 한도라 사진 30~50장(장당 100~200KB)이 들어가지 않는다.
   링크에서 50장을 받아 몇 장 지우고 쓰는 흐름이 기본이라, 글 구조(대본·설정)는 localStorage에,
   사진 원본은 용량이 넉넉한 IndexedDB에 나눠 저장한다. */
const PHOTO_DB = 'shortspick_pro_photos';
let idbPromise = null;
function idbOpen() {
  if (!('indexedDB' in window)) return Promise.resolve(null);
  if (!idbPromise) {
    idbPromise = new Promise((res) => {
      try {
        const req = indexedDB.open(PHOTO_DB, 1);
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('photos')) req.result.createObjectStore('photos'); };
        req.onsuccess = () => res(req.result);
        req.onerror = () => res(null);
        req.onblocked = () => res(null);
      } catch (e) { res(null); }
    });
  }
  return idbPromise;
}
async function idbDo(mode, fn) {
  const db = await idbOpen();
  if (!db) return null;
  return new Promise((res) => {
    try {
      const tx = db.transaction('photos', mode);
      const req = fn(tx.objectStore('photos'));
      let out;
      if (req) req.onsuccess = () => { out = req.result; };
      tx.oncomplete = () => res(out === undefined ? true : out);
      tx.onerror = () => res(null);
      tx.onabort = () => res(null);
    } catch (e) { res(null); }
  });
}
const idbPutPhotos = (id, photos) => idbDo('readwrite', (s) => s.put(photos, id));
const idbGetPhotos = (id) => idbDo('readonly', (s) => (id ? s.get(id) : null));
const idbDelPhotos = (id) => idbDo('readwrite', (s) => s.delete(id));

/* 마지막으로 만든 영상(Blob) 보관 — 아이폰 사파리가 메모리 부족으로 페이지를 새로고침해도
   완성 카드와 저장 버튼이 다시 나타나게 한다. */
const RESULT_DB = 'shortspick_pro_results';
let resultDbP = null;
function resultOpen() {
  if (!('indexedDB' in window)) return Promise.resolve(null);
  if (!resultDbP) {
    resultDbP = new Promise((res) => {
      try {
        const req = indexedDB.open(RESULT_DB, 1);
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('results')) req.result.createObjectStore('results'); };
        req.onsuccess = () => res(req.result);
        req.onerror = () => res(null);
        req.onblocked = () => res(null);
      } catch (e) { res(null); }
    });
  }
  return resultDbP;
}
async function resultDo(mode, fn) {
  const db = await resultOpen();
  if (!db) return null;
  return new Promise((res) => {
    try {
      const tx = db.transaction('results', mode);
      const req = fn(tx.objectStore('results'));
      let out;
      if (req) req.onsuccess = () => { out = req.result; };
      tx.oncomplete = () => res(out === undefined ? true : out);
      tx.onerror = () => res(null);
      tx.onabort = () => res(null);
    } catch (e) { res(null); }
  });
}
const resultPut = (id, data) => resultDo('readwrite', (s) => s.put(data, id));
const resultGet = (id) => resultDo('readonly', (s) => (id ? s.get(id) : null));
const resultDel = (id) => resultDo('readwrite', (s) => (id ? s.delete(id) : null));

/* 미리듣기 오디오 캐시 (IndexedDB) — 성우·톤이 같은 미리듣기는 다시 Gemini를 부르지 않고 바로 재생한다.
   AudioBuffer는 그대로 저장할 수 없어서 받은 원본 PCM 바이트를 넣어 두고 꺼낼 때 다시 푼다. */
const CLIP_DB = 'shortspick_pro_clips';
const CLIP_MAX = 12;
let clipDbP = null;
function clipOpen() {
  if (!('indexedDB' in window)) return Promise.resolve(null);
  if (!clipDbP) {
    clipDbP = new Promise((res) => {
      try {
        const req = indexedDB.open(CLIP_DB, 1);
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('clips')) req.result.createObjectStore('clips'); };
        req.onsuccess = () => res(req.result);
        req.onerror = () => res(null);
        req.onblocked = () => res(null);
      } catch (e) { res(null); }
    });
  }
  return clipDbP;
}
async function clipDo(mode, fn) {
  const db = await clipOpen();
  if (!db) return null;
  return new Promise((res) => {
    try {
      const tx = db.transaction('clips', mode);
      const req = fn(tx.objectStore('clips'));
      let out;
      if (req) req.onsuccess = () => { out = req.result; };
      tx.oncomplete = () => res(out === undefined ? true : out);
      tx.onerror = () => res(null);
      tx.onabort = () => res(null);
    } catch (e) { res(null); }
  });
}
async function clipGet(key) {
  const rec = await clipDo('readonly', (s) => s.get(`${key}`));
  if (!rec || !rec.bytes) return null;
  try { return M.pcmToBuffer(new Uint8Array(rec.bytes), rec.mime || ''); } catch (e) { return null; }
}
function clipPut(key, buf) {
  const src = buf && buf.__src;
  if (!src || !src.bytes) return;
  clipDo('readwrite', (s) => s.put({ bytes: src.bytes, mime: src.mime || '', at: Date.now() }, `${key}`)).then(clipTrim);
}
/** 오래된 미리듣기부터 지워 12개만 남긴다(저장공간·한도 관리) */
async function clipTrim() {
  const db = await clipOpen();
  if (!db) return;
  try {
    const tx = db.transaction('clips', 'readwrite');
    const store = tx.objectStore('clips');
    const items = [];
    store.openCursor().onsuccess = (ev) => {
      const cur = ev.target.result;
      if (cur) { items.push({ key: cur.key, at: (cur.value && cur.value.at) || 0 }); cur.continue(); return; }
      if (items.length <= CLIP_MAX) return;
      items.sort((a, b) => a.at - b.at).slice(0, items.length - CLIP_MAX).forEach((it) => { try { store.delete(it.key); } catch (e) { /* noop */ } });
    };
  } catch (e) { /* noop */ }
}
function saveRoot() { if (!trySet(KEY, JSON.stringify(root))) toast('브라우저 저장 공간이 가득 찼어요. 오래된 프로젝트를 삭제해 주세요.', 'err'); }

const SET1 = E.DESIGN_SETS[0];
const DEFAULT_DESIGN = {
  set: SET1.id, imageSource: 'auto', voice: 'Kore', layout: SET1.layout, preset: SET1.preset, font: SET1.font,
  title1: '', title2: '', titleColor1: null, titleColor2: null, titleAuto: true,
  intro: true, watermark: false, watermarkText: '', subSize: 62, subPos: 'bottom', subBg: false, subOffsetY: 0,
};
/* 2027-01-02 통합: 1단계 두 번째 갈래 — 사진만 · 키워드 한 줄 · 쇼핑 후기 · 가족 사진
   (쇼츠픽 /shorts/ 에서 옮겨 온 소스. 대본 문장표는 classic.js 에 있다) */
function newClassic() {
  return {
    style: 'summary', title: '', keyword: '', last: 'photo',
    shop: { name: '', price: '', deal: '', points: '', review: '', brand: '', topOn: true, bottomOn: true },
    family: { title: '', place: '', date: '', note: '' },
  };
}
const CLASSIC_MODES = ['photo', 'keyword', 'shop', 'family'];
const SRC_MODES = ['link', ...CLASSIC_MODES];
function newProject(name) {
  const now = Date.now();
  return {
    id: uid('p'), name: name || `새 쇼츠 · ${fmtDate(new Date())}`, createdAt: now, updatedAt: now, step: 1,
    source: { mode: 'link', linkUrl: '', linkUrls: [''], linkText: '', script: '', fetchedUrl: '', fetchedSig: '' },
    classic: newClassic(),
    photos: [], faces: {}, faceScenes: {}, faceVer: 4, ai: {},
    plan: { length: 30, type: 'auto', tone: 'auto' },
    scenes: [], scriptSig: '',
    design: { ...DEFAULT_DESIGN },
    face: { mode: 'none', sticker: 'smile', mask: 'venetian' },
    bgm: { id: 'brightPiano', db: -13, fade: true },
    voice: { db: 0 },
    speech: { tone: '' }, // 글 분위기에 맞춰 자동으로 정해지는 말하기 톤
  };
}
function normalizeProject(p) {
  const d = newProject();
  const out = { ...d, ...p };
  out.source = { ...d.source, ...(p.source || {}) };
  // 링크는 최대 3개 — 예전 프로젝트는 linkUrl 한 개만 있다 — 빈 배열/빈 칸이면 그 주소를 첫 칸으로 옮긴다
  if (!Array.isArray(out.source.linkUrls) || (out.source.linkUrls.length === 1 && !String(out.source.linkUrls[0] || '').trim() && out.source.linkUrl)) {
    out.source.linkUrls = [out.source.linkUrl || ''];
  }
  out.source.linkUrls = out.source.linkUrls.slice(0, MAX_LINKS).map((u) => String(u || ''));
  if (!out.source.linkUrls.length) out.source.linkUrls = [''];
  out.source.mode = SRC_MODES.includes(p.source && p.source.mode) ? p.source.mode : 'link';
  // 클래식 모드 입력값(사진·키워드·쇼핑·가족) — 예전 프로젝트에는 없으니 기본값으로 채운다
  const pc = (p && p.classic) || {};
  const dc = newClassic();
  out.classic = { ...dc, ...pc, shop: { ...dc.shop, ...(pc.shop || {}) }, family: { ...dc.family, ...(pc.family || {}) } };
  if (!['summary', 'hook', 'detail'].includes(out.classic.style)) out.classic.style = 'summary';
  if (!CLASSIC_MODES.includes(out.classic.last)) out.classic.last = 'photo';
  out.plan = { ...d.plan, ...(p.plan || {}) };
  out.design = { ...d.design, ...(p.design || {}) };
  out.face = { ...d.face, ...(p.face || {}) };
  if (!E.FACE_STICKERS.some((s) => s.id === out.face.sticker)) out.face.sticker = 'smile';
  if (!E.MASK_STICKERS.some((s) => s.id === out.face.mask)) out.face.mask = 'venetian';
  if (!['none', 'sticker', 'mask', 'blur'].includes(out.face.mode)) out.face.mode = out.face.mode && out.face.mode !== 'none' ? 'sticker' : 'none';
  out.bgm = { ...d.bgm, ...(p.bgm || {}) };
  out.voice = { ...d.voice, ...(p.voice || {}) };
  out.speech = { ...d.speech, ...(p.speech || {}) };
  out.faces = p.faces || {};
  // 장면별 따로 가리기(3단계) — 예전 프로젝트에는 없으니 빈 객체로 시작
  out.faceScenes = {};
  const rawFS = (p && p.faceScenes) || {};
  Object.keys(rawFS).forEach((k) => {
    const v = rawFS[k];
    if (!v || typeof v !== 'object') return;
    const m = ['inherit', 'none', 'mask', 'sticker', 'blur'].includes(v.mode) ? v.mode : 'inherit';
    if (m === 'inherit') return;
    out.faceScenes[k] = {
      mode: m,
      mask: E.MASK_STICKERS.some((s) => s.id === v.mask) ? v.mask : out.face.mask,
      sticker: E.FACE_STICKERS.some((s) => s.id === v.sticker) ? v.sticker : out.face.sticker,
      dx: clamp(Number(v.dx) || 0, -0.6, 0.6), dy: clamp(Number(v.dy) || 0, -0.6, 0.6),
      scale: clamp(Number(v.scale) || 1, 0.5, 1.8),
    };
  });
  // 예전 프로젝트의 faces 캐시에는 눈 좌표(eyes)가 없다 — faceVer 를 낮게 두어 다음 감지 때 다시 찾아 eyes 를 채운다
  out.faceVer = typeof p.faceVer === 'number' ? p.faceVer : 1;
  out.ai = p.ai || {};
  out.photos = (p.photos || []).filter((ph) => ph && ph.id && (ph.origin === 'sample' || ph.src));
  out.scenes = (p.scenes || []).map((s) => ({ id: s.id || uid('s'), text: String(s.text || ''), cues: Array.isArray(s.cues) ? s.cues : null, photoId: s.photoId || null, transition: 'cut', dur: 0 }));
  if (![30, 60].includes(+out.plan.length)) out.plan.length = 30;
  if (out.bgm.id === 'custom') out.bgm.id = 'brightPiano';
  // 예전 기본값(-18dB)은 목소리와 함께일 때 너무 작아서 안 들렸다 — 새 기본값(-13dB)으로 맞춘다
  if (+out.bgm.db === -18) out.bgm.db = -13;
  if (!E.DESIGN_SETS.some((x) => x.id === out.design.set)) out.design.set = SET1.id;
  return out;
}

/* ───────────────────────── 상태 ───────────────────────── */
let P = null;
const engine = new M.AudioEngine();
const S = {
  step: 1, time: 0, playing: false, session: null, sel: 0, tl: null, pool: null,
  voice: { sig: '', raws: null, stretch: null }, voiceWait: null, customBgm: null, dirty: true, exporting: false, cancelExport: false,
  result: null, pps: 30, tlSig: '', preview: null, dragIdx: -1, quotaWarned: false, busy: false, fe: null,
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
    const img = sampleCanvas(i);
    c.getContext('2d').drawImage(img, 0, 0, 150, 200);
    sampleThumbs[i] = c.toDataURL('image/jpeg', 0.75);
  }
  return sampleThumbs[i];
}
E.onSampleLoad((i) => { sampleThumbs[i] = ''; if (stepIs(1)) renderPhotos(); scheduleThumbs(); S.dirty = true; });

/* 사진 원본은 브라우저가 미리 풀어 두는데(1280px 1장 ≈ 5MB), 49장을 한꺼번에 풀면 아이폰 메모리가 버티지 못한다.
   그래서 화면에 그릴 때 쓰는 비트맵은 최근 12장만 들고 있고, 넘치면 close()로 즉시 돌려준다. */
const imgCache = new Map();
let IMG_CACHE_MAX = 12;   // 녹화 중에는 4로 낮춰 메모리를 아낀다
function imgEvict(keepKey) {
  while (imgCache.size > IMG_CACHE_MAX) {
    let oldKey = null, oldT = Infinity;
    for (const [k, v] of imgCache) { if (k === keepKey) continue; if (v.t < oldT) { oldT = v.t; oldKey = k; } }
    if (oldKey == null) break;
    const v = imgCache.get(oldKey);
    if (v && v.bmp && v.bmp.close) { try { v.bmp.close(); } catch (e) { /* noop */ } }
    imgCache.delete(oldKey);
  }
}
function cachedImg(key, src) {
  const t = performance.now();
  let c = imgCache.get(key);
  if (c && c.src === src) { c.t = t; return c.bmp; }
  c = { src, bmp: null, t };
  c.ready = new Promise((res) => { c.resolve = res; });
  imgCache.set(key, c);
  imgEvict(key);
  const settle = (bmp) => {
    if (c.done) return;
    c.done = true; clearTimeout(c.failTo);
    if (imgCache.get(key) !== c) {
      if (bmp && bmp.close) { try { bmp.close(); } catch (e) { /* noop */ } }
      if (c.resolve) { c.resolve(null); c.resolve = null; }
      return;
    }
    c.bmp = bmp; c.t = performance.now();
    if (c.resolve) { c.resolve(bmp); c.resolve = null; }
    S.dirty = true; scheduleThumbs();
  };
  // 2차 경로: 평범한 <img>로 읽는다 — 아이폰 사파리에서 createImageBitmap이 실패해도 사진이 뜨고, 감지도 멈추지 않는다
  const viaImage = () => {
    try {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => settle(im);
      im.onerror = () => settle(null);
      im.src = src;
    } catch (e) { settle(null); }
  };
  if (window.createImageBitmap && /^data:/.test(src)) {
    try {
      fetch(src).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((bmp) => settle(bmp)).catch(() => { if (!c.done) viaImage(); });
    } catch (e) { viaImage(); }
  } else viaImage();
  // 어떤 이유로든 약속이 영영 안 끝나는 일을 막는다 (호출한 쪽 await가 멈추지 않게)
  c.failTo = setTimeout(() => { if (!c.done) { c.done = true; if (c.resolve) { c.resolve(null); c.resolve = null; } } }, 12000);
  return null;
}
const photoImg = (ph) => (ph.origin === 'sample' ? sampleCanvas(ph.sample) : cachedImg(ph.id, ph.src));
/** 사진이 풀릴 때까지 기다리는 약속 — 녹화 시작 전에 첫 프레임 사진을 보장한다 */
function photoReady(ph) {
  if (!ph) return Promise.resolve(null);
  if (ph.origin === 'sample') return Promise.resolve(sampleCanvas(ph.sample) || null);
  const img = cachedImg(ph.id, ph.src);
  if (img) return Promise.resolve(img);
  const c = imgCache.get(ph.id);
  return c && c.ready ? c.ready : Promise.resolve(null);
}
const thumbSrc = (ph) => (!ph ? '' : ph.origin === 'sample' ? sampleThumb(ph.sample) : (ph.thumb || ph.src));
function findPhoto(Pr, id) { return Pr.photos.find((p) => p.id === id) || SAMPLE_PHOTOS.find((p) => p.id === id) || null; }
const A = {
  faceMode: 'none',
  faceSticker: 'smile',
  last: null,
  get(id) {
    const ph = findPhoto(P, id);
    if (!ph) return null;
    const img = photoImg(ph);
    if (img) { A.last = { id, img }; return { img, faces: (P.faces && P.faces[id]) || [], ai: false }; }
    // 아직 디코딩 중이면 직전 사진을 그대로 깐다 — 녹화 중 검은/빈 배경 프레임을 막는다
    const l = A.last;
    if (l) {
      const lp = findPhoto(P, l.id);
      const e = imgCache.get(l.id);
      const alive = lp && lp.origin === 'sample' ? true : !!(e && e.bmp === l.img);
      if (alive) return { img: l.img, faces: (P.faces && P.faces[l.id]) || [], ai: false };
    }
    return { img: null, faces: (P.faces && P.faces[id]) || [], ai: false };
  },
};
function getPool(Pr) {
  const src = Pr.design.imageSource;
  const mine = Pr.photos.filter((p) => p.origin !== 'source');
  const orig = Pr.photos.filter((p) => p.origin === 'source');
  let list = src === 'original' ? orig : src === 'sample' ? SAMPLE_PHOTOS : mine;
  let fallback = false;
  if (!list.length) { list = SAMPLE_PHOTOS; fallback = src !== 'sample'; }
  list = list.slice();
  list.all = Pr.photos.length ? Pr.photos.slice() : SAMPLE_PHOTOS.slice();
  list.fallback = fallback;
  return list;
}
function resolveImageSource(Pr) {
  const own = Pr.photos.filter((p) => p.origin !== 'source').length;
  const orig = Pr.photos.filter((p) => p.origin === 'source').length;
  Pr.design.imageSource = own ? 'mine' : orig ? 'original' : 'sample';
}
function loadImage(src, cors) {
  return new Promise((res, rej) => {
    const im = new Image();
    if (cors) im.crossOrigin = 'anonymous';
    const to = setTimeout(() => rej(new Error('timeout')), 15000);
    im.onload = () => { clearTimeout(to); res(im); };
    im.onerror = () => { clearTimeout(to); rej(new Error('load')); };
    im.src = src;
  });
}
function imageToDataURL(img, max = 1080, q = 0.8) {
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
/** 사진 1장 저장용: 긴 변 1080px 본 이미지 + 목록용 160px 썸네일 (메모리·저장공간 절약) */
function photoFromImg(img, origin) {
  return { id: uid('ph'), origin, src: imageToDataURL(img, 1080, 0.8), thumb: imageToDataURL(img, 160, 0.72) };
}
async function fileToPhoto(file, origin = 'mine') {
  const url = URL.createObjectURL(file);
  try { return photoFromImg(await loadImage(url), origin); } finally { URL.revokeObjectURL(url); }
}

/* ───────────────────────── 타임라인 / 음성 ───────────────────────── */
const toneText = () => [P.design.title1, P.design.title2, ...P.scenes.map((s) => s.text)].filter(Boolean).join(' ');
/** 말하기 톤 id — 대본을 만들 때 정해 두고, 비어 있으면 지금 대본 분위기로 계산한다 (API 호출 없음) */
function toneId() {
  if (!P.speech.tone) P.speech.tone = E.analyzeTone(toneText(), P.plan);
  return P.speech.tone;
}
const toneLabel = () => E.speechTone(toneId()).label;
/* 목소리는 (목소리·톤·대본)이 같으면 다시 만들지 않고, 속도만 바꿔 다시 늘렸다 줄인다.
   속도를 바꿀 때마다 Gemini를 다시 부르면 무료 한도를 낭비하므로 원본(raw)을 들고 있는다. */
const speedNow = () => { const v = +root.settings.voiceSpeed; return M.VOICE_SPEEDS.includes(v) ? v : 1; };
/** 화면 표기용 속도 — 1.0x · 1.2x · 1.75x · 2.0x 처럼 항상 소수 한 자리는 보여 준다 */
const speedText = (v = speedNow()) => `${Number.isInteger(+v) ? (+v).toFixed(1) : +v}x`;
function voiceSig() {
  return [P.design.voice, toneId(), ...P.scenes.map((s) => s.text)].join('\u0001');
}
const voiceFresh = () => !!(S.voice.raws && S.voice.sig === voiceSig() && P.design.voice !== 'none');
/** 지금 속도에 맞춰 늘렸다 줄인 목소리 버퍼 (없으면 null) */
function voiceBuffers() {
  if (!voiceFresh()) return null;
  const sp = speedNow();
  if (S.voice.stretch && S.voice.stretch.speed === sp) return S.voice.stretch.buffers;
  const buffers = S.voice.raws.map((b) => (b ? M.timeStretch(b, sp) : null));
  S.voice.stretch = { speed: sp, buffers };
  return buffers;
}
function tl() {
  if (!S.tl) {
    S.pool = getPool(P);
    const vb = voiceBuffers();
    S.tl = E.buildTimeline(P, S.pool, vb ? { durations: vb.map((b) => (b ? b.duration : 0)), buffers: vb, speed: speedNow() } : null);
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
  setSaveState('작업 저장 중…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 500);
}
function setSaveState(t) { const el = $('#saveState'); if (el) el.textContent = t; }
/** 상단 열쇠 옆 상태 — 작업 자동 저장(저장됨)과 따로, Gemini API 키 연결 여부만 보여 준다 */
function updateKeyState() {
  const el = $('#keyState');
  if (!el) return;
  const on = !!(root && root.apiKey);
  el.textContent = on ? '키 연결됨' : '키 없음';
  el.classList.toggle('on', on);
  el.setAttribute('aria-label', on ? 'Gemini API 키 연결됨 — 눌러서 키 바꾸기' : 'Gemini API 키 없음 — 눌러서 키 넣기');
}
function projectThumb() {
  try {
    const c = document.createElement('canvas'); c.width = 135; c.height = 240;
    const ctx = c.getContext('2d'); ctx.setTransform(135 / E.W, 0, 0, 240 / E.H, 0, 0);
    const T = tl(); const sc = T.scenes[0];
    applyFaceA();
    E.renderFrame(ctx, P, T, sc ? sc.start + 0.5 : 0, A);
    return c.toDataURL('image/jpeg', 0.7);
  } catch (e) { return ''; }
}
const photosLite = () => P.photos.map((ph) => (ph.origin === 'sample' ? { id: ph.id, origin: 'sample', sample: ph.sample } : { id: ph.id, origin: ph.origin, thumb: ph.thumb || '', src: '' }));
const photosFull = () => P.photos.map((ph) => ({ id: ph.id, origin: ph.origin, sample: ph.sample, thumb: ph.thumb || '', src: ph.src || '' }));
const photoSig = () => P.photos.map((ph) => `${ph.id}:${(ph.src || '').length}`).join(',');
let photoSavedSig = '';
function saveNow() {
  clearTimeout(saveTimer);
  if (!P) return;
  // 사진 원본은 IndexedDB에, 글 구조만 localStorage에 — 50장도 새로고침 뒤 그대로 살아난다
  const sig = photoSig();
  if (sig !== photoSavedSig) {
    photoSavedSig = sig;
    if (P.photos.some((ph) => ph.origin !== 'sample')) {
      idbPutPhotos(P.id, photosFull()).then((r) => {
        if (r === null && !S.quotaWarned) {
          S.quotaWarned = true;
          toast('이 브라우저에서는 사진을 오래 보관하지 못해요. 새로고침하면 사진을 다시 넣어야 해요.', 'err');
        }
      });
    }
  }
  let ok = trySet(PKEY(P.id), JSON.stringify({ ...P, photos: photosLite() }));
  if (!ok) {
    const lite = { ...P, ai: {}, photos: [] };
    ok = trySet(PKEY(P.id), JSON.stringify(lite));
    if (!S.quotaWarned) { S.quotaWarned = true; toast('저장 공간이 부족해요. 오래된 프로젝트를 지운 뒤 다시 저장해 주세요.', 'err'); }
  }
  const meta = { id: P.id, title: P.name, thumb: projectThumb(), updatedAt: P.updatedAt };
  const i = root.projects.findIndex((x) => x.id === P.id);
  if (i >= 0) root.projects[i] = meta; else root.projects.unshift(meta);
  root.currentId = P.id;
  saveRoot();
  setSaveState(ok ? '작업 저장됨' : '작업 저장 실패');
}

/* ───────────────────────── 화면 / 단계 ───────────────────────── */
function showView(v) {
  const ed = v === 'editor';
  $('#landing').hidden = ed;
  $('#editor').hidden = !ed;
  document.body.classList.toggle('in-editor', ed);
  $('meta[name="theme-color"]').setAttribute('content', ed ? '#0B0E13' : '#FAFAF8');
  root.lastView = v;
  saveRoot();
  window.scrollTo(0, 0);
  resetHScroll();
  if (ed) setTimeout(refreshAds, 400); else renderProjects();
}
async function openProject(id, silent) {
  const body = safeParse(localStorage.getItem(PKEY(id)));
  if (!body) {
    if (!silent) toast('프로젝트를 찾을 수 없어요.', 'err');
    root.projects = root.projects.filter((p) => p.id !== id); saveRoot(); renderProjects(); return;
  }
  await fontsReady;
  await restorePhotos(body);
  loadProject(normalizeProject(body));
  // 이 프로젝트에서 마지막으로 만든 완성 영상이 기기에 저장돼 있으면 완성 카드를 다시 띄운다
  // (아이폰 사파리가 공유 시트·메모리 부족으로 페이지를 새로고침해도 결과와 저장 버튼이 남는다)
  restoreSavedResult(P.id);
}
/* 예전 버전에서 저장한 프로젝트는 사진에 160px 썸네일이 없어서, 목록·타임라인이 원본(5MB)을 그대로 쓴다.
   그 상태로 두면 아이폰 메모리가 다시 차오르므로, 프로젝트를 열 때 한 장씩(동시에 한 장만) 썸네일을 만들어 채운다. */
let thumbMigrating = false;
async function migrateThumbs() {
  if (thumbMigrating || !P) return;
  const todo = P.photos.filter((ph) => ph && ph.origin !== 'sample' && !ph.thumb && ph.src);
  if (!todo.length) return;
  thumbMigrating = true;
  let n = 0;
  try {
    for (const ph of todo) {
      if (!P || !P.photos.includes(ph)) continue;
      try {
        const im = await loadImage(ph.src);
        ph.thumb = imageToDataURL(im, 160, 0.72);
        n++;
      } catch (e) { /* 이 사진은 건너뛴다 */ }
      if (n % 3 === 0) await new Promise((r) => setTimeout(r, 0));
    }
  } finally { thumbMigrating = false; }
  if (n && P) {
    photoSavedSig = '';
    saveNow();
    if (stepIs(1)) renderPhotos();
    S.dirty = true;
  }
}

/** localStorage에 남은 구조 + IndexedDB의 사진 원본을 합친다 */
async function restorePhotos(body) {
  if (!body || !body.id) return;
  const saved = await idbGetPhotos(body.id);
  if (!Array.isArray(saved) || !saved.length) return;
  const byId = new Map(saved.map((x) => [x.id, x]));
  const list = (body.photos || []).map((ph) => {
    if (ph.origin === 'sample' || ph.src) return ph;
    const s0 = byId.get(ph.id);
    return s0 && s0.src ? { ...ph, src: s0.src, thumb: ph.thumb || s0.thumb || '' } : ph;
  });
  const alive = list.filter((ph) => ph.origin === 'sample' || ph.src);
  body.photos = alive.length ? list : saved;
}
function loadProject(p) {
  pause();
  P = p;
  S.voice = { sig: '', raws: null, stretch: null };
  S.customBgm = null; releaseResult(); S.time = 0; S.sel = 0; S.tlSig = ''; S.tl = null; S.bgmWarm = false;
  root.currentId = P.id;
  showView('editor');
  E.ensureFonts(allText(), [P.design.font]).then(() => { S.dirty = true; scheduleThumbs(); });
  renderAllStatic();
  updateKeyState();
  goStep(P.step || 1, true);
  // 예전 프로젝트를 열면: 전체 가리기 설정이 있거나 장면별 따로가 있는데 눈 좌표(eyes)가 없는 캐시라면 조용히 다시 찾는다
  if ((P.face.mode && P.face.mode !== 'none') || Object.keys(P.faceScenes || {}).length) detectFaces(undefined, true);
  photoSavedSig = photoSig();
  saveNow();
  migrateThumbs();
}
function allText() { return [P.design.title1, P.design.title2, ...P.scenes.map((s) => s.text)].join(' '); }
function goHome() { pause(); stopPreview(); if (P) saveNow(); slimCanvasesForExport(false); showView('landing'); }

const STEP_NAMES = ['', '소스', '디자인', '편집', '내보내기'];
const stepIs = (n) => S.step === n && !$('#editor').hidden;
function goStep(n, initial) {
  n = clamp(n, 1, 4);
  if (S.exporting && n !== 4) { toast('녹화가 끝날 때까지 기다려 주세요.'); return; }
  if (n !== 4) slimCanvasesForExport(false);   // 녹화 중 비워 둔 캔버스를 다른 단계로 갈 때 되돌린다
  if (n !== 3) pause();
  if (!initial) stopPreview();
  S.step = n; P.step = n;
  $$('.step').forEach((s) => s.classList.toggle('on', +s.dataset.panel === n));
  $$('#stepper button').forEach((b) => {
    const k = +b.dataset.step;
    b.classList.toggle('on', k === n); b.classList.toggle('done', k < n);
    if (k === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  $('#prevStep').disabled = n === 1;
  updateNextStep();
  $('#stepLabel').textContent = `${n} / 4 ${STEP_NAMES[n]}`;
  if (n === 1) renderStep1();
  if (n === 2) renderDesign();
  if (n === 3) { renderEdit(); if (S.time === 0) S.time = P.design.intro ? E.INTRO_SEC + 0.08 : 0; }
  if (n === 4) { renderExport(); renderFaceUI(); }   // 4단계 워터마크·글자 칸도 같은 값으로 맞춘다
  S.dirty = true;
  if (!initial) { window.scrollTo({ top: 0, behavior: 'smooth' }); clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 500); }
  resetHScroll();
}
/* 아이폰 사파리에서 입력칸 초점 뒤 화면이 좌우로 밀린 채 남는 문제 방지 */
function resetHScroll() {
  try {
    if (document.documentElement.scrollLeft) document.documentElement.scrollLeft = 0;
    if (document.body.scrollLeft) document.body.scrollLeft = 0;
    document.querySelectorAll('.ed-body, .panel, .tabs, .timeline').forEach((el) => { if (el.scrollLeft) el.scrollLeft = 0; });
  } catch (e) { /* noop */ }
}
function refreshLive() {
  if (!P || $('#editor').hidden) return;
  if (S.step === 2) { scheduleThumbs(); updateDesignNotes(); updateDesignLive(); }
  if (S.step === 3) { renderTimeline(); updateSceneLabel(); }
  if (S.step === 4) renderExportInfo();
}

/* ───────────────────────── 1단계 · 소스 ───────────────────────── */
function sourceText() {
  const s = P.source;
  return [s.linkText, s.script].filter((x) => x && x.trim()).join('\n\n').trim();
}
/** 대본이 무엇으로 만들어졌는지 가리키는 서명 — 바뀌면 '다음'에서 대본을 다시 만든다.
 *  클래식 모드(사진·키워드·쇼핑·가족)는 모드·말투·입력값과 사진 장수까지 넣는다(장수에 따라 장면 수가 달라진다).
 *  쇼핑 배지 표시(topOn/bottomOn)는 대본이 아니라 그림만 바꾸므로 서명에서 뺀다. */
function sigOf(p) {
  const mode = (p.source && p.source.mode) || 'link';
  if (mode !== 'link') {
    const c = p.classic || {};
    const sh = c.shop || {}, fa = c.family || {};
    return `C|${p.plan.length}|${mode}|${c.style || ''}|${c.title || ''}|${c.keyword || ''}|${sh.name || ''}|${sh.price || ''}|${sh.deal || ''}|${sh.points || ''}|${sh.review || ''}|${sh.brand || ''}|${fa.title || ''}|${fa.place || ''}|${fa.date || ''}|${fa.note || ''}|${(p.photos || []).length}`;
  }
  return `${p.plan.length}|${p.source.linkText}|${p.source.script}`;
}
function srcSig() { return sigOf(P); }
function updateLinkDetect() {
  const el = $('#linkDetect');
  if (!el) return;
  const urls = linkUrls();
  if (!urls.length) { el.textContent = ''; return; }
  if (urls.some((u) => L.detectSite(u) === null)) { el.textContent = 'https:// 로 시작하는 주소를 넣어 주세요.'; return; }
  const names = [...new Set(urls.map((u) => L.detectSite(u)))];
  if (urls.length === 1) {
    el.textContent = /링크$/.test(names[0]) ? `${names[0]}를 인식했어요.` : `${names[0]} 링크를 인식했어요.`;
  } else {
    el.textContent = `링크 ${urls.length}개(${names.join(' · ')})를 한 번에 가져와요.`;
  }
}
/** 입력된 링크 주소들 (비어 있는 칸은 빠진다) */
function linkUrls() {
  const a = Array.isArray(P.source.linkUrls) ? P.source.linkUrls : [];
  return a.map((u) => String(u || '').trim()).filter(Boolean).slice(0, MAX_LINKS);
}
/** 1단계 링크 입력칸 — 기본 1칸 + '링크 추가'로 최대 3개 */
function renderLinkRows(focusLast) {
  const rows = Array.isArray(P.source.linkUrls) && P.source.linkUrls.length ? P.source.linkUrls.slice(0, MAX_LINKS) : [''];
  while (rows.length < 1) rows.push('');
  P.source.linkUrls = rows;
  const box = $('#linkRows');
  if (!box) return;
  box.innerHTML = rows.map((u, i) => `<div class="link-row">
      <input class="inp link-inp" id="linkUrl${i}" data-i="${i}" type="url" inputmode="url" autocomplete="off"
        value="${esc(u)}" aria-label="링크 ${i + 1}"
        placeholder="${i === 0 ? 'https://m.blog.naver.com/…' : `링크 ${i + 1} (네이버 카페·블로그 등)`}" />
      ${rows.length > 1 ? `<button class="link-del" type="button" data-del="${i}" aria-label="링크 ${i + 1} 지우기">${icon('x')}</button>` : ''}
    </div>`).join('');
  $('#linkAdd').hidden = rows.length >= MAX_LINKS;
  updateLinkDetect();
  if (focusLast) { const el = $(`#linkUrl${rows.length - 1}`); if (el) el.focus(); }
}
function linkNotice(html, cls = '') { const n = $('#linkNotice'); n.className = `notice ${cls}`; n.innerHTML = html || ''; n.hidden = !html; }
/** 링크별 수집 결과 — 성공(본문·사진 몇 장) / 실패(이유) */
function renderLinkPer(results, total) {
  const box = $('#linkPer');
  if (!box) return;
  if (!results || !results.length) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  box.innerHTML = results.map((r, i) => {
    const u = esc(shortUrl(r.url));
    if (r.ok) {
      const chars = r.chars != null ? r.chars : E.charLen(r.text || '');
      const ph = r.saved == null ? (r.picked ? `사진 ${r.picked}장 고르는 중…` : '사진 없음') : `사진 ${r.saved}장`;
      return `<div class="lp ok">${icon('check')}<div><b>${i + 1}번 링크 가져왔어요</b>본문 ${chars.toLocaleString()}자 · ${ph}<span class="u">${u}</span></div></div>`;
    }
    return `<div class="lp bad">${icon('x')}<div><b>${i + 1}번 링크는 못 가져왔어요</b>${esc(r.reason || linkFailReason(r.error))}<span class="u">${u}</span></div></div>`;
  }).join('') + (total > results.length ? `<div class="lp"><div>${results.length + 1}번 링크 확인 중…</div></div>` : '');
}
function linkFailReason(e) {
  const code = e && e.code;
  if (code === 'SHORT_DEAD') return '단축 링크가 만료됐어요. 원문에서 복사한 긴 주소를 넣어 주세요.';
  if (code === 'SHORT_FAIL') return '단축 링크의 원래 주소를 확인하지 못했어요.';
  if (code === 'NO_ARTICLE') return '카페 글을 찾지 못했어요. 삭제됐거나 비공개일 수 있어요.';
  if (code === 'BAD_PAGE') return '로그인·차단 안내 화면만 보여요.';
  return (e && e.message) ? String(e.message).slice(0, 90) : '본문을 읽지 못했어요.';
}
function renderLinkResult() {
  const box = $('#linkResult');
  const t = P.source.linkText || '';
  if (!t.trim()) { box.hidden = true; box.innerHTML = ''; return; }
  const origCount = P.photos.filter((p) => p.origin === 'source').length;
  const nLinks = (P.source.linkState || []).filter((s) => s && s.ok).length;
  const asked = linkUrls().length;
  const chars = t.replace(/\s/g, '').length;
  box.hidden = false;
  box.innerHTML = `<div class="lr-head">${icon('check')}<b>본문 ${chars.toLocaleString()}자</b><span>${origCount ? `· 사진 ${origCount}장` : ''}${nLinks > 1 ? ` · 링크 ${nLinks}개 합침` : nLinks === 0 && asked > 1 ? ' · 대본만' : ''}</span></div>
    <p class="lr-body">${esc(t.slice(0, 180))}${t.length > 180 ? '…' : ''}</p>
    <div class="row wrap-row">
      <button class="btn btn-soft btn-sm" type="button" id="linkPreviewToggle">본문 전체 보기</button>
      <button class="btn btn-soft btn-sm" type="button" id="linkClear">가져온 글 지우기</button>
    </div>
    <pre class="lr-full" id="linkFull" hidden>${esc(t)}</pre>`;
}
/* ───────────────────────── 1단계 · 모드 전환 (🔗 링크 ↔ 📸 사진·키워드·쇼핑·가족) ───────────────────────── */
const CLS_NOTE = {
  link: '— 선택, 링크 사진보다 우선',
  photo: '— 사진 순서대로 영상이 돼요',
  keyword: '— 선택 (없으면 샘플 사진으로 보여드려요)',
  shop: '— 상품 사진 (없으면 샘플 사진으로 보여드려요)',
  family: '— 가족 사진 (4장 이상이면 가장 좋아요)',
};
/** 지금 모드에 맞게 1단계 카드·번호·안내를 바꾼다 */
function applySourceModeUI() {
  const mode = P.source.mode || 'link';
  const isLink = mode === 'link';
  $$('#modeTabs [data-mode]').forEach((b) => {
    const on = b.dataset.mode === 'link' ? isLink : !isLink;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  $('#cardLink').hidden = !isLink;
  $('#cardMemo').hidden = !isLink;
  $('#cardClassic').hidden = isLink;
  $('#cardLen').hidden = !isLink;
  $('#s1sub').textContent = isLink
    ? '링크 · 메모 · 사진 중 하나만 있어도 됩니다.'
    : '사진만, 키워드 한 줄, 상품 후기, 가족 사진 중 하나로 대본이 자동으로 나와요.';
  $('#numPhoto').textContent = isLink ? '③ ' : '② ';
  $('#photoNote').textContent = CLS_NOTE[mode] || CLS_NOTE.link;
  if (!isLink) renderClassicFields();
}
/** 클래식 모드(사진·키워드·쇼핑·가족) 입력칸을 P.classic 값으로 채운다 — 저장된 값을 화면에 다시 보여 줄 때만 부른다 */
function renderClassicFields() {
  const c = P.classic, mode = P.source.mode;
  $$('#clsModes [data-cls]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.cls === mode)));
  $('#paneKeyword').hidden = mode !== 'keyword';
  $('#paneShop').hidden = mode !== 'shop';
  $('#paneFamily').hidden = mode !== 'family';
  $('#clsTitleRow').hidden = !(mode === 'photo' || mode === 'keyword');
  $('#clsHelp').textContent = C.HELP_TEXT[mode] || '';
  $('#clsKeyword').value = c.keyword || '';
  $('#clsTitle').value = c.title || '';
  $('#clsShopName').value = c.shop.name || '';
  $('#clsShopPrice').value = c.shop.price || '';
  $('#clsShopDeal').value = c.shop.deal || '';
  $('#clsShopReview').value = c.shop.review || '';
  $('#clsShopPoints').value = c.shop.points || '';
  $('#clsShopBrand').value = c.shop.brand || '';
  $('#clsFamTitle').value = c.family.title || '';
  $('#clsFamPlace').value = c.family.place || '';
  $('#clsFamDate').value = c.family.date || '';
  $('#clsFamNote').value = c.family.note || '';
  $('#clsBadgeTop').checked = c.shop.topOn !== false;
  $('#clsBadgeBottom').checked = c.shop.bottomOn !== false;
  $$('#clsStyle [data-style]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.style === (c.style || 'summary'))));
  $('#clsReviewNote').textContent = '후기에 있는 문장만 골라 씁니다. 없는 내용은 만들지 않아요.';
}
function setSourceMode(mode) {
  if (!P) return;
  if (!SRC_MODES.includes(mode)) mode = 'link';
  const cur = P.source.mode || 'link';
  if (cur === mode) { applySourceModeUI(); return; }
  if (mode !== 'link') P.classic.last = mode;
  else if (CLASSIC_MODES.includes(cur)) P.classic.last = cur;
  P.source.mode = mode;
  showMakeState('');
  renderStep1();
  changed();
}
function renderStep1() {
  const s = P.source;
  applySourceModeUI();
  renderLinkRows();
  $('#srcText').value = s.script;
  updateLinkDetect(); updateSrcCount(); renderPhotos(); renderLinkResult(); renderLen();
  renderLinkPer(P.source.linkState || []);
}
function renderLen() {
  $$('#lenWrap .len-btn').forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.len === +P.plan.length)));
}
function updateSrcCount() {
  const t = $('#srcText').value;
  $('#srcCount').textContent = `${t.length.toLocaleString()}자 (공백 제외 ${E.charLen(t).toLocaleString()}자)`;
}
function showMakeState(msg, cls = 'soft') {
  const el = $('#makeState');
  if (!msg) { el.hidden = true; el.textContent = ''; return; }
  el.className = `notice ${cls}`;
  el.innerHTML = msg;
  el.hidden = false;
}

/* 링크 자동 수집 */
function shortUrl(u) {
  try { const x = new URL(u); return `${x.hostname}${x.pathname}`.slice(0, 64); } catch (e) { return String(u).slice(0, 64); }
}
function fetchFailHtml(url, e) {
  const open = `<div class="row wrap-row mt8"><a class="btn btn-soft btn-sm" href="${esc(url)}" target="_blank" rel="noopener">원문 열기</a></div>`;
  const code = e && e.code;
  if (code === 'SHORT_DEAD') {
    return `<b>단축 링크가 열리지 않아요.</b> 주소가 만료됐거나 일부 글자가 빠졌을 수 있어요.<br/><span class="small">네이버 단축 링크(naver.me)는 만료되면 열리지 않아요. 원문 화면에서 <b>URL 복사</b>한 주소(blog.naver.com/…, cafe.naver.com/…)를 그대로 넣어 주세요.</span>${open}`;
  }
  if (code === 'SHORT_FAIL') {
    return `<b>단축 링크의 원래 주소를 확인하지 못했어요.</b> 주소가 만료됐거나 일부 글자가 빠졌을 수 있어요.<br/><span class="small">잠시 뒤 다시 시도하거나, 원문 화면에서 <b>URL 복사</b>한 긴 주소(blog.naver.com/…, cafe.naver.com/…)를 넣어 주세요.</span>${open}`;
  }
  if (code === 'NO_ARTICLE') {
    return `<b>카페 글을 찾지 못했어요.</b> 글이 삭제됐거나 주소가 달라졌을 수 있어요.<br/><span class="small">글 화면에서 <b>URL 복사</b>한 주소를 다시 넣어 보세요.</span>${open}`;
  }
  if (code === 'BAD_PAGE') {
    return `<b>그 주소는 로그인·차단 안내 화면만 보여요.</b> 본문을 자동으로 읽을 수 없어요.<br/><span class="small">비공개·회원 전용 글이면 <b>메모·대본</b> 칸에 본문을 붙여넣어 주세요.</span>${open}`;
  }
  return `<b>자동으로 읽지 못했어요.</b> 사이트가 잠깐 막혔거나 오늘 무료 사용량을 넘었을 수 있어요.<br/>아래 <b>메모·대본</b> 칸에 원문 본문을 복사해 넣으면 똑같이 만들 수 있어요.${open}`;
}
/** 링크 2~3개의 사진 50장을 고르게 나누는 몫 — 먼저 똑같이 나누고, 남는 몫은 사진이 남은 글에 한 장씩 돌아가며 준다.
 *  한 글이 사진이 적어 몫을 다 못 채우면 그만큼 다른 글에 더 간다. */
function sharePhotos(counts, budget) {
  const n = counts.length;
  const out = new Array(n).fill(0);
  if (!n) return out;
  const cap = Math.min(budget, counts.reduce((a, b) => a + b, 0));
  const base = Math.floor(cap / n);
  counts.forEach((c, i) => { out[i] = Math.min(c, base); });
  let left = cap - out.reduce((a, b) => a + b, 0);
  let guard = 0;
  while (left > 0 && guard++ < 300) {
    let moved = false;
    for (let i = 0; i < n && left > 0; i++) { if (out[i] < counts[i]) { out[i]++; left--; moved = true; } }
    if (!moved) break;
  }
  return out;
}
async function runFetch(quiet) {
  const urls = linkUrls();
  if (!urls.length) return false;
  if (urls.some((u) => L.detectSite(u) === null)) { linkNotice('https:// 로 시작하는 주소를 넣어 주세요.', 'err'); return false; }
  const btn = $('#linkFetch');
  btn.disabled = true;
  const old = btn.textContent;
  window.__lastFetch = null;
  linkNotice('');
  const results = [];
  try {
    // 1) 링크마다 본문을 차례로 읽는다 — 한 번에 3개를 동시에 던지면 사이트가 막기 쉽다
    for (let i = 0; i < urls.length; i++) {
      const u = urls[i];
      btn.textContent = urls.length > 1 ? `${i + 1}/${urls.length}…` : '가져오는 중…';
      const pre = urls.length > 1 ? `${i + 1}번 링크 · ` : '';
      try {
        const r = await L.fetchArticle(u, (label) => showMakeState(`${icon('spark')} ${pre}${label}…`));
        results.push({ url: u, ok: true, text: r.text, images: (r.images || []).filter((x) => !/\.gif(\?|$)/i.test(x)), site: r.site, resolvedUrl: r.resolvedUrl, via: r.via });
      } catch (e) {
        results.push({ url: u, ok: false, error: e });
      }
      renderLinkPer(results, urls.length);
      if (i < urls.length - 1) await new Promise((r) => setTimeout(r, 1200));   // 같은 사이트를 연달아 두드려 429가 나지 않게
    }
    const good = results.filter((r) => r.ok);
    if (!good.length) {
      linkNotice(fetchFailHtml(urls[0], results[0] && results[0].error), 'err');
      showMakeState('');
      return false;
    }
    // 2) 본문 합치기 — 잘 나온 글만 이어 붙여 대본 재료로 쓴다
    P.source.linkUrl = urls[0];
    P.source.linkText = good.map((r) => String(r.text || '').trim()).filter(Boolean).join('\n\n');
    P.source.fetchedUrl = good[0].resolvedUrl || urls[0];
    P.source.fetchedSig = urls.join('|');
    // 3) 링크 사진은 새로 받는다 — 다시 가져오면 예전 링크 사진과 겹치지 않게 지우고(직접 올린 사진은 그대로)
    P.photos = P.photos.filter((p) => p.origin !== 'source');
    const room = Math.max(0, MAX_PHOTOS - P.photos.length);
    const counts = good.map((r) => r.images.length);
    const share = sharePhotos(counts, Math.min(room, L.MAX_LINK_PHOTOS));
    const picks = good.map((r, i) => L.pickEvenly(r.images, share[i]));
    const slots = [];
    picks.forEach((list, k) => list.forEach((src) => slots.push({ src, k })));
    let ok = 0, loaded = 0;
    const got = new Array(slots.length).fill(null);
    if (slots.length) {
      const say = () => showMakeState(`${icon('image')} 사진 가져오는 중… ${loaded}/${slots.length}`);
      say();
      let next = 0;
      // 4장씩 동시에 받는다 — 50장을 한 장씩 줄 세우면 오래 걸린다
      const worker = async () => {
        for (;;) {
          const i = next++;
          if (i >= slots.length) return;
          const im = await L.loadProxied(slots[i].src);
          loaded++;
          if (!im) { say(); continue; }
          try { got[i] = photoFromImg(im, 'source'); } catch (e) { /* 변환 실패는 건너뛴다 */ }
          say();
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, slots.length) }, worker));
      const savedBy = good.map(() => 0);
      got.forEach((ph, i) => { if (ph) { savedBy[slots[i].k]++; P.photos.push(ph); ok++; } });
      good.forEach((r, i) => { r.saved = savedBy[i]; });
    } else {
      good.forEach((r) => { r.saved = 0; });
    }
    good.forEach((r) => { r.picked = null; });
    // 링크별 결과를 프로젝트에 남겨 다시 열어도 보이게
    P.source.linkState = results.map((r) => ({
      url: r.url, ok: !!r.ok, chars: r.ok ? E.charLen(r.text) : 0,
      saved: r.saved || 0, reason: r.ok ? '' : linkFailReason(r.error),
    }));
    const ordered = urls.map((u) => results.find((r) => r.url === u)).filter(Boolean);
    renderLinkPer(ordered, urls.length);
    resolveImageSource(P);
    window.__lastFetch = {
      links: ordered.map((r) => ({ url: r.url, ok: r.ok, site: r.site, text: r.ok ? E.charLen(r.text) : 0, found: r.ok ? r.images.length : 0, picked: r.ok ? (share[good.indexOf(r)] || 0) : 0, saved: r.saved || 0 })),
      text: P.source.linkText.length, photos: ok, urls: urls.length,
    };
    renderPhotos(); renderLinkResult();
    showMakeState('');
    const parts = [];
    const failed = ordered.filter((r) => !r.ok);
    if (urls.length > 1) {
      parts.push(`링크 ${urls.length}개 중 <b>${good.length}개</b>에서 본문을 가져와 합쳤어요${failed.length ? ` (${failed.length}개는 건너뜀)` : ''}.`);
    }
    const moved = good[0].resolvedUrl && good[0].resolvedUrl !== urls[0];
    const thin = E.charLen(P.source.linkText) < 120;
    if (good[0].via === 'naver-rss') {
      parts.push('블로그 최근 목록(RSS)에서 이 글을 찾아 가져왔어요. 본문이 짧으면 원문을 복사해 <b>메모·대본</b> 칸에 붙여넣으세요.');
    } else if (urls.length === 1) {
      if (moved) parts.push(`단축 링크를 원래 주소로 열었어요 → <b>${esc(shortUrl(good[0].resolvedUrl))}</b>`);
    }
    if (thin) parts.push(`사진 위주 글이라 글자가 적어요(${E.charLen(P.source.linkText)}자). <b>메모·대본</b> 칸에 한두 줄만 더 넣으면 자막이 풍성해져요.`);
    const found = counts.reduce((a, b) => a + b, 0);
    if (found > slots.length && slots.length) {
      parts.push(`글마다 사진을 골고루 골라 <b>${slots.length}장</b> 가져왔어요(전체 ${found}장). 목록에서 <b>X</b>로 빼고 남은 사진만 쓸 수 있어요.`);
    }
    if (parts.length) linkNotice(parts.join('<br/>'), 'soft');
    if (!quiet) toast(ok ? `본문과 사진 ${ok}장을 가져왔어요.` : '본문을 가져왔어요.', 'ok');
    changed();
    return true;
  } catch (e) {
    linkNotice(fetchFailHtml(urls[0] || '', e), 'err');
    showMakeState('');
    return false;
  } finally {
    btn.disabled = false; btn.textContent = old;
  }
}

function renderPhotos() {
  const g = $('#photoGrid');
  const n = P.photos.length;
  $('#photoCount').textContent = `${n} / ${MAX_PHOTOS}장`;
  const hint = $('#introPickHint');
  if (hint) hint.hidden = n === 0;
  const introId = P.design.introPhotoId;
  g.innerHTML = P.photos.map((ph, i) => `<li draggable="true" data-i="${i}" class="${ph.id === introId ? 'is-rep' : ''}">
    <img src="${esc(thumbSrc(ph))}" alt="사진 ${i + 1}${ph.origin === 'source' ? ' (링크)' : ph.origin === 'sample' ? ' (샘플)' : ''}" loading="lazy" />
    <span class="no">${i + 1}${ph.origin === 'source' ? ' 링크' : ''}</span>
    ${ph.id === introId ? '<span class="rep">대표</span>' : ''}
    <div class="acts">
      <button type="button" data-act="left" aria-label="사진 ${i + 1} 앞으로">${icon('left')}</button>
      <button type="button" data-act="del" aria-label="사진 ${i + 1} 삭제">${icon('x')}</button>
      <button type="button" data-act="right" aria-label="사진 ${i + 1} 뒤로">${icon('right')}</button>
    </div></li>`).join('');
}
/** 인트로(첫 화면·썸네일) 배경 사진 고르기 — 같은 사진을 다시 누르면 해제(첫 장면 사진) */
function setIntroPhoto(id) {
  if (!P) return false;
  if (id && P.design.introPhotoId === id) {
    P.design.introPhotoId = null;
    toast('인트로 배경을 첫 장면 사진으로 되돌렸어요.');
  } else {
    P.design.introPhotoId = id || null;
    const i = P.photos.findIndex((x) => x.id === id);
    toast(i >= 0 ? `${i + 1}번 사진을 인트로(첫 화면) 배경으로 정했어요.` : '인트로 배경을 정했어요.', 'ok');
  }
  renderPhotos(); changed();
  if (stepIs(4)) renderOGCard();
  return true;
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
    try { const ph = await fileToPhoto(f); P.photos.push(ph); added.push(ph); }
    catch (e) { toast(`읽을 수 없는 이미지예요: ${f.name}`, 'err'); }
  }
  if (added.length) {
    resolveImageSource(P);
    renderPhotos(); changed();
    toast(`사진 ${added.length}장을 추가했어요.`, 'ok');
    if (P.face.mode !== 'none') detectFaces(added, true);
    else { const need = added.filter(faceNeedsDetect); if (need.length) detectFaces(need, true); }
  }
  return added;
}
function addSamplePhotos() {
  const room = MAX_PHOTOS - P.photos.length;
  if (room <= 0) { toast(`사진은 최대 ${MAX_PHOTOS}장까지예요.`, 'err'); return; }
  const k = Math.min(room, E.SAMPLE_COUNT);
  for (let i = 0; i < k; i++) P.photos.push({ id: uid('ph'), origin: 'mine', src: sampleCanvas(i).toDataURL('image/jpeg', 0.82) });
  resolveImageSource(P);
  renderPhotos(); changed();
  toast(`샘플 사진 ${k}장을 넣었어요.`, 'ok');
}

/* 대본 생성 */
const estScenes = (len) => Math.max(4, Math.round((len - 3) / 3.6));
function setScenes(texts, titles, src, tone) {
  P.scenes = texts.map((text) => ({ id: uid('s'), text, cues: null, photoId: null, transition: 'cut', dur: 0 }));
  if (P.design.titleAuto || !P.design.title1.trim()) {
    const t = titles && titles[0] ? titles.map((x) => E.normalizeText(x || '').replace(/\n/g, ' ').slice(0, 22)) : E.suggestTitle(src, P.plan);
    P.design.title1 = t[0] || ''; P.design.title2 = t[1] || ''; P.design.titleAuto = true;
  }
  // 말하기 톤: AI가 대본과 함께 고른 톤을 쓰고, 없으면 내장 규칙으로 글 분위기를 본다
  P.speech.tone = E.normalizeSpeechTone(tone) || E.analyzeTone(texts.join(' '), P.plan);
  P.scriptSig = srcSig();
  S.sel = 0; S.time = 0;
  changed();
}
/* AI에게 함께 보여 줄 사진 축소본(최대 30장 · 긴 변 256px JPEG 0.62 ≈ 장당 8~14KB) — 사진 순서대로 고르게.
 *  사진이 50장이어도 장면마다 최소 1장 이상 들어가게 30장까지 균등 샘플링한다.
 *  내 Gemini 키로 대본을 만들 때만, 그 요청에만 실려 나간다(사진은 서버에 저장되지 않음). */
const AI_PHOTO_MAX = 30, AI_PHOTO_SIZE = 256, AI_PHOTO_QUALITY = 0.62;
async function aiPhotosPayload(max = AI_PHOTO_MAX, size = AI_PHOTO_SIZE, quality = AI_PHOTO_QUALITY) {
  const photos = P.photos.slice();
  if (!photos.length) return [];
  const n = Math.min(max, photos.length);
  const idx = [...new Set(Array.from({ length: n }, (_, i) => (n === 1 ? 0 : Math.round((i * (photos.length - 1)) / (n - 1)))))];
  const out = [];
  for (const i of idx) {
    const ph = photos[i];
    try {
      let img = null;
      if (ph.origin === 'sample') img = sampleCanvas(ph.sample);
      else img = (await photoReady(ph)) || photoImg(ph);
      if (!img) continue;
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      if (!iw || !ih) continue;
      const k = Math.min(1, size / Math.max(iw, ih));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(iw * k)); c.height = Math.max(1, Math.round(ih * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/jpeg', quality);
      const data = url.slice(url.indexOf(',') + 1);
      if (data) out.push({ mime: 'image/jpeg', data, at: i + 1, total: photos.length });
    } catch (e) { /* 이 사진은 건너뛴다 */ }
  }
  return out;
}
/** 클래식 모드(사진만·키워드·쇼핑·가족) 대본 — 내장 문장표로 0원·즉시 만든다 (AI 호출 없음) */
function generateClassic() {
  const c = P.classic;
  const mode = P.source.mode;
  const res = C.storyboard({ mode, style: c.style, keyword: c.keyword, title: c.title, shop: c.shop, family: c.family, count: P.photos.length });
  if (!res || !res.texts.length) { showMakeState(C.needHint(mode, P.photos.length, c) || '재료가 부족해요.', 'err'); return 0; }
  setScenes(res.texts, res.titles, srcSig());
  showMakeState(`${icon('spark')} ${C.DONE_LABEL[mode] || '재료로'} 대본 ${P.scenes.length}장면과 제목을 만들었어요.`);
  return P.scenes.length;
}
async function generate() {
  if ((P.source.mode || 'link') !== 'link') return generateClassic();
  const src = sourceText();
  if (!src.trim()) {
    if (!P.photos.length) return 0;
    const n = Math.min(P.photos.length, 12);
    setScenes(Array.from({ length: n }, () => ''), null, '');
    showMakeState(`${icon('image')} 사진 ${n}장으로 장면을 만들었어요. 자막은 편집에서 넣을 수 있어요.`);
    return n;
  }
  if (root.apiKey) {
    showMakeState(`${icon('spark')} AI가 사진과 글을 함께 보고 스토리보드를 쓰고 있어요…`);
    try {
      const hint = estScenes(P.plan.length);
      const images = await aiPhotosPayload(AI_PHOTO_MAX, AI_PHOTO_SIZE, AI_PHOTO_QUALITY);
      // 사진을 함께 보내다 용량·타임아웃으로 실패하면 geminiScript 안에서 절반씩 줄여(글만까지) 자동 재시도한다
      const r = await M.geminiScript(root.apiKey, src, P.plan, hint, { photos: P.photos.length, images });
      setScenes(E.tidyScenes(r.scenes), [r.title1, r.title2], src, r.tone);
      // AI가 장면을 너무 많이/적게 주면 장면 수를 대본 길이에 맞춘다
      const label = /2\.5/.test(r.model) ? M.TEXT_MODEL_LABEL : r.model;
      const shot = r.usedPhotos ? `사진 ${r.photoCountSent || images.length}장을 함께 보고 ` : '';
      showMakeState(`${icon('spark')} AI(${esc(label)})가 ${shot}스토리보드 ${P.scenes.length}장면과 제목을 만들었어요.`);
      return P.scenes.length;
    } catch (e) {
      showMakeState(`${esc(e.message)} 내장 규칙으로 대신 만들었어요.`);
    }
  }
  const texts = E.buildScript(src, P.plan);
  if (!texts.length) { showMakeState('문장을 찾지 못했어요. 메모에 마침표로 끝나는 문장을 넣어 주세요.', 'err'); return 0; }
  setScenes(texts, null, src);
  showMakeState(`${icon('spark')} 대본 ${texts.length}장면과 제목을 만들었어요.`);
  return texts.length;
}

/* 1단계 → 2단계: 링크 자동 수집 + 대본 자동 생성 */
async function prepareAndNext() {
  if (S.busy) return;
  S.busy = true;
  showMakeState('');
  try {
    const mode = P.source.mode || 'link';
    if (mode === 'link') {
      const urls = linkUrls();
      if (urls.length && !P.source.linkText.trim() && P.source.fetchedSig !== urls.join('|')) await runFetch(true);
      if (!sourceText().trim() && !P.photos.length) {
        showMakeState('링크 · 메모 · 사진 중 하나는 넣어 주세요.', 'err');
        toast('재료가 하나도 없어요.', 'err');
        return;
      }
    } else {
      // 클래식 모드 — 모드마다 꼭 있어야 하는 재료가 다르다 (사진만·가족은 사진, 키워드는 키워드, 쇼핑은 상품명)
      const need = C.needHint(mode, P.photos.length, P.classic);
      if (need) {
        showMakeState(need, 'err');
        toast(need, 'err');
        return;
      }
    }
    if (P.scriptSig !== srcSig() || !P.scenes.length) {
      const n = await generate();
      if (n) toast(`대본 ${n}장면을 만들었어요.`, 'ok');
    }
    if (!P.scenes.length) return;
    resolveImageSource(P);
    showMakeState('');
    goStep(2);
  } finally { S.busy = false; }
}

/* ───────────────────────── 2단계 · 디자인 ───────────────────────── */
function applySet(id) {
  const s = E.setOf(id);
  P.design.set = s.id; P.design.layout = s.layout; P.design.preset = s.preset; P.design.font = s.font;
  $$('#setGrid [data-set]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.set === s.id)));
  E.ensureFonts(allText(), [s.font]).then(() => { S.dirty = true; scheduleThumbs(); });
  changed();
}
function renderDesign() {
  $('#setGrid').innerHTML = E.DESIGN_SETS.map((s) => `<button type="button" class="set-card" role="radio" aria-checked="${P.design.set === s.id}" data-set="${s.id}">
      <canvas width="200" height="356" data-setthumb="${s.id}" aria-hidden="true"></canvas>
      <b>${s.name}</b><span>${s.desc}</span></button>`).join('');

  const vs = [...M.VOICES, { id: 'none', name: '자막만', gender: '음성 없음', tone: '목소리 없이 자막+음악' }];
  $('#voiceGrid').innerHTML = vs.map((v) => `<button type="button" class="voice" role="radio" aria-checked="${P.design.voice === v.id}" data-voice="${v.id}">
      <span class="pv">${icon(v.id === 'none' ? 'type' : 'play')}</span>
      <b>${v.name}</b><i class="g">${v.gender}</i><span class="d">${v.tone}</span></button>`).join('');
  setSpeed(root.settings.voiceSpeed);
  syncVoiceControls();
  renderTitle();
  renderBgm();
  updateVoiceNote();
  updateDesignNotes();
  renderFaceUI();
  scheduleThumbs(true);
  if (!S.bgmWarm) { S.bgmWarm = true; prewarmBgms(); }
}
function setSpeed(v) {
  const cur = M.VOICE_SPEEDS.includes(+v) ? +v : 1;
  $$('#speedSeg button, #speedSeg3 button, #speedSeg4 button').forEach((b) => b.setAttribute('aria-checked', String(+(b.dataset.speed) === cur)));
}
/** 말하기 속도 바꾸기 — 2·4단계 어느 쪽에서 눌러도 같은 settings.voiceSpeed를 쓴다.
   이미 만들어 둔 목소리는 Gemini를 다시 부르지 않고 WSOLA로만 늘렸다 줄여 타임라인 길이까지 즉시 갱신한다. */
function applySpeed(v) {
  const cur = M.VOICE_SPEEDS.includes(+v) ? +v : 1;
  if (speedNow() === cur) { setSpeed(cur); return; }
  unlockAudio();
  root.settings.voiceSpeed = cur; saveRoot(); setSpeed(cur);
  S.voice.stretch = null;
  S.tlSig = '';
  invalidate();                       // 타임라인 재계산 · 재생 중이면 같은 지점에서 새 속도로 다시 시작
  if (S.step === 2) { updateDesignNotes(); if (P.design.voice !== 'none') previewVoice(P.design.voice); }
  else if (S.step === 3) { renderEdit(); }
  else if (S.step === 4) { renderExport(); saveNow(); }
}
function updateVoiceNote() {
  const el = $('#voiceNote');
  if (P.design.voice === 'none') {
    el.className = 'voice-status';
    el.textContent = '자막만 모드예요. 배경음악은 그대로 들어가고, 이대로 저장해도 모두 무료예요.';
    return;
  }
  el.className = 'voice-status';
  if (!root.apiKey) {
    el.innerHTML = '키 없이도 대본·자막·2줄 제목이 자동으로 만들어지고, 영상 제작·저장까지 무료로 다 돼요. 목소리만 빠지고, 카드를 누르면 브라우저 음성으로 미리듣기돼요. AI 성우 목소리를 넣으려면 오른쪽 위 <b>열쇠</b>에서 무료 Gemini 키를 넣어 주세요.';
    return;
  }
  el.textContent = `카드를 누르면 그 목소리로 바로 미리듣기가 재생돼요. 말하기 톤은 대본 분위기에 맞춰 자동으로, 속도는 ${speedText()}(높낮이는 그대로)로 들어가요. 지금 톤: ${toneLabel()}`;
}
function renderTitle() {
  const t1 = P.design.title1 || '', t2 = P.design.title2 || '';
  $('#titleView').innerHTML = t1 || t2
    ? `<p class="tv-1">${esc(t1)}</p><p class="tv-2">${esc((t2 || '').replace(/\*/g, ''))}</p>`
    : '<p class="muted small">제목이 아직 없어요. “바꾸기”로 직접 넣거나 대본을 다시 만들면 제목이 자동으로 채워져요.</p>';
  $('#title1').value = t1; $('#title2').value = t2;
}
/** 2·3단계 배경음악 목록 — 링크 모드는 추천 10곡, 사진·키워드·쇼핑·가족 모드는 16곡 전부 (/shorts/ 와 같은 16곡) */
function bgmIds() {
  const all = M.BGM_PRESETS.map((b) => b.id);
  const base = P && P.source && P.source.mode !== 'link' ? all : M.BGM_RECOMMENDED;
  const cur = P && P.bgm && P.bgm.id && P.bgm.id !== 'none' ? P.bgm.id : ((P && P.bgmLast) || '');
  return cur && !base.includes(cur) && all.includes(cur) ? [cur, ...base] : base;
}
function renderBgm() {
  const on = P.bgm.id && P.bgm.id !== 'none';
  $('#bgmSwitch').checked = !!on;
  const cur = on ? P.bgm.id : (P.bgmLast || 'brightPiano');
  $('#bgmList').innerHTML = bgmIds().map((id) => {
    const b = M.bgmOf(id) || { name: id, mood: '' };
    return `<button type="button" class="bgm" role="radio" aria-checked="${on && P.bgm.id === id}" data-bgm="${id}">
      <span class="pv">${icon('music')}</span><span class="tx"><b>${esc(b.name)}</b><small>${esc(b.mood)}</small></span></button>`;
  }).join('');
  $('#bgmList').classList.toggle('off', !on);
  return cur;
}
function updateDesignNotes() {
  const pool = getPool(P);
  let n = $('#imgSrcNote');
  if (!n) {
    n = document.createElement('p'); n.id = 'imgSrcNote'; n.className = 'muted small';
    $('#setGrid').after(n);
  }
  const label = P.design.imageSource === 'original' ? '링크 사진' : P.design.imageSource === 'mine' ? '내 사진' : '샘플 사진';
  const T = tl();
  const pace = T.photoPer > 0 && T.photoPer <= 1.05
    ? `한 장 약 ${T.photoPer.toFixed(1)}초씩 빠르게 넘어가요`
    : T.photoPer > 0
      ? `한 장 약 ${T.photoPer.toFixed(1)}초씩 넘어가요`
      : '장면마다 한 장씩 보여줘요';
  n.textContent = pool.fallback
    ? '쓸 수 있는 사진이 없어 샘플 사진으로 보여드려요.'
    : `${label} ${pool.length}장 사용 · ${pace}`;
  updateDesignLive();
}
/** 모바일 2단계 상단 미니 미리보기 옆 — 지금 고른 설정을 한 줄로 바로 보여 준다 */
function updateDesignLive() {
  const el = $('#designLive');
  if (!el || !P) return;
  const set = E.setOf(P.design.set);
  const gm = P.face.mode || 'none';
  const f = gm === 'none' ? '원본 그대로' : (gm === 'mask' ? `가면 ${E.stickerOf(P.face.mask).short || E.stickerOf(P.face.mask).name}` : gm === 'sticker' ? `스티커 ${E.stickerOf(P.face.sticker).short || E.stickerOf(P.face.sticker).name}` : '얼굴 블러');
  const v = P.design.voice === 'none' ? '자막만' : `${(M.VOICES.find((x) => x.id === P.design.voice) || {}).name || ''} ${speedText()}`;
  const bgm = P.bgm.id && P.bgm.id !== 'none' ? `${(M.bgmOf(P.bgm.id) || {}).name || ''}` : '음악 없음';
  const wm = P.design.watermark ? ` · 워터마크 ${(P.design.watermarkText || '쇼츠픽 Pro').trim() ? '넣음' : '쇼츠픽 Pro'}` : '';
  el.innerHTML = `<b><em>${esc(set.name)}</em>${wm}</b><span>${esc(f)} · ${esc(v)} · ${esc(bgm)}</span>`;
}

let thumbTimer = 0;
function scheduleThumbs(now) { clearTimeout(thumbTimer); thumbTimer = setTimeout(renderThumbs, now ? 0 : 160); }
function renderThumbs() {
  if (!P || !stepIs(2)) return;
  const pool = getPool(P);
  applyFaceA();
  $$('[data-setthumb]').forEach((c) => {
    const set = E.setOf(c.dataset.setthumb);
    const Pc = { ...P, design: { ...P.design, layout: set.layout, preset: set.preset, font: set.font, intro: false } };
    const T = E.buildTimeline(Pc, pool, null);
    const ctx = c.getContext('2d'); ctx.setTransform(c.width / E.W, 0, 0, c.height / E.H, 0, 0);
    const sc = T.scenes[0] || { start: 0, dur: 3 };
    E.renderFrame(ctx, Pc, T, sc.start + Math.min(0.6, sc.dur / 2), A);
  });
}

/* 목소리·음악 미리듣기 — 카드 전체 터치로 즉시 재생
   아이폰 사파리는 '터치한 그 순간'에 AudioContext를 깨워야 소리가 난다.
   그래서 클릭 핸들러 맨 앞에서 unlockAudio()로 동기적으로 resume()을 걸어 둔다. */
const PREVIEW_TEXT = '안녕하세요, 3분 완성 시작!';
const pvCache = new Map();
function unlockAudio() {
  const c = engine.ensure();
  if (c && c.state !== 'running') { try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* noop */ } }
  return c;
}
/** 성우 카드 표시 상태 — '' | 'loading'(불러오는 중…) | 'playing'(재생 중) */
function setVoiceCard(id, state) {
  $$('#voiceGrid [data-voice]').forEach((b) => {
    const on = !!id && b.dataset.voice === id;
    b.classList.toggle('loading', on && state === 'loading');
    b.classList.toggle('playing', on && state === 'playing');
    const d = b.querySelector('span.d');
    if (!d) return;
    if (b.dataset.tone == null) b.dataset.tone = d.textContent;
    d.textContent = on && state === 'loading' ? '불러오는 중…' : b.dataset.tone;
  });
}
function paintPreview(kind, id, state) {
  if (kind === 'voice') setVoiceCard(id, state === 'loading' ? 'loading' : 'playing'); else setVoiceCard('', '');
  $$('#bgmList [data-bgm]').forEach((b) => {
    const on = kind === 'bgm' && b.dataset.bgm === id;
    b.classList.toggle('playing', on && state === 'playing');
    b.classList.toggle('loading', on && state === 'loading');
    const d = b.querySelector('small');
    if (d) {
      if (b.dataset.mood == null) b.dataset.mood = d.textContent;
      d.textContent = on && state === 'loading' ? '준비 중…' : (on && state === 'playing' ? '미리듣기 중' : b.dataset.mood);
    }
  });
  const p3 = $('#bgmPreview3');
  if (p3) {
    p3.classList.toggle('playing', kind === 'bgm' && state === 'playing');
    p3.classList.toggle('loading', kind === 'bgm' && state === 'loading');
    const tx = $('#bgmPreview3Tx');
    if (tx) tx.textContent = kind === 'bgm' ? (state === 'loading' ? '음악 준비 중…' : (state === 'playing' ? '재생 중 · 누르면 정지' : '이 음악 미리듣기')) : '이 음악 미리듣기';
  }
}
/** 준비된 미리듣기 버퍼를 본편과 같은 속도로 재생 (높낮이는 그대로) */
function playVoicePreview(raw, speed, id) {
  stopPreview();
  setVoiceCard(id, 'playing');
  const buf = M.timeStretch(raw, speed);
  const src = engine.playBuffer(buf, 0);
  S.preview = src;
  if (src) src.onended = () => { if (S.preview === src) { S.preview = null; paintPreview('', ''); } };
}
async function previewVoice(id) {
  const v = M.VOICES.find((x) => x.id === id);
  if (!v) return;
  unlockAudio();
  stopPreview();
  const seq = S.pvSeq;
  const speed = speedNow();
  if (root.apiKey) {
    const style = E.speechToneStyle(P && P.scenes.length ? toneId() : E.analyzeTone(PREVIEW_TEXT, P && P.plan));
    const ck = `${id}|${style}|${PREVIEW_TEXT}`;
    const mem = pvCache.get(ck);
    if (mem) {                        // 이미 만든 미리듣기는 기다림 없이 바로
      try { await engine.resume(); if (seq === S.pvSeq) playVoicePreview(mem, speed, id); } catch (e) { paintPreview('', ''); }
      return;
    }
    setVoiceCard(id, 'loading');      // 카드를 누른 즉시 '불러오는 중…'으로 바뀐다
    try {
      let raw = await clipGet(ck);    // IndexedDB에 저장해 둔 미리듣기(성우+톤)
      if (!raw) {
        raw = await M.geminiTTS(root.apiKey, PREVIEW_TEXT, { voice: id, style });
        clipPut(ck, raw);
      }
      pvCache.set(ck, raw);
      if (seq !== S.pvSeq) return;                                                        // 준비하는 사이 다른 미리듣기를 눌렀다
      if (!$('#editor').hidden && P.design.voice !== id) { paintPreview('', ''); return; }  // 준비하는 사이 다른 목소리를 골랐다
      await engine.resume();
      if (seq !== S.pvSeq) return;
      playVoicePreview(raw, speed, id);
      return;
    } catch (e) { paintPreview('', ''); toast(`${e.message} 브라우저 음성으로 대신 들려드려요.`, 'err'); }
  }
  // 키 없이: 브라우저 내장 음성으로 미리듣기 — 아이폰 사파리는 cancel 직후 speak 하면 묻히는 경우가 있어 살짝 띄운다
  if (!('speechSynthesis' in window)) { toast('이 브라우저는 음성 미리듣기를 지원하지 않아요. AI 키를 넣으면 실제 성우 목소리로 미리듣기돼요.', 'err'); return; }
  const u = new SpeechSynthesisUtterance(PREVIEW_TEXT);
  u.lang = 'ko-KR'; u.pitch = v.pitch; u.rate = Math.min(2, (v.rate || 1) * speed); u.volume = 1;
  try { const ko = speechSynthesis.getVoices().find((x) => /^ko/i.test(x.lang)); if (ko) u.voice = ko; } catch (e) { /* noop */ }
  paintPreview('voice', id, 'playing');
  S.speakId = id;
  let started = false;
  u.onstart = () => { started = true; };
  u.onend = () => { if (S.speakId === id) paintPreview('', ''); };
  u.onerror = () => { if (S.speakId === id) paintPreview('', ''); };
  try { speechSynthesis.cancel(); } catch (e) { /* noop */ }
  clearTimeout(S.speakT); clearTimeout(S.speakChk);
  S.speakT = setTimeout(() => {
    if (S.speakId !== id) return;
    try { speechSynthesis.speak(u); } catch (e) { /* noop */ }
    S.speakChk = setTimeout(() => {
      if (S.speakId === id && !started) {
        paintPreview('', '');
        toast('이 기기에서는 브라우저 음성이 나오지 않아요. 무음 스위치를 끄거나, 열쇠에서 Gemini 키를 넣으면 실제 성우 목소리로 미리듣기돼요.');
      }
    }, 1500);
  }, 70);
}
function stopPreview() {
  if (S.preview) { try { engine.stopSource(S.preview); } catch (e) { /* noop */ } S.preview = null; }
  if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) { /* noop */ } }
  S.speakId = ''; clearTimeout(S.speakT); clearTimeout(S.speakChk);
  S.pvSeq = (S.pvSeq || 0) + 1;
  bgmPreviewSeq++;
  paintPreview('', '');
}
let bgmPreviewSeq = 0;
/** 배경음악 한 곡 미리듣기 — 누르는 즉시 지금 나던 소리를 완전히 끊고, 준비되면 그 곡만 새로 재생한다 (겹침 없음) */
async function previewBgm(id) {
  if (!id || id === 'none') return;
  unlockAudio();
  stopPreview(); pause();
  const seq = bgmPreviewSeq;
  paintPreview('bgm', id, 'loading');
  try {
    const buf = await M.getBgmBuffer(id);
    if (seq !== bgmPreviewSeq) return;                         // 기다리는 사이 다른 곡을 골랐다
    if (!buf) { paintPreview('', ''); return; }
    await engine.resume();
    if (seq !== bgmPreviewSeq) return;
    const src = engine.playBuffer(buf, -6);
    if (!src) { paintPreview('', ''); return; }
    S.preview = src;
    paintPreview('bgm', id, 'playing');
    src.onended = () => { if (S.preview === src) { S.preview = null; paintPreview('', ''); } };
  } catch (e) { paintPreview('', ''); toast('음악을 재생하지 못했어요.', 'err'); }
}
/** 배경음악 버퍼를 미리 만들어 둔다 — 첫 터치 때 기다리지 않고 바로 소리가 나게 */
let bgmWarmTimer = 0;
function prewarmBgms() {
  if (!P) return;
  const first = (P.bgm.id && P.bgm.id !== 'none') ? P.bgm.id : (P.bgmLast || 'brightPiano');
  const list = [first, ...bgmIds().filter((x) => x !== first)];
  let i = 0;
  clearTimeout(bgmWarmTimer);
  const next = () => {
    if (!P || i >= list.length) return;
    const id = list[i++];
    const p = M.bgmReady(id) ? Promise.resolve() : M.getBgmBuffer(id);
    p.catch(() => null).then(() => { bgmWarmTimer = setTimeout(next, 80); });
  };
  bgmWarmTimer = setTimeout(next, 120);
}

/* ───────────────────────── 3단계 · 편집 ───────────────────────── */
function renderEdit() {
  const T = tl();
  S.sel = clamp(S.sel, 0, Math.max(0, T.scenes.length - 1));
  $('#bgmSwitch3').checked = !!(P.bgm.id && P.bgm.id !== 'none');
  $('#bgmSel').innerHTML = bgmIds().map((id) => {
    const b = M.bgmOf(id) || { name: id };
    return `<option value="${id}">${esc(b.name)}</option>`;
  }).join('');
  $('#bgmSel').value = (P.bgm.id && P.bgm.id !== 'none') ? P.bgm.id : (P.bgmLast || 'brightPiano');
  renderFaceUI();
  syncVoiceControls();
  const ph3 = facePhoto(); if (ph3 && faceNeedsDetect(ph3)) detectFaces([ph3], true);
  S.tlSig = '';
  renderTimeline();
  renderSceneProp();
  M.getBgmBuffer(P.bgm.id || 'brightPiano').catch(() => null);
  if (!S.bgmWarm) { S.bgmWarm = true; prewarmBgms(); }
  if (root.apiKey && P.design.voice !== 'none') {
    $('#voiceStatus').className = 'voice-status';
    const vname = (M.VOICES.find((v) => v.id === P.design.voice) || {}).name;
    $('#voiceStatus').textContent = voiceFresh()
      ? `${vname} 목소리 준비 완료 · ${speedText()} · 재생 버튼을 누르면 목소리까지 들려요`
      : `영상을 만들 때 ${vname} 목소리로 ${speedText()} 속도로 읽어요 · 말하기 톤 ${toneLabel()}(대본 분위기 자동)`;
  } else if (P.design.voice !== 'none') {
    $('#voiceStatus').className = 'voice-status';
    $('#voiceStatus').textContent = '키 없이도 대본·자막·저장까지 무료예요. 목소리만 빠지고 자막·음악은 그대로 들어가요.';
  } else {
    $('#voiceStatus').className = 'voice-status';
    $('#voiceStatus').textContent = '자막만 모드예요. 배경음악은 그대로 들어가요.';
  }
  const mk = $('#voiceMake3');
  if (mk) mk.hidden = !(root.apiKey && P.design.voice !== 'none' && !voiceFresh());
  const pill = $('#voicePropPill');
  if (pill) {
    const vn = P.design.voice === 'none' ? '자막만' : (M.VOICES.find((v) => v.id === P.design.voice) || {}).name || '';
    const st = voiceFresh() ? '준비 완료' : (root.apiKey ? '만들기 전' : '키 없음');
    pill.textContent = `${vn} · ${speedText()} · ${st}`;
  }
  const sp3 = $('#pcSpeedRow3'); if (sp3) sp3.hidden = P.design.voice === 'none';
}
/** 2·3·4단계 목소리 선택 칸과 2단계 성우 카드를 같은 값으로 맞춘다 */
function syncVoiceControls() {
  ['#voiceSel3', '#voiceSel4'].forEach((s) => { const el = $(s); if (el && el.value !== P.design.voice) el.value = P.design.voice; });
  $$('#voiceGrid [data-voice]').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.voice === P.design.voice)));
  setSpeed(root.settings.voiceSpeed);
}
/** 3단계에서 배경음악을 바꾼다 — 지금 나던 소리(미리듣기·본편)를 즉시 완전히 끊고 새 곡으로 바로 바꾼다 */
function applyBgm3(id) {
  if (!P || !id) return;
  const wasPlaying = S.playing; const t = S.time;
  stopPreview(); pause();
  P.bgm.id = id; P.bgmLast = id;
  const sw = $('#bgmSwitch3'); if (sw) sw.checked = true;
  const sel = $('#bgmSel'); if (sel && sel.value !== id) sel.value = id;
  S.tl = null; S.tlSig = '';
  changed();
  if (wasPlaying) { S.time = t; play(); }     // 듣던 중이었으면 같은 지점에서 새 곡으로 이어 재생
  else previewBgm(id);                         // 아니면 새 곡을 바로 미리듣기
}
function setSeg(sel, v) { $$(`${sel} button`).forEach((b) => b.setAttribute('aria-checked', b.dataset.v === v)); }
function renderTimeline() {
  if (!stepIs(3)) return;
  const T = tl();
  const box = $('#timeline');
  const w = Math.max(200, box.clientWidth - 16);
  const pps = Math.max(w / T.total, 26);
  const sig = [pps.toFixed(2), T.total.toFixed(3), T.intro, ...T.scenes.map((s) => `${s.start.toFixed(3)}:${s.photoId}:${(s.photos || []).length}:${s.cues.length}`)].join('|');
  if (sig === S.tlSig) { markTimelineSel(); return; }
  S.tlSig = sig; S.pps = pps;
  const width = T.total * pps;
  const sc = $('#tlScenes'), cu = $('#tlCues');
  sc.style.width = cu.style.width = width + 'px';
  let html = T.intro ? `<div class="tl-scene intro" style="left:0;width:${T.intro * pps}px"><span>인트로</span></div>` : '';
  T.scenes.forEach((s, k) => {
    const ph = findPhoto(P, s.photoId);
    const bg = ph ? `background-image:url('${thumbSrc(ph)}')` : '';
    // 장면 안에서 사진이 여러 장이면 타임라인에도 사진이 바뀌는 자리를 작은 칸으로 보여 준다
    const seq = (s.photos || []).length > 1 && s.dur * pps > 44 ? s.photos.slice(0, 24) : [];
    const cells = seq.map((id, j) => {
      const left = ((j * s.photoPer) / s.dur) * 100;
      const w = (s.photoPer / s.dur) * 100;
      const p2 = findPhoto(P, id);
      return `<i class="ph" style="left:${left}%;width:${Math.min(100 - left, w)}%;${p2 ? `background-image:url('${thumbSrc(p2)}')` : ''}"></i>`;
    }).join('');
    html += `<div class="tl-scene" data-k="${k}" title="${s.extra ? '사진' : `사진 ${(s.photos || []).length || 1}장`}" style="left:${s.start * pps}px;width:${Math.max(4, s.dur * pps - 2)}px;${bg}">${cells}<span>${s.extra ? '사진' : s.i + 1}</span></div>`;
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
  $('#sceneLabel').textContent = ts
    ? `${ts.extra ? '사진' : ts.i + 1} / ${T.scenes.length} · ${ts.dur.toFixed(1)}초${ts.photos && ts.photos.length > 1 ? ` · 사진 ${ts.photos.length}장` : ''}`
    : '';
}
function renderSceneProp() {
  if (!stepIs(3)) return;
  const T = tl();
  S.sel = clamp(S.sel, 0, Math.max(0, T.scenes.length - 1));
  const ts = curScene();
  const sc = ts && !ts.extra ? P.scenes[ts.i] : null;
  updateSceneLabel();
  const pool = getPool(P).all;
  $('#scenePhotos').innerHTML = pool.map((ph) => `<button type="button" role="radio" aria-checked="${ts && ts.photoId === ph.id}" data-photo="${ph.id}" aria-label="${ph.origin === 'sample' && ph.id.startsWith('sample-') ? '샘플' : '사진'} 선택"><img src="${esc(thumbSrc(ph))}" alt="" loading="lazy" /></button>`).join('');
  $('#sceneText').value = sc ? sc.text : '';
  $('#sceneText').disabled = !sc;
  $('#sceneUpload').closest('label').style.opacity = sc ? '' : '.45';
  const cues = sc ? (sc.cues && sc.cues.length ? sc.cues : E.chunkScene(sc.text)) : [];
  $('#sceneCues').innerHTML = cues.length ? `자막 ${cues.length}줄 · ${cues.map((c) => `<span>${esc(c)}</span>`).join('')}` : (sc ? '자막이 없어요. 글을 넣으면 자동으로 9~15자씩 나눠요.' : '사진만 있는 장면이에요.');
  renderFaceUI(); renderFaceEditor();
}

/* ── 얼굴 가리기 · 워터마크 (2·3단계 공용) ── */
const FACE_VER = 4;                 // 4 = 예전 캐시(얼굴 0곳 포함) 한 번 더 찾기 · iOS 이미지 폴백·재시도 포함
function facePhoto() { const ts = curScene(); return ts ? findPhoto(P, ts.photoId) : null; }
function defaultFaceRect() { return { x: 0.5 - 0.19, y: 0.32 - 0.16, w: 0.38, h: 0.32 }; }
const FACE_LABEL = { none: '원본 그대로', sticker: '스티커', mask: '가면', blur: '블러' };
const faceStickerId = () => (P.face.mode === 'mask' ? P.face.mask : P.face.sticker);
let detecting = false;
let detectingP = null;
let fePriority = [];               // 감지 중에 모달에서 연 사진 — 배치 순서를 건너뛰고 먼저 처리한다
let faceProgDone = 0, faceProgTotal = 0;

/* 장면(사진)별 따로 가리기 — P.faceScenes[photoId] = { mode:'inherit'|'none'|'mask'|'sticker'|'blur', mask, sticker, dx, dy, scale }
   얼굴마다 옮긴 위치·크기는 P.faces[photoId][i].adj = { x, y, s } 에 따로 저장한다(얼굴 여러 명 중 하나만 옮길 수 있게).
   dx·dy·scale 은 예전 버전 장면 보정값 — 새 얼굴 adj 가 없을 때만 쓴다.
   mode 가 없거나 'inherit' 이면 2단계의 전체 설정(P.face)을 따른다. */
function sceneFaceOverride(photoId) {
  const o = photoId && P.faceScenes ? P.faceScenes[photoId] : null;
  return o && o.mode && o.mode !== 'inherit' ? o : null;
}
/** 이 사진에 실제로 적용되는 가리기 설정 (장면별 따로 > 2단계 전체 설정) */
function effectiveFace(photoId) {
  const o = sceneFaceOverride(photoId);
  if (o) {
    if (o.mode === 'mask') return { mode: 'mask', id: o.mask || P.face.mask || 'venetian', adj: o, ov: o, inherit: false };
    if (o.mode === 'sticker') return { mode: 'sticker', id: o.sticker || P.face.sticker || 'smile', adj: o, ov: o, inherit: false };
    if (o.mode === 'blur') return { mode: 'blur', id: '', adj: null, ov: o, inherit: false };
    return { mode: 'none', id: '', adj: null, ov: o, inherit: false };
  }
  const g = P.face.mode || 'none';
  if (g === 'mask') return { mode: 'mask', id: P.face.mask || 'venetian', adj: null, ov: null, inherit: true };
  if (g === 'sticker') return { mode: 'sticker', id: P.face.sticker || 'smile', adj: null, ov: null, inherit: true };
  if (g === 'blur') return { mode: 'blur', id: '', adj: null, ov: null, inherit: true };
  return { mode: 'none', id: '', adj: null, ov: null, inherit: true };
}
function faceAdj(o) { return o ? { x: +o.dx || 0, y: +o.dy || 0, s: +o.scale || 1 } : null; }
function faceOwnAdj(f) { return f && f.adj ? { x: +f.adj.x || 0, y: +f.adj.y || 0, s: +f.adj.s || 1 } : null; }
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k);
function faceDisplayName(e) {
  if (!e || !e.mode || e.mode === 'none') return '원본 그대로';
  if (e.mode === 'mask') return E.stickerOf(e.id).name;
  if (e.mode === 'sticker') return `${E.stickerOf(e.id).name} 스티커`;
  if (e.mode === 'blur') return '얼굴 블러';
  return '원본 그대로';
}
/** 4단계 내보내기 요약 — 전체 설정 + 장면별 따로 바꾼 것 */
function faceSummaryText() {
  const g = P.face.mode || 'none';
  const gTxt = g === 'none' ? '원본 그대로' : g === 'blur' ? '블러 · 얼굴 전체' : g === 'mask' ? `가면 · ${esc(E.stickerOf(P.face.mask).name)}` : `스티커 · ${esc(E.stickerOf(P.face.sticker).name)}`;
  const ids = P.photos.map((ph) => ph.id).filter((id) => P.faceScenes && P.faceScenes[id]);
  const totalFaces = P.photos.reduce((a, ph) => a + ((P.faces[ph.id] || []).length), 0);
  if (!ids.length) return g === 'none' ? gTxt : `${gTxt}${totalFaces ? ` <span style="color:#8B94A3">· 얼굴 ${totalFaces}곳</span>` : ''}`;
  const count = {};
  ids.forEach((id) => { const e = effectiveFace(id); const k = e.mode === 'none' ? '원본 그대로' : faceDisplayName(e); count[k] = (count[k] || 0) + 1; });
  const extra = Object.entries(count).map(([k, n]) => `${esc(k)} ${n}장면`).join(' · ');
  return `${gTxt} <span style="color:#8B94A3">+ 장면별 따로: ${extra}</span>`;
}
/** 엔진이 사진마다(photoId) 장면별 설정을 찾을 수 있게 A를 채운다 */
function applyFaceA() {
  A.faceMode = P.face.mode; A.faceSticker = faceStickerId();
  A.faceFor = (photoId) => {
    const e = effectiveFace(photoId);
    return { mode: e.mode, sticker: e.id, adj: faceAdj(e.ov) };
  };
}
/** 이 사진에 가리기를 적용하는데 아직 안 찾아 봤거나, 예전 캐시라 다시 찾아야 하면 true */
function faceNeedsDetect(ph) {
  if (!ph || ph.origin === 'sample') return false;
  const e = effectiveFace(ph.id);
  if (!e.mode || e.mode === 'none') return false;
  if (!hasOwn(P.faces, ph.id)) return true;
  if ((P.faceVer || 0) < FACE_VER) return true;   // 예전 버전 캐시는 얼굴 0곳이어도 한 번 다시 찾는다
  return false;
}

/** 스티커 5종 버튼 — 캔버스에 실제 엔진과 같은 그림을 그려 보여 준다 */
function stickerButtonsHtml() {
  return E.FACE_STICKERS.map((s) => `<button type="button" role="radio" data-sticker="${s.id}" aria-checked="false" aria-label="${s.name} 스티커" title="${s.name}"><canvas width="84" height="84" data-stk="${s.id}" aria-hidden="true"></canvas><span class="stk-name">${esc(s.short || s.name)}</span></button>`).join('');
}
/** 가면 10종 버튼 — 모바일에서도 5열 2줄로 보기 좋게 */
function maskButtonsHtml() {
  return E.MASK_STICKERS.map((s) => `<button type="button" role="radio" data-mask="${s.id}" aria-checked="false" aria-label="${s.name}" title="${s.name}"><canvas width="96" height="96" data-stk="${s.id}" aria-hidden="true"></canvas><span class="stk-name">${esc(s.short || s.name)}</span></button>`).join('');
}
function paintStickerButtons() {
  $$('[data-stk]').forEach((c) => {
    if (!c.isConnected) return;
    const ctx = c.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    const id = c.dataset.stk;
    E.drawSticker(ctx, id, c.width / 2, c.height / 2, c.width * (E.isMaskSticker(id) ? 0.68 : 0.8));
  });
}
const faceCount = () => getPool(P).all.filter((ph) => (P.faces[ph.id] || []).length).length;
function faceStats() {
  const list = getPool(P).all.filter((ph) => ph.origin !== 'sample');
  let photos = 0, faces = 0;
  list.forEach((ph) => { const n = (P.faces[ph.id] || []).length; if (n) { photos++; faces += n; } });
  return { total: list.length, photos, faces };
}
/** 2단계·3단계 얼굴 가리기 / 워터마크 상태를 한 번에 맞춘다 */
function renderFaceUI() {
  const gmode = P.face.mode || 'none';
  const fill = (sel, html) => { const el = $(sel); if (!el) return null; if (!el.dataset.ready) { el.innerHTML = html(); el.dataset.ready = '1'; } return el; };
  // ── 2단계 · 전체 사진 공통 설정
  $$('#faceSeg2 [data-face]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.face === gmode)));
  const mr2 = fill('#maskRow2', maskButtonsHtml), sr2 = fill('#stickerRow2', stickerButtonsHtml);
  if (mr2) mr2.hidden = gmode !== 'mask';
  if (sr2) sr2.hidden = gmode !== 'sticker';
  $$('#stickerRow2 [data-sticker]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.sticker === P.face.sticker)));
  $$('#maskRow2 [data-mask]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mask === P.face.mask)));
  // ── 3단계 · 이 장면만 따로
  const ph = facePhoto();
  const e = effectiveFace(ph ? ph.id : null);
  const ov = sceneFaceOverride(ph ? ph.id : null);
  const smode = ov ? ov.mode : 'inherit';
  $$('#faceSceneSeg [data-sfmode]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.sfmode === smode)));
  const mr3 = fill('#maskRow3', maskButtonsHtml), sr3 = fill('#stickerRow3', stickerButtonsHtml);
  if (mr3) mr3.hidden = e.mode !== 'mask';
  if (sr3) sr3.hidden = e.mode !== 'sticker';
  $$('#stickerRow3 [data-sticker]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.sticker === (ov ? ov.sticker : P.face.sticker))));
  $$('#maskRow3 [data-mask]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mask === (ov ? ov.mask : P.face.mask))));
  const pill = $('#faceScenePill'); if (pill) pill.textContent = ph ? (ov ? '이 장면만 따로' : '2단계 설정 따름') : '';
  const posRow = $('#facePosRow');
  if (posRow) posRow.hidden = !ph || !(e.mode === 'mask' || e.mode === 'sticker' || e.mode === 'blur');
  const posState = $('#facePosState');
  if (posState) {
    const nFaces = ph ? (P.faces[ph.id] || []).length : 0;
    const own = ph ? (P.faces[ph.id] || []).filter((f) => f && f.adj).length : 0;
    posState.textContent = nFaces ? `얼굴 ${nFaces}곳${own ? ` · ${own}곳 옮김` : ''}` : '';
  }
  // ── 워터마크 (2단계 · 3단계 · 4단계 세 곳의 컨트롤을 같은 값으로 맞춘다)
  const wmTxt = P.design.watermark ? `오른쪽 아래 모서리에 작고 은은하게 들어가요.${(P.design.watermarkText || '').trim() ? '' : ' 문구를 비우면 <b>쇼츠픽 Pro</b>가 들어갑니다.'}` : '넣지 않으면 영상에 아무 표시도 남지 않아요.';
  [['#wmSeg', '#wmText', '#wmNote'], ['#wmSeg3', '#wmText3', '#wmNote3'], ['#wmSeg4', '#wmText4', '#wmNote4']].forEach(([segSel, textSel, noteSel]) => {
    $$(`${segSel} [data-wm]`).forEach((b) => b.setAttribute('aria-checked', String(!!P.design.watermark === (b.dataset.wm === 'on'))));
    const win = $(textSel);
    if (win) { win.hidden = !P.design.watermark; if (win.value !== (P.design.watermarkText || '')) win.value = P.design.watermarkText || ''; }
    const wn = $(noteSel);
    if (wn) wn.innerHTML = wmTxt;
  });
  paintStickerButtons();
  setFaceNote();
  scheduleFaceStrip();
}
/** 진행·결과 안내 문구 + 적용됨 상태 배지 (2·3단계 두 곳에 같이) */
function setFaceNote(msg) {
  const gmode = P.face.mode || 'none';
  let t = msg;
  if (!t) {
    const st = faceStats();
    if (gmode === 'none') t = '원본 그대로예요. 얼굴을 가리려면 가면·스티커·블러를 고르세요.';
    else if (detecting) t = '얼굴 찾는 중…';
    else if (st.faces) {
      if (gmode === 'blur') t = `사진 ${st.total}장 중 ${st.photos}장에서 얼굴 ${st.faces}곳을 찾아 블러로 가렸어요. 얼굴 전체를 빈틈없이 가려요.`;
      else if (gmode === 'mask') t = `사진 ${st.total}장 중 ${st.photos}장, 얼굴 ${st.faces}곳을 찾아 ${E.stickerOf(P.face.mask).name}으로 가렸어요. 눈·눈썹은 빈틈없이 가리고 입·미소는 살려요.`;
      else t = `사진 ${st.total}장 중 ${st.photos}장, 얼굴 ${st.faces}곳을 찾아 ${E.stickerOf(P.face.sticker).name} 스티커로 가렸어요. 얼굴 전체를 빈틈없이 덮어요.`;
    } else t = '얼굴을 찾지 못했어요. 아래 사진을 눌러 가릴 곳을 직접 정하거나 “얼굴 다시 찾기”를 눌러 보세요.';
  }
  const a = $('#faceNote2'); if (a) a.textContent = t;
  const redetect = $('#faceRedetect'); if (redetect) redetect.disabled = detecting;
  // ── 2단계: "✓ [가면 이름] 적용됨" 배지
  const badge2 = $('#faceApplied2');
  if (badge2) {
    if (gmode === 'none') { badge2.hidden = true; badge2.innerHTML = ''; }
    else {
      badge2.hidden = false; badge2.className = 'face-applied ok';
      const name = faceDisplayName({ mode: gmode, id: gmode === 'mask' ? P.face.mask : gmode === 'sticker' ? P.face.sticker : '' });
      const st = faceStats();
      badge2.innerHTML = `<svg><use href="#i-check"/></svg><b>${esc(name)} 적용됨</b><span>${detecting ? '얼굴 찾는 중…' : (st.faces ? `얼굴 ${st.faces}곳 · ` : '') + '고르는 즉시 미리보기에 반영돼요'}</span>`;
    }
  }
  const apply2 = $('#faceApply2');
  if (apply2) apply2.disabled = gmode === 'none' || detecting;
  // ── 3단계: 이 장면 상태
  const ph = facePhoto();
  const e = effectiveFace(ph ? ph.id : null);
  const ov = sceneFaceOverride(ph ? ph.id : null);
  const badge3 = $('#faceApplied3');
  const faceN = ph ? (P.faces[ph.id] || []).length : 0;
  if (badge3) {
    if (!ph) { badge3.hidden = true; badge3.innerHTML = ''; }
    else if (e.mode === 'none') {
      badge3.hidden = false; badge3.className = 'face-applied none';
      badge3.innerHTML = `<b>${ov ? '이 장면은 원본 그대로' : '원본 그대로'}</b><span>가면·스티커·블러를 고르면 이 장면 얼굴을 가려요</span>`;
    } else {
      badge3.hidden = false; badge3.className = 'face-applied ok';
      badge3.innerHTML = `<svg><use href="#i-check"/></svg><b>이 장면: ${esc(faceDisplayName(e))} 적용됨</b><span>${detecting ? '얼굴 찾는 중…' : (ov ? '이 장면만 따로 정함' : '2단계 전체 설정 따름')} · 얼굴 ${faceN}곳</span>`;
    }
  }
  const hint = $('#faceHint');
  if (hint) {
    hint.textContent = msg ? msg : (e.mode === 'none'
      ? '가면·스티커·블러를 고르면 이 장면만 따로 가려요. 전체 설정은 2단계에서 바꿔요.'
      : (detecting ? '얼굴 찾는 중…' : (faceN ? '사진 위를 끌거나 화살표로 가면 위치를 옮기고, 크기를 바꿀 수 있어요.' : '얼굴을 찾지 못했어요. “얼굴 위치·크기 조정”에서 가릴 곳을 눌러 정해 보세요.')));
  }
  const apply3 = $('#faceApply3'); if (apply3) apply3.disabled = !ph || detecting;
}

/** 얼굴 감지용 사진 읽기 — 12장 LRU 캐시와 따로, 캐시에 있으면 바로, 없으면 <img>로 읽는다.
 *  (아이폰 사파리에서 createImageBitmap이 실패해도 감지가 멈추지 않게 독립 경로를 둔다) */
async function loadPhotoForFace(ph) {
  try {
    const c = photoImg(ph);
    if (c && (c.naturalWidth || c.width) && (c.naturalHeight || c.height)) return c;
  } catch (e) { /* noop */ }
  try { return await loadImage(ph.src); } catch (e) { return null; }
}
function faceTimeout(p, ms, msg) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
}
function setFaceProgress(done, total) {
  faceProgDone = done; faceProgTotal = total;
  const box = $('#faceProg'); if (!box) return;
  box.hidden = !(detecting && total > 0);
  const bar = $('#faceProgBar'); if (bar) bar.style.width = `${total ? Math.round((done / total) * 100) : 0}%`;
}
function stopFaceProgress() {
  faceProgDone = 0; faceProgTotal = 0;
  const box = $('#faceProg'); if (box) box.hidden = true;
}
/** 감지 결과(boxes, 픽셀 기준)를 P.faces[사진]에 저장할 0~1 좌표로 바꾼다 */
function faceBoxesToNorm(boxes, iw, ih) {
  return boxes.map((b) => {
    const o = {
      x: clamp(b.x / iw, 0, 1), y: clamp(b.y / ih, 0, 1),
      w: clamp(b.w / iw, 0.02, 1), h: clamp(b.h / ih, 0.02, 1),
    };
    if (b.score != null) o.score = +(+b.score).toFixed(2);
    if (Array.isArray(b.eyes) && b.eyes.length === 2) {
      o.eyes = b.eyes.map((e) => ({ x: clamp(e.x / iw, 0, 1), y: clamp(e.y / ih, 0, 1) }));
    }
    return o;
  });
}
/** 2단계 사진 스트립 — 한 사진 카드의 배지·밝기만 바로 갱신 (감지 진행 중 표시용) */
function updateStripCardBadge(ph) {
  const box = $('#faceStrip2'); if (!box || !ph) return;
  const card = box.querySelector(`[data-fstrip="${CSS.escape(ph.id)}"]`); if (!card) return;
  const badge = card.querySelector('.fstrip-badge');
  const fs = P.faces[ph.id] || [];
  const e = effectiveFace(ph.id);
  const ov = !!sceneFaceOverride(ph.id);
  if (badge) {
    if (ov) { badge.textContent = '따로'; badge.className = 'fstrip-badge own'; }
    else if (fs.length) { badge.textContent = `얼굴 ${fs.length}`; badge.className = 'fstrip-badge'; }
    else if (ph.origin === 'sample') { badge.textContent = '샘플'; badge.className = 'fstrip-badge none'; }
    else if (e.mode === 'none') { badge.textContent = ''; badge.className = 'fstrip-badge'; }
    else { badge.textContent = '없음'; badge.className = 'fstrip-badge none'; }
  }
  card.classList.toggle('own', ov);
  card.classList.toggle('dim', e.mode === 'none' || !fs.length);
}
/** 모달이 열려 있는 사진의 감지가 막 끝났으면 그 자리에서 얼굴을 반영한다 */
function refreshFeIfPhoto(ph) {
  if (!S.fe || !ph || S.fe.phId !== ph.id) return false;
  if (S.fe.faces.length) { renderFaceEditor(); return false; }
  const found = P.faces[ph.id] || [];
  if (found.length && !S.fe.userEdited) {
    S.fe.faces = JSON.parse(JSON.stringify(found)); S.fe.sel = 0;
    sizeFacePosCanvas(); renderFeControls(); renderFaceEditor();
    return true;
  }
  renderFaceEditor();
  return false;
}

/** 사진들에서 얼굴을 찾아 좌표(faces)를 저장한다. 미리보기·영상은 저장된 좌표만 그린다.
 *  여러 명이 있는 사진은 타일로 나눠 찾는다(face.js). 찾은 결과가 빈 사진도 P.faces[id]=[] 로 남겨 다시 안 찾는다.
 *  force=true 면 이미 찾은 사진도 지우고 다시 찾는다. */
async function detectFaces(photos, quiet, force) {
  if (detecting) {
    // 감지 중에 모달에서 특정 사진을 열면 그 사진을 다음 차례로 당긴다
    if (photos && photos.length) photos.forEach((ph) => { if (ph && ph.id && !fePriority.includes(ph.id)) fePriority.push(ph.id); });
    return detectingP;
  }
  const all = (photos || getPool(P).all).filter((ph) => ph && ph.origin !== 'sample');
  if (force) all.forEach((ph) => { delete P.faces[ph.id]; });
  const needsWork = (ph) => {
    if (!hasOwn(P.faces, ph.id)) return true;
    if ((P.faceVer || 0) < FACE_VER) return true;   // 예전 버전 캐시는 얼굴 0곳이어도 한 번 다시 찾는다
    return false;
  };
  const todo = all.filter(needsWork);
  if (!todo.length) {
    if ((P.faceVer || 0) < FACE_VER) { P.faceVer = FACE_VER; S.dirty = true; }
    setFaceNote(); S.dirty = true; scheduleFaceStrip(0);
    return;
  }
  detecting = true;
  fePriority = [];
  setFaceNote('얼굴 감지 준비 중… 처음 한 번만 모델(약 4.5MB)을 받아 저장해요. 느린 네트워크에서는 잠시 걸려요');
  setFaceProgress(0, todo.length);
  detectingP = (async () => {
    let foundPhotos = 0, foundFaces = 0, failed = 0;
    const failedList = [];
    try {
      await F.ensure();
      const runOne = async (ph) => {
        const img = await loadPhotoForFace(ph);
        if (!img) return { ok: false };
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        if (!iw || !ih) return { ok: false };
        const boxes = await faceTimeout(F.detectFaces(img), 30000, 'detect_timeout');
        P.faces[ph.id] = faceBoxesToNorm(boxes, iw, ih);
        return { ok: true, n: boxes.length };
      };
      for (let i = 0; i < todo.length; i++) {
        // 영상 녹화 중에는 얼굴 감지를 잠시 멈춘다 (캔버스·CPU를 녹화에 내주고 메모리 부담을 줄인다)
        while (S.exporting) await new Promise((r) => setTimeout(r, 400));
        // 모달에서 연 사진이 있으면 그 사진을 먼저 처리한다
        if (fePriority.length) {
          const pid = fePriority.shift();
          const j = todo.findIndex((p, k) => k >= i && p.id === pid);
          if (j > i) { const tmp = todo[i]; todo[i] = todo[j]; todo[j] = tmp; }
        }
        const ph = todo[i];
        setFaceNote(`얼굴 찾는 중… ${i + 1}/${todo.length}장 · 지금까지 ${foundPhotos}장 ${foundFaces}곳`);
        setFaceProgress(i, todo.length);
        try {
          const r = await runOne(ph);
          if (!r.ok) { failed++; failedList.push(ph); }
          else { if (r.n) { foundPhotos++; foundFaces += r.n; } updateStripCardBadge(ph); refreshFeIfPhoto(ph); }
        } catch (e) { failed++; failedList.push(ph); /* 한 장 실패는 건너뛰고 계속 */ }
        setFaceProgress(i + 1, todo.length);
        S.dirty = true;
        await new Promise((r) => setTimeout(r, 0));   // 화면이 멈추지 않게
      }
      // 실패한 사진은 새로 읽어 한 번 더 시도한다(일시적인 메모리·디코딩 오류 대비)
      if (failedList.length) {
        const again = failedList.slice();
        for (let k = 0; k < again.length; k++) {
          const ph = again[k];
          setFaceNote(`얼굴 다시 확인 중… ${k + 1}/${again.length}장`);
          try {
            const r = await runOne(ph);
            if (r.ok) { failed--; if (r.n) { foundPhotos++; foundFaces += r.n; } updateStripCardBadge(ph); refreshFeIfPhoto(ph); }
          } catch (e) { /* 여전히 실패 — 키를 남기지 않아 다음에 또 시도한다 */ }
          S.dirty = true;
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      P.faceVer = FACE_VER;   // 방문을 마쳤다 — 실패한 사진은 키가 없어 다음 호출 때 다시 시도된다
      S.dirty = true; changed();
      window.__lastFace = { photos: todo.length, found: foundPhotos, faces: foundFaces, failed, covered: Object.keys(P.faces).length, faceVer: P.faceVer, boxes: JSON.parse(JSON.stringify(P.faces)) };
      if (!quiet) toast(foundPhotos ? `사진 ${foundPhotos}장에서 얼굴 ${foundFaces}곳을 찾았어요.` : '얼굴을 찾지 못했어요. 사진을 눌러 가릴 곳을 직접 정할 수 있어요.', foundPhotos ? 'ok' : '');
    } catch (e) {
      toast('얼굴 자동 감지를 불러오지 못했어요(네트워크 지연 등). 사진을 눌러 가릴 곳을 직접 정하거나 “얼굴 다시 찾기”를 눌러 보세요.', 'err');
    } finally {
      detecting = false; detectingP = null; fePriority = [];
      stopFaceProgress();
      setFaceNote(); renderFaceUI(); renderFaceEditor(); scheduleFaceStrip(0); S.dirty = true;
    }
  })();
  return detectingP;
}
/** 2단계 · 전체 사진 공통 가리기 방식 (고르는 즉시 반영) */
function setFaceMode(mode) {
  const m = ['none', 'sticker', 'mask', 'blur'].includes(mode) ? mode : 'none';
  if (P.face.mode === m) return;
  P.face.mode = m;
  S.tlSig = '';
  renderFaceUI(); renderFaceEditor(); changed(); S.dirty = true;
  if (m !== 'none') detectFaces(undefined, true);
}
/** 2단계 초록 버튼 — 전체 사진에 얼굴 가리기를 적용(감지 끝까지 기다린 뒤 저장 + 토스트) */
async function applyFaceAll() {
  const gmode = P.face.mode || 'none';
  if (gmode === 'none') { toast('가면·스티커·블러 중 하나를 먼저 고르세요.', ''); return; }
  if (detecting) await detectingP;
  await detectFaces(undefined, true);
  if (detecting) await detectingP;
  renderFaceUI(); S.dirty = true; saveNow();
  const name = faceDisplayName({ mode: gmode, id: gmode === 'mask' ? P.face.mask : gmode === 'sticker' ? P.face.sticker : '' });
  const st = faceStats();
  toast(st.faces ? `${name} 설정이 적용됐어요! 얼굴 ${st.faces}곳` : `${name} 설정을 적용했어요. 얼굴을 찾지 못하면 사진을 눌러 직접 정해 주세요.`, st.faces ? 'ok' : '');
}
/** 3단계 · 이 장면만 따로 가리기 방식 */
function setSceneFaceMode(mode) {
  const ph = facePhoto(); if (!ph) return;
  const m = ['inherit', 'none', 'mask', 'sticker', 'blur'].includes(mode) ? mode : 'inherit';
  if (m === 'inherit') delete P.faceScenes[ph.id];
  else {
    const cur = P.faceScenes[ph.id] || {};
    P.faceScenes[ph.id] = {
      mode: m,
      mask: E.MASK_STICKERS.some((s) => s.id === cur.mask) ? cur.mask : (P.face.mask || 'venetian'),
      sticker: E.FACE_STICKERS.some((s) => s.id === cur.sticker) ? cur.sticker : (P.face.sticker || 'smile'),
      dx: +cur.dx || 0, dy: +cur.dy || 0, scale: +cur.scale || 1,
    };
  }
  S.tlSig = '';
  renderFaceUI(); renderFaceEditor(); changed(); S.dirty = true; scheduleFaceStrip();
  if (m === 'mask' || m === 'sticker' || m === 'blur') detectFaces([ph], true);
}
/** 3단계 초록 버튼 — 이 장면에 적용(감지 확인 + 저장 + 토스트) */
async function applyFaceScene() {
  const ph = facePhoto(); if (!ph) return;
  const e = effectiveFace(ph.id);
  if (e.mode !== 'none') {
    if (detecting) await detectingP;
    await detectFaces([ph], true);
    if (detecting) await detectingP;
  }
  changed(); saveNow(); renderFaceUI(); renderFaceEditor(); S.dirty = true; scheduleFaceStrip(0);
  if (e.mode === 'none') toast('이 장면은 원본 그대로 두었어요.', '');
  else toast(`이 장면에 ${faceDisplayName(e)} 적용됐어요!`, 'ok');
}
function setWatermark(on) {
  P.design.watermark = !!on;
  renderFaceUI(); changed(); S.dirty = true;
  scheduleThumbs(true);
  if (stepIs(4)) renderExportInfo();
  if (P.design.watermark) toast('오른쪽 아래에 워터마크를 넣어요. 문구를 비우면 “쇼츠픽 Pro”가 들어갑니다.', 'ok');
}

/* ── 2단계 · 사진(장면)별 얼굴 가리기 미리보기 ──
   사진마다 작은 미리보기 카드에 실제 가리기 결과를 그려 보여 주고, 누르면 그 사진의 얼굴 편집 모달이 열린다. */
let stripTimer = 0;
let stripSeq = 0;
function scheduleFaceStrip(delay = 140) { clearTimeout(stripTimer); stripTimer = setTimeout(renderFaceStrip, delay); }
async function renderFaceStrip() {
  const box = $('#faceStrip2');
  if (!box || !P) return;
  const items = getPool(P).all.slice(0, MAX_PHOTOS);
  const seq = ++stripSeq;
  const title = $('#faceStripTitle');
  if (title) title.innerHTML = items.length
    ? `장면(사진)별 얼굴 가리기 <span class="h3-note">· 사진 ${items.length}장 · 옆으로 넘겨 고르세요 · 사진을 누르면 그 사진만 따로 바꿀 수 있어요</span>`
    : '장면(사진)별 얼굴 가리기';
  if (!items.length) { box.innerHTML = '<p class="muted small strip-empty">사진을 넣으면 사진마다 얼굴 가리기 결과를 여기서 바로 볼 수 있어요.</p>'; return; }
  box.innerHTML = items.map((ph, i) => `<button type="button" class="fstrip-card" data-fstrip="${esc(ph.id)}" aria-label="사진 ${i + 1} 얼굴 가리기 편집">
      <canvas width="96" height="96" data-fcv="${esc(ph.id)}" aria-hidden="true"></canvas>
      <span class="fstrip-badge"></span><span class="fstrip-no">${i + 1}</span></button>`).join('');
  for (let i = 0; i < items.length; i++) {
    if (seq !== stripSeq) return;
    const ph = items[i];
    let img = null;
    try { img = await loadImage(thumbSrc(ph)); } catch (e) { img = null; }
    if (!img || seq !== stripSeq) continue;
    const cv = box.querySelector(`[data-fcv="${CSS.escape(ph.id)}"]`);
    if (!cv) continue;
    const ctx = cv.getContext('2d');
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const k = Math.max(96 / iw, 96 / ih);
    const dw = iw * k, dh = ih * k, dx = (96 - dw) / 2, dy = (96 - dh) / 2;
    ctx.clearRect(0, 0, 96, 96);
    ctx.drawImage(img, dx, dy, dw, dh);
    const e = effectiveFace(ph.id);
    const fs = P.faces[ph.id] || [];
    if (e.mode !== 'none') {
      for (const f of fs) {
        const fx = dx + f.x * dw, fy = dy + f.y * dh, fw = f.w * dw, fh = f.h * dh;
        const adj = faceOwnAdj(f) || (e.ov ? faceAdj(e.ov) : null);
        try { E.drawFaceCover(ctx, e.mode, e.id, img, f, fx, fy, fw, fh, adj); } catch (err) { /* noop */ }
      }
    }
    updateStripCardBadge(ph);
  }
}

/* ── 얼굴 위치·크기 · 이 사진만 편집 모달 (2단계 사진 카드 / 3단계 “얼굴 위치·크기 조정”) ──
   작업본(S.fe)에서 얼굴 하나를 골라 끌기·화살표·크기 슬라이더로 옮기고, 빈 곳을 눌러 가릴 곳을 추가한다.
   초록 “✓ 이 장면에 적용”을 누르면 P.faces[사진] 과 P.faceScenes[사진] 에 저장한다. 취소하면 아무것도 바꾸지 않는다. */
function feEff() {
  if (!S.fe) return { mode: 'none', id: '' };
  const m = S.fe.ovMode;
  if (m === 'inherit') {
    const g = P.face.mode || 'none';
    return { mode: g, id: g === 'mask' ? (P.face.mask || 'venetian') : g === 'sticker' ? (P.face.sticker || 'smile') : '' };
  }
  if (m === 'mask') return { mode: 'mask', id: S.fe.ovMask };
  if (m === 'sticker') return { mode: 'sticker', id: S.fe.ovSticker };
  if (m === 'blur') return { mode: 'blur', id: '' };
  return { mode: 'none', id: '' };
}
let feHistoryPushed = false;      // 모달을 열 때 브라우저 기록을 한 칸 쌓았다 — 뒤로가기로 닫기 위해
let feBackdropDown = false;
function fePhotoList() { return getPool(P).all.slice(0, MAX_PHOTOS); }
function feLoadPhoto(photoId) {
  const ph = (photoId && findPhoto(P, photoId)) || facePhoto();
  if (!ph) return false;
  const ov = sceneFaceOverride(ph.id);
  const img = photoImg(ph);
  const iw = img ? (img.naturalWidth || img.width) : 1, ih = img ? (img.naturalHeight || img.height) : 1;
  const faces = JSON.parse(JSON.stringify(P.faces[ph.id] || []));
  S.fe = {
    phId: ph.id, ovMode: ov ? ov.mode : 'inherit',
    ovMask: (ov && E.MASK_STICKERS.some((s) => s.id === ov.mask)) ? ov.mask : (P.face.mask || 'venetian'),
    ovSticker: (ov && E.FACE_STICKERS.some((s) => s.id === ov.sticker)) ? ov.sticker : (P.face.sticker || 'smile'),
    faces, sel: faces.length ? 0 : -1, aspect: iw / Math.max(1, ih), userEdited: false, imgDirect: null, _imgWait: false,
  };
  return true;
}
/** 열려 있는 모달의 작업본을 지금 사진(P.faces[사진] · P.faceScenes[사진])에 저장한다.
 *  바꾼 것이 없으면 기존 값을 그대로 둔다(얼굴 0곳 사진에 빈 배열을 새로 쓰지 않는다). */
function feWriteBack() {
  if (!S.fe) return null;
  const ph = findPhoto(P, S.fe.phId);
  if (!ph) return null;
  if (S.fe.faces.length || hasOwn(P.faces, ph.id)) {
    const faces = S.fe.faces.map((f) => {
      const o = { x: f.x, y: f.y, w: f.w, h: f.h };
      if (Array.isArray(f.eyes) && f.eyes.length === 2) o.eyes = f.eyes.map((e) => ({ x: +e.x, y: +e.y }));
      if (f.score != null) o.score = f.score;
      const a = f.adj;
      if (a && (Math.abs(+a.x || 0) > 1e-4 || Math.abs(+a.y || 0) > 1e-4 || Math.abs((+a.s || 1) - 1) > 1e-4)) {
        o.adj = { x: Math.round((+a.x || 0) * 1000) / 1000, y: Math.round((+a.y || 0) * 1000) / 1000, s: Math.round((+a.s || 1) * 100) / 100 };
      }
      return o;
    });
    P.faces[ph.id] = faces;
  }
  const fe = feEff();
  const gm = P.face.mode || 'none';
  const sameAsGlobal = S.fe.ovMode === 'inherit'
    || (fe.mode === gm && fe.mode !== 'mask' && fe.mode !== 'sticker')
    || (fe.mode === 'mask' && gm === 'mask' && fe.id === (P.face.mask || 'venetian'))
    || (fe.mode === 'sticker' && gm === 'sticker' && fe.id === (P.face.sticker || 'smile'));
  if (sameAsGlobal) delete P.faceScenes[ph.id];
  else P.faceScenes[ph.id] = {
    mode: fe.mode,
    mask: fe.mode === 'mask' ? fe.id : (P.face.mask || 'venetian'),
    sticker: fe.mode === 'sticker' ? fe.id : (P.face.sticker || 'smile'),
    dx: 0, dy: 0, scale: 1,
  };
  return { ph, fe, faces: P.faces[ph.id] || [] };
}
/** 모달이 열린 상태에서 다른 사진으로 옴긴다 — 지금 사진의 수정 내용을 저장하고 그 사진을 연다 */
function feGoto(photoId) {
  if (!S.fe) return false;
  const ph = findPhoto(P, photoId);
  if (!ph || ph.id === S.fe.phId) return false;
  feWriteBack();
  if (!feLoadPhoto(ph.id)) return false;
  S.tlSig = ''; changed();
  renderFeControls(); renderFaceEditor();
  requestAnimationFrame(() => { sizeFacePosCanvas(); renderFaceEditor(); });
  maybeAutoDetectFe();
  return true;
}
function feStepPhoto(d) {
  if (!S.fe) return;
  const list = fePhotoList();
  const i = list.findIndex((x) => x.id === S.fe.phId);
  const j = clamp(i + d, 0, list.length - 1);
  if (j !== i && list[j]) feGoto(list[j].id);
}
/** 모달로 연 사진에 아직 감지 결과가 없으면 그 사진부터 바로 찾는다 */
function maybeAutoDetectFe() {
  if (!S.fe) return;
  const ph = findPhoto(P, S.fe.phId); if (!ph) return;
  if (ph.origin === 'sample') return;
  if (S.fe.faces.length) return;
  if (hasOwn(P.faces, ph.id) && (P.faceVer || 0) >= FACE_VER) return;   // 이미 찾아봤다
  if (feEff().mode === 'none') return;
  detectFaces([ph], true).then(() => {
    if (!S.fe || S.fe.phId !== ph.id) return;
    if (S.fe.faces.length) { renderFaceEditor(); return; }
    const found = P.faces[ph.id] || [];
    if (found.length) { S.fe.faces = JSON.parse(JSON.stringify(found)); S.fe.sel = 0; sizeFacePosCanvas(); renderFeControls(); }
    renderFaceEditor();
  });
}
function ensureFacePosOpen() {
  const dlg = $('#facePos');
  if (dlg && !dlg.open) {
    if (dlg.showModal) { try { dlg.showModal(); } catch (err) { dlg.setAttribute('open', ''); } }
    else dlg.setAttribute('open', '');
  }
  // 아이폰 사파리의 뒤로가기(스와이프)로도 모달만 닫히게 기록을 한 칸 쌓아 둔다
  if (!feHistoryPushed) {
    try { history.pushState({ spFacePos: 1 }, ''); feHistoryPushed = true; } catch (e) { /* noop */ }
  }
}
function openFacePos(photoId) {
  const ph = (photoId && findPhoto(P, photoId)) || facePhoto();
  if (!ph) return;
  // 이미 모달이 열려 있으면 그 사진의 작업본을 저장하고 다른 사진으로 넘어간다
  if (S.fe) { if (feGoto(ph.id)) { ensureFacePosOpen(); } return; }
  if (!feLoadPhoto(ph.id)) return;
  ensureFacePosOpen();
  renderFeControls(); renderFaceEditor();
  requestAnimationFrame(() => { sizeFacePosCanvas(); renderFaceEditor(); });
  maybeAutoDetectFe();
}
function closeFacePos(skipHistory) {
  const dlg = $('#facePos');
  if (!S.fe && !(dlg && dlg.open)) return;
  S.fe = null;
  if (dlg && dlg.open) { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
  feBackdropDown = false;
  if (feHistoryPushed) {
    feHistoryPushed = false;
    if (!skipHistory) { try { history.back(); } catch (e) { /* noop */ } }
  }
  renderFaceUI(); S.dirty = true; scheduleFaceStrip(0);
}
function sizeFacePosCanvas() {
  const c = $('#facePosCanvas'); if (!c || !S.fe) return;
  const ph = findPhoto(P, S.fe.phId); if (!ph) return;
  const img = photoImg(ph) || S.fe.imgDirect;
  const iw = (img && (img.naturalWidth || img.width)) || 1, ih = (img && (img.naturalHeight || img.height)) || 1;
  if (img) S.fe.aspect = iw / Math.max(1, ih);
  const dlg = $('#facePos');
  const sw = Math.max(140, (dlg && dlg.clientWidth ? dlg.clientWidth - 26 : Math.min(360, window.innerWidth - 40)));
  // 화면 높이에서 제목·사진 이동 줄·방식 버튼·모양 줄·화살표·슬라이더·버튼 자리(약 520px)를 뺀 만큼만 사진이 커진다
  const sh = Math.max(120, window.innerHeight - (window.innerWidth < 700 ? 520 : 480));
  const k = Math.min(sw / iw, sh / ih);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.style.width = `${Math.round(iw * k)}px`; c.style.height = `${Math.round(ih * k)}px`;
  c.width = Math.max(1, Math.round(iw * k * dpr)); c.height = Math.max(1, Math.round(ih * k * dpr));
}
/** 얼굴 하나가 화면에 그려지는(옮김·크기 보정을 반영한) 상자 — 캔버스 px */
function feFaceBox(f, fx, fy, fw, fh) {
  const a = faceOwnAdj(f) || (S.fe && S.fe.legacyAdj) || { x: 0, y: 0, s: 1 };
  const cx = fx + fw / 2 + a.x * fw, cy = fy + fh / 2 + a.y * fh;
  return { x: cx - (fw * a.s) / 2, y: cy - (fh * a.s) / 2, w: fw * a.s, h: fh * a.s, cx, cy };
}
function renderFeControls() {
  if (!S.fe) return;
  $$('#feModeSeg [data-femode]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.femode === S.fe.ovMode)));
  const fe = feEff();
  const shapes = $('#feShapes');
  if (shapes) {
    if (fe.mode === 'mask') {
      shapes.hidden = false;
      if (shapes.dataset.kind !== 'mask') {
        shapes.dataset.kind = 'mask';
        shapes.innerHTML = E.MASK_STICKERS.map((s) => `<button type="button" role="radio" data-femask="${s.id}" aria-checked="false" aria-label="${s.name}" title="${s.name}"><canvas width="64" height="64" data-stk="${s.id}" aria-hidden="true"></canvas><span class="stk-name">${esc(s.short || s.name)}</span></button>`).join('');
      }
      $$('#feShapes [data-femask]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.femask === S.fe.ovMask)));
    } else if (fe.mode === 'sticker') {
      shapes.hidden = false;
      if (shapes.dataset.kind !== 'sticker') {
        shapes.dataset.kind = 'sticker';
        shapes.innerHTML = E.FACE_STICKERS.map((s) => `<button type="button" role="radio" data-festicker="${s.id}" aria-checked="false" aria-label="${s.name} 스티커" title="${s.name}"><canvas width="64" height="64" data-stk="${s.id}" aria-hidden="true"></canvas><span class="stk-name">${esc(s.short || s.name)}</span></button>`).join('');
      }
      $$('#feShapes [data-festicker]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.festicker === S.fe.ovSticker)));
    } else { shapes.hidden = true; shapes.dataset.kind = ''; shapes.innerHTML = ''; }
    paintStickerButtons();
  }
  const list = fePhotoList();
  const li = list.findIndex((x) => x.id === S.fe.phId);
  const idx = li >= 0 ? li : Math.max(0, P.photos.findIndex((x) => x.id === S.fe.phId));
  const sub = $('#facePosSub');
  if (sub) sub.textContent = `${idx + 1}번 사진 · ${fe.mode === 'none' ? '원본 그대로' : faceDisplayName(fe)}${S.fe.faces.length ? ` · 가린 곳 ${S.fe.faces.length}곳` : ''} — 사진을 끌면 고른 가린 곳이 옮겨지고, 빈 곳을 누르면 가릴 곳이 추가돼요.`;
  const cnt = $('#facePosCount');
  if (cnt) cnt.textContent = `${(li >= 0 ? li : idx) + 1} / ${list.length || 1}`;
  const prevB = $('#facePosPrev'); if (prevB) prevB.disabled = li <= 0;
  const nextB = $('#facePosNext'); if (nextB) nextB.disabled = li < 0 || li >= list.length - 1;
  const f = S.fe.faces[S.fe.sel];
  const s = f && f.adj ? (+f.adj.s || 1) : 1;
  const sl = $('#facePosScale'); if (sl) { sl.value = Math.round(s * 100); sl.disabled = !f || fe.mode === 'none' || fe.mode === 'blur'; }
  const lab = $('#facePosScaleLabel'); if (lab) lab.textContent = `${Math.round(s * 100)}%`;
  const del = $('#feDelete'); if (del) del.disabled = !f;
  const arrows = $$('.fpm-arrows [data-mv]'); arrows.forEach((b) => { b.disabled = !f; });
  const clr = $('#facePosClear'); if (clr) clr.disabled = !S.fe.faces.length;
}
/** 편집 모달 캔버스에 사진과 (작업본 기준) 가면·스티커를 그린다 — 열려 있을 때만 */
function renderFaceEditor() {
  const c = $('#facePosCanvas'); const dlg = $('#facePos');
  if (!c || !dlg || !dlg.open || !S.fe) return;
  const ph = findPhoto(P, S.fe.phId); if (!ph) return;
  const img = photoImg(ph) || S.fe.imgDirect;
  if (!img) {
    renderFeControls();
    // 캐시에 없는 사진이면 다 풀린 뒤 다시 그린다 (아이폰에서 모달이 빈 채로 남지 않게)
    if (!S.fe._imgWait) {
      S.fe._imgWait = true;
      photoReady(ph).then(async (im) => {
        if (!S.fe || S.fe.phId !== ph.id) return;
        if (!im) { try { im = await loadImage(ph.src); } catch (e) { im = null; } }
        if (!S.fe || S.fe.phId !== ph.id) return;
        S.fe._imgWait = false;
        if (im) S.fe.imgDirect = im;
        sizeFacePosCanvas(); renderFaceEditor();
      }).catch(() => { if (S.fe) S.fe._imgWait = false; });
    }
    return;
  }
  S.fe._imgWait = false;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  S.fe.aspect = iw / Math.max(1, ih);
  const ctx = c.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  const k = Math.min(c.width / iw, c.height / ih), dw = iw * k, dh = ih * k, dx = (c.width - dw) / 2, dy = (c.height - dh) / 2;
  c._fit = { dx, dy, dw, dh };
  ctx.drawImage(img, dx, dy, dw, dh);
  const fe = feEff();
  S.fe.legacyAdj = null;
  S.fe.faces.forEach((f, i) => {
    const fx = dx + f.x * dw, fy = dy + f.y * dh, fw = f.w * dw, fh = f.h * dh;
    const a = faceOwnAdj(f) || { x: 0, y: 0, s: 1 };
    const selNow = i === S.fe.sel;
    ctx.save();
    // 가린 곳 상자 — 실제 가리개가 그려지는 자리 (옮김·크기 반영)
    const bx = feFaceBox(f, fx, fy, fw, fh);
    ctx.strokeStyle = selNow ? 'rgba(200,247,81,1)' : 'rgba(200,247,81,.55)';
    ctx.lineWidth = Math.max(selNow ? 2.4 : 1.5, c.width / (selNow ? 220 : 320));
    ctx.setLineDash(selNow ? [] : [7, 5]);
    ctx.strokeRect(bx.x, bx.y, bx.w, bx.h);
    ctx.setLineDash([]);
    if (fe.mode === 'mask' || fe.mode === 'sticker') E.drawFaceCover(ctx, fe.mode, fe.id, img, f, fx, fy, fw, fh, a);
    else if (fe.mode === 'blur') E.drawFaceCover(ctx, 'blur', '', img, f, fx, fy, fw, fh, null);
    // 눈 위치 표시(작은 점) — 가면이 눈을 덮는지 확인용
    if (Array.isArray(f.eyes) && f.eyes.length === 2 && fe.mode !== 'blur' && fe.mode !== 'none') {
      const r = Math.max(3, c.width / 110);
      ctx.fillStyle = selNow ? 'rgba(6,195,154,.95)' : 'rgba(6,195,154,.55)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      f.eyes.forEach((e) => { ctx.beginPath(); ctx.arc(dx + e.x * dw, dy + e.y * dh, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
    }
    if (selNow) {
      ctx.fillStyle = '#0B0E13'; ctx.strokeStyle = '#C8F751'; ctx.lineWidth = 2;
      const lx = bx.x + 4, ly = bx.y + 4;
      ctx.beginPath(); ctx.arc(lx + 9, ly + 9, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#C8F751'; ctx.font = `800 13px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), lx + 9, ly + 10);
    }
    ctx.restore();
  });
  if (!S.fe.faces.length) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,10,14,.55)'; ctx.fillRect(dx, dy, dw, dh);
    const feNow = feEff();
    const needDetect = detecting && !hasOwn(P.faces, S.fe.phId);
    const lines = needDetect ? ['얼굴을 찾는 중이에요…']
      : feNow.mode === 'none' ? ['위에서 가면·스티커·블러를 고르고', '사진을 눌러 가릴 곳을 정하세요']
      : ['사진을 한 번 눌러 가릴 곳을 정하세요'];
    // 캔버스는 기기 픽셀(dpr 포함) 크기다 — 글자 크기와 줄 간격을 모두 그 기준으로 계산해야 겹치지 않는다
    const maxTextW = dw * 0.9;
    let fs = Math.max(16, Math.round(c.width / 24));
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${fs}px system-ui, -apple-system, sans-serif`;
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (widest > maxTextW) { fs = Math.max(11, Math.floor(fs * maxTextW / widest)); ctx.font = `700 ${fs}px system-ui, -apple-system, sans-serif`; }
    const lh = fs * 1.35;
    const cy = c.height / 2;
    const y0 = cy - ((lines.length - 1) * lh) / 2;
    // 글자 뒤에 어두운 둥근 판을 깔아 사진 위에서도 또렷하게 읽히게
    const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + fs * 1.0;
    const bh = lh * lines.length + fs * 0.55;
    const bx0 = c.width / 2 - bw / 2, by0 = cy - bh / 2, br = Math.min(18, fs * 0.6);
    ctx.fillStyle = 'rgba(8,10,14,.78)';
    ctx.beginPath();
    ctx.moveTo(bx0 + br, by0);
    ctx.lineTo(bx0 + bw - br, by0); ctx.quadraticCurveTo(bx0 + bw, by0, bx0 + bw, by0 + br);
    ctx.lineTo(bx0 + bw, by0 + bh - br); ctx.quadraticCurveTo(bx0 + bw, by0 + bh, bx0 + bw - br, by0 + bh);
    ctx.lineTo(bx0 + br, by0 + bh); ctx.quadraticCurveTo(bx0, by0 + bh, bx0, by0 + bh - br);
    ctx.lineTo(bx0, by0 + br); ctx.quadraticCurveTo(bx0, by0, bx0 + br, by0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#E9EDF3';
    lines.forEach((l, i) => ctx.fillText(l, c.width / 2, y0 + i * lh));
    ctx.restore();
  }
  renderFeControls();
}
/** 편집 모달에서 얼굴 하나의 표시 상자(캔버스 px) — 끌기 환산에 쓴다 */
function feBoxPx() {
  const c = $('#facePosCanvas'); const f = c && c._fit;
  if (!f || !S.fe) return null;
  const b0 = S.fe.faces[S.fe.sel] || S.fe.faces[0];
  return { fw: (b0 ? b0.w : 0.16) * f.dw, fh: (b0 ? b0.h : 0.16 * S.fe.aspect) * f.dh, f, c };
}
function feSelected() { return S.fe && S.fe.sel >= 0 ? S.fe.faces[S.fe.sel] : null; }
function feEnsureAdj(f) { if (!f.adj) f.adj = { x: 0, y: 0, s: 1 }; return f.adj; }
function nudgeFacePos(dir) {
  if (!S.fe) return;
  const f = feSelected();
  if (!f) return;
  const a = feEnsureAdj(f);
  const step = 0.02;
  if (dir === 'left') a.x -= step;
  if (dir === 'right') a.x += step;
  if (dir === 'up') a.y -= step;
  if (dir === 'down') a.y += step;
  if (dir === 'center') { a.x = 0; a.y = 0; a.s = 1; }
  a.x = clamp(Math.round(a.x * 1000) / 1000, -0.8, 0.8);
  a.y = clamp(Math.round(a.y * 1000) / 1000, -0.8, 0.8);
  renderFaceEditor();
}
function facePosApply() {
  if (!S.fe) return;
  const wb = feWriteBack();
  if (!wb) { closeFacePos(); return; }
  const { fe, faces } = wb;
  closeFacePos();
  S.tlSig = ''; changed(); saveNow(); renderFaceUI(); S.dirty = true; scheduleFaceStrip(0);
  toast(fe.mode === 'none' ? '이 사진은 원본 그대로 두었어요.' : `이 사진에 ${faceDisplayName(fe)} 적용됐어요!${faces.length ? ` · 가린 곳 ${faces.length}곳` : ''}`, fe.mode === 'none' ? '' : 'ok');
}

/* 재생 */
async function play() {
  if (S.playing) { pause(); return; }
  stopPreview();
  const T = tl();
  if (S.time >= T.total - 0.05) S.time = 0;
  S.playing = true; S.needRestart = false; updatePlayBtn(); renderExportPlay();
  await engine.resume();
  let bgm = null;
  try { const b = P.bgm.id === 'none' ? null : await M.getBgmBuffer(P.bgm.id); if (b) bgm = { buffer: b, db: P.bgm.db, fade: P.bgm.fade }; } catch (e) { /* 음악 없이 진행 */ }
  if (!S.playing) return;
  const T2 = tl();
  const vb = voiceBuffers();
  const voices = vb ? T2.scenes.filter((s) => s.i >= 0).map((s) => ({ buffer: vb[s.i], at: s.start })) : [];
  S.session = engine.start({ offset: S.time, total: T2.total, bgm, voices, voiceDb: P.voice.db });
}
function pause() {
  S.playing = false;
  if (S.session) { S.session.stop(); S.session = null; }
  updatePlayBtn();
  renderExportPlay();
  S.dirty = true;
}
function updatePlayBtn() {
  const b = $('#playBtn'); if (!b) return;
  b.innerHTML = icon(S.playing ? 'pause' : 'play');
  b.setAttribute('aria-label', S.playing ? '일시정지 (스페이스)' : '재생 (스페이스)');
}

/* ───────────────────────── 렌더 루프 ───────────────────────── */
const mainCanvas = () => $('#mainCanvas');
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
  applyFaceA();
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
  if (S.step === 3) {
    renderTo(mainCanvas(), S.time);
    $('#timeLabel').textContent = `${fmtT(S.time)} / ${fmtT(T.total)}`;
    const head = $('#tlHead'); head.style.left = `${8 + S.time * S.pps}px`;
    if (S.playing) {
      const box = $('#timeline'), x = S.time * S.pps;
      if (x < box.scrollLeft || x > box.scrollLeft + box.clientWidth - 40) box.scrollLeft = Math.max(0, x - 40);
      const k = E.sceneIndexAt(T, S.time);
      if (k >= 0 && k !== S.sel) { S.sel = k; markTimelineSel(); if (!$('#sceneProp').contains(document.activeElement)) renderSceneProp(); }
    }
  } else if (S.step === 2) {
    const sc = T.scenes[0];
    renderTo($('#designCanvas'), sc ? sc.start + Math.min(0.8, sc.dur / 2) : 0);
  } else if (S.step === 4) {
    if (S.playing) {
      renderTo($('#exportCanvas'), S.time);
      const el = $('#exportTime');
      if (el) el.textContent = `${fmtT(S.time)} / ${fmtT(T.total)}`;
    } else if (!S.result) {
      const sc = T.scenes[0];
      renderTo($('#exportCanvas'), sc ? sc.start + Math.min(0.8, sc.dur / 2) : 0);
    }
  }
}

/* ───────────────────────── 4단계 · 내보내기 ───────────────────────── */
function noVoiceReason() {
  if (P.design.voice === 'none') return '자막만(음성 없음)을 골랐어요.';
  if (!root.apiKey) return 'Gemini API 키가 없어 목소리만 빠집니다. 대본·자막·음악은 그대로 들어가고 저장까지 무료예요.';
  if (!voiceFresh()) return '영상 만들기를 누르면 목소리를 함께 만들어요.';
  return '';
}
function fileStamp() { const d = new Date(); return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}`; }
function formatName(t) {
  const m = String(t || '').toLowerCase();
  if (!m) return '브라우저 기본 형식';
  // 실제로 담긴 코덱까지 보여 준다 (MP4인데 VP9이 들어간 경우가 있어 그대로 알려야 한다)
  if (/mp4/.test(m)) {
    if (/avc1|h264/.test(m)) return 'MP4 (H.264 + AAC)';
    if (/vp9/.test(m)) return 'MP4 (VP9 + Opus)';
    return 'MP4';
  }
  if (/vp9/.test(m)) return 'WebM (VP9 + Opus)';
  if (/vp8/.test(m)) return 'WebM (VP8 + Opus)';
  if (/webm/.test(m)) return 'WebM';
  return t;
}
/* 4단계 미리보기 재생 — 녹화 전에 목소리·음악을 그대로 들어본다 */
function renderExportPlay() {
  const b = $('#exportPlay');
  if (!b || !P) return;
  b.innerHTML = icon(S.playing ? 'pause' : 'play');
  b.setAttribute('aria-label', S.playing ? '미리보기 정지' : '소리까지 미리보기 재생');
  const lab = $('#exportPlayLab');
  if (lab) lab.textContent = S.playing ? '재생 중… (눌러서 정지)' : '소리까지 미리보기';
  const T = tl();
  const t = $('#exportTime');
  if (t) t.textContent = `${fmtT(S.time)} / ${fmtT(T.total)}`;
  const hint = $('#exportPlayHint');
  if (hint) {
    hint.textContent = P.design.voice === 'none' ? '자막만 모드 · 음악만 재생돼요'
      : !root.apiKey ? '키가 없어 음악만 재생돼요'
        : voiceFresh() ? `${speedText()} · 목소리+음악 재생`
          : '목소리를 먼저 만들어 주세요';
  }
}
/** 4단계 상단 박스의 목소리 선택 · 목소리 만들기 · 속도 버튼 상태
   목소리 선택은 자막만 모드에서도 보여 준다 — 여기서 다시 다른 성우로 바꿀 수 있어야 하기 때문이다.
   속도와 만들기 버튼은 목소리를 쓸 때만(그리고 키가 있을 때만) 보여 준다. */
function renderExportTools() {
  const box = $('#exportVoiceTools');
  if (!box || !P) return;
  box.hidden = false;
  const sel = $('#voiceSel4');
  if (sel && sel.value !== P.design.voice) sel.value = P.design.voice;
  const hasVoice = P.design.voice !== 'none';
  const speedRow = $('#pcSpeedRow4');
  if (speedRow) speedRow.hidden = !(hasVoice && !!root.apiKey);
  setSpeed(root.settings.voiceSpeed);
  const btn = $('#voicePrepTop');
  const tx = $('#voicePrepTopTx');
  if (!btn) return;
  // 만들 수 있을 때만 버튼을 보여 준다 — 이미 만든 목소리는 재생 버튼으로 바로 듣는다
  btn.hidden = !(hasVoice && !!root.apiKey && !voiceFresh() && !S.result);
  if (!btn.disabled && tx) tx.textContent = '만들기';
}
async function playExportPreview() {
  if (S.playing) { pause(); return; }
  unlockAudio();
  const T = tl();
  if (!T.scenes.length) { toast('대본이 없어요. 1단계에서 링크나 메모를 넣어 주세요.', 'err'); return; }
  await play();
  renderExportPlay();
}
/* ── 저장: 아이폰은 <a download>가 어디로 가는지 보이지 않는다 ──────────────
   iOS 사파리는 내려받은 파일을 '파일 → 다운로드'에 조용히 넣어 버려서 사용자는 저장이
   안 된 줄 안다. 그래서 아이폰에서는 공유 시트(비디오 저장 · 파일에 저장)를 먼저 띄운다. */
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
const isAndroid = () => /Android/i.test(navigator.userAgent);
function resultFile() {
  const r = S.result;
  if (!r || !r.blob) return null;
  try { return new File([r.blob], r.name, { type: r.blob.type || r.type || 'video/mp4' }); } catch (e) { return null; }
}
/** 아이폰 저장 버튼: 같은 제스처 안에서 곧바로 공유 시트(사진첩에 저장)를 띄우고,
 *  공유가 안 되는 상황이면 파일 앱 다운로드로 넘어간다. (await 전에 파일을 만들고 share 를 호출해야 제스처가 살아 있다) */
function saveResult(e) {
  const r = S.result;
  if (!r) return;
  if (!isIOS()) {
    // 안드로이드·PC: 브라우저 내려받기를 그대로 쓴다(다운로드 폴더·갤러리에 저장)
    toast(isAndroid() ? '영상을 저장했어요. 다운로드 폴더·갤러리에서 확인해 보세요.' : '영상을 내려받았어요. 다운로드 폴더에서 확인해 보세요.', 'ok');
    return;
  }
  if (e && e.preventDefault) e.preventDefault();      // <a download> 기본 동작(안 보이는 다운로드)을 막고 공유 시트를 연다
  const file = resultFile();
  let canShare = false;
  try { canShare = !!(file && navigator.share && (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] }))); } catch (err) { canShare = false; }
  if (canShare) {
    // await 없이 같은 클릭 제스처 안에서 바로 호출 — iOS 는 사용자 제스처 안에서만 공유 시트를 연다
    let sp = null;
    try { sp = navigator.share({ files: [file], title: r.name }); } catch (err) { sp = Promise.reject(err); }
    Promise.resolve(sp)
      .then(() => toast('공유 시트에서 “비디오 저장”을 누르면 사진 앱에, “파일에 저장”을 누르면 파일 앱에 저장돼요.', 'ok'))
      .catch((err) => {
        if (err && (err.name === 'AbortError' || err.code === 20)) return;   // 사용자가 닫았을 뿐
        downloadFallback(r);
        toast(`공유 시트를 열지 못해 파일로 내려받았어요. 저장이 안 되면 영상을 길게 눌러 “비디오 저장”을 골라 주세요. (${(err && err.name) || 'error'})`, 'err');
      });
    return;
  }
  downloadFallback(r);
  toast('아이폰은 파일 앱 → 다운로드 폴더에 저장돼요. 저장이 안 되면 영상을 길게 눌러 “비디오 저장”을 골라 주세요.', 'ok');
}
function downloadFallback(r) {
  try {
    const a = document.createElement('a');
    a.href = r.url; a.download = r.name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { /* noop */ }
}
/** 4단계 상단 목소리 만들기 버튼은 좁다 — 진행률 문구를 짧게 줄여 보여 준다 */
const shortProg = (t) => {
  const pct = /(\d+)%/.exec(String(t || ''));
  if (pct && /만드는 중/.test(t)) return (+pct[1] > 0 && +pct[1] < 100) ? `${pct[1]}%` : '만드는 중';
  return /준비 완료/.test(t) ? '완료' : '만들기';
};
/** 녹화 전에 목소리를 미리 만들어 둔다 → 미리보기에서 소리를 확인할 수 있다
   버튼(#voicePrepTop)과 버튼 글자(#voicePrepTopTx)에 진행률을 바로 보여 준다. */
async function prepVoice() {
  const btn = $('#voicePrepTop');
  if (!btn || btn.disabled) return false;
  if (!root.apiKey) { toast('목소리는 Gemini 키를 넣어야 만들 수 있어요. 오른쪽 위 열쇠에서 무료 키를 넣어 주세요.', 'err'); return false; }
  unlockAudio();
  btn.disabled = true;
  const tx = $('#voicePrepTopTx');
  try {
    await ensureVoice(null, (t) => { if (tx) tx.textContent = shortProg(t); });
    S.tl = null; S.tlSig = ''; S.dirty = true;
    renderExport();
    toast('목소리를 만들었어요. 미리보기 재생 버튼을 누르면 목소리까지 들려요.', 'ok');
    return true;
  } catch (e) {
    toast(e.message || '목소리를 만들지 못했어요.', 'err');
    return false;
  } finally {
    btn.disabled = false;
    renderExportTools();
  }
}
/** 4단계 상단에서 목소리를 바꿨을 때 — 2단계와 같은 design.voice를 고치고,
 *  자막만은 바로 음악+자막으로, 다른 성우는 새 목소리로 만들어 이어서 들려준다. */
async function voiceFromStep4(id) {
  if (!P || !id || id === P.design.voice) return;
  S.voice.stretch = null;
  P.design.voice = id;
  // 2단계 성우 카드·3단계 선택칸도 같은 목소리를 고른 것으로 맞춰 둔다
  syncVoiceControls();
  changed();
  S.tl = null; S.tlSig = ''; S.dirty = true;
  stopPreview(); pause();
  renderExport();
  if (id === 'none') {
    toast('자막만으로 바꿨어요. 음악과 자막으로 그대로 들을 수 있어요.', 'ok');
    return;
  }
  if (!root.apiKey) {
    toast('목소리는 Gemini 키를 넣으면 만들 수 있어요. 지금은 음악과 자막으로 들어가요.');
    return;
  }
  const ok = await prepVoice();            // 새 성우로 만들기 — 진행률은 버튼 글자에 보인다
  if (ok && P && P.design.voice === id && !S.exporting) {
    S.time = 0;
    renderExport();
    playExportPreview();                   // 만든 목소리를 바로 이어서 들려준다
  }
}
/** 기기별 녹화 크기·비트레이트 — 아이폰은 720×1280으로 낮춰 메모리 초과(새로고침)를 막는다 */
function exportSize() {
  const ua = navigator.userAgent;
  const mobile = /iPhone|iPad|iPod|Android/i.test(ua) || (navigator.maxTouchPoints > 1 && /Mac/.test(ua)) || (window.matchMedia('(max-width: 700px)').matches && navigator.maxTouchPoints > 0);
  return mobile
    ? { w: 720, h: 1280, vbps: 3_200_000, abps: 96_000, fps: 30, mobile: true }   // 녹화 조각 메모리를 줄여 3.2Mbps
    : { w: 1080, h: 1920, vbps: 10_000_000, abps: 160_000, fps: 30, mobile: false };
}
/** 녹화 직전에 미리 풀어 둔 사진 비트맵을 모두 돌려준다 (메모리 확보) */
function clearImageCache() {
  for (const [, v] of imgCache) { if (v && v.bmp && v.bmp.close) { try { v.bmp.close(); } catch (e) { /* noop */ } } }
  imgCache.clear();
}
function renderExport() {
  renderExportInfo();
  renderExportPlay();
  const done = !!S.result;
  $('#exportIdle').hidden = S.exporting || done;
  $('#exportRun').hidden = !S.exporting;
  $('#exportDone').hidden = !done;
  $('#resultVideo').hidden = !done;
  $('#exportCanvas').hidden = done;
  $('#exportPrev').classList.toggle('has-video', done);
  $('#exportStale').hidden = !(done && S.result.sig && S.result.sig !== exportSig());
  renderDoneHints();
  renderOGCard();
  updateNextStep();
}
/** 완성 카드의 안내 — 아이폰은 <a download>가 어디로 가는지 보이지 않아 저장 방법을 글로도 알려 준다 */
function renderDoneHints() {
  const hint = $('#doneHint');
  if (!hint) return;
  const r = S.result || {};
  const ios = isIOS();
  const webm = /webm/i.test(r.codecType || r.type || '');
  const mp4 = /mp4/i.test(r.codecType || r.type || '');
  // 저장 버튼 글자 — 아이폰은 공유 시트의 '비디오 저장'(사진첩)으로 바로 이어진다
  const dl = $('#downloadLink');
  if (dl) dl.innerHTML = ios
    ? `${icon('down')}${mp4 ? '사진첩에 저장하기 (MP4)' : '공유 시트로 저장하기'}`
    : `${icon('down')}영상 저장하기`;
  hint.textContent = ios
    ? (mp4
      ? '위 버튼을 누르면 공유 시트가 열려요. “비디오 저장”을 고르면 사진 앱에, “파일에 저장”을 고르면 파일 앱에 저장됩니다.'
      : '위 버튼을 누르면 공유 시트가 열려요. “파일에 저장”으로 저장되고, 사진 앱에 넣으려면 MP4로 다시 만들어 주세요.')
    : '위 영상을 재생해 목소리·자막을 확인하고 저장하세요.';
  const extra = $('#doneHintSub');
  if (extra) {
    const android = isAndroid();
    extra.hidden = !((ios || android) && webm);
    extra.textContent = ios && webm
      ? '아이폰은 WebM을 사진 앱에 넣지 못해요. 사진 앱(앨범)에 저장하려면 사파리에서 MP4로 다시 만들어 주세요.'
      : android && webm ? '갤럭시 기본 갤러리·사진 앱은 WebM을 목록에 안 보여 줄 수 있어요. 다운로드 폴더에서 확인하거나, MP4가 나오는 브라우저(크롬 최신)에서 다시 만들어 주세요.' : '';
  }
  // 녹화가 중간에 멈춘 경우 — 완성이라고만 알리지 않고 길이를 짚어 준다
  const warn = $('#doneWarn');
  if (warn) {
    const exp = r.expected || 0, got = r.dur || 0;
    const short = (got && exp && exp - got > 1.5) || r.early;
    warn.hidden = !short;
    if (short) {
      const gotTxt = got ? `${got.toFixed(1)}초` : '중간';
      warn.textContent = `녹화가 ${gotTxt}에서 멈췄어요(목표 ${exp ? exp.toFixed(1) : '-'}초). 화면을 켜 둔 채 “다시 만들기”로 한 번 더 만들어 주세요.`;
    }
  }
}
/** 하단 버튼 — 4단계에서 영상이 이미 완성됐으면 하단 '영상 만들기'를 숨긴다.
 *  완성 카드의 큰 '영상 저장하기' 하나만 남겨 두 버튼이 헷갈리지 않게 한다. */
function updateNextStep() {
  const b = $('#nextStep');
  if (!b) return;
  if (S.step !== 4) {
    b.hidden = false; b.innerHTML = `다음${icon('right')}`; b.disabled = false;
    return;
  }
  if (S.result) { b.hidden = true; b.disabled = true; b.innerHTML = `${icon('down')}영상 저장하기`; return; }
  b.hidden = false;
  b.innerHTML = `${icon('down')}${S.exporting ? '만드는 중…' : '영상 만들기'}`;
  b.disabled = !!S.exporting;
}
function renderExportInfo() {
  if (!stepIs(4)) return;
  const T = tl();
  const why = noVoiceReason();
  const strong = P.design.voice !== 'none' && root.apiKey && !voiceFresh();
  $('#noVoiceBanner').hidden = !(why && !strong);
  $('#noVoiceWhy').textContent = why && !strong ? ` ${why}` : '';
  const saved = S.result && (S.result.codecType || S.result.type);
  const predicted = M.pickMime();
  const fmt = saved ? formatName(saved) : predicted === null ? '지원 안 됨' : formatName(predicted);
  const fmtNote = saved ? ' · 저장된 파일 기준' : predicted === null ? '' : ' · 저장 예정';
  const bgmName = (!P.bgm.id || P.bgm.id === 'none') ? '없음' : (M.bgmOf(P.bgm.id) || {}).name || P.bgm.id;
  const set = E.setOf(P.design.set);
  const voice = why && !strong ? '<span style="color:#FF8A8C">없음 (음악만)</span>' : `${(M.VOICES.find((v) => v.id === P.design.voice) || {}).name}${voiceFresh() ? ' · 포함' : ` · 함께 생성`}`;
  const tone = P.design.voice !== 'none' && root.apiKey ? `<dt>말하기 톤</dt><dd>${esc(toneLabel())} · 대본 분위기에 맞춰 자동</dd>` : '';
  const ES = exportSize();
  const speedTxt = P.design.voice !== 'none' && root.apiKey ? ` · ${speedText()}` : '';
  $('#exportInfo').innerHTML = `<dt>길이</dt><dd>${fmtT(T.total)} (${T.scenes.length}장면${T.intro ? ' + 인트로 3초' : ''}${T.photoCount ? ` · 사진 ${T.photoCount}장` : ''})</dd>
    <dt>디자인</dt><dd>${esc(set.name)}</dd>
    <dt>목소리</dt><dd>${voice}${speedTxt}</dd>${tone}<dt>배경음악</dt><dd>${esc(bgmName)}</dd>
    <dt>얼굴 가리기</dt><dd>${faceSummaryText()}</dd>
    <dt>워터마크</dt><dd>${P.design.watermark ? `넣기 · ${esc((P.design.watermarkText || '').trim() || '쇼츠픽 Pro')}` : '없음'}</dd>
    <dt>형식</dt><dd>${fmt}${fmtNote} · ${ES.w}×${ES.h} · ${ES.fps}fps (${Math.round(ES.vbps / 1e6)}Mbps)</dd>`;
  if (ES.mobile) $('#exportInfo').insertAdjacentHTML('beforeend', '<dt>안내</dt><dd>아이폰·모바일에서는 녹화가 끊기지 않도록 720×1280으로 저장해요. PC에서는 1080×1920이에요.</dd>');
  // 목소리를 아직 안 만들었으면 4단계 상단 박스에 '목소리 만들기' 버튼과 속도 조절을 보여 준다
  renderExportTools();
  if (saved && /webm/i.test(saved)) $('#exportInfo').insertAdjacentHTML('beforeend', '<dt>안내</dt><dd>이 브라우저에서는 MP4 대신 WebM(VP9)으로 저장했어요. 유튜브·인스타그램에 그대로 올릴 수 있어요.</dd>');
  else if (saved && /mp4/i.test(saved) && !/avc1|h264/i.test(saved)) $('#exportInfo').insertAdjacentHTML('beforeend', '<dt>안내</dt><dd>MP4 안에 VP9 화면이 담겼어요. 아이폰 사진 앱처럼 일부 앱에서는 안 열릴 수 있으니, 그럴 때는 크롬에서 다시 만들면 WebM으로 저장돼요.</dd>');
  else if (!saved && predicted !== null && !/mp4/i.test(predicted)) $('#exportInfo').insertAdjacentHTML('beforeend', '<dt>안내</dt><dd>이 브라우저에서는 MP4 대신 WebM으로 저장돼요. 파일 이름 뒤 확장자(.webm)를 확인하세요.</dd>');
  const can = predicted !== null && !!HTMLCanvasElement.prototype.captureStream;
  $('#exportBtn').disabled = !can || !P.scenes.length;
  if (!can) $('#exportInfo').insertAdjacentHTML('beforeend', '<dt>안내</dt><dd style="color:#FFB3B4">이 브라우저는 영상 녹화를 지원하지 않아요. PC 크롬·엣지를 이용해 주세요.</dd>');
  else if (!P.scenes.length) $('#exportInfo').insertAdjacentHTML('beforeend', '<dt>안내</dt><dd style="color:#FFD9A0">대본이 없어요. 1단계에서 링크·사진·키워드 중 하나를 넣어 주세요.</dd>');
}
function renderOGCard() {
  const c = $('#ogCanvas'); const ctx = c.getContext('2d');
  applyFaceA();
  const pool = getPool(P);
  E.renderOG(ctx, P, A, P.design.introPhotoId || (tl().scenes[0] || {}).photoId || (pool[0] || {}).id);
}
/* 녹화 전 사진 확인 — 예전에는 49장을 모두 미리 풀어 두었는데, 그것만으로 아이폰 메모리가 터졌다.
   지금은 첫 장면 몇 장만 풀어 보고(나머지는 그릴 때 LRU 캐시가 순서대로 풀고 닫는다) 바로 시작한다. */
async function waitImages() {
  const T = tl();
  const ids = [];
  const push = (id) => { if (id && !ids.includes(id)) ids.push(id); };
  // 인트로(0~3초) 배경은 첫 장면 사진이다 — 이 사진이 가장 먼저 풀려야 첫 프레임이 글자만 남지 않는다
  push(P.design.introPhotoId);          // 인트로 배경으로 고른 사진이 있으면 그것부터
  const s0 = T.scenes[0];
  if (s0) { push(s0.photoId); (s0.photos || []).slice(0, 2).forEach(push); }
  T.scenes.slice(1, 3).forEach((s) => { push(s.photoId); (s.photos || []).slice(0, 1).forEach(push); });
  const settle = (list) => Promise.all(list.map((id) => photoReady(findPhoto(P, id)).catch(() => null)));
  await Promise.race([settle(ids), new Promise((r) => setTimeout(r, 8000))]);
  // 그래도 인트로 사진이 없으면 조금 더 기다린다(사진 없이 녹화를 시작하지 않기 위해)
  const introId = P.design.introPhotoId || (s0 && s0.photoId);
  for (let i = 0; i < 12; i++) {
    const a = introId ? A.get(introId) : null;
    if (!a || a.img) break;
    photoReady(findPhoto(P, introId));
    await new Promise((r) => setTimeout(r, 500));
  }
  S.dirty = true;
}
/** 녹화 중 다음 장면 사진을 3초 앞서 풀어 둔다 — 사진이 아직 안 풀려 빈 배경이 찍히는 것을 막는다 */
function preloadAhead(t) {
  const T = S.tl || tl();
  if (t < 3.5 && P.design.introPhotoId) { const ip = findPhoto(P, P.design.introPhotoId); if (ip) photoImg(ip); }
  for (const s of T.scenes) {
    if (s.start + s.dur < t) continue;
    if (s.start > t + 3) break;
    ((s.photos && s.photos.length ? s.photos : [s.photoId])).slice(0, 2).forEach((id) => {
      const ph = findPhoto(P, id);
      if (ph) photoImg(ph);
    });
  }
}
/** 목소리를 미리 만들어 둔다 (내 키). statusEl을 주면 그 자리에 진행률을 보여 주고,
 *  onProg를 주면 진행 문구를 받아 다른 곳(4단계 상단 버튼 등)에 보여 준다. */
async function ensureVoice(statusEl, onProg) {
  if (P.design.voice === 'none' || !root.apiKey || !P.scenes.length) return false;
  if (voiceFresh()) return true;
  // 이미 만들고 있으면 그 작업이 끝나기를 기다린다 — 같은 목소리를 두 번 불러 Gemini 한도를 낭비하지 않도록
  if (S.voiceWait) { try { await S.voiceWait; } catch (e) { /* noop */ } if (voiceFresh()) return true; }
  const el = statusEl || $('#voiceStatus');
  const show = (t) => { if (el) el.textContent = t; if (onProg) onProg(t); };
  const job = (async () => {
    if (el) el.className = 'voice-status';
    show('목소리 만드는 중… 0%');
    await engine.resume();
    const sig = voiceSig();
    const bufs = await M.synthesizeScenes(root.apiKey, P.scenes.map((s) => s.text), { voice: P.design.voice, style: E.speechToneStyle(toneId()) }, (p) => show(`목소리 만드는 중… ${Math.round(p * 100)}%`));
    S.voice = { sig, raws: bufs, stretch: null };
    S.tl = null; S.tlSig = '';
    if (el) el.className = 'voice-status ok';
    show(`목소리 준비 완료 · ${speedText()}로 들을 수 있어요`);
    return true;
  })();
  S.voiceWait = job;
  try { return await job; } finally { if (S.voiceWait === job) S.voiceWait = null; }
}
/* ── 녹화 중 메모리 아끼기 — 안 보이는 다른 화면의 큰 캔버스(백스토어)를 잠시 비워 둔다 ── */
let exportSlimmed = false;
const BIG_CANVAS_IDS = ['mainCanvas', 'designCanvas', 'heroCanvas', 'ogCanvas'];
function slimCanvasesForExport(on) {
  if (on) {
    if (exportSlimmed) return;
    exportSlimmed = true;
    BIG_CANVAS_IDS.forEach((id) => { const c = document.getElementById(id); if (c) { try { c.width = 1; c.height = 1; } catch (e) { /* noop */ } } });
    const ob = document.querySelector('.og-box'); if (ob) ob.hidden = true;
  } else {
    if (!exportSlimmed) return;
    exportSlimmed = false;
    const mc = document.getElementById('mainCanvas'); if (mc) { mc.width = 720; mc.height = 1280; }
    const dc = document.getElementById('designCanvas'); if (dc) { dc.width = 540; dc.height = 960; }
    const hc = document.getElementById('heroCanvas'); if (hc) { hc.width = 540; hc.height = 960; }
    const og = document.getElementById('ogCanvas'); if (og) { og.width = 1080; og.height = 1920; }
    const ob = document.querySelector('.og-box'); if (ob) ob.hidden = false;
    S.tlSig = ''; S.dirty = true;
  }
}
/** 저장해 둔 마지막 완성 영상(IndexedDB)을 다시 띄운다 — 새로고침·탭 복구 뒤에도 결과 카드가 남는다 */
async function restoreSavedResult(pid) {
  if (!pid || !P || P.id !== pid || S.result) return false;
  let saved = null;
  try { saved = await resultGet(pid); } catch (e) { saved = null; }
  if (!saved || !saved.blob || !P || P.id !== pid || S.result) return false;
  try {
    const url = URL.createObjectURL(saved.blob);
    S.result = { url, blob: saved.blob, name: saved.name, size: saved.size, ext: saved.ext, type: saved.type, codecType: saved.codecType || saved.type, sig: saved.sig, early: !!saved.early, expected: saved.expected || 0, dur: null, restored: true };
    const a = $('#downloadLink'); if (a) { a.href = url; a.download = saved.name; }
    const dm = $('#doneMeta'); if (dm) dm.textContent = `${saved.name} · ${(saved.size / 1048576).toFixed(1)}MB`;
    const v = $('#resultVideo'); if (v) { v.src = url; fixBlobDuration(v); }
    renderExport(); S.dirty = true;
    return true;
  } catch (e) { return false; }
}
async function startExport() {
  if (S.exporting) return;
  if (!P.scenes.length) { toast('대본이 없어요. 1단계에서 링크나 메모를 넣어 주세요.', 'err'); return; }
  // 녹화 중 페이지가 새로고침돼도 4단계 편집 화면과 프로젝트가 그대로 남게 미리 저장해 둔다
  try { P.step = 4; saveNow(); localStorage.setItem('sp_exporting', P.id); } catch (e) { /* noop */ }
  if (P.design.voice !== 'none' && root.apiKey && !voiceFresh()) {
    let ok = false;
    const tx = S.step === 4 ? $('#voicePrepTopTx') : null;
    try {
      ok = await ensureVoice(null, tx ? ((t) => { tx.textContent = shortProg(t); }) : null);
    } catch (e) {
      $('#voiceStatus').className = 'voice-status err';
      $('#voiceStatus').textContent = '목소리를 만들지 못했어요. 잠시 후 다시 시도해 주세요.';
      toast(e.message || '목소리를 만들지 못했어요. 잠시 후 다시 시도해 주세요.', 'err');
      return;
    }
    if (!ok) return;
  }
  pause(); stopPreview();
  S.exporting = true; S.cancelExport = false; releaseResult();
  resultDel(P.id).catch(() => {});   // 예전 완성 영상은 새로 만들기 시작하면 지운다
  renderExport();
  $('#progBar').style.width = '0%'; $('#progPct').textContent = '0%'; $('#progEta').textContent = '준비 중…';
  let wake = null;
  try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch (e) { /* 지원 안 함 */ }
  const unload = (e) => { e.preventDefault(); e.returnValue = ''; };
  window.addEventListener('beforeunload', unload);
  try {
    await withTimeout(E.ensureFonts(allText(), [P.design.font]), 4000);
    const canvas = $('#exportCanvas');
    const ES = exportSize();
    // 아이폰은 720×1280으로 녹화한다 — 1080×1920을 12Mbps로 돌리면 사파리가 메모리 초과로 새로고침된다
    canvas.width = ES.w; canvas.height = ES.h;
    // 녹화 전에 사진 비트맵을 모두 돌려준다(메모리 확보) —
    // 단, 캐시를 비운 '뒤에' 첫 장면 사진을 다시 풀어 둬야 첫 프레임이 글자만 남지 않는다.
    clearImageCache();
    IMG_CACHE_MAX = 4;            // 녹화 중 사진 비트맵을 4장만 들고 있는다 (아이폰 메모리 확보)
    await waitImages();
    renderTo(canvas, 0);          // 인트로(첫 프레임)를 실제로 그려 사진이 올라온 것을 확인
    let bgm = null;
    try {
      const b = P.bgm.id === 'none' ? null : await M.getBgmBuffer(P.bgm.id);
      if (b) bgm = { buffer: b, db: P.bgm.db, fade: P.bgm.fade };
    } catch (e) { /* noop */ }
    const T = tl();
    const vb2 = voiceBuffers();
    const voices = vb2 ? T.scenes.filter((s) => s.i >= 0).map((s) => ({ buffer: vb2[s.i], at: s.start })) : [];
    S.time = 0;
    window.__lastExport = null; window.__lastExportErr = null;
    slimCanvasesForExport(true);   // 안 보이는 큰 캔버스들을 비워 녹화 메모리를 확보
    const res = await M.recordVideo({
      canvas, engine, total: T.total,
      frame: (t) => { renderTo(canvas, t); preloadAhead(t); },
      videoBitsPerSecond: ES.vbps, audioBitsPerSecond: ES.abps, maxFps: ES.fps,
      startAudio: (dest) => engine.start({ offset: 0, total: T.total, bgm, voices, voiceDb: P.voice.db, dest }),
      onProgress: (p) => {
        const done = p >= 1;
        $('#progBar').style.width = `${(done ? 99 : p * 100).toFixed(1)}%`;
        $('#progPct').textContent = done ? '99%' : `${Math.floor(p * 100)}%`;
        $('#progEta').textContent = done ? '마무리 중…' : `남은 시간 약 ${Math.max(0, Math.ceil(T.total * (1 - p)))}초`;
      },
      shouldCancel: () => S.cancelExport,
    });
    if (res) {
      if (S.result && S.result.url) URL.revokeObjectURL(S.result.url);
      const url = URL.createObjectURL(res.blob);
      const name = `쇼츠픽Pro_${fileStamp()}.${res.ext}`;
      S.result = { url, blob: res.blob, name, size: res.blob.size, ext: res.ext, type: res.type, codecType: res.codecType || res.type, sig: exportSig(), early: !!res.early, expected: T.total, dur: null };
      const a = $('#downloadLink'); a.href = url; a.download = name;
      $('#doneMeta').textContent = `${name} · ${(res.blob.size / 1048576).toFixed(1)}MB`;
      const v = $('#resultVideo'); v.src = url; fixBlobDuration(v);
      // 완성 카드가 바로 아래에 크게 뜨므로 토스트는 생략(모바일에서 저장 버튼을 가리지 않도록)
      window.__lastExport = { size: res.blob.size, type: res.type, codecType: res.codecType || res.type, name, duration: T.total, hadAudio: !!res.hadAudio, w: canvas.width, h: canvas.height };
      if (!res.hadAudio) toast('소리 트랙 없이 저장됐어요. 다시 만들기를 한 번 더 시도해 주세요.', 'err');
      else if (res.early) toast('녹화가 중간에 멈췄어요. 화면을 켜 둔 채 “다시 만들기”로 한 번 더 만들어 주세요.', 'err');
      // 완성 영상을 기기(IndexedDB)에도 저장 — 아이폰이 공유 시트 갔다가 탭을 새로고침해도 결과가 남는다
      const pid = P.id, rr = S.result;
      setTimeout(() => {
        if (!rr || !rr.blob) return;
        resultPut(pid, { blob: rr.blob, name: rr.name, ext: rr.ext, type: rr.type, codecType: rr.codecType, size: rr.size, sig: rr.sig, expected: rr.expected, early: rr.early })
          .then((ok) => { window.__resultSaved = ok != null; })
          .catch(() => {});
      }, 150);
    } else toast('녹화를 취소했어요.');
  } catch (e) {
    window.__lastExportErr = String((e && e.message) || e);
    toast(e.message || '녹화에 실패했어요.', 'err');
    // 사라지는 토스트만으로는 놓치기 쉬워서 요약 아래에 이유를 남긴다
    const box = $('#exportInfo');
    if (box) box.insertAdjacentHTML('beforeend', `<dt>녹화 실패</dt><dd style="color:#FFB3B4">${esc((e && e.message) || '알 수 없는 오류')}<br/>아이폰 사파리에서 계속 안 되면 화면 잠금을 풀고, 다른 앱을 닫은 뒤 한 번 더 시도해 주세요.</dd>`);
  } finally {
    S.exporting = false;
    IMG_CACHE_MAX = 12;
    try { localStorage.removeItem('sp_exporting'); } catch (e) { /* noop */ }
    window.removeEventListener('beforeunload', unload);
    try { if (wake) await wake.release(); } catch (e) { /* noop */ }
    slimCanvasesForExport(false);
    clearImageCache();           // 녹화에 쓰던 사진 비트맵을 놓아 준다 — 이어지는 공유 시트에서 메모리 부담을 줄임
    renderExport();
    // 모바일에선 진행 패널이 사라지며 결과가 화면 위로 올라가므로, 완성 영상부터 보이게 맞춰 준다.
    if (S.result && window.matchMedia('(max-width: 960px)').matches) {
      const box = $('#exportPrev');
      if (box) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}
/** 완성 영상의 Blob URL과 플레이어를 정리한다 (메모리 누수 방지) */
function releaseResult() {
  if (S.result && S.result.url) { try { URL.revokeObjectURL(S.result.url); } catch (e) { /* noop */ } }
  S.result = null;
  const v = $('#resultVideo');
  if (!v) return;
  try { v.pause(); } catch (e) { /* noop */ }
  v.removeAttribute('src');
  try { v.load(); } catch (e) { /* noop */ }
}
/** 지금 프로젝트 내용으로 만든 영상인지 비교하기 위한 서명 (말하기 속도도 영상 모양을 바꾸므로 함께 넣는다) */
function exportSig() {
  return JSON.stringify([P.design, P.bgm, P.face, P.faceScenes, P.faces, speedNow(), P.photos.map((p) => p.id), P.scenes.map((s) => [s.text, s.photoId, s.dur, s.transition])]);
}
function resetExport() {
  releaseResult();
  if (P) resultDel(P.id).catch(() => {});   // 저장해 둔 완성 영상도 지워 새로고침 뒤 예전 결과가 되살아나지 않게
  renderExport(); S.dirty = true;
}
/** MediaRecorder로 만든 WebM은 길이나 Infinity/inf로 보여서, 메타데이터에서 길이를 한 번 확정해 준다 */
function fixBlobDuration(v) {
  // MediaRecorder 결과는 길이가 Infinity로 나오는 경우가 있어 메타데이터에서 한 번 확정한다
  const measure = () => {
    if (!S.result || !isFinite(v.duration) || v.duration <= 0) return;
    if (S.result.dur && Math.abs(S.result.dur - v.duration) < 0.05) return;
    S.result.dur = v.duration;
    renderDoneHints();
  };
  v.addEventListener('loadedmetadata', measure);
  v.addEventListener('durationchange', measure);
  v.onloadedmetadata = () => {
    measure();
    // Infinity 길이 보정(1e101 탐색)은 WebM 녹화에서만 — MP4(아이폰)에서 큰 탐색은 메모리를 크게 쓴다
    const webm = /webm/i.test((S.result && (S.result.codecType || S.result.type)) || '');
    if (!webm || !v.currentSrc || v.duration !== Infinity) return;
    const onT = () => { v.ontimeupdate = null; v.currentTime = 0; };
    v.ontimeupdate = onT;
    v.currentTime = 1e101;
  };
}
/** 캔버스를 PNG Blob으로 — toBlob은 비동기라 아이폰에서 공유 시트가 제스처를 잃는다.
 *  같은 작업(제스처) 안에서 끝나도록 toDataURL로 만든다. */
function canvasPngBlob(c) {
  try {
    const url = c.toDataURL('image/png');
    const bin = atob(url.slice(url.indexOf(',') + 1));
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: 'image/png' });
  } catch (err) { return null; }
}
/** 썸네일 저장 — 아이폰은 영상과 같이 공유 시트(‘이미지 저장’→사진 앱), 갤럭시·PC는 내려받기 */
async function saveThumb(e) {
  if (!P) return;
  renderOGCard();
  const name = `쇼츠픽Pro_썸네일_${fileStamp()}.png`;
  const blob = canvasPngBlob($('#ogCanvas'));
  if (!blob) { toast('썸네일을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.', 'err'); return; }
  if (isIOS() && navigator.share && navigator.canShare) {
    let file = null;
    try { file = new File([blob], name, { type: 'image/png' }); } catch (err) { file = null; }
    if (file && navigator.canShare({ files: [file] })) {
      if (e && e.preventDefault) e.preventDefault();   // 같은 제스처 안에서 공유 시트를 띄운다
      try {
        await navigator.share({ files: [file], title: name });
        toast('공유 시트에서 “이미지 저장”을 누르면 사진 앱에 저장돼요.', 'ok');
      } catch (err) {
        if (err && (err.name === 'AbortError' || err.code === 20)) return;   // 사용자가 닫았을 뿐
        toast(`공유 시트를 열지 못했어요. 썸네일을 길게 눌러 저장해 주세요. (${(err && err.name) || 'error'})`, 'err');
      }
      return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(isAndroid() ? '썸네일을 저장했어요. 다운로드 폴더·갤러리에서 확인해 보세요.' : '썸네일을 내려받았어요. 다운로드 폴더에서 확인해 보세요.', 'ok');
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
  $('#apiKey').value = root.apiKey;
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}
function closeSettings() { const d = $('#settings'); if (d.close) d.close(); else d.removeAttribute('open'); }

/* ───────────────────────── 랜딩 ───────────────────────── */
function demoProject() {
  const p = newProject('예시 · 제주 꿀팁 쇼츠');
  p.source.script = E.SAMPLE_SCRIPT;
  p.photos = SAMPLE_PHOTOS.map((s, i) => ({ id: uid('ph'), origin: 'sample', sample: i }));
  p.plan.length = 30;
  p.scenes = E.buildScript(E.SAMPLE_SCRIPT, p.plan).map((text) => ({ id: uid('s'), text, cues: null, photoId: null, transition: 'cut', dur: 0 }));
  p.design.title1 = E.SAMPLE_TITLE[0];
  p.design.title2 = E.SAMPLE_TITLE[1];
  p.design.titleAuto = false;
  p.design.imageSource = 'mine';
  p.scriptSig = srcSigOf(p);
  return p;
}
function srcSigOf(p) { return sigOf(p); }
async function startDemo() {
  await fontsReady;
  loadProject(demoProject());
  toast('예시가 준비됐어요. 아래 다음 버튼으로 네 단계를 차례로 볼 수 있어요.', 'ok');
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
    idbGetPhotos(id).then((photos) => { if (Array.isArray(photos) && photos.length) idbPutPhotos(copy.id, photos); });
    root.projects.unshift({ id: copy.id, title: copy.name, thumb: meta.thumb || '', updatedAt: copy.updatedAt });
    saveRoot(); renderProjects(); toast('복제했어요.', 'ok');
  }
  if (act === 'del') {
    const meta = root.projects.find((p) => p.id === id);
    if (!confirm(`"${meta ? meta.title : '프로젝트'}"를 삭제할까요? 되돌릴 수 없어요.`)) return;
    try { localStorage.removeItem(PKEY(id)); } catch (e) { /* noop */ }
    idbDelPhotos(id);
    resultDel(id).catch(() => {});
    root.projects = root.projects.filter((p) => p.id !== id);
    if (root.currentId === id) root.currentId = null;
    saveRoot(); renderProjects();
  }
}
/* 히어로 캔버스 + 디자인 세트 갤러리 */
let heroP = null, heroT = null, heroA = null, heroStart = 0, heroLoopN = -1;
function startHero() {
  heroP = demoProject(); heroP.design.intro = false; heroP.design.watermark = false;
  heroA = { faceMode: 'none', get: (id) => { const ph = findPhoto(heroP, id); return ph ? { img: photoImg(ph), faces: [], ai: false } : null; } };
  heroT = E.buildTimeline(heroP, getPool(heroP), null);
  heroStart = performance.now();
  const c = $('#heroCanvas'); const ctx = c.getContext('2d');
  const step = () => {
    requestAnimationFrame(step);
    if ($('#landing').hidden || document.hidden) return;
    const el = (performance.now() - heroStart) / 1000;
    const n = Math.floor(el / heroT.total);
    if (n !== heroLoopN) { heroLoopN = n; const s = E.DESIGN_SETS[n % E.DESIGN_SETS.length]; heroP.design.layout = s.layout; heroP.design.preset = s.preset; heroP.design.font = s.font; }
    ctx.setTransform(c.width / E.W, 0, 0, c.height / E.H, 0, 0);
    E.renderFrame(ctx, heroP, heroT, el % heroT.total, heroA);
  };
  requestAnimationFrame(step);
  renderHeroGallery();
}

/* 랜딩의 디자인 세트 6종 갤러리 — 샘플 사진이 늦게 도착하면 다시 그린다 */
function renderHeroGallery() {
  if (!heroP) return;
  const g = $('#layGallery');
  if (!g) return;
  if (!g.dataset.built) {
    g.innerHTML = E.DESIGN_SETS.map((s) => `<figure class="lay-item"><canvas width="360" height="640" data-gal="${s.id}" aria-label="${s.name} 예시"></canvas><figcaption>${s.name}<span>${s.desc}</span></figcaption></figure>`).join('');
    g.dataset.built = '1';
  }
  $$('[data-gal]', g).forEach((cv, k) => {
    const s = E.DESIGN_SETS[k];
    const Pc = { ...heroP, design: { ...heroP.design, layout: s.layout, preset: s.preset, font: s.font } };
    const T = E.buildTimeline(Pc, getPool(Pc), null);
    const sc = T.scenes[k % T.scenes.length];
    const x = cv.getContext('2d'); x.setTransform(cv.width / E.W, 0, 0, cv.height / E.H, 0, 0);
    E.renderFrame(x, Pc, T, sc.start + Math.min(0.8, sc.dur / 2), heroA);
  });
}

/* ───────────────────────── 이벤트 ───────────────────────── */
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

  // 상단·하단
  $('#stepper').addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b) goStep(+b.dataset.step); });
  $('#prevStep').addEventListener('click', () => goStep(S.step - 1));
  $('#nextStep').addEventListener('click', () => {
    if (S.step === 1) { prepareAndNext(); return; }
    if (S.step === 4) {
      if (S.result) return;          // 완성 뒤에는 하단 버튼이 숨겨진다(저장은 완성 카드에서)
      startExport(); return;
    }
    goStep(S.step + 1);
  });
  $('#projName').addEventListener('input', (e) => { P.name = e.target.value.trim() || '이름 없는 쇼츠'; changed(); });
  $('#openSettings').addEventListener('click', openSettings);
  $('#keyState').addEventListener('click', openSettings);
  $('#faceGo2').addEventListener('click', () => { goStep(2); setTimeout(() => { const el = $('#faceSeg2'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 200); });

  // ── 1단계 (링크 칸은 1~3개로 늘어나므로 묶어서 받는다)
  $('#linkRows').addEventListener('input', (e) => {
    const inp = e.target.closest('.link-inp'); if (!inp) return;
    const i = +inp.dataset.i;
    P.source.linkUrls[i] = inp.value;
    P.source.linkUrl = linkUrls()[0] || '';
    updateLinkDetect(); changed();
  });
  $('#linkRows').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.closest('.link-inp')) return;
    e.preventDefault(); runFetch();
  });
  $('#linkRows').addEventListener('click', (e) => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    P.source.linkUrls.splice(+b.dataset.del, 1);
    if (!P.source.linkUrls.length) P.source.linkUrls = [''];
    P.source.linkUrl = linkUrls()[0] || '';
    renderLinkRows(); changed();
  });
  $('#linkAdd').addEventListener('click', () => {
    if (P.source.linkUrls.length >= MAX_LINKS) return;
    P.source.linkUrls.push('');
    renderLinkRows(true); changed();
  });
  $('#linkFetch').addEventListener('click', () => runFetch());  $('#linkResult').addEventListener('click', (e) => {
    if (e.target.closest('#linkPreviewToggle')) {
      const full = $('#linkFull'); full.hidden = !full.hidden;
      $('#linkPreviewToggle').textContent = full.hidden ? '본문 전체 보기' : '접기';
    }
    if (e.target.closest('#linkClear')) {
      P.source.linkText = ''; P.source.fetchedUrl = ''; P.source.fetchedSig = ''; P.source.linkState = [];
      P.photos = P.photos.filter((p) => p.origin !== 'source');
      renderPhotos(); renderLinkResult(); renderLinkPer([]); changed(); toast('가져온 글과 사진을 지웠어요.');
    }
  });
  $('#srcText').addEventListener('input', (e) => { P.source.script = e.target.value; updateSrcCount(); changed(); });

  // ── 1단계 · 모드 전환 (🔗 링크 ↔ 📸 사진·키워드·쇼핑·가족) + 클래식 입력칸
  $('#modeTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]'); if (!b) return;
    if (b.dataset.mode === 'link') { setSourceMode('link'); return; }
    const cur = P.source.mode;
    setSourceMode(CLASSIC_MODES.includes(cur) ? cur : (CLASSIC_MODES.includes(P.classic.last) ? P.classic.last : 'photo'));
  });
  $('#clsModes').addEventListener('click', (e) => { const b = e.target.closest('[data-cls]'); if (b) setSourceMode(b.dataset.cls); });
  $('#clsStyle').addEventListener('click', (e) => {
    const b = e.target.closest('[data-style]'); if (!b) return;
    P.classic.style = b.dataset.style;
    $$('#clsStyle [data-style]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    changed();
  });
  const clsInput = (sel, fn) => { const el = $(sel); if (el) el.addEventListener('input', (e) => { fn(e.target.value); changed(); }); };
  clsInput('#clsKeyword', (v) => { P.classic.keyword = v.slice(0, 60); });
  clsInput('#clsTitle', (v) => { P.classic.title = v.slice(0, 40); });
  clsInput('#clsShopName', (v) => { P.classic.shop.name = v.slice(0, 60); });
  clsInput('#clsShopPrice', (v) => { P.classic.shop.price = v.slice(0, 20); });
  clsInput('#clsShopDeal', (v) => { P.classic.shop.deal = v.slice(0, 30); });
  clsInput('#clsShopReview', (v) => { P.classic.shop.review = v.slice(0, 4000); });
  clsInput('#clsShopPoints', (v) => { P.classic.shop.points = v.slice(0, 180); });
  clsInput('#clsShopBrand', (v) => { P.classic.shop.brand = v.slice(0, 20); });
  clsInput('#clsFamTitle', (v) => { P.classic.family.title = v.slice(0, 40); });
  clsInput('#clsFamPlace', (v) => { P.classic.family.place = v.slice(0, 30); });
  clsInput('#clsFamDate', (v) => { P.classic.family.date = v.slice(0, 20); });
  clsInput('#clsFamNote', (v) => { P.classic.family.note = v.slice(0, 120); });
  $('#clsBadgeTop').addEventListener('change', (e) => { P.classic.shop.topOn = e.target.checked; changed(); });
  $('#clsBadgeBottom').addEventListener('change', (e) => { P.classic.shop.bottomOn = e.target.checked; changed(); });
  $('#cardClassic').addEventListener('click', (e) => {
    const kw = e.target.closest('.kw-quick [data-kw]');
    if (kw) {
      P.classic.keyword = kw.dataset.kw;
      $('#clsKeyword').value = kw.dataset.kw;
      changed();
      return;
    }
    if (e.target.closest('#clsReviewPick')) {
      const s = P.classic.shop;
      const raw = String(s.review || '').trim();
      const note = $('#clsReviewNote');
      if (!raw) { note.textContent = '상품 특징·후기를 먼저 붙여넣어 주세요.'; toast('후기 텍스트를 먼저 붙여넣어 주세요.', 'err'); return; }
      const a = C.analyzeReview(raw);
      if (a.points.length) { s.points = a.points.join('\n'); $('#clsShopPoints').value = s.points; }
      const extra = [];
      if (a.price && !String(s.price || '').trim()) { s.price = a.price; $('#clsShopPrice').value = a.price; extra.push('가격 ' + a.price); }
      if (a.deal && !String(s.deal || '').trim()) { s.deal = a.deal; $('#clsShopDeal').value = a.deal; extra.push('혜택 ' + a.deal); }
      note.textContent = a.points.length
        ? `후기에서 장점 ${a.points.length}개를 뽑았어요${extra.length ? ` (${extra.join(', ')}도 찾았어요)` : ''}. 직접 고칠 수 있어요.`
        : '장점으로 쓸 만한 문장을 찾지 못했어요. 후기를 조금 더 붙여넣어 보세요.';
      toast(a.points.length ? `후기에서 장점 ${a.points.length}개를 뽑았어요.` : '후기에서 뽑을 문장을 찾지 못했어요.', a.points.length ? 'ok' : '');
      changed();
    }
  });

  $('#lenWrap').addEventListener('click', (e) => {
    const b = e.target.closest('[data-len]'); if (!b) return;
    P.plan.length = +b.dataset.len; renderLen(); changed();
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
    // 사진(그림)을 한 번 누르면 인트로·썸네일 배경으로 지정 — 한 번 더 누르면 해제
    if (!e.target.closest('[data-act]')) {
      const li = e.target.closest('li[data-i]');
      if (!li) return;
      const ph = P.photos[+li.dataset.i];
      if (!ph) return;
      setIntroPhoto(ph.id);
      return;
    }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const i = +b.closest('li').dataset.i;
    if (b.dataset.act === 'left') movePhoto(i, i - 1);
    if (b.dataset.act === 'right') movePhoto(i, i + 1);
    if (b.dataset.act === 'del') {
      const [ph] = P.photos.splice(i, 1);
      delete P.faces[ph.id];
      delete P.faceScenes[ph.id];
      if (P.design.introPhotoId === ph.id) P.design.introPhotoId = null;
      P.scenes.forEach((s) => { if (s.photoId === ph.id) s.photoId = null; });
      renderPhotos(); changed();
    }
  });
  pg.addEventListener('dragstart', (e) => { const li = e.target.closest('li'); if (!li) return; S.dragIdx = +li.dataset.i; li.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', li.dataset.i); });
  pg.addEventListener('dragend', () => { $$('#photoGrid li').forEach((l) => l.classList.remove('dragging', 'drop-target')); S.dragIdx = -1; });
  pg.addEventListener('dragover', (e) => { const li = e.target.closest('li'); if (S.dragIdx < 0 || !li) return; e.preventDefault(); $$('#photoGrid li').forEach((l) => l.classList.toggle('drop-target', l === li)); });
  pg.addEventListener('drop', (e) => { const li = e.target.closest('li'); if (S.dragIdx < 0 || !li) return; e.preventDefault(); movePhoto(S.dragIdx, +li.dataset.i); });

  // ── 2단계
  $('#setGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-set]'); if (b) applySet(b.dataset.set); });
  const vg = $('#voiceGrid');
  vg.addEventListener('click', (e) => {
    const v = e.target.closest('[data-voice]'); if (!v) return;
    P.design.voice = v.dataset.voice;
    $$('#voiceGrid [data-voice]').forEach((x) => x.setAttribute('aria-checked', String(x === v)));
    changed(); updateVoiceNote(); previewVoice(v.dataset.voice);
  });
  $('#speedSeg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-speed]'); if (!b) return;
    applySpeed(b.dataset.speed);
  });
  $('#speedSeg3').addEventListener('click', (e) => {
    const b = e.target.closest('[data-speed]'); if (!b) return;
    applySpeed(b.dataset.speed);
  });
  $('#speedSeg4').addEventListener('click', (e) => {
    const b = e.target.closest('[data-speed]'); if (!b) return;
    applySpeed(b.dataset.speed);
  });
  // 3단계 목소리 변경 — 2단계 성우 카드·4단계 선택칸과 같은 값을 쓰고, 고르면 짧게 미리듣기까지 들려준다
  $('#voiceSel3').addEventListener('change', (e) => {
    if (S.exporting) { renderEdit(); toast('녹화가 끝날 때까지 기다려 주세요.'); return; }
    const id = e.target.value;
    if (!P || !id || id === P.design.voice) return;
    unlockAudio();
    P.design.voice = id; S.voice.stretch = null; S.tl = null; S.tlSig = '';
    syncVoiceControls();
    stopPreview(); pause();
    changed(); renderEdit();
    if (id !== 'none') previewVoice(id);
  });
  // 4단계 상단 목소리 변경 — 2단계와 같은 design.voice를 고친다
  $('#voiceSel4').addEventListener('change', (e) => {
    if (S.exporting) { renderExportTools(); toast('녹화가 끝날 때까지 기다려 주세요.'); return; }
    voiceFromStep4(e.target.value);
  });
  $('#titleEditBtn').addEventListener('click', () => {
    const box = $('#titleInputs'); box.hidden = !box.hidden;
    $('#titleEditBtn').textContent = box.hidden ? '바꾸기' : '접기';
    if (!box.hidden) $('#title1').focus();
  });
  const titleInput = (k) => (e) => {
    P.design[k] = e.target.value.replace(/\u2026/g, '');
    P.design.titleAuto = false;
    $('#title1').value = P.design.title1; $('#title2').value = P.design.title2;
    renderTitleViewOnly(); changed();
  };
  $('#title1').addEventListener('input', titleInput('title1'));
  $('#title2').addEventListener('input', titleInput('title2'));
  $('#bgmSwitch').addEventListener('change', (e) => {
    unlockAudio();
    if (e.target.checked) P.bgm.id = P.bgmLast || 'brightPiano';
    else { P.bgmLast = P.bgm.id; P.bgm.id = 'none'; }
    renderBgm(); changed();
    if (e.target.checked) previewBgm(P.bgm.id);
    else stopPreview();
  });
  // 손가락이 닿는 순간 그 곡을 미리 만들어 둔다 (첫 터치에도 바로 소리)
  $('#bgmList').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-bgm]'); if (!b) return;
    M.getBgmBuffer(b.dataset.bgm).catch(() => null);
  });
  $('#bgmList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-bgm]'); if (!b) return;
    P.bgm.id = b.dataset.bgm; P.bgmLast = b.dataset.bgm;
    $('#bgmSwitch').checked = true;
    renderBgm(); changed();
    // renderBgm이 목록을 다시 그리므로 재생 표시는 그 뒤에 켠다
    previewBgm(b.dataset.bgm);
  });

  // 2단계(전체 사진) — 얼굴 가리기(원본·가면·스티커·블러)·가면/스티커 모양·적용 버튼
  // 3단계(이 장면만 따로) — 가리기 방식 5가지·가면/스티커 모양·이 장면에 적용·위치 편집기
  $('#editor').addEventListener('click', (e) => {
    const fb = e.target.closest('#faceSeg2 [data-face]');
    if (fb) { setFaceMode(fb.dataset.face); return; }
    const sf = e.target.closest('#faceSceneSeg [data-sfmode]');
    if (sf) { setSceneFaceMode(sf.dataset.sfmode); return; }
    // 2단계 스티커/가면 → 전체 설정
    const sb2 = e.target.closest('#stickerRow2 [data-sticker]');
    if (sb2) {
      P.face.sticker = sb2.dataset.sticker;
      renderFaceUI(); changed(); S.dirty = true;
      return;
    }
    const mb2 = e.target.closest('#maskRow2 [data-mask]');
    if (mb2) {
      P.face.mask = mb2.dataset.mask;
      renderFaceUI(); changed(); S.dirty = true;
      return;
    }
    // 3단계 스티커/가면 → 이 장면만 따로
    const sb3 = e.target.closest('#stickerRow3 [data-sticker]');
    if (sb3) {
      const ph = facePhoto(); if (!ph) return;
      if (!sceneFaceOverride(ph.id)) { setSceneFaceMode('sticker'); }
      const cur = P.faceScenes[ph.id] || (P.faceScenes[ph.id] = { mode: 'sticker', dx: 0, dy: 0, scale: 1 });
      cur.mode = 'sticker'; cur.sticker = sb3.dataset.sticker;
      renderFaceUI(); changed(); S.dirty = true;
      return;
    }
    const mb3 = e.target.closest('#maskRow3 [data-mask]');
    if (mb3) {
      const ph = facePhoto(); if (!ph) return;
      if (!sceneFaceOverride(ph.id)) { setSceneFaceMode('mask'); }
      const cur = P.faceScenes[ph.id] || (P.faceScenes[ph.id] = { mode: 'mask', dx: 0, dy: 0, scale: 1 });
      cur.mode = 'mask'; cur.mask = mb3.dataset.mask;
      renderFaceUI(); changed(); S.dirty = true;
      return;
    }
    const wb = e.target.closest('#wmSeg [data-wm], #wmSeg3 [data-wm], #wmSeg4 [data-wm]');
    if (wb) { setWatermark(wb.dataset.wm === 'on'); return; }
  });
  $('#faceApply2').addEventListener('click', applyFaceAll);
  $('#faceGo3').addEventListener('click', () => goStep(3));
  $('#faceApply3').addEventListener('click', applyFaceScene);
  $('#facePosOpen').addEventListener('click', () => openFacePos());
  $('#faceRedetect').addEventListener('click', async () => {
    if (!P || detecting) return;
    if ((P.face.mode || 'none') === 'none') { toast('가면·스티커·블러 중 하나를 먼저 고르면 얼굴을 다시 찾아요.', ''); return; }
    unlockAudio();
    toast('사진에서 얼굴을 다시 찾아볼게요.');
    await detectFaces(undefined, true, true);
    const st = faceStats();
    toast(st.faces ? `얼굴 ${st.faces}곳을 찾았어요.` : '얼굴을 찾지 못했어요.', st.faces ? 'ok' : '');
  });
  $('#faceStrip2').addEventListener('click', (e) => {
    const card = e.target.closest('[data-fstrip]'); if (!card) return;
    openFacePos(card.dataset.fstrip);
  });
  $('#facePosX').addEventListener('click', () => closeFacePos());
  $('#facePosCancel').addEventListener('click', () => closeFacePos());
  $('#facePosApply').addEventListener('click', facePosApply);
  $('#facePosPrev').addEventListener('click', () => feStepPhoto(-1));
  $('#facePosNext').addEventListener('click', () => feStepPhoto(1));
  // Esc·뒤로가기 제스처로 dialog 가 닫히려 할 때도 같은 경로(기록 정리 포함)로 닫는다
  $('#facePos').addEventListener('cancel', (e) => { e.preventDefault(); closeFacePos(); });
  // 배경 탭 닫기 — dialog 바깥(백드롭)을 누르면 좌표로 판별해 닫는다 (아이폰 사파리에서도 확실하게)
  document.addEventListener('pointerdown', (e) => {
    const dlg = $('#facePos');
    if (!dlg || !dlg.open || !S.fe) { feBackdropDown = false; return; }
    const r = dlg.getBoundingClientRect();
    feBackdropDown = !(e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
    if (e.target === dlg) feBackdropDown = true;
  }, true);
  document.addEventListener('click', (e) => {
    const dlg = $('#facePos');
    if (!dlg || !dlg.open || !S.fe || !feBackdropDown) return;
    feBackdropDown = false;
    const r = dlg.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (e.target === dlg || !inside) closeFacePos();
  }, true);
  // 아이폰 사파리 뒤로가기(스와이프) → 모달만 닫고 편집 화면은 그대로
  window.addEventListener('popstate', () => {
    const dlg = $('#facePos');
    if (S.fe || (dlg && dlg.open)) { feHistoryPushed = false; closeFacePos(true); }
  });
  $('#feModeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-femode]'); if (!b || !S.fe) return;
    S.fe.ovMode = b.dataset.femode; S.fe.userEdited = true;
    renderFaceEditor();
    sizeFacePosCanvas(); renderFaceEditor();
  });
  $('#feShapes').addEventListener('click', (e) => {
    if (!S.fe) return;
    const bm = e.target.closest('[data-femask]');
    if (bm) { S.fe.ovMask = bm.dataset.femask; S.fe.ovMode = 'mask'; S.fe.userEdited = true; renderFaceEditor(); return; }
    const bs = e.target.closest('[data-festicker]');
    if (bs) { S.fe.ovSticker = bs.dataset.festicker; S.fe.ovMode = 'sticker'; S.fe.userEdited = true; renderFaceEditor(); }
  });
  $('#feDelete').addEventListener('click', () => {
    if (!S.fe || S.fe.sel < 0) return;
    S.fe.faces.splice(S.fe.sel, 1);
    S.fe.sel = Math.min(S.fe.sel, S.fe.faces.length - 1);
    S.fe.userEdited = true;
    renderFaceEditor();
  });
  $('#facePosClear').addEventListener('click', () => {
    if (!S.fe) return;
    S.fe.faces = []; S.fe.sel = -1; S.fe.userEdited = true; renderFaceEditor();
  });
  $('#facePosScale').addEventListener('input', (e) => {
    if (!S.fe) return;
    const f = feSelected(); if (!f) return;
    const a = feEnsureAdj(f);
    a.s = clamp((+e.target.value || 100) / 100, 0.4, 2.2);
    S.fe.userEdited = true;
    const sl = $('#facePosScaleLabel'); if (sl) sl.textContent = `${Math.round(a.s * 100)}%`;
    renderFaceEditor();
  });
  $$('.fpm-arrows [data-mv]').forEach((b) => b.addEventListener('click', () => { if (S.fe) S.fe.userEdited = true; nudgeFacePos(b.dataset.mv); }));
  // 모달 사진 끌기 — 고른 가린 곳을 끌면 그 얼굴만 옮겨지고, 빈 곳을 톡 누르면 가릴 곳이 추가된다
  (() => {
    const c = $('#facePosCanvas');
    let drag = null;
    const pt = (e) => {
      const f = c._fit; const r = c.getBoundingClientRect();
      const px = (e.clientX - r.left) * c.width / r.width, py = (e.clientY - r.top) * c.height / r.height;
      return { px, py, nx: (px - f.dx) / f.dw, ny: (py - f.dy) / f.dh };
    };
    // 화면에 그려진(옮김·크기 반영) 상자 기준으로 어느 얼굴을 눌렀는지 찾는다 — 위에 그려진 얼굴부터
    const hitIndex = (p) => {
      if (!S.fe || !c._fit) return -1;
      for (let i = S.fe.faces.length - 1; i >= 0; i--) {
        const ff = S.fe.faces[i];
        const fx = c._fit.dx + ff.x * c._fit.dw, fy = c._fit.dy + ff.y * c._fit.dh, fw = ff.w * c._fit.dw, fh = ff.h * c._fit.dh;
        const bx = feFaceBox(ff, fx, fy, fw, fh);
        if (p.px >= bx.x - 4 && p.px <= bx.x + bx.w + 4 && p.py >= bx.y - 4 && p.py <= bx.y + bx.h + 4) return i;
      }
      return -1;
    };
    c.addEventListener('pointerdown', (e) => {
      if (!S.fe || !c._fit) return;
      const p = pt(e);
      const i = hitIndex(p);
      drag = { sx: e.clientX, sy: e.clientY, moved: false, idx: i, ax0: 0, ay0: 0 };
      if (i >= 0) {
        S.fe.sel = i;
        const a = feEnsureAdj(S.fe.faces[i]);
        drag.ax0 = a.x; drag.ay0 = a.y;
        renderFaceEditor();
      }
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    });
    c.addEventListener('pointermove', (e) => {
      if (!drag || !S.fe || !c._fit) return;
      const r = c.getBoundingClientRect();
      const kx = c.width / r.width, ky = c.height / r.height;
      const mx = (e.clientX - drag.sx) * kx, my = (e.clientY - drag.sy) * ky;
      if (Math.abs(mx) + Math.abs(my) > 3) drag.moved = true;
      if (drag.moved && drag.idx >= 0) {
        const ff = S.fe.faces[drag.idx]; if (!ff) return;
        const a = feEnsureAdj(ff);
        const fwPx = Math.max(6, ff.w * c._fit.dw), fhPx = Math.max(6, ff.h * c._fit.dh);
        a.x = clamp(drag.ax0 + mx / fwPx, -0.8, 0.8);
        a.y = clamp(drag.ay0 + my / fhPx, -0.8, 0.8);
        S.fe.userEdited = true;
        renderFaceEditor();
      }
    });
    const end = (e) => {
      if (!drag) return;
      const d = drag; drag = null;
      if (!S.fe || !c._fit) return;
      if (d.moved) { renderFaceEditor(); return; }
      if (d.idx >= 0) return;                       // 이미 있는 가린 곳을 눌렀으면 그 얼굴을 고른 것뿐
      const p = pt(e);
      if (p.nx < 0 || p.nx > 1 || p.ny < 0 || p.ny > 1) return;
      const w = 0.16, h = clamp(0.16 * (S.fe.aspect || 1), 0.1, 0.5);
      S.fe.faces.push({ x: clamp(p.nx - w / 2, 0, 1 - w), y: clamp(p.ny - h / 2, 0, 1 - h), w, h });
      S.fe.sel = S.fe.faces.length - 1;
      S.fe.userEdited = true;
      renderFaceEditor();
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', () => { drag = null; });
  })();
  // 워터마크 문구 입력칸은 2·3·4단계 세 곳 — 어디에 치든 같은 값으로 맞춘다
  ['#wmText', '#wmText3', '#wmText4'].forEach((sel) => {
    const el = $(sel); if (!el) return;
    el.addEventListener('input', (e) => {
      const v = e.target.value.replace(/\s+/g, ' ').slice(0, 30);
      P.design.watermarkText = v;
      ['#wmText', '#wmText3', '#wmText4'].forEach((s2) => { const o = $(s2); if (o && o !== e.target && o.value !== v) o.value = v; });
      changed(); S.dirty = true;
      if (stepIs(2)) scheduleThumbs(true);
      if (stepIs(4)) renderExportInfo();
    });
  });

  // ── 3단계
  $('#playBtn').addEventListener('click', play);
  const tlBox = $('#timeline');
  let tlDown = false;
  tlBox.addEventListener('pointerdown', (e) => { tlDown = true; seekFromTimeline(e); });
  tlBox.addEventListener('pointermove', (e) => { if (tlDown && e.pointerType === 'mouse') seekFromTimeline(e); });
  window.addEventListener('pointerup', () => { tlDown = false; });
  window.addEventListener('resize', () => { S.tlSig = ''; if (S.step === 3) renderTimeline(); S.dirty = true; });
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
  $('#scenePhotos').addEventListener('click', (e) => {
    const b = e.target.closest('[data-photo]'); const ts = curScene(); if (!b || !ts || ts.extra) return;
    P.scenes[ts.i].photoId = b.dataset.photo; changed();
    $$('#scenePhotos [data-photo]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    S.tlSig = ''; renderFaceUI(); setTimeout(renderFaceEditor, 80);
    const ph2 = facePhoto(); if (ph2 && faceNeedsDetect(ph2)) detectFaces([ph2], true);
  });
  $('#sceneUpload').addEventListener('change', async (e) => {
    const ts = curScene(); if (!ts || ts.extra) return;
    const added = await importFiles(e.target.files); e.target.value = '';
    if (added[0]) { P.scenes[ts.i].photoId = added[0].id; changed(); setTimeout(renderSceneProp, 120); }
  });
  $('#sceneText').addEventListener('input', (e) => {
    const ts = curScene(); if (!ts || ts.extra) return;
    P.scenes[ts.i].text = e.target.value.replace(/\u2026/g, ' ').replace(/\n+/g, ' ');
    P.scenes[ts.i].cues = null;
    changed(); clearTimeout(S.cueT); S.cueT = setTimeout(renderSceneProp, 400);
  });
  $('#bgmSwitch3').addEventListener('change', (e) => {
    unlockAudio();
    const id = $('#bgmSel').value || P.bgmLast || 'brightPiano';
    stopPreview(); pause();
    if (e.target.checked) { P.bgm.id = id; P.bgmLast = id; changed(); previewBgm(id); }
    else { P.bgmLast = P.bgm.id; P.bgm.id = 'none'; changed(); }
    const bsw = $('#bgmSwitch'); if (bsw) bsw.checked = !!e.target.checked;
  });
  // 곡을 바꾸면 나던 소리를 즉시 완전히 끊고 새 곡으로 바로 바꾼다 (겹침 없음)
  $('#bgmSel').addEventListener('change', (e) => { unlockAudio(); applyBgm3(e.target.value); });
  $('#bgmPreview3').addEventListener('click', () => {
    unlockAudio();
    if (S.preview) { stopPreview(); return; }
    const id = $('#bgmSel').value || P.bgm.id;
    if (!id || id === 'none') return;
    P.bgm.id = id; P.bgmLast = id; $('#bgmSwitch3').checked = true; changed();
    previewBgm(id);
  });
  // ── 4단계
  $('#exportBtn').addEventListener('click', () => { unlockAudio(); startExport(); });
  $('#exportPlay').addEventListener('click', playExportPreview);
  $('#voiceMake3').addEventListener('click', async () => {
    unlockAudio();
    const btn = $('#voiceMake3');
    btn.disabled = true;
    try {
      await ensureVoice($('#voiceStatus'));
      S.tl = null; S.tlSig = ''; S.dirty = true;
      renderEdit();
      toast('목소리를 만들었어요. 재생 버튼을 누르면 목소리까지 들려요.', 'ok');
    } catch (e) { toast(e.message || '목소리를 만들지 못했어요.', 'err'); }
    finally { btn.disabled = false; }
  });
  $('#voicePrepTop').addEventListener('click', prepVoice);
  $('#downloadLink').addEventListener('click', saveResult);
  $('#exportCancel').addEventListener('click', () => { S.cancelExport = true; });
  $('#exportAgain').addEventListener('click', resetExport);
  $('#backToEdit').addEventListener('click', () => goStep(3));
  $('#ogDownload').addEventListener('click', saveThumb);
  $('#copyScript').addEventListener('click', copyScript);

  // 설정
  $('#apiKeySave').addEventListener('click', () => {
    root.apiKey = $('#apiKey').value.trim();
    saveRoot(); closeSettings(); pvCache.clear(); updateKeyState();
    toast(root.apiKey ? 'API 키를 이 브라우저에 저장했어요.' : '설정을 저장했어요.', 'ok');
    if (P && !$('#editor').hidden) { goStep(S.step, true); invalidate(); }
  });
  $('#apiKeyDel').addEventListener('click', () => {
    root.apiKey = ''; $('#apiKey').value = ''; saveRoot(); pvCache.clear(); updateKeyState();
    toast('API 키를 삭제했어요.');
    if (P && !$('#editor').hidden) { goStep(S.step, true); invalidate(); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' && e.key !== ' ') return;
    if ($('#editor').hidden || S.step !== 3) return;
    const t = e.target;
    if (t.closest && t.closest('input, textarea, select, [contenteditable="true"], dialog[open]')) return;
    if (t.closest && t.closest('[role="radio"], #props button')) return;
    e.preventDefault();
    play();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.playing && !S.exporting) pause(); });
  window.addEventListener('pagehide', () => { if (P) saveNow(); });
}
function renderTitleViewOnly() {
  const t1 = P.design.title1 || '', t2 = P.design.title2 || '';
  $('#titleView').innerHTML = t1 || t2
    ? `<p class="tv-1">${esc(t1)}</p><p class="tv-2">${esc((t2 || '').replace(/\*/g, ''))}</p>`
    : '<p class="muted small">제목이 아직 없어요.</p>';
}

/* ───────────────────────── 시작 ───────────────────────── */
async function boot() {
  root = loadRoot();
  bind();
  updateKeyState();
  renderProjects();
  try { initAds(); } catch (e) { /* 광고 실패는 무시 */ }
  fontsReady = withTimeout(E.ensureFonts(E.SAMPLE_SCRIPT + E.SAMPLE_TITLE.join(' ') + 'CARD SAMPLE 정리'), 3500);
  await fontsReady;
  startHero();
  requestAnimationFrame(loop);
  E.preloadSamples().then(() => { renderHeroGallery(); S.dirty = true; });
  // 녹화 도중 페이지가 새로고침됐는지 표시를 읽어 둔다 (아이폰 메모리 부족·공유 시트 복귀 대비)
  let crashExport = '';
  try { crashExport = localStorage.getItem('sp_exporting') || ''; } catch (e) { /* noop */ }
  if (root.lastView === 'editor' && root.currentId && localStorage.getItem(PKEY(root.currentId))) {
    try { await openProject(root.currentId, true); } catch (e) { /* 프로젝트 복구 실패는 무시하고 랜딩에 머문다 */ }
  }
  if (crashExport) {
    try { localStorage.removeItem('sp_exporting'); } catch (e) { /* noop */ }
    if (P && P.id === crashExport) {
      // 완성 영상이 기기에 저장돼 있으면 그 카드가 이미 떠 있다 — 없으면 다시 만들라고 알린다
      setTimeout(async () => {
        if (S.result) return;
        const ok = await restoreSavedResult(P.id);
        if (!ok) toast('영상 녹화 도중 페이지가 새로고침됐어요. 결과가 저장되지 않았어요. 4단계에서 “영상 만들기”를 다시 눌러 주세요.', 'err');
      }, 400);
    }
  }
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
  log('over15 multiword', bad.length, 'title', P.design.title1, '/', P.design.title2);
  log('mime', M.pickMime());
  for (let s = 1; s <= 4; s++) goStep(s);
  log('steps ok, saved', !!localStorage.getItem(PKEY(P.id)));
}

boot();
