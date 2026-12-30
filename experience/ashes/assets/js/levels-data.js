/* Shared level data: used by the in-game HUD, the level-select menu and the GDD presentation.
   "status" always says what is actually built in this browser prototype. */
window.LEVELS = [
  {
    n: 1, id: 'fallen-gate', name: 'Fallen Gate', role: 'Start Area',
    img: 'assets/maps/level_1_fallen_gate.jpg',
    marker: { x: 18.9, y: 86.1 },           // % position on the world-map overview
    spawn: { x: -8, z: 0 }, zone: [-1e9, 70],
    short: 'The sworn threshold of a fallen kingdom: a ruined gothic gateway and a broken stone causeway above an abyss.',
    design: 'Ancient ruined entrance, broken gothic architecture, stone pathways, red banners, ember lighting and atmospheric fog.',
    role_long: 'Opening area and player introduction. Teaches movement, jumping and interaction in a safe, readable space.',
    landmarks: ['The Fallen Gate (twin towers and pointed arch)', 'Ruined causeway with braziers', 'Grand staircase up to the next area', 'The Ember Stone'],
    objectives: ['Pass beneath the Fallen Gate', 'Cross the ruined causeway', 'Activate the Ember Stone', 'Climb the grand staircase'],
    status: 'Playable', statusNote: 'Built procedurally in this prototype: gate, causeway, braziers, banners, ember stone, staircase.',
    palette: ['#07080d', '#8a8892', '#b3202a', '#ff9a45']
  },
  {
    n: 2, id: 'corrupted-forest', name: 'Corrupted Forest', role: 'Troop Area',
    img: 'assets/maps/level_2_corrupted_forest.jpg',
    marker: { x: 33.8, y: 46.4 },
    spawn: { x: 76, z: 0 }, zone: [70, 106],
    short: 'Crimson-leafed trees, dead twisted branches and gothic remains along an ember-lit ruined path.',
    design: 'Corrupted crimson trees, dead twisted branches, ancient ruined pathways, dark vegetation, gothic remains and ember-lit environmental details.',
    role_long: 'Enemy territory and exploration. Intended as the first area where the player meets troops.',
    landmarks: ['Twisted dead trees with crimson foliage', 'Ruined arches and gravestones', 'Cracked stone processional path', 'Braziers lining the route'],
    objectives: ['Awaken the sigil on the platform'],
    status: 'Blockout only', statusNote: 'In the playable build this zone is a circular sigil platform. The forest dressing and enemy troops from the concept map are planned, not built.',
    palette: ['#1a0c14', '#7a2434', '#b3202a', '#ff9a45']
  },
  {
    n: 3, id: 'broken-bridge', name: 'Broken Bridge', role: 'Floating Ruins',
    img: 'assets/maps/level_3_broken_bridge.jpg',
    marker: { x: 54.3, y: 71.7 },
    spawn: { x: 109, z: 0 }, zone: [106, 126],
    short: 'Floating stone platforms joined by broken rope bridges above a sea of fog, lit by red crystals.',
    design: 'Floating stone platforms, broken bridges, suspended gothic structures, waterfalls, red magical crystals, deep fog and vertical space.',
    role_long: 'Traversal and environmental challenge. Tests the jump and camera in open vertical space.',
    landmarks: ['Floating islands with ruined arches', 'Rope-and-plank bridges', 'Central ruined tower', 'Waterfalls and red crystal clusters'],
    objectives: ['Cross to the Elven Cathedral Courtyard'],
    status: 'Blockout only', statusNote: 'In the playable build this zone is a short stone span with arched supports over fog. Floating islands, waterfalls and crystals are planned.',
    palette: ['#10121c', '#5a4a7a', '#b3202a', '#ff9a45']
  },
  {
    n: 4, id: 'elven-cathedral', name: 'Elven Cathedral', role: 'Courtyard · Elite Troops',
    img: 'assets/maps/level_4_elven_cathedral.jpg',
    marker: { x: 48.6, y: 16.0 },
    spawn: { x: 130, z: 0 }, zone: [126, 170],
    short: 'A great gothic cathedral above a stone courtyard of monumental stairs, statues and ritual lighting.',
    design: 'Large gothic cathedral, monumental staircases, statues, red banners, ritual lighting and a stone courtyard.',
    role_long: 'Advanced encounter and story progression. Intended for elite troops.',
    landmarks: ['Cathedral facade with rose window', 'Four sentinel statues (The Weeping Guardian)', 'Grand central staircase', 'Banner-lined colonnades'],
    objectives: ['Reach the Cathedral Courtyard', 'Inspect the ancient statue'],
    status: 'Environment playable', statusNote: 'Cathedral facade, statues, banners and braziers are walkable. Elite-troop encounters are planned, not built.',
    palette: ['#0d0a12', '#6a5a70', '#b3202a', '#ff9a45']
  },
  {
    n: 5, id: 'eclipse-arena', name: 'Eclipse Arena', role: 'Boss Fight',
    img: 'assets/maps/level_5_eclipse_arena.jpg',
    marker: { x: 83.7, y: 38.0 },
    spawn: { x: 196, z: 0 }, zone: [170, 1e9],
    short: 'A circular ritual arena beneath a giant crimson eclipse, in front of a gothic castle structure.',
    design: 'Circular ritual arena, giant crimson eclipse, gothic castle structure, red magical energy, floating ruins and an atmospheric boss arena.',
    role_long: 'Final encounter and climax of the game.',
    landmarks: ['Circular ritual arena with glowing sigil', 'Giant crimson eclipse ring', 'Gothic castle and great door', 'Floating ruin fragments'],
    objectives: ['Reach the Eclipse Arena', 'Face the Eclipse Arena'],
    status: 'Arena playable', statusNote: 'The arena ring, sigil, pillars, braziers and eclipse sky are walkable. The boss and its mechanics are planned, not built.',
    palette: ['#07080d', '#8a2030', '#ff2a3a', '#e6dccb']
  }
];
window.levelOfX = function (x) {
  for (const L of window.LEVELS) if (x >= L.zone[0] && x < L.zone[1]) return L;
  return window.LEVELS[0];
};
