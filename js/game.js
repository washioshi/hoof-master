'use strict';
/* HOOF MASTER — ゲーム本体（状態・入力・工程・採点・UI・シェア） */
(function (HM) {
  const $ = (id) => document.getElementById(id);
  const A = HM.audio, FX = HM.FX;
  const TAU = Math.PI * 2;
  const TOOLS = [
    { id: 'pick', name: L('ピック', "Pick"), task: 'clean', hint: L('溝の泥をドラッグで掻き出そう', "Drag to dig the mud out of the grooves") },
    { id: 'knife', name: L('ナイフ', "Knife"), task: 'sole', hint: L('白い古い層を削ぐ（V字の蛙は避ける）', "Shave the old white layer (avoid the V-shaped frog)") },
    { id: 'nipper', name: L('ニッパー', "Nippers"), task: 'wallTask', hint: L('外周を長押し→緑で離して切る', "Hold on the rim, release on green to cut") },
    { id: 'rasp', name: L('ラスプ', "Rasp"), task: 'rasp', hint: L('外周を往復して平らに', "Rub back and forth along the rim to level it") },
    { id: 'oil', name: L('オイル', "Oil"), task: 'oil', hint: L('塗って艶を出す', "Rub it in for a shine") },
    { id: 'water', name: L('水', "Water"), task: null, hint: L('熱い所を冷やす（すぐ再加熱）', "Cools hot spots (they reheat fast)") },
  ];
  // お手入れモードの道具（日常の清掃だけ。削る道具は使わない）
  const CARE_TOOLS = [
    { id: 'cpick', icon: 'pick', name: L('ピック', "Pick"), hint: L('溝を踵→つま先へなぞって掻き出す', "Trace the grooves from heel to toe") },
    { id: 'brush', icon: 'brush', name: L('ブラシ', "Brush"), hint: L('残った粉や膜をブラシで払う', "Brush away leftover dust and film") },
  ];
  const TASKS = [
    { key: 'clean', name: L('掃除', "Clean"), th: 0.85 },
    { key: 'sole', name: L('ソール', "Sole"), th: 0.8 },
    { key: 'wallTask', name: L('蹄壁', "Wall"), th: 0.85 },
    { key: 'rasp', name: L('ラスプ', "Rasp"), th: 0.8 },
    { key: 'oil', name: L('仕上げ', "Finish"), th: 0.85 },
  ];
  const UPG = {
    knife: { name: L('ナイフの切れ味', "Knife Sharpness"), desc: L('一度に削げる量が増え、面がより滑らかに', "Shave more per stroke for a smoother surface"), cost: [120, 320, 700] },
    rasp: { name: L('ラスプの目', "Rasp Grit"), desc: L('往復ごとの平らになる速さが上がる', "Levels faster with every stroke"), cost: [120, 320, 700] },
    nipper: { name: L('ニッパーの精度', "Nipper Precision"), desc: L('「ちょうど良い」タイミングの幅が広がる', "Widens the perfect timing window"), cost: [150, 380, 800] },
    barn: { name: L('馬房の拡張', "Expand the Stable"), desc: L('新しい客（ばんえい馬→ユニコーン→魔獣）が来る', "New customers arrive (draft horses, unicorns, then monsters)"), cost: [200, 600, 1400] },
  };
  const SAVE_KEY = 'hoofmaster.v1';
  const DEF_SAVE = { coins: 0, up: { knife: 0, rasp: 0, nipper: 0, barn: 0 }, zukan: {}, titles: [], combo: 0, bestCombo: 0, horses: 0, daily: '', best: 0 };

  const S = HM.state = {
    screen: 'title', save: null, horse: null, hoofIdx: 0, hoof: null, results: [],
    tool: 'pick', fit: 1, zoom: 1, view: { cx: 0, cy: 0, scale: 1, rot: 0, time: 0, sway: 0 },
    phase: 'none', t: 0, hearts: 3, pointers: new Map(), mode: 'none', stroke: null, nip: null,
    hover: null, pull: null, nextPull: 99, hurtCd: 0, warnCd: 0, redAcc: 0, hurts: 0, statsT: 0, stats: null,
    lobeWork: [0, 0, 0], quality: 0, fpsAcc: 0, fpsN: 0, firstStroke: false, sfxCd: {}, suggested: {}, sideView: false,
    flip: 0, before: null, startTime: 0,
  };

  // ---------- 保存 ----------
  function load() {
    try { S.save = Object.assign({}, DEF_SAVE, JSON.parse(Platform.store.get(SAVE_KEY) || '{}')); } catch (e) { S.save = Object.assign({}, DEF_SAVE); }
    S.save.up = Object.assign({}, DEF_SAVE.up, S.save.up || {});
  }
  function persist() { Platform.store.set(SAVE_KEY, JSON.stringify(S.save)); }
  function toolsCfg() {
    const u = S.save.up;
    return { knife: 1 + 0.18 * u.knife, rasp: 1 + 0.22 * u.rasp, nipLo: 0.70 - 0.035 * u.nipper, nipHi: 0.90 + 0.035 * u.nipper };
  }

  // ---------- キャンバス ----------
  let bg, under, glc, fx, bgc, underc, fxc, R, P, cssW = 0, cssH = 0, dpr = 1, leg = null;
  function setupCanvases() {
    bg = $('bg'); under = $('under'); glc = $('gl'); fx = $('fx');
    bgc = bg.getContext('2d'); underc = under.getContext('2d'); fxc = fx.getContext('2d');
    R = new HM.Renderer(glc);
    P = new FX.Particles();
    window.addEventListener('resize', resize);
    resize();
  }
  function resize() {
    S.underKey = null;
    cssW = window.innerWidth; cssH = window.innerHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const q = [1, 0.8, 0.62][S.quality];
    const bgKey = cssW + 'x' + cssH + '@' + dpr;
    for (const [cv, k] of [[bg, 1], [under, q], [fx, q]]) {
      if (cv === bg && S.bgKey === bgKey) continue; // 品質切替だけなら背景は描き直さない
      cv.width = Math.round(cssW * dpr * k); cv.height = Math.round(cssH * dpr * k);
      cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
    }
    R.resize(cssW, cssH, dpr * q);
    if (S.bgKey !== bgKey) { S.bgKey = bgKey; bgc.setTransform(dpr, 0, 0, dpr, 0, 0); FX.drawBarn(bgc, cssW, cssH); }
    layout();
  }
  function layout() {
    const top = 116, bottom = 124;
    const aw = cssW - 20, ah = cssH - top - bottom;
    const h = S.hoof, b = h && h.bbox;
    const bw = b ? (b.x1 - b.x0 + 1) * 1.08 : 320, bh = b ? (b.y1 - b.y0 + 1) * 1.05 : 384;
    S.fit = HM.clamp(Math.min(aw / bw, ah / bh), 0.4, 3.2);
    const bcx = b ? (b.x0 + b.x1) / 2 - h.W / 2 : 0, bcy = b ? (b.y0 + b.y1) / 2 - h.H / 2 : 0;
    S.home = { cx: cssW / 2 - bcx * S.fit, cy: top + ah / 2 - bcy * S.fit };
    if (S.zoom === 1 || !S.view.cx) { S.view.cx = S.home.cx; S.view.cy = S.home.cy; }
    S.view.scale = S.fit * S.zoom;
  }
  function resetView() { S.zoom = 1; S.view.rot = 0; S.view.cx = S.home.cx; S.view.cy = S.home.cy; S.view.scale = S.fit; }

  function toGrid(px, py) {
    const v = S.view, h = S.hoof;
    const dx = px - v.cx - (v.ox || 0), dy = py - v.cy - (v.oy || 0);
    const c = Math.cos(-v.rot), s = Math.sin(-v.rot);
    return { x: (dx * c - dy * s) / v.scale + h.W / 2, y: (dx * s + dy * c) / v.scale + h.H / 2 };
  }
  function toScreen(gx, gy) {
    const v = S.view, h = S.hoof;
    const x = (gx - h.W / 2) * v.scale, y = (gy - h.H / 2) * v.scale;
    const c = Math.cos(v.rot), s = Math.sin(v.rot);
    return { x: x * c - y * s + v.cx + (v.ox || 0), y: x * s + y * c + v.cy + (v.oy || 0) };
  }
  function viewForDraw() {
    const v = S.view;
    return { cx: v.cx + (v.ox || 0), cy: v.cy + (v.oy || 0), scale: v.scale, rot: v.rot + (v.orot || 0), time: v.time, sway: v.sway, zoom: v.scale / S.fit, hidden: S.sideView || S.phase === "inspectSide" };
  }

  // ---------- UI ----------
  function show(id, on) { const el = $(id); if (el) el.classList.toggle('hidden', !on); }
  function setScreen(name) {
    S.screen = name;
    Platform.gameplay(name === 'work'); // CrazyGames：作業中だけを「プレイ中」として通知
    ['title', 'result', 'shop', 'zukan', 'pause', 'inspect', 'hoofDone', 'confirm'].forEach(id => show(id, id === name));
    const work = name === 'work' || name === 'inspect' || name === 'hoofDone' || name === 'pause' || name === 'confirm';
    show('hud', work); show('toolbar', work && S.phase === 'work'); show('sideBtn', work && S.phase === 'work'); show('finishBtn', work && S.phase === 'work');
    if (name === 'title') renderTitle();
  }
  let toastT = 0;
  function toast(msg, kind, dur) {
    const el = $('toast'); el.textContent = msg; el.className = 'show ' + (kind || '');
    clearTimeout(toastT); toastT = setTimeout(() => { el.className = ''; }, dur || 1400);
  }
  function floatText(x, y, msg, col) {
    const app = $('app'), old = app.querySelectorAll('.float'); if (old.length >= 4) old[0].remove();
    const el = document.createElement('div'); el.className = 'float'; el.textContent = msg; el.style.left = x + 'px'; el.style.top = y + 'px';
    if (col) el.style.color = col;
    $('app').appendChild(el); setTimeout(() => el.remove(), 1100);
  }
  function vib(p) {
    if (!navigator.vibrate || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return; // iOS等の非対応端末・未操作時は何もしない
    try { navigator.vibrate(p); } catch (e) { /* 非対応 */ }
  }

  function curTools() { return S.care ? CARE_TOOLS : TOOLS; }
  function buildToolbar() {
    const tb = $('toolbar'); tb.innerHTML = '';
    tb.classList.toggle('care', !!S.care);
    curTools().forEach((t, k) => {
      const b = document.createElement('button'); b.className = 'tool'; b.id = 'tool-' + t.id; b.dataset.tool = t.id;
      b.appendChild(FX.toolIcon(t.icon || t.id, 44));
      const l = document.createElement('span'); l.textContent = t.name; b.appendChild(l);
      const kb = document.createElement('i'); kb.textContent = k + 1; b.appendChild(kb);
      b.addEventListener('click', () => selectTool(t.id));
      tb.appendChild(b);
    });
  }
  function refreshToolbar() {
    const sp = S.hoof ? S.hoof.sp : null;
    if (!$('tool-' + curTools()[0].id)) buildToolbar();
    curTools().forEach(t => {
      const b = $('tool-' + t.id);
      b.classList.toggle('hidden', t.id === 'water' && !(sp && sp.heat));
      b.classList.toggle('active', S.tool === t.id);
    });
  }
  function selectTool(id) {
    if (S.mode === 'tool') endTool();
    S.tool = id; refreshToolbar();
    const t = curTools().find(x => x.id === id);
    setHint(t.hint);
    $('suggest').classList.remove('show');
    A.play('pick', { vol: 0.25, rate: 2 });
  }
  let hintT = 0;
  function setHint(msg, dur) {
    const el = $('hint'); el.textContent = msg; el.classList.add('show');
    clearTimeout(hintT); hintT = setTimeout(() => el.classList.remove('show'), dur || 2600);
  }

  function renderHUD() {
    const h = S.horse;
    $('hName').textContent = h.name;
    $('hSpecies').textContent = h.species.name + (h.daily ? L('・デイリー', " · Daily") : '');
    $('hearts').innerHTML = S.care ? '' : '<span class="on">♥</span>'.repeat(Math.max(0, S.hearts)) + '<span class="off">♥</span>'.repeat(Math.max(0, 3 - S.hearts));
    if (S.care) $('hSpecies').textContent = h.species.name + L('・お手入れ', " · Cleaning");
    $('legs').innerHTML = h.hooves.map((hv, k) => `<span class="${k < S.hoofIdx ? 'done' : k === S.hoofIdx ? 'cur' : ''}">${hv.leg}</span>`).join('');
    const lob = $('lobes');
    lob.classList.toggle('hidden', !(S.hoof && S.hoof.sp.lobes));
  }
  function renderTasks() {
    if (S.care) { renderCareTasks(); return; }
    const st = S.stats; if (!st) return;
    $('tasks').innerHTML = TASKS.map(t => {
      const v = HM.clamp(st[t.key], 0, 1);
      return `<div class="task ${v >= t.th ? 'ok' : ''}"><b>${t.name}</b><i><u style="width:${(v * 100).toFixed(0)}%"></u></i></div>`;
    }).join('');
    if (S.hoof && S.hoof.sp.lobes) {
      $('lobes').innerHTML = L(['左', '中', '右'], ['L', 'M', 'R']).map((n, k) => {
        const a = HM.clamp(S.lobeWork[k] / 2.6, 0, 1);
        return `<div class="head ${a > 0.7 ? 'angry' : ''}"><span>${a > 0.7 ? '😠' : '🐶'}</span><i><u style="width:${a * 100}%"></u></i><b>${n}</b></div>`;
      }).join('');
    }
  }

  // ---------- 馬・蹄の開始 ----------
  function startHorse(opts) {
    opts = opts || {};
    const sv = S.save;
    let seed, spId;
    if (opts.daily) { seed = HM.hashStr('daily-' + HM.todayStr()); spId = HM.pickSpecies(HM.rng(seed), sv.up.barn, true); }
    else { seed = (opts.seed != null ? opts.seed : (Date.now() ^ (Math.random() * 1e9)) >>> 0); spId = opts.species || HM.pickSpecies(HM.rng(seed + 1), sv.up.barn, false); }
    S.care = false; S.clean = null;
    S.horse = HM.makeHorse(seed, spId, { daily: opts.daily });
    S.hoofIdx = 0; S.results = []; S.hearts = 3; S.hurts = 0;
    const z = sv.zukan[spId] || { seen: 0, best: 0 };
    z.seen++; sv.zukan[spId] = z; persist();
    if (A.ok) A.startMusic();
    startHoof();
  }

  function startHoof() {
    if (S.care) { startCareHoof(); return; }
    const spec = S.horse.hooves[S.hoofIdx];
    S.hoof = new HM.Hoof(spec, toolsCfg());
    R.setHoof(S.hoof);
    leg = FX.makeLeg(S.hoof, S.horse.coat);
    layout(); resetView();
    S.before = R.snapshot(400, 480, 0);
    S.t = 0; S.redAcc = 0; S.hoofHurts = 0; S.lobeWork = [0, 0, 0]; S.suggested = {}; S.firstStroke = S.hoofIdx > 0 || S.save.horses > 0;
    S.nextPull = pullInterval(); S.pull = null; S.view.ox = S.view.oy = S.view.orot = 0;
    $('timer').textContent = ''; // 時間は表示しない（のんびり遊べるように）
    S.stats = S.hoof.stats();
    S.tool = 'pick'; refreshToolbar();
    S.phase = 'inspectSide'; S.flip = 0; S.sideInfo0 = sideInfo();
    renderHUD(); renderTasks();
    showInspect();
  }
  function pullInterval() { const t = S.horse.temper; return (7 + Math.random() * 10) / (0.3 + t); }

  function showInspect() {
    const hv = S.hoof.spec, sp = S.hoof.sp, st = S.hoof.stats();
    const feats = [];
    const g = hv.growth;
    feats.push([L('伸び', "Growth"), g > 1.15 ? L('かなり長い', "Very long") : g > 0.9 ? L('伸びている', "Overgrown") : L('やや伸び', "Slightly long")]);
    if (hv.flare > 0.6 && !sp.stone) feats.push([L('張り出し', "Flare"), hv.flare > 1 ? L('大きい', "Large") : L('あり', "Some")]);
    if (hv.cracks) feats.push([L('ひび', "Cracks"), L(hv.cracks + '本', String(hv.cracks))]);
    if (hv.thrush) feats.push([L('蛙', "Frog"), L('腐り気味（黒い汚れ）', "Thrush (black gunk)")]);
    if (hv.bars > 0.5) feats.push([L('バー', "Bars"), L('伸びて被さる', "Overgrown, folding over")]);
    feats.push([L('気性', "Temper"), S.horse.temper > 0.7 ? L('落ち着きがない', "Restless") : S.horse.temper > 0.4 ? L('ふつう', "Normal") : L('おとなしい', "Calm")]);
    $('inspTitle').textContent = L(`${hv.leg}の蹄 ― ${S.horse.name}`, `${hv.leg} hoof: ${S.horse.name}`);
    $('inspSp').textContent = sp.name;
    $('inspFeat').innerHTML = feats.map(f => `<li><b>${f[0]}</b>${f[1]}</li>`).join('');
    $('inspDesc').textContent = sp.desc;
    $('inspGoal').textContent = L('点線＝今回の目標形。外周を点線まで落とし、白い古い層を剥がして、蛙は守る。', "Dotted line = target shape. Trim the rim down to it, peel off the old white layer, and protect the frog.");
    void st;
    setScreen('inspect');
  }
  function beginWork() {
    S.phase = 'flip'; S.flip = 0;
    setScreen('work');
    show('toolbar', false); show('sideBtn', false); show('finishBtn', false);
  }
  function enterWorkPhase() {
    S.phase = 'work';
    setScreen('work');
    refreshToolbar();
    S.startTime = performance.now();
    if (!S.firstStroke) $('tutor').classList.add('show');
    setHint(curTools()[0].hint, 3000);
    if (S.care) { S.careT0 = performance.now(); show('sideBtn', false); $('finishBtn').textContent = L('仕上がりを見る', "See the result"); $('finishBtn').classList.remove('pulse'); }
    else $('finishBtn').textContent = L('仕上げ完了', "Finish");
  }

  // ---------- 入力 ----------
  const TOUCH_OFF = 30;
  function contactOf(p) { return p.type === 'touch' ? { x: p.x, y: p.y - TOUCH_OFF } : { x: p.x, y: p.y }; }
  function nearHoof(g) {
    const h = S.hoof;
    if (h.lobeAt(g.x, g.y) >= 0) return true;
    return h.digits.some(d => Math.hypot(g.x - d.cx, g.y - d.cy) < d.sc * 1.25);
  }
  function setupInput() {
    const el = $('fx');
    el.addEventListener('pointerdown', onDown, { passive: false });
    el.addEventListener('pointermove', onMove, { passive: false });
    el.addEventListener('pointerup', onUp, { passive: false });
    el.addEventListener('pointercancel', onUp, { passive: false });
    el.addEventListener('lostpointercapture', (e) => { if (S.pointers.has(e.pointerId)) onUp(e); });
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('dblclick', (e) => { e.preventDefault(); if (S.phase !== 'work') return; if (S.care) toggleZoomAt(e.clientX, e.clientY); else resetView(); });
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(n => document.addEventListener(n, e => e.preventDefault(), { passive: false }));
    document.addEventListener('touchmove', e => { if (e.target.closest && e.target.closest('.scroll')) return; e.preventDefault(); }, { passive: false });
    document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
    window.addEventListener('keydown', (e) => {
      if (S.phase !== 'work' || S.screen !== 'work') return;
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= TOOLS.length) { const t = TOOLS[n - 1]; if (t.id !== 'water' || S.hoof.sp.heat) selectTool(t.id); }
      if (e.key === 'v') toggleSide();
      if (e.key === 'r') S.view.rot += 0.3;
      if (e.key === '0') resetView();
    });
  }
  function onDown(e) {
    e.preventDefault();
    if (S.care && S.phase === 'lift' && S.screen === 'work') { // 脚を持ち上げる：上へなぞる
      try { e.target.setPointerCapture(e.pointerId); } catch (er) { /* noop */ }
      S.liftDrag = { id: e.pointerId, y0: e.clientY, l0: S.lift, t0: performance.now(), moved: 0 };
      return;
    }
    if (S.screen !== 'work' || S.phase !== 'work' || S.sideView) return;
    // ダブルタップ：その場で拡大／戻す（細部確認視点）
    if (S.care && e.pointerType === 'touch') {
      const now = performance.now(), lt = S.lastTap;
      if (lt && now - lt.t < 300 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 30) { S.lastTap = null; toggleZoomAt(e.clientX, e.clientY); return; }
      S.lastTap = { t: now, x: e.clientX, y: e.clientY };
    }
    try { e.target.setPointerCapture(e.pointerId); } catch (er) { /* noop */ }
    S.lastPtrType = e.pointerType;
    S.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType, sx: e.clientX, sy: e.clientY });
    if (S.pointers.size >= 2) { if (S.mode === 'tool') endTool(true); startGesture(); return; }
    const p = S.pointers.get(e.pointerId);
    if (S.pull && S.pull.phase === 'pull') { S.mode = 'none'; return; }
    if (e.button === 2 || e.shiftKey) { startRotate(p); return; }
    const c = contactOf(p), g = toGrid(c.x, c.y);
    if (nearHoof(g)) beginTool(c, g, p);
    else startRotate(p);
  }
  function onMove(e) {
    e.preventDefault();
    if (S.liftDrag && S.liftDrag.id === e.pointerId) {
      const ld = S.liftDrag; ld.moved = Math.max(ld.moved, Math.abs(e.clientY - ld.y0));
      S.lift = HM.clamp(ld.l0 + (ld.y0 - e.clientY) / 190, 0, 1.15);
      if (S.lift >= 1) { S.liftDrag = null; liftDone(); }
      return;
    }
    const p = S.pointers.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') S.hover = { x: e.clientX, y: e.clientY }; return; }
    p.x = e.clientX; p.y = e.clientY;
    if (e.pointerType === 'mouse') S.hover = { x: e.clientX, y: e.clientY };
    if (S.mode === 'gesture') updateGesture();
    else if (S.mode === 'tool') moveTool(contactOf(p), p);
    else if (S.mode === 'rotate') { const a = Math.atan2(p.y - S.view.cy, p.x - S.view.cx); S.view.rot = S.rot0 + angD(a, S.ang0); }
  }
  function onUp(e) {
    if (S.liftDrag && S.liftDrag.id === e.pointerId) {
      const ld = S.liftDrag; S.liftDrag = null;
      // 上へ十分なぞった、またはタップ（ほぼ動かさずに離した）なら持ち上げる
      if (S.lift > 0.55 || (ld.moved < 8 && performance.now() - ld.t0 < 400)) liftDone();
      return;
    }
    const had = S.pointers.delete(e.pointerId);
    if (!had) return;
    if (S.mode === 'tool') endTool(false);
    if (S.mode === 'gesture' && S.pointers.size < 2) S.mode = 'hold';
    if (S.pointers.size === 0) S.mode = 'none';
  }
  function angD(a, b) { let d = a - b; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; }
  function startRotate(p) { S.mode = 'rotate'; S.ang0 = Math.atan2(p.y - S.view.cy, p.x - S.view.cx); S.rot0 = S.view.rot; }
  function startGesture() {
    const [a, b] = [...S.pointers.values()];
    S.mode = 'gesture';
    S.g0 = { d: Math.hypot(b.x - a.x, b.y - a.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, zoom: S.zoom, rot: S.view.rot };
    S.g0.grid = toGrid(S.g0.mx, S.g0.my);
  }
  function updateGesture() {
    const pts = [...S.pointers.values()]; if (pts.length < 2) return;
    const [a, b] = pts, g0 = S.g0;
    const d = Math.hypot(b.x - a.x, b.y - a.y), an = Math.atan2(b.y - a.y, b.x - a.x);
    S.zoom = HM.clamp(g0.zoom * d / g0.d, 0.7, 2.5);
    S.view.rot = g0.rot + angD(an, g0.a);
    S.view.scale = S.fit * S.zoom;
    anchor(g0.grid, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  function anchor(g, sx, sy) {
    const v = S.view, h = S.hoof;
    const x = (g.x - h.W / 2) * v.scale, y = (g.y - h.H / 2) * v.scale, c = Math.cos(v.rot), s = Math.sin(v.rot);
    v.cx = sx - (x * c - y * s); v.cy = sy - (x * s + y * c);
  }
  function onWheel(e) {
    e.preventDefault();
    if (S.phase !== 'work' || S.sideView) return;
    const g = toGrid(e.clientX, e.clientY);
    S.zoom = HM.clamp(S.zoom * Math.exp(-e.deltaY * 0.0015), 0.7, 2.5);
    S.view.scale = S.fit * S.zoom;
    anchor(g, e.clientX, e.clientY);
  }

  // ---------- 道具操作 ----------
  function beginTool(c, g, p) {
    S.mode = 'tool';
    if (!S.firstStroke) { S.firstStroke = true; $('tutor').classList.remove('show'); }
    const now = performance.now();
    S.stroke = { tool: S.tool, last: g, lastS: c, t: now, plane: null, dir: null, speed: 0, red: 0, flip: 0, moveT: now, straw: null, pack: 0 };
    if (S.care) { A.loopStart(S.tool === 'brush' ? 'brushL' : 'scrape'); applySeg(g, g, c, 0); return; }
    if (S.tool === 'nipper') { S.nip = { g, s: c, charge: 0 }; A.play('pick', { vol: 0.2, rate: 0.6 }); return; }
    const loop = { knife: 'knife', rasp: 'rasp', oil: 'oil', water: 'steam' }[S.tool];
    if (loop) A.loopStart(loop);
    applySeg(g, g, c, 0);
  }
  function moveTool(c) {
    const st = S.stroke; if (!st) return;
    const g = toGrid(c.x, c.y);
    if (st.tool === 'nipper') { S.nip.g = g; S.nip.s = c; return; }
    const now = performance.now();
    const dtm = Math.max(1, now - st.t);
    const dsx = c.x - st.lastS.x, dsy = c.y - st.lastS.y, dl = Math.hypot(dsx, dsy);
    const sp = dl / dtm * 1000;
    st.speed = st.speed * 0.6 + sp * 0.4;
    if (dl > 2) {
      st.moveT = now;
      const nd = [dsx / dl, dsy / dl];
      if (st.dir && nd[0] * st.dir[0] + nd[1] * st.dir[1] < -0.3) { // 往復の切り返し
        if (st.tool === 'rasp') { vib(6); A.play('pick', { vol: 0.35, rate: 1.6 + Math.random() * 0.3 }); }
        st.flip++;
      }
      st.dir = nd;
    }
    applySeg(st.last, g, c, dtm / 1000);
    st.last = g; st.lastS = c; st.t = now;
  }
  function endTool(cancel) {
    const st = S.stroke;
    if (st && st.tool === 'nipper' && S.nip && !cancel) doNip(S.nip);
    S.nip = null; S.stroke = null;
    A.stopAllLoops();
    if (S.mode === 'tool') S.mode = 'none';
  }

  function applySeg(a, b, c, dts) {
    S.statsDirty = true;
    if (S.care) { careApply(a, b, c, dts); return; }
    const tA = performance.now();
    const st = S.stroke, h = S.hoof;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.ceil(dist / (3 * HM.RES)));
    let removed = 0, dirt = 0;
    const agg = { newRed: 0, warn: 0, frog: 0, bounce: 0, sparks: 0, flareGone: 0, glow: 0, steam: 0, lobe: -1, cells: 0 };
    for (let k = 0; k < n; k++) {
      const x0 = a.x + (b.x - a.x) * k / n, y0 = a.y + (b.y - a.y) * k / n, x1 = a.x + (b.x - a.x) * (k + 1) / n, y1 = a.y + (b.y - a.y) * (k + 1) / n;
      let ev;
      if (st.tool === 'pick') ev = h.pick(x0, y0, x1, y1);
      else if (st.tool === 'knife') ev = h.knife(x0, y0, x1, y1, st);
      else if (st.tool === 'rasp') ev = h.rasp(x0, y0, x1, y1);
      else if (st.tool === 'oil') ev = h.oilAt(x0, y0, x1, y1);
      else if (st.tool === 'water') ev = h.water(x0, y0, x1, y1);
      else continue;
      removed += ev.removed; dirt += ev.dirt;
      for (const k2 of ['newRed', 'warn', 'frog', 'bounce', 'sparks', 'flareGone', 'glow', 'steam', 'cells']) agg[k2] += ev[k2] || 0;
      if (ev.lobe >= 0) agg.lobe = ev.lobe;
    }
    handleEvents(agg, st.tool, c, removed, dirt, dts, dist);
    if (HM.perf) HM.perf.apply = (HM.perf.apply || 0) + performance.now() - tA;
  }

  function handleEvents(ev, tool, c, removed, dirt, dts, dist) {
    const st = S.stroke, h = S.hoof, sp = h.sp;
    const speed = st ? st.speed : 0;
    const vx = st && st.dir ? st.dir[0] * speed : 0, vy = st && st.dir ? st.dir[1] * speed : 0;
    const lowQ = S.quality > 0 ? 0.5 : 1;
    // 音
    const sv = HM.clamp(speed / 700, 0, 1);
    if (tool === 'knife') A.loopSet('knife', removed > 0.002 ? 0.2 + sv * 0.5 : 0.06 * sv, 0.75 + HM.clamp(speed / 1600, 0, 0.7));
    if (tool === 'rasp') A.loopSet('rasp', removed > 0.0005 || ev.flareGone ? 0.22 + sv * 0.5 : 0.08 * sv, 0.8 + HM.clamp(speed / 1400, 0, 0.6));
    if (tool === 'oil') A.loopSet('oil', 0.2 + sv * 0.4, 0.9 + sv * 0.3);
    if (tool === 'water') A.loopSet('steam', ev.steam > 0.01 ? 0.35 + sv * 0.35 : 0.08, 1);
    // 粒子
    if (tool === 'pick' && dirt > 0.002) {
      P.emit('clod', c.x, c.y, Math.min(6, 1 + dirt * 30) * lowQ | 0, { vx, spread: 10 });
      if (cool('pick', 70)) A.play('pick', { vol: HM.clamp(0.3 + dirt * 6, 0.3, 1), rate: 0.85 + Math.random() * 0.3 });
      if (cool('vpick', 120)) vib(5);
    }
    if (tool === 'knife') {
      if (removed > 0.01) P.emit('shaving', c.x, c.y, Math.min(3, removed * 20) * lowQ + (Math.random() < 0.5 ? 1 : 0) | 0, { vx, vy, col: sp.glow ? [250, 240, 255] : sp.heat ? [150, 60, 40] : sp.slime ? [140, 225, 160] : [228, 216, 184] });
      if (removed > 0.005) P.emit('dust', c.x, c.y, 1, {});
      if (removed > 0.02 && cool('vknife', 90)) vib(4);
    }
    if (tool === 'rasp' && (removed > 0.0005 || ev.flareGone)) {
      P.emit('dust', c.x + (Math.random() - 0.5) * 30, c.y + (Math.random() - 0.5) * 30, Math.min(8, 2 + removed * 150) * lowQ | 0, { vx, spread: 20, col: sp.heat ? [200, 120, 90] : sp.stone ? [190, 186, 178] : undefined });
    }
    if (tool === 'oil' && Math.random() < 0.15) P.emit('ring', c.x, c.y, 1, { size: 12, col: [255, 220, 150] });
    if (tool === 'water' && ev.steam > 0.01) { P.emit('steam', c.x, c.y, 2 * lowQ | 0 || 1, { spread: 30 }); }
    if (ev.sparks > 0) { P.emit('spark', c.x, c.y, Math.min(6, ev.sparks) * lowQ | 0 || 1, {}); if (cool('clang', 260)) { A.play('clang', { vol: 0.5, rate: 0.9 + Math.random() * 0.3 }); vib(10); } }
    if (ev.bounce > 0 && sp.heat && cool('hotHint', 2500)) setHint(L('熱で硬化している！「水」で冷やしてから', "Heat-hardened! Cool it with Water first"), 2200);
    if (sp.stone && tool !== 'pick' && tool !== 'oil' && ev.sparks && cool('stoneHint', 3000)) setHint(L('岩は刃物が通らない。割れ線の上でニッパーを噛め', "Blades cannot cut rock. Bite a crack line with the nippers"), 2400);
    if (ev.glow > 0) { P.emit('glitter', c.x, c.y, Math.min(4, 1 + ev.glow / 40) * lowQ | 0 || 1, {}); if (cool('sparkle', 400)) A.play('sparkle', { vol: 0.35, rate: 0.9 + Math.random() * 0.3 }); }
    if (sp.slime && removed > 0.004 && Math.random() < 0.3) P.emit('goo', c.x, c.y, 1, {});
    // ケルベロス
    if (sp.lobes && ev.lobe >= 0 && ev.cells > 0) { // 触れている時間で怒る
      S.lobeWork[ev.lobe] += Math.max(dts, 0.016);
      if (S.lobeWork[ev.lobe] > 2.6) {
        S.lobeWork[ev.lobe] = 1;
        A.play('growl', { vol: 0.9, rate: 0.9 + ev.lobe * 0.1 });
        toast(L(['左', '真ん中', '右'], ['Left', 'Middle', 'Right'])[ev.lobe] + L('の頭が唸った！別の指へ', " head growled! Switch toes"), 'warn');
        legPull(true);
      }
    }
    // 危険
    if (ev.frog > 0) hurt(sp.lobes ? L('肉球…じゃなく蛙を傷つけた！', "You hurt the paw... er, the frog!") : L('蛙を傷つけた！', "You hurt the frog!"), c);
    S.redAcc += ev.newRed;
    if (S.redAcc > 60) { S.redAcc = 0; hurt(L('削りすぎ！敏感層が出た', "Too deep! You hit the sensitive layer"), c); }
    else if (ev.warn > 2 && S.warnCd <= 0) {
      S.warnCd = 1.4; A.play('warn', { vol: 0.5 }); vib(15);
      floatText(c.x, c.y - 30, L('あと少しで敏感層', "Almost at the sensitive layer"), '#ffb3a0');
    }
    void dist;
  }
  function cool(key, ms) { const now = performance.now(); if ((S.sfxCd[key] || 0) > now) return false; S.sfxCd[key] = now + ms; return true; }

  function doNip(n) {
    const h = S.hoof, sp = h.sp;
    const ev = h.nip(n.g.x, n.g.y, n.charge); S.statsDirty = true;
    const c = n.s;
    if (ev.cancel) return;
    if (ev.plate) {
      const sc = toScreen(ev.cx, ev.cy);
      A.play('nip', { vol: 0.8, rate: 0.7 }); A.play('crumble', { vol: 1 });
      P.emit('rock', sc.x, sc.y, 14, {}); P.emit('dust', sc.x, sc.y, 20, { spread: 40, col: [190, 186, 178] });
      vib([30, 30, 60]); floatText(c.x, c.y - 40, L('岩板が剥がれた！', "A rock slab popped off!"), '#ffe08a');
      return;
    }
    if (ev.bounce && !ev.cells) {
      A.play('clang', { vol: 0.8 }); P.emit('spark', c.x, c.y, 10, {}); vib(20);
      floatText(c.x, c.y - 40, sp.stone ? L('カキン！割れ線じゃない', "Clang! Not a crack line") : L('熱で弾かれた！', "Deflected by the heat!"), '#ffb070');
      return;
    }
    if (ev.cells === 0 && ev.flareGone === 0) {
      if (ev.soleTouch) floatText(c.x, c.y - 40, L('ニッパーは外周（蹄壁）用', "Nippers are for the rim (wall)"), '#ddd');
      if (ev.frog) hurt(L('蛙を挟んだ！', "You pinched the frog!"), c);
      return;
    }
    A.play('nip', { vol: 1, rate: 0.92 + Math.random() * 0.16 });
    vib(ev.zone === 'good' ? 25 : 15);
    const pal = h.colOld, i = (Math.floor(n.g.y) * h.W + Math.floor(n.g.x)) * 3;
    const col = [pal[i] || 70, pal[i + 1] || 66, pal[i + 2] || 66];
    P.emit('chip', c.x, c.y, 3 + (ev.flareGone > 30 ? 3 : 0) + (ev.crumble ? 4 : 0), { col, col2: sp.glow ? [250, 245, 255] : [214, 204, 178] });
    P.emit('dust', c.x, c.y, 5, { spread: 16 });
    const msg = ev.zone === 'good' ? L('ジャスト！', "Perfect!") : ev.zone === 'early' ? L('浅い', "Shallow") : L('深い！', "Too deep!");
    floatText(c.x, c.y - 44, msg, ev.zone === 'good' ? '#9ff59a' : ev.zone === 'early' ? '#ffe08a' : '#ff9b8a');
    if (ev.zone === 'good') P.emit('ring', c.x, c.y, 1, { size: 26, col: [160, 255, 160] });
    if (ev.crumble) toast(L('薄い蹄壁が欠けた…', "The thin wall chipped..."), 'warn');
    if (sp.hard > 1.5 && ev.cells && !ev.removed && cool('draftHint', 4000)) setHint(L('硬い！同じ所をもう一度噛む', "Tough! Bite the same spot again"), 2000);
    if (ev.frog) hurt(L('蛙を挟んだ！', "You pinched the frog!"), c);
    S.redAcc += ev.newRed;
    if (S.redAcc > 60) { S.redAcc = 0; hurt(L('深すぎ！白線を越えた', "Too deep! Past the white line"), c); }
    else if (ev.warn > 2) { A.play('warn', { vol: 0.5 }); }
  }

  function hurt(msg, c) {
    if (S.hurtCd > 0) return;
    S.hurtCd = 1.6;
    S.hearts--; S.hurts++; S.hoofHurts++;
    A.play('snort', { vol: 1, rate: 1.1 }); A.play('warn', { vol: 0.7, rate: 0.8 });
    vib([60, 40, 60]);
    toast(msg, 'bad');
    if (c) floatText(c.x, c.y - 50, L('痛っ！', "Ouch!"), '#ff7a6a');
    $('app').classList.add('hurtflash'); setTimeout(() => $('app').classList.remove('hurtflash'), 300);
    renderHUD();
    legPull(true);
    if (S.hearts <= 0) { setTimeout(() => finishHoof(true), 900); }
  }

  function legPull(now) {
    if (S.pull) return;
    S.pull = { phase: now ? 'pull' : 'warn', t: 0 };
    if (!now) setHint(L('ブルッ…（足を引きそう）', "Snort... (about to pull away)"), 900);
  }

  // ---------- ビュー切替 ----------
  function toggleSide() {
    S.sideView = !S.sideView;
    $('sideBtn').textContent = S.sideView ? L('底面', "Bottom") : L('側面', "Side");
    if (S.sideView) { endTool(true); S.sideInfo = sideInfo(); }
  }
  function sideInfo() {
    const h = S.hoof, sp = h.sp;
    let toe = 0, tn = 0, heel = 0, hn = 0, oil = 0, on = 0;
    for (let i = 0; i < h.N; i++) {
      if (h.reg[i] !== HM.R.WALL || h.cov[i] <= 0 || h.flare[i]) continue;
      const y = (i / h.W) | 0, d = h.digits[h.lobe[i]];
      const e = h.ex[i] - h.deep[i];
      if (y > d.cy) { toe += e; tn++; } else { heel += e; hn++; }
      oil += h.oil[i]; on++;
    }
    const st = h.stats();
    const pal = { black: [60, 60, 66], brown: [110, 84, 60], white: [210, 200, 178], striped: [90, 88, 92], pearl: [236, 232, 244], cerb: [52, 44, 58], dragon: [110, 32, 26], stone: [128, 124, 116], slime: [70, 175, 100] }[h.spec.color] || [60, 60, 66];
    return { wallCol: pal, ringK: h.spec.rings, toeEx: tn ? Math.max(0, toe / tn) : 0, heelEx: hn ? Math.max(0, heel / hn) : 0, flare: 1 - st.flare, oil: on ? oil / on : 0, coat: S.horse.coat, crack: h.spec.cracks, pearl: !!sp.irid, trimmed: st.wall > 0.85, seed: h.spec.seed, size: h.spec.size };
  }

  // ---------- 完了・採点 ----------
  const PART_LABEL = window.LANG === 'ja' ? {} : { '掃除': 'Clean', 'ソール': 'Sole', '蹄壁の長さ': 'Wall length', '形（張り出し）': 'Shape (flare)', '平ら・バランス': 'Level & balance', '艶': 'Shine', '安全': 'Safety' };
  function scoreOf(st, hurts) {
    const sp = S.hoof.sp;
    let level = st.level;
    if (st.balance != null) level = level * 0.4 + st.balance * 0.6;
    const safety = Math.max(0, 15 - hurts * 5 - st.red * 0.01);
    const shapePen = Math.min(8, st.crumble * 0.04);
    const parts = {
      '掃除': st.clean * 14, 'ソール': st.sole * 18, '蹄壁の長さ': st.wall * 22, '形（張り出し）': st.flare * 12 - shapePen,
      '平ら・バランス': level * 12, '艶': st.oil * 7, '安全': safety,
    };
    let total = 0; for (const k in parts) { parts[k] = Math.max(0, parts[k]); total += parts[k]; }
    void sp;
    return { total: Math.round(HM.clamp(total, 0, 100)), parts };
  }
  function rankOf(s) { return s >= 90 ? 'S' : s >= 80 ? 'A' : s >= 65 ? 'B' : s >= 45 ? 'C' : 'D'; }

  function finishHoof(failed) {
    if (S.phase !== 'work') return;
    endTool(true);
    S.phase = 'done';
    S.sideView = false; $('sideBtn').textContent = L('側面', "Side");
    const st = S.hoof.stats();
    const sc = scoreOf(st, S.hoofHurts);
    const time = (performance.now() - S.startTime) / 1000;
    resetView();
    S.hoof.flush(); R.upload({ x0: 0, y0: 0, x1: S.hoof.W - 1, y1: S.hoof.H - 1 });
    const after = R.snapshot(400, 480, S.view.time);
    const rank = failed ? 'D' : rankOf(sc.total);
    const sv = S.save;
    const perfect = !failed && sc.total >= 80 && S.hoofHurts === 0;
    sv.combo = perfect ? sv.combo + 1 : 0;
    sv.bestCombo = Math.max(sv.bestCombo, sv.combo);
    const comboMult = 1 + Math.min(10, sv.combo) * 0.05;
    let coins = Math.round(sc.total * S.hoof.sp.mult * (S.horse.daily && sv.daily !== HM.todayStr() ? 1.5 : 1) * comboMult * 0.5); // 時間は報酬にも点数にも影響しない（のんびり遊べるように）
    if (failed) coins = Math.round(coins * 0.5);
    const res = { leg: S.hoof.spec.leg, score: failed ? Math.min(sc.total, 30) : sc.total, rank, parts: sc.parts, before: S.before, after, time, coins, combo: sv.combo, hurts: S.hoofHurts, failed };
    S.results.push(res);
    sv.coins += coins; persist();
    A.stopAllLoops();
    if (!failed) { A.play(sc.total >= 80 ? 'chime' : 'ding', { vol: 0.8 }); if (S.hoof.sp.glow && sc.total >= 85) A.play('sparkle', { vol: 0.8 }); }
    // ミニ結果
    $('hdTitle').textContent = failed ? L('施術中止…', "Session stopped...") : L(`${res.leg} 完了`, `${res.leg} done`);
    $('hdScore').innerHTML = `<b class="rank r${rank}">${rank}</b><span>${res.score}<small>${L('点', 'pts')}</small></span>`;
    $('hdBreak').innerHTML = Object.entries(sc.parts).map(([k, v]) => `<li><span>${PART_LABEL[k] || k}</span><i><u style="width:${(v / ({ '掃除': 14, 'ソール': 18, '蹄壁の長さ': 22, '形（張り出し）': 12, '平ら・バランス': 12, '艶': 7, '安全': 15 }[k]) * 100).toFixed(0)}%"></u></i><b>${v.toFixed(0)}</b></li>`).join('');
    $('hdMeta').textContent = L(`${fmtTime(time)}・${coins}コイン${sv.combo > 1 ? '・' + sv.combo + 'コンボ' : ''}`, `${fmtTime(time)} · ${coins} coins${sv.combo > 1 ? ' · ' + sv.combo + ' combo' : ''}`);
    const ba = $('hdBA'); ba.innerHTML = '';
    const b1 = res.before.cloneNode ? cloneCanvas(res.before) : res.before, a1 = cloneCanvas(res.after);
    const w1 = document.createElement('div'); w1.className = 'baimg'; w1.appendChild(b1); w1.insertAdjacentHTML('beforeend', '<em>BEFORE</em>');
    const w2 = document.createElement('div'); w2.className = 'baimg'; w2.appendChild(a1); w2.insertAdjacentHTML('beforeend', '<em>AFTER</em>');
    ba.appendChild(w1); ba.appendChild(w2);
    const last = failed || S.hoofIdx >= S.horse.hooves.length - 1;
    $('hdNext').textContent = last ? L('結果を見る', "See results") : L('次の蹄へ ▶', "Next hoof ▶");
    renderHUD();
    setTimeout(() => setScreen('hoofDone'), failed ? 200 : 450);
  }
  function cloneCanvas(src) { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); return c; }

  function nextHoof() {
    const failed = S.results.length && S.results[S.results.length - 1].failed;
    if (failed || S.hoofIdx >= S.horse.hooves.length - 1) { showResult(); return; }
    S.hoofIdx++;
    startHoof();
  }

  function showResult() {
    if (!S.results.length) { S.phase = "none"; setScreen("title"); return; }
    const sv = S.save, h = S.horse;
    const n = S.results.length;
    const avg = Math.round(S.results.reduce((a, r) => a + r.score, 0) / Math.max(1, n));
    const failed = S.results.some(r => r.failed);
    const total = failed ? Math.min(avg, 40) : avg;
    const rank = failed ? 'D' : rankOf(total);
    if (rank === 'S') Platform.happytime();
    const coins = S.results.reduce((a, r) => a + r.coins, 0);
    sv.horses++;
    const z = sv.zukan[h.species.id]; z.best = Math.max(z.best || 0, total);
    sv.best = Math.max(sv.best, total);
    if (h.daily && !failed) sv.daily = HM.todayStr();
    const newTitles = updateTitles(total, failed);
    persist();
    S.final = { total, rank, coins, failed };
    // ベストの蹄
    let bi = 0; S.results.forEach((r, k) => { if (r.score > S.results[bi].score) bi = k; });
    S.baIdx = bi;
    $('rsName').textContent = h.name;
    $('rsSp').textContent = h.species.name + (h.daily ? L('（デイリー）', " (Daily)") : '');
    $('rsScore').innerHTML = `<b class="rank r${rank}">${rank}</b><span>${total}<small>${L('点', 'pts')}</small></span>`;
    $('rsMeta').innerHTML = L(`${coins}コイン獲得（所持 ${sv.coins}）・最大コンボ ${sv.bestCombo}`, `+${coins} coins (total ${sv.coins}) · Best combo ${sv.bestCombo}`) + (newTitles.length ? L(`<br>称号獲得：<b>${newTitles.join('、')}</b>`, `<br>New title: <b>${newTitles.join(', ')}</b>`) : '');
    $('rsThumbs').innerHTML = '';
    S.results.forEach((r, k) => {
      const b = document.createElement('button'); b.className = 'thumb' + (k === bi ? ' on' : '');
      b.appendChild(cloneCanvas(r.after)); b.insertAdjacentHTML('beforeend', `<span>${r.leg} ${r.score}</span>`);
      b.onclick = () => { S.baIdx = k; [...$('rsThumbs').children].forEach((x, j) => x.classList.toggle('on', j === k)); drawBA(); };
      $('rsThumbs').appendChild(b);
    });
    S.baPos = 0.5;
    drawPortrait();
    setScreen('result');
    S.phase = 'none';
    drawBA();
    if (!failed) A.play('chime', { vol: 0.7 });
  }
  function updateTitles(total, failed) {
    const sv = S.save, got = [];
    const add = (t) => { if (!sv.titles.includes(t)) { sv.titles.push(t); got.push(t); } };
    if (sv.horses >= 1) add(L('見習い装蹄師', "Apprentice Farrier"));
    if (sv.horses >= 5) add(L('装蹄師', "Farrier"));
    if (sv.horses >= 15) add(L('蹄の匠', "Hoof Artisan"));
    if (!failed && total >= 90) add(L('完璧主義', "Perfectionist"));
    if (!failed && S.horse.species.id === 'unicorn' && total >= 85 && S.hurts === 0) add(L('ユニコーンの友', "Unicorn Friend"));
    if (['cerberus', 'dragon', 'golem', 'slime'].every(k => sv.zukan[k])) add(L('魔獣調律師', "Monster Whisperer"));
    if (sv.bestCombo >= 8) add(L('連続の鬼', "Combo Demon"));
    return got;
  }

  // Before/After スライダー
  function drawBA() {
    const cv = $('baCanvas'), r = S.results[S.baIdx]; if (!r) return;
    const c = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#1a130e'; c.fillRect(0, 0, w, h);
    const x = Math.round(w * S.baPos);
    c.drawImage(r.after, 0, 0, w, h);
    c.save(); c.beginPath(); c.rect(0, 0, x, h); c.clip(); c.drawImage(r.before, 0, 0, w, h); c.restore();
    c.fillStyle = '#f2e6cf'; c.fillRect(x - 1.5, 0, 3, h);
    c.beginPath(); c.arc(x, h / 2, 16, 0, TAU); c.fill();
    c.fillStyle = '#3a2a1c'; c.font = 'bold 14px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('◀▶', x, h / 2 + 1);
    c.font = 'bold 13px sans-serif'; c.fillStyle = 'rgba(255,255,255,0.85)';
    c.textAlign = 'left'; c.fillText('BEFORE', 8, 16); c.textAlign = 'right'; c.fillText('AFTER', w - 8, 16);
  }
  function setupBA() {
    const cv = $('baCanvas');
    const mv = (e) => { const r = cv.getBoundingClientRect(); S.baPos = HM.clamp((e.clientX - r.left) / r.width, 0, 1); drawBA(); };
    let down = false;
    cv.addEventListener('pointerdown', e => { down = true; cv.setPointerCapture(e.pointerId); mv(e); });
    cv.addEventListener('pointermove', e => { if (down) mv(e); });
    cv.addEventListener('pointerup', () => { down = false; });
  }
  // 結果画面の馬の肖像（ユニコーンは角が光る）
  function drawPortrait() {
    const cv = $('portrait'), c = cv.getContext('2d'), w = cv.width, h = cv.height, sp = S.horse.species;
    c.clearRect(0, 0, w, h);
    const glow = sp.id === 'unicorn' && S.final && S.final.total >= 85 && !S.final.failed;
    const heads = sp.lobes ? [-1, 0, 1] : [0];
    heads.forEach((k) => {
      c.save(); c.translate(w / 2 + k * 34, h * 0.95 + Math.abs(k) * 6); c.scale(sp.lobes ? 0.7 : 1, sp.lobes ? 0.7 : 1); c.rotate(k * 0.25);
      c.fillStyle = sp.id === 'golem' ? '#77736b' : sp.id === 'slime' ? 'rgba(90,200,120,0.9)' : S.horse.coat;
      c.beginPath();
      c.moveTo(-30, 0); c.bezierCurveTo(-34, -40, -26, -70, -10, -92); c.lineTo(-14, -112); c.lineTo(0, -98);
      c.bezierCurveTo(16, -100, 34, -90, 46, -66); c.bezierCurveTo(54, -56, 56, -44, 48, -38); c.bezierCurveTo(36, -34, 24, -42, 14, -40); c.bezierCurveTo(10, -26, 14, -10, 22, 0); c.closePath(); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.beginPath(); c.arc(16, -72, 3, 0, TAU); c.fill();
      if (sp.id === 'dragon') { c.fillStyle = '#2a0c08'; c.beginPath(); c.moveTo(-4, -96); c.lineTo(-24, -124); c.lineTo(4, -100); c.fill(); }
      if (sp.id === 'unicorn') {
        if (glow) { const g = c.createRadialGradient(6, -118, 2, 6, -118, 40); g.addColorStop(0, 'rgba(255,250,220,0.9)'); g.addColorStop(1, 'rgba(255,200,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(6, -118, 40, 0, TAU); c.fill(); }
        c.fillStyle = glow ? '#fff6d8' : '#d9cfae'; c.beginPath(); c.moveTo(0, -98); c.lineTo(12, -150); c.lineTo(10, -97); c.fill();
      }
      if (sp.id === 'slime') { c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(10, -80, 8, 4, -0.5, 0, TAU); c.fill(); }
      c.restore();
    });
  }

  // ---------- シェア画像 ----------
  const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",Meiryo,sans-serif';
  function composeBA(before, after, mid) {
    const W = 1200, H = 630;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    FX.drawBarn(c, W, H);
    c.fillStyle = 'rgba(10,7,5,0.45)'; c.fillRect(0, 0, W, H);
    const iw = 360, ih = 432, y = 128;
    [[before, 120, 'BEFORE'], [after, W - 120 - iw, 'AFTER']].forEach(([img, x, lab]) => {
      c.fillStyle = 'rgba(0,0,0,0.35)'; FX.roundRect(c, x - 10, y - 10, iw + 20, ih + 20, 18); c.fill();
      c.drawImage(img, x, y, iw, ih);
      c.fillStyle = 'rgba(242,230,207,0.95)'; c.font = 'bold 24px ' + FONT; c.textAlign = 'center'; c.fillText(lab, x + iw / 2, y + ih + 36);
    });
    c.textAlign = 'center';
    c.fillStyle = '#f6e2b8'; c.font = '900 46px ' + FONT; c.fillText('HOOF MASTER', W / 2, 66);
    c.font = '24px ' + FONT; c.fillStyle = '#e0b25e'; c.fillText(L('蹄 削 り 職 人', "THE HOOF TRIMMER"), W / 2, 102);
    mid(c, W / 2);
    c.fillStyle = '#f2c46a'; c.font = 'bold 54px ' + FONT; c.fillText('➜', W / 2, 560);
    return cv;
  }
  function makeShareImage() {
    const r = S.results[S.baIdx];
    return composeBA(r.before, r.after, (c, x) => {
      c.font = 'bold 30px ' + FONT; c.fillStyle = '#f2e6cf'; c.fillText(S.horse.name, x, 228);
      c.font = '21px ' + FONT; c.fillStyle = '#cdb894'; c.fillText(`${S.horse.species.name} · ${r.leg}`, x, 262);
      if (S.final.care) {
        c.font = 'bold 56px ' + FONT; c.fillStyle = '#ffe39a'; c.fillText(S.final.rank, x, 370);
        c.font = 'bold 34px ' + FONT; c.fillStyle = '#f2e6cf'; c.fillText(L(`きれい度 ${r.score}%`, `Clean ${r.score}%`), x, 432);
      } else {
        c.font = 'italic 900 100px ' + FONT; c.fillStyle = '#ffe39a'; c.fillText(S.final.rank, x, 390);
        c.font = 'bold 40px ' + FONT; c.fillStyle = '#f2e6cf'; c.fillText(L(`${S.final.total}点`, `${S.final.total} pts`), x, 446);
      }
    });
  }
  function makeOgImage(before, after) {
    return composeBA(before, after, (c, x) => {
      c.font = 'bold 28px ' + FONT; c.fillStyle = '#f2e6cf';
      L(['伸びた蹄を', '自分の手で', '正しい形へ。'], ['Trim overgrown', 'hooves into', 'perfect shape.']).forEach((s, k) => c.fillText(s, x, 260 + k * 48));
      c.font = '20px ' + FONT; c.fillStyle = '#cdb894'; c.fillText(L('削る手触りと削り跡の気持ちよさ', "The satisfying feel of every trim"), x, 440);
    });
  }
  async function share() {
    const cv = makeShareImage();
    const text = window.LANG !== 'ja' ? (S.final.care ? `I cleaned ${S.horse.name}'s hooves (${S.horse.species.name}). ${S.final.total}% clean ${S.final.rank} #HOOFMASTER` : `I trimmed ${S.horse.name}'s hooves (${S.horse.species.name}). ${S.final.total} pts, rank ${S.final.rank} #HOOFMASTER`) : S.final.care ? `${S.horse.name}（${S.horse.species.name}）の蹄をきれいにした。きれい度${S.final.total}% ${S.final.rank} #HOOFMASTER #蹄のお手入れ` : `${S.horse.name}（${S.horse.species.name}）の蹄を削った。${S.final.total}点・${S.final.rank}ランク #HOOFMASTER #蹄削り職人`;
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    const file = new File([blob], 'hoofmaster.png', { type: 'image/png' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text, title: 'HOOF MASTER' }); return; }
      if (navigator.share) { await navigator.share({ text: text + ' ' + location.href.split('?')[0], title: 'HOOF MASTER' }); }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'hoofmaster.png'; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast(L('画像を保存しました', "Image saved"));
  }

  // ---------- タイトル・ショップ・図鑑 ----------
  function renderTitle() {
    const sv = S.save;
    $('tCoins').textContent = sv.coins;
    $('tTitle').textContent = sv.titles.length ? sv.titles[sv.titles.length - 1] : L('新人', "Rookie");
    const done = sv.daily === HM.todayStr();
    $('btnDaily').innerHTML = done ? L('デイリー馬 <small>（本日クリア済・練習）</small>', 'Daily Horse <small>(cleared today · practice)</small>') : L('デイリー馬 <small>（報酬1.5倍）</small>', 'Daily Horse <small>(1.5x reward)</small>');
  }
  function renderShop() {
    const sv = S.save;
    $('shopCoins').textContent = sv.coins;
    $('shopList').innerHTML = Object.entries(UPG).map(([k, u]) => {
      const lv = sv.up[k], max = lv >= u.cost.length, cost = u.cost[lv];
      return `<li><div><b>${u.name}</b> <span class="lv">Lv${lv}</span><p>${u.desc}</p></div><button data-up="${k}" ${max || sv.coins < cost ? 'disabled' : ''}>${max ? 'MAX' : cost + 'c'}</button></li>`;
    }).join('');
    $('shopList').querySelectorAll('button[data-up]').forEach(b => b.onclick = () => {
      const k = b.dataset.up, lv = sv.up[k], cost = UPG[k].cost[lv];
      if (sv.coins >= cost) { sv.coins -= cost; sv.up[k]++; persist(); A.play('ding'); renderShop(); }
    });
  }
  function renderZukan() {
    const sv = S.save;
    $('zukanList').innerHTML = HM.SPECIES_ORDER.map(id => {
      const sp = HM.SPECIES[id], z = sv.zukan[id];
      if (!z) return `<li class="unk"><b>？？？</b><p>${sp.rare ? L('レア種', "Rare") : L('未遭遇', "Not met yet")}</p></li>`;
      return `<li><div><b>${sp.name}</b> <span class="lv">${z.best ? L('最高 ' + z.best + '点', 'Best ' + z.best + ' pts') : L('未完了', 'Not finished')} · ${L(z.seen + '頭', z.seen + ' seen')}</span><p>${sp.desc}</p></div><button data-sp="${id}">${L('指名', 'Pick')}</button></li>`;
    }).join('') + `<li class="titles"><b>${L('称号', 'Titles')}</b><p>${sv.titles.join(' · ') || L('まだない', "None yet")}</p></li>`;
    $('zukanList').querySelectorAll('button[data-sp]').forEach(b => b.onclick = () => startHorse({ species: b.dataset.sp }));
  }

  function bindUI() {
    $('btnCare').onclick = () => startCare({});
    $('btnStart').onclick = () => startHorse({});
    $('btnDaily').onclick = () => startHorse({ daily: true });
    $('btnShop').onclick = () => { renderShop(); setScreen('shop'); };
    $('btnZukan').onclick = () => { renderZukan(); setScreen('zukan'); };
    document.querySelectorAll('.back').forEach(b => b.onclick = () => setScreen('title'));
    $('btnSound').onclick = () => { A.setMuted(!A.muted); $('btnSound').textContent = A.muted ? '🔇' : '🔊'; };
    $('btnSound').textContent = A.muted ? '🔇' : '🔊';
    $('inspGo').onclick = beginWork;
    $('sideBtn').onclick = toggleSide;
    $('finishBtn').onclick = () => {
      if (S.care) { finishCare(); return; }
      const st = S.hoof.stats();
      const lowTask = TASKS.filter(t => st[t.key] < t.th * 0.6);
      if (lowTask.length >= 2) { $('cfMsg').textContent = L(`まだ「${lowTask.map(t => t.name).join('・')}」が残っています。仕上げますか？`, `${lowTask.map(t => t.name).join(', ')} still unfinished. Finish anyway?`); setScreen('confirm'); }
      else finishHoof(false);
    };
    $('cfYes').onclick = () => { setScreen('work'); finishHoof(false); };
    $('cfNo').onclick = () => setScreen('work');
    $('hdNext').onclick = () => { if (S.care && S.hoofIdx >= S.horse.hooves.length - 1) showCareResult(); else nextHoof(); };
    $('btnMenu').onclick = () => { if (S.screen === 'work') { endTool(true); setScreen('pause'); } };
    $('pResume').onclick = () => setScreen('work');
    // 音量スライダー（タイトルと一時停止の2か所、値は同期）
    for (const k of ['se', 'bgm']) {
      const els = [$('vol-' + k), $('vol-' + k + '-t')];
      els.forEach(el => {
        el.value = Math.round(A.vol[k] * 100);
        el.addEventListener('input', () => {
          A.setVol(k, el.value / 100);
          els.forEach(o => { if (o !== el) o.value = el.value; });
          if (k === 'se' && cool('volPreview', 120)) A.play('nip', { vol: 0.9 });
        });
      });
    }
    $('pReset').onclick = () => { resetView(); setScreen('work'); };
    $('pQuit').onclick = () => { A.stopAllLoops(); S.phase = 'none'; setScreen('title'); };
    $('rsShare').onclick = share;
    // 1頭終わった区切りでだけ広告（無い・ブロック・クールダウン中でもそのまま先へ進む）
    let adBusy = false;
    const afterHorse = (next) => {
      if (adBusy) return; adBusy = true;
      Platform.midgameAd(() => { adBusy = false; next(); }, { pause: (on) => A.setForceMute('ad', on) });
    };
    $('rsNext').onclick = () => afterHorse(() => { if (S.care) startCare({}); else startHorse({}); });
    $('rsTitle').onclick = () => afterHorse(() => setScreen('title'));
    if (Platform.onCrazyGames) $('rsShare').style.display = 'none'; // 外部への共有は出さない
    $('suggest').onclick = () => { const t = $('suggest').dataset.tool; if (t) selectTool(t); };
    $('tutor').onclick = () => $('tutor').classList.remove('show');
    setupBA();
  }

  // =====================================================================
  // お手入れモード（蹄ピック／ブラシで日常の清掃。削らない・傷つけない）
  // =====================================================================
  const CARE_SPECIES = ['thoroughbred', 'thoroughbred', 'pony', 'donkey', 'draft'];
  function startCare(opts) {
    opts = opts || {};
    S.care = true;
    const seed = opts.seed != null ? opts.seed : (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    const rnd = HM.rng(seed + 7);
    const spId = opts.species && HM.SPECIES[opts.species] && !HM.SPECIES[opts.species].rare ? opts.species : rnd.pick(CARE_SPECIES);
    S.horse = HM.makeHorse(seed, spId);
    // 日常の手入れを受けている蹄：伸び・張り出し・ひびは少なく、汚れは清掃側で作る
    S.horse.hooves.forEach(hv => { hv.growth *= 0.15; hv.flare = 0; hv.cracks = 0; hv.thrush = 0; hv.dirt = 0; hv.bars *= 0.3; hv.flake *= 0.5; });
    const order = HM.CLEAN_ORDER.slice();
    for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); const tmp = order[k]; order[k] = order[j]; order[j] = tmp; }
    S.carePatterns = opts.pattern && HM.CLEAN_PATTERNS[opts.pattern] ? [opts.pattern, opts.pattern, opts.pattern, opts.pattern] : order.slice(0, 4);
    S.hoofIdx = 0; S.results = []; S.hearts = 3; S.hurts = 0;
    buildToolbar();
    if (A.ok) A.startMusic();
    startHoof();
  }
  function startCareHoof() {
    const spec = S.horse.hooves[S.hoofIdx];
    S.hoof = new HM.Hoof(spec, toolsCfg());
    S.clean = new HM.Clean(S.hoof, S.carePatterns[S.hoofIdx % S.carePatterns.length], spec.seed + 99);
    S.hoof.shadeRect(0, 0, S.hoof.W - 1, S.hoof.H - 1);
    R.setHoof(S.hoof);
    leg = FX.makeLeg(S.hoof, S.horse.coat);
    layout(); resetView();
    S.before = R.snapshot(400, 480, 0);
    S.t = 0; S.suggested = {}; S.firstStroke = S.hoofIdx > 0 || S.save.horses > 0 || S.save.careDone > 0;
    S.pull = null; S.view.ox = S.view.oy = S.view.orot = 0;
    S.tool = 'cpick'; refreshToolbar();
    S.careStats = S.clean.stats(); S.careFinishHinted = false;
    S.phase = 'lift'; S.lift = 0; S.liftDrag = null;
    S.sideInfo0 = sideInfo(); S.sideInfo0.trimmed = true; S.sideInfo0.toeEx = 0.02; S.sideInfo0.heelEx = 0.01;
    renderHUD(); renderTasks();
    setScreen('work');
    show('toolbar', false); show('sideBtn', false); show('finishBtn', false);
    setHint(S.hoofIdx === 0 ? L('画面を上へなぞって脚を持ち上げる', "Swipe up to lift the leg") : L(spec.leg + 'の脚を持ち上げる', 'Lift the ' + spec.leg.toLowerCase() + ' leg'), 4000);
    $('timer').textContent = HM.CLEAN_PATTERNS[S.clean.pid].name;
  }
  function liftDone() {
    if (S.phase !== 'lift') return;
    S.lift = 1;
    A.play('hoofKnock', { vol: 0.9, rate: 0.95 + Math.random() * 0.1 });
    vib(12);
    beginWork(); // 既存の「蹄を返す」演出で底面ビューへ
  }
  function toggleZoomAt(x, y) {
    const g = toGrid(x, y);
    S.zoom = S.zoom > 1.4 ? 1 : 2.1;
    S.view.scale = S.fit * S.zoom;
    if (S.zoom === 1) resetView(); else anchor(g, x, y);
  }

  // 道具の1区間ぶんの処理
  function careApply(a, b, c) {
    const st = S.stroke, cl = S.clean;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.ceil(dist / (2.5 * HM.RES)));
    const agg = cl.newEv();
    for (let k = 0; k < n; k++) {
      const x0 = a.x + (b.x - a.x) * k / n, y0 = a.y + (b.y - a.y) * k / n, x1 = a.x + (b.x - a.x) * (k + 1) / n, y1 = a.y + (b.y - a.y) * (k + 1) / n;
      const ev = st.tool === 'brush' ? cl.brush(x0, y0, x1, y1) : cl.pick(x0, y0, x1, y1, st);
      mergeEv(agg, ev);
    }
    careEvents(agg, st, c);
  }
  function mergeEv(a, e) {
    for (const k of ['removed', 'stoneTick', 'strawPull', 'strawSnap', 'smear', 'frogDig', 'horn', 'crumbs', 'brushed', 'cells']) a[k] += e[k];
    for (const k of ['clumpBreak', 'plugs', 'stonePop', 'strawOut']) for (const v of e[k]) a[k].push(v);
    for (const k in e.kinds) a.kinds[k] = (a.kinds[k] || 0) + e.kinds[k];
  }
  function careEvents(ev, st, c) {
    const cl = S.clean, T = HM.CLEAN_T;
    const speed = st ? st.speed : 0, sv = HM.clamp(speed / 800, 0, 1);
    const dir = st && st.dir ? st.dir : [0, 1];
    const floor = Math.min(cssH - 150, toScreen(S.hoof.bbox.x0, S.hoof.bbox.y1).y + 60); cl.maxY = cssH + 60;
    const lowQ = S.quality > 0 ? 0.5 : 1;
    // 連続音：金属の擦過は素の角質に当たった時に大きく、泥の中ではこもる
    if (st && st.tool === 'brush') A.loopSet('brushL', 0.25 + sv * 0.55 + Math.min(0.2, ev.brushed * 20), 0.85 + sv * 0.35);
    else if (st) A.loopSet('scrape', (ev.horn > 4 ? 0.25 : 0.06) * (0.3 + sv), 0.9 + sv * 0.4 + (ev.horn > 4 ? 0.15 : 0));
    // 溝に詰まった汚れ：ボソッと抜ける粒
    const pk = ev.kinds[T.PACK] || 0;
    if (pk > 0.004) {
      if (cool('packGrain', 85)) { A.play('pick', { vol: HM.clamp(0.25 + pk * 6, 0.25, 0.8), rate: 0.7 + Math.random() * 0.2 }); vib(4); }
      if (cool('packClod', 70)) P.emit('clod', c.x, c.y, Math.random() < 0.5 ? 1 : 2, { vx: dir[0] * speed * 0.3, spread: 6 });
    }
    for (const pl of ev.plugs) {
      const p = toScreen(pl.x, pl.y);
      cl.parts.push({ kind: 'plug', x: p.x, y: p.y, vx: pl.dx * 160 + (Math.random() - 0.5) * 40, vy: -120 - Math.random() * 80, rot: Math.atan2(pl.dy, pl.dx), vr: (Math.random() - 0.5) * 8, t: 0, lift: 0, sc: 1, len: (7 + Math.random() * 5) * HM.RES * S.view.scale, wid: (2.4 + Math.random()) * S.view.scale * HM.RES, floor, bounces: 1, onBounce: () => A.play('pick', { vol: 0.3, rate: 0.6 }) });
      A.play('thunk', { vol: 0.8, rate: 0.9 + Math.random() * 0.25 }); vib(10);
    }
    // 乾いた泥の塊が剥がれる
    for (const b of ev.clumpBreak) {
      const p = toScreen(b.x, b.y);
      cl.spawnChunk(p.x, p.y, Math.max(6, b.r * S.view.scale * 0.95), b.th, dir[0], dir[1], b.seed, floor);
      A.play('crack' + (1 + Math.floor(Math.random() * 3)), { vol: HM.clamp(0.55 + b.r / (60 * HM.RES), 0.55, 1), rate: 0.85 + Math.random() * 0.3 - Math.min(0.2, b.r / (300 * HM.RES)) });
      vib([18, 20, 10]);
      P.emit('dust', p.x, p.y, 6 * lowQ | 0, { spread: b.r * S.view.scale, col: [190, 172, 140] });
    }
    if (ev.crumbs > 0 && cool('crumb', 120)) { P.emit('clod', c.x, c.y, Math.min(3, ev.crumbs) * lowQ | 0 || 1, { spread: 4 }); A.play('pick', { vol: 0.3, rate: 1.3 + Math.random() * 0.3 }); }
    // 湿った泥：ぬちゃっと取れて、一部が伸びて残る
    if (ev.smear > 0.002 && cool('squelch', 160)) { A.play(Math.random() < 0.5 ? 'squelch1' : 'squelch2', { vol: HM.clamp(0.35 + ev.smear * 12, 0.35, 0.9), rate: 0.85 + sv * 0.3 }); P.emit('goo', c.x, c.y, 1, { col: [70, 50, 34] }); }
    // 小石
    if (ev.stoneTick > 0 && cool('stoneTick', 140)) { A.play('tick', { vol: 0.5, rate: 0.9 + Math.random() * 0.3 }); vib(6); }
    for (const sp of ev.stonePop) {
      const s = sp.s, p = toScreen(s.x, s.y);
      cl.parts.push({ kind: 'stone', s, r: s.r * S.view.scale, x: p.x, y: p.y, vx: (sp.nx || 0.3) * 170 + (Math.random() - 0.5) * 60, vy: -260 - Math.random() * 120 + (sp.ny || 0) * 40, rot: s.rot, vr: (Math.random() - 0.5) * 16, t: 0, lift: 0, sc: 1, floor, bounces: 2, onBounce: () => A.play('tick', { vol: 0.45, rate: 0.8 + Math.random() * 0.3 }) });
      A.play('pop', { vol: 1, rate: 0.9 + Math.random() * 0.25 }); vib([10, 30, 14]);
      floatText(p.x, p.y - 30, L('小石が取れた', "Pebble out!"), '#ffe8b0');
    }
    // 藁
    if (ev.strawPull > 1 && cool('rustle', 220)) A.play('rustle', { vol: 0.55, rate: 0.9 + Math.random() * 0.3 });
    if (ev.strawSnap) { A.play('snap', { vol: 0.7 }); floatText(c.x, c.y - 30, L('途中で切れた。もう一度', "It snapped. Try again"), '#f2e6cf'); }
    for (const so of ev.strawOut) {
      const pts = so.pts.map(q => toScreen(q[0], q[1]));
      const cx = pts.reduce((s, q) => s + q.x, 0) / pts.length, cy = pts.reduce((s, q) => s + q.y, 0) / pts.length;
      cl.parts.push({ kind: 'straw', x: cx, y: cy, pts: pts.map(q => [q.x - cx, q.y - cy]), w: so.w * S.view.scale, tone: so.tone, vx: dir[0] * 120, vy: -150, rot: 0, vr: (Math.random() - 0.5) * 6, t: 0, lift: 0, sc: 1, floor, bounces: 0 });
      A.play('rustle', { vol: 0.8, rate: 1.1 }); vib(8);
    }
    // ブラシ：細かい粉が舞う
    if (ev.brushed > 0.0005) P.emit('dust', c.x + (Math.random() - 0.5) * 30, c.y + (Math.random() - 0.5) * 20, Math.min(5, 1 + ev.brushed * 300) * lowQ | 0 || 1, { vx: dir[0] * speed * 0.2, spread: 20, col: [196, 180, 150] });
    // 蛙は掘らない
    if (ev.frogDig > 6 && st && st.tool !== 'brush' && cool('frogHint', 5000)) setHint(L('蛙（V字）は掘らずに、両脇の溝をなぞる', "Do not dig the frog (V). Trace the grooves on both sides"), 2600);
  }

  // 作業中の毎フレーム
  function careUpdate(dt) {
    const cl = S.clean;
    // 長押し：一点を丁寧に（細部）
    const st = S.stroke;
    S.detailOn = false; if (!st) S.detailT = 0;
    if (st && st.tool === 'cpick' && performance.now() - st.moveT > 320) {
      S.detailOn = true;
      const now = performance.now(), rdt = Math.min(0.1, (now - (S.detailT || now)) / 1000) || dt; S.detailT = now; // 実時間で進める
      const ev = cl.detail(st.last.x, st.last.y, rdt);
      if (ev.removed > 0 || ev.stoneTick || ev.clumpBreak.length || ev.stonePop.length) { S.statsDirty = true; careEvents(ev, st, st.lastS); }
      if (cool('detailTick', 110)) { A.play('pick', { vol: 0.2, rate: 1.6 + Math.random() * 0.4 }); vib(3); }
    }
    S.statsT -= dt;
    if (S.statsT <= 0 && S.statsDirty) {
      S.statsT = 0.4; S.statsDirty = false;
      S.careStats = cl.stats(); renderCareTasks();
      const s = S.careStats;
      if (!S.careFinishHinted && s.removal > 0.94 && s.foreignLeft === 0 && s.area > 0.9) {
        S.careFinishHinted = true;
        $('finishBtn').classList.add('pulse'); A.play('ding', { vol: 0.5 });
        const el = $('suggest'); el.innerHTML = L('きれいになった！ <b>仕上がりを見る</b> ▶', 'All clean! <b>See the result</b> ▶'); el.dataset.tool = ''; el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 4000);
      } else if (!S.suggested.brush && s.removal > 0.8 && s.film > 0.08 && S.tool === 'cpick') {
        S.suggested.brush = 1;
        const el = $('suggest'); el.innerHTML = L('残った粉は <b>ブラシ</b> で ▶', 'Brush off the leftover dust ▶'); el.dataset.tool = 'brush'; el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 4000);
      }
    }
  }
  // 段階に関係なく毎フレーム（持ち上げ・鑑賞・破片）
  function careAlways(dt) {
    if (S.clean) S.clean.update(dt);
    if (S.phase === 'lift' && !S.liftDrag) S.lift = Math.max(0, S.lift - dt * 2.2); // 途中で離すと下りる
    if (S.phase === 'admire') {
      S.admireT = (performance.now() - S.admireStart) / 1000; // 実時間（遅い端末でも同じ長さ）
      const v = S.view, e = Math.min(1, S.admireT / 0.8);
      v.rot = Math.sin(S.admireT * 0.55) * 0.22 * e;
      v.scale = S.fit * (1 + 0.04 * Math.sin(S.admireT * 0.8));
      if (S.admireT > 2.6 && !S.admireShown) { S.admireShown = true; showCareCard(); }
    }
  }
  function renderCareTasks() {
    const s = S.careStats; if (!s) return;
    const foreignTotal = s.stones + s.straw, foreignDone = foreignTotal - s.foreignLeft;
    const items = [
      { name: L('泥', "Mud"), v: s.removal, label: Math.round(s.removal * 100) + '%' },
      { name: L('異物', "Debris"), v: foreignTotal ? foreignDone / foreignTotal : 1, label: foreignTotal ? foreignDone + '/' + foreignTotal : L('なし', "None") },
      { name: L('仕上げ', "Finish"), v: s.area, label: Math.round(s.area * 100) + '%' },
    ];
    $('tasks').innerHTML = items.map(t => '<div class="task ' + (t.v >= 0.95 ? 'ok' : '') + '"><b>' + t.name + ' <em>' + t.label + '</em></b><i><u style="width:' + (HM.clamp(t.v, 0, 1) * 100).toFixed(0) + '%"></u></i></div>').join('');
  }
  // 持ち上げ段階：側面の立ち姿から、なぞった量だけ脚が上がる
  function drawLift(k) {
    R.draw({ hidden: true });
    drawUnderCached(viewForDraw(), k, false);
    fxc.setTransform(k, 0, 0, k, 0, 0);
    const l = HM.smooth(0, 1, S.lift), info = S.sideInfo0;
    // 球節（蹄の少し上）を支点に、蹄が持ち上がりながら蹄底をこちらへ向ける
    const s = Math.min(cssW * 0.5, cssH * 0.34) * (0.85 + 0.15 * (info.size || 1)), G = cssH * 0.62;
    const px = cssW * 0.5, py = G - s * 0.3; // 蹄の中心
    fxc.save();
    // 床から浮き上がり、つま先が下がって蹄底がこちらを向き始める
    fxc.translate(px, py - l * cssH * 0.2); fxc.rotate(l * 0.45); fxc.scale(1, 1 - l * 0.25); fxc.translate(-px, -py);
    FX.drawSide(fxc, cssW, cssH, Object.assign({}, info, { gy: 0.62 }), S.view.time);
    fxc.restore();
    // 持ち上がるにつれて暗転→底面ビューへの橋渡し
    if (l > 0.6) { fxc.fillStyle = 'rgba(10,7,5,' + ((l - 0.6) * 1.2) + ')'; fxc.fillRect(0, 0, cssW, cssH); }
    // 上向きのガイド
    const a = (0.5 + 0.4 * Math.sin(S.view.time * 4)) * (1 - l);
    fxc.fillStyle = 'rgba(242,230,207,' + a + ')'; fxc.strokeStyle = fxc.fillStyle; fxc.lineWidth = 3;
    const gx = cssW * 0.82, gy = cssH * 0.62 - (S.view.time * 40 % 60);
    fxc.beginPath(); fxc.moveTo(gx, gy + 50); fxc.lineTo(gx, gy); fxc.stroke();
    fxc.beginPath(); fxc.moveTo(gx - 9, gy + 10); fxc.lineTo(gx, gy - 4); fxc.lineTo(gx + 9, gy + 10); fxc.fill();
    P.draw(fxc);
  }

  // 仕上がりの確認
  function finishCare() {
    if (S.phase !== 'work') return;
    endTool(true);
    S.careStats = S.clean.stats();
    resetView();
    S.hoof.flush(); R.upload({ x0: 0, y0: 0, x1: S.hoof.W - 1, y1: S.hoof.H - 1 });
    S.careAfter = R.snapshot(400, 480, S.view.time);
    S.phase = 'admire'; S.admireT = 0; S.admireStart = performance.now(); S.admireShown = false;
    show('toolbar', false); show('finishBtn', false); $('suggest').classList.remove('show');
    A.stopAllLoops();
    const s = S.careStats;
    A.play(s.removal > 0.9 ? 'chime' : 'ding', { vol: 0.7 });
    P.emit('glitter', cssW / 2, cssH * 0.45, s.removal > 0.9 ? 14 : 4, {});
  }
  function careStars(s) { const v = s.removal * 0.5 + s.area * 0.5 - s.film * 0.5; return v > 0.93 ? 3 : v > 0.8 ? 2 : 1; }
  function showCareCard() {
    const s = S.careStats, spec = S.hoof.spec, time = (performance.now() - S.careT0) / 1000;
    const stars = careStars(s), pct = Math.round((s.removal * 0.5 + s.area * 0.5) * 100);
    const rm = s.removed;
    S.results.push({ leg: spec.leg, score: pct, rank: '★'.repeat(stars), before: S.before, after: S.careAfter, time, coins: 0, pattern: HM.CLEAN_PATTERNS[S.clean.pid].name, stats: s });
    $('hdTitle').textContent = L(spec.leg + ' きれいになりました', spec.leg + ' hoof is clean');
    $('hdScore').innerHTML = '<b class="rank rS" style="font-style:normal;letter-spacing:2px">' + '★'.repeat(stars) + '<span style="opacity:.25">' + '★'.repeat(3 - stars) + '</span></b>';
    const rows = [
      [L('汚れの除去率', "Dirt removed"), s.removal, Math.round(s.removal * 100) + '%'],
      [L('清掃した範囲', "Area cleaned"), s.area, Math.round(s.area * 100) + '%'],
      [L('小石', "Pebbles"), s.stones ? (s.stones - s.stonesLeft) / s.stones : 1, s.stones ? (s.stones - s.stonesLeft) + '/' + s.stones + L('個', '') : L('なし', "None")],
      [L('藁・繊維', "Straw & fibers"), s.straw ? (s.straw - s.strawLeft) / s.straw : 1, s.straw ? (s.straw - s.strawLeft) + '/' + s.straw + L('本', '') : L('なし', "None")],
    ];
    $('hdBreak').innerHTML = rows.map(r => '<li><span>' + r[0] + '</span><i><u style="width:' + (HM.clamp(r[1], 0, 1) * 100).toFixed(0) + '%"></u></i><b style="width:auto;min-width:48px">' + r[2] + '</b></li>').join('');
    $('hdMeta').textContent = HM.CLEAN_PATTERNS[S.clean.pid].name + L('・' + fmtTime(time) + '・剥がした泥の塊 ' + rm.clumps + '・溝から抜いた詰まり ' + rm.plugs, ' · ' + fmtTime(time) + ' · Mud clumps ' + rm.clumps + ' · Plugs pulled ' + rm.plugs);
    const ba = $('hdBA'); ba.innerHTML = '';
    [[S.before, 'BEFORE'], [S.careAfter, 'AFTER']].forEach(pair => { const w = document.createElement('div'); w.className = 'baimg'; w.appendChild(cloneCanvas(pair[0])); w.insertAdjacentHTML('beforeend', '<em>' + pair[1] + '</em>'); ba.appendChild(w); });
    const last = S.hoofIdx >= S.horse.hooves.length - 1;
    $('hdNext').textContent = last ? L('4本とも終わり ▶', "All 4 done ▶") : L('次の蹄へ ▶', "Next hoof ▶");
    S.save.careDone = (S.save.careDone || 0) + 1; persist();
    setScreen('hoofDone');
  }
  function showCareResult() {
    const n = S.results.length, avg = Math.round(S.results.reduce((a, r) => a + r.score, 0) / Math.max(1, n));
    const stars = Math.round(S.results.reduce((a, r) => a + r.rank.length, 0) / Math.max(1, n));
    S.final = { total: avg, rank: '★'.repeat(stars), care: true };
    let bi = 0; S.results.forEach((r, k) => { if (r.score > S.results[bi].score) bi = k; });
    S.baIdx = bi;
    $('rsName').textContent = S.horse.name;
    $('rsSp').textContent = S.horse.species.name + L('・お手入れ', " · Cleaning");
    $('rsScore').innerHTML = '<b class="rank rS" style="font-style:normal;font-size:34px">' + S.final.rank + '</b><span>' + avg + '<small>%</small></span>';
    const tot = S.results.reduce((a, r) => { a.st += r.stats.stones - r.stats.stonesLeft; a.sw += r.stats.straw - r.stats.strawLeft; a.cl += r.stats.removed.clumps; return a; }, { st: 0, sw: 0, cl: 0 });
    $('rsMeta').innerHTML = L(n + '本の蹄がきれいになりました。<br>取り除いた物：小石 ' + tot.st + '個・藁 ' + tot.sw + '本・泥の塊 ' + tot.cl + '個', n + ' hooves cleaned.<br>Removed: ' + tot.st + ' pebbles · ' + tot.sw + ' straws · ' + tot.cl + ' mud clumps');
    $('rsThumbs').innerHTML = '';
    S.results.forEach((r, k) => {
      const b = document.createElement('button'); b.className = 'thumb' + (k === bi ? ' on' : '');
      b.appendChild(cloneCanvas(r.after)); b.insertAdjacentHTML('beforeend', '<span>' + r.leg + ' ' + r.score + '%</span>');
      b.onclick = () => { S.baIdx = k; [...$('rsThumbs').children].forEach((x, j) => x.classList.toggle('on', j === k)); drawBA(); };
      $('rsThumbs').appendChild(b);
    });
    S.baPos = 0.5; drawPortrait();
    setScreen('result'); S.phase = 'none';
    drawBA(); A.play('chime', { vol: 0.6 });
  }

  // ---------- メインループ ----------
  let last = 0;
  function frame(ts) {
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
    const t0 = performance.now();
    try { update(dt); draw(dt); } catch (e) { reportError(e); }
    const pm = HM.perf || (HM.perf = { n: 0, sum: 0, max: 0, slow: 0 }); const ms = performance.now() - t0; pm.n++; pm.sum += ms; if (ms > pm.max) pm.max = ms; if (ms > 16) pm.slow++;
    requestAnimationFrame(frame);
  }
  function update(dt) {
    const v = S.view;
    v.time += dt;
    v.sway = Math.sin(v.time * 0.6) * 0.5 + Math.sin(v.time * 1.7) * 0.15;
    P.update(dt);
    if (!S.hoof) return;
    S.hurtCd -= dt; S.warnCd -= dt; S.redAcc = Math.max(0, S.redAcc - dt * 25); // 短時間に集中した削りすぎだけを痛みとする
    if (S.phase === 'flip') {
      S.flip += dt / 0.9;
      const e = 1 - Math.pow(1 - Math.min(1, S.flip), 3);
      S.view.scale = S.fit * (0.55 + 0.45 * e); S.view.rot = (1 - e) * 0.9;
      $('gl').style.opacity = Math.min(1, S.flip * 1.6);
      if (S.flip >= 1) { $('gl').style.opacity = 1; S.view.rot = 0; S.view.scale = S.fit; enterWorkPhase(); }
    }
    if (S.care) careAlways(dt);
    if (S.phase === 'work' && S.screen === 'work') {
      S.t += dt;
      S.hoof.update(dt);
      // ニッパーの顎
      if (S.nip) {
        S.nip.charge += dt / 1.0;
        if (S.nip.charge >= 1.3) { doNip(S.nip); S.nip.charge = 0; S.nip = null; S.stroke = null; S.mode = 'none'; }
      }
      if (S.care) careUpdate(dt);
      else {
      // 馬が足を引く
      S.nextPull -= dt;
      if (S.nextPull <= 0 && !S.pull) { legPull(false); S.nextPull = pullInterval(); }
      if (S.pull) {
        const p = S.pull; p.t += dt;
        if (p.phase === 'warn') { v.ox = (Math.random() - 0.5) * 3; v.oy = (Math.random() - 0.5) * 3; if (p.t > 0.65) { p.phase = 'pull'; p.t = 0; } }
        else {
          if (S.mode === 'tool') { endTool(true); }
          if (p.t < 0.05) { A.play('snort', { vol: 0.5, rate: 1.2 }); }
          const k = p.t < 0.25 ? p.t / 0.25 : Math.max(0, 1 - (p.t - 0.25) / 0.55);
          v.ox = Math.sin(p.t * 40) * 6 * k; v.oy = -70 * k; v.orot = Math.sin(p.t * 25) * 0.08 * k;
          if (p.t > 0.8) { S.pull = null; v.ox = v.oy = v.orot = 0; }
        }
      }
      // ケルベロスの怒りは自然に収まる
      for (let k = 0; k < 3; k++) S.lobeWork[k] = Math.max(0, S.lobeWork[k] - dt * 0.5);
      S.statsT -= dt;
      if (S.statsT <= 0 && (S.statsDirty || S.hoof.changed)) { S.statsT = 0.5; S.statsDirty = false; S.hoof.changed = false; S.stats = S.hoof.stats(); renderTasks(); suggestNext(); }
      else if (S.hoof.sp.lobes && S.statsT <= 0) { S.statsT = 0.25; renderTasks(); }
      } // !care
    }
    // 品質自動調整
    S.fpsAcc += dt; S.fpsN++;
    if (S.fpsAcc > 2) {
      const avg = S.fpsAcc / S.fpsN;
      if (avg > 0.024 && S.quality < 2 && S.phase === 'work') { S.quality++; P.max = [600, 320, 160][S.quality]; resize(); }
      S.fpsAcc = 0; S.fpsN = 0; S.avgFrame = avg;
    }
  }
  function suggestNext() {
    const st = S.stats, cur = TOOLS.find(t => t.id === S.tool);
    if (!cur || !cur.task) return;
    const tk = TASKS.find(t => t.key === cur.task);
    if (st[cur.task] >= tk.th && !S.suggested[cur.task]) {
      S.suggested[cur.task] = 1;
      const order = ['pick', 'knife', 'nipper', 'rasp', 'oil'];
      const next = order.map(id => TOOLS.find(t => t.id === id)).find(t => st[t.task] < TASKS.find(x => x.key === t.task).th);
      A.play('ding', { vol: 0.5 });
      const el = $('suggest');
      if (next) { el.innerHTML = L(`${tk.name} OK！ 次は <b>${next.name}</b> ▶`, `${tk.name} OK! Next: <b>${next.name}</b> ▶`); el.dataset.tool = next.id; }
      else { el.innerHTML = L('全工程OK！ <b>仕上げ完了</b>を押そう', 'All steps done! Press <b>Finish</b>'); el.dataset.tool = ''; $('finishBtn').classList.add('pulse'); }
      el.classList.add('show');
      setTimeout(() => el.classList.remove('show'), 4000);
    }
  }
  function fmtTime(s) { s = Math.floor(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

  // 脚レイヤは視点が変わった時だけ描き直す
  function drawUnderCached(vd, k, show) {
    const key = show ? [vd.cx, vd.cy, vd.scale, vd.rot, k, leg && leg.cv.width, S.hoof && S.hoof.spec.seed].map(v => typeof v === 'number' ? v.toFixed(2) : v).join('|') : 'none';
    if (key === S.underKey) return;
    S.underKey = key;
    underc.setTransform(1, 0, 0, 1, 0, 0); underc.clearRect(0, 0, under.width, under.height);
    if (show) { underc.setTransform(k, 0, 0, k, 0, 0); FX.drawUnder(underc, vd, S.hoof, leg); }
  }
  function draw() {
    const q = [1, 0.8, 0.62][S.quality], k = dpr * q;
    fxc.setTransform(1, 0, 0, 1, 0, 0); fxc.clearRect(0, 0, fx.width, fx.height);
    if (!S.hoof || S.screen === 'title' || S.screen === 'shop' || S.screen === 'zukan' || S.screen === 'result') {
      if (S.screen === 'title' && S.demo) { // タイトル背景の蹄
        const rect = S.hoof && S.hoof.flush(); if (rect) R.upload(rect);
      }
      R.draw(S.screen === 'title' && S.hoof ? Object.assign(viewForDraw(), { hidden: false }) : { hidden: true });
      drawUnderCached(viewForDraw(), k, S.screen === 'title' && S.hoof && leg);
      fxc.setTransform(k, 0, 0, k, 0, 0); P.draw(fxc);
      return;
    }
    const tF = performance.now();
    const rect = S.hoof.flush();
    if (rect) R.upload(rect);
    if (HM.perf) HM.perf.flush = (HM.perf.flush || 0) + performance.now() - tF;
    const vd = viewForDraw();
    if (S.care && S.phase === 'lift') { drawLift(k); return; }
    if (S.sideView || S.phase === 'inspectSide') {
      R.draw({ hidden: true });
      drawUnderCached(vd, k, false);
      fxc.setTransform(k, 0, 0, k, 0, 0);
      const info = S.sideView && S.sideInfo ? S.sideInfo : (S.sideInfo0 || (S.sideInfo0 = sideInfo()));
      FX.drawSide(fxc, cssW, cssH, S.phase === 'inspectSide' ? Object.assign({}, info, { gy: 0.42 }) : info, S.view.time);
      if (S.sideView) { fxc.fillStyle = 'rgba(242,230,207,0.8)'; fxc.font = '13px sans-serif'; fxc.textAlign = 'center'; fxc.fillText(L('側面ビュー：蹄輪と伸びを確認（「底面」で戻る）', 'Side view: check the rings and growth (Bottom to go back)'), cssW / 2, cssH - 130); }
      P.draw(fxc);
      return;
    }
    drawUnderCached(vd, k, true);
    R.draw(vd);
    fxc.setTransform(k, 0, 0, k, 0, 0);
    if (S.zoom < 1.5 && S.phase !== 'admire') FX.drawHoldingGlove(fxc, vd, S.hoof);
    if (S.care && S.clean) S.clean.draw(fxc, (x, y) => toScreen(x, y), S.view.scale, S.view.time);
    // 目標形のガイド
    const showGuide = !S.care && (S.phase === 'flip' || S.tool === 'nipper' || S.tool === 'rasp' || (S.phase === 'work' && S.t < 2.5));
    if (showGuide) drawGuide(fxc, S.phase === 'flip' || S.t < 2.5 ? 0.9 : 0.5);
    P.draw(fxc);
    // 道具
    if (S.phase === 'work') {
      const pt = S.stroke ? S.stroke.lastS : S.hover;
      if (pt) {
        let ang = 0;
        const st = S.stroke;
        if (S.tool === 'knife' && st && st.dir) ang = Math.atan2(st.dir[1], st.dir[0]) + Math.PI * 0.9;
        else if (S.tool === 'knife') ang = Math.PI * 0.85;
        else if (S.tool === 'rasp' && st && st.dir) ang = Math.atan2(st.dir[1], st.dir[0]);
        else if (S.tool === 'nipper') { const g = toGrid(pt.x, pt.y), h = S.hoof; const d = h.digits[Math.max(0, h.lobeAt(g.x, g.y))] || h.digits[0]; const sc = toScreen(d.cx, d.cy); ang = Math.atan2(pt.y - sc.y, pt.x - sc.x); }
        else if (S.tool === 'pick') ang = -0.3;
        else if (S.tool === 'cpick') ang = st && st.dir ? Math.atan2(st.dir[1], st.dir[0]) - 2.2 : -0.3; // 先端が進む方向を向く
        else if (S.tool === 'brush') ang = st && st.dir ? Math.atan2(st.dir[1], st.dir[0]) - Math.PI / 2 : 0;
        S.toolAng = S.toolAng == null ? ang : S.toolAng + angD(ang, S.toolAng) * 0.25;
        // 接点リング
        fxc.strokeStyle = 'rgba(255,240,210,0.55)'; fxc.lineWidth = 1.2;
        const rr = { pick: 8, knife: 10, nipper: 9, rasp: 22, oil: 17, water: 20, cpick: 5, brush: 17 }[S.tool] * S.view.scale * HM.RES;
        fxc.beginPath(); fxc.arc(pt.x, pt.y, rr, 0, TAU); fxc.stroke();
        if (S.tool === 'cpick') { fxc.fillStyle = 'rgba(255,240,210,0.8)'; fxc.beginPath(); fxc.arc(pt.x, pt.y, 1.8, 0, TAU); fxc.fill(); }
        if (S.care && st && S.detailOn) { fxc.strokeStyle = 'rgba(255,220,140,0.8)'; fxc.lineWidth = 2; fxc.beginPath(); fxc.arc(pt.x, pt.y, rr + 6 + Math.sin(S.view.time * 12) * 2, 0, TAU); fxc.stroke(); }
        if (S.tool === 'nipper') drawNipGauge(fxc, pt);
        FX.drawTool(fxc, S.tool === 'cpick' ? 'pick' : S.tool, pt.x, pt.y, S.toolAng, { charge: S.nip ? S.nip.charge : 0, scale: 0.9, wob: st && st.speed ? Math.min(1, st.speed / 900) : 0 });
      }
    }
  }
  function drawGuide(c, alpha) {
    const h = S.hoof;
    c.save();
    c.setLineDash([6, 6]); c.lineWidth = 1.6; c.strokeStyle = `rgba(140,230,255,${alpha})`;
    for (const d of h.digits) {
      c.beginPath();
      let first = true;
      for (let a = -Math.PI + 0.58; a <= Math.PI - 0.58; a += 0.04) {
        const dx = Math.sin(a), dy = Math.cos(a);
        const r = h.shapeR(dx, dy, d);
        const u = dx * r * d.sc, v = dy * r * d.sc;
        const cs = Math.cos(d.rot), sn = Math.sin(d.rot);
        const gx = d.cx + u * cs - v * sn, gy = d.cy + u * sn + v * cs;
        const p = toScreen(gx, gy);
        first ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y); first = false;
      }
      c.stroke();
    }
    c.restore();
  }
  // タッチ時：指で隠れない位置（接点の上、上端付近なら横）に横長バーで出す
  function drawNipBar(c, pt) {
    const cfg = S.hoof.tools, ch = S.nip ? S.nip.charge : 0;
    const bw = Math.min(230, cssW - 40), bh = 16;
    let bx = HM.clamp(pt.x - bw / 2, 20, cssW - 20 - bw), by = pt.y - 110;
    if (by < 130) { // 上に余裕が無い：指と反対側の横へ
      by = HM.clamp(pt.y - bh / 2, 130, cssH - 160);
      bx = pt.x > cssW / 2 ? Math.max(20, pt.x - 70 - bw) : Math.min(cssW - 20 - bw, pt.x + 70);
    }
    const X = (v) => bx + (v / 1.3) * bw;
    c.save();
    c.fillStyle = 'rgba(12,8,5,0.78)'; FX.roundRect(c, bx - 8, by - 22, bw + 16, bh + 34, 10); c.fill();
    // 接点とバーをつなぐ細い線（どこを切るかが分かるように）
    c.strokeStyle = 'rgba(255,240,210,0.45)'; c.lineWidth = 1.2; c.setLineDash([3, 3]);
    c.beginPath(); c.moveTo(pt.x, pt.y); c.lineTo(HM.clamp(pt.x, bx, bx + bw), by < pt.y ? by + bh + 12 : by - 22); c.stroke(); c.setLineDash([]);
    const seg = (a, b, col) => { c.fillStyle = col; c.fillRect(X(a), by, X(b) - X(a), bh); };
    seg(0, 0.3, 'rgba(255,255,255,0.12)');
    seg(0.3, cfg.nipLo, 'rgba(255,214,110,0.55)');
    seg(cfg.nipLo, cfg.nipHi, 'rgba(120,240,120,0.95)');
    seg(cfg.nipHi, 1.3, 'rgba(255,110,90,0.6)');
    if (S.nip) {
      const x = X(Math.min(1.3, ch));
      const inGood = ch >= cfg.nipLo && ch <= cfg.nipHi;
      c.fillStyle = '#fff'; c.fillRect(x - 2, by - 5, 4, bh + 10);
      c.font = 'bold 13px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillStyle = inGood ? '#a8ff9a' : ch > cfg.nipHi ? '#ff8a7a' : '#f2e6cf';
      c.fillText(inGood ? L('今！離す', "NOW! Release") : ch > cfg.nipHi ? L('深すぎ', "Too deep") : ch < 0.3 ? L('押し続ける', "Keep holding") : L('まだ浅い', "Still shallow"), bx + bw / 2, by - 7);
    } else {
      c.font = '12px sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(242,230,207,0.85)';
      c.fillText(L('外周を長押し→緑で離す', "Hold on the rim, release on green"), bx + bw / 2, by - 7);
    }
    c.restore();
  }
  function drawNipGauge(c, pt) {
    if (S.lastPtrType === 'touch') { drawNipBar(c, pt); return; }
    const cfg = S.hoof.tools, ch = S.nip ? S.nip.charge : 0;
    const r = 34, a0 = -Math.PI / 2;
    const arc = (from, to, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(pt.x, pt.y, r, a0 + from / 1.3 * TAU, a0 + to / 1.3 * TAU); c.stroke(); };
    c.save();
    arc(0, 0.3, 'rgba(255,255,255,0.15)', 6);
    arc(0.3, cfg.nipLo, 'rgba(255,214,110,0.45)', 6);
    arc(cfg.nipLo, cfg.nipHi, 'rgba(120,240,120,0.8)', 6);
    arc(cfg.nipHi, 1.3, 'rgba(255,110,90,0.5)', 6);
    if (S.nip) {
      const col = ch < cfg.nipLo ? '#ffe08a' : ch <= cfg.nipHi ? '#a8ff9a' : '#ff8a7a';
      arc(0, Math.min(1.3, ch), col, 3);
      const a = a0 + Math.min(1.3, ch) / 1.3 * TAU;
      c.fillStyle = col; c.beginPath(); c.arc(pt.x + Math.cos(a) * r, pt.y + Math.sin(a) * r, 5, 0, TAU); c.fill();
    }
    c.restore();
  }

  function reportError(e) {
    console.error(e);
    HM.errors = HM.errors || []; HM.errors.push(String(e && e.stack || e));
  }
  window.addEventListener('error', (e) => { HM.errors = HM.errors || []; HM.errors.push(String(e.message) + ' @' + e.filename + ':' + e.lineno); });

  // ---------- 起動 ----------
  function boot() {
    load();
    A.init();
    A.setForceMute('sdk', Platform.sdkMuted); // CrazyGames のミュート設定に従う
    Platform.onMuteSetting((m) => A.setForceMute('sdk', m));
    setupCanvases();
    buildToolbar();
    bindUI();
    setupInput();
    // タイトル背景用のデモ蹄
    const demoHorse = HM.makeHorse(HM.hashStr('title-demo'), 'thoroughbred');
    S.horse = demoHorse;
    S.hoof = new HM.Hoof(demoHorse.hooves[0], toolsCfg());
    R.setHoof(S.hoof);
    leg = FX.makeLeg(S.hoof, demoHorse.coat);
    layout(); resetView(); S.view.scale = S.fit * 0.85; S.view.cy = cssH * 0.6; S.demo = true;
    setScreen('title');
    requestAnimationFrame(frame);
    HM.ready = true;
    if (HM.qs.get('care')) { startCare({ pattern: HM.qs.get('pattern'), seed: +(HM.qs.get('seed') || 0) || undefined }); return; }
    const sp = HM.qs.get('species');
    if (sp && HM.SPECIES[sp]) { startHorse({ species: sp, seed: +(HM.qs.get('seed') || 12345) }); if (HM.qs.get('skip')) beginWork(); }
  }

  // テスト用フック（自動検証で使用）
  HM.G = {
    S, startHorse, beginWork, finishHoof, nextHoof, selectTool, toGrid, toScreen, showResult, makeShareImage, makeOgImage, toggleSide, R: () => R, startCare, liftDone, finishCare, showCareResult,
    stroke(tool, pts, opt) { // 画面座標の点列でドラッグを再現
      selectTool(tool);
      const p0 = pts[0];
      const g0 = toGrid(p0[0], p0[1]);
      beginTool({ x: p0[0], y: p0[1] }, g0, { type: 'mouse' });
      for (let k = 1; k < pts.length; k++) { S.stroke && (S.stroke.t -= 16); moveTool({ x: pts[k][0], y: pts[k][1] }); }
      if (opt && opt.charge != null && S.nip) S.nip.charge = opt.charge;
      endTool(false);
    },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window.HM);
