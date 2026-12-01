'use strict';
/* 汚れ落としの工程：汚れのモデル（乾いた泥の塊・溝の詰まり・湿った泥・砂の膜・小石・藁）と
   蹄ピック／蹄ブラシの処理。蹄そのものは削らない。 */
(function (HM) {
  const R = HM.R, TAU = Math.PI * 2;
  const T = { DRY: 3, WET: 4, PACK: 5, SAND: 6 };
  HM.CLEAN_PATTERNS = {
    bigMud:   { name: L('大きな泥が詰まった蹄', "Packed with big mud clumps"), dry: 1, clump: 24, cover: 0.82, thick: [0.03, 0.06], pack: 1.0, wet: 0, sand: 0.004, stones: 1, straw: 4 },
    fineMud:  { name: L('細かな泥が詰まった蹄', "Packed with fine mud"), dry: 1, clump: 11, cover: 0.62, thick: [0.012, 0.026], pack: 0.8, wet: 0, sand: 0.006, stones: 1, straw: 3 },
    stones:   { name: L('小石が挟まった蹄', "Pebbles stuck inside"), dry: 1, clump: 15, cover: 0.38, thick: [0.014, 0.03], pack: 0.9, wet: 0, sand: 0.004, stones: 6, straw: 3 },
    wetMud:   { name: L('湿った泥が付いた蹄', "Covered in wet mud"), dry: 0, clump: 0, cover: 0.85, thick: [0.014, 0.034], pack: 1.0, wet: 1, sand: 0.003, stones: 1, straw: 4 },
    dryCrust: { name: L('乾いた汚れが残った蹄', "Dried-on dirt"), dry: 1, clump: 10, cover: 0.55, thick: [0.006, 0.012], pack: 0.45, wet: 0, sand: 0.008, stones: 0, straw: 2 },
  };
  HM.CLEAN_ORDER = ['bigMud', 'fineMud', 'stones', 'wetMud', 'dryCrust'];

  class Clean {
    constructor(hoof, patternId, seed, opt) {
      this.pow = (opt && opt.power) || 1; this.light = (opt && opt.light) || 1;
      this.h = hoof; this.K = hoof.K; this.pid = patternId; this.P = HM.CLEAN_PATTERNS[patternId];
      const N = hoof.N;
      this.edge = new Float32Array(N); this.speck = new Uint8Array(N);
      this.bstr = new Float32Array(N); this.bang = new Uint8Array(N);
      this.clump = new Int32Array(N).fill(-1); this.block = new Uint8Array(N);
      this.clumps = []; this.stones = []; this.straws = []; this.parts = [];
      this.removed = { clumps: 0, stones: 0, straw: 0, plugs: 0 };
      this.rnd = HM.rng(seed);
      hoof.cl = this;
      this.generate();
    }

    // 蛙尖（溝の向きの基準）
    apexOf(d) { const va = 0.28 * d.ay * d.sc, c = Math.cos(d.rot), s = Math.sin(d.rot); return { x: d.cx - va * s, y: d.cy + va * c }; }

    generate() {
      const h = this.h, P = this.P, K = this.K, W = h.W, H = h.H, rnd = this.rnd;
      const nz = new HM.Noise((h.spec.seed ^ 0x5a5a) >>> 0), seed = h.spec.seed % 9973 + 11;
      const clumpMap = new Map();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        h.dirt[i] = 0; h.straw[i] = 0; h.tint[i] = 0;
        if (h.cov[i] <= 0.3) continue;
        const reg = h.reg[i], bx = x / K, by = y / K;
        if (reg === R.BULB) continue;
        if (reg === R.WALL && !h.flare[i]) { // 壁の縁は少しだけ
          if (nz.fbm(bx / 20, by / 20, 3) > 0.62) { h.dirt[i] = 0.006; h.tint[i] = T.SAND; }
          continue;
        }
        if (reg === R.GROOVE) { // 溝は詰まる
          const fill = Math.max(0, 0.53 - h.top[i]) * (0.8 + 0.3 * nz.fbm(bx / 9, by / 9, 3)) * P.pack + 0.006;
          h.dirt[i] = fill; h.tint[i] = P.wet ? T.WET : T.PACK;
          continue;
        }
        const n = nz.fbm(bx / 34 + 3, by / 34, 4);
        const near = reg === R.FROG ? 0.55 : 1; // 蛙の上は薄め
        const cover = n > 1 - P.cover * near * 1.08;
        if (cover) {
          const th = (P.thick[0] + (P.thick[1] - P.thick[0]) * HM.smooth(1 - P.cover, 1, n)) * (reg === R.FROG ? 0.6 : 1);
          if (P.dry) {
            const wx = bx + (nz.n(bx / 7, by / 7) - 0.5) * 4, wy = by + (nz.n(bx / 7 + 9, by / 7) - 0.5) * 4;
            const vo = HM.voronoi(wx / P.clump, wy / P.clump, seed);
            const e = 1 - HM.smooth(0.0, 0.09, vo.d2 - vo.d1);
            this.edge[i] = e;
            const id = vo.id;
            let c = clumpMap.get(id);
            if (!c) { c = { id: this.clumps.length, cells: [], force: 0, sx: 0, sy: 0, mass: 0, broken: false }; clumpMap.set(id, c); this.clumps.push(c); }
            c.cells.push(i); c.sx += x; c.sy += y; c.mass += th;
            this.clump[i] = c.id;
            h.dirt[i] = th * (1 - e * 0.45); h.tint[i] = T.DRY;
          } else {
            h.dirt[i] = th * (0.75 + 0.35 * nz.fbm(bx / 12, by / 12, 2)); h.tint[i] = T.WET;
          }
        } else if (P.sand > 0) {
          const s = nz.fbm(bx / 18 + 7, by / 18, 3);
          if (s > 0.35) { h.dirt[i] = P.sand * (0.6 + s); h.tint[i] = T.SAND; }
        }
        if (h.dirt[i] > 0.004 && HM.hash2(x >> 1, y >> 1, seed) > 0.965) this.speck[i] = 1;
      }
      // 小さすぎる塊は塊扱いしない（ただの膜に）
      for (const c of this.clumps) {
        c.n = c.cells.length; c.cx = c.sx / Math.max(1, c.n); c.cy = c.sy / Math.max(1, c.n);
        c.r = Math.sqrt(c.n / Math.PI); c.th = c.mass / Math.max(1, c.n);
        if (c.n < 18 * K * K) { for (const i of c.cells) { this.clump[i] = -1; h.tint[i] = T.SAND; this.edge[i] *= 0.3; } c.broken = true; c.tiny = true; }
      }
      this.placeStones(Math.ceil(P.stones * this.light));
      this.placeStraw(Math.ceil(P.straw * this.light));
      // 初期量
      let m = 0, a = 0;
      for (let i = 0; i < h.N; i++) { if (h.cov[i] > 0.3 && h.reg[i] !== R.BULB && h.reg[i] !== R.WALL) a++; m += h.dirt[i]; h.dirt0[i] = h.dirt[i]; }
      this.mass0 = m; this.area = a;
      this.clumpTotal = this.clumps.filter(c => !c.tiny).length;
    }

    placeStones(n) {
      const h = this.h, K = this.K, rnd = this.rnd, W = h.W;
      for (let k = 0, tries = 0; k < n && tries < 400; tries++) {
        const x = rnd.int(10, W - 10), y = rnd.int(10, h.H - 10), i = y * W + x;
        const reg = h.reg[i];
        if (!(reg === R.GROOVE || reg === R.WL || (reg === R.SOLE && rnd() < 0.3))) continue;
        if (this.stones.some(s => Math.hypot(s.x - x, s.y - y) < 18 * K)) continue;
        const r = (3.2 + rnd() * 3.2) * K;
        const tone = 90 + rnd() * 70;
        const st = { x, y, r, wedge: 0.9 + rnd() * 0.9, force: 0, out: false, rot: rnd() * TAU, jig: 0, col: [tone, tone * (0.92 + rnd() * 0.1), tone * (0.8 + rnd() * 0.15)], shape: [] };
        for (let a = 0; a < 9; a++) st.shape.push(0.82 + rnd() * 0.3);
        this.stones.push(st); k++;
        this.capsuleCells(x, y, x, y, r * 0.95, (j) => { this.block[j] = 1; });
      }
    }

    placeStraw(n) {
      const h = this.h, K = this.K, rnd = this.rnd, W = h.W;
      for (let k = 0, tries = 0; k < n && tries < 300; tries++) {
        const x = rnd.int(20, W - 20), y = rnd.int(20, h.H - 20), i = y * W + x;
        if (h.dirt[i] < 0.01 || h.reg[i] === R.WALL) continue;
        const a = rnd() * TAU, len = (22 + rnd() * 30) * K, pts = [];
        let px = x, py = y, aa = a;
        for (let s = 0; s <= 12; s++) { pts.push([px, py]); aa += (rnd() - 0.5) * 0.25; px += Math.cos(aa) * len / 12; py += Math.sin(aa) * len / 12; }
        if (!pts.every(p => { const j = Math.round(p[1]) * W + Math.round(p[0]); return p[0] > 2 && p[1] > 2 && p[0] < W - 2 && p[1] < h.H - 2 && h.cov[j] > 0.5 && h.reg[j] !== R.BULB; })) continue; // 蹄の外にはみ出さない
        this.straws.push({ pts, tangle: rnd() < 0.45 ? 2 : 1, hooked: -1, pulled: 0, out: false, w: (1.2 + rnd() * 0.8) * K, tone: 0.85 + rnd() * 0.25 }); k++;
      }
    }

    capsuleCells(x0, y0, x1, y1, r, fn) {
      const h = this.h, W = h.W;
      const minx = Math.max(0, Math.floor(Math.min(x0, x1) - r)), maxx = Math.min(W - 1, Math.ceil(Math.max(x0, x1) + r));
      const miny = Math.max(0, Math.floor(Math.min(y0, y1) - r)), maxy = Math.min(h.H - 1, Math.ceil(Math.max(y0, y1) + r));
      const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy, r2 = r * r;
      for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
        let t = L2 > 0 ? ((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x + 0.5 - (x0 + t * dx), ey = y + 0.5 - (y0 + t * dy), d2 = ex * ex + ey * ey;
        if (d2 >= r2) continue;
        const i = y * W + x;
        if (h.cov[i] <= 0) continue;
        fn(i, Math.sqrt(d2) / r, x, y);
      }
      h.markDirty(minx, miny, maxx, maxy);
    }

    newEv() { return { removed: 0, kinds: {}, clumpBreak: [], plugs: [], stonePop: [], stoneTick: 0, strawOut: [], strawPull: 0, strawSnap: 0, smear: 0, frogDig: 0, horn: 0, crumbs: 0, brushed: 0, cells: 0 }; }

    // ---------- 蹄ピック ----------
    pick(x0, y0, x1, y1, st) {
      const h = this.h, K = this.K, e = this.newEv();
      const segC = Math.hypot(x1 - x0, y1 - y0); if (segC < 0.01) return e;
      const seg = segC / K, dx = (x1 - x0) / segC, dy = (y1 - y0) / segC;
      this.stoneContact(x0, y0, x1, y1, dx, dy, seg, e);
      this.strawContact(x1, y1, dx, dy, segC, e, st);
      const r = 5 * K * Math.sqrt(this.pow);
      const d0 = h.digits[0];
      const touchedClumps = new Map();
      let packAcc = 0, wetAcc = 0;
      this.capsuleCells(x0, y0, x1, y1, r, (i, q, x, y) => {
        if (this.block[i]) return;
        const w = 1 - q * q;
        const d = h.dirt[i], tn = h.tint[i], reg = h.reg[i];
        e.cells++;
        if (d <= 0.0006) { if (reg === R.FROG && q < 0.5) e.frogDig++; else e.horn++; return; }
        if (tn === T.DRY && this.clump[i] >= 0) {
          const c = this.clumps[this.clump[i]];
          if (!c.broken) { touchedClumps.set(c.id, (touchedClumps.get(c.id) || 0) + w); if (this.edge[i] > 0.4 && q < 0.6 && this.rnd() < 0.08) { const rm = Math.min(d, 0.004); h.dirt[i] -= rm; e.crumbs++; e.removed += rm; } return; }
        }
        let rm = 0;
        if (tn === T.PACK || (tn === T.WET && reg === R.GROOVE)) {
          // 溝：向きに沿うほど効く（踵→つま先はさらに）
          const d = h.digits[h.lobe[i]] || d0, ap = this.apexOf(d);
          let gx = ap.x - x, gy = ap.y - y; const gl = Math.hypot(gx, gy) || 1; gx /= gl; gy /= gl;
          const dot = dx * gx + dy * gy;
          const align = 0.3 + 0.7 * Math.abs(dot) + (dot > 0.3 ? 0.25 : 0);
          rm = Math.min(h.dirt[i], (0.0075 * seg + 0.0015) * w * align * this.pow);
          packAcc += rm;
        } else if (tn === T.WET) {
          rm = Math.min(h.dirt[i], (0.0085 * seg + 0.001) * w * this.pow);
          wetAcc += rm;
        } else if (tn === T.DRY) {
          rm = Math.min(h.dirt[i], (0.005 * seg) * w * this.pow);
          e.crumbs += rm > 0.002 ? 1 : 0;
        } else { // 砂・膜：ピックではほとんど取れない
          rm = Math.min(h.dirt[i], 0.0007 * seg * w);
        }
        if (rm > 0) { h.dirt[i] -= rm; e.removed += rm; e.kinds[tn] = (e.kinds[tn] || 0) + rm; }
        if (h.dirt[i] < 0.0006) h.dirt[i] = 0;
      });
      // 乾いた泥の塊：力が溜まると塊ごと剥がれる
      touchedClumps.forEach((wsum, id) => {
        const c = this.clumps[id];
        const edgeBonus = Math.hypot(x1 - c.cx, y1 - c.cy) > c.r * 0.55 ? 1.5 : 1; // 縁からこじると剥がれやすい
        c.force += seg * K / Math.max(4 * K, c.r * 1.7) * edgeBonus * this.pow * Math.min(1, wsum / (8 * K));
        c.shake = 1;
        if (c.force >= 1) this.breakClump(c, e, dx, dy);
      });
      // 溝の詰まり：一定量ごとに棒状の塊が抜ける
      st.pack = (st.pack || 0) + packAcc;
      // 溝の詰まりがまとまって抜ける
      if (st.pack > 3 * K * K) { e.plugs.push({ x: x1, y: y1, dx, dy, amt: st.pack }); st.pack = 0; this.removed.plugs++; }
      // 湿った泥：一部が進行方向へ伸びて残る
      if (wetAcc > 0) {
        const keep = wetAcc * 0.32, ax = x1 + dx * 5 * K, ay = y1 + dy * 5 * K;
        let cnt = 0; this.capsuleCells(x1, y1, ax, ay, 3.2 * K, () => cnt++);
        if (cnt) this.capsuleCells(x1, y1, ax, ay, 3.2 * K, (i, q) => {
          if (this.block[i] || h.reg[i] === R.WALL) return;
          const add = keep / cnt * 2 * (1 - q);
          if (h.dirt[i] < 0.0006) h.tint[i] = T.WET;
          if (h.tint[i] === T.WET || h.tint[i] === T.SAND) { h.tint[i] = T.WET; h.dirt[i] = Math.min(0.03, h.dirt[i] + add); }
        });
        e.removed -= keep; e.smear = wetAcc;
      }
      return e;
    }

    breakClump(c, e, dx, dy) {
      const h = this.h;
      c.broken = true;
      let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9, mass = 0;
      for (const i of c.cells) {
        const x = i % h.W, y = (i / h.W) | 0;
        mass += h.dirt[i];
        // 剥がれた跡には薄い粉と湿った跡が残る（ブラシで仕上げる）
        h.dirt[i] = h.dirt[i] > 0.002 ? 0.0035 + this.edge[i] * 0.003 : 0; h.tint[i] = T.SAND; this.edge[i] = 0;
        if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
      }
      h.markDirty(minx, miny, maxx, maxy);
      e.removed += mass; this.removed.clumps++;
      e.clumpBreak.push({ x: c.cx, y: c.cy, r: c.r, th: c.th, dx, dy, seed: c.id });
    }

    stoneContact(x0, y0, x1, y1, dx, dy, seg, e) {
      const K = this.K;
      for (const s of this.stones) {
        if (s.out) continue;
        const px = x1 - s.x, py = y1 - s.y, dist = Math.hypot(px, py);
        if (dist > s.r + 3.5 * K) continue;
        // 石に当たる：すり抜けずに「こじる」力になる。外向き・接線方向の動きが効く
        const nx = px / (dist || 1), ny = py / (dist || 1);
        const outward = Math.max(0, dx * nx + dy * ny), tang = Math.abs(dx * -ny + dy * nx);
        s.force += seg * (0.05 + 0.1 * outward + 0.06 * tang) / s.wedge;
        s.jig = 1; e.stoneTick++;
        if (s.force >= 1) this.popStone(s, e, nx, ny);
      }
    }

    popStone(s, e, nx, ny) {
      s.out = true; this.removed.stones++;
      this.capsuleCells(s.x, s.y, s.x, s.y, s.r * 0.95, (j) => { this.block[j] = 0; this.h.dirt[j] = Math.min(this.h.dirt[j], 0.003); this.h.tint[j] = T.SAND; });
      e.stonePop.push({ s, nx, ny });
    }

    strawContact(x, y, dx, dy, segC, e, st) {
      const K = this.K;
      // すでに引っかけている藁を引く
      if (st.straw != null) {
        const sw = this.straws[st.straw];
        if (sw && !sw.out) {
          const hk = sw.hooked;
          const tx = x - sw.pts[hk][0], ty = y - sw.pts[hk][1];
          for (let k = 0; k < sw.pts.length; k++) { const f = Math.max(0.15, 1 - Math.abs(k - hk) / sw.pts.length * (sw.tangle > 1 ? 1.8 : 1.1)); sw.pts[k][0] += tx * f; sw.pts[k][1] += ty * f; }
          sw.pulled += segC; e.strawPull += segC;
          if (sw.pulled > 26 * K) {
            if (sw.tangle > 1) { // 途中で切れて半分残る
              const keep = sw.pts.slice(Math.ceil(sw.pts.length / 2));
              e.strawOut.push({ pts: sw.pts.slice(0, Math.ceil(sw.pts.length / 2) + 1).map(p => p.slice()), w: sw.w, tone: sw.tone });
              sw.pts = keep.length >= 3 ? keep : sw.pts.slice(-3); sw.tangle = 1; sw.hooked = -1; sw.pulled = 0; st.straw = null; e.strawSnap++;
            } else { sw.out = true; this.removed.straw++; e.strawOut.push({ pts: sw.pts.map(p => p.slice()), w: sw.w, tone: sw.tone }); st.straw = null; }
          }
          return;
        }
        st.straw = null;
      }
      // 新しく引っかける
      for (let n = 0; n < this.straws.length; n++) {
        const sw = this.straws[n]; if (sw.out) continue;
        let best = -1, bd = 3.5 * K;
        sw.pts.forEach((p, k) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = k; } });
        if (best >= 0) { sw.hooked = best; sw.pulled = 0; st.straw = n; e.strawPull += 0.01; return; }
      }
    }

    // ---------- 蹄ブラシ ----------
    brush(x0, y0, x1, y1) {
      const h = this.h, K = this.K, e = this.newEv();
      const segC = Math.hypot(x1 - x0, y1 - y0); if (segC < 0.01) return e;
      const seg = segC / K;
      const ang = Math.round((Math.atan2(y1 - y0, x1 - x0) / TAU) * 256) & 255;
      this.capsuleCells(x0, y0, x1, y1, 19 * K, (i, q) => {
        if (this.block[i]) return;
        const w = (1 - q * q) * this.pow, d = h.dirt[i], tn = h.tint[i];
        e.cells++;
        if (d <= 0.0006) return;
        let rm = 0;
        if (tn === T.SAND) rm = (0.0016 * seg) * w;
        else if (tn === T.WET) rm = (d < 0.012 ? 0.0009 : 0.0002) * seg * w;
        else if (tn === T.DRY) rm = (this.clump[i] >= 0 && !this.clumps[this.clump[i]].broken ? 0.00008 : 0.0012) * seg * w;
        else rm = 0.00015 * seg * w;
        rm = Math.min(d, rm);
        h.dirt[i] = d - rm; e.removed += rm; e.brushed += rm;
        if (h.dirt[i] < 0.0007) h.dirt[i] = 0;
        // 毛目：流れた向きに筋が残る
        this.bstr[i] = Math.min(1, this.bstr[i] + 0.35 * w); this.bang[i] = ang;
      });
      return e;
    }

    // ---------- 長押し：一点を丁寧に ----------
    detail(x, y, dt) {
      const h = this.h, K = this.K, e = this.newEv();
      for (const s of this.stones) {
        if (s.out) continue;
        const dist = Math.hypot(x - s.x, y - s.y);
        if (dist < s.r + 4 * K) { s.force += dt * 1.3 / s.wedge; s.jig = 1; e.stoneTick++; if (s.force >= 1) this.popStone(s, e, (x - s.x) / (dist || 1), (y - s.y) / (dist || 1)); return e; }
      }
      this.capsuleCells(x, y, x, y, 4 * K, (i, q) => {
        if (this.block[i]) return;
        const d = h.dirt[i]; if (d <= 0.0006) return;
        if (h.tint[i] === T.DRY && this.clump[i] >= 0 && !this.clumps[this.clump[i]].broken) {
          const c = this.clumps[this.clump[i]]; c.force += dt * 0.9 / Math.max(1, c.r / (10 * K)); c.shake = 1;
          if (c.force >= 1) this.breakClump(c, e, 0, 1);
          return;
        }
        const rm = Math.min(d, 0.03 * dt * (1 - q));
        h.dirt[i] -= rm; e.removed += rm; e.cells++;
        if (h.dirt[i] < 0.0006) h.dirt[i] = 0;
      });
      return e;
    }

    // ---------- 振り返り ----------
    stats() {
      const h = this.h;
      let m = 0, clean = 0, film = 0;
      for (let i = 0; i < h.N; i++) {
        if (h.cov[i] <= 0.3) continue;
        const reg = h.reg[i];
        m += h.dirt[i];
        if (reg === R.BULB || reg === R.WALL) continue;
        if (h.dirt[i] < 0.0035) clean++;
        if (h.dirt[i] > 0.0006 && h.dirt[i] < 0.012) film++;
      }
      const stonesLeft = this.stones.filter(s => !s.out).length, strawLeft = this.straws.filter(s => !s.out).length;
      return {
        removal: HM.clamp(1 - m / Math.max(1e-6, this.mass0), 0, 1),
        area: HM.clamp(clean / Math.max(1, this.area), 0, 1),
        film: film / Math.max(1, this.area),
        stonesLeft, strawLeft, stones: this.stones.length, straw: this.straws.length,
        foreignLeft: stonesLeft + strawLeft, removed: this.removed,
      };
    }

    // ---------- 描画（小石・藁・剥がれた物） ----------
    update(dt) {
      for (const s of this.stones) s.jig = Math.max(0, s.jig - dt * 6);
      for (const c of this.clumps) if (c.shake) c.shake = Math.max(0, c.shake - dt * 5);
      const P = this.parts;
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i]; p.t += dt;
        if (p.lift > 0) { p.lift -= dt; p.sc = 1 + 0.08 * (1 - Math.max(0, p.lift) / 0.12); if (p.lift > 0) continue; }
        p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        if (p.floor != null && p.y > p.floor && p.vy > 0) { // 膝（エプロン）で一度跳ねる
          if (p.bounces > 0) { p.y = p.floor; p.vy *= -0.35; p.vx *= 0.6; p.vr *= 0.5; p.bounces--; if (p.onBounce) p.onBounce(p); }
          else p.floor = null;
        }
        if (p.t > 2.5 || p.y > (this.maxY || 2000)) P.splice(i, 1);
      }
    }

    // 画面座標の破片（塊・棒・石・藁）
    spawnChunk(sx, sy, rPx, th, dx, dy, seed, floor) {
      const rnd = HM.rng(seed * 7 + 3), pts = [];
      const n = 9;
      for (let k = 0; k < n; k++) { const a = k / n * TAU; pts.push([Math.cos(a) * rPx * (0.7 + rnd() * 0.45), Math.sin(a) * rPx * (0.7 + rnd() * 0.45)]); }
      this.parts.push({ kind: "clump", x: sx, y: sy, vx: dx * 90 + (rnd() - 0.5) * 60, vy: -40 - rnd() * 60, rot: 0, vr: (rnd() - 0.5) * 5, pts, t: 0, lift: 0.12, sc: 1, floor: null, bounces: 0, th, light: 0.86 + rnd() * 0.2 });
      // 小さなかけら
      const nc = Math.min(8, 2 + Math.round(rPx / 10));
      for (let k = 0; k < nc; k++) { const a = rnd() * TAU, rr = rPx * (0.15 + rnd() * 0.2); const p2 = []; for (let j = 0; j < 5; j++) { const b = j / 5 * TAU; p2.push([Math.cos(b) * rr * (0.6 + rnd() * 0.5), Math.sin(b) * rr * (0.6 + rnd() * 0.5)]); } this.parts.push({ kind: 'clump', x: sx + Math.cos(a) * rPx * 0.8, y: sy + Math.sin(a) * rPx * 0.8, vx: Math.cos(a) * 120 + dx * 60, vy: -80 - rnd() * 120, rot: rnd() * 6, vr: (rnd() - 0.5) * 14, pts: p2, t: 0, lift: 0, sc: 1, floor: null, bounces: 0, th, light: 0.8 + rnd() * 0.3 }); }
    }

    draw(c, toScreen, scale, time) {
      const K = this.K;
      // 乾いた泥の塊が緩む演出：割れ目に沿って細い明るい線
      for (const cl of this.clumps) {
        if (cl.broken || cl.tiny || cl.force < 0.25 || !cl.shake) continue; // 触れている間だけ、緩んだ塊の縁がわずかに浮く
        const p = toScreen(cl.cx, cl.cy), r = cl.r * scale;
        c.strokeStyle = `rgba(235,215,180,${(0.08 + cl.force * 0.2) * cl.shake})`; c.lineWidth = 0.8 + cl.force;
        const j = (cl.shake || 0) * 1.5;
        c.beginPath(); c.ellipse(p.x + (Math.random() - 0.5) * j, p.y + (Math.random() - 0.5) * j, r * 0.98, r * 0.92, 0, 0, TAU); c.stroke();
      }
      // 藁
      for (const sw of this.straws) {
        if (sw.out) continue;
        const pts = sw.pts.map(q => toScreen(q[0], q[1]));
        const w = sw.w * scale;
        for (let k = 0; k < pts.length - 1; k++) {
          const q = sw.pts[k], i = Math.round(q[1]) * this.h.W + Math.round(q[0]);
          const buried = sw.hooked < 0 && this.h.dirt[i] > 0.016 && k % 3 !== 0;
          c.strokeStyle = buried ? `rgba(120,95,50,0.35)` : `rgb(${196 * sw.tone | 0},${165 * sw.tone | 0},${92 * sw.tone | 0})`;
          c.lineWidth = w; c.lineCap = 'round';
          c.beginPath(); c.moveTo(pts[k].x, pts[k].y); c.lineTo(pts[k + 1].x, pts[k + 1].y); c.stroke();
          if (!buried) { c.strokeStyle = 'rgba(255,240,190,0.45)'; c.lineWidth = Math.max(0.6, w * 0.3); c.beginPath(); c.moveTo(pts[k].x - w * 0.2, pts[k].y - w * 0.2); c.lineTo(pts[k + 1].x - w * 0.2, pts[k + 1].y - w * 0.2); c.stroke(); }
        }
      }
      // 小石
      for (const s of this.stones) {
        if (s.out) continue;
        const p = toScreen(s.x, s.y), r = s.r * scale, j = s.jig * Math.min(2.2, r * 0.15);
        drawPebble(c, p.x + Math.sin(time * 60) * j, p.y + Math.cos(time * 47) * j * 0.6, r, s.rot + Math.sin(time * 40) * s.jig * 0.12, s.col, s.shape, 0.55);
      }
      // 剥がれた物
      for (const p of this.parts) {
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(p.sc || 1, p.sc || 1);
        const al = Math.min(1, 3 - p.t);
        c.globalAlpha = Math.max(0, al);
        if (p.kind === 'clump') {
          // 外側：乾いて暗い殻、内側：明るい断面（指示書6章）
          c.fillStyle = `rgb(${120 * p.light | 0},${102 * p.light | 0},${78 * p.light | 0})`;
          path(c, p.pts); c.fill();
          c.fillStyle = `rgb(${186 * p.light | 0},${164 * p.light | 0},${126 * p.light | 0})`;
          c.save(); c.scale(0.7, 0.62); c.translate(p.pts[0][0] * 0.08, -p.pts[0][1] * 0.1); path(c, p.pts); c.fill(); c.restore();
          c.strokeStyle = 'rgba(40,28,16,0.55)'; c.lineWidth = 1; path(c, p.pts); c.stroke();
        } else if (p.kind === 'plug') {
          c.fillStyle = '#3a2c1c'; c.beginPath(); c.ellipse(0, 0, p.len, p.wid, 0, 0, TAU); c.fill();
          c.fillStyle = 'rgba(150,112,66,0.8)'; for (let k = 0; k < 5; k++) { c.fillRect(-p.len * 0.6 + k * p.len * 0.3, -p.wid * 0.3 + (k % 2) * p.wid * 0.4, 2, 1.5); }
          c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.ellipse(-p.len * 0.2, -p.wid * 0.4, p.len * 0.5, p.wid * 0.25, 0, 0, TAU); c.fill();
        } else if (p.kind === 'stone') {
          drawPebble(c, 0, 0, p.r, 0, p.s.col, p.s.shape, 0);
        } else if (p.kind === 'straw') {
          c.strokeStyle = `rgb(${196 * p.tone | 0},${165 * p.tone | 0},${92 * p.tone | 0})`; c.lineWidth = p.w; c.lineCap = 'round';
          c.beginPath(); p.pts.forEach((q, k) => k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke();
        }
        c.restore();
      }
      c.globalAlpha = 1;
    }
  }

  function path(c, pts) { c.beginPath(); pts.forEach((q, k) => k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); }
  function drawPebble(c, x, y, r, rot, col, shape, embed) {
    c.save(); c.translate(x, y); c.rotate(rot);
    // 影（埋まり具合で弱く）
    c.fillStyle = `rgba(0,0,0,${0.35 * (1 - embed * 0.5)})`;
    c.beginPath(); shape.forEach((s, k) => { const a = k / shape.length * TAU; const px = Math.cos(a) * r * s + r * 0.18, py = Math.sin(a) * r * s * 0.9 + r * 0.22; k ? c.lineTo(px, py) : c.moveTo(px, py); }); c.closePath(); c.fill();
    const g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.15);
    g.addColorStop(0, `rgb(${Math.min(255, col[0] * 1.45) | 0},${Math.min(255, col[1] * 1.45) | 0},${Math.min(255, col[2] * 1.45) | 0})`);
    g.addColorStop(0.55, `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`);
    g.addColorStop(1, `rgb(${col[0] * 0.45 | 0},${col[1] * 0.45 | 0},${col[2] * 0.45 | 0})`);
    c.fillStyle = g;
    c.beginPath(); shape.forEach((s, k) => { const a = k / shape.length * TAU; const px = Math.cos(a) * r * s, py = Math.sin(a) * r * s * 0.9; k ? c.lineTo(px, py) : c.moveTo(px, py); }); c.closePath(); c.fill();
    // 泥に埋まった下半分
    if (embed > 0) { c.fillStyle = `rgba(70,52,34,${embed * 0.6})`; c.beginPath(); c.ellipse(0, r * 0.45, r * 1.05, r * 0.5, 0, 0, Math.PI); c.fill(); }
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(-r * 0.32, -r * 0.38, r * 0.28, r * 0.14, -0.6, 0, TAU); c.fill();
    c.restore();
  }
  HM.Clean = Clean;
  HM.CLEAN_T = T;
})(window.HM);
