// Level 6 — "T-Rex Showdown". A single-screen boss arena (900×520, no scroll):
// fight the T-Rex from the opening cutscene. It spits fire, rains boulders in
// red-marked zones, and charges. Jump the platforms to dodge the charge; when
// it slams a cave wall it's stunned — get behind it and whack its tail. 30 HP.
// (Boss logic lives in engine.js, gated on currentLevelIdx === 5.)
const LEVEL6 = (() => {
  const platforms = [
    { x:   0, y: 460, w: 900, h: 60 },   // 0  arena floor
    // Dodge platforms — climb these to escape the ground-level charge lane.
    { x:  40, y: 330, w: 150, h: 16 },   // 1  left low
    { x:  90, y: 240, w: 120, h: 16 },   // 2  left high
    { x: 710, y: 330, w: 150, h: 16 },   // 3  right low
    { x: 690, y: 240, w: 120, h: 16 },   // 4  right high
    { x: 310, y: 285, w: 280, h: 16 },   // 5  center perch (wide)
  ];

  // Exit cave (right wall) — only usable once the T-Rex is defeated.
  const cave = { x: 820, y: 350, w: 60, h: 110 };

  function createEnemies() { return []; }

  return { platforms, cave, createEnemies, boss: 'trex' };
})();
