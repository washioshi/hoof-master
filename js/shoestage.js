'use strict';
/* 蹄鉄外しの舞台：入力 → ShoeLogic → 3D・音・振動・画面表示 */
(function (HM) {
  const TAU = Math.PI * 2, clamp = HM.clamp, T = HM.SHOE_DATA.tune, A = HM.audio;
  const V3 = window.THREE && window.THREE.Vector3;
  const St = HM.ShoeStage = { on: false };
  let D3 = null, ui = null, lg = null, spec = null, hoof = null, done = null;
  let ptr = null, time = 0, slow = null, wait = 0, pulse = 0, rf = 0, hitA = 0, mood = 0, moodPop = 0, blink = 0, flash = 0, skidCd = 0, hintCd = {}, lastRate = 0, barA = 0, swingAng = 0, endT = 0, dragScreen = null, strainShow = 0, cutOff = { x: 0, y: 0 };

  St.available = () => !!(HM.Shoe3D && !HM.qs.get('nogl') && HM.Shoe3D.failed !== true);
  St.init = function (canvas, hooks) {
    ui = hooks;
    if (!HM.Shoe3D || HM.qs.get('nogl')) return;
    try { D3 = new HM.Shoe3D(canvas); D3.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1); St.d3 = D3; } catch (e) { HM.Shoe3D.failed = true; console.warn('3D unavailable', e); }
  };
  St.resize = function () { if (D3) { D3.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1); if (St.on) D3.setView(D3.view, true, D3.viewArg); } };
  St.setQuality = (q) => { if (D3) D3.setQuality(q); };
  St.prepare = function (h, s, coat) { if (!D3) return null; St.cancelFade(); hoof = h; spec = s; D3.setup(h, s, coat); D3.setView('intro', true); D3.update(0, 0); return D3.snapshot(400, 480); };
  St.begin = function (cb) {
    done = cb; lg = new HM.ShoeLogic(spec); St.on = true; St.logic = lg; St.d3 = D3; time = 0; ptr = null; slow = null; wait = 0.6; mood = 0; moodPop = 0; flash = 0; endT = 0; barA = 0; hintCd = {};
    D3.calm = ui.calm(); D3.canvas.style.display = 'block'; D3.canvas.style.opacity = 1;
    D3.cutter.visible = D3.hammer.visible = D3.pull.visible = false;
    ui.hint(L('釘の先を起こす：輪が重なる瞬間に、上へはじく', 'Raise the nail tip: flick up as the rings meet'), 4200);
  };
  St.cancelFade = () => { clearTimeout(St.fadeTimer); St.fadeTimer = 0; if (D3) D3.canvas.style.transition = ''; }; // 前の蹄の片付けが次の蹄を消さないように
  St.end = function () { St.cancelFade(); St.on = false; A.loopStop('creak'); if (D3) { D3.canvas.style.display = 'none'; D3.clear(); } };
  St.pause = function () { ptr = null; A.loopStop('creak'); };

  // ---------- 入力 ----------
  St.down = function (x, y, type, id) {
    if (!St.on || ptr) return;
    ptr = { id, x, y, sx: x, sy: y, type, t: time, moved: 0 };
  };
  St.move = function (x, y, id) { if (ptr && ptr.id === id) { ptr.moved = Math.max(ptr.moved, Math.hypot(x - ptr.sx, y - ptr.sy)); ptr.x = x; ptr.y = y; if (lg.phase === 'clinch' && wait <= 0 && !ptr.hit && ptr.sy - y > 22) strike(); } };
  St.up = function (id, cancel) {
    if (!ptr || ptr.id !== id) return;
    if (!cancel && lg.phase === 'clinch' && wait <= 0 && !ptr.hit) strike();
    ptr = null;
  };
  // タッチは指の少し上を接点にして、指で隠れないようにする
  const contact = () => ptr ? { x: ptr.sx, y: ptr.sy - (ptr.type === 'touch' ? 26 : 0) } : null;

  function strike() {
    const c = contact(), cl = D3.cl[lg.idx], p = D3.project(cl.p); ptr.hit = true;
    const tol = T.posTol * Math.max(1, Math.min(D3.w, D3.h) / 420), pe = Math.hypot(c.x - p.x, c.y - p.y) / tol;
    const dx = ptr.x - ptr.sx, dy = ptr.y - ptr.sy, m = Math.hypot(dx, dy);
    const ang = m < 10 ? 0.35 : Math.min(1, Math.abs(Math.atan2(dx, -dy)) / 1.4);
    cutOff = { x: clamp((c.x - p.x) / tol, -1, 1), y: clamp((c.y - p.y) / tol, -1, 1) };
    hitA = 1; lg.hit(pe, ang);
  }

  // ---------- 音と揺れ ----------
  function vary(k) { return k * (0.96 + Math.random() * 0.08); }
  const toneOf = () => ({ aluminum: 1.28, gold: 1.16, ice: 1.4, lava: 0.78, rusty: 0.88 }[spec.type] || 1);
  function events() {
    for (const e of lg.take()) {
      const tn = toneOf();
      if (e.type === 'hit') {
        const c = D3.cl[e.k]; D3.raise(e.k, Math.min(1, lg.raised[e.k])); const p = c.p.clone().addScaledVector(c.n, 0.05);
        A.play('kan', { vol: e.grade === 'perfect' ? 1 : e.grade === 'good' ? 0.8 : 0.5, rate: vary((e.grade === 'perfect' ? 1.06 : e.grade === 'good' ? 0.94 : 0.8) * tn * (1 + e.k * 0.012)) });
        if (e.done) A.play('ki', { vol: 0.5, rate: vary(1.1 * tn), delay: 0.035 });
        D3.spark(p, e.grade === 'perfect' ? 12 : 5); D3.dust(p, 3, [0.7, 0.6, 0.45], 0.25); if (spec.rust > 0.3) D3.chunk(p, 3, [140, 70, 32], 0.014, 0.7, c.n);
        D3.shake = e.grade === 'perfect' ? 0.02 : 0.012; ui.vib(e.grade === 'perfect' ? [14] : [8]);
        const s = D3.project(c.p); ui.float(s.x, s.y - 54, { perfect: L('カン！', 'CLANG!'), good: L('よし', 'Good'), weak: L('もう一度', 'Again') }[e.grade], { perfect: '#ffe39a', good: '#d8f0b0', weak: '#e8d8c0' }[e.grade]);
        if (e.done) { wait = 0.08; mood = Math.min(0.5, mood + 0.06); }
      } else if (e.type === 'skid') {
        A.play('ki', { vol: 0.7, rate: vary(0.9 * tn) }); D3.shake = 0.012; ui.vib(6); const s = D3.project(D3.cl[e.k].p); ui.float(s.x, s.y - 54, L('すべった', 'Slipped'), '#e8d8c0');
      } else if (e.type === 'phase') {
        if (e.to === 'pull') { wait = 0.55; ui.hint(L('蹄鉄抜き：画面を押さえ、踵からつま先（下）へ引く。左右交互に', 'Pull-offs: press and drag from heel to toe (down), alternating sides'), 5200); ui.task(); }
        if (e.to === 'peel') { wait = 0.35; ui.hint(L('最後のひと引き。まっすぐ下へ、ゆっくり', 'One last pull. Straight down, nice and slow'), 3600); }
        if (e.to === 'nails') ui.hint(L('残った釘を、上へまっすぐ引き抜く', 'Pull the leftover nails straight up'), 3600);
        if (e.to === 'reveal') endT = 0;
      } else if (e.type === 'grip') { A.play('tick', { vol: 0.45, rate: 0.7 }); ui.vib(5); }
      else if (e.type === 'notch') {
        A.play('giri', { vol: 0.95, rate: vary(0.95 * tn) }); A.play('ki', { vol: 0.35, rate: vary(0.8 * tn), delay: 0.05 }); A.play('za', { vol: 0.5, rate: vary(1) }); ui.vib([18, 24, 10]);
        const hp = D3.heel(e.side); D3.dust(hp, 8, [0.62, 0.52, 0.4], 0.6); D3.chunk(hp, 5 + 3 * spec.pack, [84, 64, 42], 0.035, 0.9); if (spec.rust > 0.2) D3.chunk(hp, 5 * spec.rust, [150, 72, 30], 0.016, 0.9);
        D3.shake = 0.026; const s = D3.project(hp); ui.float(s.x, s.y - 30, e.q > 0.85 ? L('浮いた！', 'Lifted!') : L('浮いた', 'Lifted'), e.q > 0.85 ? '#ffe39a' : '#f2e6cf'); mood = Math.min(0.75, mood + 0.06);
      } else if (e.type === 'stuck') { if (cool('stuck', 1.6)) ui.hint(L('反対側の踵へ持ち替えよう（' + (e.side === 0 ? '右' : '左') + '半分を押さえて引く）', 'Switch heels: press the ' + (e.side === 0 ? 'right' : 'left') + ' half and pull'), 2000); }
      else if (e.type === 'chip') {
        HM.shoeChip(hoof, e.th, e.size); D3.chip(e.th, e.size); A.play('crack2', { vol: 0.9, rate: vary(1.15) }); ui.vib([20]); D3.shake = 0.02;
        const s = D3.project(D3.chipDir(e.th)); ui.float(clamp(s.x, 60, D3.w - 60), s.y - 24, L('蹄壁が少し欠けた', 'A bit of wall chipped'), '#ffc49a'); if (cool('chipHint', 5)) ui.hint(L('強すぎ・急すぎ・斜め。緑の範囲でゆっくり', 'Too hard, fast or crooked. Stay in the green, slowly'), 2400);
      } else if (e.type === 'pop') pop(e);
      else if (e.type === 'nail') {
        const m = D3.nails[e.k]; D3.popNail(m); D3.cl[e.k].g.visible = false; A.play('chin', { vol: 0.95, rate: vary((1 + e.n * 0.12) * tn) }); ui.vib(16); D3.shake = 0.012; const s = D3.project(m.position); ui.float(s.x, s.y - 34, L('チン', 'ting!'), '#ffe39a'); wait = 0.2; mood = Math.min(1, mood + 0.05);
      }
    }
  }
  function cool(k, s) { if ((hintCd[k] || 0) > time) return false; hintCd[k] = time + s; return true; }
  function pop(e) {
    A.loopStop('creak'); const tn = toneOf();
    A.play('peri', { vol: 1, rate: vary(1 * tn) }); A.play('goto', { vol: 1, rate: 0.95 }); A.play('giri', { vol: 0.6, rate: 1.25 * tn }); A.play('za', { vol: 0.9, rate: 0.85, delay: 0.07 }); A.play('kan', { vol: 0.4, rate: 0.62 * tn, delay: 0.02 });
    ui.hint(L('外れた！', 'Off it comes!'), 900); D3.pull.visible = false; D3.release(lg.left); D3.setView('pop'); D3.shake = 0.07; ui.vib([40, 30, 70, 40, 20]);
    const calm = ui.calm(); slow = calm ? null : { t: 0 }; flash = calm ? 0 : 1; moodPop = 1; mood = 0.95; wait = calm ? 0.8 : 1.1; St.popped = true;
    const n = e.forced || lg.chips > 1; ui.float(D3.w / 2, D3.h * 0.23, n ? L('ベリッ', 'CRACK') : L('ペリッ！', 'POP!'), '#fff0c0', 'huge');
    ui.task();
  }

  // ---------- 毎フレーム ----------
  St.update = function (rdt) {
    if (!St.on) return;
    let k = 1;
    if (slow) { slow.t += rdt; k = slow.t < 0.07 ? 0.02 : slow.t < 0.28 ? 0.2 : Math.min(1, 0.2 + (slow.t - 0.28) * 4); if (k >= 1) slow = null; } // ヒットストップ → スロー
    const dt = rdt * k; time += dt; wait -= dt; flash = Math.max(0, flash - rdt * 4.5); skidCd -= dt; hitA = Math.max(0, hitA - rdt * 5.5); moodPop = Math.max(0, moodPop - rdt * 0.5);
    rf = Math.max(0, rf - rdt);
    // --- 論理（固定刻みで進めて端末差をなくす） ---
    St.acc = (St.acc || 0) + dt; const input = pullInput(); let n = 0;
    while (St.acc >= 1 / 120 && n++ < 12) { St.acc -= 1 / 120; lg.step(1 / 120, input); }
    if (St.acc > 0.1) St.acc = 0;
    if (lg.phase === 'nails' && wait <= 0 && ptr) { const m = Math.min(D3.w, D3.h) * T.nailPull, d = ptr.sy - ptr.y; lg.pullNail(d / m); if (lg.nailOut === 0 && ptr) { ptr.sx = ptr.x; ptr.sy = ptr.y; } }
    events();
    if (lg.phase === 'pop' && wait <= 0) lg.afterPop(), events();
    if (lg.phase === 'reveal') { endT += rdt; if (endT > 1.15) { finish(); return; } }
    poseTools(rdt); camera(); sounds(rdt);
    const inPull = lg.phase === 'pull' || lg.phase === 'peel';
    const tremble = inPull && lg.active && !lg.used ? (lg.phase === 'peel' ? 0.004 + lg.peel * 0.02 : lg.F * 0.006) * (ui.calm() ? 0.25 : 1) : 0;
    if (!D3.fly) { D3.flexL = lg.side === 0; D3.deform(lg.lift[0], lg.lift[1], lg.phase === 'peel' ? lg.peel * 0.35 : 0, inPull && !lg.used ? lg.F : 0, tremble); }
    D3.update(dt, rdt, (o, hit) => { const big = o === D3.fly; A.play(big ? 'karan' : 'tick', { vol: clamp(hit / 4, 0.15, 1) * (big ? 1 : 0.5), rate: vary((big ? 1 : 1.5) * toneOf()) }); if (big) { A.play('goto', { vol: clamp(hit / 5, 0.1, 0.8), rate: 1.1 }); ui.vib(8); } });
    if (lg.phase === 'nails') lg.left.forEach((q, j) => { if (j < lg.nail) return; const m = D3.nails[q]; m.position.z = 0.07 + (j === lg.nail ? lg.nailOut * 0.2 + (ptr && lg.nailOut > 0 ? (Math.random() - 0.5) * 0.006 : 0) : 0); });
  };
  function pullInput() {
    if (!ptr || wait > 0 || (lg.phase !== 'pull' && lg.phase !== 'peel')) { if (ptr && wait > 0) { ptr.sx = ptr.x; ptr.sy = ptr.y; } return { active: false, side: 0, force: 0, align: 1 }; }
    const side = ptr.sx < D3.w / 2 ? 0 : 1, sg = side === 0 ? 1 : -1;
    const d = lg.phase === 'peel' ? [0, 1] : [sg * 0.26, 0.966], dx = ptr.x - ptr.sx, dy = ptr.y - ptr.sy, m = Math.hypot(dx, dy), al = m < 8 ? 1 : (dx * d[0] + dy * d[1]) / m;
    return { active: true, side, force: Math.max(0, dx * d[0] + dy * d[1]) / (Math.min(D3.w, D3.h) * 0.42), align: al < 0 ? 0 : Math.pow(al, 2) };
  }
  function camera() {
    const p = lg.phase; let v = 'intro', a;
    if (time < 0.4 && p === 'clinch') v = 'intro'; else if (p === 'clinch') { v = 'clinch'; a = Math.min(lg.idx, D3.cl.length - 1); } else if (p === 'pull') v = 'pull'; else if (p === 'peel') v = 'peel'; else if (p === 'pop') v = 'pop'; else if (p === 'nails') { v = 'nail'; a = lg.left[Math.min(lg.nail, lg.left.length - 1)]; } else v = 'reveal';
    if (v !== D3.view || a !== D3.viewArg) D3.setView(v, false, a);
  }
  function poseTools(dt) {
    const p = lg.phase;
    const cl = p === 'clinch' && D3.view === 'clinch' ? D3.cl[lg.idx] : null;
    D3.cutter.visible = D3.hammer.visible = !!cl;
    if (cl) {
      const M = window.THREE.Matrix4, tip = cl.p.clone().addScaledVector(cl.n, 0.03 + cl.kick * 0.01).addScaledVector(cl.up, 0.03 + hitA * 0.03);
      const n = cl.n, up = cl.up, side = n.clone().cross(up);
      const ax = up.clone().addScaledVector(n, -0.42).normalize(), yy = ax.clone().cross(side).normalize();
      D3.cutter.position.copy(tip).addScaledVector(side, hitA > 0 ? cutOff.x * 0.05 : 0); D3.cutter.quaternion.setFromRotationMatrix(new M().makeBasis(side, yy, ax));
      // 金槌は刃の峰を下（蹄冠側）から打ち上げる
      const sw = hitA > 0 ? 1 - Math.max(0, hitA - 0.75) * 0 : lg.swing, back = hitA > 0.6 ? 0 : (1 - Math.pow(lg.swing, 0.8)) * 0.62; void sw;
      D3.hammer.position.copy(tip).addScaledVector(ax, -0.9 - back).addScaledVector(side, 0.02); D3.hammer.quaternion.setFromRotationMatrix(new M().makeBasis(yy.clone().negate(), side, ax)); D3.hammer.rotateX(-back * 0.5);
    }
    const inPull = p === 'pull' || p === 'peel'; D3.pull.visible = inPull;
    if (inPull) {
      const side = p === 'peel' ? (lg.active ? (ptr && ptr.sx > D3.w / 2 ? 1 : 0) : lg.side) : lg.active ? lg.side : lg.want, sg = side === 0 ? 1 : -1;
      const h = p === 'peel' ? new V3(sg * -0.0, -0.1, 0) : D3.heel(side); let z = D3.bend(side === 0 ? -0.95 : 0.95, lg.lift[0], lg.lift[1], 0, lg.F);
      if (p === 'peel') { const q = D3.shoe.at(0, 0.5); h.set(q[0], q[1] + 0.02, 0.06); z = 0.05 + lg.peel * 0.1; const q2 = D3.heel(side); h.lerp(q2, 1); z = D3.bend(sg * -0.95, 1, 1, lg.peel * 0.35, lg.F); }
      const tgt = new V3(h.x, h.y, h.z + z - 0.02), g = D3.pull.position; if (!D3.pullInit || D3.pullSide !== side) { D3.pullInit = true; D3.pullSide = side; D3.pullT = 0; }
      D3.pullT = Math.min(1, (D3.pullT || 0) + dt * 5); const e = 1 - Math.pow(1 - D3.pullT, 3); g.copy(tgt).add(new V3(0, (1 - e) * 0.25, (1 - e) * 0.45));
      const F = lg.active && !lg.used ? lg.F : 0; swingAng += (F - swingAng) * Math.min(1, dt * 18);
      // 柄は踵の上に立ち、つま先（-Y）・内側へ倒れていく
      D3.pull.rotation.set(-0.42 + swingAng * 1.15, 0, 0); D3.pull.rotateOnWorldAxis(new V3(0, 0, 1), sg * 0.26); D3.pull.rotateOnWorldAxis(new V3(0, 1, 0), -sg * 0.18);
      const open = (1 - e) * 0.22; D3.arms[0].rotation.y = open; D3.arms[1].rotation.y = -open;
      if (lg.active && !lg.used && !ui.calm()) { const tr = (lg.phase === 'peel' ? lg.peel * 0.012 : 0.002) * (F > 0.2 ? 1 : 0); g.x += (Math.random() - 0.5) * tr; g.y += (Math.random() - 0.5) * tr; }
    } else D3.pullInit = false;
  }
  function sounds(dt) {
    const inPull = (lg.phase === 'pull' || lg.phase === 'peel') && lg.active && !lg.used;
    if (!inPull) { A.loopStop('creak'); return; }
    A.loopStart('creak'); const b = lg.band(), x = lg.F / b[1], peel = lg.phase === 'peel' ? lg.peel : 0, inb = lg.F >= b[0];
    A.loopSet('creak', clamp((lg.F - 0.12) * 0.9, 0, 0.75) * (inb ? 1 : 0.5) + peel * 0.25, (0.62 + x * 0.55 + peel * 0.5) * toneOf()); // 力に応じて高く・大きく
    strainShow += (lg.strain - strainShow) * Math.min(1, dt * 12);
    pulse -= dt * (0.6 + lg.F * 1.6 + peel * 3);
    if (pulse <= 0 && lg.F > 0.18) { pulse = 0.1; ui.vib(lg.F > b[1] ? 14 : inb ? 6 + peel * 10 : 3); if (inb && Math.random() < 0.35 + peel * 0.5) A.play('giri', { vol: 0.16 + peel * 0.3, rate: vary(1.2 + x * 0.3 + peel * 0.4) }); if (inb && Math.random() < 0.3 + peel) { D3.dust(D3.heel(lg.side), 1, [0.6, 0.5, 0.4], 0.3); D3.chunk(D3.heel(lg.side), 1, [96, 72, 46], 0.016, 0.5); } }
  }
  function finish() {
    const r = { score: lg.score, chips: lg.chips, forced: lg.forced, quality: lg.score >= 85 ? 2 : lg.score >= 65 ? 1 : 0 };
    St.on = false; A.loopStop('creak'); done(r);
  }

  // ---------- 2D オーバーレイ ----------
  St.draw = function (c) {
    if (!St.on) return;
    D3.render();
    const w = D3.w, h = D3.h, land = w > h && h <= 560;
    if (flash > 0) { c.fillStyle = `rgba(255,240,210,${flash * 0.28})`; c.fillRect(0, 0, w, h); }
    c.lineCap = 'round'; c.textAlign = 'center';
    if (lg.phase === 'clinch' && D3.view === 'clinch') {
      const p = D3.project(D3.cl[lg.idx].p), s = lg.swing, R = 24; const hot = s > 0.8;
      c.lineWidth = 3; c.strokeStyle = 'rgba(255,240,210,0.9)'; c.beginPath(); c.arc(p.x, p.y, R, 0, TAU); c.stroke();
      c.lineWidth = hot ? 5 : 3; c.strokeStyle = hot ? '#9ff59a' : 'rgba(255,200,110,0.85)'; c.beginPath(); c.arc(p.x, p.y, R + (1 - s) * 46, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(255,240,210,0.75)'; c.lineWidth = 2.5; const yo = -R - 12 - Math.sin(time * 6) * 4; c.beginPath(); c.moveTo(p.x - 8, p.y + yo); c.lineTo(p.x, p.y + yo - 9); c.lineTo(p.x + 8, p.y + yo); c.stroke();
      // 進み具合：釘の数
      const n = spec.nails, x0 = w / 2 - (n - 1) * 11, y0 = land ? h - 26 : h - 60; for (let k = 0; k < n; k++) { c.fillStyle = k < lg.idx ? '#ffe39a' : k === lg.idx ? '#fff' : 'rgba(255,255,255,0.28)'; c.beginPath(); c.arc(x0 + k * 22, y0, k === lg.idx ? 6.5 : 5, 0, TAU); c.fill(); }
    }
    const inPull = lg.phase === 'pull' || lg.phase === 'peel'; barA += ((inPull && wait < 0.3 ? 1 : 0) - barA) * 0.15;
    if (barA > 0.02) {
      c.globalAlpha = barA; gauge(c, w, h, land);
      if (wait <= 0 && !lg.active) { // 引く向きの矢印
        const side = lg.want, sg = side === 0 ? 1 : -1, peel = lg.phase === 'peel', bx = peel ? w / 2 : w * (side === 0 ? 0.3 : 0.7), by = h * (land ? 0.42 : 0.55), L0 = Math.min(w, h) * 0.2, t = (time * 0.9) % 1, dx = peel ? 0 : sg * 0.26, dy = 0.966;
        c.strokeStyle = 'rgba(255,240,205,0.5)'; c.lineWidth = 5; c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + dx * L0, by + dy * L0); c.stroke();
        c.fillStyle = `rgba(255,248,230,${0.9 * (1 - t)})`; c.beginPath(); c.arc(bx + dx * L0 * t, by + dy * L0 * t, 15, 0, TAU); c.fill();
        c.save(); c.translate(bx + dx * L0, by + dy * L0); c.rotate(Math.atan2(dy, dx)); c.fillStyle = 'rgba(255,240,205,0.85)'; c.beginPath(); c.moveTo(16, 0); c.lineTo(-4, -11); c.lineTo(-4, 11); c.fill(); c.restore();
      } else if (lg.active && lg.used) { c.font = 'bold 17px sans-serif'; c.fillStyle = '#ffe39a'; c.shadowColor = '#000'; c.shadowBlur = 6; c.fillText(L('離して持ち替え', 'Release & switch'), w / 2, h * (land ? 0.9 : 0.86)); c.shadowBlur = 0; }
      c.globalAlpha = 1;
    }
    if (lg.phase === 'nails' && wait <= 0) {
      const m = D3.nails[lg.left[lg.nail]]; if (m) { const p = D3.project(m.position), y = p.y - 30 - ((time * 40) % 26); c.strokeStyle = '#fff0c8'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(p.x - 10, y + 8); c.lineTo(p.x, y - 3); c.lineTo(p.x + 10, y + 8); c.stroke(); c.lineWidth = 4; c.strokeStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(p.x, p.y, 22, 0, TAU); c.stroke(); c.strokeStyle = '#ffe39a'; c.beginPath(); c.arc(p.x, p.y, 22, -Math.PI / 2, -Math.PI / 2 + TAU * lg.nailOut); c.stroke(); }
    }
    horse(c, w, h, land);
  };
  function gauge(c, w, h, land) { // 力のゲージ（指で隠れない上側）
    const bw = Math.min(300, w * 0.6), bh = 16, x = w / 2 - bw / 2, y = land ? 70 : w > h ? 190 : 196, b = lg.band(), X = (v) => x + clamp(v / 1.05, 0, 1) * bw;
    c.fillStyle = 'rgba(12,8,5,0.72)'; HM.FX.roundRect(c, x - 10, y - 10, bw + 20, bh + 20, 12); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x, y, bw, bh); c.fillStyle = 'rgba(120,235,120,0.85)'; c.fillRect(X(b[0]), y, X(b[1]) - X(b[0]), bh); c.fillStyle = 'rgba(255,130,90,0.5)'; c.fillRect(X(b[1]), y, x + bw - X(b[1]), bh);
    const F = lg.active && !lg.used ? lg.F : 0; c.fillStyle = '#fff'; c.fillRect(X(F) - 2.5, y - 5, 5, bh + 10);
    if (strainShow > 0.02 && lg.active) { c.fillStyle = `rgba(255,110,70,${0.4 + strainShow * 0.6})`; c.fillRect(x, y + bh + 3, bw * clamp(strainShow, 0, 1), 4); }
    // 左右の浮き具合
    const ps = lg.phase === 'peel' ? [['', lg.peel]] : [[L('左踵', 'L heel'), lg.lift[0]], [L('右踵', 'R heel'), lg.lift[1]]], cw = (bw - 10) / ps.length; c.font = 'bold 13px sans-serif'; c.textAlign = 'left';
    ps.forEach(([nm, v], k) => { const px = x + k * (cw + 10), py = y + bh + 18; c.fillStyle = 'rgba(12,8,5,0.6)'; c.fillRect(px - 2, py - 3, cw, 22); const tw = nm ? 50 : 4; c.fillStyle = k === lg.want && nm && !lg.active ? '#ffe39a' : '#e8d8b8'; c.fillText(nm, px + 4, py + 13); c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(px + tw, py + 4, cw - tw - 8, 8); c.fillStyle = '#ffcf70'; c.fillRect(px + tw, py + 4, (cw - tw - 8) * clamp(v, 0, 1), 8); }); c.textAlign = 'center';
  }
  // 馬の様子：落ち着いて、外れると気持ちよさそうに目を細める
  function horse(c, w, h, land) {
    const s = land ? 0.82 : 0.9, x = land ? 92 : w - 62, y = land ? h - 60 : h - 150; blink -= 1 / 60; if (blink < -0.12) blink = 1.6 + Math.random() * 2.4;
    const calm = ui.calm(), t = time, sp = ui.horse().species, coat0 = sp.id === 'golem' ? '#77736b' : sp.id === 'slime' ? '#5ac878' : ui.horse().coat, lit = parseInt(coat0.slice(1), 16), lum = Math.max(lit >> 16 & 255, lit >> 8 & 255, lit & 255), coat = lum < 110 ? '#' + [lit >> 16 & 255, lit >> 8 & 255, lit & 255].map(v => Math.min(255, Math.round(v * 115 / lum)).toString(16).padStart(2, '0')).join('') : coat0, sh = HM.FX.shade;
    c.save(); c.translate(x, y); const bgG = c.createRadialGradient(-16, -18, 4, 0, 0, 54 * s); bgG.addColorStop(0, 'rgba(196,150,92,0.95)'); bgG.addColorStop(1, 'rgba(70,46,26,0.92)'); c.fillStyle = bgG; c.beginPath(); c.arc(0, 0, 54 * s, 0, TAU); c.fill(); c.strokeStyle = 'rgba(224,178,94,0.5)'; c.lineWidth = 2; c.stroke(); c.beginPath(); c.arc(0, 0, 53 * s, 0, TAU); c.clip();
    c.scale(s, s); c.translate(-4, 10 + Math.sin(t * 1.5) * 1.4); c.rotate(-0.05 + mood * 0.13 + (calm ? 0 : moodPop * 0.06 * Math.sin(t * 7)));
    const g = c.createLinearGradient(-30, -50, 30, 40); g.addColorStop(0, sh(coat, 1.25)); g.addColorStop(1, sh(coat, 0.6));
    // 首
    c.fillStyle = sh(coat, 0.62); c.beginPath(); c.moveTo(-14, -30); c.bezierCurveTo(-46, -20, -60, 20, -62, 60); c.lineTo(10, 60); c.bezierCurveTo(-2, 30, 2, 10, 8, 0); c.fill();
    // たてがみ
    c.fillStyle = sh(coat, 0.3); c.beginPath(); c.moveTo(-8, -40); c.bezierCurveTo(-40, -36, -58, 0, -66, 50); c.lineTo(-50, 50); c.bezierCurveTo(-44, 10, -34, -8, -14, -22); c.fill();
    const ear = (ex, flick) => { c.save(); c.translate(ex, -38); c.rotate(-0.12 + flick); c.fillStyle = g; c.beginPath(); c.moveTo(-6, 4); c.quadraticCurveTo(-8, -14, 1, -24); c.quadraticCurveTo(9, -12, 7, 4); c.fill(); c.fillStyle = sh(coat, 0.45); c.beginPath(); c.moveTo(-1, 2); c.quadraticCurveTo(-2, -10, 1, -17); c.quadraticCurveTo(5, -9, 4, 2); c.fill(); c.restore(); };
    ear(-12, -0.25 * mood + Math.max(0, Math.sin(t * 2.3) - 0.9) * 2); ear(1, -0.15 * mood - Math.max(0, Math.sin(t * 1.7 + 1) - 0.92) * 2.5);
    // 頭
    c.fillStyle = g; c.beginPath(); c.moveTo(-16, -36); c.bezierCurveTo(0, -44, 14, -36, 20, -20); c.bezierCurveTo(28, 0, 40, 14, 44, 26); c.bezierCurveTo(47, 38, 36, 46, 25, 41); c.bezierCurveTo(14, 37, 8, 24, 0, 20); c.bezierCurveTo(-14, 14, -24, 0, -24, -16); c.bezierCurveTo(-24, -26, -22, -32, -16, -36); c.fill();
    c.fillStyle = sh(coat, 0.42, 0.75); c.beginPath(); c.ellipse(35, 33, 11, 9.5, 0.5, 0, TAU); c.fill();
    const br = 1 + 0.25 * Math.sin(t * 1.5); c.fillStyle = 'rgba(10,6,4,0.8)'; c.beginPath(); c.ellipse(39, 28, 2.4 * br, 3.6, 0.6, 0, TAU); c.fill(); c.strokeStyle = 'rgba(20,12,8,0.6)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(33, 42); c.quadraticCurveTo(26, 38 + mood * 2, 22, 34 - mood * 2); c.stroke();
    // 目：気持ちよくなるほど細くなる
    const open = blink < 0 ? 0 : clamp(1 - mood * 0.85, 0.08, 1); c.fillStyle = '#140b07'; c.beginPath(); c.ellipse(6, -16, 4.6, 4.4 * open + 0.4, 0.35, 0, TAU); c.fill(); if (open > 0.3) { c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.arc(7.4, -17.4, 1.2, 0, TAU); c.fill(); }
    c.strokeStyle = sh(coat, 0.28); c.lineWidth = 1.8; c.beginPath(); c.moveTo(0.5, -17); c.quadraticCurveTo(5, -22 + (1 - open) * 4, 12, -15); c.stroke();
    if (sp.id === 'unicorn') { c.fillStyle = '#f0e2b4'; c.beginPath(); c.moveTo(6, -38); c.lineTo(34, -64); c.lineTo(15, -32); c.fill(); } if (sp.id === 'dragon') { c.fillStyle = '#2a0c08'; c.beginPath(); c.moveTo(-10, -38); c.lineTo(-30, -60); c.lineTo(-2, -42); c.fill(); }
    if (moodPop > 0) { c.fillStyle = `rgba(255,250,240,${moodPop * 0.5})`; for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(50 + k * 5 + (1 - moodPop) * 16, 26 - k * 3, 4 + k + (1 - moodPop) * 6, 0, TAU); c.fill(); } }
    c.restore();
    if (moodPop > 0.2 || mood > 0.9) { c.font = 'bold 14px sans-serif'; c.fillStyle = '#ffe8c0'; c.shadowColor = '#000'; c.shadowBlur = 5; c.fillText(L('ふぅ…', 'Ahh...'), x, y - 54 * s - 8); c.shadowBlur = 0; }
  }
})(window.HM);
