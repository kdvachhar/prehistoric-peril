// ── Level Editor ──────────────────────────────────────────────────────────────
// A geometry editor for the current level, opened from the debug menu.
// It draws crisply onto the display canvas (bypassing the chunky offscreen
// pipeline) and mutates currentLevel's arrays in place, so edits are live.
// Reads engine globals by name: canvas, dispCtx, W, H, camX, camY, sx, sy,
// currentLevel, currentLevelIdx, LEVELS, titleScreen, resetGame, audioCtx.
(function () {
  const MIN = 8;              // minimum rect size (world px)
  const HANDLE = 4;           // handle half-size (screen px)

  let active   = false;
  let layer    = 'platforms'; // 'platforms' | 'tunnels'
  let selected = null;        // selected rect (reference into an array or the cave)
  let selKind  = null;        // 'array' | 'cave' | 'spawn' | null
  let snap     = 20;
  let snapOn   = true;
  let zoom     = 1;           // editor view scale (1 = game scale; <1 = zoomed out)
  const ZMIN = 0.1, ZMAX = 3;

  let mode      = 'idle';     // 'idle'|'create'|'move'|'resize'|'pan'
  let dragStart = null;
  let orig      = null;
  let resizeHnd = null;
  let createRect = null;
  let enemyMarkers = [];
  let spaceHeld = false;
  let mouseWX = 0, mouseWY = 0;

  // ── Geometry helpers ─────────────────────────────────────────────────────────
  function snapv(v) { return snapOn ? Math.round(v / snap) * snap : Math.round(v); }
  function ptInRect(x, y, r) { return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

  // World → screen with zoom (editor-local; the global sx/sy have no scale).
  function ex(wx) { return (wx - camX) * zoom; }
  function ey(wy) { return (wy - camY) * zoom; }

  function activeArray() {
    if (layer === 'tunnels') {
      if (!currentLevel.tunnels) currentLevel.tunnels = [];
      return currentLevel.tunnels;
    }
    return currentLevel.platforms;
  }

  function spawnPt()   { return currentLevel.spawn || { x: 80, y: 380 }; }
  function spawnRect() { const s = spawnPt(); return { x: s.x, y: s.y, w: 38, h: 58 }; }

  function m2w(e) {
    const r  = canvas.getBoundingClientRect();
    const mx = (e.clientX - r.left) * (W / r.width);
    const my = (e.clientY - r.top)  * (H / r.height);
    return { sx: mx, sy: my, wx: camX + mx / zoom, wy: camY + my / zoom };
  }

  function pickAt(wx, wy) {
    const arr = activeArray();
    for (let i = arr.length - 1; i >= 0; i--) if (ptInRect(wx, wy, arr[i])) return arr[i];
    return null;
  }

  function handleAt(sxp, syp) {
    if (!selected) return null;
    const x = ex(selected.x), y = ey(selected.y), w = selected.w * zoom, h = selected.h * zoom;
    const pts = {
      nw: [x, y],       n: [x + w / 2, y],     ne: [x + w, y],
      w:  [x, y + h/2],                         e:  [x + w, y + h/2],
      sw: [x, y + h],   s: [x + w / 2, y + h], se: [x + w, y + h],
    };
    for (const k in pts) {
      if (Math.abs(sxp - pts[k][0]) <= HANDLE + 2 && Math.abs(syp - pts[k][1]) <= HANDLE + 2) return k;
    }
    return null;
  }

  function resizeRect(r, o, hnd, m) {
    let left = o.x, top = o.y, right = o.x + o.w, bottom = o.y + o.h;
    const wx = snapv(m.wx), wy = snapv(m.wy);
    if (hnd.includes('w')) left   = wx;
    if (hnd.includes('e')) right  = wx;
    if (hnd.includes('n')) top    = wy;
    if (hnd.includes('s')) bottom = wy;
    if (right - left < MIN)  { if (hnd.includes('w')) left = right - MIN; else right = left + MIN; }
    if (bottom - top < MIN)  { if (hnd.includes('n')) top = bottom - MIN; else bottom = top + MIN; }
    r.x = left; r.y = top; r.w = right - left; r.h = bottom - top;
  }

  function deleteSelected() {
    if (selKind === 'array' && selected) {
      const arr = activeArray();
      const i = arr.indexOf(selected);
      if (i >= 0) arr.splice(i, 1);
    }
    selected = null; selKind = null;
  }

  // ── Mouse interaction ────────────────────────────────────────────────────────
  function onDown(e) {
    if (!active) return;
    e.stopPropagation();
    const m = m2w(e);
    if (spaceHeld || e.button === 1) {
      mode = 'pan'; dragStart = { mx: m.sx, my: m.sy, cx: camX, cy: camY };
      e.preventDefault(); return;
    }
    if (e.button !== 0) return;

    const hnd = handleAt(m.sx, m.sy);
    if (hnd && selected) { mode = 'resize'; resizeHnd = hnd; orig = Object.assign({}, selected); dragStart = m; return; }

    if (ptInRect(m.wx, m.wy, spawnRect())) {
      selected = null; selKind = 'spawn'; mode = 'move';
      orig = spawnPt(); orig = { x: orig.x, y: orig.y }; dragStart = m; return;
    }
    if (ptInRect(m.wx, m.wy, currentLevel.cave)) {
      selected = currentLevel.cave; selKind = 'cave'; mode = 'move';
      orig = Object.assign({}, currentLevel.cave); dragStart = m; return;
    }
    const hit = pickAt(m.wx, m.wy);
    if (hit) { selected = hit; selKind = 'array'; mode = 'move'; orig = Object.assign({}, hit); dragStart = m; return; }

    // Empty space → rubber-band a new rect
    selected = null; selKind = null;
    const x0 = snapv(m.wx), y0 = snapv(m.wy);
    createRect = { x: x0, y: y0, w: 0, h: 0 };
    dragStart = { wx: x0, wy: y0 };
    mode = 'create';
  }

  function onMove(e) {
    if (!active) return;
    e.stopPropagation();
    const m = m2w(e);
    mouseWX = m.wx; mouseWY = m.wy;

    if (mode === 'pan') { camX = dragStart.cx - (m.sx - dragStart.mx) / zoom; camY = dragStart.cy - (m.sy - dragStart.my) / zoom; return; }
    if (mode === 'move') {
      const dx = m.wx - dragStart.wx, dy = m.wy - dragStart.wy;
      if (selKind === 'spawn') currentLevel.spawn = { x: snapv(orig.x + dx), y: snapv(orig.y + dy) };
      else if (selected) { selected.x = snapv(orig.x + dx); selected.y = snapv(orig.y + dy); }
      return;
    }
    if (mode === 'resize' && selected) { resizeRect(selected, orig, resizeHnd, m); return; }
    if (mode === 'create' && createRect) {
      const x1 = snapv(m.wx), y1 = snapv(m.wy);
      createRect.x = Math.min(dragStart.wx, x1); createRect.y = Math.min(dragStart.wy, y1);
      createRect.w = Math.abs(x1 - dragStart.wx); createRect.h = Math.abs(y1 - dragStart.wy);
    }
  }

  function onUp(e) {
    if (!active) return;
    e.stopPropagation();
    if (mode === 'create' && createRect) {
      if (createRect.w >= MIN && createRect.h >= MIN) {
        const arr = activeArray();
        const nr = { x: createRect.x, y: createRect.y, w: createRect.w, h: createRect.h };
        arr.push(nr); selected = nr; selKind = 'array';
      }
      createRect = null;
    }
    mode = 'idle';
    updatePanel();
  }

  // ── Keyboard ─────────────────────────────────────────────────────────────────
  function onKey(e) {
    if (!active) return;
    if (e.target && e.target.tagName === 'TEXTAREA') return;   // allow copy/select
    e.stopPropagation();
    if (e.key === ' ') spaceHeld = true;

    const nudge = e.shiftKey ? 1 : (snapOn ? snap : 1);
    let handled = true;
    switch (e.code) {
      case 'Escape':     closeEditor(); break;
      case 'Delete':
      case 'Backspace':  deleteSelected(); updatePanel(); break;
      case 'KeyG':       snapOn = !snapOn; updatePanel(); break;
      case 'KeyP':       layer = 'platforms'; selected = null; selKind = null; updatePanel(); break;
      case 'KeyT':       layer = 'tunnels';   selected = null; selKind = null; updatePanel(); break;
      case 'KeyW':       camY -= 30; break;
      case 'KeyS':       camY += 30; break;
      case 'KeyA':       camX -= 30; break;
      case 'KeyD':       camX += 30; break;
      case 'Minus':
      case 'NumpadSubtract': zoomAt(W / 2, H / 2, 1 / 1.2); break;
      case 'Equal':
      case 'NumpadAdd':      zoomAt(W / 2, H / 2, 1.2); break;
      case 'Digit0':
      case 'KeyF':       fitView(); break;
      case 'ArrowLeft':  moveSel(-nudge, 0); break;
      case 'ArrowRight': moveSel( nudge, 0); break;
      case 'ArrowUp':    moveSel(0, -nudge); break;
      case 'ArrowDown':  moveSel(0,  nudge); break;
      default: handled = false;
    }
    if (handled) e.preventDefault();
  }

  function moveSel(dx, dy) {
    if (selKind === 'spawn') { const s = spawnPt(); currentLevel.spawn = { x: s.x + dx, y: s.y + dy }; }
    else if (selected)       { selected.x += dx; selected.y += dy; }
    else                     { camX += dx; camY += dy; }
  }

  // ── Zoom ─────────────────────────────────────────────────────────────────────
  // Zoom by `factor` while keeping the world point under (screen sxp, syp) fixed.
  function zoomAt(sxp, syp, factor) {
    const wx = camX + sxp / zoom, wy = camY + syp / zoom;
    zoom = Math.max(ZMIN, Math.min(ZMAX, zoom * factor));
    camX = wx - sxp / zoom; camY = wy - syp / zoom;
    updatePanel();
  }

  function contentBounds() {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    const take = r => { a = Math.min(a, r.x); b = Math.min(b, r.y); c = Math.max(c, r.x + r.w); d = Math.max(d, r.y + r.h); };
    currentLevel.platforms.forEach(take);
    if (currentLevel.tunnels) currentLevel.tunnels.forEach(take);
    if (currentLevel.cave) take(currentLevel.cave);
    if (currentLevel.worldW && currentLevel.worldH) take({ x: 0, y: 0, w: currentLevel.worldW, h: currentLevel.worldH });
    if (!isFinite(a)) { a = 0; b = 0; c = W; d = H; }
    return { x: a, y: b, w: c - a, h: d - b };
  }

  // Fit the whole level in view.
  function fitView() {
    const bb = contentBounds(), pad = 40;
    zoom = Math.max(ZMIN, Math.min(ZMAX, Math.min(W / (bb.w + pad * 2), H / (bb.h + pad * 2))));
    camX = bb.x - (W / zoom - bb.w) / 2;
    camY = bb.y - (H / zoom - bb.h) / 2;
    updatePanel();
  }

  // ── Rendering (crisp, straight to the display canvas) ─────────────────────────
  function drawRect(r, fill, stroke) {
    const x = ex(r.x), y = ey(r.y), w = r.w * zoom, h = r.h * zoom;
    if (fill)   { dispCtx.fillStyle = fill; dispCtx.fillRect(x, y, w, h); }
    if (stroke) { dispCtx.strokeStyle = stroke; dispCtx.lineWidth = 1; dispCtx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
  }

  function drawHandles(r) {
    const x = ex(r.x), y = ey(r.y), w = r.w * zoom, h = r.h * zoom;
    const pts = [[x, y], [x + w/2, y], [x + w, y], [x + w, y + h/2],
                 [x + w, y + h], [x + w/2, y + h], [x, y + h], [x, y + h/2]];
    dispCtx.fillStyle = '#ffd75f'; dispCtx.strokeStyle = '#000'; dispCtx.lineWidth = 1;
    for (const p of pts) { dispCtx.fillRect(p[0] - HANDLE, p[1] - HANDLE, HANDLE * 2, HANDLE * 2);
                           dispCtx.strokeRect(p[0] - HANDLE + 0.5, p[1] - HANDLE + 0.5, HANDLE * 2 - 1, HANDLE * 2 - 1); }
  }

  function drawGrid() {
    let step = 100;
    while (step * zoom < 36) step *= 2;   // keep grid readable when zoomed out
    const right = camX + W / zoom, bottom = camY + H / zoom;
    dispCtx.lineWidth = 1;
    dispCtx.strokeStyle = 'rgba(255,255,255,0.05)';
    for (let wx = Math.floor(camX / step) * step; wx < right; wx += step) {
      const s = ex(wx); dispCtx.beginPath(); dispCtx.moveTo(s, 0); dispCtx.lineTo(s, H); dispCtx.stroke();
    }
    for (let wy = Math.floor(camY / step) * step; wy < bottom; wy += step) {
      const s = ey(wy); dispCtx.beginPath(); dispCtx.moveTo(0, s); dispCtx.lineTo(W, s); dispCtx.stroke();
    }
    // Origin axes
    dispCtx.strokeStyle = 'rgba(120,160,255,0.30)';
    dispCtx.beginPath(); dispCtx.moveTo(ex(0), 0); dispCtx.lineTo(ex(0), H); dispCtx.stroke();
    dispCtx.beginPath(); dispCtx.moveTo(0, ey(0)); dispCtx.lineTo(W, ey(0)); dispCtx.stroke();
  }

  function label(text, wx, wy, color) {
    dispCtx.font = '11px monospace'; dispCtx.fillStyle = color;
    dispCtx.fillText(text, ex(wx) + 3, ey(wy) + 12);
  }

  function editorFrame() {
    // Keyboard panning is handled per-keydown; nothing time-based needed here.
    dispCtx.setTransform(1, 0, 0, 1, 0, 0);
    dispCtx.fillStyle = '#0f1117';
    dispCtx.fillRect(0, 0, W, H);

    drawGrid();

    // World bounds
    if (currentLevel.worldW && currentLevel.worldH) {
      dispCtx.strokeStyle = 'rgba(137,180,250,0.5)'; dispCtx.lineWidth = 1;
      dispCtx.strokeRect(ex(0) + 0.5, ey(0) + 0.5, currentLevel.worldW * zoom, currentLevel.worldH * zoom);
    }

    // Tunnels (dark carved space)
    if (currentLevel.tunnels) {
      for (const t of currentLevel.tunnels) drawRect(t, 'rgba(20,30,45,0.85)', layer === 'tunnels' ? '#6b8cce' : 'rgba(107,140,206,0.4)');
    }
    // Platforms
    for (const p of currentLevel.platforms) drawRect(p, 'rgba(76,175,80,0.35)', layer === 'platforms' ? '#7bd88f' : 'rgba(123,216,143,0.4)');

    // Cave + spawn + enemies
    drawRect(currentLevel.cave, 'rgba(255,215,95,0.18)', '#ffd75f'); label('CAVE', currentLevel.cave.x, currentLevel.cave.y, '#ffd75f');
    const sr = spawnRect(); drawRect(sr, 'rgba(120,200,255,0.25)', '#78c8ff'); label('SPAWN', sr.x, sr.y, '#78c8ff');
    dispCtx.fillStyle = 'rgba(243,139,168,0.85)';
    for (const em of enemyMarkers) {
      dispCtx.beginPath(); dispCtx.arc(ex(em.x + em.w / 2), ey(em.y + em.h / 2), 6, 0, Math.PI * 2); dispCtx.fill();
    }

    // In-progress create
    if (createRect) drawRect(createRect, 'rgba(255,255,255,0.15)', '#ffffff');

    // Selection highlight + handles
    if (selected) { drawRect(selected, null, '#ffd75f'); drawHandles(selected); }
    else if (selKind === 'spawn') { drawRect(spawnRect(), null, '#ffd75f'); drawHandles(spawnRect()); }

    // HUD
    const dims = selected ? `x=${selected.x} y=${selected.y} w=${selected.w} h=${selected.h}`
               : selKind === 'spawn' ? `SPAWN x=${spawnPt().x} y=${spawnPt().y}` : '(none)';
    const info = [
      `LEVEL ${currentLevelIdx + 1}   layer: ${layer}   ${currentLevel.scroll === 'both' ? '[2D]' : '[horizontal]'}   zoom: ${zoom.toFixed(2)}×`,
      `snap: ${snapOn ? snap + 'px' : 'off'}   mouse: ${Math.round(mouseWX)}, ${Math.round(mouseWY)}`,
      `selected: ${dims}`,
    ];
    dispCtx.font = '12px monospace';
    dispCtx.fillStyle = 'rgba(0,0,0,0.6)'; dispCtx.fillRect(6, 6, 400, 58);
    dispCtx.fillStyle = '#cdd6f4';
    info.forEach((l, i) => dispCtx.fillText(l, 12, 24 + i * 16));
  }

  // ── HTML control panel ───────────────────────────────────────────────────────
  const panel = document.createElement('div');
  Object.assign(panel.style, {
    display: 'none', position: 'fixed', top: '12px', right: '12px', width: '240px',
    background: 'rgba(30,30,46,0.95)', color: '#cdd6f4', borderRadius: '10px',
    padding: '14px 16px', zIndex: '1001', fontFamily: 'system-ui, sans-serif',
    fontSize: '13px', boxShadow: '0 8px 40px rgba(0,0,0,0.7)',
  });
  panel.innerHTML = `
    <div style="font-size:15px;font-weight:600;color:#89b4fa;margin-bottom:10px;">Level Editor</div>
    <div style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#6c7086;margin-bottom:6px;">Layer</div>
    <div style="display:flex;gap:6px;margin-bottom:12px;">
      <button id="ed-plat" style="flex:1;"></button>
      <button id="ed-tun"  style="flex:1;"></button>
    </div>
    <div style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#6c7086;margin-bottom:6px;">Zoom</div>
    <div style="display:flex;gap:6px;margin-bottom:12px;">
      <button id="ed-zout" style="flex:1;" title="Zoom out (-)">−</button>
      <button id="ed-zin"  style="flex:1;" title="Zoom in (+)">+</button>
      <button id="ed-fit"  style="flex:2;" title="Fit level to view (F)">Fit</button>
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
      <button id="ed-snap"></button>
      <button id="ed-del">Delete</button>
      <button id="ed-enemies" title="Recompute enemy markers">Enemies</button>
    </div>
    <div style="display:flex;gap:6px;margin-bottom:12px;">
      <button id="ed-export" style="flex:1;">Export JS</button>
      <button id="ed-play"   style="flex:1;">Play ▶</button>
    </div>
    <button id="ed-close" style="width:100%;margin-bottom:10px;">Close editor (Esc)</button>
    <textarea id="ed-out" readonly style="display:none;width:100%;height:130px;resize:vertical;
      background:#11111b;color:#a6e3a1;border:1px solid #45475a;border-radius:6px;
      font-family:monospace;font-size:11px;padding:6px;margin-bottom:6px;"></textarea>
    <button id="ed-copy" style="display:none;width:100%;margin-bottom:10px;">Copy to clipboard</button>
    <div style="font-size:11px;color:#7f849c;line-height:1.5;">
      <b>Drag</b> empty = new rect · <b>drag</b> rect = move · <b>handles</b> = resize<br>
      <b>Space+drag</b> / <b>WASD</b> = pan · <b>wheel</b> = zoom · <b>−</b>/<b>+</b>/<b>F</b> zoom·fit<br>
      <b>arrows</b> nudge · <b>G</b> snap · <b>P</b>/<b>T</b> layer · <b>Del</b> remove · move SPAWN/CAVE
    </div>
  `;
  document.body.appendChild(panel);

  function styleBtns() {
    panel.querySelectorAll('button').forEach(b => Object.assign(b.style, {
      background: '#313244', color: '#cdd6f4', border: '1px solid #45475a',
      borderRadius: '6px', padding: '6px 10px', fontSize: '12px', cursor: 'pointer',
    }));
  }
  styleBtns();

  function updatePanel() {
    const plat = panel.querySelector('#ed-plat'), tun = panel.querySelector('#ed-tun');
    plat.textContent = 'Platforms'; tun.textContent = 'Tunnels';
    plat.style.background = layer === 'platforms' ? '#585b70' : '#313244';
    tun.style.background  = layer === 'tunnels'   ? '#585b70' : '#313244';
    panel.querySelector('#ed-snap').textContent = 'Snap: ' + (snapOn ? snap : 'off');
  }

  panel.querySelector('#ed-plat').onclick   = () => { layer = 'platforms'; selected = null; selKind = null; updatePanel(); };
  panel.querySelector('#ed-tun').onclick    = () => { layer = 'tunnels';   selected = null; selKind = null; updatePanel(); };
  panel.querySelector('#ed-zout').onclick   = () => zoomAt(W / 2, H / 2, 1 / 1.2);
  panel.querySelector('#ed-zin').onclick    = () => zoomAt(W / 2, H / 2, 1.2);
  panel.querySelector('#ed-fit').onclick    = fitView;
  panel.querySelector('#ed-snap').onclick   = () => { snapOn = !snapOn; updatePanel(); };
  panel.querySelector('#ed-del').onclick    = () => { deleteSelected(); updatePanel(); };
  panel.querySelector('#ed-enemies').onclick = refreshEnemies;
  panel.querySelector('#ed-close').onclick   = closeEditor;
  panel.querySelector('#ed-play').onclick    = closeEditor;
  panel.querySelector('#ed-export').onclick  = function () {
    const out = panel.querySelector('#ed-out'), copy = panel.querySelector('#ed-copy');
    out.value = exportJS(); out.style.display = 'block'; copy.style.display = 'block';
  };
  panel.querySelector('#ed-copy').onclick = function () {
    const out = panel.querySelector('#ed-out');
    out.select();
    if (navigator.clipboard) navigator.clipboard.writeText(out.value);
    else document.execCommand('copy');
  };

  // ── Enemy markers + export ────────────────────────────────────────────────────
  function refreshEnemies() {
    try { enemyMarkers = currentLevel.createEnemies().map(e => ({ x: e.x, y: e.y, w: e.w || 30, h: e.h || 30 })); }
    catch (_) { enemyMarkers = []; }
  }

  function exportJS() {
    const L = currentLevel, n = currentLevelIdx + 1;
    const rf = r => `{ x: ${Math.round(r.x)}, y: ${Math.round(r.y)}, w: ${Math.round(r.w)}, h: ${Math.round(r.h)} }`;
    const list = arr => arr.map(r => '    ' + rf(r) + ',').join('\n');
    let s = `const LEVEL${n} = (() => {\n`;
    s += `  const platforms = [\n${list(L.platforms)}\n  ];\n\n`;
    if (L.tunnels && L.tunnels.length) s += `  const tunnels = [\n${list(L.tunnels)}\n  ];\n\n`;
    s += `  const cave = ${rf(L.cave)};\n\n`;
    s += `  function createEnemies() {\n    return [\n      // TODO: add enemies (see other level files for makeChaseRaptor usage)\n    ];\n  }\n\n`;
    s += `  return {\n    platforms,\n`;
    if (L.tunnels && L.tunnels.length) s += `    tunnels,\n`;
    s += `    cave,\n    createEnemies,\n`;
    if (L.scroll) s += `    scroll: '${L.scroll}',\n`;
    if (L.worldW) s += `    worldW: ${Math.round(L.worldW)},\n`;
    if (L.worldH) s += `    worldH: ${Math.round(L.worldH)},\n`;
    if (L.spawn)  s += `    spawn: { x: ${Math.round(L.spawn.x)}, y: ${Math.round(L.spawn.y)} },\n`;
    s += `  };\n})();\n`;
    return s;
  }

  // ── Open / close ─────────────────────────────────────────────────────────────
  function openLevelEditor() {
    titleScreen = false;
    if (!currentLevel) { currentLevelIdx = 0; currentLevel = LEVELS[0]; }
    active = true; window.editorActive = true;
    layer = 'platforms'; selected = null; selKind = null; mode = 'idle'; zoom = 1;
    refreshEnemies();
    const s = spawnPt(); camX = s.x - W / 2; camY = s.y - H / 2;
    panel.style.display = 'block'; updatePanel();
    if (audioCtx) audioCtx.suspend();
  }

  function closeEditor() {
    active = false; window.editorActive = false;
    panel.style.display = 'none';
    if (audioCtx) audioCtx.resume();
    resetGame();   // re-enter the level with edits applied (respawns at spawn)
  }

  // ── Wire up ──────────────────────────────────────────────────────────────────
  canvas.addEventListener('mousedown', onDown, true);
  canvas.addEventListener('mousemove', onMove, true);
  window.addEventListener('mouseup', onUp, true);
  canvas.addEventListener('wheel', function (e) {
    if (!active) return; e.preventDefault(); e.stopPropagation();
    const m = m2w(e);   // scroll up = zoom in, down = zoom out, toward the cursor
    zoomAt(m.sx, m.sy, e.deltaY < 0 ? 1.1 : 1 / 1.1);
  }, { passive: false, capture: true });
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('keyup', function (e) { if (e.key === ' ') spaceHeld = false; }, true);

  window.editorActive = false;
  window.editorFrame  = editorFrame;
  window.openLevelEditor = openLevelEditor;
}());
