// Level 5 — "The Big Tunnel". One wide, tall vertical shaft carved through the
// dirt: spawn on the floor at the bottom, then climb a zig-zag of stepping-stone
// platforms all the way up to the exit cave at the top.
const LEVEL5 = (() => {
  const platforms = [
    { x: 150, y: 6040, w: 900, h: 60 },   // 0  bottom floor (spawn)
  ];

  // Stepping stones from the spawn up to the cave: alternate left/right sides of
  // the wide shaft, ~130px apart (an easy, reliable climb). 45 stones total.
  for (let i = 0; i < 45; i++) {
    const y = 5920 - i * 130;
    const left = (i % 2 === 0);
    platforms.push({ x: left ? 200 : 540, y, w: 360, h: 18 });
  }
  // (indices: floor = 0, climb = 1..45, top stone = 45)

  // Side alcove ledge (index 46) — the old man + silver bat rest here.
  platforms.push({ x: 920, y: 2947, w: 540, h: 18 });   // 46

  // One big, wide, very tall vertical tunnel carved through the dirt,
  // plus a side alcove where the old man waits.
  const tunnels = [
    { x: 150, y: 120, w: 900, h: 6000 },
    { x: 900, y: 2840, w: 580, h: 240 },   // alcove off the right of the shaft
  ];

  // Exit cave at the very top, resting on the top stone (cave.y + cave.h == top).
  const cave = { x: 240, y: 90, w: 60, h: 110 };

  // Silver bat pickup + the old man standing next to it, in the alcove.
  const silverBat = { x: 1343, y: 2907, w: 30, h: 40 };
  const oldMan = { x: 1280, y: 2891, w: 32, h: 56, text: 'your quest is almost over.' };

  // A leopard that patrols back and forth along its platform.
  function makeLeopard(x, platRef, speed, range = 200) {
    const plat = platforms[platRef];
    const patrolLeft  = Math.max(plat.x, x - range);
    const patrolRight = Math.min(plat.x + plat.w, x + range);
    return { x, y: plat.y - 44, w: 44, h: 44, vx: speed * 2.4, dir: 1,
             alive: true, hp: 2, maxHp: 2, platRef, hitFlash: 0,
             type: 'leopard',
             patrolLeft, patrolRight,
             update(e, dt) {
               e.x += e.vx * e.dir * dt;
               if (e.x <= e.patrolLeft)        { e.x = e.patrolLeft;        e.dir =  1; }
               if (e.x + e.w >= e.patrolRight) { e.x = e.patrolRight - e.w; e.dir = -1; }
             } };
  }

  // A mosquito that drifts, then homes in on the player when close.
  function makeMosquito(x, y, speed = 2.4) {
    return {
      x, y, w: 30, h: 20,
      alive: true, hp: 2, maxHp: 2, hitFlash: 0,
      type: 'mosquito', speed,
      wingT: Math.random() * Math.PI * 2,
      alerted: false,
      update(e, dt) {
        e.wingT += dt * 0.5;
        const dx = (player.x + player.w / 2) - (e.x + e.w / 2);
        const dy = (player.y + player.h / 2) - (e.y + e.h / 2);
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 160) e.alerted = true;
        if (dist > 300) e.alerted = false;
        if (e.alerted && dist > 22) {
          e.x += (dx / dist) * e.speed * dt;
          e.y += (dy / dist) * e.speed * dt;
        } else {
          e.y += Math.sin(e.wingT * 0.25) * 0.4;
        }
      }
    };
  }

  function createEnemies() {
    return [
      // leopards patrolling the stepping stones (left stones ~x350, right ~x700)
      makeLeopard(350,  5, 1.8),
      makeLeopard(700, 10, 1.9),
      makeLeopard(350, 15, 1.8),
      makeLeopard(700, 20, 1.9),
      makeLeopard(350, 25, 2.0),
      makeLeopard(700, 30, 1.9),
      makeLeopard(350, 35, 2.0),
      makeLeopard(700, 40, 2.1),
      // raptors that chase along their platform
      makeChaseRaptor(700, 12, platforms, 1.6, 250),
      makeChaseRaptor(700, 28, platforms, 1.7, 250),
      makeChaseRaptor(700, 38, platforms, 1.6, 250),
      makeChaseRaptor(350, 45, platforms, 1.6, 200),   // guards the cave up top
      // mosquitoes drifting up the whole shaft
      makeMosquito(560, 5500, 2.4),
      makeMosquito(560, 5100, 2.5),
      makeMosquito(560, 4700, 2.5),
      makeMosquito(560, 4300, 2.6),
      makeMosquito(560, 3900, 2.6),
      makeMosquito(560, 3500, 2.6),
      makeMosquito(560, 3100, 2.6),
      makeMosquito(560, 2700, 2.7),
      makeMosquito(560, 2300, 2.7),
      makeMosquito(560, 1900, 2.7),
      makeMosquito(560, 1500, 2.7),
      makeMosquito(560, 1100, 2.6),
      makeMosquito(560,  700, 2.5),
      makeMosquito(560,  400, 2.5),
    ];
  }

  return {
    platforms,
    tunnels,
    cave,
    createEnemies,
    silverBat,
    oldMan,
    scroll: 'both',              // 2D camera: follow player up the shaft
    worldW: 1500,
    worldH: 6200,
    spawn: { x: 560, y: 5982 },  // on the bottom floor
  };
})();
