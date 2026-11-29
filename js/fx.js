'use strict';
/* 背景・脚・手と道具・パーティクル・側面ビュー（すべて手続き描画） */
(function (HM) {
  const FX = HM.FX = {};
  const TAU = Math.PI * 2;

  // ---------- 納屋の背景 ----------
  FX.drawBarn = function (c, w, h) {
    const rnd = HM.rng(42), nz = new HM.Noise(7);
    c.fillStyle = '#140f0b'; c.fillRect(0, 0, w, h);
    // 板壁
    const pw = Math.max(38, w / 9);
    for (let x = -rnd() * pw, k = 0; x < w; x += pw, k++) {
      const base = 34 + rnd() * 16;
      const g = c.createLinearGradient(x, 0, x + pw, 0);
      g.addColorStop(0, `rgb(${base * 1.25 | 0},${base * 0.9 | 0},${base * 0.62 | 0})`);
      g.addColorStop(0.5, `rgb(${base * 1.4 | 0},${base | 0},${base * 0.68 | 0})`);
      g.addColorStop(1, `rgb(${base * 1.1 | 0},${base * 0.8 | 0},${base * 0.55 | 0})`);
      c.fillStyle = g; c.fillRect(x + 1.5, 0, pw - 3, h);
      // 木目
      c.strokeStyle = 'rgba(15,9,5,0.35)'; c.lineWidth = 1;
      for (let j = 0; j < 7; j++) {
        const gx = x + 4 + rnd() * (pw - 8);
        c.beginPath();
        for (let y = 0; y <= h; y += 12) { const xx = gx + (nz.n(gx * 0.05, y * 0.01) - 0.5) * 10; y === 0 ? c.moveTo(xx, y) : c.lineTo(xx, y); }
        c.stroke();
      }
      // 節
      if (rnd() < 0.6) { const kx = x + pw * (0.3 + rnd() * 0.4), ky = rnd() * h * 0.6; const kg = c.createRadialGradient(kx, ky, 1, kx, ky, 8); kg.addColorStop(0, 'rgba(20,10,4,0.7)'); kg.addColorStop(1, 'rgba(20,10,4,0)'); c.fillStyle = kg; c.beginPath(); c.ellipse(kx, ky, 5, 9, 0, 0, TAU); c.fill(); }
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 1.5, 0, 3, h);
    }
    // 横梁
    const by = h * 0.16;
    const bg = c.createLinearGradient(0, by - 14, 0, by + 14); bg.addColorStop(0, '#2b1d12'); bg.addColorStop(0.5, '#4a3320'); bg.addColorStop(1, '#22160d');
    c.fillStyle = bg; c.fillRect(0, by - 14, w, 28);
    // 吊るした蹄鉄
    for (let k = 0; k < 3; k++) {
      const hx = w * (0.62 + k * 0.11), hy = by + 30 + (k % 2) * 6;
      c.strokeStyle = '#1a1512'; c.lineWidth = 1; c.beginPath(); c.moveTo(hx, by + 8); c.lineTo(hx, hy - 10); c.stroke();
      c.lineWidth = 7; c.strokeStyle = '#3e3b39'; c.beginPath(); c.arc(hx, hy + 6, 11, Math.PI * 1.15, Math.PI * 1.85 + Math.PI, false); c.stroke();
      c.lineWidth = 2; c.strokeStyle = 'rgba(160,150,140,0.35)'; c.beginPath(); c.arc(hx - 1, hy + 5, 11, Math.PI * 1.2, Math.PI * 1.6); c.stroke();
    }
    // 床の藁
    const fy = h * 0.8;
    const fg = c.createLinearGradient(0, fy - 40, 0, h); fg.addColorStop(0, 'rgba(60,44,22,0)'); fg.addColorStop(0.3, '#3d2e17'); fg.addColorStop(1, '#2a1f10');
    c.fillStyle = fg; c.fillRect(0, fy - 40, w, h - fy + 40);
    for (let k = 0; k < w * 1.6; k++) {
      const x = rnd() * w, y = fy - 20 + rnd() * (h - fy + 20), a = rnd() * Math.PI, l = 6 + rnd() * 22;
      const v = 120 + rnd() * 90;
      c.strokeStyle = `rgba(${v | 0},${v * 0.8 | 0},${v * 0.42 | 0},${0.35 + rnd() * 0.5})`; c.lineWidth = 0.8 + rnd();
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.4); c.stroke();
    }
    // 作業灯
    const lg = c.createRadialGradient(w * 0.18, -h * 0.02, 4, w * 0.18, -h * 0.02, h * 0.75);
    lg.addColorStop(0, 'rgba(255,196,120,0.42)'); lg.addColorStop(0.35, 'rgba(255,170,90,0.14)'); lg.addColorStop(1, 'rgba(255,160,80,0)');
    c.fillStyle = lg; c.fillRect(0, 0, w, h);
    // 革エプロン（膝）
    const ax = w * 0.5, ay = h * 0.66, aw = Math.min(w * 0.62, h * 0.4), ah = h * 0.5;
    const ag = c.createRadialGradient(ax - aw * 0.2, ay - ah * 0.2, 10, ax, ay, aw * 1.2);
    ag.addColorStop(0, '#7a5a40'); ag.addColorStop(0.6, '#5a3f2a'); ag.addColorStop(1, '#2d1f14');
    c.fillStyle = ag;
    c.beginPath(); c.ellipse(ax, ay + ah * 0.25, aw, ah * 0.75, 0, Math.PI, TAU); c.lineTo(ax + aw, h); c.lineTo(ax - aw, h); c.closePath(); c.fill();
    // スエードの質感
    if (!FX.grain) { const g = document.createElement("canvas"); g.width = g.height = 96; const gc = g.getContext("2d"); const id = gc.createImageData(96, 96); for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (HM.hash2(i >> 2, 3, 11) - 0.5) * 120; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } gc.putImageData(id, 0, 0); FX.grain = g; }
    c.save(); c.globalAlpha = 0.07; c.globalCompositeOperation = "overlay"; c.fillStyle = c.createPattern(FX.grain, "repeat"); c.fillRect(0, 0, w, h); c.restore();
    c.setLineDash([5, 5]); c.strokeStyle = 'rgba(30,18,10,0.6)'; c.lineWidth = 1.5;
    c.beginPath(); c.ellipse(ax, ay + ah * 0.25, aw - 9, ah * 0.75 - 9, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    c.setLineDash([]);
    // ビネット
    const vg = c.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.3, w / 2, h * 0.5, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.72)');
    c.fillStyle = vg; c.fillRect(0, 0, w, h);
  };

  // ---------- 脚（繋と毛）: 蹄ローカル座標でキャッシュ ----------
  FX.makeLeg = function (hoof, coat) {
    const W = hoof.W, H = hoof.H, K = hoof.K || 1, S = 2 / K;
    const X0 = -0.35 * W, Y0 = -1.3 * H, CW = 1.7 * W, CH = 1.85 * H;
    const cv = document.createElement('canvas');
    cv.width = Math.round(CW * S); cv.height = Math.round(CH * S);
    const c = cv.getContext('2d');
    c.scale(S, S); c.translate(-X0, -Y0);
    const rnd = HM.rng(hoof.spec.seed + 5);
    let y0 = 1e9, minx = 1e9, maxx = -1e9;
    hoof.digits.forEach(d => { y0 = Math.min(y0, d.cy - d.sc * 0.8); minx = Math.min(minx, d.cx - d.sc * d.ax * 0.8); maxx = Math.max(maxx, d.cx + d.sc * d.ax * 0.8); });
    const cx = (minx + maxx) / 2, lw = (maxx - minx) / 2 * 1.02;
    const draft = hoof.spec.sp.id === 'draft';
    // 底面から見ると脚は奥へ向かって短縮される：踵の奥にある毛の塊として描く
    const cy = y0 - lw * 0.3;
    const sh = c.createLinearGradient(0, cy, 0, cy - lw * 2.4);
    sh.addColorStop(0, shade(coat, 0.5, 0.95)); sh.addColorStop(1, shade(coat, 0.2, 0));
    c.fillStyle = sh; c.beginPath(); c.ellipse(cx, cy - lw * 0.7, lw * 0.9, lw * 1.5, 0, 0, TAU); c.fill();
    const g = c.createRadialGradient(cx - lw * 0.25, cy - lw * 0.3, lw * 0.1, cx, cy, lw * 1.1);
    g.addColorStop(0, shade(coat, 1.15)); g.addColorStop(0.65, shade(coat, 0.7)); g.addColorStop(1, shade(coat, 0.3, 0));
    c.fillStyle = g; c.beginPath(); c.ellipse(cx, cy, lw * 1.1, lw * 0.85, 0, 0, TAU); c.fill();
    const nh = draft ? 1600 : 900;
    for (let k = 0; k < nh; k++) {
      const a = rnd() * TAU, r0 = Math.sqrt(rnd()) * lw * 0.85;
      const x = cx + Math.cos(a) * r0, y = cy + Math.sin(a) * r0 * 0.75;
      let dx = Math.cos(a) * 0.7, dy = Math.sin(a) * 0.5 + 0.55; const dl = Math.hypot(dx, dy); dx /= dl; dy /= dl;
      const len = (8 + rnd() * (draft ? 34 : 24) * (0.4 + r0 / lw)) * K;
      c.strokeStyle = shade(coat, 0.4 + rnd() * 0.95, 0.3 + rnd() * 0.5); c.lineWidth = (0.5 + rnd() * 0.8) * K;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + dx * len * 0.5 + (rnd() - 0.5) * 5, y + dy * len * 0.5, x + dx * len, y + dy * len); c.stroke();
    }
    for (let k = 0; k < (draft ? 420 : 200); k++) {
      const x = cx + (rnd() - 0.5) * lw * 1.9, y = y0 + rnd() * 12 * K;
      c.strokeStyle = shade(coat, 0.35 + rnd() * 0.6, 0.75); c.lineWidth = 0.6 * K;
      c.beginPath(); c.moveTo(x, y - 14 * K); c.quadraticCurveTo(x + (rnd() - 0.5) * 8 * K, y, x + (rnd() - 0.5) * 6 * K, y + (6 + rnd() * (draft ? 34 : 12)) * K); c.stroke();
    }
    return { cv, S, X0, Y0, CW, CH };
  };
  function shade(hex, k, a) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 255) * k) | 0, g = Math.min(255, ((n >> 8) & 255) * k) | 0, b = Math.min(255, (n & 255) * k) | 0;
    return a != null ? `rgba(${r},${g},${b},${a})` : `rgb(${r},${g},${b})`;
  }
  FX.shade = shade;

  FX.drawUnder = function (c, view, hoof, leg) {
    const W = hoof.W, H = hoof.H;
    c.save();
    c.translate(view.cx, view.cy); c.rotate(view.rot); c.scale(view.scale, view.scale);
    c.save();
    c.translate(10, 18);
    const sg = c.createRadialGradient(0, 30, 20, 0, 30, W * 0.62);
    sg.addColorStop(0, 'rgba(0,0,0,0.55)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sg; c.beginPath(); c.ellipse(0, 30, W * 0.6, H * 0.55, 0, 0, TAU); c.fill();
    c.restore();
    c.translate(-W / 2, -H / 2);
    c.drawImage(leg.cv, leg.X0, leg.Y0, leg.CW, leg.CH);
    c.restore();
  };

  // ---------- 手袋（蹄を押さえる手） ----------
  FX.drawHoldingGlove = function (c, view, hoof) {
    const d = hoof.digits[hoof.digits.length - 1];
    c.save();
    c.translate(view.cx, view.cy); c.rotate(view.rot); c.scale(view.scale, view.scale);
    c.translate(-hoof.W / 2, -hoof.H / 2);
    const gx = d.cx + d.sc * d.ax * 1.1, gy = d.cy - d.sc * 0.6;
    c.translate(gx, gy); c.rotate(-0.5);
    glove(c, 0, 0, 0.85 * (hoof.K || 1), true);
    c.restore();
  };

  function glove(c, x, y, s, fingersLeft) {
    c.save(); c.translate(x, y); c.scale(s, s);
    // 袖口
    c.fillStyle = '#2a3346'; roundRect(c, 14, -16, 34, 34, 8); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.08)'; roundRect(c, 16, -14, 30, 6, 3); c.fill();
    // 手の甲
    const g = c.createLinearGradient(-20, -18, 20, 20); g.addColorStop(0, '#e9e4d8'); g.addColorStop(1, '#a9a294');
    c.fillStyle = g; c.strokeStyle = 'rgba(60,50,40,0.6)'; c.lineWidth = 1.2;
    c.beginPath(); c.ellipse(0, 0, 22, 18, 0, 0, TAU); c.fill(); c.stroke();
    // 指
    for (let k = 0; k < 4; k++) {
      const fy = -12 + k * 8;
      c.beginPath(); roundRect(c, fingersLeft ? -36 : 8, fy - 3.5, 28, 8, 4); c.fill(); c.stroke();
    }
    c.strokeStyle = 'rgba(90,80,70,0.5)'; c.beginPath(); c.moveTo(-6, -10); c.lineTo(-8, 10); c.stroke();
    c.restore();
  }
  FX.glove = glove;
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  FX.roundRect = roundRect;

  // ---------- 道具の描画（先端が (0,0)） ----------
  FX.drawTool = function (c, tool, x, y, ang, opt) {
    opt = opt || {};
    c.save(); c.translate(x, y); c.rotate(ang);
    const s = opt.scale || 1; c.scale(s, s);
    if (tool === 'pick') {
      c.strokeStyle = '#c9ccd2'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-4, -16, 10, -22); c.lineTo(46, -40); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(12, -23); c.lineTo(44, -40); c.stroke();
      c.fillStyle = '#b8282a'; c.save(); c.translate(46, -40); c.rotate(-0.48); roundRect(c, 0, -7, 62, 14, 6); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(c, 4, -5, 54, 4, 2); c.fill(); c.restore();
      if (!opt.icon) glove(c, 78, -62, 0.8, false);
    } else if (tool === 'knife') {
      // 鉤状の刃
      c.fillStyle = '#c3c7cc'; c.strokeStyle = '#6b6f75'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(-6, 4); c.quadraticCurveTo(-10, -6, -2, -10); c.lineTo(46, -22); c.lineTo(48, -12); c.lineTo(6, -2); c.quadraticCurveTo(0, 0, 2, 6); c.closePath(); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.moveTo(0, -8); c.lineTo(44, -20); c.stroke();
      // 柄
      const g = c.createLinearGradient(46, -30, 60, 0); g.addColorStop(0, '#4a2a1c'); g.addColorStop(1, '#22120b');
      c.fillStyle = g; c.save(); c.translate(46, -17); c.rotate(-0.28); roundRect(c, 0, -9, 78, 18, 9); c.fill();
      c.fillStyle = '#d8d2c4'; c.beginPath(); c.arc(18, 0, 2.6, 0, TAU); c.arc(46, 0, 2.6, 0, TAU); c.fill(); c.restore();
      if (!opt.icon) glove(c, 98, -40, 0.85, false);
    } else if (tool === 'nipper') {
      const open = (1 - HM.clamp(opt.charge || 0, 0, 1)) * 0.42 + 0.03;
      for (const sgn of [-1, 1]) {
        c.save(); c.rotate(sgn * open);
        c.fillStyle = '#8f949b'; c.strokeStyle = '#4c5056'; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(-2, sgn * 2); c.quadraticCurveTo(8, sgn * 16, 26, sgn * 10); c.lineTo(130, sgn * 9); c.lineTo(130, sgn * 3); c.lineTo(26, sgn * 4); c.quadraticCurveTo(12, sgn * 6, 4, 0); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#b02a26'; roundRect(c, 112, sgn > 0 ? 2 : -11, 70, 9, 4); c.fill();
        c.restore();
      }
      c.fillStyle = '#5c6067'; c.beginPath(); c.arc(24, 0, 5, 0, TAU); c.fill();
      c.fillStyle = '#d4d7dc'; c.fillRect(-3, -1, 6, 2);
      if (!opt.icon) glove(c, 160, 0, 0.9, false);
    } else if (tool === 'rasp') {
      c.globalAlpha = opt.icon ? 1 : 0.62;
      const L = 170, Wd = 26;
      const g = c.createLinearGradient(0, -Wd / 2, 0, Wd / 2); g.addColorStop(0, '#9aa0a6'); g.addColorStop(0.5, '#c7ccd1'); g.addColorStop(1, '#7c8187');
      c.fillStyle = g; roundRect(c, -L / 2, -Wd / 2, L, Wd, 3); c.fill();
      c.fillStyle = 'rgba(40,42,46,0.7)';
      for (let xx = -L / 2 + 5; xx < L / 2 - 4; xx += 6) for (let yy = -Wd / 2 + 4; yy < Wd / 2 - 2; yy += 5) { c.beginPath(); c.arc(xx + ((yy / 5) & 1) * 3, yy, 1.1, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
      c.fillStyle = '#b8282a'; roundRect(c, L / 2, -8, 60, 16, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.2)'; roundRect(c, L / 2 + 4, -6, 50, 4, 2); c.fill();
      if (!opt.icon) glove(c, L / 2 + 40, 0, 0.85, false);
    } else if (tool === 'oil') {
      c.fillStyle = '#2b2018'; roundRect(c, -14, -8, 28, 16, 4); c.fill();
      c.fillStyle = '#d9b26a';
      for (let k = -12; k <= 12; k += 2) { c.fillRect(k - 0.6, -2, 1.2, -10 + Math.abs(k) * 0.2); }
      c.save(); c.translate(0, -8); c.rotate(-0.4);
      c.fillStyle = '#8a5a34'; roundRect(c, -5, -70, 10, 66, 5); c.fill(); c.restore();
      c.fillStyle = 'rgba(30,20,10,0.8)'; c.beginPath(); c.ellipse(0, 4, 13, 5, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,230,160,0.5)'; c.beginPath(); c.ellipse(-4, 2, 5, 1.6, 0, 0, TAU); c.fill();
      if (!opt.icon) glove(c, 30, -70, 0.8, false);
    } else if (tool === 'brush') {
      // 蹄ブラシ：木の台＋硬いナイロン毛（毛先が接点）
      const wob = opt.wob || 0;
      c.fillStyle = '#6b4526'; roundRect(c, -26, -30, 52, 14, 5); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.15)'; roundRect(c, -24, -29, 48, 3, 2); c.fill();
      for (let k = -22; k <= 22; k += 2.2) {
        const bend = wob * 4 * (0.6 + ((k * 7) % 5) / 10);
        c.strokeStyle = k % 4.4 < 2.2 ? '#d8cdb0' : '#b8ac8e'; c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(k, -16); c.quadraticCurveTo(k + bend * 0.4, -8, k + bend, 0); c.stroke();
      }
      c.fillStyle = '#8a5a34'; c.save(); c.translate(0, -30); c.rotate(-0.15); roundRect(c, -7, -56, 14, 56, 6); c.fill(); c.restore();
      if (!opt.icon) glove(c, 6, -66, 0.8, false);
    } else if (tool === 'water') {
      c.fillStyle = '#d8c25a'; roundRect(c, -22, -16, 44, 30, 9); c.fill();
      c.fillStyle = 'rgba(120,100,40,0.5)';
      for (let k = 0; k < 14; k++) { c.beginPath(); c.arc(-16 + (k * 7) % 32, -10 + ((k * 5) % 24), 1.8, 0, TAU); c.fill(); }
      c.fillStyle = 'rgba(120,190,255,0.8)'; for (let k = 0; k < 3; k++) { c.beginPath(); c.ellipse(-10 + k * 10, 20 + k % 2 * 4, 2.5, 4, 0, 0, TAU); c.fill(); }
      if (!opt.icon) glove(c, 18, -26, 0.8, false);
    }
    c.restore();
  };

  FX.toolIcon = function (tool, size) {
    const cv = document.createElement('canvas'); const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = cv.height = size * dpr; cv.style.width = cv.style.height = size + 'px';
    const c = cv.getContext('2d'); c.scale(dpr, dpr);
    const sc = { pick: 0.4, knife: 0.36, nipper: 0.24, rasp: 0.2, oil: 0.5, water: 0.62, brush: 0.55 }[tool];
    const pos = { pick: [size * 0.24, size * 0.82, 0], knife: [size * 0.18, size * 0.72, 0], nipper: [size * 0.12, size * 0.88, -0.75], rasp: [size * 0.35, size * 0.65, -0.75], oil: [size * 0.5, size * 0.7, 0.4], water: [size * 0.5, size * 0.48, 0], brush: [size * 0.5, size * 0.82, 0] }[tool];
    FX.drawTool(c, tool, pos[0], pos[1], pos[2], { icon: true, scale: sc, charge: 0.2 });
    return cv;
  };

  // ---------- パーティクル ----------
  class Particles {
    constructor() { this.list = []; this.max = 600; }
    add(p) { if (this.list.length >= this.max) this.list.shift(); p.age = 0; this.list.push(p); }
    emit(type, x, y, n, opt) {
      opt = opt || {};
      for (let k = 0; k < n; k++) {
        const a = Math.random() * TAU, sp = Math.random();
        const base = { type, x: x + (Math.random() - 0.5) * (opt.spread || 6), y: y + (Math.random() - 0.5) * (opt.spread || 6), rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12 };
        if (type === 'dust') Object.assign(base, { vx: (Math.random() - 0.5) * 60 + (opt.vx || 0) * 0.2, vy: -20 - Math.random() * 60, life: 1 + Math.random() * 1.6, size: 0.8 + Math.random() * 2.2, g: 18, drag: 2.2, col: opt.col || [238, 232, 220] });
        else if (type === 'shaving') Object.assign(base, { vx: (opt.vx || 0) * 0.5 + (Math.random() - 0.5) * 90, vy: -80 - Math.random() * 120 + (opt.vy || 0) * 0.3, life: 1.4, size: 6 + Math.random() * 10, g: 620, drag: 0.6, col: opt.col || [226, 214, 182], curl: 0.35 + Math.random() * 0.55 });
        else if (type === 'chip') Object.assign(base, { vx: Math.cos(a) * (80 + sp * 200) + (opt.vx || 0), vy: -160 - sp * 220, life: 1.6, size: 5 + Math.random() * 9, g: 900, drag: 0.3, col: opt.col || [70, 66, 66], col2: opt.col2 || [210, 200, 175], vr: (Math.random() - 0.5) * 22 });
        else if (type === 'clod') Object.assign(base, { vx: (opt.vx || 0) * 0.3 + (Math.random() - 0.5) * 120, vy: -60 - Math.random() * 140, life: 1.4, size: 2 + Math.random() * 5, g: 800, drag: 0.4, col: Math.random() < 0.22 ? [196, 166, 96] : [74 + Math.random() * 20, 56, 38], straw: Math.random() < 0.18 });
        else if (type === 'spark') Object.assign(base, { vx: Math.cos(a) * (150 + sp * 300), vy: Math.sin(a) * (150 + sp * 300) - 100, life: 0.25 + Math.random() * 0.3, size: 1.5, g: 500, drag: 1.5, add: true, col: [255, 190 + Math.random() * 60 | 0, 90] });
        else if (type === 'glitter') Object.assign(base, { vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 70, life: 1 + Math.random() * 1.2, size: 2 + Math.random() * 3, g: -10, drag: 1.2, add: true, hue: Math.random() * 360 });
        else if (type === 'steam') Object.assign(base, { vx: (Math.random() - 0.5) * 30, vy: -40 - Math.random() * 40, life: 1 + Math.random(), size: 8 + Math.random() * 10, g: -20, drag: 1, col: [230, 236, 240] });
        else if (type === 'rock') Object.assign(base, { vx: Math.cos(a) * (60 + sp * 180), vy: -150 - sp * 200, life: 1.8, size: 6 + Math.random() * 14, g: 950, drag: 0.2, col: [120 + Math.random() * 30 | 0, 116, 108] });
        else if (type === 'goo') Object.assign(base, { vx: (Math.random() - 0.5) * 100, vy: -60 - Math.random() * 100, life: 1.2, size: 3 + Math.random() * 4, g: 700, drag: 0.5, col: opt.col || [110, 220, 140] });
        else if (type === 'ring') Object.assign(base, { vx: 0, vy: 0, life: 0.5, size: opt.size || 20, g: 0, drag: 0, col: opt.col || [255, 255, 255] });
        this.add(base);
      }
    }
    update(dt) {
      const L = this.list;
      for (let i = L.length - 1; i >= 0; i--) {
        const p = L[i];
        p.age += dt;
        if (p.age >= p.life) { L.splice(i, 1); continue; }
        p.vx -= p.vx * p.drag * dt; p.vy -= p.vy * p.drag * dt; p.vy += p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      }
    }
    draw(c) {
      for (const p of this.list) {
        const t = p.age / p.life, al = 1 - t;
        if (p.add) c.globalCompositeOperation = 'lighter';
        const col = p.col;
        if (p.type === 'dust') { c.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${al * 0.75})`; c.beginPath(); c.arc(p.x, p.y, p.size * (1 + t * 0.6), 0, TAU); c.fill(); }
        else if (p.type === 'shaving') {
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
          c.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${Math.min(1, al * 2)})`; c.lineWidth = 2.4; c.lineCap = 'round';
          c.beginPath(); c.arc(0, 0, p.size * 0.5, 0, p.curl * Math.PI); c.stroke();
          c.strokeStyle = `rgba(255,255,255,${al * 0.5})`; c.lineWidth = 0.8; c.beginPath(); c.arc(0, 0, p.size * 0.5 - 0.8, 0, p.curl * Math.PI * 0.8); c.stroke();
          c.restore();
        } else if (p.type === 'chip' || p.type === 'rock') {
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
          const s = p.size;
          c.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${Math.min(1, al * 2)})`;
          c.beginPath();
          if (p.type === 'chip') { c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * 0.9, s, 0); c.quadraticCurveTo(0, -s * 0.35, -s, 0); }
          else { c.moveTo(-s, -s * 0.3); c.lineTo(-s * 0.2, -s * 0.8); c.lineTo(s * 0.9, -s * 0.4); c.lineTo(s * 0.6, s * 0.6); c.lineTo(-s * 0.5, s * 0.7); }
          c.closePath(); c.fill();
          if (p.col2) { c.fillStyle = `rgba(${p.col2[0]},${p.col2[1]},${p.col2[2]},${Math.min(1, al * 2)})`; c.beginPath(); c.moveTo(-s * 0.8, -0.5); c.quadraticCurveTo(0, -s * 0.45, s * 0.8, -0.5); c.quadraticCurveTo(0, -s * 0.15, -s * 0.8, -0.5); c.fill(); }
          c.restore();
        } else if (p.type === 'clod') {
          c.fillStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${Math.min(1, al * 2)})`;
          if (p.straw) { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-p.size * 2, -0.8, p.size * 4, 1.6); c.restore(); }
          else { c.beginPath(); c.arc(p.x, p.y, p.size, 0, TAU); c.fill(); }
        } else if (p.type === 'spark') {
          c.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${al})`; c.lineWidth = 1.6;
          c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); c.stroke();
        } else if (p.type === 'glitter') {
          c.fillStyle = `hsla(${p.hue},100%,75%,${al})`;
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
          const s = p.size * (0.6 + 0.4 * Math.sin(p.age * 20));
          c.beginPath(); for (let k = 0; k < 4; k++) { c.lineTo(Math.cos(k * Math.PI / 2) * s * 2, Math.sin(k * Math.PI / 2) * s * 2); c.lineTo(Math.cos(k * Math.PI / 2 + Math.PI / 4) * s * 0.5, Math.sin(k * Math.PI / 2 + Math.PI / 4) * s * 0.5); } c.closePath(); c.fill();
          c.restore();
        } else if (p.type === 'steam') {
          const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * (1 + t * 2));
          g.addColorStop(0, `rgba(240,244,248,${al * 0.35})`); g.addColorStop(1, 'rgba(240,244,248,0)');
          c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.size * (1 + t * 2), 0, TAU); c.fill();
        } else if (p.type === 'goo') {
          c.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${al * 0.9})`; c.beginPath(); c.ellipse(p.x, p.y, p.size, p.size * 1.3, 0, 0, TAU); c.fill();
        } else if (p.type === 'ring') {
          c.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${al * 0.8})`; c.lineWidth = 3 * al;
          c.beginPath(); c.arc(p.x, p.y, p.size * (0.5 + t), 0, TAU); c.stroke();
        }
        c.globalCompositeOperation = 'source-over';
      }
    }
  }
  FX.Particles = Particles;

  // ---------- 側面ビュー ----------
  // info: {wallCol, ringK, toeEx, heelEx, flare, oil, coat, len, crack, pearl, trimmed}
  FX.drawSide = function (c, w, h, info, t) {
    c.save();
    const s = Math.min(w * 0.5, h * 0.34) * (0.85 + 0.15 * (info.size || 1));
    const cx = w * 0.5, G = h * (info.gy || 0.66) + Math.sin(t * 1.3) * 2;
    const ext = s * info.toeEx * 2.2, hext = s * info.heelEx * 1.6, fl = s * info.flare * 0.35;
    const toeAng = (52 - info.toeEx * 40) * Math.PI / 180; // 伸びるとつま先が寝る
    const T = { x: cx + s * 0.5 + ext * 0.8, y: G };
    const Lt = s * 0.78 + ext;
    const Ct = { x: T.x - Math.cos(toeAng) * Lt, y: G - Math.sin(toeAng) * Lt };
    const Hg = { x: cx - s * 0.5, y: G };
    const Ht = { x: Hg.x + s * 0.06, y: G - s * 0.32 - hext };
    // 地面の影
    const sg = c.createRadialGradient(cx, G + 4, 4, cx, G + 4, s * 0.9);
    sg.addColorStop(0, 'rgba(0,0,0,0.6)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sg; c.beginPath(); c.ellipse(cx, G + 4, s * 0.95, s * 0.12, 0, 0, TAU); c.fill();
    // 繋〜球節〜管（蹄‐繋軸に沿って）
    const ax = -Math.cos(toeAng), ay = -Math.sin(toeAng);
    const pBase = { x: (Ct.x + Ht.x) / 2 + s * 0.02, y: (Ct.y + Ht.y) / 2 - s * 0.02 };
    const fet = { x: pBase.x + ax * s * 0.62, y: pBase.y + ay * s * 0.62 };
    const lg = c.createLinearGradient(fet.x - s * 0.4, 0, fet.x + s * 0.4, 0);
    lg.addColorStop(0, shade(info.coat, 0.55)); lg.addColorStop(0.45, shade(info.coat, 1.15)); lg.addColorStop(1, shade(info.coat, 0.6));
    c.fillStyle = lg;
    c.beginPath();
    c.moveTo(Ht.x - s * 0.04, Ht.y + 2);
    c.quadraticCurveTo(fet.x - s * 0.36, fet.y + s * 0.2, fet.x - s * 0.3, fet.y);
    c.quadraticCurveTo(fet.x - s * 0.34, fet.y - s * 0.22, fet.x - s * 0.18, fet.y - s * 0.4);
    c.lineTo(fet.x - s * 0.14, -10); c.lineTo(fet.x + s * 0.16, -10);
    c.lineTo(fet.x + s * 0.17, fet.y - s * 0.28);
    c.quadraticCurveTo(fet.x + s * 0.24, fet.y + s * 0.02, Ct.x + s * 0.02, Ct.y + 2);
    c.closePath(); c.fill();
    // 蹄壁
    const wc = info.wallCol;
    const g = c.createLinearGradient(Hg.x, 0, T.x, 0);
    g.addColorStop(0, `rgb(${wc[0] * 0.5 | 0},${wc[1] * 0.5 | 0},${wc[2] * 0.5 | 0})`);
    g.addColorStop(0.6, `rgb(${wc[0] | 0},${wc[1] | 0},${wc[2] | 0})`);
    g.addColorStop(1, `rgb(${wc[0] * 0.72 | 0},${wc[1] * 0.72 | 0},${wc[2] * 0.72 | 0})`);
    const rnd = HM.rng(info.seed || 3);
    const path = () => {
      c.beginPath();
      c.moveTo(Ht.x, Ht.y);
      c.quadraticCurveTo((Ht.x + Ct.x) / 2, Math.min(Ht.y, Ct.y) - s * 0.06, Ct.x, Ct.y);
      const mx = (Ct.x + T.x) / 2, my = (Ct.y + T.y) / 2;
      c.quadraticCurveTo(mx + Math.sin(toeAng) * fl, my - Math.cos(toeAng) * fl * 0.2 + fl * 0.4, T.x, T.y);
      const steps = 16;
      for (let k = 1; k <= steps; k++) {
        const tt = k / steps, x = T.x + (Hg.x - T.x) * tt;
        const j = info.trimmed ? 0 : Math.abs(rnd() - 0.3) * s * 0.05 * Math.min(1, info.toeEx * 7);
        c.lineTo(x, G - j);
      }
      c.quadraticCurveTo(Hg.x - s * 0.03, (Hg.y + Ht.y) / 2, Ht.x, Ht.y);
      c.closePath();
    };
    c.fillStyle = g; path(); c.fill();
    c.save(); path(); c.clip();
    // 角細管（つま先の角度に平行な縦筋）
    c.strokeStyle = 'rgba(255,255,255,0.06)'; c.lineWidth = 1;
    for (let k = -30; k < 60; k++) {
      const x0 = Hg.x + k * s * 0.025;
      c.beginPath(); c.moveTo(x0, G + 4); c.lineTo(x0 - Math.cos(toeAng) * s * 1.4, G + 4 - Math.sin(toeAng) * s * 1.4); c.stroke();
    }
    // 蹄輪（蹄冠に平行な筋）
    const rings = Math.round(3 + info.ringK * 7);
    for (let k = 1; k <= rings; k++) {
      const tt = k / (rings + 1);
      const y1 = Ht.y + (G - Ht.y) * tt, y2 = Ct.y + (G - Ct.y) * tt;
      const x1 = Ht.x - 10, x2 = Ct.x + (T.x - Ct.x) * tt + 12;
      c.strokeStyle = `rgba(0,0,0,${0.16 + info.ringK * 0.22})`; c.lineWidth = 1.2 + info.ringK * 1.6;
      c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo((x1 + x2) / 2, Math.min(y1, y2) - s * 0.04 * (1 - tt), x2, y2); c.stroke();
      c.strokeStyle = `rgba(255,255,255,${0.04 + info.ringK * 0.06})`; c.lineWidth = 1;
      c.beginPath(); c.moveTo(x1, y1 + 2); c.quadraticCurveTo((x1 + x2) / 2, Math.min(y1, y2) - s * 0.04 * (1 - tt) + 2, x2, y2 + 2); c.stroke();
    }
    if (info.crack) {
      c.strokeStyle = 'rgba(8,6,6,0.75)'; c.lineWidth = 1.6;
      for (let k = 0; k < info.crack; k++) { const x = cx + (rnd() - 0.3) * s * 0.7; c.beginPath(); c.moveTo(x, G + 2); c.lineTo(x - 4, G - s * (0.08 + rnd() * 0.2)); c.stroke(); }
    }
    // 艶（オイルで強く）
    const oil = info.oil;
    const hx = cx + s * 0.08;
    const hl = c.createLinearGradient(hx - s * 0.2, 0, hx + s * 0.2, 0);
    hl.addColorStop(0, 'rgba(255,255,255,0)'); hl.addColorStop(0.5, `rgba(255,248,232,${0.07 + oil * 0.5})`); hl.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = hl; c.fillRect(hx - s * 0.2, Ct.y - 10, s * 0.4, G - Ct.y + 20);
    if (info.pearl) {
      const hh = (t * 30) % 360;
      const ig = c.createLinearGradient(Hg.x, Ct.y, T.x, G);
      ig.addColorStop(0, `hsla(${hh},90%,75%,0.25)`); ig.addColorStop(0.5, `hsla(${hh + 120},90%,75%,0.25)`); ig.addColorStop(1, `hsla(${hh + 240},90%,75%,0.25)`);
      c.fillStyle = ig; c.fillRect(Hg.x - 20, Ct.y - 20, T.x - Hg.x + 40, G - Ct.y + 40);
    }
    // 削った底面の縁（白線の気配）
    if (info.trimmed) { c.fillStyle = 'rgba(230,220,190,0.5)'; c.fillRect(Hg.x, G - 3, T.x - Hg.x, 3); }
    c.restore();
    // 蹄冠の毛
    for (let k = 0; k < 120; k++) {
      const tt = k / 120, x = Ht.x + (Ct.x - Ht.x) * tt, y = Ht.y + (Ct.y - Ht.y) * tt - Math.sin(tt * Math.PI) * s * 0.06;
      c.strokeStyle = shade(info.coat, 0.6 + (k % 5) * 0.14); c.lineWidth = 1;
      c.beginPath(); c.moveTo(x - 4, y - 16); c.quadraticCurveTo(x, y - 4, x + 5, y + 5); c.stroke();
    }
    c.restore();
    return { toeX: T.x, base: G, topY: Ct.y };
  };
})(window.HM);
