// 쇼츠픽 Pro — 브라우저 안에서만 도는 얼굴 감지 (100% 무료·로그인 없음)
//   1) MediaPipe Tasks Vision FaceDetector (blaze_face_short_range) — 크롬·사파리 모두 동작
//   2) 안 되면 브라우저 내장 FaceDetector(크롬 계열)로 한 번 더 시도
// 사진은 밖으로 나가지 않는다. 모델·wasm만 CDN에서 한 번 받아 브라우저가 캐시한다.

const V = '0.10.14';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${V}`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

let detectorP = null;
let lastErr = '';

/** 마지막 실패 이유 (안내 문구에 쓴다) */
export function faceError() { return lastErr; }

async function makeDetector(delegate) {
  const { FaceDetector, FilesetResolver } = await import(`${CDN}/vision_bundle.mjs`);
  const fileset = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
  return FaceDetector.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode: 'IMAGE',
    minDetectionConfidence: 0.35,
  });
}

/** 감지기 준비 — 처음 한 번만 모델(약 230KB)과 wasm을 받는다 */
export function ensure() {
  if (!detectorP) {
    detectorP = (async () => {
      try { return await makeDetector('GPU'); }
      catch (e) { return await makeDetector('CPU'); }   // GPU 없는 기기·헤드리스 브라우저
    })().then(
      (d) => d,
      (e) => { lastErr = String((e && e.message) || e); detectorP = null; throw e; },
    );
  }
  return detectorP;
}

const px = (b) => ({
  x: Number(b.originX ?? b.x ?? 0),
  y: Number(b.originY ?? b.y ?? 0),
  w: Number(b.width || 0),
  h: Number(b.height || 0),
});

/** 사진 한 장 → 얼굴 배열 [{x,y,w,h,eyes?}] (사진 픽셀 기준)
 *  eyes: MediaPipe 키포인트 0·1번(오른쪽 눈·왼쪽 눈)을 사진 픽셀 좌표로 담는다 — 가면을 눈 위치·기울기에 맞춰 그리는 데 쓴다. */
export async function detectFaces(source) {
  const sw = Number(source.naturalWidth || source.videoWidth || source.width || 0);
  const sh = Number(source.naturalHeight || source.videoHeight || source.height || 0);
  try {
    const d = await ensure();
    const r = await d.detect(source);
    const list = (r && r.detections) || [];
    const out = [];
    for (const it of list) {
      const b = it.boundingBox || it.locationData && it.locationData.relativeBoundingBox;
      if (!b) continue;
      const box = px(b);
      if (!(box.w > 0 && box.h > 0)) continue;
      const kp = Array.isArray(it.keypoints) ? it.keypoints : [];
      const eyes = kp.slice(0, 2).filter((k) => k && Number.isFinite(k.x) && Number.isFinite(k.y));
      if (eyes.length === 2 && sw > 0 && sh > 0) {
        box.eyes = eyes.map((k) => ({ x: k.x * sw, y: k.y * sh }));
      }
      out.push(box);
    }
    if (out.length) return out;
  } catch (e) {
    lastErr = String((e && e.message) || e);
  }
  // 2차: 브라우저 내장 감지기 (크롬 계열만)
  if ('FaceDetector' in window) {
    try {
      const det = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 10 });
      const res = await det.detect(source);
      return res.map((f) => {
        const box = px(f.boundingBox);
        const lm = Array.isArray(f.landmarks) ? f.landmarks : [];
        const e = lm.filter((l) => l && l.type === 'eye' && l.locations && l.locations[0]).map((l) => ({ x: l.locations[0].x, y: l.locations[0].y }));
        if (e.length === 2) box.eyes = e;
        return box;
      }).filter((b) => b.w > 0 && b.h > 0);
    } catch (e) { lastErr = String((e && e.message) || e); }
  }
  if (lastErr) throw new Error(lastErr);
  return [];
}
