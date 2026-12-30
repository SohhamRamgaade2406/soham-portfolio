/* =====================================================================
   ASHES OF THE FALLEN OATH - Mixamo animation controller
   ---------------------------------------------------------------------
   Drives the hero skeleton with the supplied Mixamo clips (Idle, Walking,
   Running, Jump) that were retargeted offline onto the hero's own rig
   (see documentation/tools/retarget.mjs). The clips are stored in
   window.HERO_ANIM (assets/js/anim-data.js).

   State machine:
     IDLE <-> WALK <-> RUN   (speed-driven blend, foot-phase synchronised)
     JUMP_START -> JUMP_LOOP -> JUMP_FALL -> LANDING -> IDLE/WALK/RUN

   Rules that fix the original jump bug (see README "Jump bug"):
     * Root motion is removed from every clip: the game owns position,
       gravity and ground detection, the clips own only the pose.
     * The jump clip's own 120 cm vertical hips arc is removed (hips are
       stored relative to the lowest foot) so it can't fight game physics.
     * The old procedural bone system is NOT run while clips are active, so
       nothing overwrites the mixer output each frame.
   ===================================================================== */
(function () {
  'use strict';

  const WALK_SPEED = 2.7;   // world units / s when walking (clip nominal 1.87)
  const RUN_SPEED = 6.6;    // world units / s when sprinting (clip nominal 6.21)

  function makeAnimController(root) {
    const A = window.HERO_ANIM;
    if (!A || !A.clips || !THREE.AnimationMixer) return null;

    const meta = A.meta;
    const mixer = new THREE.AnimationMixer(root);
    const acts = {};
    const dur = {};
    const LOOPS = { idle: THREE.LoopRepeat, walk: THREE.LoopRepeat, run: THREE.LoopRepeat, jumpLoop: THREE.LoopPingPong };

    for (const key of Object.keys(A.clips)) {
      const c = A.clips[key];
      const tracks = [];
      for (const n of Object.keys(c.tracks)) tracks.push(new THREE.QuaternionKeyframeTrack(n, c.times, c.tracks[n]));
      tracks.push(new THREE.VectorKeyframeTrack('mixamorigHips.position', c.times, c.hips));
      const clip = new THREE.AnimationClip(key, c.duration, tracks);
      const a = mixer.clipAction(clip);
      a.setLoop(LOOPS[key] !== undefined ? LOOPS[key] : THREE.LoopOnce, Infinity);
      a.clampWhenFinished = true;
      a.setEffectiveWeight(0);
      a.play();
      acts[key] = a;
      dur[key] = c.duration;
    }
    // walk / run are phase driven manually (foot-synchronised, no sliding)
    acts.walk.timeScale = 0;
    acts.run.timeScale = 0;

    const names = Object.keys(acts);
    const w = {}, tw = {};
    names.forEach(n => { w[n] = 0; tw[n] = 0; });
    w.idle = tw.idle = 1; acts.idle.setEffectiveWeight(1);

    const S = { mode: "loco", prevAir: false, landT: 0, jumpT: 0, ph: 0, rate: 10, speed: 0, t: 0 };

    function enter(mode, clipKey, rate) {
      S.mode = mode; S.rate = rate; S.t = 0;
      if (clipKey) {
        const a = acts[clipKey];
        a.reset(); a.enabled = true; a.paused = false; a.play();
        a.setEffectiveWeight(w[clipKey]);
      }
    }

    function locoTargets(speed) {
      // 0 -> idle, WALK_SPEED -> walk, RUN_SPEED -> run
      let wi = 0, ww = 0, wr = 0;
      if (speed <= WALK_SPEED) { const k = Math.min(1, speed / WALK_SPEED); wi = 1 - k; ww = k; }
      else { const k = Math.min(1, (speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED)); ww = 1 - k; wr = k; }
      return [wi, ww, wr];
    }

    /**
     * @param dt        seconds
     * @param speed     horizontal world speed (units/s). Legacy callers pass 0/1/2 (idle/walk/run) which is mapped here.
     * @param air       true while not grounded
     * @param x         optional extras: { vy:number, legacy:boolean }
     */
    function update(dt, speed, air, x) {
      x = x || {};
      const vy = x.vy !== undefined ? x.vy : 0;
      if (x.legacy) speed = speed >= 2 ? RUN_SPEED : (speed >= 1 ? WALK_SPEED : 0);
      S.speed = speed;
      air = !!air;

      // ---- transitions -------------------------------------------------
      if (air && !S.prevAir) {                       // takeoff / walked off an edge
        if (vy > 1) enter('jumpStart', 'jumpStart', 20);
        else enter('jumpLoop', 'jumpLoop', 12);
        S.jumpT = 0;
      } else if (!air && S.prevAir) {                // touchdown
        enter('land', 'land', 24); S.landT = 0;
      }
      S.prevAir = air;
      S.t += dt;

      if (S.mode === 'jumpStart') {
        S.jumpT += dt;
        if (acts.jumpStart.time >= dur.jumpStart - 0.02 || vy < 0.2) enter(vy < -1.2 ? 'jumpFall' : 'jumpLoop', vy < -1.2 ? 'jumpFall' : 'jumpLoop', 12);
      } else if (S.mode === 'jumpLoop') {
        if (vy < -1.2 && (S.t > 0.06)) enter('jumpFall', 'jumpFall', 12);
      } else if (S.mode === 'land') {
        S.landT += dt;
        if ((speed > 1.2 && S.landT > 0.12) || S.landT >= dur.land * 0.85) S.mode = 'loco', S.rate = 9;
      }

      // ---- target weights ----------------------------------------------
      names.forEach(n => tw[n] = 0);
      if (S.mode === 'loco') {
        const t3 = locoTargets(speed);
        tw.idle = t3[0]; tw.walk = t3[1]; tw.run = t3[2];
      } else tw[S.mode] = 1;

      const k = 1 - Math.exp(-S.rate * dt);
      let sum = 0;
      names.forEach(n => { w[n] += (tw[n] - w[n]) * k; if (w[n] < 0.002 && tw[n] === 0) w[n] = 0; sum += w[n]; });
      if (sum > 0) names.forEach(n => { w[n] /= sum; });   // keep a normalised pose blend (no T-pose / double-weight)
      names.forEach(n => acts[n].setEffectiveWeight(w[n]));

      // ---- foot-phase driven locomotion --------------------------------
      if (S.mode === 'loco' || w.walk > 0.01 || w.run > 0.01) {
        const rw = w.run / Math.max(1e-4, w.walk + w.run);
        const stride = meta.strideWalk + (meta.strideRun - meta.strideWalk) * rw;   // world units per gait cycle
        const spd = Math.max(speed, 0);
        if (spd > 0.05) S.ph = (S.ph + dt * spd / stride) % 1;
        acts.walk.time = (((S.ph + meta.phaseWalk) % 1) * dur.walk);
        acts.run.time = (((S.ph + meta.phaseRun) % 1) * dur.run);
      }
      mixer.update(dt);
    }

    return {
      update, mixer, acts, weights: w,
      get mode() { return S.mode; },
      get state() {
        if (S.mode === 'loco') return S.speed < 0.15 ? 'IDLE' : (S.speed > (WALK_SPEED + RUN_SPEED) / 2 ? 'RUN' : 'WALK');
        return { jumpStart: 'JUMP_START', jumpLoop: 'JUMP_LOOP', jumpFall: 'JUMP_FALL', land: 'LANDING' }[S.mode];
      },
      WALK_SPEED, RUN_SPEED
    };
  }

  window.makeAnimController = makeAnimController;
  window.HERO_WALK_SPEED = WALK_SPEED;
  window.HERO_RUN_SPEED = RUN_SPEED;
})();
