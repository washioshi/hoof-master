'use strict';
/* 蹄鉄外しのロジック（描画・時計・Math.random に依存しない。同じ seed と同じ操作なら同じ結果） */
(function (HM) {
  const D = HM.SHOE_DATA, T = D.tune, clamp = HM.clamp;

  // 馬ごとの蹄鉄を決める。first=最初の1頭（必ず履いている・易しい）
  HM.makeShoes = function (horse, first) {
    const d = D.species[horse.species.id], r = HM.rng((horse.seed ^ 0x5140e) >>> 0);
    const never = d.p[0] >= 1;
    const x = r(), mode = first && !never ? 1 : x < d.p[0] ? 0 : x < d.p[0] + d.p[1] ? 1 : 2;
    const tut = first && !horse.species.rare;
    const type = tut ? 'iron' : r.pick(d.types);
    return horse.hooves.map((hv, k) => (mode === 0 || (mode === 1 && k > 1)) ? null : HM.makeShoe(hv, type, first && k === 0));
  };
  HM.makeShoe = function (hv, type, tutorial) {
    const d = D.species[hv.sp.id], ty = D.types[type], r = HM.rng((hv.seed ^ 0x77aa) >>> 0);
    const n = tutorial ? 6 : r.int(d.nails[0], d.nails[1]);
    const s = {
      seed: hv.seed, type, nails: n, rust: r.range(ty.rust[0], ty.rust[1]), wear: r.range(ty.wear[0], ty.wear[1]), warp: r.range(ty.warp[0], ty.warp[1]),
      stamp: r.pick(D.stamps), ax: 0.86 * hv.width, ay: hv.len, asym: hv.asym, size: hv.size, tutorial: !!tutorial, bends: [], th: [],
      hold: 0, brittle: 0, pack: clamp(hv.dirt, 0, 2),
    };
    const L0 = Math.ceil(n / 2), R0 = n - L0;
    const side = (m, sg) => { for (let k = 0; k < m; k++) s.th.push(sg * (0.52 + (m > 1 ? k / (m - 1) : 0) * 1.0)); };
    side(L0, -1); side(R0, 1);
    if (hv.sp.lobes) s.th = [-0.2, -1.0, -1.32, -1.64, 0.2, 1.0, 1.32, 1.64].slice(0, n); // 指の外周にだけ打つ（指の谷間を避ける）
    for (let k = 0; k < n; k++) s.bends.push(tutorial ? 0.1 : r.range(d.bend[0], d.bend[1]));
    s.hold = tutorial ? 0.15 : clamp(ty.hold + s.rust * 0.14 + s.warp * 0.12 + r.range(-0.08, 0.08), 0.1, 1);
    s.brittle = tutorial ? 0 : clamp(d.brittle + r.range(-0.12, 0.15), 0, 1);
    return s;
  };
  HM.stars = (v) => { const n = v < 0.34 ? 1 : v < 0.62 ? 2 : 3; return '★'.repeat(n) + '☆'.repeat(3 - n); };

  class ShoeLogic {
    constructor(spec) {
      this.s = spec; this.rnd = HM.rng((spec.seed ^ 0xbeef) >>> 0);
      this.phase = 'clinch'; this.t = 0; this.idx = 0;
      this.raised = spec.bends.map(() => 0); this.q = spec.bends.map(() => 0); this.tries = spec.bends.map(() => 0);
      this.lift = [0, 0]; this.grip = [0, 0]; this.F = 0; this.side = 0; this.used = false; this.active = false;
      this.peel = 0; this.strain = 0; this.chips = 0; this.good = 0; this.total = 0; this.left = []; this.nail = 0; this.nailOut = 0;
      this.ev = []; this.align = 1; this.forced = false; this.want = 0;
      this.ph = this.rnd() * 6;
    }
    emit(type, o) { this.ev.push(Object.assign({ type }, o)); }
    take() { const e = this.ev; this.ev = []; return e; }

    // --- 1. クリンチを起こす ---
    get swing() { return 0.5 - 0.5 * Math.cos(this.t / T.swing * Math.PI * 2); } // 1 = 当てる瞬間
    hit(posErr, angErr) { // posErr: 0=中心 1=許容の端 / angErr: 0=真っ直ぐ 1=直角以上
      if (this.phase !== 'clinch') return null;
      const k = this.idx, tq = this.swing, tut = this.s.tutorial;
      if (posErr > 1.25 && !tut) {
        this.q[k] -= 0.15; this.tries[k]++;
        this.emit('skid', { k });
        if (this.tries[k] % 2 === 0 && this.rnd() < this.s.brittle * 0.5) this.chip(this.s.th[k], 0.5);
        return 'miss';
      }
      const q = 0.5 * tq + 0.3 * clamp(1 - posErr * 0.8, 0, 1) + 0.2 * (1 - clamp(angErr, 0, 1));
      const grade = q >= T.perfect ? 'perfect' : q >= T.good ? 'good' : 'weak';
      if (this.tries[k] === 0) this.q[k] += q;
      this.tries[k]++;
      this.raised[k] += grade === 'perfect' ? 1 : grade === 'good' ? 0.75 - this.s.bends[k] * 0.35 + (tut ? 0.5 : 0) : 0.45;
      const done = this.raised[k] >= 0.7;
      if (done) this.raised[k] = 1;
      this.emit('hit', { k, grade, q, done });
      if (done) {
        this.idx++;
        if (this.idx >= this.raised.length) { this.phase = 'pull'; this.emit('phase', { to: 'pull' }); }
      }
      return grade;
    }

    // --- 2. めくる / 3. 外れる --- 力の適正範囲
    band() {
      const s = this.s, near = this.phase === 'peel' ? 0.5 + this.peel * 0.5 : Math.min(this.lift[0], this.lift[1]);
      const im = this.phase === 'pull' ? Math.max(0, this.lift[this.side] - this.lift[1 - this.side]) : 0;
      const c = T.bandC + s.hold * T.bandHold + near * T.bandEnd + im * 0.1 + Math.sin(this.t * (1.3 + s.warp) + this.ph) * (0.015 + s.warp * 0.03);
      const w = (T.bandW - s.hold * T.bandWHold) * (s.tutorial ? 1.5 : 1) * 0.5;
      return [c - w, c + w];
    }
    // input: {active, side, force(0..1.2), align(-1..1)}
    step(dt, input) {
      this.t += dt;
      if (this.phase !== 'pull' && this.phase !== 'peel') { this.F *= Math.exp(-dt * 10); return; }
      const was = this.active; this.active = !!input.active;
      if (!this.active) {
        this.F *= Math.exp(-dt * 12);
        if (was) { this.used = false; this.emit('release', {}); }
        this.strain = Math.max(0, this.strain - dt); return;
      }
      if (!was) { if (this.phase === 'pull') this.side = input.side; this.emit('grip', { side: this.side }); }
      if (this.used) { this.F *= Math.exp(-dt * 6); return; } // 一段浮いたら持ち替え
      const heavy = this.phase === 'peel' ? 7 - this.peel * 3.5 : 11;
      const f0 = this.F;
      this.F += (clamp(input.force, 0, 1.2) - this.F) * Math.min(1, dt * heavy);
      const b = this.band(), al = clamp(input.align, 0, 1); this.align = al;
      const inb = this.F >= b[0] && this.F <= b[1], over = this.F > b[1];
      const speed = (this.F - f0) / Math.max(dt, 1e-3);
      if (this.F > b[0] * 0.85) { this.total += dt; if (inb) this.good += dt * al; }
      // 強引・斜め・急な引きは壁に負担をかける
      let load = 0;
      if (over) load += (this.F - b[1]) * 3 + 0.35;
      if (al < 0.6 && this.F > b[0]) load += (0.6 - al) * 1.5;
      if (speed > T.jerk) load += 0.8;
      this.strain = Math.max(Math.min(0, this.strain), this.strain + (load > 0 ? load * this.s.brittle * T.chipRate * dt : -dt * 0.4));
      if (this.strain >= 1) { this.strain = -0.6; this.chip(this.weakTh(), 1); }
      const eff = (inb ? 1 : over ? 1.15 : 0) * (0.25 + 0.75 * al);
      if (this.phase === 'pull') {
        const sd = this.side, im = this.lift[sd] - this.lift[1 - sd];
        let rate = T.liftRate * eff * (1.15 - 0.45 * this.s.hold);
        if (im >= T.imbalance - 0.05) { rate = 0; if (this.F > b[0]) this.emit('stuck', { side: sd }); }
        const cap = Math.min(1, (this.grip[sd] + 1) / T.notches);
        if (this.lift[sd] < 1) {
          this.lift[sd] = Math.min(cap, this.lift[sd] + rate * dt);
          if (this.lift[sd] >= cap - 1e-6) {
            this.grip[sd]++; this.lift[sd] = cap; this.used = true;
            this.emit('notch', { side: sd, n: this.grip[sd], q: al });
            this.want = this.lift[0] <= this.lift[1] ? 0 : 1;
            if (this.lift[0] >= 1 && this.lift[1] >= 1) { this.phase = 'peel'; this.emit('phase', { to: 'peel' }); }
          }
        } else if (this.F > b[0]) this.emit('stuck', { side: sd });
      } else {
        this.peel += dt / T.peelTime * eff * (1.1 - 0.3 * this.s.hold);
        if (inb || over) this.emit('peeling', {});
        if (over && this.F > b[1] + 0.22 && this.s.brittle > 0 && this.peel > 0.35) { this.forced = true; this.peel = 1; this.chip(this.weakTh(), 1); }
        if (this.peel >= 1) this.pop();
      }
    }
    weakTh() { // 力がかかっている側の釘のそば
      const c = this.s.th.filter(t => this.phase === 'peel' || (t < 0) === (this.side === 0));
      return (c.length ? c : this.s.th)[Math.floor(this.rnd() * (c.length || this.s.th.length))];
    }
    chip(th, size) { this.chips++; this.emit('chip', { th, size }); }
    pop() {
      this.peel = 1; this.phase = 'pop';
      // 起こし方が甘い釘ほど蹄に残る
      const n = this.s.nails, cand = [];
      for (let k = 0; k < n; k++) { const p = 0.06 + (1 - clamp(this.q[k], 0, 1)) * 0.5 + this.s.rust * 0.1; if (this.rnd() < p) cand.push(k); }
      if (this.s.tutorial && !cand.length) cand.push(1);
      this.left = cand.slice(0, 3);
      this.emit('pop', { forced: this.forced, left: this.left.length });
    }
    afterPop() { this.phase = this.left.length ? 'nails' : 'reveal'; this.emit('phase', { to: this.phase }); }
    // --- 4. 残った釘 ---
    pullNail(d) { // d: 引いた量 0..1
      if (this.phase !== 'nails') return;
      this.nailOut = Math.max(this.nailOut, clamp(d, 0, 1));
      if (this.nailOut >= 1) {
        this.emit('nail', { k: this.left[this.nail], n: this.nail });
        this.nail++; this.nailOut = 0;
        if (this.nail >= this.left.length) { this.phase = 'reveal'; this.emit('phase', { to: 'reveal' }); }
      }
    }
    get score() {
      const cq = this.q.reduce((a, v) => a + clamp(v, 0, 1), 0) / this.q.length;
      const pq = this.total > 0 ? clamp(this.good / this.total * 1.15, 0, 1) : 0;
      return Math.round(clamp(20 + 40 * cq + 40 * pq - Math.min(48, this.chips * 12) - (this.forced ? 10 : 0), 10, 100));
    }
  }
  HM.ShoeLogic = ShoeLogic;

  // ---------- 蹄モデルへの反映（釘穴・錆の跡・欠け） ----------
  HM.shoeOutline = function (hoof) { // r: フレアを除いた外周 / edge: フレア込みの外周（どちらも角度 th の関数）
    const n = 240, inR = new Float32Array(n), edge = new Float32Array(n), W = hoof.W, H = hoof.H;
    const cx = hoof.digits.reduce((a, d) => a + d.cx, 0) / hoof.digits.length, cy = hoof.digits.reduce((a, d) => a + d.cy, 0) / hoof.digits.length;
    for (let k = 0; k < n; k++) {
      const th = k / n * Math.PI * 2 - Math.PI, sx = Math.sin(th), sy = Math.cos(th);
      for (let r = 8; r < H; r += 0.5) {
        const x = Math.round(cx + sx * r), y = Math.round(cy + sy * r);
        if (x < 0 || y < 0 || x >= W || y >= H) break;
        const i = y * W + x; if (hoof.cov0[i] > 0.5) { edge[k] = r; if (!hoof.flare[i]) inR[k] = r; }
      }
    }
    const win = 3;
    const sm = (a, w) => a.map((_, k) => { let s = 0; for (let j = -w; j <= w; j++) s += a[(k + j + n) % n]; return s / (2 * w + 1); });
    const A = sm(inR, win), B = sm(edge, 1);
    const at = (a) => (th) => { let u = (th + Math.PI) / (Math.PI * 2) * n; u = (u % n + n) % n; const i = Math.floor(u), f = u - i; return a[i] * (1 - f) + a[(i + 1) % n] * f; };
    return { cx, cy, r: at(A), edge: at(B) };
  };
  HM.shoePoint = function (hoof, th, k) { // 蹄の中心から th 方向、外周の k 倍の位置（グリッド座標）
    const o = hoof.shoeOut || (hoof.shoeOut = HM.shoeOutline(hoof)), r = o.r(th) * k;
    return { x: o.cx + Math.sin(th) * r, y: o.cy + Math.cos(th) * r };
  };
  HM.shoeNailK = (hoof) => hoof.digits.length > 1 ? 0.965 : 0.925; // 釘穴の位置（外周に対する比）
  HM.shoePrint = function (hoof, shoe) {
    const R = HM.R, K = hoof.K, nz = new HM.Noise(shoe.seed + 5);
    for (let i = 0; i < hoof.N; i++) {
      if (hoof.cov0[i] <= 0) continue;
      const r = hoof.reg[i]; if (r !== R.WALL && r !== R.WL) continue;
      hoof.dirt[i] = 0; hoof.straw[i] = 0;
      const x = i % hoof.W, y = (i / hoof.W) | 0, n = nz.fbm(x / 12 / K, y / 12 / K, 3), k = shoe.rust * HM.smooth(0.35, 0.7, n) * 0.55, o = i * 3;
      const c = [128, 70, 34]; for (let j = 0; j < 3; j++) hoof.colOld[o + j] = hoof.colOld[o + j] * (1.12 - 0.12 * n) * (1 - k) + c[j] * k;
    }
    shoe.th.forEach(th => {
      const p = HM.shoePoint(hoof, th, HM.shoeNailK(hoof)), rr = 3.1 * K;
      for (let y = Math.floor(p.y - rr); y <= p.y + rr; y++) for (let x = Math.floor(p.x - rr); x <= p.x + rr; x++) {
        const d = Math.hypot(x - p.x, y - p.y); if (d > rr) continue;
        const i = y * hoof.W + x; if (!(hoof.cov0[i] > 0)) continue;
        const k = 1 - HM.smooth(rr * 0.45, rr, d); hoof.crackDeep[i] = Math.max(hoof.crackDeep[i], k * 1.5); hoof.top[i] -= 0.07 * k;
      }
    });
  };
  HM.shoeChip = function (hoof, th, size) {
    HM.shoePoint(hoof, 0, 1);
    const K = hoof.K, o = hoof.shoeOut, e = Math.max(o.r(th), Math.min(o.edge(th), o.r(th) * 1.08));
    const px = o.cx + Math.sin(th) * e, py = o.cy + Math.cos(th) * e, rr = (7 + 6 * size) * K;
    let n = 0;
    hoof.capsule(px, py, px, py, rr, (i, q, x, y) => {
      if (hoof.reg[i] !== HM.R.WALL) return;
      const j = q + (HM.hash2((x / (3 * K)) | 0, (y / (3 * K)) | 0, 5) - 0.5) * 0.5;
      if (j < 0.45) { hoof.cov[i] = 0; n++; } else if (j < 0.95) { hoof.ex[i] *= 0.35; hoof.mark[i] = 3; }
    });
    return n;
  };
})(window.HM);
