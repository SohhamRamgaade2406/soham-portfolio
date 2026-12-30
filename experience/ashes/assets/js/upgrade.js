/* =====================================================================
   ASHES OF THE FALLEN OATH - cinematic upgrade layer
   ---------------------------------------------------------------------
   Loaded after game.js. It does not replace any game system: it hooks the
   existing game (camera block in upd(), the render call, the quality
   setting, setMode/toast/showPanel...) and adds

     CAMX   third-person <-> first-person camera (V / wheel / Y button),
            smooth transition, ray-based collision, head-bob, FOV kick
     POSTX  HDR render target + MSAA, bloom, light shafts, ACES grade,
            chromatic aberration, grain, adaptive resolution
     ATMOS  ash fall, lightning + thunder, eclipse pulse, player light
     PADX   gamepad (Xbox / PlayStation / generic "standard" mapping)
     UI     audio + camera widgets, pause-menu settings, controller menus
     audio  hooks into assets/js/audio.js (footsteps, stings, music state)
   ===================================================================== */
(function () {
  'use strict';
  const $q = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  /* ---------------- persisted settings ---------------- */
  const SKEY = 'ashes.settings.v1';
  const SET = { fov: 60, sens: 1, invY: false, fx: true, cam: 'tpp' };
  try { Object.assign(SET, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch (e) { }
  SET.fov = clamp(+SET.fov || 60, 50, 95); SET.sens = clamp(+SET.sens || 1, 0.4, 2);
  const saveSet = () => { try { localStorage.setItem(SKEY, JSON.stringify(SET)); } catch (e) { } };

  /* =====================================================================
     CAMX - third / first person camera
     ===================================================================== */
  const dirV = V3(0, 0, 0), backV = V3(0, 0, 0), pivV = V3(0, 0, 0), headV = V3(0, 0, 0), tgV = V3(0, 0, 0), tppV = V3(0, 0, 0), lkV = V3(0, 0, 0);
  const rc = new THREE.Raycaster();
  let heroMat = null;
  function getHeroMat() { if (!heroMat && HERO) HERO.pivot.traverse(o => { if (o.isSkinnedMesh) heroMat = o.material; }); return heroMat; }
  function fadeHero(e) {
    const m = getHeroMat(); if (!m) return;
    const op = 1 - sstep(0.12, 0.55, e); if (m._op === op) return; m._op = op;
    m.opacity = op; m.transparent = op < 0.995; m.depthWrite = op > 0.9; m.colorWrite = op > 0.02;   // invisible but still casts its shadow
  }
  const CAMX = window.CAMX = {
    want: SET.cam === 'fpp' ? 1 : 0, t: SET.cam === 'fpp' ? 1 : 0, e: SET.cam === 'fpp' ? 1 : 0, dist: 6.5, cd: 6.5,
    sens: SET.sens, invY: SET.invY, bobT: 0, dip: 0, kick: 0, shake: 0, roll: 0, solids: null,
    pitchLim() { return mode === 'photo' ? [-1.4, 1.4] : ((this.want === 1 || this.t > 0) ? [-1.45, 1.45] : [-0.3, 1.2]); },
    fov() { C.near = this.e > 0.5 ? 0.05 : 0.1; return SET.fov + 12 * this.e + this.kick * 7; },
    fppFace() { return this.e > 0.5 && this.want === 1; },
    collect() {   // static solid geometry the camera must not pass through
      this.solids = S.children.filter(o => o.isMesh && (o.material === stone || o.material === floorM || o.material === statueM || o.material === darkM));
    },
    toggle(to) {
      const nw = to === undefined ? 1 - this.want : to; if (nw === this.want) return;
      this.want = nw; SET.cam = nw ? 'fpp' : 'tpp'; saveSet();
      if (!nw && this.dist < 3.2) this.dist = 4.5;
      UI.camInd(true); AUDIO.sfx.camera(!!nw);
    },
    impact(v) { this.shake = Math.max(this.shake, v); this.dip = Math.max(this.dip, v * 0.22); },
    update(dt) {
      if (!this.solids) this.collect();
      const stepT = dt / 0.55; this.t = clamp(this.t + (this.want ? stepT : -stepT), 0, 1);
      const e = this.e = sstep(0, 1, this.t);
      if (!this.want) { if (pitch > 1.2) pitch += (1.2 - pitch) * Math.min(1, dt * 7); if (pitch < -0.3) pitch += (-0.3 - pitch) * Math.min(1, dt * 7); }
      const sp = spdMeas, amp = gr ? clamp(sp / 5, 0, 1) : 0;
      this.kick += (clamp((sp - 3.2) / 3.4, 0, 1) - this.kick) * Math.min(1, dt * 4);
      if (gr) this.bobT += sp * dt * 1.55; this.dip += (0 - this.dip) * Math.min(1, dt * 7); this.shake = Math.max(0, this.shake - dt * 2.4);
      const cp = Math.cos(pitch), sn = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
      dirV.set(cy * cp, -sn, sy * cp);
      const bobY = Math.sin(this.bobT * 2) * 0.04 * amp, bobX = Math.cos(this.bobT) * 0.025 * amp;
      headV.set(P.x + cy * 0.12 - sy * bobX, P.y + 1.66 + bobY - this.dip + Math.sin(clock * 1.3) * 0.006, P.z + sy * 0.12 + cy * bobX);
      tppV.set(P.x, P.y + 1.7, P.z); pivV.copy(tppV).lerp(headV, e);
      const want = this.dist * (1 - e); let allowed = want;
      if (want > 0.05) {
        let dd = 1;   // pillar / wall circles (original test)
        for (let s = 1; s <= 10; s++) { const t = s / 10; if (hit(pivV.x - dirV.x * want * t, pivV.z - dirV.z * want * t)) { dd = Math.max(0.25, t - 0.12); break; } }
        allowed = want * dd;
        rc.set(pivV, backV.copy(dirV).negate()); rc.near = 0; rc.far = want + 0.35;   // solid geometry (walls, steps, floors, statues)
        const h = rc.intersectObjects(this.solids, false);
        if (h.length) allowed = Math.min(allowed, Math.max(0.35, h[0].distance - 0.32));
      }
      this.cd += (allowed - this.cd) * Math.min(1, dt * (allowed < this.cd ? 26 : 4.5));
      tgV.copy(pivV).addScaledVector(dirV, -this.cd);
      if (this.cd > 0.6) { const gc = G(tgV.x, tgV.z); if (gc !== null) tgV.y = Math.max(tgV.y, gc + 0.6); }
      C.position.lerp(tgV, Math.min(1, dt * (14 + e * 70)));
      lkV.copy(C.position).addScaledVector(dirV, 10); lkV.lerp(tppV, 1 - e);
      C.lookAt(lkV.x, lkV.y, lkV.z);
      const strafe = ((k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0)) + (window.PADX ? PADX.r : 0);
      this.roll += ((spdMeas > 0.5 ? -clamp(strafe, -1, 1) * 0.012 * (0.4 + e) : 0) - this.roll) * Math.min(1, dt * 6);
      const sh = this.shake * SET_SHAKE;
      C.rotateZ(this.roll + Math.sin(clock * 53) * sh * 0.012); C.rotateX(Math.sin(clock * 61 + 1) * sh * 0.01);
      fadeHero(e);
      return true;
    }
  };
  const SET_SHAKE = 1;
  document.body.classList.toggle('fpp', !!CAMX.want);
  addEventListener('wheel', e => {
    if (mode !== 'play' || panelOpen) return;
    CAMX.wacc = (CAMX.wacc || 0) + e.deltaY; clearTimeout(CAMX.wt); CAMX.wt = setTimeout(() => CAMX.wacc = 0, 160);
    if (Math.abs(CAMX.wacc) < 30) return; const dir = CAMX.wacc > 0 ? 1 : -1; CAMX.wacc = 0;
    if (dir < 0) { if (CAMX.want === 0) { if (CAMX.dist <= 2.4) CAMX.toggle(1); else CAMX.dist = Math.max(2.2, CAMX.dist - 0.8); } }
    else { if (CAMX.want === 1) CAMX.toggle(0); else CAMX.dist = Math.min(10, CAMX.dist + 0.8); }
  }, { passive: true });

  /* =====================================================================
     POSTX - HDR post-processing pipeline (r128, no extra dependencies)
     ===================================================================== */
  const POSTX = window.POSTX = (function () {
    const st = { ok: false, hdr: false, active: false, built: false, ql: 2, scale: 1, rt: null, mips: [], dirty: true, flash: 0, stress: 0 };
    let quadScene, quadCam, quad, mBright, mDown, mUp, mComp, base = null;
    const vs = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
    const mk = (frag, uniforms, extra) => new THREE.ShaderMaterial(Object.assign({ uniforms, vertexShader: vs, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false }, extra || {}));
    const sz = new THREE.Vector2(), sunW = V3(420, 150, -110), sunV = V3(0, 0, 0), fwdV = V3(0, 0, 0);
    function init() {
      if (quadScene) return;
      st.ok = !!(R.capabilities.isWebGL2);
      st.hdr = st.ok && (R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float'));
      quadScene = new THREE.Scene(); quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); quad.frustumCulled = false; quadScene.add(quad);
      mBright = mk('uniform sampler2D tDiffuse;uniform float uThr;uniform float uKnee;varying vec2 vUv;void main(){vec3 c=min(texture2D(tDiffuse,vUv).rgb,vec3(16.));float br=max(max(c.r,c.g),c.b);float s=clamp(br-uThr+uKnee,0.,2.*uKnee);s=s*s/(4.*uKnee+1e-4);float w=max(s,br-uThr)/max(br,1e-4);gl_FragColor=vec4(c*w,1.);}', { tDiffuse: { value: null }, uThr: { value: 0.9 }, uKnee: { value: 0.5 } });
      mDown = mk('uniform sampler2D tDiffuse;uniform vec2 uTexel;varying vec2 vUv;void main(){vec3 a=texture2D(tDiffuse,vUv).rgb*.5;a+=texture2D(tDiffuse,vUv+uTexel*vec2(-1.,-1.)).rgb*.125;a+=texture2D(tDiffuse,vUv+uTexel*vec2(1.,-1.)).rgb*.125;a+=texture2D(tDiffuse,vUv+uTexel*vec2(-1.,1.)).rgb*.125;a+=texture2D(tDiffuse,vUv+uTexel*vec2(1.,1.)).rgb*.125;gl_FragColor=vec4(a,1.);}', { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() } });
      mUp = mk('uniform sampler2D tDiffuse;uniform vec2 uTexel;uniform float uR;varying vec2 vUv;void main(){vec2 d=uTexel*uR;vec3 s=texture2D(tDiffuse,vUv).rgb*4.;s+=(texture2D(tDiffuse,vUv+vec2(-d.x,0.)).rgb+texture2D(tDiffuse,vUv+vec2(d.x,0.)).rgb+texture2D(tDiffuse,vUv+vec2(0.,-d.y)).rgb+texture2D(tDiffuse,vUv+vec2(0.,d.y)).rgb)*2.;s+=texture2D(tDiffuse,vUv+vec2(-d.x,-d.y)).rgb+texture2D(tDiffuse,vUv+vec2(d.x,-d.y)).rgb+texture2D(tDiffuse,vUv+vec2(-d.x,d.y)).rgb+texture2D(tDiffuse,vUv+vec2(d.x,d.y)).rgb;gl_FragColor=vec4(s/16.,1.);}',
        { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() }, uR: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
      mComp = mk([
        'uniform sampler2D tScene;uniform sampler2D tBloom;uniform sampler2D tShaft;uniform float uExposure,uBloom,uTime,uFlash,uCA,uGrain,uShaft,uStress,uSprint,uHDR;uniform vec3 uSun;uniform vec2 uRes;varying vec2 vUv;',
        'vec3 aces(vec3 c){c*=uExposure/0.6;mat3 I=mat3(vec3(.59719,.07600,.02840),vec3(.35458,.90834,.13383),vec3(.04823,.01566,.83777));mat3 O=mat3(vec3(1.60475,-.10208,-.00327),vec3(-.53108,1.10813,-.07276),vec3(-.07367,-.00605,1.07602));c=I*c;vec3 a=c*(c+.0245786)-.000090537;vec3 b=c*(.983729*c+.4329510)+.238081;c=O*(a/b);return clamp(c,0.,1.);}',
        'vec3 oetf(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),c));}',
        'void main(){vec2 c=vUv-.5;float r2=dot(c,c);vec2 off=c*r2*uCA;',
        ' vec3 s=vec3(texture2D(tScene,vUv+off).r,texture2D(tScene,vUv).g,texture2D(tScene,vUv-off).b);',
        ' if(uSprint>.01){vec2 d=c*uSprint*.014;s=s*.4+(texture2D(tScene,vUv-d).rgb+texture2D(tScene,vUv-d*2.).rgb+texture2D(tScene,vUv-d*3.).rgb)*.2;}',
        ' vec3 col=s+texture2D(tBloom,vUv).rgb*uBloom;',
        ' if(uShaft>.001&&uSun.z>.001){vec2 p=vUv,dv=(uSun.xy-vUv)*(1./14.)*.92;vec3 acc=vec3(0.);float w=1.;for(int i=0;i<14;i++){p+=dv;acc+=texture2D(tShaft,p).rgb*w;w*=.93;}col+=acc/14.*uShaft*uSun.z*vec3(1.,.55,.5);}',
        ' col+=vec3(.55,.6,.9)*uFlash*.32;',
        ' if(uHDR>.5)col=aces(col);',
        ' float l=dot(col,vec3(.299,.587,.114));col=mix(col,col*col*(3.-2.*col),.22);',
        ' col=mix(col,col*vec3(.9,.97,1.1),1.-smoothstep(0.,.45,l));col=mix(col,col*vec3(1.07,1.,.9),smoothstep(.45,1.,l));',
        ' col=mix(vec3(l),col,1.07-uStress*.55);col*=1.-r2*(.55+uStress*1.4);',
        ' if(uHDR>.5)col=oetf(col);',
        ' float n=fract(sin(dot(vUv*uRes+uTime,vec2(12.9898,78.233)))*43758.5453);col+=(n-.5)*uGrain;',
        ' gl_FragColor=vec4(col,1.);}'].join('\n'),
        { tScene: { value: null }, tBloom: { value: null }, tShaft: { value: null }, uExposure: { value: 1.25 }, uBloom: { value: 0.32 }, uTime: { value: 0 }, uFlash: { value: 0 }, uCA: { value: 0.012 }, uGrain: { value: 0.03 }, uShaft: { value: 0.5 }, uStress: { value: 0 }, uSprint: { value: 0 }, uHDR: { value: 1 }, uSun: { value: V3(0.5, 0.5, 0) }, uRes: { value: new THREE.Vector2(1, 1) } });
    }
    // HDR-only emissive boost: lets flames, windows, markers and the eclipse bloom properly
    function boost(on) {
      const f = (m, c) => { if (!m) return; if (!m.userData.c0) m.userData.c0 = m.color.clone(); if (on) m.color.copy(m.userData.c0).multiply(c); else m.color.copy(m.userData.c0); };
      f(flameM, new THREE.Color(2.6, 3.4, 4)); f(winM, new THREE.Color(1.25, 1.1, 1.1)); f(sigM, new THREE.Color(1.8, 1.8, 1.8));
      S.traverse(o => { const m = o.material; if (!m || !m.isMeshBasicMaterial || m.map) return; const h = (m.userData.c0 || m.color).getHex(); if (h === 0xff8a40 || h === 0xff2a38 || h === 0xff3040) f(m, new THREE.Color(1.7, 1.7, 1.7)); });
    }
    function disposeRT() { if (st.rt) st.rt.dispose(); st.mips.forEach(m => m.dispose()); st.rt = null; st.mips = []; }
    function build() {
      disposeRT(); R.getDrawingBufferSize(sz);
      const w = Math.max(2, Math.floor(sz.x * st.scale)), h = Math.max(2, Math.floor(sz.y * st.scale)), type = st.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
      const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type, depthBuffer: true, stencilBuffer: false };
      st.rt = new THREE.WebGLMultisampleRenderTarget(w, h, o); st.rt.samples = st.ql >= 2 ? 4 : 2;
      if (!st.hdr) st.rt.texture.encoding = THREE.sRGBEncoding;
      const n = st.ql >= 2 ? 5 : 4;
      for (let i = 0; i < n; i++) st.mips.push(new THREE.WebGLRenderTarget(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type, depthBuffer: false, stencilBuffer: false }));
      st.dirty = false; st.built = true;
    }
    function setActive(want) {
      if (want === st.active && st.built === want) return;
      st.active = want;
      R.toneMapping = want && st.hdr ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      boost(want && st.hdr); S.traverse(o => { if (o.material) o.material.needsUpdate = true; });
      if (want) st.dirty = true; else { disposeRT(); st.built = false; }
    }
    function sunUniform() {
      C.getWorldDirection(fwdV); sunV.copy(sunW).sub(C.position).normalize();
      const vis = sstep(0.25, 0.85, fwdV.dot(sunV)); sunV.copy(sunW).project(C);
      mComp.uniforms.uSun.value.set(sunV.x * 0.5 + 0.5, sunV.y * 0.5 + 0.5, vis * (mode === 'photo' || mode === 'gdd' ? 0.5 : 1));
    }
    return {
      st, SET,
      quality(ql) { init(); st.ql = ql; setActive(st.ok && SET.fx && ql > 0); if (st.active) st.dirty = true; },
      setFx(on) { SET.fx = !!on; saveSet(); this.quality(st.ql); },
      resize() { st.dirty = true; },
      setScale(s) { if (Math.abs(s - st.scale) > 0.01) { st.scale = s; st.dirty = true; } },
      render() {
        if (!quadScene || !st.active) { R.render(S, C); return; }
        if (st.dirty || !st.rt) build();
        const ac = R.autoClear, N = st.mips.length, hdr = st.hdr, u = mComp.uniforms;
        R.autoClear = true; R.setRenderTarget(st.rt); R.render(S, C);
        quad.material = mBright; mBright.uniforms.tDiffuse.value = st.rt.texture; mBright.uniforms.uThr.value = hdr ? 1.05 : 0.8; mBright.uniforms.uKnee.value = hdr ? 0.5 : 0.25;
        R.setRenderTarget(st.mips[0]); R.render(quadScene, quadCam);
        quad.material = mDown;
        for (let i = 1; i < N; i++) { const s = st.mips[i - 1]; mDown.uniforms.tDiffuse.value = s.texture; mDown.uniforms.uTexel.value.set(1 / s.width, 1 / s.height); R.setRenderTarget(st.mips[i]); R.render(quadScene, quadCam); }
        quad.material = mUp; R.autoClear = false; mUp.uniforms.uR.value = 1.15;
        for (let i = N - 1; i >= 1; i--) { const s = st.mips[i]; mUp.uniforms.tDiffuse.value = s.texture; mUp.uniforms.uTexel.value.set(1 / s.width, 1 / s.height); R.setRenderTarget(st.mips[i - 1]); R.render(quadScene, quadCam); }
        R.autoClear = true;
        R.getDrawingBufferSize(sz); sunUniform();
        u.tScene.value = st.rt.texture; u.tBloom.value = st.mips[0].texture; u.tShaft.value = st.mips[Math.min(1, N - 1)].texture;
        u.uExposure.value = 1.25; u.uHDR.value = hdr ? 1 : 0; u.uBloom.value = hdr ? 0.24 : 0.18; u.uTime.value = (performance.now() % 1000) / 1000;
        u.uFlash.value = st.flash; u.uStress.value = st.stress; u.uSprint.value = (mode === 'play' && CAMX.kick > 0.05) ? CAMX.kick * 0.9 : 0;
        const hi = st.ql >= 2; u.uCA.value = hi ? 0.012 + CAMX.kick * 0.01 : 0; u.uGrain.value = hi ? 0.028 : 0; u.uShaft.value = hi ? 0.55 : 0;
        u.uRes.value.set(sz.x, sz.y);
        quad.material = mComp; R.setRenderTarget(null); R.render(quadScene, quadCam);
        R.autoClear = ac;
      }
    };
  })();

  /* =====================================================================
     ATMOSPHERE - ash fall, lightning, eclipse pulse, player light
     ===================================================================== */
  const ATM = (function () {
    const N = 420, pos = new Float32Array(N * 3), vel = [];
    for (let i = 0; i < N; i++) { pos.set([rr(-18, 18), rr(-3, 15), rr(-18, 18)], i * 3); vel.push([rr(-0.3, 0.1), rr(0.25, 0.9), rr(-0.2, 0.2)]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const ash = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.11, map: glowT, color: 0xb9aab0, transparent: true, opacity: 0.42, depthWrite: false, sizeAttenuation: true }));
    ash.frustumCulled = false; S.add(ash);
    const heroL = new THREE.PointLight(0xffa86a, 0.5, 9, 2); S.add(heroL);
    let hemi = null, eclipse = null, flashT = 0, flashD = 0, nextBolt = rr(14, 30), h0 = 0.85;
    S.children.forEach(o => { if (o.isHemisphereLight) { hemi = o; h0 = o.intensity; } if (o.isSprite && o.scale.x === 320) eclipse = o; });
    // ---- lighting pass: real shadow contrast, cooler key, less pink fill, calmer stone texture ----
    dl.shadow.normalBias = 0.04; dl.shadow.bias = -0.0003; dl.shadow.camera.left = dl.shadow.camera.bottom = -34; dl.shadow.camera.right = dl.shadow.camera.top = 34; dl.shadow.camera.updateProjectionMatrix();
    dl.color.setHex(0x9fb2ff); dl.intensity = 2.1; if (hemi) { hemi.intensity = h0 = 0.42; hemi.color.setHex(0x3d4a86); hemi.groundColor.setHex(0x1d1620); }
    S.children.forEach(o => { if (o.isDirectionalLight && o !== dl) o.intensity = 0.22; });
    const aniso = Math.min(8, R.capabilities.getMaxAnisotropy());
    [stoneT, floorT, cliffT].forEach(t => { t.anisotropy = aniso; t.needsUpdate = true; });
    stone.bumpScale = floorM.bumpScale = 0.55; cliffM.bumpScale = 1.6; stone.color.setHex(0xb4b6cc); floorM.color.setHex(0xb8b2c0);
    S.fog.color.setHex(0x0b0d1a);
    return {
      update(dt) {
        const p = ash.geometry.attributes.position, cx = C.position.x, cy = C.position.y, cz = C.position.z, t = clock;
        for (let i = 0; i < N; i++) {
          let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          x += (vel[i][0] + Math.sin(t * 0.3 + i) * 0.15) * dt; y -= vel[i][1] * dt * 0.5; z += vel[i][2] * dt;
          if (x < cx - 18) x += 36; else if (x > cx + 18) x -= 36; if (z < cz - 18) z += 36; else if (z > cz + 18) z -= 36;
          if (y < cy - 8) y += 22; else if (y > cy + 14) y -= 22; p.setXYZ(i, x, y, z);
        }
        p.needsUpdate = true; ash.visible = QL > 0 && mode !== 'gdd';
        heroL.visible = QL > 0 && (mode === 'play' || mode === 'pause'); heroL.position.set(P.x, P.y + 2.6, P.z); heroL.intensity = 0.5 + 0.08 * Math.sin(clock * 2.3);
        if (eclipse) eclipse.material.opacity = 0.55 + 0.1 * Math.sin(clock * 0.8);
        // lightning
        nextBolt -= dt;
        if (nextBolt < 0 && (mode === 'play' || mode === 'intro' || mode === 'tour')) { nextBolt = rr(16, 38); flashT = 0.9; flashD = rr(0.6, 2.4); AUDIO.sfx.thunder(flashD); }
        flashT = Math.max(0, flashT - dt);
        const f = flashT > 0 ? Math.max(0, Math.sin(flashT * 38)) * Math.min(1, flashT * 3) + (flashT > 0.5 ? 0.35 : 0) : 0;
        POSTX.st.flash = POSTX.st.active ? f : 0; if (hemi) hemi.intensity = h0 + f * (POSTX.st.active ? 0.5 : 1.4);
        POSTX.st.stress += ((exhausted ? 1 : 0) - POSTX.st.stress) * Math.min(1, dt * 3);
      }
    };
  })();

  /* =====================================================================
     PADX - gamepad support
     ===================================================================== */
  const PADX = window.PADX = { f: 0, r: 0, name: '', last: 0, prev: [] };
  (function () {
    const dz = v => { const a = Math.abs(v); return a < 0.17 ? 0 : Math.sign(v) * (a - 0.17) / 0.83; };
    const tap = (code, key) => { const o = { code, key: key || '', bubbles: true }; window.dispatchEvent(new KeyboardEvent('keydown', o)); setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', o)), 60); };
    PADX.tap = tap;
    function menuTargets() {
      const vis = id => $q(id) && !$q(id).hidden;
      let root = null;
      if (vis('lvsel')) root = $q('lvsel'); else if (vis('ctlp')) root = $q('ctlp'); else if (vis('pause')) root = $q('pause'); else if (mode === 'intro' && vis('intro')) root = $q('intro');
      return root ? [...root.querySelectorAll('button:not([disabled]),input[type=range]')].filter(b => b.offsetParent) : null;
    }
    function nav(d) {
      const items = menuTargets(); if (!items || !items.length) return false;
      let i = items.indexOf(document.activeElement); i = i < 0 ? (d > 0 ? 0 : items.length - 1) : (i + d + items.length) % items.length; items[i].focus(); AUDIO.sfx.hover(); return true;
    }
    PADX.rumble = (a, b, ms) => { try { const g = navigator.getGamepads()[PADX.idx]; if (g && g.vibrationActuator) g.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: a, weakMagnitude: b }); } catch (e) { } };
    PADX.poll = function (dt) {
      const pads = navigator.getGamepads ? navigator.getGamepads() : []; let gp = null;
      for (const p of pads) if (p && p.connected) { gp = p; break; }
      if (!gp) { PADX.f = PADX.r = 0; if (k.shift && PADX.sprint) { k.shift = false; PADX.sprint = false; } return; }
      PADX.idx = gp.index; PADX.name = gp.id;
      const ax = i => gp.axes[i] || 0, b = i => !!(gp.buttons[i] && gp.buttons[i].pressed), pv = i => gp.buttons[i] ? gp.buttons[i].value : 0;
      let lx = ax(0), ly = ax(1), rx = ax(2), ry = ax(3); const lm = Math.hypot(lx, ly), rm = Math.hypot(rx, ry);
      if (lm < 0.17) lx = ly = 0; else { const s = (lm - 0.17) / 0.83 / lm; lx *= s; ly *= s; }
      if (rm < 0.17) rx = ry = 0; else { const s = (rm - 0.17) / 0.83 / rm; rx *= s; ry *= s; }
      const edge = i => b(i) && !PADX.prev[i]; let any = lm > 0.4 || rm > 0.4;
      for (let i = 0; i < gp.buttons.length; i++) if (b(i)) any = true;
      if (any) { PADX.last = performance.now(); AUDIO.unlock(); }
      const inGame = mode === 'play' && !panelOpen && $q('lvsel').hidden && $q('ctlp').hidden;
      PADX.f = inGame ? -ly : 0; PADX.r = inGame ? lx : 0;
      if (inGame) {
        const pl = CAMX.pitchLim(); yaw += rx * 2.9 * dt * CAMX.sens; pitch = clamp(pitch + ry * 2.1 * dt * CAMX.sens * (CAMX.invY ? -1 : 1), pl[0], pl[1]);
        const run = b(7) || b(6) || b(10) || b(4) || pv(7) > 0.3; k.shift = run; PADX.sprint = run;
        if (edge(0)) tap('Space', ' '); if (edge(2)) tap('KeyE', 'e'); if (edge(3) || edge(11)) tap('KeyV', 'v');
        if (edge(12)) tap('KeyP', 'p'); if (edge(13)) tap('KeyR', 'r'); if (edge(14)) tap('KeyN', 'n'); if (edge(15)) tap('KeyC', 'c'); if (edge(8)) tap('KeyM', 'm');
      } else if (mode === 'photo') {
        k.KeyW = ly < -0.3; k.KeyS = ly > 0.3; k.KeyA = lx < -0.3; k.KeyD = lx > 0.3; k.KeyE = b(5); k.KeyQ = b(4); k.shift = pv(7) > 0.3;
        yaw += rx * 2.2 * dt; pitch = clamp(pitch + ry * 1.6 * dt, -1.4, 1.4); if (edge(3)) tap('KeyK', 'k'); if (edge(0)) tap('KeyP', 'p');
      } else if (panelOpen) { if (edge(0) || edge(1) || edge(2)) tap('KeyE', 'e'); }
      else if (mode === 'gdd') { if (edge(0) || edge(15)) tap('ArrowRight'); if (edge(14)) tap('ArrowLeft'); if (edge(1)) tap('Escape'); }
      else if (mode === 'tour' || mode === 'photo') { if (edge(1) || edge(9)) tap('Escape', 'Escape'); }
      else {   // menus
        if (edge(13) || (ly > 0.6 && !PADX.nv)) nav(1); if (edge(12) || (ly < -0.6 && !PADX.nv)) nav(-1); PADX.nv = Math.abs(ly) > 0.6;
        const el = document.activeElement;
        if (el && el.type === 'range') { if (edge(14) || (lx < -0.6 && !PADX.nh)) { el.value = +el.value - 5; el.dispatchEvent(new Event('input')); } if (edge(15) || (lx > 0.6 && !PADX.nh)) { el.value = +el.value + 5; el.dispatchEvent(new Event('input')); } PADX.nh = Math.abs(lx) > 0.6; }
        if (edge(0)) { if (el && el.click && menuTargets() && menuTargets().includes(el) && el.type !== 'range') el.click(); else if (mode === 'intro' && !menuTargets().includes(el)) $q('bPlay').click(); }
        if (edge(1)) tap('Escape', 'Escape');
      }
      if (inGame || mode === 'pause') { if (edge(9)) tap('Escape', 'Escape'); }
      else if (mode === 'intro' && edge(9)) $q('bPlay').click();
      if (mode === 'pause' && edge(1)) { /* handled above as Escape */ }
      for (let i = 0; i < gp.buttons.length; i++) PADX.prev[i] = b(i);
    };
    addEventListener('gamepadconnected', e => { toast('Controller connected', e.gamepad.id.split('(')[0].trim().slice(0, 40)); UI.pad(true); });
    addEventListener('gamepaddisconnected', () => UI.pad(false));
  })();

  /* =====================================================================
     UI - widgets, settings, hints
     ===================================================================== */
  const UI = {
    camInd(flash) {
      const e = $q('camind'); if (!e) return; const f = !!CAMX.want;
      e.innerHTML = '<b>' + (f ? 'First person' : 'Third person') + '</b><kbd>V</kbd>'; document.body.classList.toggle('fpp', f);
      if (flash) { e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); }
      const b = $q('bCam'); if (b) b.textContent = 'Camera: ' + (f ? 'First person' : 'Third person');
    },
    pad(on) {
      document.body.classList.toggle('padmode', !!on);
      const c = $q('ctrl'); if (!c) return;
      if (!UI._ctrl) UI._ctrl = c.innerHTML;
      c.innerHTML = on ? '<b>L-Stick</b> Move · <b>R-Stick</b> Camera · <b>RT</b> Sprint · <b>A</b> Jump · <b>X</b> Interact · <b>Y</b> View · <b>Start</b> Pause · <b>D-pad</b> Checkpoint / Photo / Cinematic / Mute' : UI._ctrl;
    },
    sync() {
      const a = window.AUDIO; if (!a) return;
      document.querySelectorAll('[data-vk]').forEach(i => { const v = Math.round(a.vol[i.dataset.vk] * 100); if (+i.value !== v) i.value = v; });
      const m = $q('bMute'); if (m) { m.classList.toggle('off', a.muted || a.vol.master === 0); m.title = (a.muted ? 'Unmute' : 'Mute') + ' (N)'; }
    },
    build() {
      const w = document.createElement('div'); w.id = 'aud';
      w.innerHTML = '<button id="bMute" aria-label="Mute / unmute" title="Mute (N)"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path class="w1" d="M16 9.5a3.5 3.5 0 0 1 0 5"/><path class="w2" d="M18.5 7a7 7 0 0 1 0 10"/><path class="x" d="M17 9l5 6M22 9l-5 6"/></svg></button><input id="vMasterW" data-vk="master" type="range" min="0" max="100" aria-label="Master volume">';
      document.body.appendChild(w);
      const ci = document.createElement('div'); ci.id = 'camind'; $q('hud').appendChild(ci);
      // pause menu: wrap + settings
      const p = $q('pause'), wrap = document.createElement('div'); wrap.className = 'pwrap';
      while (p.firstChild) wrap.appendChild(p.firstChild); p.appendChild(wrap);
      const set = document.createElement('div'); set.className = 'pset';
      const row = (l, id, a, b, v, extra) => '<label><span>' + l + '</span><input type="range" ' + (extra || '') + ' id="' + id + '" min="' + a + '" max="' + b + '" value="' + v + '"></label>';
      set.innerHTML = '<h3>Audio</h3>' + row('Master', 'sM', 0, 100, 0, 'data-vk="master"') + row('Music', 'sMu', 0, 100, 0, 'data-vk="music"') + row('Ambience', 'sA', 0, 100, 0, 'data-vk="amb"') + row('Effects', 'sE', 0, 100, 0, 'data-vk="sfx"') +
        '<h3>View</h3>' + row('Field of view', 'sFov', 50, 95, SET.fov) + row('Look sensitivity', 'sSens', 40, 200, Math.round(SET.sens * 100)) +
        '<button id="bCam" class="alt"></button><button id="bFx" class="alt"></button><button id="bInv" class="alt"></button>';
      wrap.appendChild(set);
      const mb = $q('bMenu'); wrap.appendChild(mb);
      $q('sFov').oninput = e => { SET.fov = +e.target.value; saveSet(); };
      $q('sSens').oninput = e => { SET.sens = CAMX.sens = e.target.value / 100; saveSet(); };
      $q('bCam').onclick = () => CAMX.toggle();
      $q('bFx').onclick = () => { POSTX.setFx(!SET.fx); $q('bFx').textContent = 'Cinematic FX: ' + (SET.fx ? 'On' : 'Off'); };
      $q('bInv').onclick = () => { SET.invY = CAMX.invY = !SET.invY; saveSet(); $q('bInv').textContent = 'Invert look Y: ' + (SET.invY ? 'On' : 'Off'); };
      $q('bFx').textContent = 'Cinematic FX: ' + (SET.fx ? 'On' : 'Off'); $q('bInv').textContent = 'Invert look Y: ' + (SET.invY ? 'On' : 'Off');
      document.querySelectorAll('[data-vk]').forEach(i => { i.oninput = () => { AUDIO.setVolume(i.dataset.vk, i.value / 100); }; });
      $q('bMute').onclick = () => { AUDIO.unlock(); AUDIO.toggleMute(); };
      AUDIO.onChange(UI.sync); UI.sync(); UI.camInd(false);
      // controls sheet + HUD hints + intro hint
      const ct = document.querySelector('#ctlp .ct');
      if (ct) ct.insertAdjacentHTML('beforeend', '<tr><td><kbd>V</kbd> / <kbd>Wheel</kbd></td><td>Toggle first / third person · scroll to zoom the camera, scroll in fully for first person</td></tr><tr><td><kbd>N</kbd> <kbd>[</kbd> <kbd>]</kbd></td><td>Mute · master volume down / up (more sliders in the pause menu)</td></tr><tr><td>Controller</td><td>L-stick move · R-stick camera · RT / LB sprint · A jump · X interact · Y view · Start pause · D-pad: R checkpoint, P photo, C cinematic, N mute · Back: minimap</td></tr>');
      const cc = $q('ctrl'); if (cc) cc.innerHTML = cc.innerHTML.replace('<b>C</b> Cinematic', '<b>V</b> View · <b>C</b> Cinematic').replace('<b>Esc</b> Pause', '<b>N</b> Mute · <b>Esc</b> Pause');
      const sk = document.querySelector('#intro .skip'); if (sk) sk.insertAdjacentHTML('afterend', '<div class="hint">Sound on · headphones recommended · <b>V</b> first / third person · controller supported</div>');
      document.addEventListener('mouseover', e => { const b = e.target.closest && e.target.closest('button'); if (b && b !== UI._h) { UI._h = b; AUDIO.sfx.hover(); } else if (!b) UI._h = null; }, true);
      document.addEventListener('click', e => { if (e.target.closest && e.target.closest('button')) AUDIO.sfx.click(); }, true);
    }
  };
  window.UI_UP = UI;

  /* =====================================================================
     hooks into existing game functions (all are global function declarations)
     ===================================================================== */
  const wrap = (name, fn) => { const o = window[name]; if (typeof o !== 'function') return; window[name] = function () { const r = o.apply(this, arguments); try { fn.apply(this, arguments); } catch (e) { console.warn(name, e); } return r; }; };
  wrap('setMode', m => { AUDIO.setScene(m, lastLv || 1); document.body.classList.toggle('gdd-on', m === 'gdd'); document.body.dataset.mode = m; });
  wrap('showPanel', i => { AUDIO.sfx.interact(); if (i.fx === 'sigil') AUDIO.sfx.sigil(); if (i.fx === 'flare') { AUDIO.sfx.flare(); PADX.rumble(0.5, 0.3, 500); } if (i.fx === 'end') AUDIO.sfx.sting(true); CAMX.impact(0.3); });
  { const o = window.closePanel; window.closePanel = function () { const was = panelOpen; const r = o.apply(this, arguments); if (was) AUDIO.sfx.close(); return r; }; window.closePanel.d = o.d; }
  wrap('toast', (t) => {
    t = String(t || '');
    if (/^Checkpoint/i.test(t)) AUDIO.sfx.checkpoint(); else if (/^Level 0/.test(t)) AUDIO.sfx.sting(false); else if (/^Level Complete/i.test(t)) AUDIO.sfx.sting(true);
    else if (/^Returned/i.test(t)) AUDIO.sfx.respawn(); else if (/^Captured/i.test(t)) AUDIO.sfx.shutter();
  });
  wrap('play', () => { AUDIO.unlock(); if (!UI._played) { UI._played = 1; AUDIO.sfx.start(); } });
  wrap('startJury', () => AUDIO.unlock()); wrap('startTour', () => AUDIO.unlock());

  // audio unlock on first user gesture (browser autoplay policy)
  const unlock = () => { if (AUDIO.unlock() && AUDIO.ctx && AUDIO.ctx.state === 'running') { AUDIO.setScene(mode === 'load' ? 'intro' : mode, lastLv || 1); ['pointerdown', 'keydown', 'touchend', 'click'].forEach(ev => removeEventListener(ev, unlock, true)); } };
  ['pointerdown', 'keydown', 'touchend', 'click'].forEach(ev => addEventListener(ev, unlock, true));
  document.addEventListener('visibilitychange', () => { const c = AUDIO.ctx; if (!c) return; if (document.hidden) c.suspend(); else c.resume(); });

  // keyboard
  addEventListener('keydown', e => {
    if (e.repeat) return; const c = e.code;
    if (c === 'KeyV' && mode === 'play' && !panelOpen) CAMX.toggle();
    else if (c === 'KeyN' && mode !== 'load') { AUDIO.unlock(); const m = AUDIO.toggleMute(); toast(m ? 'Sound muted' : 'Sound on'); }
    else if (c === 'BracketLeft' || c === 'BracketRight') { AUDIO.unlock(); const v = AUDIO.nudge(c === 'BracketLeft' ? -0.05 : 0.05); toast('Volume ' + Math.round(v * 100) + '%'); }
  });

  /* =====================================================================
     per-frame loop (audio state, gamepad, atmosphere, adaptive resolution)
     ===================================================================== */
  let lastT = performance.now(), booted = false, prevGr = true, minVy = 0, stepAcc = 0, side = 1, prevEx = false, prevLv = 0, ema = 16, drsLow = 0, drsHigh = 0, cool = 0;
  const fwd = V3(0, 0, 0);
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
    if (mode === 'load') return;
    if (!booted) { booted = true; POSTX.quality(QL); UI.build(); UI.camInd(false); if (navigator.getGamepads && [...navigator.getGamepads()].some(g => g)) UI.pad(true); }
    PADX.poll(dt); ATM.update(dt);
    if (!HERO) return;
    if (mode !== 'play' && mode !== 'pause') fadeHero(0);
    const playing = mode === 'play' && !panelOpen;
    // footsteps, jump, landing, exhaustion
    if (playing) {
      if (gr && spdMeas > 0.8) { stepAcc += spdMeas * dt; const run = spdMeas > 4.5; if (stepAcc >= (run ? 2.5 : 1.55)) { stepAcc = 0; side = -side; AUDIO.sfx.step(run, side); } } else if (!gr) stepAcc = 0.6;
      if (prevGr && !gr && P.vy > 1) AUDIO.sfx.jump();
      if (!gr) minVy = Math.min(minVy, P.vy);
      if (!prevGr && gr) { const p = clamp(-minVy / 15, 0.12, 1); AUDIO.sfx.land(p); if (p > 0.3) { CAMX.impact(p); PADX.rumble(p * 0.6, p * 0.3, 120); } minVy = 0; }
      prevGr = gr; if (exhausted && !prevEx) AUDIO.sfx.exhale(); prevEx = exhausted;
    }
    if (lastLv !== prevLv && lastLv > 0) { prevLv = lastLv; AUDIO.setLevel(lastLv); }
    // ambience: nearest brazier distance and stereo position
    if (AUDIO.ready) {
      const f = T[0], ref = (mode === 'play' || mode === 'pause') ? P : C.position; let fd, pan = 0;
      if (f) { fd = (f.x - ref.x) ** 2 + (f.z - ref.z) ** 2; C.getWorldDirection(fwd); const rx = -fwd.z, rz = fwd.x, rl = Math.hypot(rx, rz) || 1, dx = f.x - ref.x, dz = f.z - ref.z, dl2 = Math.hypot(dx, dz) || 1; pan = ((dx * rx + dz * rz) / rl) / dl2 * Math.min(1, dl2 / 5); }
      AUDIO.update({ fireD: fd, firePan: pan, y: mode === 'play' ? P.y : 0, sprint: !!k.shift && moving });
    }
    // adaptive resolution (only touches the post-processing render target)
    ema += (dt * 1000 - ema) * 0.05; cool -= dt;
    if ((mode === 'play' || mode === 'tour') && POSTX.st.active && !document.hidden && cool <= 0) {
      if (ema > 23) { drsLow++; drsHigh = 0; } else if (ema < 14.5) { drsHigh++; drsLow = 0; } else drsLow = drsHigh = 0;
      if (drsLow > 70 && POSTX.st.scale > 0.6) { POSTX.setScale(Math.max(0.6, POSTX.st.scale - 0.1)); drsLow = 0; cool = 2; }
      else if (drsHigh > 300 && POSTX.st.scale < 1) { POSTX.setScale(Math.min(1, POSTX.st.scale + 0.1)); drsHigh = 0; cool = 4; }
    }
  }
  requestAnimationFrame(tick);

  // debug / test surface (extends the original window.__dbg)
  const dbg0 = window.__dbg;
  window.__dbg = () => Object.assign(dbg0 ? dbg0() : {}, { cam: CAMX.want ? 'fpp' : 'tpp', camBlend: +CAMX.e.toFixed(2), camDist: +CAMX.cd.toFixed(2), post: POSTX.st.active, hdr: POSTX.st.hdr, scale: POSTX.st.scale, audio: { ready: AUDIO.ready, state: AUDIO.ctx && AUDIO.ctx.state, muted: AUDIO.muted, vol: AUDIO.vol, intensity: AUDIO.intensity }, pad: !!PADX.name });
})();
