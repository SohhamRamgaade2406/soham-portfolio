/* =====================================================================
   ASHES OF THE FALLEN OATH - interactive GDD / jury presentation (Mode B)
   Every claim is tagged IMPLEMENTED, PLANNED or PROPOSED so the deck never
   presents unbuilt features as finished.
   ===================================================================== */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const lv = n => window.LEVELS[n - 1];
  const tag = (t, x) => '<span class="tag ' + t + '">' + (t === 'done' ? 'Implemented' : t === 'plan' ? 'Planned' : 'Proposed') + (x ? ' · ' + x : '') + '</span>';
  const card = (h, body, cls) => '<div class="g-card ' + (cls || '') + '"><h4>' + h + '</h4>' + body + '</div>';
  const ul = a => '<ul>' + a.map(x => '<li>' + x + '</li>').join('') + '</ul>';
  const head = (k, h, sub) => '<div class="g-k">' + k + '</div><h2 class="g-h">' + h + '</h2>' + (sub ? '<p class="g-sub">' + sub + '</p>' : '');
  const IMG = (src, cap, alt) => '<figure class="g-img"><img src="' + src + '" alt="' + (alt || cap) + '" loading="lazy"><figcaption>' + cap + '</figcaption></figure>';

  // camera presets over the 3D prototype (pos A -> pos B, look A -> look B)
  const CAMS = {
    gate: [[-34, 12, 27], [34, 11, 23], [-4, 6, 0], [44, 2, 0]],
    l1: [[-34, 12, 27], [34, 11, 23], [-4, 6, 0], [44, 2, 0]],
    l2: [[66, 14, 24], [96, 12, 20], [88, 5, 0], [88, 6, 0]],
    l3: [[102, 10, 14], [122, 9, -12], [116, 3, 0], [116, 3, 0]],
    l4: [[132, 11, 14], [160, 13, 14], [150, 17, -30], [150, 14, -30]],
    l5: [[186, 14, 22], [200, 12, 26], [212, 6, 0], [214, 8, 0]],
    wide: [[-10, 40, 40], [110, 48, 38], [0, 0, 0], [110, 0, 0]],
    arena: [[186, 14, 22], [200, 12, 26], [212, 6, 0], [214, 8, 0]]
  };

  let demo = 'idle', wmSel = 1;

  const S = [];
  // 01 ------------------------------------------------------------------
  S.push({ sec: 'Title and Game Introduction', cam: 'gate', html: () => '<div class="g-slide g-title"><div class="g-k">Game Design Document · Jury Presentation</div><h1>Ashes of the<br>Fallen Oath</h1><p class="g-sub">A dark-fantasy, Soulslike action-RPG. This browser prototype shows the world, the playable hero and the five-level structure of the game.</p><div class="row"><button data-go="1">Begin presentation</button><button class="alt" data-play="1">Play the prototype</button></div><p class="g-sub" style="margin-top:28px;font-size:.95rem;opacity:.7">Original project, inspired by the atmosphere of dark-fantasy action RPGs. Not an official product of any other studio. Press <kbd>→</kbd> to advance, <kbd>F</kbd> for fullscreen.</p></div>' });
  // 02 ------------------------------------------------------------------
  S.push({ sec: 'Game Concept and Vision', cam: 'wide', html: () => '<div class="g-slide">' + head('02 · Concept', 'A fallen kingdom, one broken oath', 'The player climbs through the ruins of an Elven kingdom, from a shattered gateway to a ritual arena under a crimson eclipse. The game is about reading a hostile, beautiful world and surviving it.') +
    '<div class="g-grid g-3">' + card('Atmosphere first', '<p>Gothic ruins, fog, ember light and crimson magic carry the tone before any enemy appears.</p>' + tag('done', 'environment') ) + card('Deliberate traversal', '<p>Causeways, staircases, bridges and cathedral courtyards form one continuous climb toward the final arena.</p>' + tag('done', 'movement and jump')) + card('Escalating encounters', '<p>Troops, elite troops and a boss are designed per level to raise the stakes toward the climax.</p>' + tag('plan', 'enemies and boss')) + '</div><p class="wm-note">Design pillars are the team\'s vision statement ' + '(proposed).</p></div>' });
  // 03 ------------------------------------------------------------------
  S.push({ sec: 'Genre and Target Audience', cam: 'l1', html: () => '<div class="g-slide">' + head('03 · Genre & Audience', 'Dark Fantasy · Soulslike · Action RPG') +
    '<div class="g-grid g-3">' + card('Genre', ul(['Third-person action RPG', 'Soulslike structure: checkpoints, readable level design, a final boss', 'Dark fantasy setting'])) + card('Target audience ' + tag('prop'), ul(['Players of challenging third-person action RPGs', 'Fans of gothic, atmospheric worlds', 'Desktop players (Windows, macOS)'])) + card('Platform of this prototype ' + tag('done'), ul(['Desktop browser: Chrome, Edge, Safari', 'Keyboard, mouse and gamepad', 'No install: runs from a local page or static hosting'])) + '</div>' +
    '<p class="wm-note" style="margin-top:20px">Visual inspiration: the mood of Dark Souls and Elden Ring. No proprietary assets are used.</p></div>' });
  // 04 ------------------------------------------------------------------
  S.push({ sec: 'Story and Narrative', cam: 'l1', html: () => '<div class="g-slide">' + head('04 · Story', 'An oath no living hand remembers', 'The story so far exists as environmental storytelling in the prototype. These are the texts the player reads at the five interaction points.') +
    '<div class="g-grid g-2">' + card('The Fallen Gate ' + tag('done'), '<p>"Once the sworn threshold of the Elven kingdom, its arch now holds only ash and crimson cloth. Every banner bears the same sigil: an oath that no living hand remembers."</p>') +
    card('The Oath Sigil ' + tag('done'), '<p>"Beneath the dust, concentric rings of an eclipse. The sigil pulses faintly red, an oath carved to bind a guardian who never slept."</p>') +
    card('The Weeping Guardian ' + tag('done'), '<p>"Four sentinels of the Elven court, faces worn smooth. Their hands once held the lanterns that guided pilgrims."</p>') +
    card('The Eclipse Arena ' + tag('done'), '<p>"The final ring. Above it the sun is devoured by a red halo, and the great door waits. Whatever guards it has waited a thousand years for you."</p>') + '</div>' +
    '<p class="wm-note">The complete narrative, character backstories and ending are still to be written ' + '(planned).</p></div>' });
  // 05 ------------------------------------------------------------------
  S.push({ sec: 'Core Gameplay Loop', cam: 'l2', html: () => '<div class="g-slide">' + head('05 · Core loop', 'Explore. Interact. Advance.', 'The loop has two parts: the part that is playable today, and the encounter layer that completes it.') +
    '<div class="loop"><div><b>Explore</b><span>Move, sprint and jump through the ruins</span></div><div><b>Interact</b><span>Read lore, light the braziers, wake the sigil</span></div><div><b>Checkpoint</b><span>Reach a checkpoint, respawn there with R</span></div><div class="p"><b>Encounter</b><span>Fight troops and elites</span></div><div class="p"><b>Overcome</b><span>Defeat the boss in the Eclipse Arena</span></div></div>' +
    '<p style="margin-top:18px">' + tag('done', 'Explore · Interact · Checkpoint') + tag('plan', 'Encounter · Overcome') + '</p></div>' });
  // 06 ------------------------------------------------------------------
  S.push({ sec: 'Player Character', cam: 'hero', hero: 'orbit', html: () => '<div class="g-slide">' + head('06 · Player character', 'The wanderer', 'A custom hooded character, live in the engine on the right.') +
    '<div class="g-grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)"><div>' + card('Facts ' + tag('done'), ul(['Single skinned mesh, 65-bone humanoid skeleton', 'Mixamo-compatible bone naming, so standard animation clips apply', 'Surface colour projected from the character concept art', 'Loaded at runtime from FBX (assets/character/hero.fbx)'])) + '<div style="height:14px"></div>' + card('Still to do ' + tag('plan'), ul(['Final PBR texture set (base colour, normal, roughness)', 'Equipment variants', 'Weapon and combat animation set'])) + '</div><div></div></div></div>' });
  // 07 ------------------------------------------------------------------
  S.push({ sec: 'Character Animation', cam: 'hero', hero: 'side', html: () => '<div class="g-slide">' + head('07 · Animation', 'Four Mixamo clips, one state machine') +
    '<div class="g-grid" style="grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr)"><div>' +
    '<div class="sm"><span>Idle</span><em>⇄</em><span>Walk</span><em>⇄</em><span>Run</span><em>→</em><span>Jump start</span><em>→</em><span>Jump loop</span><em>→</em><span>Fall</span><em>→</em><span>Landing</span><em>→</em><span>Idle / Walk / Run</span></div>' +
    '<div class="demo">' + ['idle', 'walk', 'run', 'jump'].map(d => '<button class="alt' + (d === demo ? ' on' : '') + '" data-demo="' + d + '">' + d + '</button>').join('') + '</div><div class="stl" id="gstate"></div><p class="wm-note">Live in-place preview using the game\'s animation controller</p>' +
    card('How the clips were integrated ' + tag('done'), ul(['The supplied Idle, Walking, Running and Jump FBX files were retargeted offline onto this character\'s own skeleton (the clips were authored on a T-pose rig, the character stands in an A-pose; arm directions were corrected by 60°)', 'Root motion was removed so the game owns position, gravity and landing', 'Walk and run are foot-phase synchronised to movement speed to avoid foot sliding', 'The jump clip is split into start, loop, fall and landing segments'])) + '</div><div></div></div></div>' });
  // 08 ------------------------------------------------------------------
  S.push({ sec: 'Controls', cam: 'l1', html: () => '<div class="g-slide">' + head('08 · Controls', 'Keyboard, mouse and gamepad') + '<div class="g-grid g-2"><table class="ct"><tr><td><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></td><td>Move</td></tr><tr><td><kbd>Mouse</kbd></td><td>Camera</td></tr><tr><td><kbd>Shift</kbd></td><td>Sprint (stamina)</td></tr><tr><td><kbd>Space</kbd></td><td>Jump</td></tr><tr><td><kbd>E</kbd></td><td>Interact</td></tr><tr><td><kbd>V</kbd></td><td>First / third person</td></tr><tr><td><kbd>N</kbd></td><td>Mute · <kbd>[</kbd> <kbd>]</kbd> volume</td></tr><tr><td><kbd>Esc</kbd></td><td>Pause / Resume</td></tr></table>' +
    card('Also in the prototype ' + tag('done'), ul(['<kbd>R</kbd> return to checkpoint', '<kbd>M</kbd> minimap · <kbd>C</kbd> cinematic camera', '<kbd>P</kbd> photo mode, <kbd>K</kbd> capture', 'Camera collision against pillars, walls, steps and floors', 'Gamepad support (standard mapping)'])) + '</div></div>' });
  // 09 ------------------------------------------------------------------
  S.push({ sec: 'Level Progression', cam: 'wide', html: () => '<div class="g-slide">' + head('09 · Progression', 'Five levels, one climb', 'Click a level card to open its page.') + '<div class="prog">' + [1, 2, 3, 4, 5].map((n, i) => (i ? '<u></u>' : '') + '<i class="on"></i>').join('') + '</div>' +
    '<div id="lvcards2" style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-top:14px">' + window.LEVELS.map(L => '<button class="lvcard alt" data-go="' + (10 + L.n) + '"><img alt="" loading="lazy" src="' + L.img + '"><span class="n">Level 0' + L.n + '</span><b>' + L.name + '</b><small>' + L.role + '</small><i class="st ' + (L.status.toLowerCase().indexOf('playable') >= 0 ? 'ok' : 'bp') + '">' + L.status + '</i></button>').join('') + '</div></div>' });
  // 10 ------------------------------------------------------------------
  S.push({ sec: 'World Map', cam: 'wide', html: () => '<div class="g-slide">' + head('10 · World map', 'Enter the Fallen Gate') +
    '<div class="g-grid" style="grid-template-columns:minmax(0,1.7fr) minmax(0,1fr)"><div><div class="wm" id="wm"><img src="assets/maps/world_map_overview.jpg" alt="World map overview of all five levels"><span class="fix5" title="Corrected from 9 to 5">5</span>' +
    window.LEVELS.map(L => '<button class="mk' + (L.n === wmSel ? ' on' : '') + '" data-wm="' + L.n + '" data-n="' + L.n + '" style="left:' + L.marker.x + '%;top:' + L.marker.y + '%" aria-label="Level ' + L.n + '">' + L.n + '</button>').join('') + '</div>' +
    '<p class="wm-note">Original overview art, unmodified. The legend typo "Level 9" is overlaid with "5" in this viewer only.</p></div><div class="g-card lvpanel" id="wmp"></div></div></div>',
    after: () => { fillWM(); const w = $('wm'); const sz = () => w.style.setProperty('--mw', w.clientWidth + 'px'); sz(); window.addEventListener('resize', sz); } });
  // 11-15 ---------------------------------------------------------------
  [1, 2, 3, 4, 5].forEach(n => S.push({
    sec: 'Level 0' + n + ' · ' + lv(n).name, cam: 'l' + n, html: () => { const L = lv(n); return '<div class="g-slide">' + head('Level 0' + n + ' · ' + L.role, L.name, L.short) +
      '<div class="g-grid g-2">' + IMG(L.img, 'Level ' + n + ': ' + L.name + ' · design map') + '<div>' + card('Design', '<p>' + L.design + '</p>') + '<div style="height:12px"></div>' + card('Gameplay purpose', '<p>' + L.role_long + '</p>') + '<div style="height:12px"></div>' +
      '<div class="g-card"><h4>Landmarks</h4>' + ul(L.landmarks) + '</div></div></div>' +
      '<div class="g-grid g-2" style="margin-top:14px">' + card('Objectives in the prototype', ul(L.objectives)) + card('Build status ' + tag(L.status.toLowerCase().indexOf('playable') >= 0 ? 'done' : 'plan', L.status), '<p>' + L.statusNote + '</p><div class="lvpanel"><div class="acts"><button data-playlv="' + n + '">Play this area</button></div></div>') + '</div></div>'; }
  }));
  // 16 ------------------------------------------------------------------
  S.push({ sec: 'Environment Art Direction', cam: 'l4', html: () => '<div class="g-slide">' + head('16 · Art direction', 'Ruin, ember and crimson') +
    '<div class="pal"><i style="background:#07080d"><b>OBSIDIAN</b></i><i style="background:#2a2a30"><b>CHARCOAL</b></i><i style="background:#8a8892"><b>STONE</b></i><i style="background:#b3202a"><b>BLOOD CRIMSON</b></i><i style="background:#ff9a45"><b>EMBER</b></i><i style="background:#c4c2c8"><b style="color:#000;text-shadow:none">SILVER</b></i></div>' +
    '<div class="g-grid g-3">' + card('Architecture', ul(['Gothic arches, spires and buttresses', 'Broken bridges and ruined colonnades', 'Monumental staircases and statues'])) + card('Materials', ul(['Weathered stone and cracked flagstones', 'Cloth banners with a recurring sigil', 'Dark iron braziers'])) + card('Type & UI', ul(['Cinzel for titles', 'Barlow Condensed for UI', 'Minimal HUD, crimson accents'])) + '</div>' + IMG(lv(4).img, 'Level 4 concept map shows the intended look', 'Level 4 concept art') + '</div>' });
  // 17 ------------------------------------------------------------------
  S.push({ sec: 'Lighting and VFX', cam: 'l1', html: () => '<div class="g-slide">' + head('17 · Lighting & VFX', 'Light as a guide') + '<div class="g-grid g-2">' + card('In the prototype ' + tag('done'), ul(['Cool moonlight with soft shadows, plus a crimson rim light', 'Six dynamic point lights follow the nearest braziers', 'Animated flame sprites with flicker and a torch flare when the Ember Stone is used', 'Exponential fog, drifting fog banks and rising embers', 'Waving cloth banners', 'Glowing sigil rings and a crimson eclipse sky', 'ACES tone mapping, HDR bloom on flames, windows and the eclipse, eclipse light shafts, soft film grade', 'Quality setting: Low / Medium / High (resolution, shadows, lights, embers)'])) + card('Planned ' + tag('plan'), ul(['Falling ash and distant lightning with thunder', 'Crystal and waterfall effects for Level 3', 'Corrupted-tree foliage and leaf particles for Level 2', 'Boss-fight magic effects for Level 5'])) + '</div></div>' });
  // 18 ------------------------------------------------------------------
  S.push({ sec: 'Technical Implementation', cam: 'wide', html: () => '<div class="g-slide">' + head('18 · Technology', 'A portable browser build') + '<div class="g-grid g-3">' + card('Engine ' + tag('done'), ul(['Three.js r128 / WebGL', 'Procedurally built gothic environment and canvas-generated textures', 'Delta-time movement, gravity and ground detection'])) + card('Character ' + tag('done'), ul(['FBXLoader skinned mesh', 'AnimationMixer with a speed-driven blend and a jump state machine', 'Offline retargeting tool included in documentation/tools'])) + card('Delivery ' + tag('done'), ul(['Plain HTML, CSS, JavaScript: no build step', 'Relative paths only: works from a local server or static hosting', 'Windows and macOS launch scripts', 'WebGL check, loading progress and error messages'])) + '</div>' +
    '<p class="wm-note" style="margin-top:18px">This browser prototype is a separate, lightweight build from the full-fidelity production pipeline. The production version (Blender to Unreal Engine) is a planned continuation; none of it is shown here.</p></div>' });
  // 19 ------------------------------------------------------------------
  S.push({ sec: 'Current Prototype Features', cam: 'l1', html: () => '<div class="g-slide">' + head('19 · Status', 'What works today') + '<div class="g-grid g-2">' + card('Implemented ' + tag('done'), ul(['Third-person movement, sprint, jump, camera with collision', 'Mixamo idle / walk / run / jump with smooth transitions', 'Stamina bar (sprint drain, jump cost, regeneration)', '5 interaction points, 4 checkpoints, objective tracker, minimap', 'Pause menu, controls reference, level select, quality setting', 'One continuous environment spanning all five level areas', 'Photo mode and cinematic camera', 'Toggleable first / third person camera with smooth transition', 'Procedural dark-fantasy score, ambience and sound effects with volume and mute', 'HDR post-processing: bloom, light shafts, grading, adaptive resolution'])) + card('Planned ' + tag('plan'), ul(['Combat, health and enemy troops', 'Elite troops and the Eclipse boss', 'Corrupted Forest and floating-island art from the maps', 'Save system', 'Final character textures and equipment'])) + '</div></div>' });
  // 20 ------------------------------------------------------------------
  S.push({ sec: 'Future Development and Conclusion', cam: 'arena', html: () => '<div class="g-slide">' + head('20 · Next', 'From prototype to game') + '<div class="g-grid g-3">' + card('Next ' + tag('plan'), ul(['Combat core: light/heavy attack, dodge, lock-on', 'First enemy troop in Level 2', 'Health system and death/respawn loop'])) + card('Then ' + tag('plan'), ul(['Rebuild levels 2 and 3 from the concept maps', 'Elite troops in the cathedral courtyard', 'Boss design for the Eclipse Arena'])) + card('Summary', '<p>A playable, atmospheric foundation: a rigged hero with real animation, a five-area world matched to the design maps, and a clear path to a complete Soulslike.</p>') + '</div>' +
    '<div class="g-title"><div class="row"><button data-play="1">Play the prototype</button><button class="alt" data-go="0">Back to the start</button></div></div></div>' });

  function fillWM() {
    const L = lv(wmSel), p = $('wmp'); if (!p) return;
    p.innerHTML = '<div class="g-k">Level 0' + L.n + ' · ' + L.role + '</div><h3>' + L.name + '</h3><p style="color:#c9bfae;font-size:1.05rem">' + L.short + '</p><dl class="lvk"><dt>Design</dt><dd>' + L.design + '</dd><dt>Purpose</dt><dd>' + L.role_long + '</dd><dt>Status</dt><dd>' + L.status + '</dd></dl><div class="acts"><button data-go="' + (10 + L.n) + '">Level page</button><button class="alt" data-playlv="' + L.n + '">Play this area</button></div>';
    document.querySelectorAll('.wm .mk').forEach(b => b.classList.toggle('on', +b.dataset.wm === wmSel));
  }

  // ---- engine ---------------------------------------------------------
  let cur = 0, root = null, T = 0, JD = { y: 0, vy: 0, air: false, t: 0 };
  function build() {
    root = $('gdd');
    root.innerHTML = '<div class="g-top"><span class="brand">ASHES OF THE FALLEN OATH</span><span class="sec" id="gsec"></span><button class="alt" id="gfs">Fullscreen</button><button class="alt" id="gx">Exit</button></div><div class="g-stage" id="gstage"></div><div class="g-nav"><button id="gp">‹ Prev</button><div class="g-dots" id="gdots"></div><span class="g-count" id="gc"></span><button id="gn">Next ›</button></div>';
    $('gdots').innerHTML = S.map((s, i) => '<i data-go="' + i + '" title="' + (i + 1) + '. ' + s.sec + '"></i>').join('');
    $('gp').onclick = () => go(cur - 1); $('gn').onclick = () => go(cur + 1); $('gx').onclick = close; $('gfs').onclick = toggleFS;
    root.addEventListener('click', e => {
      const t = e.target.closest('[data-go],[data-play],[data-playlv],[data-demo],[data-wm]'); if (!t) return;
      if (t.dataset.go !== undefined) go(+t.dataset.go);
      else if (t.dataset.play !== undefined) { close(); window.play(); }
      else if (t.dataset.playlv) { const L = lv(+t.dataset.playlv); close(); window.teleportToLevel(L); }
      else if (t.dataset.demo) { demo = t.dataset.demo; JD = { y: 0, vy: 0, air: false, t: 1 }; document.querySelectorAll('.demo button').forEach(b => b.classList.toggle('on', b.dataset.demo === demo)); }
      else if (t.dataset.wm) { wmSel = +t.dataset.wm; fillWM(); }
    });
  }
  function go(i) {
    i = Math.max(0, Math.min(S.length - 1, i)); cur = i; T = 0;
    const s = S[i];
    $('gstage').innerHTML = s.html(); $('gstage').scrollTop = 0; if (s.after) s.after();
    $('gsec').textContent = s.sec; $('gc').textContent = (i + 1) + ' / ' + S.length;
    $('gp').disabled = i === 0; $('gn').disabled = i === S.length - 1;
    document.querySelectorAll('#gdots i').forEach((d, k) => d.classList.toggle('on', k === i));
    root.classList.toggle('full3d', !!s.hero);
    const show = !!s.hero; spr.visible = blob.visible = show;
    if (show) { fcur = 0.6; JD = { y: 0, vy: 0, air: false, t: 1 }; }
  }
  function open(i) {
    if (!root) build();
    window.setMode('gdd'); root.hidden = false; go(i || 0);
  }
  function close() {
    if (document.fullscreenElement || document.webkitFullscreenElement) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
    root.hidden = true; spr.visible = blob.visible = false; window.setMode('intro');
  }
  function toggleFS() {
    const d = document, el = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else { const f = el.requestFullscreen || el.webkitRequestFullscreen; if (f) { const p = f.call(el); if (p && p.catch) p.catch(() => {}); } }
  }
  addEventListener('keydown', e => {
    if (mode !== 'gdd' || !root || root.hidden) return;
    const c = e.code;
    if (c === 'ArrowRight' || c === 'PageDown' || c === 'Space' || c === 'Enter') { go(cur + 1); e.preventDefault(); }
    else if (c === 'ArrowLeft' || c === 'PageUp') { go(cur - 1); e.preventDefault(); }
    else if (c === 'Home') go(0); else if (c === 'End') go(S.length - 1);
    else if (c === 'KeyF') toggleFS();
    else if (c === 'Escape') { if (!document.fullscreenElement && !document.webkitFullscreenElement) close(); }
  });

  // per-frame: camera drift over the prototype world + hero demo
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  window.gddFrame = function (dt) {
    T += dt; const s = S[cur];
    if (s.hero) {
      const hp = V(-8, 1.05, 0);
      if (s.hero === 'orbit') {
        const a = T * 0.35 + 0.4, r = 4.4;
        C.position.set(-8 + Math.sin(a) * r, 1.5, Math.cos(a) * r);
        const f = hp.clone().sub(C.position).normalize(), right = new THREE.Vector3().crossVectors(f, V(0, 1, 0)).normalize();
        C.lookAt(hp.clone().sub(right.multiplyScalar(1.25)));
      } else {
        C.position.set(-8 + 6.2, 1.5, -0.2);
        C.lookAt(-8, 1.0, 1.6);
      }
      HERO.pivot.rotation.y = s.hero === 'orbit' ? T * 0.0 + 0.6 : 0;
      spr.position.set(-8, JD.y, 0); blob.position.set(-8, JD.y + 0.03, 0);
      let sp = 0;
      if (s.hero === 'side') {
        if (demo === 'walk') sp = HERO_WALK_SPEED; else if (demo === 'run') sp = HERO_RUN_SPEED; else if (demo === 'jump') {
          sp = HERO_WALK_SPEED; JD.t += dt;
          if (!JD.air && JD.t > 1.5) { JD.air = true; JD.vy = 7.5; JD.t = 0; }
          if (JD.air) { JD.vy -= 22 * dt; JD.y += JD.vy * dt; if (JD.y <= 0 && JD.vy < 0) { JD.y = 0; JD.air = false; JD.t = 0; } }
        }
      }
      HERO.update(dt, sp, JD.air, { vy: JD.vy });
      const gs = $('gstate'); if (gs && HERO.anim) gs.textContent = 'State: ' + HERO.anim.state;
      C.fov = 40; return;
    }
    const cp = CAMS[s.cam] || CAMS.wide, k = 0.5 - 0.5 * Math.cos((T / 24) * Math.PI);
    C.position.set(...lerp(cp[0], cp[1], k)); C.lookAt(V(...lerp(cp[2], cp[3], k)));
  };
  window.openGDD = open;
  window.GDD_SLIDES = S;

  // deep link: index.html#gdd or #gdd=7 opens the presentation once loaded
  if (/^#gdd/.test(location.hash)) {
    const n = +(location.hash.split('=')[1] || 1) - 1;
    const t = setInterval(() => { if (mode === 'intro') { clearInterval(t); open(n); } }, 200);
  }
})();
