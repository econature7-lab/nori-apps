// 쇼츠픽 Pro — 광고 (Google AdSense). 실패하면 조용히 숨김, 앱 기능과 완전히 분리.
// ▶ 광고 교체 지점: 아래 상수만 바꾸면 됩니다.
export const ADSENSE_CLIENT = 'ca-pub-4573835949367886';

function hide(el) { const box = el.closest('[data-ad-box]') || el; box.hidden = true; box.classList.add('ad-hidden'); }

function adsenseReady() {
  return new Promise((resolve) => {
    const s = document.querySelector('script[src*="adsbygoogle.js"]');
    if (!s) return resolve(false);
    if (window.adsbygoogle && window.adsbygoogle.loaded) return resolve(true);
    let done = false;
    const fin = (v) => { if (!done) { done = true; resolve(v); } };
    s.addEventListener('load', () => fin(true), { once: true });
    s.addEventListener('error', () => fin(false), { once: true });
    setTimeout(() => fin(!!(window.adsbygoogle && window.adsbygoogle.loaded)), 6000);
  });
}

const pushed = new WeakSet();
function fillSlot(ins) {
  if (pushed.has(ins)) return;
  if (!ins.offsetParent && getComputedStyle(ins).display !== 'block') return; // 숨겨진 슬롯은 나중에
  if (ins.closest('[hidden]') || ins.getBoundingClientRect().width < 50) return;
  pushed.add(ins);
  try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { hide(ins); return; }
  setTimeout(() => {
    const st = ins.getAttribute('data-ad-status');
    if (st === 'unfilled' || (!ins.querySelector('iframe') && ins.offsetHeight < 10)) hide(ins);
  }, 8000);
}

export function initAds() {
  const slots = [...document.querySelectorAll('ins.adsbygoogle')];
  slots.forEach((s) => s.setAttribute('data-ad-client', ADSENSE_CLIENT));
  adsenseReady().then((ok) => {
    if (!ok) { slots.forEach(hide); return; }
    slots.forEach(fillSlot);
  }).catch(() => slots.forEach(hide));
}
/** 에디터가 열린 뒤(데스크톱 레일 노출 시) 다시 호출 */
export function refreshAds() {
  if (!(window.adsbygoogle && window.adsbygoogle.loaded)) return;
  document.querySelectorAll('ins.adsbygoogle').forEach(fillSlot);
}
