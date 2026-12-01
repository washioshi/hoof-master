'use strict';
/* 蹄モデル：部位マスク・heightmap・削り処理・陰影データ生成 */
(function (HM) {
  const K = HM.RES = +(HM.qs.get("res") || 1.5); // 解像度係数（セル単位の定数はすべて K 倍）
  const W = Math.round(320 * K), H = Math.round(384 * K), TAU = Math.PI * 2;
  const R = { NONE: 0, WALL: 1, WL: 2, SOLE: 3, FROG: 4, GROOVE: 5, BAR: 6, BULB: 7 };
  HM.R = R;
  const HARD = [1, 1.7, 1.2, 1.0, 0.8, 1.0, 1.3, 1.0];
  const BG_H = 0.28;

  const PAL = {
    black:   { pig: [62, 64, 72], inn: [198, 192, 172], old: [66, 60, 58] },
    brown:   { pig: [112, 86, 62], inn: [205, 192, 165], old: [92, 76, 60] },
    white:   { pig: [214, 204, 182], inn: [228, 220, 198], old: [150, 140, 122] },
    striped: { pig: [62, 64, 72], inn: [198, 192, 172], old: [66, 60, 58], pig2: [214, 204, 182], old2: [150, 140, 122] },
    pearl:   { pig: [236, 232, 244], inn: [248, 244, 238], old: [190, 186, 200] },
    cerb:    { pig: [52, 44, 58], inn: [150, 128, 140], old: [44, 38, 46] },
    dragon:  { pig: [86, 20, 18], inn: [150, 58, 34], old: [38, 14, 13] },
    stone:   { pig: [138, 134, 126], inn: [168, 164, 154], old: [98, 96, 88] },
    slime:   { pig: [70, 178, 100], inn: [140, 228, 162], old: [58, 118, 70] },
  };
  const SOLE = {
    def: { nw: [214, 201, 168], old: [205, 205, 198], wln: [222, 206, 150], wlo: [160, 148, 118], frog: [118, 118, 128], bulb: [52, 46, 46] },
    pearl: { nw: [248, 244, 240], old: [212, 210, 222], wln: [255, 240, 222], wlo: [200, 194, 206], frog: [212, 206, 230], bulb: [200, 192, 210] },
    dragon: { nw: [126, 54, 38], old: [58, 48, 50], wln: [214, 120, 56], wlo: [80, 44, 36], frog: [72, 50, 52], bulb: [60, 32, 30] },
    stone: { nw: [176, 172, 162], old: [112, 110, 102], wln: [158, 154, 144], wlo: [104, 102, 96], frog: [122, 120, 114], bulb: [92, 90, 84] },
    slime: { nw: [160, 234, 172], old: [92, 150, 98], wln: [204, 244, 176], wlo: [86, 140, 90], frog: [70, 152, 94], bulb: [52, 132, 72] },
    cerb: { nw: [204, 190, 160], old: [170, 164, 156], wln: [214, 196, 146], wlo: [140, 128, 108], frog: [92, 82, 96], bulb: [60, 52, 60] },
  };

  function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; }

  class Hoof {
    constructor(spec, tools) {
      this.spec = spec; this.sp = spec.sp; this.K = K;
      this.W = W; this.H = H; const N = W * H; this.N = N;
      this.tools = Object.assign({ knife: 1, rasp: 1, nipLo: 0.70, nipHi: 0.90 }, tools || {});
      this.reg = new Uint8Array(N); this.cov = new Float32Array(N); this.cov0 = new Float32Array(N);
      this.flare = new Uint8Array(N); this.lobe = new Uint8Array(N); this.sv = new Float32Array(N);
      this.top = new Float32Array(N); this.ex = new Float32Array(N); this.ex0 = new Float32Array(N);
      this.deep = new Float32Array(N); this.dirt = new Float32Array(N); this.dirt0 = new Float32Array(N);
      this.oil = new Float32Array(N); this.powder = new Float32Array(N); this.heat = new Float32Array(N); this.heat0 = new Float32Array(N);
      this.mark = new Uint8Array(N); this.mAng = new Uint8Array(N); this.red = new Uint8Array(N); this.nipped = new Uint8Array(N);
      this.plate = new Uint32Array(N); this.fault = new Uint8Array(N); this.sealed = new Uint8Array(N); this.tint = new Uint8Array(N);
      this.straw = new Uint8Array(N); this.micro = new Float32Array(N); this.crack = new Float32Array(N); this.crackDeep = new Float32Array(N);
      this.colNew = new Uint8Array(N * 3); this.colOld = new Uint8Array(N * 3);
      this.hc = new Float32Array(N); this.sid = new Uint16Array(N); this.srem = new Float32Array(N); this.sidN = 0;
      this.t0 = new Uint8Array(N * 4); this.t1 = new Uint8Array(N * 4); this.t2 = new Uint8Array(N * 4);
      this.dirty = null;
      this.ev = {};
      this.time = 0; this.bandIdx = 0;
      this.generate();
      this.shadeRect(0, 0, W - 1, H - 1);
      this.dirty = { x0: 0, y0: 0, x1: W - 1, y1: H - 1 };
    }

    margin(reg) {
      switch (reg) {
        case R.WALL: return 0.05; case R.WL: return 0.03; case R.SOLE: return this.sp.soleMargin;
        case R.BAR: return 0.03; case R.GROOVE: return 0.02; default: return 0.004;
      }
    }

    shapeR(dx, dy, d) {
      const n = 2.4;
      let r = 1 / Math.pow(Math.pow(Math.abs(dx) / d.ax, n) + Math.pow(Math.abs(dy) / d.ay, n), 1 / n);
      if (dy < 0) r *= 1 - 0.1 * dy * dy;
      r *= 1 + d.asym * dx * (dy > 0 ? 1 : 0.5);
      return r;
    }

    generate() {
      const P = this.spec, sp = this.sp, rnd = HM.rng(P.seed);
      const nz = new HM.Noise(P.seed), nz2 = new HM.Noise(P.seed + 99);
      const R0 = Math.min(W, H) * 0.385 * P.size;
      const digits = [];
      if (sp.lobes) {
        for (let k = -1; k <= 1; k++) digits.push({ cx: W / 2 + k * R0 * 0.86, cy: H * 0.55 - Math.abs(k) * R0 * 0.16, sc: R0 * 0.5, rot: k * 0.34, ax: 0.8, ay: 1.0, asym: 0, lobe: k + 1 });
      } else {
        digits.push({ cx: W / 2, cy: H * 0.5, sc: R0, rot: 0, ax: 0.86 * P.width, ay: 1.0 * P.len, asym: P.asym, lobe: 0 });
      }
      this.digits = digits;
      const cracks = [];
      for (let k = 0; k < P.cracks; k++) cracks.push({ a: rnd.range(-2.3, 2.3), w: rnd.range(0.012, 0.022), len: rnd.range(0.05, 0.16), lobe: rnd.int(0, digits.length - 1) });
      const claws = sp.claws ? [-0.5, 0, 0.5] : null;
      const G = 0.12 * P.growth;
      const wt = sp.wallT, wl = 0.024, hOpen = 0.55;
      const pal = PAL[P.color] || PAL.black;
      const solePal = SOLE[P.color === 'pearl' ? 'pearl' : P.color === 'dragon' ? 'dragon' : P.color === 'stone' ? 'stone' : P.color === 'slime' ? 'slime' : P.color === 'cerb' ? 'cerb' : 'def'];
      const flareK = sp.stone ? 0 : 0.085 * P.flare;
      const vseed = (P.seed % 9973) + 3;
      const plateScale = sp.stone ? 26 : 19;
      const thrush = P.thrush, D = P.dirt;
      const stripePh = rnd.range(0, 6);

      for (let gy = 0; gy < H; gy++) for (let gx = 0; gx < W; gx++) {
        const x = (gx + 0.5) / K, y = (gy + 0.5) / K; // ノイズ用の基準座標
        const i = gy * W + gx;
        // どの指（蹄片）に属するか
        let bd = null, brel = 1e9, bu = 0, bv = 0, bs = 0, bth = 0, bRg = 1, bOut = 1, bdx = 0;
        for (let k = 0; k < digits.length; k++) {
          const d = digits[k];
          const px = gx + 0.5 - d.cx, py = gy + 0.5 - d.cy;
          const c = Math.cos(-d.rot), sn = Math.sin(-d.rot);
          const u = (px * c - py * sn) / d.sc, v = (px * sn + py * c) / d.sc;
          const r = Math.sqrt(u * u + v * v) + 1e-6;
          const dx = u / r, dy = v / r;
          const Rt = this.shapeR(dx, dy, d);
          const s = r / Rt;
          const th = Math.atan2(dx, dy);
          const heelAng = Math.PI - Math.abs(th);
          let fl = flareK * (0.55 * Math.pow(Math.max(0, Math.cos(th)), 1.5) + 0.8 * Math.exp(-Math.pow(angDiff(th, P.flareAng), 2) / 0.35));
          if (claws) for (const ca of claws) { const cc = ca + 0.35 * (s - 1); fl += 0.26 * Math.exp(-Math.pow(angDiff(th, cc), 2) / 0.006); }
          const out = heelAng < hOpen ? 1.04 : 1 + fl;
          const rel = s / out;
          if (rel < brel) { brel = rel; bd = d; bu = u; bv = v; bs = s; bth = th; bRg = Rt * d.sc; bOut = out; bdx = dx; }
        }
        const d = bd, s = bs, th = bth, u = bu, v = bv;
        const heelAng = Math.PI - Math.abs(th);
        const cov = HM.clamp(0.5 + (bOut - s) * bRg, 0, 1);
        this.lobe[i] = d.lobe; this.sv[i] = s;
        this.cov[i] = cov; this.cov0[i] = cov;
        if (cov <= 0) { this.top[i] = BG_H; continue; }

        // 蛙の幾何
        const ax = d.ax, ay = d.ay;
        const va = 0.28 * ay, vb = -1.0 * ay, fwB = 0.36 * ax;
        let fd, t = 0, fw = 0;
        if (v < va) { t = (va - v) / (va - vb); fw = fwB * Math.pow(Math.min(1, t), 0.8); fd = Math.abs(u) - fw; }
        else fd = Math.sqrt(u * u + (v - va) * (v - va));
        const gw = 0.075 * ax, bw = 0.055 * ax;
        const sulcW = 0.026 * ax + 0.035 * Math.max(0, t - 0.4);
        let reg;
        if (heelAng < hOpen && s > 0.84) reg = R.BULB;
        else if (heelAng >= hOpen && s >= 1 - wt) reg = R.WALL;
        else if (heelAng >= hOpen + 0.03 && s >= 1 - wt - wl) reg = R.WL;
        else if (fd < 0) reg = (t > 0.45 && Math.abs(u) < sulcW) ? R.GROOVE : R.FROG;
        else if (fd < gw) reg = R.GROOVE;
        else if (fd < gw + bw && v < -0.05 * ay) reg = R.BAR;
        else reg = R.SOLE;
        this.reg[i] = reg;
        if (reg === R.WALL && s > 1) this.flare[i] = 1;

        const n1 = nz.fbm(x / 40, y / 40, 3), nh = nz2.n(x / 2.6, y / 2.6), nm = nz.n(x / 7, y / 7);
        const growth = G * (0.5 + 0.5 * Math.max(0, Math.cos(th))) * (1 + P.unevenLen * bdx) * (0.85 + 0.3 * n1) * (0.55 + 0.45 * HM.smooth(hOpen, 1.25, heelAng));
        let top = 0.5, ex = 0, crack = 0, micro = (nh - 0.5) * 0.006;
        let cn, co; // 新/古 色
        // 不規則な割れ（ドメインワープした Voronoi）
        const wx = x + (nz.fbm(x / 34 + 3, y / 34, 3) - 0.5) * 18, wy = y + (nz.fbm(x / 34, y / 34 + 7, 3) - 0.5) * 18;
        const vo = HM.voronoi(wx / plateScale, wy / plateScale, vseed);
        const edge = vo.d2 - vo.d1;
        const vid = vo.id;
        this.plate[i] = vid;
        if (sp.stone && edge < 0.07) this.fault[i] = 1;

        if (reg === R.WALL || reg === R.WL) {
          const w = (1 - s) / wt; // 0 外側 → 1 内側
          if (reg === R.WALL) {
            top = 0.62; ex = growth;
            if (nm > 0.72 && w < 0.4) ex *= 0.72; // 古い欠け
            micro = (nh - 0.5) * 0.012;
            for (const c of cracks) if (c.lobe === d.lobe && Math.abs(angDiff(th, c.a)) < c.w * (1.2 - 0.5 * (s - (1 - wt))) && s > 1 - wt - c.len) {
              crack = 1; ex *= 0.55; this.crackDeep[i] = HM.smooth(1 - wt - c.len, 1 - wt * 0.3, s);
            }
            let pig = pal.pig, old = pal.old;
            if (pal.pig2 && Math.sin(th * 5 + stripePh + nz.n(x / 30, y / 30) * 2) > 0.2) { pig = pal.pig2; old = pal.old2; }
            const lines = 0.94 + 0.06 * Math.sin(w * 42 + nm * 4) + (nh - 0.5) * 0.08;
            const tin = HM.smooth(0.45, 0.75, w);
            cn = [0, 1, 2].map(k => (pig[k] + (pal.inn[k] - pig[k]) * tin) * lines);
            if (sp.heat) { // 鱗
              const sv2 = HM.voronoi(th * 9, s * 22, vseed + 5);
              const sc = HM.smooth(0.02, 0.16, sv2.d2 - sv2.d1);
              cn = cn.map(c2 => c2 * (0.5 + 0.5 * sc));
              micro += (sc - 1) * 0.01;
            }
            const ow = 0.75 + 0.35 * nz.fbm(x / 9, y / 9, 3);
            co = [0, 1, 2].map(k => old[k] * ow * (0.9 + 0.1 * (1 - w)));
          } else {
            top = 0.585; ex = growth * 0.85;
            cn = solePal.wln.map(c2 => c2 * (0.95 + 0.1 * nh));
            co = solePal.wlo.map(c2 => c2 * (0.85 + 0.25 * n1));
          }
        } else if (reg === R.SOLE || reg === R.BAR) {
          if (reg === R.SOLE) {
            top = 0.545 - 0.1 * (1 - s * s);
            const ph = HM.hash2(vid & 0xffff, vid >>> 16, 7);
            let thick = (0.03 + 0.04 * ph) * P.flake * (0.8 + 0.4 * nz2.fbm(x / 9, y / 9, 2));
            if (sp.stone) thick = 0.05 + 0.06 * ph;
            ex = thick;
            if (!sp.stone) {
              // ひびの強さは場所でばらつく（参考01：太い割れと消えかけの割れが混在）
              const cs = HM.smooth(0.35, 0.6, nz.fbm(x / 16 + 11, y / 16, 3));
              const cw = 0.03 + 0.05 * cs;
              const c1 = (1 - HM.smooth(0.0, cw, edge)) * (0.3 + 0.7 * cs);
              const fv = HM.voronoi(wx / 7.5, wy / 7.5, vseed + 31);
              const c2 = (1 - HM.smooth(0.0, 0.06, fv.d2 - fv.d1)) * 0.35 * HM.smooth(0.45, 0.7, nz2.fbm(x / 12, y / 12, 2));
              crack = Math.max(c1, c2);
              ex *= 1 - 0.6 * c1;
              if (edge > cw && edge < cw + 0.12) ex += 0.008 * (1 - (edge - cw) / 0.12) * cs; // めくれ
            }
            const toWl = (1 - wt - wl) - s; if (toWl < 0.05) ex *= 0.4 + 0.6 * toWl / 0.05;
            micro = (nh - 0.5) * 0.008 + (nz2.n(x / 1.3, y / 1.3) - 0.5) * 0.004;
            const pb = 0.86 + 0.2 * HM.hash2(vid & 0xffff, 3, 9);
            const wax = 0.9 + 0.1 * nz.fbm(x / 11 + 2, y / 11, 3) + 0.05 * (nh - 0.5);
            const gb = HM.smooth(0.5, 0.75, nz2.fbm(x / 26 + 5, y / 26 + 1, 3)) * 0.18;
            cn = solePal.nw.map((c2, k) => c2 * wax * (1 - gb * (k === 2 ? -0.05 : 0.12)) * (1 - crack * 0.12));
            const stain = HM.smooth(0.52, 0.72, nz2.fbm(x / 22, y / 22, 3));
            const chalk = 0.9 + 0.16 * nz2.n(x / 1.7, y / 1.7) + 0.08 * nz.fbm(x / 6, y / 6, 2);
            const blue = HM.smooth(0.55, 0.75, nz.fbm(x / 30 + 9, y / 30 + 2, 3)); // 灰青の部分
            co = solePal.old.map((c2, k) => c2 * pb * chalk * (1 - stain * 0.3) * (1 - blue * (k === 2 ? 0.08 : 0.2)) + (k === 0 ? 10 : k === 1 ? 4 : 0) * stain);
          } else {
            top = 0.575; ex = (0.015 + 0.06 * P.bars) * (0.85 + 0.3 * n1);
            cn = [0, 1, 2].map(k => (solePal.nw[k] * 0.5 + pal.inn[k] * 0.5) * (0.95 + 0.05 * nh));
            co = [0, 1, 2].map(k => (solePal.old[k] * 0.72 + pal.old[k] * 0.28) * (0.9 + 0.1 * n1));
            micro = (nh - 0.5) * 0.008;
          }
          if (sp.stone) {
            ex = 0.05 + 0.06 * HM.hash2(vid & 0xffff, vid >>> 16, 7);
            if (this.fault[i]) crack = 1;
          }
        } else if (reg === R.FROG) {
          const wf = fw > 0.001 ? Math.min(1, Math.abs(u) / fw) : 1;
          top = 0.47 - 0.045 * (1 - Math.min(1, t)) + 0.03 * (1 - wf * wf);
          micro = (nz2.n(x / 1.6, y / 6) - 0.5) * 0.006 + (nz.fbm(x / 8, y / 8, 2) - 0.5) * 0.01;
          const fib = 0.88 + 0.14 * nz2.n(x / 2, y / 10) + 0.12 * (nz.fbm(x / 14, y / 14, 3) - 0.5);
          const sheen = HM.smooth(0.55, 0.8, nz2.fbm(x / 10 + 4, y / 18, 3)) * 0.25; // 白っぽい被膜
          cn = solePal.frog.map(c2 => (c2 * fib * (0.8 + 0.2 * (1 - wf))) * (1 - sheen) + 210 * sheen);
          co = cn;
        } else if (reg === R.GROOVE) {
          let k;
          if (fd < 0) k = Math.abs(u) / sulcW; else k = Math.abs(fd - gw * 0.5) / (gw * 0.5);
          top = (fd < 0 ? 0.36 : 0.3) + 0.2 * k * k;
          cn = [58, 48, 40].map(c2 => c2 * (0.8 + 0.4 * k));
          co = cn;
          micro = (nh - 0.5) * 0.006;
        } else { // BULB：左右2つの膨らみ
          const bw2 = 0.2 * ax, bu = (Math.abs(u) - bw2) / bw2, kb = (s - 0.9) / 0.14;
          const bump = Math.max(0, 1 - bu * bu) * Math.max(0, 1 - kb * kb);
          top = 0.42 + 0.09 * bump;
          micro = (nz2.n(x / 1.4, y / 3) - 0.5) * 0.008;
          const cleft = HM.smooth(0.05 * ax, 0.0, Math.abs(u));
          cn = solePal.bulb.map(c2 => c2 * (0.75 + 0.3 * bump + 0.12 * nh) * (1 - cleft * 0.5));
          co = cn;
        }

        // 泥
        let dirt = 0, tint = 0;
        if (reg === R.GROOVE) {
          dirt = Math.max(0, 0.54 - top) * (0.75 + 0.35 * nz.fbm(x / 12, y / 12, 3)) * Math.min(1.15, D);
          if (thrush && nz2.fbm(x / 10, y / 10, 3) > 0.5) tint = 1;
        } else if (reg === R.SOLE || reg === R.BAR) {
          const dn = nz.fbm(x / 26 + 5, y / 26, 4), thr = 0.64 - 0.12 * D;
          if (dn > thr) dirt = Math.min(0.05, (dn - thr) * 0.35 * D);
          if (fd < gw + 0.08) dirt += 0.035 * D * HM.smooth(gw + 0.08, gw, fd);
        } else if (reg === R.FROG) {
          if (thrush && nz2.fbm(x / 14, y / 14, 3) > 0.52) { dirt = 0.02 * thrush; tint = 1; }
          else if (nz.fbm(x / 16, y / 16, 3) > 0.62) dirt = 0.012 * D;
        } else if (reg === R.WALL) {
          if (nz.fbm(x / 18, y / 18, 3) > 0.66) dirt = 0.012 * D;
        }
        if (sp.slime && dirt > 0) tint = 2;

        this.top[i] = top; this.ex[i] = ex; this.ex0[i] = ex; this.micro[i] = micro; this.crack[i] = crack;
        this.dirt[i] = dirt; this.dirt0[i] = dirt; this.tint[i] = tint;
        const o = i * 3;
        for (let k = 0; k < 3; k++) { this.colNew[o + k] = HM.clamp(cn[k], 0, 255); this.colOld[o + k] = HM.clamp(co[k], 0, 255); }
        if (sp.heat) {
          let h0 = reg === R.WALL ? 0.5 : reg === R.SOLE ? 0.5 + 0.5 * crack : reg === R.WL ? 0.7 : 0.25;
          if (reg === R.SOLE) h0 = 0.45 + 0.55 * crack;
          if (this.flare[i]) h0 = 0.3;
          this.heat[i] = h0; this.heat0[i] = h0;
        }
      }

      // 藁
      const nStraw = Math.floor(26 * D);
      for (let k = 0; k < nStraw; k++) {
        let x = 0, y = 0, ok = false;
        for (let tries = 0; tries < 30 && !ok; tries++) { x = rnd.int(10, W - 10); y = rnd.int(10, H - 10); ok = this.dirt[y * W + x] > 0.01; }
        if (!ok) continue;
        const a = rnd.range(0, TAU), len = rnd.range(8, 28) * K, wd = (rnd() < 0.5 ? 1 : 1.6) * K;
        for (let s = 0; s < len; s += 0.5) {
          const px = x + Math.cos(a) * s + Math.sin(s * 0.2) * 0.6, py = y + Math.sin(a) * s;
          for (let oy = -wd; oy <= wd; oy++) for (let ox = -wd; ox <= wd; ox++) {
            const xx = Math.round(px + ox * 0.5), yy = Math.round(py + oy * 0.5);
            if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
            const j = yy * W + xx;
            if (this.cov[j] > 0) { this.straw[j] = 1 + (k % 3); if (this.dirt[j] < 0.012) { this.dirt[j] = 0.012; this.dirt0[j] = 0.012; } }
          }
        }
      }
      // 初期量
      let wallEx0 = 0, wallN = 0, flareN = 0, soleEx0 = 0, dirt0 = 0;
      for (let i = 0; i < this.N; i++) {
        if (this.cov0[i] <= 0) continue;
        const r = this.reg[i];
        dirt0 += this.dirt0[i];
        if ((r === R.WALL || r === R.WL) && !this.flare[i]) { wallEx0 += this.ex0[i]; wallN++; }
        if (this.flare[i]) flareN += this.cov0[i];
        if (r === R.SOLE || r === R.BAR) soleEx0 += this.ex0[i];
      }
      this.init = { wallEx0, wallN, flareN, soleEx0, dirt0 };
      let bx0 = W, by0 = H, bx1 = 0, by1 = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (this.cov0[y * W + x] > 0) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
      this.bbox = { x0: bx0, y0: by0, x1: bx1, y1: by1 };
    }

    // ---------- 汎用 ----------
    markDirty(x0, y0, x1, y1) {
      x0 = Math.max(0, Math.floor(x0) - 2); y0 = Math.max(0, Math.floor(y0) - 2);
      x1 = Math.min(W - 1, Math.ceil(x1) + 2); y1 = Math.min(H - 1, Math.ceil(y1) + 2);
      const d = this.dirty;
      if (!d) this.dirty = { x0, y0, x1, y1 };
      else { d.x0 = Math.min(d.x0, x0); d.y0 = Math.min(d.y0, y0); d.x1 = Math.max(d.x1, x1); d.y1 = Math.max(d.y1, y1); }
    }

    resetEv() {
      const e = this.ev;
      e.removed = 0; e.dirt = 0; e.newRed = 0; e.warn = 0; e.frog = 0; e.bounce = 0; e.sparks = 0; e.flareGone = 0;
      e.plate = 0; e.plateCells = 0; e.chips = 0; e.pinch = 0; e.steam = 0; e.lobe = -1; e.cells = 0; e.cancel = 0; e.glow = 0; e.overcut = 0; e.soleTouch = 0; e.crumble = 0;
      return e;
    }

    // カプセル範囲のセルに fn(i, q, x, y)
    capsule(x0, y0, x1, y1, r, fn) {
      const minx = Math.max(0, Math.floor(Math.min(x0, x1) - r)), maxx = Math.min(W - 1, Math.ceil(Math.max(x0, x1) + r));
      const miny = Math.max(0, Math.floor(Math.min(y0, y1) - r)), maxy = Math.min(H - 1, Math.ceil(Math.max(y0, y1) + r));
      if (minx > maxx || miny > maxy) return;
      const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy, r2 = r * r;
      for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
        let t = L2 > 0 ? ((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / L2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x + 0.5 - (x0 + t * dx), ey = y + 0.5 - (y0 + t * dy);
        const d2 = ex * ex + ey * ey;
        if (d2 >= r2) continue;
        const i = y * W + x;
        if (this.cov[i] <= 0) continue;
        fn(i, Math.sqrt(d2) / r, x, y);
      }
      this.markDirty(minx, miny, maxx, maxy);
    }

    solid(i) { return this.top[i] + this.ex[i] - this.deep[i]; }

    hardAt(i) {
      let h = HARD[this.reg[i]] * this.sp.hard;
      if (this.sp.heat && this.heat[i] > 0.42) h *= 7;
      return h;
    }

    checkRed(i, e) {
      const m = this.margin(this.reg[i]);
      const d = this.deep[i];
      if (d > m * 0.6) e.warn++;
      if (d > m && !this.red[i]) { this.red[i] = 1; e.newRed++; }
    }

    lobeAt(x, y) {
      const xi = Math.floor(x), yi = Math.floor(y);
      if (xi < 0 || yi < 0 || xi >= W || yi >= H) return -1;
      const i = yi * W + xi;
      return this.cov[i] > 0 ? this.lobe[i] : -1;
    }

    sampleSolid(x, y, r, skipLow) {
      let s = 0, n = 0;
      for (let yy = Math.floor(y - r); yy <= y + r; yy++) for (let xx = Math.floor(x - r); xx <= x + r; xx++) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const i = yy * W + xx;
        if (this.cov[i] < 0.5) continue;
        if (skipLow && this.reg[i] === R.GROOVE) continue;
        s += this.solid(i); n++;
      }
      return n ? s / n : null;
    }

    // ---------- 道具 ----------
    pick(x0, y0, x1, y1) {
      const e = this.resetEv();
      const seg = Math.min(10 * K, Math.hypot(x1 - x0, y1 - y0)) / K;
      const r = 8 * K;
      this.capsule(x0, y0, x1, y1, r, (i, q) => {
        const w = 1 - q * q;
        const d = this.dirt[i];
        if (d > 0) {
          const rm = Math.min(d, (0.008 * seg + 0.002) * w);
          this.dirt[i] = d - rm; e.dirt += rm;
          if (this.dirt[i] < 0.002 && this.dirt0[i] > 0) { this.dirt[i] = 0; this.straw[i] = 0; }
        }
        this.powder[i] *= 0.9;
        e.cells++; if (e.lobe < 0) e.lobe = this.lobe[i];
      });
      return e;
    }

    knife(x0, y0, x1, y1, st) {
      const e = this.resetEv();
      const seg = Math.hypot(x1 - x0, y1 - y0);
      if (seg < 0.05) return e;
      // 1回の刃の通過＝薄く一枚。切り返したら新しい通過
      if (st.id == null || st.lastFlip !== (st.flip | 0)) { this.sidN = (this.sidN % 65000) + 1; st.id = this.sidN; st.lastFlip = st.flip | 0; }
      const sid = st.id;
      const surf = this.sampleSolid(x1, y1, 3 * K, true) ?? this.sampleSolid(x1, y1, 3 * K, false);
      const bite = 0.02 * this.tools.knife;
      if (surf != null) {
        const tp = surf - bite;
        st.plane = st.plane == null ? tp : st.plane + (tp - st.plane) * 0.3;
      }
      if (st.plane == null) return e;
      const plane = st.plane, r = 10 * K, cap = bite * 1.4;
      const ang = Math.round((Math.atan2(y1 - y0, x1 - x0) / TAU) * 256) & 255;
      const stone = this.sp.stone;
      this.capsule(x0, y0, x1, y1, r, (i, q) => {
        const reg = this.reg[i];
        if (this.dirt[i] > 0) { const rm = Math.min(this.dirt[i], 0.05 * (1 - q)); this.dirt[i] -= rm; e.dirt += rm; if (this.dirt[i] < 0.002) { this.dirt[i] = 0; this.straw[i] = 0; } }
        if (this.sid[i] !== sid) { this.sid[i] = sid; this.srem[i] = 0; }
        if (reg === R.GROOVE) return; // 溝ではナイフは泥を掻くだけ（溝の掃除はピックの仕事）
        const level = plane + bite * 0.7 * q * q;
        const sol = this.solid(i);
        if (sol <= level) return;
        const hard = this.hardAt(i);
        let rem = (sol - level) * Math.min(1, 1 / hard);
        if (stone) { rem *= 0.06; e.sparks++; }
        else if (hard > 3) { e.bounce++; e.sparks++; rem *= 0.15; }
        rem = Math.min(rem, cap - this.srem[i]);
        if (rem < 0.0002) return;
        this.srem[i] += rem;
        const fe = Math.min(this.ex[i], rem);
        this.ex[i] -= fe;
        const rest = rem - fe;
        if (rest > 0) this.deep[i] += rest * 0.18;
        if ((reg === R.FROG || reg === R.BULB) && rem > 0.004 && q < 0.7) e.frog++;
        if (rem > 0.0008) {
          this.mark[i] = 1; this.mAng[i] = ang;
          if (q > 0.74) this.powder[i] = Math.min(1, this.powder[i] + 0.3); else this.powder[i] *= 0.4;
        }
        e.removed += rem; e.cells++;
        if (e.lobe < 0) e.lobe = this.lobe[i];
        if (this.sp.glow && this.ex[i] < 0.004 && this.deep[i] < 0.01) e.glow++;
        this.checkRed(i, e);
      });
      return e;
    }

    rasp(x0, y0, x1, y1) {
      const e = this.resetEv();
      const seg = Math.min(12 * K, Math.hypot(x1 - x0, y1 - y0)) / K;
      if (seg < 0.05) return e;
      const r = 22 * K;
      let mx = -1;
      this.capsule(x0, y0, x1, y1, r, (i) => { const s = this.solid(i) + this.dirt[i]; if (s > mx && this.cov[i] > 0.5) mx = s; });
      if (mx < 0) return e;
      const band = 0.045, rate = 0.013 * seg / 44 * this.tools.rasp; // 1回の通過で最大 約0.013
      const ang = Math.round((Math.atan2(y1 - y0, x1 - x0) / TAU) * 256) & 255;
      const stone = this.sp.stone;
      const flareCells = [];
      this.capsule(x0, y0, x1, y1, r, (i, q) => {
        const reg = this.reg[i];
        const sol = this.solid(i);
        const w = HM.smooth(mx - band, mx, sol + this.dirt[i]) * (1 - q * q * 0.5);
        if (this.flare[i]) flareCells.push(i);
        if (w <= 0.001) return;
        if (this.dirt[i] > 0) { const rm = Math.min(this.dirt[i], 0.02 * seg * w); this.dirt[i] -= rm; e.dirt += rm; if (this.dirt[i] < 0.002) { this.dirt[i] = 0; this.straw[i] = 0; } }
        const hard = this.hardAt(i);
        let rem = rate * w / hard;
        if (stone) { rem *= 0.2; e.sparks++; }
        else if (hard > 3) { e.sparks++; e.bounce++; }
        const fe = Math.min(this.ex[i], rem);
        this.ex[i] -= fe;
        const rest = rem - fe;
        if (rest > 0) this.deep[i] += rest * 0.35;
        if ((reg === R.FROG || reg === R.BULB) && rem > 0.0006) e.frog++;
        this.mark[i] = 2; this.mAng[i] = ang;
        this.powder[i] = Math.min(1, this.powder[i] + 0.22 * w);
        e.removed += rem; e.cells++;
        if (e.lobe < 0) e.lobe = this.lobe[i];
        this.checkRed(i, e);
      });
      // フレアを外側から侵食
      const er = 0.07 * seg * K * this.tools.rasp / Math.max(1, this.sp.hard);
      for (const i of flareCells) {
        if (this.sp.heat && this.heat[i] > 0.42) continue;
        if (!this.isEdge(i)) continue;
        this.cov[i] -= er;
        this.mark[i] = 2; this.powder[i] = Math.min(1, this.powder[i] + 0.4);
        if (this.cov[i] <= 0) { this.cov[i] = 0; e.flareGone++; }
      }
      return e;
    }

    isEdge(i) {
      const x = i % W, y = (i / W) | 0;
      if (x < 3 || y < 3 || x >= W - 3 || y >= H - 3) return true;
      return this.cov[i - 3] < 0.5 || this.cov[i + 3] < 0.5 || this.cov[i - 3 * W] < 0.5 || this.cov[i + 3 * W] < 0.5;
    }

    // ニッパー：charge=顎の閉じ具合
    nip(x, y, charge) {
      const e = this.resetEv();
      const lo = this.tools.nipLo, hi = this.tools.nipHi;
      if (charge < 0.3) { e.cancel = 1; return e; }
      let li = this.lobeAt(x, y);
      if (li < 0) { // 最も近い指
        let bd = 1e9; this.digits.forEach((d, k) => { const dd = Math.hypot(x - d.cx, y - d.cy); if (dd < bd) { bd = dd; li = k; } });
      }
      const d = this.digits[Math.min(li, this.digits.length - 1)];
      let rx = x - d.cx, ry = y - d.cy; const rl = Math.hypot(rx, ry) || 1; rx /= rl; ry /= rl;
      const tx = -ry, ty = rx, L = 11 * K;
      e.lobe = li;
      let offset;
      if (charge < lo) offset = (lo - charge) / (lo - 0.3) * 0.06;
      else if (charge <= hi) offset = 0.003;
      else offset = -(charge - hi) * 0.14;
      e.zone = charge < lo ? 'early' : charge <= hi ? 'good' : 'late';
      const ang = Math.round((Math.atan2(ty, tx) / TAU) * 256) & 255;

      if (this.sp.stone) {
        // 割れ線の上なら岩板ごと剥がれる
        let onFault = false;
        this.capsule(x - tx * 4 * K, y - ty * 4 * K, x + tx * 4 * K, y + ty * 4 * K, 5 * K, (i) => { if (this.fault[i]) onFault = true; });
        if (!onFault) { e.bounce = 1; e.sparks = 8; return e; }
        const cnt = new Map();
        this.capsule(x, y, x, y, 10 * K, (i) => { if (this.ex[i] > 0.004 && !this.fault[i]) cnt.set(this.plate[i], (cnt.get(this.plate[i]) || 0) + 1); });
        let best = null, bc = 0; cnt.forEach((c, id) => { if (c > bc) { bc = c; best = id; } });
        if (best == null) { e.bounce = 1; return e; }
        let minx = W, miny = H, maxx = 0, maxy = 0;
        for (let i = 0; i < this.N; i++) {
          if (this.plate[i] !== best || this.cov[i] <= 0) continue;
          const xx = i % W, yy = (i / W) | 0;
          this.ex[i] = Math.max(0, Math.min(this.ex[i], offset > 0 ? offset * 0.5 : 0));
          if (offset < 0) this.deep[i] = Math.max(this.deep[i], -offset * 0.5);
          this.mark[i] = 3; this.mAng[i] = ang; this.powder[i] = Math.min(1, this.powder[i] + 0.3);
          this.dirt[i] = 0; this.straw[i] = 0;
          e.plateCells++;
          if (xx < minx) minx = xx; if (xx > maxx) maxx = xx; if (yy < miny) miny = yy; if (yy > maxy) maxy = yy;
          this.checkRed(i, e);
        }
        // 割れ線そのものも少し崩す
        this.capsule(x, y, x, y, 7 * K, (i) => { if (this.fault[i]) { this.ex[i] *= 0.4; this.mark[i] = 3; } });
        e.plate = 1; e.cx = (minx + maxx) / 2; e.cy = (miny + maxy) / 2;
        this.markDirty(minx, miny, maxx, maxy);
        return e;
      }

      const crumble = this.sp.id === 'thoroughbred' && charge > hi + 0.12;
      const twoBite = this.sp.hard > 1.5;
      this.capsule(x - tx * L, y - ty * L, x + tx * L, y + ty * L, 7 * K, (i, q, xx, yy) => {
        const reg = this.reg[i];
        if (reg === R.FROG || reg === R.BULB) { if (q < 0.4) e.pinch = (e.pinch || 0) + 1; if (e.pinch === 8) e.frog++; return; }
        if (reg === R.SOLE || reg === R.GROOVE) { e.soleTouch++; return; }
        if (this.sp.heat && this.heat[i] > 0.42) { e.bounce++; e.sparks++; return; }

        if (twoBite && this.nipped[i] < 1) {
          this.nipped[i]++;
          this.ex[i] = Math.max(Math.max(0, offset), this.ex[i] * 0.5);
          this.mark[i] = 3; this.mAng[i] = ang; e.cells++;
          return;
        }
        if (this.flare[i]) {
          if (e.zone === 'early' && this.sv[i] < 1.03) { this.ex[i] = Math.min(this.ex[i], Math.max(0, offset)); }
          else { this.cov[i] = 0; e.flareGone++; return; }
        }
        const newEx = Math.max(0, offset);
        if (this.ex[i] > newEx) { e.removed += this.ex[i] - newEx; this.ex[i] = newEx; }
        if (offset < 0) { this.deep[i] = Math.max(this.deep[i], -offset * (reg === R.WALL ? 1 : 0.8)); e.overcut++; }
        const chip = HM.hash2(Math.floor(xx / (3 * K)), Math.floor(yy / (3 * K)), 77 + this.nipped[i]);
        if (q > 0.5 && chip < 0.12) this.deep[i] += 0.01 + 0.01 * (1 - q); // 欠け（塊状）
        if (crumble && this.sv[i] > 0.97 && HM.hash2(Math.floor(xx / (4 * K)), Math.floor(yy / (4 * K)), 91) < 0.4) { this.cov[i] = 0; e.crumble++; }
        this.mark[i] = 3; this.mAng[i] = ang;
        this.powder[i] = Math.min(1, this.powder[i] + (q > 0.7 ? 0.35 : 0.08));
        if (this.dirt[i] > 0) { this.dirt[i] = 0; this.straw[i] = 0; }
        e.cells++;
        this.checkRed(i, e);
      });
      return e;
    }

    oilAt(x0, y0, x1, y1) {
      const e = this.resetEv();
      const seg = Math.min(10 * K, Math.hypot(x1 - x0, y1 - y0)) / K;
      this.capsule(x0, y0, x1, y1, 17 * K, (i, q) => {
        const w = 1 - q * q;
        const a = Math.min(1 - this.oil[i], (0.012 * seg + 0.003) * w);
        this.oil[i] += a; e.removed += a;
        this.powder[i] *= 0.75;
        if (this.oil[i] > 0.35) this.sealed[i] = 1;
        e.cells++; if (e.lobe < 0) e.lobe = this.lobe[i];
      });
      return e;
    }

    water(x0, y0, x1, y1) {
      const e = this.resetEv();
      const seg = Math.min(10 * K, Math.hypot(x1 - x0, y1 - y0)) / K;
      this.capsule(x0, y0, x1, y1, 20 * K, (i, q) => {
        const w = 1 - q * q;
        const h = this.heat[i];
        if (h > 0.02) { const rm = Math.min(h, (0.07 * seg + 0.02) * w); this.heat[i] -= rm; e.steam += rm; }
        e.cells++;
      });
      return e;
    }

    // ---------- 時間経過（スライム再生・ドラゴン再加熱） ----------
    update(dt) {
      this.time += dt;
      if (!this.sp.slime && !this.sp.heat) return;
      const bands = 8, bh = Math.ceil(H / bands);
      const b = this.bandIdx = (this.bandIdx + 1) % bands;
      const y0 = b * bh, y1 = Math.min(H - 1, y0 + bh - 1);
      const edt = dt * bands;
      let changed = false;
      for (let y = y0; y <= y1; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (this.cov[i] <= 0) continue;
        if (this.sp.slime && !this.sealed[i]) {
          const e0 = this.ex0[i], ex = this.ex[i];
          if (ex < e0 - 0.0005) { this.ex[i] = ex + (e0 - ex) * Math.min(1, edt * 0.11); changed = true; if (this.ex[i] > e0 * 0.7 && this.mark[i]) this.mark[i] = 0; }
          if (this.deep[i] > 0) { this.deep[i] *= 1 - Math.min(1, edt * 0.25); if (this.deep[i] < 0.001) { this.deep[i] = 0; this.red[i] = 0; } changed = true; }
        }
        if (this.sp.heat) {
          const h0 = this.heat0[i], h = this.heat[i];
          if (h < h0 - 0.002) { this.heat[i] = h + (h0 - h) * Math.min(1, edt * 0.16); changed = true; }
        }
      }
      if (changed) { this.markDirty(0, y0, W - 1, y1); this.changed = true; }
    }

    // ---------- 陰影データ ----------
    heightAt(i, x, y) {
      const c = this.cov[i];
      if (c <= 0) return BG_H;
      let h = this.top[i] + this.ex[i] - this.deep[i];
      const m = this.mark[i], d = this.dirt[i];
      const cl = this.cl;
      if (cl && d > 0.0008) {
        // お手入れモード：汚れの種類ごとの起伏（塊の継ぎ目・砂粒・湿った泥の滑らかさ）
        const tn = this.tint[i];
        let rough = this.micro[i] * 0.6;
        if (tn === 3) rough += -cl.edge[i] * Math.min(d, 0.03) * 0.9 + (HM.hash2(x >> 1, y >> 1, 21) - 0.5) * 0.004;
        else if (tn === 4) rough = this.micro[i] * 0.15;
        else if (tn === 5) rough += (HM.hash2(x, y, 23) - 0.5) * 0.005;
        else if (tn === 6) rough += (HM.hash2(x, y, 24) - 0.5) * 0.003;
        // 厚い泥はソールの割れ目を埋めて表面が滑らかになる（下の模様を透かさない）
        if (d > 0.008 && (tn === 3 || tn === 4 || tn === 5)) { const base = this.top[i] + Math.max(this.ex[i], 0.06 * HM.smooth(0.008, 0.02, d)) - this.deep[i]; h = Math.max(h, base); }
        h += d + rough;
      }
      else if (d > 0.003) h += d + this.micro[i] * 0.8;
      else if (m === 0 || this.ex[i] > 0.012) h += this.micro[i];
      else if (m === 1 || m === 2) { /* ナイフ・ラスプの筋はシェーダで描く */ }
      else h += this.micro[i] * 0.12;
      if (c < 1) h = BG_H + (h - BG_H) * c;
      return h;
    }

    shadeRect(x0, y0, x1, y1) {
      const hc = this.hc, B = 5;
      const ax0 = Math.max(0, x0 - B), ay0 = Math.max(0, y0 - B), ax1 = Math.min(W - 1, x1 + B), ay1 = Math.min(H - 1, y1 + B);
      for (let y = ay0; y <= ay1; y++) for (let x = ax0; x <= ax1; x++) { const i = y * W + x; hc[i] = this.heightAt(i, x, y); }
      const sp = this.sp, cn = this.colNew, co = this.colOld, t0 = this.t0, t1 = this.t1;
      const NK = 105 * K;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * W + x, o4 = i * 4, o3 = i * 3;
        const c = this.cov[i];
        const xl = x > 0 ? i - 1 : i, xr = x < W - 1 ? i + 1 : i, yu = y > 0 ? i - W : i, yd = y < H - 1 ? i + W : i;
        if (c <= 0) {
          // 縁の線形補間用に近傍の色を残す
          t0[o4 + 3] = 0;
          const nn = this.cov[xl] > 0 ? xl : this.cov[xr] > 0 ? xr : this.cov[yu] > 0 ? yu : this.cov[yd] > 0 ? yd : -1;
          if (nn >= 0) { t0[o4] = t0[nn * 4]; t0[o4 + 1] = t0[nn * 4 + 1]; t0[o4 + 2] = t0[nn * 4 + 2]; t1[o4] = t1[nn * 4]; t1[o4 + 1] = t1[nn * 4 + 1]; t1[o4 + 2] = t1[nn * 4 + 2]; }
          else { t1[o4] = 128; t1[o4 + 1] = 128; }
          t1[o4 + 3] = 0; this.t2[o4] = 0; this.t2[o4 + 2] = 0;
          continue;
        }
        const reg = this.reg[i];
        const h = hc[i];
        // 法線
        // Sobel（3x3 平滑化）で法線：1セル幅の段差のギザつきを抑える
        const ul = yu - (x > 0 ? 1 : 0), ur = yu + (x < W - 1 ? 1 : 0), dl = yd - (x > 0 ? 1 : 0), dr = yd + (x < W - 1 ? 1 : 0);
        let nx = ((hc[ul] + 2 * hc[xl] + hc[dl]) - (hc[ur] + 2 * hc[xr] + hc[dr])) * 0.125 * NK;
        let ny = ((hc[ul] + 2 * hc[yu] + hc[ur]) - (hc[dl] + 2 * hc[yd] + hc[dr])) * 0.125 * NK;
        const nl = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        nx *= nl; ny *= nl;
        // AO
        const x3l = x >= 5 ? i - 5 : i, x3r = x < W - 5 ? i + 5 : i, y3u = y >= 5 ? i - 5 * W : i, y3d = y < H - 5 ? i + 5 * W : i;
        const avg = (hc[x3l] + hc[x3r] + hc[y3u] + hc[y3d]) * 0.25;
        const ao = HM.clamp(1 - (avg - h) * 4.5, 0.42, 1.08);

        const ex = this.ex[i], m = this.mark[i];
        // 蹄壁は一度削れば新しい角質が出る。ソールは古い層が残る限り古い面
        const tOld = this.ex0[i] > 0 ? ((m && (reg === R.WALL || reg === R.WL || reg === R.BAR)) ? 0 : HM.smooth(0.0015, 0.011, ex)) : 0;
        let r = cn[o3] + (co[o3] - cn[o3]) * tOld, g = cn[o3 + 1] + (co[o3 + 1] - cn[o3 + 1]) * tOld, b = cn[o3 + 2] + (co[o3 + 2] - cn[o3 + 2]) * tOld;
        // ひび
        let ck = this.crack[i] * tOld * 0.65 + this.crackDeep[i] * 0.55;
        if (sp.stone && this.fault[i]) ck = Math.max(ck, 0.55 * (0.4 + 0.6 * tOld));
        if (ck > 0) { const k = 1 - ck; r *= k; g *= k * 0.97; b *= k * 0.95; }
        // 削りすぎ
        const dp = this.deep[i];
        if (dp > 0.0005) {
          const mg = this.margin(reg), p = dp / mg;
          const t1k = HM.smooth(0.25, 1.0, p) * 0.55;
          r += (226 - r) * t1k; g += (172 - g) * t1k; b += (156 - b) * t1k;
          if (this.red[i]) { r += (226 - r) * 0.5; g += (160 - g) * 0.5; b += (140 - b) * 0.5; }
        }
        // 粉
        const pw = this.powder[i];
        if (pw > 0.01) { const k = Math.min(0.6, pw * 0.5); r += (238 - r) * k; g += (234 - g) * k; b += (224 - b) * k; }
        // 泥
        const d = this.dirt[i];
        let gloss;
        if (reg === R.FROG) gloss = 0.4; else if (reg === R.BULB) gloss = 0.1; else if (reg === R.GROOVE) gloss = 0.15;
        else gloss = 0.05 + (1 - tOld) * (m === 1 ? 0.4 : m === 3 ? 0.3 : m === 2 ? 0.1 : 0.22);
        if (d > 0.0015) {
          const t = HM.smooth(0.0015, 0.02, d);
          let dr, dg, db, dgl = 0.1;
          const nv = 0.8 + 0.4 * HM.hash2((x / K) >> 1, (y / K) >> 1, 5);
          const tn = this.tint[i];
          if (this.cl && tn >= 3) {
            const cl = this.cl;
            if (tn === 3) { // 乾いた泥：明るい灰褐色・マット・継ぎ目が暗い
              const v = 0.86 + 0.22 * HM.hash2((x / K) >> 2, (y / K) >> 2, 31) + (HM.hash2(x, y, 32) - 0.5) * 0.08;
              const e = cl.edge[i];
              dr = 152 * v * (1 - e * 0.35); dg = 132 * v * (1 - e * 0.38); db = 102 * v * (1 - e * 0.4);
              dgl = 0.03;
            } else if (tn === 4) { // 湿った泥：暗い茶色・ツヤ
              const v = 0.85 + 0.25 * HM.hash2((x / K) >> 3, (y / K) >> 3, 33);
              dr = 64 * v; dg = 45 * v; db = 31 * v;
              dgl = 0.36 * HM.smooth(0.002, 0.02, d);
            } else if (tn === 5) { // 溝の詰まり：黒褐色＋おがくず・繊維の明るい粒
              const v = 0.8 + 0.3 * HM.hash2(x >> 1, y >> 1, 34);
              const fleck = HM.hash2(x, y, 35) > 0.9 ? 1 : 0;
              dr = fleck ? 150 : 56 * v; dg = fleck ? 112 : 44 * v; db = fleck ? 66 : 30 * v;
              dgl = 0.12;
            } else { // 砂・ほこりの膜：粒状で明るい
              const g2 = HM.hash2(x, y, 36);
              const v = 0.82 + 0.3 * g2;
              dr = 178 * v; dg = 162 * v; db = 132 * v;
              dgl = 0.02;
            }
            // おがくずの斑点（参考動画②）
            if (tn !== 5 && cl.speck[i]) { dr = dr * 0.4 + 128 * 0.6; dg = dg * 0.4 + 90 * 0.6; db = db * 0.4 + 52 * 0.6; }
            // ブラシの毛目（薄い膜に筋が残る）
            const bs = cl.bstr[i];
            if (bs > 0 && d < 0.02) {
              const a = cl.bang[i] * TAU / 256;
              const s = Math.sin((x * -Math.sin(a) + y * Math.cos(a)) * 2.4 / K + HM.hash2(x >> 3, y >> 3, 37) * 3);
              const k = 1 + s * 0.16 * bs;
              dr *= k; dg *= k; db *= k;
            }
          }
          else if (this.straw[i] && d > 0.004) { const sv = 0.85 + 0.2 * HM.hash2(x, y, 8); dr = 196 * sv; dg = 164 * sv; db = 92 * sv; }
          else if (this.tint[i] === 1) { dr = 34 * nv; dg = 30 * nv; db = 30 * nv; }
          else if (this.tint[i] === 2) { dr = 110 * nv; dg = 80 * nv; db = 130 * nv; }
          else { dr = 74 * nv; dg = 56 * nv; db = 38 * nv; }
          r += (dr - r) * t; g += (dg - g) * t; b += (db - b) * t;
          gloss = gloss * (1 - t) + dgl * t;
        }
        // オイル
        const ol = this.oil[i];
        if (ol > 0) { const k = ol * 0.28; r *= 1 - k; g *= 1 - k * 1.05; b *= 1 - k * 1.15; gloss += ol * 0.55; }
        r *= ao; g *= ao; b *= ao;
        // 発光
        let emit = 0;
        if (sp.glow && m && d < 0.003) { emit = (1 - HM.smooth(0, 0.006, ex)) * (1 - HM.smooth(0, this.margin(reg) * 0.8, dp)) * 0.9; }
        else if (sp.heat) { emit = this.heat[i] * (reg === R.SOLE ? 0.06 + 0.9 * this.crack[i] * this.crack[i] : reg === R.WL ? 0.5 : 0.04) * (1 - HM.smooth(0, 0.02, d)); }
        else if (sp.slime) emit = 0.14;

        t0[o4] = r > 255 ? 255 : r < 0 ? 0 : r; t0[o4 + 1] = g > 255 ? 255 : g < 0 ? 0 : g; t0[o4 + 2] = b > 255 ? 255 : b < 0 ? 0 : b;
        t0[o4 + 3] = c * 255;
        t1[o4] = 128 + nx * 127; t1[o4 + 1] = 128 + ny * 127;
        t1[o4 + 2] = Math.min(1, gloss) * 255; t1[o4 + 3] = Math.min(1, emit) * 255;
        // 削り跡（種類・角度・新しさ）→ シェーダで画面解像度の筋を描く
        const t2 = this.t2; t2[o4] = m * 85; t2[o4 + 1] = this.mAng[i]; t2[o4 + 2] = m ? (1 - tOld) * (1 - HM.smooth(0.0015, 0.02, d)) * (1 - 0.5 * Math.min(1, ol)) * 255 : 0; t2[o4 + 3] = 0;
      }
    }

    flush() { // dirtyを陰影計算して返す
      const d = this.dirty;
      if (!d) return null;
      this.dirty = null;
      this.shadeRect(d.x0, d.y0, d.x1, d.y1);
      return d;
    }

    // ---------- 評価 ----------
    stats() {
      const S = { dirt: 0, soleEx: 0, wallEx: 0, flare: 0, red: 0, rasped: 0, oiled: 0, wallN: 0, lvl: [], lobeEx: [0, 0, 0], lobeN: [0, 0, 0], crumble: 0, slimeLeft: 0 };
      let lsum = 0, lsum2 = 0, ln = 0;
      for (let i = 0; i < this.N; i++) {
        if (this.cov0[i] <= 0) continue;
        const r = this.reg[i];
        if (this.cov[i] > 0) S.dirt += this.dirt[i];
        if (this.red[i]) S.red++;
        if (this.flare[i]) { S.flare += this.cov[i]; continue; }
        if (this.cov[i] <= 0) { if (r === R.WALL) S.crumble++; continue; }
        if (r === R.SOLE || r === R.BAR) S.soleEx += this.ex[i];
        if (r === R.WALL || r === R.WL) {
          S.wallEx += this.ex[i]; S.wallN++;
          if (this.mark[i] === 2) S.rasped++;
          if (this.oil[i] > 0.3) S.oiled++;
          if (r === R.WALL) {
            const lv = this.ex[i] - this.deep[i];
            lsum += lv; lsum2 += lv * lv; ln++;
            const l = this.lobe[i]; S.lobeEx[l] += lv; S.lobeN[l]++;
          }
        }
      }
      const I = this.init;
      const P = {};
      P.clean = I.dirt0 > 0 ? HM.clamp(1 - S.dirt / I.dirt0, 0, 1) : 1;
      P.sole = I.soleEx0 > 0 ? HM.clamp(1 - S.soleEx / I.soleEx0, 0, 1) : 1;
      P.wall = I.wallEx0 > 0 ? HM.clamp(1 - S.wallEx / I.wallEx0, 0, 1) : 1;
      P.flare = I.flareN > 0 ? HM.clamp(1 - S.flare / I.flareN, 0, 1) : 1;
      P.rasp = S.wallN ? HM.clamp(S.rasped / S.wallN / 0.6, 0, 1) : 0;
      P.oil = S.wallN ? HM.clamp(S.oiled / S.wallN / 0.7, 0, 1) : 0;
      const mean = ln ? lsum / ln : 0, sd = ln ? Math.sqrt(Math.max(0, lsum2 / ln - mean * mean)) : 0;
      P.level = HM.clamp(1 - sd / 0.05, 0, 1) * HM.clamp(1 - Math.abs(mean) / 0.08, 0, 1);
      if (this.digits.length > 1) {
        const ms = S.lobeEx.map((v, k) => S.lobeN[k] ? v / S.lobeN[k] : 0);
        P.balance = HM.clamp(1 - (Math.max(...ms) - Math.min(...ms)) / 0.04, 0, 1);
        P.lobeMeans = ms;
      }
      P.red = S.red; P.crumble = S.crumble;
      P.wallTask = P.wall * 0.65 + P.flare * 0.35;
      return P;
    }
  }
  HM.Hoof = Hoof;
})(window.HM);
