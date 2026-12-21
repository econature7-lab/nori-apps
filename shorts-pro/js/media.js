// 쇼츠픽 Pro — 오디오(BGM 합성·TTS·재생 시계)와 녹화(MediaRecorder)
const AC = window.AudioContext || window.webkitAudioContext;
const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const dbToGain = (db) => (db <= -60 ? 0 : Math.pow(10, db / 20));

/* ───────────────────────── BGM 프리셋 16종 ───────────────────────── */
const CH = {
  I: [0, 4, 7], ii: [2, 5, 9], iii: [4, 7, 11], IV: [5, 9, 12], V: [7, 11, 14], vi: [9, 12, 16],
  Imaj7: [0, 4, 7, 11], ii7: [2, 5, 9, 12], iii7: [4, 7, 11, 14], IVmaj7: [5, 9, 12, 16], V7: [7, 11, 14, 17], vi7: [9, 12, 16, 19],
  i: [0, 3, 7], iv: [5, 8, 12], VI: [8, 12, 15], III: [3, 7, 10], VII: [10, 14, 17], Vsus: [7, 12, 14],
};
export const BGM_PRESETS = [
  { id: 'ukulele', name: '어쿠스틱 우쿨렐레', mood: '산뜻·일상', bpm: 112, key: 60, bars: 8, prog: ['I', 'V', 'vi', 'IV'], layers: [{ inst: 'pluck', pat: 'strum', oct: 0, vel: 0.5 }, { inst: 'mallet', pat: 'melody', oct: 12, vel: 0.3 }], bass: 'root', drums: 'shaker' },
  { id: 'brightPiano', name: '밝은 피아노', mood: '긍정·정보', bpm: 118, key: 67, bars: 8, prog: ['I', 'IV', 'vi', 'V'], layers: [{ inst: 'piano', pat: 'arp8', oct: 0, vel: 0.45 }, { inst: 'piano', pat: 'melody', oct: 12, vel: 0.35 }], bass: 'root', drums: 'pop' },
  { id: 'calmPiano', name: '잔잔한 피아노', mood: '차분·감성', bpm: 72, key: 65, bars: 8, prog: ['I', 'iii', 'vi', 'IV'], layers: [{ inst: 'piano', pat: 'arp8', oct: 0, vel: 0.38 }, { inst: 'pad', pat: 'sustain', oct: -12, vel: 0.12 }], bass: 'none', drums: 'none' },
  { id: 'warmGuitar', name: '따뜻한 기타', mood: '포근·리뷰', bpm: 92, key: 62, bars: 8, prog: ['I', 'vi', 'IV', 'V'], layers: [{ inst: 'pluck', pat: 'finger', oct: -12, vel: 0.5 }], bass: 'soft', drums: 'none' },
  { id: 'travel', name: '여행 브이로그', mood: '설렘·여행', bpm: 120, key: 69, bars: 8, prog: ['IV', 'V', 'iii', 'vi'], layers: [{ inst: 'pluck', pat: 'strum', oct: -12, vel: 0.45 }, { inst: 'mallet', pat: 'melody', oct: 12, vel: 0.32 }], bass: 'pulse', drums: 'pop' },
  { id: 'cafeJazz', name: '카페 재즈', mood: '여유·카페', bpm: 96, key: 65, bars: 8, prog: ['ii7', 'V7', 'Imaj7', 'vi7'], layers: [{ inst: 'epiano', pat: 'swing', oct: 0, vel: 0.36 }], bass: 'walk', drums: 'jazz' },
  { id: 'lofi', name: '로파이', mood: '공부·밤', bpm: 78, key: 63, bars: 8, prog: ['Imaj7', 'vi7', 'ii7', 'V7'], layers: [{ inst: 'epiano', pat: 'block', oct: 0, vel: 0.34 }, { inst: 'bell', pat: 'sparse', oct: 12, vel: 0.12 }], bass: 'soft', drums: 'lofi', vinyl: true },
  { id: 'marimba', name: '산뜻한 마림바', mood: '귀여움·팁', bpm: 116, key: 60, bars: 8, prog: ['I', 'IV', 'V', 'IV'], layers: [{ inst: 'mallet', pat: 'arp16', oct: 0, vel: 0.36 }], bass: 'pulse', drums: 'shaker' },
  { id: 'musicbox', name: '동화 오르골', mood: '동화·아기', bpm: 84, key: 72, bars: 8, prog: ['I', 'vi', 'IV', 'V'], layers: [{ inst: 'bell', pat: 'arp8', oct: 0, vel: 0.3 }, { inst: 'bell', pat: 'melody', oct: 12, vel: 0.22 }], bass: 'none', drums: 'none' },
  { id: 'dawn', name: '새벽 감성', mood: '새벽·고백', bpm: 70, key: 57, bars: 8, prog: ['vi', 'IV', 'I', 'V'], layers: [{ inst: 'pad', pat: 'sustain', oct: 0, vel: 0.16 }, { inst: 'piano', pat: 'sparse', oct: 12, vel: 0.3 }], bass: 'soft', drums: 'none' },
  { id: 'dream', name: '몽환 패드', mood: '몽환·뷰티', bpm: 60, key: 64, bars: 8, prog: ['Imaj7', 'IVmaj7', 'vi7', 'IVmaj7'], layers: [{ inst: 'pad', pat: 'sustain', oct: 0, vel: 0.2 }, { inst: 'bell', pat: 'sparse', oct: 12, vel: 0.16 }], bass: 'none', drums: 'none' },
  { id: 'pop', name: '밝은 팝', mood: '신남·쇼핑', bpm: 124, key: 60, bars: 8, prog: ['I', 'V', 'vi', 'IV'], layers: [{ inst: 'synth', pat: 'arp8', oct: 0, vel: 0.3 }, { inst: 'pluck', pat: 'melody', oct: 12, vel: 0.3 }], bass: 'pulse', drums: 'full' },
  { id: 'cinematic', name: '시네마틱', mood: '웅장·반전', bpm: 80, key: 62, bars: 8, prog: ['i', 'VI', 'III', 'VII'], layers: [{ inst: 'strings', pat: 'sustain', oct: 0, vel: 0.24 }, { inst: 'piano', pat: 'arp8', oct: 12, vel: 0.22 }], bass: 'soft', drums: 'taiko' },
  { id: 'strings', name: '잔잔한 스트링', mood: '감동·후기', bpm: 66, key: 67, bars: 8, prog: ['I', 'vi', 'IV', 'V'], layers: [{ inst: 'strings', pat: 'sustain', oct: 0, vel: 0.24 }, { inst: 'pluck', pat: 'sparse', oct: 12, vel: 0.22 }], bass: 'soft', drums: 'none' },
  { id: 'classic', name: '경쾌한 클래식', mood: '경쾌·요리', bpm: 132, key: 62, bars: 8, prog: ['I', 'IV', 'Vsus', 'V'], layers: [{ inst: 'piano', pat: 'alberti', oct: 0, vel: 0.36 }, { inst: 'strings', pat: 'melody', oct: 12, vel: 0.16 }], bass: 'root', drums: 'none' },
  { id: 'water', name: '물방울 앰비언트', mood: '힐링·자연', bpm: 64, key: 65, bars: 8, prog: ['Imaj7', 'vi7', 'IVmaj7', 'Imaj7'], layers: [{ inst: 'pad', pat: 'sustain', oct: 0, vel: 0.15 }], bass: 'none', drums: 'none', drops: true },
];

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function makeInstruments(oc, out) {
  const nb = oc.createBuffer(1, oc.sampleRate * 1, oc.sampleRate);
  const nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const env = (g, t, a, peak, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
  const osc = (type, f, t, end, dst, detune = 0) => { const o = oc.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(dst); o.start(t); o.stop(end); return o; };
  const noise = (t, dur, filt, fq, peak, dec) => {
    const s = oc.createBufferSource(); s.buffer = nb;
    const f = oc.createBiquadFilter(); f.type = filt; f.frequency.value = fq; f.Q.value = 0.8;
    const g = oc.createGain(); env(g, t, 0.002, peak, dec);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.05);
  };
  return {
    pluck(t, m, v, d = 1.1) {
      const f = midiHz(m), lp = oc.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.5);
      const g = oc.createGain(); env(g, t, 0.004, v, d); lp.connect(g); g.connect(out);
      osc('triangle', f, t, t + d + 0.1, lp); const s = oc.createGain(); s.gain.value = 0.35; s.connect(lp); osc('sawtooth', f, t, t + d + 0.1, s);
    },
    synth(t, m, v, d = 0.4) {
      const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3000, t); lp.frequency.exponentialRampToValueAtTime(900, t + d);
      const g = oc.createGain(); env(g, t, 0.006, v * 0.6, d); lp.connect(g); g.connect(out);
      osc('square', midiHz(m), t, t + d + 0.1, lp, -6); osc('sawtooth', midiHz(m), t, t + d + 0.1, lp, 6);
    },
    piano(t, m, v, d = 2.2) {
      const f = midiHz(m), g = oc.createGain(); env(g, t, 0.004, v, d); g.connect(out);
      osc('sine', f, t, t + d + 0.1, g); const h = oc.createGain(); h.gain.setValueAtTime(0.4, t); h.gain.exponentialRampToValueAtTime(0.01, t + 0.6); h.connect(g); osc('triangle', f * 2, t, t + d, h);
      const h3 = oc.createGain(); h3.gain.value = 0.08; h3.connect(g); osc('sine', f * 3, t, t + 0.8, h3);
    },
    epiano(t, m, v, d = 1.6) {
      const f = midiHz(m), lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
      const g = oc.createGain(); env(g, t, 0.01, v, d); lp.connect(g); g.connect(out);
      osc('sine', f, t, t + d + 0.1, lp); const b = oc.createGain(); b.gain.setValueAtTime(0.25, t); b.gain.exponentialRampToValueAtTime(0.001, t + 0.3); b.connect(lp); osc('sine', f * 7, t, t + 0.35, b);
      const tr = oc.createGain(); tr.gain.value = 0.25; tr.connect(lp); osc('triangle', f, t, t + d, tr, 4);
    },
    mallet(t, m, v, d = 0.55) {
      const f = midiHz(m), g = oc.createGain(); env(g, t, 0.002, v, d); g.connect(out);
      osc('sine', f, t, t + d + 0.05, g); const h = oc.createGain(); h.gain.setValueAtTime(0.35, t); h.gain.exponentialRampToValueAtTime(0.001, t + 0.09); h.connect(g); osc('sine', f * 3.93, t, t + 0.12, h);
    },
    bell(t, m, v, d = 1.8) {
      const f = midiHz(m), g = oc.createGain(); env(g, t, 0.002, v, d); g.connect(out);
      osc('sine', f, t, t + d + 0.05, g); const h = oc.createGain(); h.gain.setValueAtTime(0.3, t); h.gain.exponentialRampToValueAtTime(0.001, t + 0.7); h.connect(g); osc('sine', f * 2.76, t, t + 0.8, h);
      const h2 = oc.createGain(); h2.gain.setValueAtTime(0.12, t); h2.gain.exponentialRampToValueAtTime(0.001, t + 0.3); h2.connect(g); osc('sine', f * 5.4, t, t + 0.35, h2);
    },
    pad(t, m, v, d) {
      const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.4;
      const g = oc.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 0.5, t + Math.min(0.9, d * 0.4)); g.gain.setValueAtTime(v * 0.5, t + d * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.8);
      lp.connect(g); g.connect(out);
      [-8, 0, 8].forEach((dt) => osc('sawtooth', midiHz(m), t, t + d + 0.9, lp, dt));
    },
    strings(t, m, v, d) {
      const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
      const g = oc.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 0.45, t + Math.min(0.5, d * 0.4)); g.gain.setValueAtTime(v * 0.45, t + d * 0.85); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.5);
      lp.connect(g); g.connect(out);
      const lfo = oc.createOscillator(); lfo.frequency.value = 5.2; const ld = oc.createGain(); ld.gain.value = 6; lfo.connect(ld); lfo.start(t); lfo.stop(t + d + 0.6);
      [-6, 5].forEach((dt) => { const o = osc('sawtooth', midiHz(m), t, t + d + 0.6, lp, dt); ld.connect(o.detune); });
    },
    bass(t, m, v, d = 0.5) {
      const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
      const g = oc.createGain(); env(g, t, 0.006, v, d); lp.connect(g); g.connect(out);
      osc('sine', midiHz(m), t, t + d + 0.1, lp); const tr = oc.createGain(); tr.gain.value = 0.3; tr.connect(lp); osc('triangle', midiHz(m), t, t + d + 0.1, tr);
    },
    kick(t, v = 0.9) {
      const o = oc.createOscillator(), g = oc.createGain();
      o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      env(g, t, 0.002, v, 0.32); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
    },
    taiko(t, v = 0.9) {
      const o = oc.createOscillator(), g = oc.createGain();
      o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.3);
      env(g, t, 0.004, v, 0.9); o.connect(g); g.connect(out); o.start(t); o.stop(t + 1);
      noise(t, 0.2, 'lowpass', 400, v * 0.4, 0.25);
    },
    snare(t, v = 0.4) { noise(t, 0.2, 'bandpass', 1900, v, 0.17); },
    clap(t, v = 0.4) { [0, 0.012, 0.024].forEach((d) => noise(t + d, 0.1, 'bandpass', 1400, v * 0.7, 0.11)); },
    hat(t, v = 0.15) { noise(t, 0.05, 'highpass', 7500, v, 0.045); },
    shaker(t, v = 0.12) { noise(t, 0.08, 'highpass', 5200, v, 0.07); },
    brush(t, v = 0.08) { noise(t, 0.2, 'bandpass', 3500, v, 0.2); },
    drop(t, m, v = 0.3) {
      const o = oc.createOscillator(), g = oc.createGain(); const f = midiHz(m);
      o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.7, t + 0.07);
      env(g, t, 0.002, v, 0.28); o.type = 'sine'; o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.35);
    },
    vinyl(t, len) {
      const s = oc.createBufferSource(); s.buffer = nb; s.loop = true;
      const f = oc.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2500; f.Q.value = 0.3;
      const g = oc.createGain(); g.gain.value = 0.012; s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + len);
    },
    noise,
  };
}

function voice(chord, key, oct) {
  return chord.map((n) => { let m = key + n + oct; while (m > key + oct + 14) m -= 12; return m; }).sort((a, b) => a - b);
}

/** 프리셋 1루프(8~16마디)를 OfflineAudioContext로 합성 → AudioBuffer */
export async function renderBgmLoop(preset) {
  const beat = 60 / preset.bpm, bar = beat * 4, loopLen = bar * preset.bars;
  const sr = 44100, tail = 2.5;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const oc = new OAC(1, Math.ceil((loopLen + tail) * sr), sr);
  const comp = oc.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.connect(oc.destination);
  const I = makeInstruments(oc, comp);
  const R = rng(preset.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  if (preset.vinyl) I.vinyl(0, loopLen + tail);
  let lastMel = null;
  for (let b = 0; b < preset.bars; b++) {
    const t0 = b * bar, name = preset.prog[b % preset.prog.length], chord = CH[name] || CH.I;
    for (const L of preset.layers) {
      const notes = voice(chord, preset.key, L.oct);
      const play = (t, m, v, d) => I[L.inst](t, m, v * L.vel, d);
      switch (L.pat) {
        case 'strum': {
          const pat = [1, 0, 0.7, 0.8, 0, 0.7, 0.9, 0.6];
          pat.forEach((a, k) => { if (!a) return; const up = k % 2; const ns = up ? [...notes].reverse() : notes; ns.forEach((m, j) => play(t0 + k * beat / 2 + j * 0.014, m, a, 0.9)); });
          break;
        }
        case 'finger': {
          const seq = [0, 2, 1, 2, 0, 2, 1, 2];
          seq.forEach((s, k) => play(t0 + k * beat / 2, k === 0 ? notes[0] - 12 : notes[s] + 12, k === 0 ? 1 : 0.7, 1.4));
          break;
        }
        case 'arp8': {
          const ext = [...notes, notes[0] + 12, notes[1] + 12];
          const seq = [0, 1, 2, 3, 4, 3, 2, 1];
          seq.forEach((s, k) => play(t0 + k * beat / 2, ext[s % ext.length], k % 4 ? 0.75 : 1, beat * 1.6));
          break;
        }
        case 'arp16': {
          const ext = [...notes, notes[0] + 12];
          for (let k = 0; k < 16; k++) { const s = [0, 1, 2, 3, 2, 1][k % 6]; play(t0 + k * beat / 4, ext[s], k % 4 ? 0.65 : 1); }
          break;
        }
        case 'alberti': {
          for (let k = 0; k < 16; k++) { const s = [0, 2, 1, 2][k % 4]; play(t0 + k * beat / 4, notes[s] + (s === 0 ? -12 : 0), k % 4 ? 0.6 : 0.9, 0.6); }
          break;
        }
        case 'block': notes.forEach((m) => { play(t0, m, 0.9, bar * 0.55); play(t0 + beat * 2.5, m, 0.6, bar * 0.4); }); break;
        case 'swing': notes.forEach((m) => { play(t0, m, 0.85, beat * 1.4); play(t0 + beat * 1.66, m, 0.6, beat); play(t0 + beat * 3, m, 0.5, beat); }); break;
        case 'sustain': notes.forEach((m) => play(t0, m, 0.9, bar)); break;
        case 'sparse': {
          const cnt = 2 + Math.floor(R() * 2);
          for (let k = 0; k < cnt; k++) play(t0 + Math.floor(R() * 8) * beat / 2, notes[Math.floor(R() * notes.length)] + 12, 0.6 + R() * 0.3, 1.8);
          break;
        }
        case 'melody': {
          for (let k = 0; k < 8; k++) {
            if (R() < 0.35 && k % 2) continue;
            const ext = [...notes, notes[0] + 12];
            let m = ext[Math.floor(R() * ext.length)];
            if (lastMel != null && Math.abs(m - lastMel) > 7) m = ext.reduce((p, c) => (Math.abs(c - lastMel) < Math.abs(p - lastMel) ? c : p), ext[0]);
            lastMel = m;
            play(t0 + k * beat / 2, m, k % 2 ? 0.7 : 0.95, beat * 0.9);
          }
          break;
        }
        default: break;
      }
    }
    const root = preset.key + chord[0] - 24;
    if (preset.bass === 'root') [0, 2].forEach((k) => I.bass(t0 + k * beat, root, 0.45, beat * 1.6));
    else if (preset.bass === 'soft') I.bass(t0, root, 0.35, bar * 0.9);
    else if (preset.bass === 'pulse') for (let k = 0; k < 8; k++) I.bass(t0 + k * beat / 2, root + (k === 7 ? 7 : 0), k % 2 ? 0.28 : 0.4, beat * 0.4);
    else if (preset.bass === 'walk') { const w = [0, chord[1] - chord[0], 7, chord[1] - chord[0] + (R() < 0.5 ? 1 : -1)]; w.forEach((d, k) => I.bass(t0 + k * beat, root + d, 0.4, beat * 0.9)); }
    const dr = preset.drums;
    if (dr === 'pop' || dr === 'full') {
      [0, 2].forEach((k) => I.kick(t0 + k * beat, 0.7)); if (dr === 'full') I.kick(t0 + 2.5 * beat, 0.5);
      [1, 3].forEach((k) => I.clap(t0 + k * beat, dr === 'full' ? 0.35 : 0.25));
      for (let k = 0; k < 8; k++) I.hat(t0 + k * beat / 2, k % 2 ? 0.07 : 0.11);
    } else if (dr === 'shaker') { for (let k = 0; k < 8; k++) I.shaker(t0 + k * beat / 2, k % 2 ? 0.06 : 0.1); I.kick(t0, 0.35); }
    else if (dr === 'lofi') { I.kick(t0, 0.7); I.kick(t0 + 2.6 * beat, 0.5); [1, 3].forEach((k) => I.snare(t0 + k * beat, 0.22)); for (let k = 0; k < 8; k++) I.hat(t0 + k * beat / 2 + (k % 2 ? beat * 0.08 : 0), 0.06); }
    else if (dr === 'jazz') { for (let k = 0; k < 4; k++) { I.brush(t0 + k * beat, 0.07); I.hat(t0 + k * beat + beat * 0.66, 0.05); } I.kick(t0, 0.3); }
    else if (dr === 'taiko') { I.taiko(t0, 0.7); if (b % 2) { I.taiko(t0 + beat * 2.5, 0.45); I.taiko(t0 + beat * 3, 0.55); } }
    if (preset.drops) { const cnt = 2 + Math.floor(R() * 3); for (let k = 0; k < cnt; k++) I.drop(t0 + R() * bar, preset.key + 24 + [0, 4, 7, 11, 12][Math.floor(R() * 5)], 0.18 + R() * 0.12); }
  }
  const rendered = await oc.startRendering();
  // 꼬리를 앞으로 겹쳐 끊김 없는 루프 + 노멀라이즈
  const n = Math.round(loopLen * sr);
  const src = rendered.getChannelData(0);
  const out = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: sr });
  const d = out.getChannelData(0);
  d.set(src.subarray(0, n));
  for (let i = n; i < src.length; i++) d[i - n] += src[i];
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
  if (peak > 0) { const k = 0.85 / peak; for (let i = 0; i < n; i++) d[i] *= k; }
  return out;
}
const bgmCache = new Map();
export function getBgmBuffer(id) {
  const p = BGM_PRESETS.find((x) => x.id === id);
  if (!p) return Promise.resolve(null);
  if (!bgmCache.has(id)) bgmCache.set(id, renderBgmLoop(p).catch((e) => { bgmCache.delete(id); throw e; }));
  return bgmCache.get(id);
}
/** 이미 만들어 둔(캐시된) 곡인지 */
export function bgmReady(id) { return bgmCache.has(id); }

/* ───────────────────────── 목소리 속도 (높낮이는 그대로, 빠르기만) ─────────────────────────
   재생 속도(playbackRate)만 올리면 1.5~2배에서 다람쥐 목소리가 된다.
   그래서 목소리 버퍼를 미리 WSOLA로 늘리고 줄여서, 미리듣기·타임라인·녹화가 모두
   같은 길이의 소리를 쓰게 한다(속도가 빨라지면 장면 길이도 그만큼 짧아져 자막 싱크가 맞는다). */
export const VOICE_SPEEDS = [1, 1.2, 1.5, 1.75, 2];
export function timeStretch(buffer, speed) {
  const k = Math.max(0.5, Math.min(3, Number(speed) || 1));
  if (!buffer || Math.abs(k - 1) < 0.005) return buffer;
  const sr = buffer.sampleRate;
  const x = buffer.getChannelData(0);
  const n = x.length;
  if (n < 2048) return buffer;
  const N = 1024;                        // 프레임 약 42ms(24kHz)
  const Hs = N / 2;                      // 합성 홉 — 50% 겹치면 Hann 창 합이 1이 된다
  const Ha = Math.max(1, Math.round(Hs * k)); // 분석 홉 (k배 빠르면 입력을 k배 더 건너뛴다)
  const S = N / 4;                       // ±탐색 폭
  const outLen = Math.max(1, Math.floor(n / k));
  const out = new AudioBuffer({ length: outLen, numberOfChannels: 1, sampleRate: sr });
  const y = out.getChannelData(0);
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  let prevA = -1;
  for (let m = 0; m * Hs < outLen + N; m++) {
    const ideal = Math.round(m * Ha);
    if (ideal >= n) break;
    let a = ideal;
    if (prevA >= 0) {
      const target = prevA + Hs;         // 앞 프레임이 자연스럽게 이어졌을 자리
      if (target + S < n) {
        let best = -Infinity, bestOff = 0;
        for (let d = -S; d <= S; d += 4) {
          const p = ideal + d;
          if (p < 0 || p + N >= n) continue;
          let sc = 0;
          for (let i = 0; i < S; i += 4) sc += x[p + i] * x[target + i];
          sc -= Math.abs(d) * 1e-4 * (Math.abs(sc) + 1); // 멀리 갈수록 손해
          if (sc > best) { best = sc; bestOff = d; }
        }
        a = ideal + bestOff;
      }
    }
    const base = m * Hs;
    if (base >= outLen) break;
    const lim = Math.min(N, n - a, outLen - base);
    for (let i = 0; i < lim; i++) y[base + i] += x[a + i] * win[i];
    prevA = a;
  }
  return out;
}

/* ───────────────────────── 재생 엔진 (오디오 시계 = 마스터 시계) ───────────────────────── */
export class AudioEngine {
  constructor() { this.ctx = null; this.session = null; }
  ensure() { if (!this.ctx && AC) this.ctx = new AC(); return this.ctx; }
  async resume() { const c = this.ensure(); if (c && c.state !== 'running') { try { await c.resume(); } catch (e) { /* noop */ } } return c; }
  async decode(arrayBuffer) { const c = this.ensure(); return await c.decodeAudioData(arrayBuffer.slice(0)); }
  /**
   * opts: { offset, total, bgm:{buffer,db,fade}, voices:[{buffer,at}], voiceDb, dest }
   * 반환: { now(): 타임라인 시각(초), stop() }
   */
  start(opts) {
    this.stop();
    const c = this.ensure();
    if (!c) { const t0 = performance.now() / 1000 - opts.offset; const s = { now: () => performance.now() / 1000 - t0, stop() {} }; this.session = s; return s; }
    const lead = 0.06, now = c.currentTime;
    const t0 = now + lead - opts.offset;
    // 오디오 컨텍스트가 정지 상태(자동재생 정책 등)면 벽시계로 대체해 영상이 멈추지 않게 함
    const wall0 = performance.now() / 1000 + lead - opts.offset;
    const useWall = () => c.state !== 'running';
    const out = opts.dest || c.destination;
    const master = c.createGain(); master.gain.value = 1; master.connect(out);
    const nodes = [];
    const total = opts.total;
    const at = (tl) => t0 + tl;
    if (c.state !== 'running') { try { c.resume(); } catch (e) { /* noop */ } }
    const hasVoice = !!(opts.voices && opts.voices.some((v) => v && v.buffer));
    if (opts.bgm && opts.bgm.buffer && opts.offset < total) {
      // 목소리가 있으면 음악은 0.2~0.25로 덕킹, 목소리가 없으면 조금 더 앞으로 내보낸다
      const b = opts.bgm, g = c.createGain(), target = dbToGain(b.db) * (hasVoice ? 1 : 1.9);
      const fade = b.fade ? 0.5 : 0.02;
      const s0 = Math.max(now + lead, at(opts.offset));
      if (opts.offset < fade) { g.gain.setValueAtTime(target * (opts.offset / fade), s0); g.gain.linearRampToValueAtTime(target, at(fade)); }
      else g.gain.setValueAtTime(target, s0);
      const fs = Math.max(opts.offset, total - fade);
      g.gain.setValueAtTime(target, Math.max(s0, at(fs)));
      g.gain.linearRampToValueAtTime(0.0001, at(total));
      const src = c.createBufferSource(); src.buffer = b.buffer; src.loop = true;
      src.connect(g); g.connect(master);
      src.start(s0, opts.offset % b.buffer.duration); src.stop(at(total) + 0.05);
      nodes.push(src);
    }
    if (opts.voices && opts.voices.length) {
      const vg = c.createGain(); vg.gain.value = dbToGain(opts.voiceDb ?? 0); vg.connect(master);
      for (const v of opts.voices) {
        if (!v || !v.buffer) continue;
        const end = v.at + v.buffer.duration;
        if (end <= opts.offset) continue;
        const src = c.createBufferSource(); src.buffer = v.buffer; src.connect(vg);
        if (v.at >= opts.offset) src.start(at(v.at)); else src.start(now + lead, opts.offset - v.at);
        nodes.push(src);
      }
    }
    const s = {
      audioOk: c.state === 'running',
      now: () => (useWall() ? performance.now() / 1000 - wall0 : c.currentTime - t0),
      stop: () => { nodes.forEach((n) => { try { n.stop(); } catch (e) { /* noop */ } try { n.disconnect(); } catch (e) { /* noop */ } }); try { master.disconnect(); } catch (e) { /* noop */ } },
    };
    this.session = s;
    return s;
  }
  stop() { if (this.session) { this.session.stop(); this.session = null; } }
  playBuffer(buffer, db = 0) {
    const c = this.ensure(); if (!c) return null;
    const g = c.createGain(); g.gain.value = dbToGain(db); g.connect(c.destination);
    const s = c.createBufferSource(); s.buffer = buffer; s.connect(g);
    s._gain = g;
    s.onended = () => { try { g.disconnect(); } catch (e) { /* noop */ } try { s.disconnect(); } catch (e) { /* noop */ } };
    s.start();
    return s;
  }
  /** 미리듣기 소스를 즉시 완전히 정지·해제한다 (곡을 바꿀 때 소리가 겹치지 않게) */
  stopSource(s) {
    if (!s) return;
    try { s.onended = null; } catch (e) { /* noop */ }
    try { s.stop(0); } catch (e) { /* noop */ }
    try { s.disconnect(); } catch (e) { /* noop */ }
    if (s._gain) { try { s._gain.gain.value = 0; s._gain.disconnect(); } catch (e) { /* noop */ } }
  }
}

/* ───────────────────────── Gemini (사용자 키 전용) ───────────────────────── */
export const VOICES = [
  { id: 'Kore', name: '코레', gender: '여성', tone: '또렷한 정보형', pitch: 1.05, rate: 1.0 },
  { id: 'Aoede', name: '아오이데', gender: '여성', tone: '산뜻한 브이로그', pitch: 1.2, rate: 1.05 },
  { id: 'Leda', name: '레다', gender: '여성', tone: '발랄한 일상톤', pitch: 1.3, rate: 1.08 },
  { id: 'Puck', name: '퍽', gender: '남성', tone: '밝고 활기찬 예능톤', pitch: 0.95, rate: 1.1 },
  { id: 'Charon', name: '카론', gender: '남성', tone: '차분한 내레이션', pitch: 0.8, rate: 0.95 },
  { id: 'Fenrir', name: '펜리르', gender: '남성', tone: '힘 있는 에너지', pitch: 0.75, rate: 1.12 },
];
/** 추천 BGM 10곡 — 분위기가 서로 겹치지 않게 골라 화면 맨 앞에 보여 주는 순서 (media.BGM_PRESETS 의 id) */
export const BGM_RECOMMENDED = [
  'brightPiano',  // 긍정·정보 (밝은 피아노)
  'ukulele',      // 산뜻·일상
  'travel',       // 설렘·여행
  'cafeJazz',     // 여유·카페
  'lofi',         // 공부·밤
  'warmGuitar',   // 포근·리뷰
  'calmPiano',    // 차분·감성
  'cinematic',    // 웅장·반전
  'pop',          // 신남·쇼핑
  'water',        // 힐링·자연
];
export const bgmOf = (id) => BGM_PRESETS.find((b) => b.id === id) || null;
const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
// 무료 티어에서 쓸 수 있는 모델만 쓴다 (Google AI Studio 결제 없이 동작).
export const TTS_MODELS = ['gemini-3.8-flash-tts', 'gemini-2.5-flash-preview-tts'];
export const TEXT_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];
export const TEXT_MODEL_LABEL = 'Gemini 2.5 Flash';

async function gfetch(model, key, body, signal) {
  const res = await fetch(`${API}${model}:generateContent`, {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch (e) { /* noop */ }
  if (!res.ok) {
    const msg = json?.error?.message || `HTTP ${res.status}`;
    const err = new Error(msg); err.status = res.status; throw err;
  }
  return json;
}
function friendly(e) {
  if (e.name === 'AbortError') return '요청을 취소했어요.';
  if (e.status === 400 && /API key/i.test(e.message)) return 'API 키가 올바르지 않아요. 설정에서 키를 확인해 주세요.';
  if (e.status === 403) return '이 키로는 권한이 없어요. Google AI Studio에서 키와 사용 설정을 확인해 주세요.';
  if (e.status === 429) return '요청 한도를 넘었어요. 잠시 후 다시 시도해 주세요.';
  if (e instanceof TypeError) return '네트워크 오류로 Gemini에 연결하지 못했어요.';
  return `Gemini 오류: ${e.message}`;
}

/** AI 대본 — 글 + (있으면) 사진 몇 장을 함께 보고 장면 흐름·상황에 맞는 스토리보드를 쓴다.
 *  opts: { photos: 0, images: [{ mime, data }] } — images 는 순서대로 영상에 나올 사진의 축소본(최대 8장, 내 Gemini 키로만 전송) */
export async function geminiScript(key, source, plan, sceneHint, opts = {}) {
  const toneName = { auto: '내용에 맞는 자연스러운 말투(~해요체 기본)', haeyo: '~해요체', seumnida: '~습니다체', banmal: '반말', community: '커뮤니티체(~함, ~임)' }[plan.tone] || '~해요체';
  const typeName = { auto: '원문에 가장 어울리는 구성(정보형·썰형·클립형 중 스스로 판단)', info: '핵심정보형(숫자·팁 위주)', story: '썰형(이야기 흐름·감정)', clip: '클립형(짧고 강한 문장)' }[plan.type] || '원문에 가장 어울리는 구성';
  const imgs = Array.isArray(opts.images) ? opts.images.filter((x) => x && x.data).slice(0, 8) : [];
  const photoCount = +opts.photos || 0;
  const photoNote = imgs.length
    ? `\n\n아래에는 이 영상에 순서대로 나올 사진 ${imgs.length}장(전체 ${photoCount || imgs.length}장 중 고른 것)이 첨부되어 있어요.
- 사진 속 상황(누가·무엇을·어디서 하고 있는지, 표정, 계절·분위기)을 읽고, 장면마다 그 흐름에 맞는 내레이션을 쓰세요.
- 첫 장면은 첫 사진의 상황에 시선을 끄는 도입, 가운데 장면들은 사진 순서를 따라 자연스럽게 이어지는 설명, 마지막 장면은 마지막 사진과 어울리는 정리·여운으로 끝내세요.
- 원문에 없는 사실은 지어내지 말고, 사진에서 실제로 보이는 장면을 원문 내용과 자연스럽게 엮으세요. (예: "아이들이 밧줄을 잡고 신난 표정" 처럼)`
    : '';
  const prompt = `다음 원문으로 ${plan.length}초 분량 세로 쇼츠의 내레이션 스토리보드를 만들어 주세요. 이 대본은 장면마다 사진 위에 자막으로 나뉘어 표시되고, 같은 글이 목소리로 읽힙니다.
규칙:
- 원문에 있는 사실만 사용, 원문 순서 유지${imgs.length ? ' (사진에서 보이는 장면은 분위기·상황 설명으로 자연스럽게 녹여도 됨)' : ''}
- 유형: ${typeName}, 말투: ${toneName}
- 말하기 톤 tone: 글의 주제와 분위기에 맞춰 아래 다섯 중 하나만 고르기
  · bright = 여행·일상·맛집처럼 밝고 경쾌하게
  · clear = 정보·꿀팁·부동산처럼 또렷하고 신뢰감 있게
  · warm = 후기·감성처럼 따뜻하고 차분하게
  · lively = 도전·운동처럼 활기차고 힘 있게
  · calm = 명상·수면처럼 담담하게
- 장면 수: 정확히 ${sceneHint}개 안팎. 장면마다 14~30자 정도의 짧고 입에 붙는 한 문장(필요하면 두 문장, 합쳐 45자 이하)
- 스토리보드 흐름: 첫 장면은 도입(상황·질문·훅) → 가운데 장면들은 앞 장면의 내용을 받아 자연스럽게 이어지는 본문 → 마지막 장면은 정리·여운·제안. 장면끼리 같은 말을 반복하거나 갑자기 다른 이야기로 건너뛰지 마세요.
- 각 장면 문장은 "~해서", "~하고" 같은 미완성 연결어미로 끝내지 말고 완결된 문장으로 끝내세요. (자막은 장면 문장을 9~15자씩 나눠서 보여 줍니다)
- 말줄임표(…) 금지, 이모지·해시태그·따옴표 금지
- title1(14자 이내 훅), title2(14자 이내, 핵심 키워드)도 만들 것
JSON만 출력: {"title1":"","title2":"","tone":"bright","scenes":["",""]}${photoNote}

원문:
${source.slice(0, 12000)}`;
  const buildBody = (withImages) => {
    const parts = [{ text: prompt }];
    if (withImages) imgs.forEach((im) => parts.push({ inlineData: { mimeType: im.mime || 'image/jpeg', data: im.data } }));
    return { contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0.75 } };
  };
  let lastErr = null;
  for (const model of TEXT_MODELS) {
    // 1차: 사진을 함께 보내 상황에 맞는 대본. 사진 입력이 거절되면(400/413 등) 글만으로 한 번 더 시도한다
    const tries = imgs.length ? [true, false] : [false];
    for (const withImages of tries) {
      try {
        const j = await gfetch(model, key, buildBody(withImages), undefined);
        const txt = (j?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
        const m = txt.match(/\{[\s\S]*\}/);
        const data = JSON.parse(m ? m[0] : txt);
        if (!Array.isArray(data.scenes) || !data.scenes.length) throw new Error('빈 대본');
        return { ...data, model, usedPhotos: withImages };
      } catch (e) {
        lastErr = e;
        // 사진 때문에 난 오류가 아니면 모델 교체로 넘어간다
        const photoErr = withImages && e && (e.status === 400 || e.status === 413 || e.status === 422 || /image|inline|photo/i.test(e.message || ''));
        if (photoErr) continue;
        if (e.status === 404 || e.status === 400 && /model/i.test(e.message)) break;
        if (!e.status && !(e instanceof TypeError)) continue;
        break;
      }
    }
    if (lastErr && (lastErr.status === 404 || (lastErr.status === 400 && /model/i.test(lastErr.message || '')))) continue;
    if (lastErr && lastErr.status) break;
  }
  throw new Error(friendly(lastErr || new Error('알 수 없음')));
}

/** WAV(RIFF) 또는 raw PCM(audio/l16, 24kHz mono 16bit) → AudioBuffer */
export function pcmToBuffer(bytes, mime = '') {
  let rate = +(/rate=(\d+)/i.exec(mime)?.[1] || 24000), ch = 1, bits = 16, off = 0, len = bytes.length;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (bytes.length > 12 && tag(0) === 'RIFF' && tag(8) === 'WAVE') {
    let p = 12, found = false;
    while (p + 8 <= bytes.length) {
      const id = tag(p), size = dv.getUint32(p + 4, true);
      if (id === 'fmt ') { const fmt = dv.getUint16(p + 8, true); ch = dv.getUint16(p + 10, true); rate = dv.getUint32(p + 12, true); bits = dv.getUint16(p + 22, true); if (fmt !== 1) throw new Error('지원하지 않는 WAV 형식(PCM 아님)'); }
      if (id === 'data') { off = p + 8; len = Math.min(size, bytes.length - off); found = true; break; }
      p += 8 + size + (size % 2);
    }
    if (!found) throw new Error('WAV 데이터 청크를 찾지 못했어요');
  } else if (/mp3|mpeg|ogg|opus/i.test(mime)) {
    throw new Error('압축 오디오는 decode 필요');
  }
  if (bits !== 16) throw new Error(`${bits}bit PCM은 지원하지 않아요`);
  const frames = Math.floor(len / 2 / ch);
  if (frames < 10) throw new Error('오디오 데이터가 비어 있어요');
  const buf = new AudioBuffer({ length: frames, numberOfChannels: 1, sampleRate: rate });
  const d = buf.getChannelData(0);
  const be = /l16/i.test(mime) && !/RIFF/.test(tag(0)) && /endian=big/i.test(mime);
  for (let i = 0; i < frames; i++) {
    let s = 0;
    for (let c = 0; c < ch; c++) s += dv.getInt16(off + (i * ch + c) * 2, !be);
    d[i] = s / ch / 32768;
  }
  return buf;
}
function b64bytes(b64) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }

/**
 * 모델별 TTS 요청 본문.
 * Gemini 3.8 TTS는 본문을 그대로 읽기만 하므로 말하기 톤은 parts[].speechMetadata.style에 넣고,
 * 2.x TTS는 본문에 넣은 지시문을 읽지 않으므로 'Say in …' 문구를 본문 앞에 붙는다.
 */
function ttsBody(model, text, opt, style) {
  const legacy = /^gemini-2/.test(model);
  const part = legacy
    ? { text: style ? `Say in ${style}: ${text}` : text }
    : { text, ...(style ? { speechMetadata: { style } } : {}) };
  return {
    contents: [{ role: 'user', parts: [part] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: opt.voice } } } },
  };
}
export async function geminiTTS(key, text, opt, signal) {
  const style = String(opt.style || '').trim();
  let lastErr = null;
  for (const model of TTS_MODELS) {
    try {
      // 요청은 모델당 한 번만 보낸다(중복 호출로 한도를 낭비하지 않도록).
      // 다만 모델이 톤 지정 필드를 모르면(400) 톤 없이 한 번만 더 시도해 목소리는 나오게 한다.
      let j;
      try {
        j = await gfetch(model, key, ttsBody(model, text, opt, style), signal);
      } catch (se) {
        if (se.name === 'AbortError' || !style || se.status !== 400) throw se;
        j = await gfetch(model, key, ttsBody(model, text, opt, ''), signal);
      }
      const part = (j?.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData || p.inline_data);
      const inl = part && (part.inlineData || part.inline_data);
      if (!inl || !inl.data) throw new Error('응답에 오디오가 없어요');
      const bytes = b64bytes(inl.data);
      const mime = inl.mimeType || inl.mime_type || '';
      try {
        const buf = pcmToBuffer(bytes, mime);
        // 원본 바이트를 붙여 둔다 — 미리듣기 오디오를 IndexedDB에 저장했다가 다음에 바로 재생할 때 쓴다
        try { buf.__src = { bytes, mime }; } catch (e) { /* noop */ }
        return buf;
      } catch (pe) {
        if (/decode 필요/.test(pe.message)) { const c = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 24000); return await c.decodeAudioData(bytes.buffer.slice(0)); }
        throw new Error(`음성 데이터 해석 실패: ${pe.message}`);
      }
    } catch (e) {
      lastErr = e;
      if (e.name === 'AbortError') throw new Error(friendly(e));
      if (e.status === 404 || /model/i.test(e.message || '')) continue;
      break;
    }
  }
  throw new Error(lastErr && lastErr.status != null ? friendly(lastErr) : (lastErr?.message || '음성 생성 실패'));
}

function concatBuffers(list) {
  const rate = list[0].sampleRate, gap = Math.round(rate * 0.08);
  const len = list.reduce((a, b) => a + b.length, 0) + gap * (list.length - 1);
  const out = new AudioBuffer({ length: len, numberOfChannels: 1, sampleRate: rate });
  let p = 0;
  list.forEach((b, i) => { out.getChannelData(0).set(b.getChannelData(0), p); p += b.length + (i < list.length - 1 ? gap : 0); });
  return out;
}
function sliceBuffer(b, s, e) {
  const n = Math.max(1, e - s), out = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: b.sampleRate });
  out.getChannelData(0).set(b.getChannelData(0).subarray(s, e)); return out;
}
function trimSilence(b) {
  const d = b.getChannelData(0), th = 0.01; let s = 0, e = d.length - 1;
  while (s < e && Math.abs(d[s]) < th) s++;
  while (e > s && Math.abs(d[e]) < th) e--;
  const pad = Math.round(b.sampleRate * 0.04);
  return sliceBuffer(b, Math.max(0, s - pad), Math.min(d.length, e + pad));
}
/** 묵음 근처에서 자르기: 비례 경계 ±0.7초 안의 가장 조용한 20ms 지점 */
function quietCut(b, approx) {
  const d = b.getChannelData(0), sr = b.sampleRate, win = Math.round(sr * 0.02), range = Math.round(sr * 0.7);
  let best = approx, bv = Infinity;
  for (let p = Math.max(win, approx - range); p < Math.min(d.length - win, approx + range); p += win / 2) {
    let e = 0; for (let k = 0; k < win; k += 4) e += d[p + k] * d[p + k];
    e *= 1 + Math.abs(p - approx) / range * 0.5;
    if (e < bv) { bv = e; best = p; }
  }
  return best;
}

/** 장면 배열 → 500자 단위로 묶어 요청 → 이어붙인 뒤 장면별 버퍼로 분할 */
export async function synthesizeScenes(key, scenes, opt, onProgress, signal) {
  const groups = [];
  let cur = [];
  scenes.forEach((t, i) => {
    const len = cur.reduce((a, j) => a + scenes[j].length + 1, 0);
    if (cur.length && len + t.length > 500) { groups.push(cur); cur = []; }
    cur.push(i);
  });
  if (cur.length) groups.push(cur);
  const result = new Array(scenes.length).fill(null);
  let done = 0;
  for (const g of groups) {
    const parts = [];
    const text = g.map((i) => scenes[i]).join('\n');
    // 500자를 넘는 단일 장면은 문장 단위로 쪼개서 이어붙임
    const chunks = text.length > 500 ? text.match(/[\s\S]{1,480}(?=\s|$)/g) || [text] : [text];
    for (const c of chunks) parts.push(await geminiTTS(key, c.trim(), opt, signal));
    const whole = trimSilence(parts.length > 1 ? concatBuffers(parts) : parts[0]);
    if (g.length === 1) result[g[0]] = whole;
    else {
      const totalChars = g.reduce((a, i) => a + Math.max(1, scenes[i].replace(/\s/g, '').length), 0);
      let acc = 0, prev = 0;
      g.forEach((i, k) => {
        acc += Math.max(1, scenes[i].replace(/\s/g, '').length);
        const end = k === g.length - 1 ? whole.length : quietCut(whole, Math.round(whole.length * acc / totalChars));
        result[i] = trimSilence(sliceBuffer(whole, prev, Math.max(prev + 1, end)));
        prev = end;
      });
    }
    done += g.length;
    onProgress && onProgress(done / scenes.length);
  }
  return result;
}

/* ───────────────────────── 녹화 ───────────────────────── */
/* 실제 애플 웹킷(사파리)인지 — 크롬은 아이폰 흉내(UA)를 내도 webm을 잘 만든다.
   navigator.vendor가 'Apple…'이고 webkitAudioContext가 있으면 사파리로 본다. */
const isAppleWebKit = () => /Apple/i.test(navigator.vendor || '') && 'webkitAudioContext' in window;
const isAppleTouch = () => isAppleWebKit() && (/iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent) || navigator.maxTouchPoints > 1);
const isSafariOnly = () => isAppleWebKit() && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Whale|Android/i.test(navigator.userAgent);
/** 아이폰·아이패드인지 — 아이폰 안의 모든 브라우저는 WebKit이라 navigator.vendor만으로는 다 안 잡힌다.
 *  UA로 먼저 판단한다(앱 웹품·PWA 포함). */
const isIOSDevice = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
/** MP4를 먼저 노리는 기기 — 아이폰(사진 앱은 MP4만 받음)과 안드로이드(갤러리가 WebM을 못 읽는 경우가 있음).
 *  PC 크롬은 WebM(VP9)이 가장 안정적이라 지금처럼 WebM을 먼저 쓴다. */
const prefersMp4 = () => isIOSDevice() || isAppleTouch() || isSafariOnly() || /Android/i.test(navigator.userAgent);
/** 이 기기에서 시도할 MIME 순서 — 아이폰(아이패드는 Safari·Chrome·앱 웹품 모두)은 MP4를 무조건 먼저,
 *  크롬 계열은 WebM을 먼저 시도한다. 아이폰 사진 앱은 MP4만 받고 WebM은 ‘파일’ 앱에만 들어간다.
 *  아이폰에서 MP4가 선택되려면 codecs 표기(따옴표 유무·프로파일)가 브라우저 버전마다 달라서
 *  여러 표기를 폭넓게 준비해 둔다. */
export const MP4_MIMES = [
  'video/mp4;codecs="avc1.42E01E,mp4a.40.2"',
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4;codecs="avc1,mp4a"',
  'video/mp4;codecs=h264,aac',
  'video/mp4;codecs="h264,aac"',
  'video/mp4;codecs="avc1.4d002a,mp4a.40.2"',
  'video/mp4;codecs="avc1.640028,mp4a.40.2"',
  'video/mp4',
];
export const WEBM_MIMES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export function mimeCandidates() {
  return prefersMp4() ? [...MP4_MIMES, ...WEBM_MIMES] : [...WEBM_MIMES, ...MP4_MIMES];
}
export function pickMime() {
  if (!window.MediaRecorder) return null;
  for (const m of mimeCandidates()) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) { /* noop */ } }
  // 아이폰은 형식을 알려 주지 않는 브라우저라도 기본 녹화 형식이 MP4다
  return prefersMp4() ? 'video/mp4' : '';
}
/** 실제 녹화에서 시도할 후보 목록.
 *  아이폰에서는 isTypeSupported가 false여도 MP4를 한 번은 넣어 본다
 *  (사파리 버전에 따라 지원 여부를 잘못 알려 주는 경우가 있고, 실패하면 다음 후보로 넘어간다). */
export function mimeQueue() {
  const ok = [];
  for (const m of mimeCandidates()) { try { if (MediaRecorder.isTypeSupported(m)) ok.push(m); } catch (e) { /* noop */ } }
  if (!prefersMp4()) return ok.length ? ok : [''];
  // 아이폰: 지원된다고 나온 MP4 → 나머지 MP4 표기 → 브라우저 기본 형식 → WebM 순서.
  // 아이폰 사진 앱은 MP4만 받으므로 WebM은 마지막 수단으로만 쓴다.
  const first = ok.filter((m) => MP4_MIMES.includes(m));
  const mp4Try = MP4_MIMES.filter((m) => !ok.includes(m));
  const rest = ok.filter((m) => !MP4_MIMES.includes(m) && m !== '');
  const queue = [...first, ...mp4Try];
  if (!queue.includes('')) queue.push('');       // 형식 미지정 = 브라우저 기본(아이폰은 MP4)
  queue.push(...rest);
  return queue;
}
/**
 * canvas를 캡처 + 오디오 그래프를 MediaStreamDestination으로 합성해 녹화.
 * frame(t) 는 오디오 시계 기준 시각으로 매 프레임 호출됨.
 * o: { canvas, engine, total, frame, startAudio, onProgress, shouldCancel,
 *      videoBitsPerSecond, audioBitsPerSecond, maxFps }
 */
export function recordVideo(o) {
  // 기기마다 되는 MIME이 달라서, 지원되는 후보를 순서대로 시도한다.
  // (아이폰: MP4 → 실패하면 WebM, 크롬: WebM → 실패하면 MP4)
  const queue = mimeQueue();
  let i = 0;
  const attempt = () => recordVideoOnce(o, queue[i++]).catch((e) => {
    if (!(e && e.retryable) || i >= queue.length) throw e;
    return attempt();
  });
  return attempt();
}
function recordVideoOnce({ canvas, engine, total, frame, startAudio, onProgress, shouldCancel, videoBitsPerSecond = 8_000_000, audioBitsPerSecond = 128_000, maxFps = 30 }, mime) {
  return new Promise(async (resolve, reject) => {
    let failed = false;
    const fail = (e, retryable) => { if (failed) return; failed = true; if (retryable) e.retryable = true; reject(e); };
    try {
      if (!window.MediaRecorder || !canvas.captureStream) throw new Error('이 브라우저는 영상 녹화(MediaRecorder)를 지원하지 않아요. 크롬·엣지·삼성 인터넷 최신 버전을 사용해 주세요.');
      const ctx = await engine.resume();
      const dest = ctx ? ctx.createMediaStreamDestination() : null;
      frame(0);
      /* 캡처 방식: 사진처럼 drawImage로 그린 레이어가 캡처 프레임에서 빠지는 환경이 있어
         (배경·제목·자막은 찍히는데 사진만 사라짐) 프레임을 그린 직후 requestFrame()으로
         그 프레임을 직접 밀어넣는다. requestFrame이 없는 브라우저는 자동 캡처. */
      let vs = null, pushFrame = null;
      try {
        const s0 = canvas.captureStream(0);
        const v0 = s0.getVideoTracks()[0];
        if (v0 && typeof v0.requestFrame === 'function') {
          vs = s0;
          pushFrame = () => { try { v0.requestFrame(); } catch (e) { /* noop */ } };
        } else if (s0.getTracks) s0.getTracks().forEach((t) => { try { t.stop(); } catch (e) { /* noop */ } });
      } catch (e) { /* 아래 자동 캡처로 대체 */ }
      if (!vs) vs = canvas.captureStream(maxFps);
      const audioTracks = dest ? dest.stream.getAudioTracks() : [];
      // 아이폰에서 오디오 트랙이 꺼진 채로 시작하면 소리 없는 영상이 나온다 — 명시적으로 켠다
      audioTracks.forEach((t) => { try { t.enabled = true; } catch (e) { /* noop */ } });
      const tracks = [...vs.getVideoTracks(), ...audioTracks];
      const stream = new MediaStream(tracks);
      const opts = { videoBitsPerSecond, audioBitsPerSecond };
      if (mime) opts.mimeType = mime;
      let rec = null;
      try {
        rec = new MediaRecorder(stream, opts);
      } catch (e1) {
        // 비트레이트 옵션을 받지 않는 브라우저는 MIME만으로 한 번 더
        try { rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); }
        catch (e2) {
          tracks.forEach((t) => { try { t.stop(); } catch (e) { /* noop */ } });
          const er = new Error('이 브라우저에서는 이 형식으로 녹화할 수 없어요. 잠시 뒤 다시 시도해 주세요.');
          fail(er, true); return;
        }
      }
      const chunks = [];
      let session = null, raf = 0, tick = 0, finished = false, lastPush = -1, cleaned = false, finalized = false;
      let stopRequested = false, stopPoll = 0, stopTimer = 0, stopAt = 0, lastChunkAt = 0;
      const cleanup = () => {
        if (cleaned) return; cleaned = true;
        cancelAnimationFrame(raf); clearInterval(tick); clearInterval(stopPoll); clearTimeout(stopTimer);
        if (session) { try { session.stop(); } catch (e) { /* noop */ } }
        tracks.forEach((t) => { try { t.stop(); } catch (e) { /* noop */ } });
      };
      /** 녹화를 확실히 끝낸다 — onstop 이벤트가 안 오는 브라우저(아이폰 사파리 등)에서도 모인 조각으로 완성한다 */
      const finalize = (why) => {
        if (finalized) return; finalized = true;
        cleanup();
        if (finished === 'cancel') { resolve(null); return; }
        const fullType = rec.mimeType || mime || 'video/webm';
        const type = fullType.split(';')[0];
        const blob = new Blob(chunks, { type });
        if (!blob.size) { fail(new Error('녹화 결과가 비어 있어요. 다른 브라우저(크롬·엣지)에서 한 번 더 시도해 주세요.'), true); return; }
        // finished가 false면 우리가 멈춘 게 아니라 브라우저가 중간에 끊은 것 — 완성으로 넘기지 않고 알린다
        resolve({ blob, type, codecType: fullType, ext: /mp4/.test(type) ? 'mp4' : 'webm', hadAudio: audioTracks.length > 0, early: finished !== true && !stopRequested });
      };
      rec.ondataavailable = (e) => { if (e.data && e.data.size) { chunks.push(e.data); lastChunkAt = performance.now(); } };
      rec.onerror = (e) => {
        cleanup();
        fail(new Error('녹화 중 오류: ' + (e.error?.message || '알 수 없음')));
      };
      rec.onstop = () => finalize('stop');
      /** 우리가 녹화를 멈출 때: 마지막 조각을 요청하고 stop() 한 뒤, onstop 이벤트가 안 와도 스스로 마무리한다 */
      const requestStop = () => {
        if (stopRequested) return; stopRequested = true; stopAt = performance.now();
        try { if (rec.state !== 'inactive' && typeof rec.requestData === 'function') rec.requestData(); } catch (e) { /* noop */ }
        try { rec.stop(); } catch (e) { stopTimer = setTimeout(() => finalize('stopthrow'), 350); }
        // 100%에서 멈춘 채 onstop 이벤트가 끝내 오지 않는 경우(아이폰 사파리 MediaRecorder)를 위한 감시
        let polls = 0;
        clearInterval(stopPoll);
        stopPoll = setInterval(() => {
          polls++;
          if (finalized) { clearInterval(stopPoll); return; }
          const quietMs = performance.now() - Math.max(lastChunkAt || 0, stopAt);
          if (rec.state === 'inactive' && quietMs > 260) { clearInterval(stopPoll); finalize('inactive'); return; }
          if (polls >= 12) { clearInterval(stopPoll); finalize('timeout'); }   // 6초가 지나도 이벤트가 없으면 가진 조각으로 완성
        }, 500);
      };
      const t0wall = performance.now();
      const minStep = 1 / maxFps;
      const loop = () => {
        if (finished) return;
        const el = (performance.now() - t0wall) / 1000;
        const t = Math.max(0, Math.min(el, total));
        if (pushFrame) {
          // 프레임을 그린 직후에만 밀어 넣는다 (그리는 횟수 = 인코딩 횟수, 모바일 CPU·메모리 절약)
          if (lastPush < 0 || t - lastPush >= minStep - 0.004) { lastPush = t; frame(t); pushFrame(); }
        } else frame(t);
        onProgress && onProgress(Math.min(1, t / total), (performance.now() - t0wall) / 1000);
        if (shouldCancel && shouldCancel()) { finished = 'cancel'; requestStop(); return; }
        if (el >= total + 0.2) { finished = true; requestStop(); return; }
        raf = requestAnimationFrame(loop);
      };
      try { rec.start(1000); }
      catch (e) { cleanup(); fail(e, true); return; }
      // 화면이 잠기거나 오디오가 정지 상태면 소리가 빠진다 — 시작 직전에 한 번 더 깨운다
      try { if (ctx && ctx.state !== 'running') await ctx.resume(); } catch (e) { /* noop */ }
      session = startAudio(dest);
      raf = requestAnimationFrame(loop);
      // 탭이 백그라운드로 가서 rAF가 멈추는 경우 대비(저속 보조 루프)
      tick = setInterval(() => { if (document.hidden && !finished) loop(); }, 250);
    } catch (e) { fail(e); }
  });
}
