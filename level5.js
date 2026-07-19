// Level 5 — "The Deep Tunnels". A 2D platformer level (scroll: 'both') set in an
// underground mine: a network of horizontal corridors bored through solid rock,
// connected by vertical shafts. The player climbs from the bottom-left entrance
// up through the tunnels — zig-zagging left and right — to an exit near the top.
//
// `tunnels` are the carved-open corridor/shaft rects (drawn by drawTunnels());
// `platforms` are the one-way floors and the stepping stones inside each shaft.
const LEVEL5 = (() => {
  const platforms = [
    // ── Bottom corridor ──────────────────────────────────────────────────────
    { x:    0, y: 1440, w: 1300, h: 60 },   // 0  bedrock floor (spawn)

    // Shaft 1 (right end) — climb from bedrock up to the mid corridor
    { x: 1120, y: 1320, w: 130, h: 18 },    // 1
    { x: 1120, y: 1200, w: 130, h: 18 },    // 2
    { x: 1120, y: 1080, w: 130, h: 18 },    // 3

    // ── Mid corridor (walk left) ──────────────────────────────────────────────
    { x:  240, y: 1000, w: 1060, h: 20 },   // 4  mid floor

    // Shaft 2 (left end) — climb up to the upper corridor
    { x:  280, y:  900, w: 130, h: 18 },    // 5
    { x:  280, y:  780, w: 130, h: 18 },    // 6
    { x:  280, y:  660, w: 130, h: 18 },    // 7

    // ── Upper corridor (walk right) ───────────────────────────────────────────
    { x:  240, y:  600, w: 1400, h: 20 },   // 8  upper floor

    // Shaft 3 (right end) — climb up to the top corridor
    { x: 1470, y:  500, w: 130, h: 18 },    // 9
    { x: 1470, y:  380, w: 130, h: 18 },    // 10

    // ── Top corridor (walk right to the exit) ─────────────────────────────────
    { x: 1200, y:  300, w: 800, h: 20 },    // 11 top floor
  ];

  // Carved-open corridors and shafts (the walkable void through the rock).
  const tunnels = [
    { x:    0, y: 1240, w: 1320, h: 200 },  // bottom corridor
    { x: 1060, y:  820, w:  260, h: 420 },  // shaft 1 (bottom ↔ mid)
    { x:  220, y:  820, w: 1100, h: 180 },  // mid corridor
    { x:  220, y:  420, w:  260, h: 400 },  // shaft 2 (mid ↔ upper)
    { x:  220, y:  420, w: 1440, h: 180 },  // upper corridor
    { x: 1400, y:  120, w:  260, h: 300 },  // shaft 3 (upper ↔ top)
    { x: 1180, y:  120, w:  840, h: 180 },  // top corridor
  ];

  // Exit cave at the far end of the top corridor (cave.y + cave.h == floor top).
  const cave = { x: 1840, y: 190, w: 60, h: 110 };

  function createEnemies() {
    return [
      makeChaseRaptor( 400,  0, platforms, 1.7, 350),  // bottom corridor
      makeChaseRaptor( 900,  0, platforms, 2.0, 350),  // bottom corridor
      makeChaseRaptor( 700,  4, platforms, 1.8, 300),  // mid corridor
      makeChaseRaptor(1000,  8, platforms, 1.9, 350),  // upper corridor
      makeChaseRaptor(1500, 11, platforms, 1.6, 250),  // top corridor (exit guard)
    ];
  }

  return {
    platforms,
    tunnels,
    cave,
    createEnemies,
    scroll: 'both',            // 2D camera: follow player in X and Y
    worldW: 2000,              // world bounds (camera clamp + fall death)
    worldH: 1500,
    spawn: { x: 80, y: 1382 }, // bottom-left, on the bedrock floor
  };
})();
