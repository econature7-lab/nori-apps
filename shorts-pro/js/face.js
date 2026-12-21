// 쇼츠픽 Pro — 브라우저 안에서만 도는 얼굴 감지 (100% 무료·로그인 없음)
//   1) MediaPipe Tasks Vision FaceDetector 의 full-range BlazeFace 모델을 사진을 겹치는 조각(타일)으로 나눠 돌린다.
//      full-range 모델은 여러 명이 있는 야외 사진·작은 얼굴에 강하고, 타일로 나눠 돌리면 멀리 선 어린이 얼굴도
//      모델 입력(192px) 안에서 충분히 커져서 잡힌다. 같은 얼굴이 여러 타일에서 잡히면 표(vote)가 쌓인다.
//   2) 실패하면 브라우저 내장 FaceDetector(크롬 계열)로 한 번 더 시도
// 사진은 밖으로 나가지 않는다. 모델·wasm만 CDN에서 한 번 받아 브라우저가 캐시한다.

const V = '1.5.0';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${V}`;
const MODEL_FULL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_full_range/float16/1/blaze_face_full_range.tflite';

// 타일 설정 — 사진 한 변의 45% 크기 창을 50%씩 겹쳐 4×4쯤(작은 사진은 더 적게) 훑는다
const TILE_F = 0.45;
const TILE_STEP = 0.5;
const MIN_CONF = 0.3;
// 표·점수 기준: 타일 2곳 이상에서 잡혔거나(votes≥2) 점수가 아주 높으면 얼굴로 인정, 1곳에서 낮은 점수만 나온 곳(나뭇잎·천 오인)은 버린다
const MIN_VOTES = 2, MIN_SCORE_VOTED = 0.45, MIN_SCORE_SINGLE = 0.62;
// full-range 모델의 박스는 눈썹~입 쪽으로 타이트하다 — 가면·스티커 크기 계산에 쓰는 기존 상자 크기와 맞추려고 눈 중심 기준으로 조금 넓힌다
const BOX_EXPAND = 1.36;

let detectorP = null;
let lastErr = '';

/** 마지막 실패 이유 (안내 문구에 쓴다) */
export function faceError() { return lastErr; }

async function makeDetector(delegate) {
  const { FaceDetector, FilesetResolver } = await import(`${CDN}/vision_bundle.mjs`);
  const fileset = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
  return FaceDetector.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_FULL, delegate },
    runningMode: 'IMAGE',
    minDetectionConfidence: MIN_CONF,
    minSuppressionThreshold: 0.3,
  });
}

/** 감지기 준비 — 처음 한 번만 모델(약 1MB)과 wasm을 받는다 */
export function ensure() {
  if (!detectorP) {
    const work = (async () => {
      // CPU(XNNPACK WASM)가 GPU(WebGL)보다 훨씬 빠르고 안정적이다 — 이 모델(192px full-range)은 CPU로 한 장 20~40ms
      try { return await makeDetector('CPU'); }
      catch (e) { return await makeDetector('GPU'); }
    })();
    // 아주 느린 네트워크에서 wasm(3.5MB)+모델(1MB) 받다가 영영 기다리지 않도록 상한을 둔다
    const limit = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 90000));
    detectorP = Promise.race([work, limit]).then(
      (d) => d,
      (e) => { lastErr = String((e && e.message) || e); detectorP = null; throw e; },
    );
  }
  return detectorP;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function iou(a, b) {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y), x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const u = a.w * a.h + b.w * b.h - inter;
  return u > 0 ? inter / u : 0;
}
const eyeMid = (d) => (d.eyes && d.eyes.length === 2
  ? { x: (d.eyes[0].x + d.eyes[1].x) / 2, y: (d.eyes[0].y + d.eyes[1].y) / 2 }
  : { x: d.x + d.w / 2, y: d.y + d.h / 2 });

/** 같은 얼굴인가 — 박스가 많이 겹치거나, 눈 중점이 가까우면(타일 경계에서 얼굴이 반으로 잘려 박스가 달라진 경우) 같은 얼굴로 묶는다 */
function sameFace(a, b) {
  if (iou(a, b) > 0.3) return true;
  const am = eyeMid(a), bm = eyeMid(b);
  const size = Math.max(a.w, a.h, b.w, b.h);
  if (Math.hypot(am.x - bm.x, am.y - bm.y) < size * 0.5) return true;
  // 한 박스의 중심이 다른 박스 안에 들어가는 경우
  const inside = (p, q) => p.x > q.x - q.w * 0.15 && p.x < q.x + q.w * 1.15 && p.y > q.y - q.h * 0.15 && p.y < q.y + q.h * 1.15;
  return inside(am, b) && inside(bm, a);
}

/** 감지 결과 배열(픽셀 기준)을 묶고 거른다 → 얼굴 배열 */
function mergeDetections(raw) {
  raw.sort((a, b) => b.score - a.score);
  const clusters = [];
  for (const d of raw) {
    const c = clusters.find((c) => c.members.some((m) => sameFace(m, d)));
    if (c) { c.members.push(d); c.tiles.add(d.tile); if (d.score > c.best.score) c.best = d; }
    else clusters.push({ members: [d], tiles: new Set([d.tile]), best: d });
  }
  const out = [];
  for (const c of clusters) {
    const votes = c.tiles.size;
    const score = c.best.score;
    if (!((votes >= MIN_VOTES && score >= MIN_SCORE_VOTED) || score >= MIN_SCORE_SINGLE)) continue;
    // 대표 박스: 가장 높은 점수로 잡힌 멤버의 박스 (여러 타일 박스를 합치면 상자가 실제 얼굴보다 커진다)
    const b = c.best;
    // 눈: 점수가 가장 높은 멤버의 좌표를 쓴다
    const eyeSrc = (c.best.eyes && c.best) || c.members.find((m) => m.eyes) || null;
    const eyes = eyeSrc ? eyeSrc.eyes.map((e) => ({ x: e.x, y: e.y })) : null;
    out.push({ x: b.x, y: b.y, w: b.w, h: b.h, eyes, score, votes });
  }
  // 합치고 난 뒤에도 겹치는 게 있으면 점수 높은 쪽만 남긴다
  out.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const d of out) {
    if (kept.some((k) => iou(k, d) > 0.4 || Math.hypot(eyeMid(k).x - eyeMid(d).x, eyeMid(k).y - eyeMid(d).y) < Math.max(d.w, d.h) * 0.35)) continue;
    kept.push(d);
  }
  return kept;
}

/** 사진 한 장 → 얼굴 배열 [{x,y,w,h,eyes?,score?}] (사진 픽셀 기준)
 *  eyes: 양쪽 눈 키포인트(사진 픽셀) — 가면을 눈 위치·기울기에 맞춰 그리는 데 쓴다. */
export async function detectFaces(source) {
  const sw = Number(source.naturalWidth || source.videoWidth || source.width || 0);
  const sh = Number(source.naturalHeight || source.videoHeight || source.height || 0);
  lastErr = '';   // 한 장에서 난 오류가 다음 사진으로 번지지 않게 매번 초기화한다
  try {
    const d = await ensure();
    const raw = [];
    const grab = (canvas, ox, oy, tileKey, cutEdge) => {
      let r;
      try { r = d.detect(canvas); } catch (e) { return; }   // 타일 한 개가 실패해도 나머지 타일은 계속 본다
      const list = (r && r.detections) || [];
      const cw = canvas.width, ch = canvas.height;
      for (const it of list) {
        const b = it.boundingBox || (it.locationData && it.locationData.relativeBoundingBox);
        if (!b) continue;
        const bx = Number(b.originX ?? b.x ?? 0), by = Number(b.originY ?? b.y ?? 0);
        const bw = Number(b.width || 0), bh = Number(b.height || 0);
        if (!(bw > 0 && bh > 0)) continue;
        // 타일 가장자리에 걸쳐 얼굴이 잘린 감지는 버린다(다른 타일·전체 패스에서 온전한 얼굴을 잡는다)
        if (cutEdge && (bx <= 1.5 || by <= 1.5 || bx + bw >= cw - 1.5 || by + bh >= ch - 1.5)) continue;
        const kp = Array.isArray(it.keypoints) ? it.keypoints : [];
        const e2 = kp.slice(0, 2).filter((k) => k && Number.isFinite(k.x) && Number.isFinite(k.y));
        const score = (it.categories && it.categories[0] && Number(it.categories[0].score)) || 0;
        raw.push({
          tile: tileKey, score,
          x: ox + bx, y: oy + by, w: bw, h: bh,
          eyes: e2.length === 2 ? e2.map((k) => ({ x: ox + k.x * cw, y: oy + k.y * ch })) : null,
        });
      }
    };
    // 1) 사진 전체 한 번 (큰 얼굴·클로즈업용)
    const full = document.createElement('canvas');
    full.width = sw; full.height = sh;
    full.getContext('2d').drawImage(source, 0, 0, sw, sh);
    grab(full, 0, 0, 'full', false);
    // 2) 겹치는 타일로 나눠 여러 명·작은 얼굴까지
    if (sw >= 160 && sh >= 120) {
      const winW = Math.round(sw * TILE_F), winH = Math.round(sh * TILE_F);
      const stepX = Math.max(16, Math.round(winW * TILE_STEP)), stepY = Math.max(16, Math.round(winH * TILE_STEP));
      const xs = []; for (let x = 0; x < sw; x += stepX) { xs.push(x); if (x + winW >= sw) break; } if (xs[xs.length - 1] + winW < sw) xs.push(Math.max(0, sw - winW));
      const ys = []; for (let y = 0; y < sh; y += stepY) { ys.push(y); if (y + winH >= sh) break; } if (ys[ys.length - 1] + winH < sh) ys.push(Math.max(0, sh - winH));
      const tile = document.createElement('canvas');
      tile.width = winW; tile.height = winH;
      const tctx = tile.getContext('2d');
      let ti = 0;
      for (const y of ys) for (const x of xs) {
        tctx.clearRect(0, 0, winW, winH);
        tctx.drawImage(full, x, y, winW, winH, 0, 0, winW, winH);
        grab(tile, x, y, `t${ti++}`, true);
      }
      // 아이폰 사파리 메모리 압박을 줄이려고 큰 캔버스의 백스토어를 바로 놓아 준다
      tile.width = 0; tile.height = 0;
    }
    full.width = 0; full.height = 0;
    let boxes = mergeDetections(raw);
    if (!boxes.length) throw new Error('no_face');
    // 가면 크기 계산에 맞게 눈 중심 기준으로 상자를 살짝 넓힌다
    boxes = boxes.map((b) => {
      const m = eyeMid(b);
      const nw = b.w * BOX_EXPAND, nh = b.h * BOX_EXPAND;
      const nx = clamp(m.x - nw / 2, 0, Math.max(0, sw - 8));
      const ny = clamp(m.y - nh / 2, 0, Math.max(0, sh - 8));
      return {
        x: nx, y: ny, w: Math.min(nw, sw - nx), h: Math.min(nh, sh - ny),
        score: +b.score.toFixed(2),
        eyes: b.eyes ? b.eyes.map((e) => ({ x: clamp(e.x, 0, sw), y: clamp(e.y, 0, sh) })) : undefined,
      };
    });
    // 왼쪽 → 오른쪽, 위 → 아래 순서로 정렬해 두면 장면별 목록이 안정적이다
    boxes.sort((a, b) => (Math.round((a.x + a.w / 2) / (sw * 0.08)) - Math.round((b.x + b.w / 2) / (sw * 0.08))) || (a.y - b.y));
    return boxes;
  } catch (e) {
    if (e && e.message !== 'no_face') lastErr = String((e && e.message) || e);
  }
  // 2차: 브라우저 내장 감지기 (크롬 계열만)
  if ('FaceDetector' in window) {
    try {
      const det = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 10 });
      const res = await det.detect(source);
      return res.map((f) => {
        const bb = f.boundingBox;
        const box = { x: Number(bb.x ?? bb.left ?? 0), y: Number(bb.y ?? bb.top ?? 0), w: Number(bb.width || 0), h: Number(bb.height || 0) };
        const lm = Array.isArray(f.landmarks) ? f.landmarks : [];
        const e = lm.filter((l) => l && l.type === 'eye' && l.locations && l.locations[0]).map((l) => ({ x: l.locations[0].x, y: l.locations[0].y }));
        if (e.length === 2) box.eyes = e;
        return box;
      }).filter((b) => b.w > 0 && b.h > 0);
    } catch (e) { lastErr = String((e && e.message) || e); }
  }
  if (lastErr && lastErr !== 'no_face' && !/no_face/.test(lastErr)) throw new Error(lastErr);
  return [];
}
