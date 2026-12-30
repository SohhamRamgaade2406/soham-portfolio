/* =====================================================================
   ASHES OF THE FALLEN OATH - audio engine
   ---------------------------------------------------------------------
   Fully procedural Web Audio: no audio files, no dependencies, works from
   http:// and file:// on Windows and macOS (Chrome, Edge, Safari, Firefox).

   Music    adaptive dark-fantasy score in D minor: sub drone, evolving pad
            chords, formant "choir", a lone low horn, war drums. Layers fade
            in/out with the area (menu / explore / troop areas / arena).
   Ambience wind, abyss rumble, brazier fire (distance + stereo position),
            random distant events (groans, horns, whispers, chains) and
            distant thunder tied to the lightning flashes.
   SFX      footsteps, jump, landing, interaction, checkpoint, ember stone,
            sigil, level stings, camera switch, UI sounds.
   Controls master / music / ambience / effects volume + mute (persisted).
   ===================================================================== */
(function () {
  'use strict';
  const AC = window.AudioContext || window.webkitAudioContext;
  const KEY = 'ashes.audio.v1';
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const A = {
    ctx: null, ready: false, muted: false, offline: false,
    vol: { master: 0.8, music: 0.65, amb: 0.8, sfx: 0.9 },
    scene: 'menu', level: 1, intensity: 0, paused: false, listeners: []
  };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s) { if (s.vol) for (const k in A.vol) if (typeof s.vol[k] === 'number') A.vol[k] = clamp(s.vol[k], 0, 1); A.muted = !!s.muted; }
  } catch (e) { /* storage unavailable */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ vol: A.vol, muted: A.muted })); } catch (e) { } A.listeners.forEach(f => f()); };

  let G = {};                       // graph nodes
  const S = { ci: 0, nextChord: 0, nextMel: 0, nextBar: 0, nextAmb: 0, nextPop: 0, fire: 0, firePan: 0, timer: 0 };

  /* ---------- helpers ---------- */
  function mkGain(v) { const g = G.ctx.createGain(); g.gain.value = v === undefined ? 1 : v; return g; }
  function mkPan(p) { const c = G.ctx; if (!c.createStereoPanner) return null; const n = c.createStereoPanner(); n.pan.value = clamp(p, -1, 1); return n; }
  function chain(nodes, dest, pan) {
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    const last = nodes[nodes.length - 1];
    const p = pan ? mkPan(pan) : null;
    if (p) { last.connect(p); p.connect(dest); } else last.connect(dest);
  }
  function makeIR(ctx, sec, decay) {
    const sr = ctx.sampleRate, len = (sr * sec) | 0, b = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len, n = Math.random() * 2 - 1;
        lp += (n - lp) * (0.08 + 0.55 * (1 - t));              // gets darker as it decays
        d[i] = lp * Math.pow(1 - t, decay) * Math.min(1, i / (sr * 0.012));
      }
    }
    return b;
  }
  function noiseBuf(ctx, sec, kind) {
    const sr = ctx.sampleRate, len = (sr * sec) | 0, b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else d[i] = w;
    }
    return b;
  }
  // attack -> hold -> exponential-ish release. Returns the time the sound has fully died.
  function env(p, t, a, pk, hold, rel) {
    p.cancelScheduledValues(t); p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(pk, t + a);
    if (hold > 0) p.setValueAtTime(pk, t + a + hold);
    p.setTargetAtTime(0.0001, t + a + hold, rel / 4);
    return t + a + hold + rel * 1.3;
  }
  function burst(t, o) {
    const c = G.ctx, s = c.createBufferSource(), dur = o.dur || 0.06;
    s.buffer = G[o.src || 'white']; s.playbackRate.value = o.rate || 1;
    const bq = c.createBiquadFilter(); bq.type = o.type || 'bandpass'; bq.Q.value = o.q === undefined ? 1 : o.q;
    bq.frequency.setValueAtTime(o.f || 1000, t); if (o.f2) bq.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    const g = c.createGain(), a = o.attack || 0.002, v = o.vol === undefined ? 0.2 : o.vol;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.01));
    chain([s, bq, g], o.dest || G.sfx, o.pan);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  function tone(t, o) {
    const c = G.ctx, os = c.createOscillator(), dur = o.dur || 0.3;
    os.type = o.type || 'sine'; os.frequency.setValueAtTime(o.f || 440, t);
    if (o.f2) os.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    if (o.detune) os.detune.value = o.detune;
    const g = c.createGain(), a = o.attack || 0.004, v = o.vol === undefined ? 0.15 : o.vol;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.01));
    const nodes = [os];
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; nodes.push(f); }
    nodes.push(g); chain(nodes, o.dest || G.sfx, o.pan);
    os.start(t); os.stop(t + dur + 0.05);
  }

  /* ---------- graph ---------- */
  function build(ctx) {
    G = { ctx };
    G.master = mkGain(0); G.lim = ctx.createDynamicsCompressor();
    G.lim.threshold.value = -10; G.lim.knee.value = 14; G.lim.ratio.value = 7; G.lim.attack.value = 0.004; G.lim.release.value = 0.25;
    G.master.connect(G.lim); G.lim.connect(ctx.destination);
    G.music = mkGain(A.vol.music); G.mfilt = ctx.createBiquadFilter(); G.mfilt.type = 'lowpass'; G.open = Math.min(20000, ctx.sampleRate / 2 - 600); G.mfilt.frequency.value = G.open; G.mfilt.Q.value = 0.5;
    G.music.connect(G.mfilt); G.mfilt.connect(G.master);
    G.amb = mkGain(A.vol.amb); G.amb.connect(G.master);
    G.sfx = mkGain(A.vol.sfx); G.sfx.connect(G.master);
    G.rev = ctx.createConvolver(); G.rev.buffer = makeIR(ctx, 3.8, 2.3); G.revOut = mkGain(0.85); G.rev.connect(G.revOut); G.revOut.connect(G.master);
    [[G.mfilt, 0.5], [G.sfx, 0.22], [G.amb, 0.3]].forEach(([src, lv]) => { const s = mkGain(lv); src.connect(s); s.connect(G.rev); });
    G.white = noiseBuf(ctx, 3, 'white'); G.pink = noiseBuf(ctx, 4, 'pink'); G.brown = noiseBuf(ctx, 4, 'brown');
    applyVolumes(true);
  }
  function applyVolumes(instant) {
    if (!G.ctx) return; const t = G.ctx.currentTime, k = instant ? 0.001 : 0.08;
    G.master.gain.setTargetAtTime(A.muted ? 0 : A.vol.master * 0.6, t, k);
    G.music.gain.setTargetAtTime(A.vol.music, t, k); G.amb.gain.setTargetAtTime(A.vol.amb, t, k); G.sfx.gain.setTargetAtTime(A.vol.sfx, t, k);
  }

  /* ---------- music layers ---------- */
  function startDrone() {
    const c = G.ctx, out = mkGain(0); out.connect(G.music); G.drone = out;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170; lp.Q.value = 3; lp.connect(out);
    [[36.71, 'sawtooth', 0, 0.45], [36.71, 'sawtooth', 9, 0.35], [73.42, 'triangle', -6, 0.22], [55, 'sine', 0, 0.3], [18.35, 'sine', 0, 0.5]].forEach(([f, ty, d, v]) => {
      const o = c.createOscillator(); o.type = ty; o.frequency.value = f; o.detune.value = d; const g = mkGain(v); o.connect(g); g.connect(lp); o.start();
    });
    const lfo = c.createOscillator(), lg = mkGain(60); lfo.frequency.value = 0.045; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  }
  const CHORDS = [[38, 45, 53, 60, 64], [34, 41, 50, 57, 62], [31, 38, 46, 55, 62], [33, 40, 55, 62, 64]];   // Dm9 · Bbmaj7 · Gm · A7sus
  function padVoice(t, m, dur, vol) {
    const c = G.ctx, lp = c.createBiquadFilter(), g = mkGain(0); lp.type = 'lowpass'; lp.Q.value = 0.8;
    const f0 = 260 + (m - 30) * 7; lp.frequency.setValueAtTime(f0, t); lp.frequency.linearRampToValueAtTime(f0 * 2.6, t + dur * 0.55); lp.frequency.linearRampToValueAtTime(f0 * 1.1, t + dur + 3);
    const end = env(g.gain, t, 3.6, vol, Math.max(0, dur - 3.6), 5);
    [-7, 7].forEach(d => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = d + rnd(-2, 2); o.connect(lp); o.start(t); o.stop(end); });
    chain([lp, g], G.pad, rnd(-0.6, 0.6));
  }
  function padChord(t, i) { CHORDS[i].forEach((m, k) => padVoice(t + k * 0.35, m, 13, 0.05 - k * 0.004)); }
  function choirNote(t, m, dur, vol) {
    const c = G.ctx, o = c.createOscillator(), g = mkGain(0), sum = mkGain(1);
    o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = rnd(-6, 6);
    const v = c.createOscillator(), vg = mkGain(0); v.frequency.value = 5.1 + Math.random() * 0.6; v.connect(vg); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(9, t + dur * 0.6); vg.connect(o.detune);
    [[700, 8, 1], [1220, 10, 0.5], [2600, 12, 0.22]].forEach(([f, q, a]) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const bg = mkGain(a); o.connect(b); b.connect(bg); bg.connect(sum); });
    const end = env(g.gain, t, 2.6, vol, Math.max(0, dur - 2.6), 3.5);
    chain([sum, g], G.choir, rnd(-0.5, 0.5)); o.start(t); v.start(t); o.stop(end); v.stop(end);
  }
  function hornNote(t, m, dur, vol) {
    const c = G.ctx, g = mkGain(0), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(380, t); lp.frequency.linearRampToValueAtTime(1250, t + dur * 0.6); lp.frequency.linearRampToValueAtTime(500, t + dur + 1.2);
    const end = env(g.gain, t, 0.35, vol, Math.max(0, dur - 0.35), 1.8);
    const lfo = c.createOscillator(), lg = mkGain(0); lfo.frequency.value = 5; lfo.connect(lg); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(9, t + dur * 0.7);
    [['sawtooth', 0, 1], ['square', 0, 0.28], ['sawtooth', 1200, 0.3]].forEach(([ty, oct, v]) => {
      const o = c.createOscillator(); o.type = ty; o.frequency.value = mtof(m) * (oct ? 0.5 : 1); const og = mkGain(v); o.connect(og); og.connect(lp); lg.connect(o.detune); o.start(t); o.stop(end);
    });
    lfo.start(t); lfo.stop(end); chain([lp, g], G.mel, -0.15);
  }
  const SCALE = [50, 52, 53, 55, 57, 58, 60, 62, 65];
  function melodyPhrase(t) {
    let i = pick([0, 2, 4, 7]), n = 3 + ((Math.random() * 3) | 0);
    for (let k = 0; k < n; k++) {
      const d = pick([2.4, 2.8, 3.4, 4.2]);
      hornNote(t, SCALE[i], d, 0.11); t += d * 0.82;
      i = clamp(i + pick([-2, -1, -1, 1, 1, 2, 3]), 0, SCALE.length - 1);
    }
  }
  function boom(t, vel) {
    tone(t, { f: 118, f2: 38, dur: 0.75, vol: 0.55 * vel, dest: G.drum });
    tone(t, { f: 62, f2: 34, dur: 1.1, vol: 0.4 * vel, dest: G.drum, attack: 0.01 });
    burst(t, { src: 'brown', type: 'lowpass', f: 420, dur: 0.28, vol: 0.5 * vel, dest: G.drum, attack: 0.003 });
    burst(t, { src: 'white', type: 'bandpass', f: 2400, q: 0.8, dur: 0.05, vol: 0.07 * vel, dest: G.drum });
  }
  function tom(t, f, vel) { tone(t, { f: f * 1.4, f2: f * 0.8, dur: 0.35, vol: 0.28 * vel, dest: G.drum }); burst(t, { src: 'pink', type: 'lowpass', f: 700, dur: 0.12, vol: 0.2 * vel, dest: G.drum }); }
  const BEAT = 60 / 56;
  const PAT = [
    [[0, 1]],                                                                                       // intensity 1: lone heartbeat
    [[0, 1], [2, 0.8], [3.5, 0.5]],                                                                 // intensity 2
    [[0, 1], [0.75, 0.55], [1.5, 0.7], [2, 0.95], [2.75, 0.6], [3, 0.8], [3.25, 0.5], [3.5, 0.9], [3.75, 0.6]]   // intensity 3 (arena)
  ];
  function drumBar(t) {
    const lv = clamp(A.intensity, 0, 3); if (lv < 1 || G.drum.gain.value < 0.03) return;
    PAT[lv - 1].forEach(([b, v], i) => { if (lv === 3 && b % 1 !== 0) tom(t + b * BEAT, pick([150, 190, 230]), v); else boom(t + b * BEAT, v); });
    if (lv === 3 && Math.random() < 0.4) for (let k = 0; k < 6; k++) tom(t + 3.5 * BEAT + k * BEAT * 0.08, 200 - k * 12, 0.3 + k * 0.08);
  }

  /* ---------- ambience ---------- */
  function startAmbience() {
    const c = G.ctx;
    G.windG = mkGain(0.5); G.windG.connect(G.amb);
    const ws = c.createBufferSource(); ws.buffer = G.pink; ws.loop = true;
    const b1 = c.createBiquadFilter(); b1.type = 'bandpass'; b1.frequency.value = 340; b1.Q.value = 0.55;
    const b2 = c.createBiquadFilter(); b2.type = 'bandpass'; b2.frequency.value = 1500; b2.Q.value = 5;
    const g1 = mkGain(0.55), g2 = mkGain(0.06), pn = mkPan(0);
    ws.connect(b1); b1.connect(g1); ws.connect(b2); b2.connect(g2);
    if (pn) { g1.connect(pn); g2.connect(pn); pn.connect(G.windG); } else { g1.connect(G.windG); g2.connect(G.windG); }
    const mod = (hz, amt, target) => { const o = c.createOscillator(), g = mkGain(amt); o.frequency.value = hz; o.connect(g); g.connect(target); o.start(); };
    mod(0.063, 190, b1.frequency); mod(0.11, 380, b2.frequency); mod(0.08, 0.25, g1.gain); mod(0.13, 0.04, g2.gain); if (pn) mod(0.031, 0.5, pn.pan);
    ws.start();
    G.rumble = mkGain(0.5); G.rumble.connect(G.amb);
    const rs = c.createBufferSource(); rs.buffer = G.brown; rs.loop = true; const rl = c.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 95;
    const rg = mkGain(0.7); rs.connect(rl); rl.connect(rg); rg.connect(G.rumble); rs.start();
    // brazier fire bed (level + stereo position are driven every frame)
    G.fireG = mkGain(0); G.firePan = mkPan(0); G.fireG.connect(G.firePan || G.amb); if (G.firePan) G.firePan.connect(G.amb);
    const fs = c.createBufferSource(); fs.buffer = G.pink; fs.loop = true; fs.playbackRate.value = 1.3;
    const fb = c.createBiquadFilter(); fb.type = 'bandpass'; fb.frequency.value = 650; fb.Q.value = 0.7;
    const fh = c.createBiquadFilter(); fh.type = 'highpass'; fh.frequency.value = 180;
    const fg = mkGain(0.5); fs.connect(fb); fb.connect(fh); fh.connect(fg); fg.connect(G.fireG); mod(7, 0.18, fg.gain); mod(0.4, 150, fb.frequency); fs.start();
    G.pops = G.fireG;
  }
  function pop(t) {
    burst(t, { src: 'white', type: 'highpass', f: rnd(1800, 4800), q: 0.7, dur: rnd(0.006, 0.03), vol: rnd(0.12, 0.5), dest: G.pops });
  }
  const AMB = {
    groan(t) { const c = G.ctx, p = rnd(-0.7, 0.7), d = rnd(4, 6.5);[0, 0.6].forEach(dt => tone(t, { type: 'sawtooth', f: 58 + dt, f2: 51 + dt, dur: d, vol: 0.05, attack: d * 0.45, lp: 210, dest: G.amb, pan: p })); },
    horn(t) { const p = rnd(-0.8, 0.8), d = rnd(4, 6);[73.42, 110].forEach((f, i) => tone(t, { type: 'sawtooth', f, f2: f * 0.985, dur: d, vol: 0.04 / (i + 1), attack: d * 0.5, lp: 360, dest: G.amb, pan: p })); },
    whisper(t) { const p = rnd(-0.9, 0.9); for (let i = 0; i < 3; i++) burst(t + i * 0.25, { src: 'pink', type: 'bandpass', f: rnd(900, 1500), f2: rnd(1600, 2600), q: 9, dur: rnd(1.4, 2.6), attack: 0.5, vol: 0.05, dest: G.amb, pan: p + rnd(-0.15, 0.15) }); },
    chains(t) { const p = rnd(-0.9, 0.9), n = 3 + ((Math.random() * 5) | 0); let tt = t; for (let i = 0; i < n; i++) { tone(tt, { f: pick([2300, 3100, 2750]), dur: 0.12, vol: 0.025, dest: G.amb, pan: p }); tt += rnd(0.07, 0.3); } },
    rock(t) { const p = rnd(-0.9, 0.9); burst(t, { src: 'brown', type: 'lowpass', f: 420, dur: 1.4, attack: 0.05, vol: 0.18, dest: G.amb, pan: p }); for (let i = 0; i < 5; i++) burst(t + 0.15 + i * rnd(0.08, 0.3), { type: 'bandpass', f: rnd(500, 1400), dur: 0.05, vol: 0.05, dest: G.amb, pan: p }); }
  };
  function thunder(delay) {
    if (!G.ctx) return; const t = G.ctx.currentTime + (delay || 0), p = rnd(-0.6, 0.6);
    burst(t, { src: 'white', type: 'highpass', f: 1400, dur: 0.35, vol: 0.28, dest: G.amb, pan: p, attack: 0.01 });
    burst(t, { src: 'brown', type: 'lowpass', f: 900, f2: 60, dur: 5, attack: 0.35, vol: 0.9, dest: G.amb, pan: p });
    tone(t, { f: 48, f2: 30, dur: 3.6, vol: 0.4, attack: 0.3, dest: G.amb });
    for (let i = 0; i < 3; i++) burst(t + 1 + i * rnd(0.6, 1.2), { src: 'brown', type: 'lowpass', f: 400, dur: 1.4, attack: 0.2, vol: 0.28, dest: G.amb, pan: p });
  }

  /* ---------- scheduler (lookahead) ---------- */
  function step(now) {
    const look = now + 3.2;
    while (S.nextChord < look) { padChord(S.nextChord, S.ci); if (Math.random() < 0.85) { const ch = CHORDS[S.ci]; [1, 2, 3].forEach((k, i) => choirNote(S.nextChord + 1.4 + i * 0.5, ch[k] + 12, 10.5, 0.075)); } S.nextChord += 12.5; S.ci = (S.ci + 1) % CHORDS.length; }
    while (S.nextMel < look) { melodyPhrase(S.nextMel); S.nextMel += rnd(12, 20); }
    while (S.nextBar < look) { drumBar(S.nextBar); S.nextBar += BEAT * 4; }
    while (S.nextAmb < look) { pick([AMB.groan, AMB.horn, AMB.whisper, AMB.chains, AMB.rock, AMB.horn])(S.nextAmb); S.nextAmb += rnd(8, 19); }
    while (S.nextPop < look) { if (S.fire > 0.04) pop(S.nextPop); S.nextPop += rnd(0.05, 0.4) / Math.max(0.15, S.fire); if (S.nextPop < now) S.nextPop = now; }
  }

  /* ---------- scene / intensity ---------- */
  const LAYERS = [   // drone, pad, choir, melody, drums per intensity
    [0.5, 0.55, 0.0, 0.5, 0], [0.62, 0.72, 0.0, 0.85, 0], [0.72, 0.85, 0.7, 0.85, 0], [0.9, 0.95, 1.0, 1.0, 0]];
  function applyScene() {
    if (!G.ctx || !G.drone) return;
    let it = 0; const m = A.scene;
    if (m === 'play' || m === 'photo' || m === 'pause') it = ({ 1: 1, 2: 2, 3: 2, 4: 2, 5: 3 })[A.level] || 1;
    else if (m === 'tour') it = 2; else if (m === 'gdd') it = 1; else it = 0;
    A.intensity = it; const t = G.ctx.currentTime, L = LAYERS[it];
    const set = (g, v) => g.gain.setTargetAtTime(v, t, 2.2);
    set(G.drone, L[0]); set(G.pad, L[1]); set(G.choir, L[2]); set(G.mel, L[3]); set(G.drum, it >= 1 ? (it === 1 ? 0.35 : it === 2 ? 0.7 : 1) : 0);
    const paused = m === 'pause';
    G.mfilt.frequency.setTargetAtTime(paused ? 520 : G.open, t, paused ? 0.12 : 0.35);
    G.amb.gain.setTargetAtTime(A.vol.amb * (paused ? 0.45 : m === 'gdd' ? 0.5 : 1), t, 0.25);
    G.music.gain.setTargetAtTime(A.vol.music * (m === 'gdd' ? 0.7 : 1), t, 0.4);
  }

  /* ---------- sound effects ---------- */
  const X = {
    step(run, side) {
      if (!G.ctx) return; const t = G.ctx.currentTime, v = rnd(0.8, 1.1);
      burst(t, { src: 'white', f: rnd(650, 1200) * (run ? 1.25 : 1), q: 0.9, dur: 0.07, vol: (run ? 0.24 : 0.16) * v, pan: (side || 0) * 0.15 });
      tone(t, { f: rnd(88, 105), f2: 52, dur: 0.13, vol: (run ? 0.34 : 0.24) * v, pan: (side || 0) * 0.1 });
      if (Math.random() < 0.2) burst(t + 0.01, { type: 'highpass', f: 3800, q: 0.7, dur: 0.06, vol: 0.05 });
    },
    jump() { if (!G.ctx) return; const t = G.ctx.currentTime; burst(t, { src: 'pink', f: 380, f2: 1500, q: 0.8, dur: 0.3, attack: 0.05, vol: 0.2 }); tone(t, { f: 140, f2: 280, dur: 0.14, vol: 0.05 }); },
    land(p) {
      if (!G.ctx) return; const t = G.ctx.currentTime; p = clamp(p, 0.15, 1);
      tone(t, { f: 90, f2: 36, dur: 0.4, vol: 0.55 * p }); burst(t, { src: 'brown', type: 'lowpass', f: 520, dur: 0.22, vol: 0.4 * p });
      burst(t + 0.02, { src: 'white', type: 'highpass', f: 2500, dur: 0.18, vol: 0.12 * p });
    },
    interact() {
      if (!G.ctx) return; const t = G.ctx.currentTime;
      tone(t, { f: 73.4, dur: 2.8, vol: 0.26, attack: 0.15 }); tone(t, { f: 146.8, dur: 2.4, vol: 0.12, attack: 0.2 });
      tone(t + 0.02, { f: 880, dur: 2.6, vol: 0.05, detune: 6 }); tone(t + 0.02, { f: 1318, dur: 2.2, vol: 0.035, detune: -9 });
      burst(t, { src: 'pink', f: 500, f2: 3000, q: 0.6, dur: 0.6, attack: 0.15, vol: 0.12 });
    },
    close() { if (!G.ctx) return; burst(G.ctx.currentTime, { src: 'pink', f: 700, f2: 280, q: 0.8, dur: 0.28, attack: 0.03, vol: 0.14 }); },
    checkpoint() { if (!G.ctx) return; const t = G.ctx.currentTime;[587.3, 880, 1174.7].forEach((f, i) => { tone(t + i * 0.13, { f, type: 'triangle', dur: 2.3, vol: 0.12, attack: 0.01 }); tone(t + i * 0.13, { f: f * 2, dur: 1.6, vol: 0.03 }); }); tone(t, { f: 73.4, dur: 2.5, vol: 0.18, attack: 0.1 }); },
    flare() {
      if (!G.ctx) return; const t = G.ctx.currentTime;
      burst(t, { src: 'pink', type: 'lowpass', f: 120, f2: 2200, dur: 2.4, attack: 0.6, vol: 0.55, q: 0.7 });
      tone(t, { f: 58, f2: 38, dur: 2.8, vol: 0.5, attack: 0.1 }); burst(t + 0.25, { type: 'highpass', f: 2600, dur: 0.9, vol: 0.22, attack: 0.05 });
      for (let i = 0; i < 10; i++) burst(t + 0.3 + i * rnd(0.05, 0.16), { type: 'highpass', f: rnd(2200, 5000), dur: 0.02, vol: 0.2 });
    },
    sigil() {
      if (!G.ctx) return; const t = G.ctx.currentTime;
      for (let i = 0; i < 4; i++) { tone(t + i * 0.6, { f: 98, dur: 1.2, vol: 0.18, attack: 0.3, type: 'sawtooth', lp: 320 }); tone(t + i * 0.6, { f: 138.6, dur: 1.2, vol: 0.12, attack: 0.3, type: 'sawtooth', lp: 320 }); }
      tone(t, { f: 1568, dur: 3.4, vol: 0.04, attack: 0.6 }); burst(t, { src: 'brown', type: 'lowpass', f: 260, dur: 2.6, attack: 0.5, vol: 0.4 });
    },
    sting(big) {
      if (!G.ctx) return; const t = G.ctx.currentTime, d = big ? 3.6 : 2.4;
      tone(t, { f: 96, f2: 40, dur: 1.6, vol: 0.55 }); burst(t, { src: 'brown', type: 'lowpass', f: 500, dur: 0.4, vol: 0.5 });
      [73.4, 110, 146.8, 174.6].forEach((f, i) => tone(t + 0.1, { f, type: 'sawtooth', dur: d, vol: 0.075, attack: d * 0.4, lp: 900 + i * 200 }));
      burst(t + 0.15, { src: 'pink', type: 'bandpass', f: 400, f2: 3800, q: 0.5, dur: d, attack: d * 0.45, vol: 0.18 });
      if (big) [293.7, 349.2, 440].forEach(f => tone(t + 0.6, { f, type: 'sine', dur: 3.5, vol: 0.06, attack: 1.2 }));
    },
    camera(toFpp) { if (!G.ctx) return; const t = G.ctx.currentTime; burst(t, { src: 'pink', f: toFpp ? 300 : 1900, f2: toFpp ? 1900 : 300, q: 0.9, dur: 0.36, attack: 0.08, vol: 0.18 }); tone(t, { f: toFpp ? 200 : 360, f2: toFpp ? 360 : 190, dur: 0.16, vol: 0.06 }); },
    exhale() { if (!G.ctx) return; burst(G.ctx.currentTime, { src: 'pink', f: 950, f2: 520, q: 0.7, dur: 0.9, attack: 0.15, vol: 0.14 }); },
    respawn() { if (!G.ctx) return; const t = G.ctx.currentTime; burst(t, { src: 'pink', f: 2200, f2: 180, q: 0.8, dur: 0.7, attack: 0.1, vol: 0.22 }); tone(t, { f: 320, f2: 90, dur: 0.5, vol: 0.12 }); },
    shutter() { if (!G.ctx) return; const t = G.ctx.currentTime; burst(t, { type: 'highpass', f: 2400, dur: 0.025, vol: 0.3 }); burst(t + 0.08, { type: 'highpass', f: 1800, dur: 0.03, vol: 0.26 }); },
    hover() { if (!G.ctx) return; tone(G.ctx.currentTime, { f: 1500, dur: 0.035, vol: 0.03 }); },
    click() { if (!G.ctx) return; const t = G.ctx.currentTime; tone(t, { f: 900, f2: 480, dur: 0.09, vol: 0.08 }); burst(t, { f: 2600, dur: 0.03, vol: 0.08 }); },
    start() { if (!G.ctx) return; const t = G.ctx.currentTime; tone(t, { f: 70, f2: 30, dur: 2.2, vol: 0.6 }); burst(t, { src: 'brown', type: 'lowpass', f: 600, dur: 0.6, vol: 0.5 }); burst(t, { src: 'pink', f: 300, f2: 4000, q: 0.6, dur: 2.4, attack: 1.4, vol: 0.2 }); },
    thunder
  };

  /* ---------- public API ---------- */
  A.sfx = new Proxy(X, { get: (o, k) => (o[k] ? (...a) => { if (A.ready || A.offline) { try { o[k](...a); } catch (e) { } } } : () => { }) });
  A.init = function (ctx, offline) {
    A.ctx = ctx; A.offline = !!offline; build(ctx);
    G.pad = mkGain(0); G.pad.connect(G.music); G.choir = mkGain(0); G.choir.connect(G.music); G.mel = mkGain(0); G.mel.connect(G.music); G.drum = mkGain(0); G.drum.connect(G.music);
    startDrone(); startAmbience();
    const t = ctx.currentTime; S.nextChord = t + 0.2; S.nextMel = t + 7; S.nextBar = t + 0.8; S.nextAmb = t + 4; S.nextPop = t + 1;
    applyScene(); A.ready = true;
    if (!offline) { step(t); S.timer = setInterval(() => { if (G.ctx.state === 'running') step(G.ctx.currentTime); }, 400); }
  };
  A.step = step; A.graph = () => G;
  A.unlock = function () {
    if (!AC || A.offline) return false;
    try {
      if (!A.ctx) { A.init(new AC(), false); }
      if (A.ctx.state === 'suspended') { const p = A.ctx.resume(); if (p && p.catch) p.catch(() => { }); }
    } catch (e) { console.warn('Audio unavailable:', e); return false; }
    return true;
  };
  A.setScene = function (mode, level) { A.scene = mode; if (level) A.level = level; applyScene(); };
  A.setLevel = function (lv) { A.level = lv; applyScene(); };
  A.setVolume = function (k, v) { A.vol[k] = clamp(v, 0, 1); if (A.muted && v > 0 && k === 'master') A.muted = false; applyVolumes(); applyScene(); save(); };
  A.setMuted = function (m) { A.muted = !!m; applyVolumes(); save(); };
  A.toggleMute = function () { A.setMuted(!A.muted); return A.muted; };
  A.nudge = function (d) { A.setVolume('master', Math.round((A.vol.master + d) * 100) / 100); return A.vol.master; };
  A.update = function (s) {   // per frame: fire distance / stereo position, wind by altitude
    if (!G.ctx || !G.fireG) return; const t = G.ctx.currentTime;
    S.fire = s.fireD === undefined ? 0 : clamp(1 / (1 + s.fireD / 28), 0, 1);
    G.fireG.gain.setTargetAtTime(S.fire * 0.9, t, 0.15);
    if (G.firePan) G.firePan.pan.setTargetAtTime(clamp(s.firePan || 0, -1, 1), t, 0.15);
    G.windG.gain.setTargetAtTime(0.5 + clamp((s.y || 0) / 6, 0, 1) * 0.35 + (s.sprint ? 0.1 : 0), t, 0.8);
  };
  A.onChange = f => A.listeners.push(f);
  A.supported = !!AC;
  window.AUDIO = A;
})();
