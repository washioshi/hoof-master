'use strict';
/* サウンド：起動時に全SE/BGMを合成 → RMS実測で正規化 → AudioBuffer */
(function (HM) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const A = HM.audio = { ok: false, muted: false, report: {}, loops: {} };

  // ---- 簡易バイクアッド（RBJ） ----
  function Biquad(type, f, q, sr) {
    const w = 2 * Math.PI * f / sr, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }
  Biquad.prototype.p = function (x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y;
  };

  function makeData(sr, dur, fn) {
    const n = Math.max(1, Math.floor(sr * dur));
    const L = new Float32Array(n), R = new Float32Array(n);
    fn(L, R, n, sr);
    return [L, R];
  }
  function loopFade(ch, sr, fade) { // ループ端をクロスフェード
    const n = ch[0].length, f = Math.floor(sr * fade);
    for (const c of ch) for (let i = 0; i < f; i++) { const t = i / f; const a = c[i], b = c[n - f + i]; c[i] = a * t + b * (1 - t); }
    return ch.map(c => c.slice(0, n - f));
  }
  function trimLead(ch, th) { // 先頭無音トリム
    let s = 0; const c = ch[0];
    while (s < c.length - 1 && Math.abs(c[s]) < th && Math.abs(ch[1][s]) < th) s++;
    return s > 0 ? ch.map(x => x.slice(s)) : ch;
  }
  function activeRMS(ch) { // 無音部を除いた RMS（20ms 窓で -50dB 以上）
    const c = ch[0], c2 = ch[1], win = 882;
    let sum = 0, cnt = 0;
    for (let s = 0; s < c.length; s += win) {
      let ws = 0, n = 0;
      for (let i = s; i < Math.min(c.length, s + win); i++) { const v = (c[i] + c2[i]) * 0.5; ws += v * v; n++; }
      const r = Math.sqrt(ws / n);
      if (r > 0.00316 * peakOf(ch)) { sum += ws; cnt += n; }
    }
    return cnt ? Math.sqrt(sum / cnt) : 0;
  }
  function peakOf(ch) { if (ch._pk) return ch._pk; let p = 0; for (const c of ch) for (let i = 0; i < c.length; i++) p = Math.max(p, Math.abs(c[i])); ch._pk = p || 1e-9; return ch._pk; }
  function normalize(name, ch, targetDb) {
    const before = activeRMS(ch);
    const tgt = Math.pow(10, targetDb / 20);
    const g = before > 0 ? tgt / before : 1;
    for (const c of ch) for (let i = 0; i < c.length; i++) { let v = c[i] * g; if (Math.abs(v) > 0.9) v = Math.sign(v) * (0.9 + 0.1 * Math.tanh((Math.abs(v) - 0.9) * 10)); c[i] = v; }
    delete ch._pk;
    const after = activeRMS(ch);
    A.report[name] = { targetDb, measuredDb: +(20 * Math.log10(after || 1e-9)).toFixed(1), peakDb: +(20 * Math.log10(peakOf(ch))).toFixed(1), gain: +g.toFixed(2) };
    return ch;
  }

  const rnd = HM.rng(1234);
  const noise = () => rnd() * 2 - 1;
  // 乾いた泥が割れて剥がれる：パキッ＋ボロボロ（変化を出すため複数生成）
  function crackGen(sr, pitch) {
    return makeData(sr, 0.5, (L, R, n) => {
      const bp = new Biquad('bp', 1700 * pitch, 1.4, sr), lp = new Biquad('lp', 500 * pitch, 0.8, sr);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const snap = t < 0.004 ? noise() * (1 - t / 0.004) * 1.5 : 0;
        const crumble = (rnd() < 0.03 + 0.25 * Math.exp(-t / 0.05) ? 1 : 0.1) * Math.exp(-t / 0.16);
        const v = bp.p(noise()) * crumble * 1.1 + lp.p(noise()) * Math.exp(-t / 0.08) * 0.9 + snap;
        L[i] = v; R[i] = v * (0.9 + 0.1 * pitch);
      }
    });
  }
  // 湿った泥：ぬちゃっ
  function squelchGen(sr, pitch) {
    return makeData(sr, 0.4, (L, R, n) => {
      const lp = new Biquad('lp', 900, 3, sr);
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, env = Math.min(1, t / 0.02) * Math.exp(-t / 0.12);
        const f = (260 + 420 * Math.sin(Math.min(1, t / 0.25) * Math.PI)) * pitch; ph += f / sr;
        const v = (lp.p(noise()) * 1.3 + Math.sin(ph * 2 * Math.PI) * 0.25) * env * (1 + 0.5 * Math.sin(t * 2 * Math.PI * 31));
        L[i] = v; R[i] = v;
      }
    });
  }

  const GEN = {
    knife: (sr) => loopFade(makeData(sr, 1.3, (L, R, n) => {
      const bp = new Biquad('bp', 3600, 0.8, sr), hp = new Biquad('hp', 1400, 0.7, sr), bp2 = new Biquad('bp', 5200, 1.5, sr);
      let am = 0;
      for (let i = 0; i < n; i++) { am += (rnd() - am) * 0.0008; const x = noise(); const v = hp.p(bp.p(x)) * (0.7 + 0.6 * am) + bp2.p(x) * 0.25; L[i] = v; R[i] = v * 0.95; }
    }), sr, 0.12),
    rasp: (sr) => loopFade(makeData(sr, 1.1, (L, R, n) => {
      const bp = new Biquad('bp', 2300, 1.1, sr), bp2 = new Biquad('bp', 750, 1.4, sr), hp = new Biquad('hp', 300, 0.7, sr);
      let ph = 0;
      for (let i = 0; i < n; i++) {
        ph += (68 + 18 * Math.sin(i / sr * 7)) / sr;
        const tooth = Math.pow(Math.max(0, Math.sin(ph * Math.PI * 2)), 6);
        const x = noise();
        const v = hp.p(bp.p(x) * (0.25 + 1.1 * tooth) + bp2.p(x) * 0.5 * (0.3 + tooth));
        L[i] = v; R[i] = v;
      }
    }), sr, 0.1),
    nip: (sr) => makeData(sr, 0.4, (L, R, n) => {
      const bp = new Biquad('bp', 2600, 1.0, sr), lp = new Biquad('lp', 5000, 0.7, sr);
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const click = t < 0.003 ? noise() * (1 - t / 0.003) : 0;
        const crack = bp.p(noise()) * Math.exp(-t / 0.035) * 1.6;
        const f = 60 + 70 * Math.exp(-t / 0.03); ph += f / sr;
        const thump = Math.sin(ph * Math.PI * 2) * Math.exp(-t / 0.07) * 0.8;
        const ring = (Math.sin(t * 2 * Math.PI * 3150) + 0.6 * Math.sin(t * 2 * Math.PI * 4730)) * Math.exp(-t / 0.09) * 0.12;
        const v = lp.p(click * 1.2 + crack + ring) + thump;
        L[i] = v; R[i] = v;
      }
    }),
    pick: (sr) => makeData(sr, 0.22, (L, R, n) => {
      const bp = new Biquad('bp', 1300, 1.6, sr), lp = new Biquad('lp', 400, 0.8, sr);
      for (let i = 0; i < n; i++) {
        const t = i / sr; const env = Math.min(1, t / 0.004) * Math.exp(-t / 0.07);
        const grain = rnd() < 0.08 ? 1.6 : 0.55;
        const x = noise();
        const v = (bp.p(x) * grain + lp.p(x) * 0.8) * env;
        L[i] = v; R[i] = v;
      }
    }),
    oil: (sr) => loopFade(makeData(sr, 1.2, (L, R, n) => {
      const lp = new Biquad('lp', 900, 0.8, sr), bp = new Biquad('bp', 1800, 2, sr);
      let am = 0;
      for (let i = 0; i < n; i++) { am += (rnd() - am) * 0.002; const x = noise(); const v = lp.p(x) * (0.4 + am) + bp.p(x) * 0.25 * am; L[i] = v; R[i] = v; }
    }), sr, 0.15),
    steam: (sr) => loopFade(makeData(sr, 1.2, (L, R, n) => {
      const hp = new Biquad('hp', 3800, 0.7, sr);
      for (let i = 0; i < n; i++) { const v = hp.p(noise()) * (0.8 + 0.2 * Math.sin(i / sr * 13)); L[i] = v; R[i] = v * 0.9; }
    }), sr, 0.15),
    warn: (sr) => makeData(sr, 0.32, (L, R, n) => {
      for (let i = 0; i < n; i++) {
        const t = i / sr; const f = t < 0.14 ? 880 : 660; const tt = t < 0.14 ? t : t - 0.16;
        const env = tt < 0 ? 0 : Math.min(1, tt / 0.005) * Math.exp(-tt / 0.06);
        const v = (Math.sin(t * 2 * Math.PI * f) + 0.3 * Math.sin(t * 4 * Math.PI * f)) * env; L[i] = v; R[i] = v;
      }
    }),
    snort: (sr) => makeData(sr, 0.7, (L, R, n) => {
      const bp = new Biquad('bp', 500, 1.2, sr), bp2 = new Biquad('bp', 1100, 2, sr);
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const env = Math.min(1, t / 0.02) * Math.exp(-t / 0.18) * (1 + 0.6 * Math.sin(t * 2 * Math.PI * 23));
        ph += (85 + 20 * Math.sin(t * 9)) / sr;
        const gr = (ph % 1) * 2 - 1;
        const v = (bp.p(noise()) * 1.2 + bp2.p(noise()) * 0.4 + gr * 0.18) * env;
        L[i] = v; R[i] = v * 0.9;
      }
    }),
    growl: (sr) => makeData(sr, 0.9, (L, R, n) => {
      const lp = new Biquad('lp', 600, 1.5, sr);
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr; const env = Math.min(1, t / 0.06) * Math.exp(-Math.max(0, t - 0.4) / 0.15);
        ph += (62 + 8 * Math.sin(t * 31)) / sr;
        const saw = (ph % 1) * 2 - 1;
        const v = lp.p(saw * (0.7 + 0.3 * Math.sin(t * 2 * Math.PI * 27)) + noise() * 0.15) * env; L[i] = v; R[i] = v;
      }
    }),
    chime: (sr) => makeData(sr, 1.6, (L, R, n) => {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < n; i++) {
        const t = i / sr; let v = 0;
        notes.forEach((f, k) => { const tt = t - k * 0.09; if (tt > 0) v += (Math.sin(tt * 2 * Math.PI * f) + 0.25 * Math.sin(tt * 2 * Math.PI * f * 2.76)) * Math.exp(-tt / 0.5) * Math.min(1, tt / 0.004); });
        L[i] = v; R[i] = v;
      }
    }),
    ding: (sr) => makeData(sr, 0.8, (L, R, n) => {
      for (let i = 0; i < n; i++) { const t = i / sr; const v = (Math.sin(t * 2 * Math.PI * 1318.5) + 0.3 * Math.sin(t * 2 * Math.PI * 3637)) * Math.exp(-t / 0.25) * Math.min(1, t / 0.003); L[i] = v; R[i] = v; }
    }),
    clang: (sr) => makeData(sr, 0.5, (L, R, n) => {
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const v = (Math.sin(t * 2 * Math.PI * 2210) + 0.7 * Math.sin(t * 2 * Math.PI * 3390) + 0.5 * Math.sin(t * 2 * Math.PI * 5120)) * Math.exp(-t / 0.08) + (t < 0.004 ? noise() : 0);
        L[i] = v; R[i] = v;
      }
    }),
    crumble: (sr) => makeData(sr, 0.8, (L, R, n) => {
      const lp = new Biquad('lp', 900, 0.7, sr), bp = new Biquad('bp', 2400, 1.2, sr);
      for (let i = 0; i < n; i++) {
        const t = i / sr; const env = Math.exp(-t / 0.22) * Math.min(1, t / 0.003);
        const crackle = rnd() < 0.02 + 0.1 * Math.exp(-t / 0.1) ? 1 : 0.15;
        const x = noise(); const v = (lp.p(x) * 1.2 + bp.p(x) * crackle) * env; L[i] = v; R[i] = v;
      }
    }),
    sparkle: (sr) => makeData(sr, 0.7, (L, R, n) => {
      const ev = []; for (let k = 0; k < 7; k++) ev.push([rnd() * 0.35, 2000 + rnd() * 3000]);
      for (let i = 0; i < n; i++) { const t = i / sr; let v = 0; for (const [s, f] of ev) { const tt = t - s; if (tt > 0) v += Math.sin(tt * 2 * Math.PI * f) * Math.exp(-tt / 0.08); } L[i] = v; R[i] = v * 0.8; }
    }),
    // ---- お手入れモード ----
    scrape: (sr) => loopFade(makeData(sr, 1.0, (L, R, n) => { // ピック先端が角質を擦る（細かい金属的な擦過）
      const bp = new Biquad('bp', 3400, 2.4, sr), bp2 = new Biquad('bp', 1500, 1.6, sr);
      for (let i = 0; i < n; i++) {
        const tick = rnd() < 0.012 ? 1 : 0;
        const v = bp.p(noise()) * (0.6 + tick * 3) + bp2.p(noise()) * 0.25;
        L[i] = v; R[i] = v * 0.92;
      }
    }), sr, 0.1),
    crack1: (sr) => crackGen(sr, 0.9), crack2: (sr) => crackGen(sr, 1.1), crack3: (sr) => crackGen(sr, 0.75),
    squelch1: (sr) => squelchGen(sr, 1), squelch2: (sr) => squelchGen(sr, 1.25),
    pop: (sr) => makeData(sr, 0.18, (L, R, n) => { // 小石が外れる：硬いクリック
      const bp = new Biquad('bp', 2600, 3, sr);
      for (let i = 0; i < n; i++) { const t = i / sr; const v = bp.p(noise()) * Math.exp(-t / 0.012) * 1.4 + Math.sin(t * 2 * Math.PI * 1850) * Math.exp(-t / 0.03) * 0.5; L[i] = v; R[i] = v; }
    }),
    tick: (sr) => makeData(sr, 0.08, (L, R, n) => { // 石に当たる・跳ねる
      for (let i = 0; i < n; i++) { const t = i / sr; const v = (Math.sin(t * 2 * Math.PI * 2900) + 0.6 * Math.sin(t * 2 * Math.PI * 4300)) * Math.exp(-t / 0.012) + (t < 0.002 ? noise() * 0.6 : 0); L[i] = v; R[i] = v; }
    }),
    rustle: (sr) => makeData(sr, 0.35, (L, R, n) => { // 藁を引く：乾いたカサカサ
      const hp = new Biquad('hp', 2500, 0.8, sr);
      for (let i = 0; i < n; i++) { const t = i / sr; const env = Math.sin(Math.min(1, t / 0.35) * Math.PI); const v = hp.p(noise()) * (rnd() < 0.15 ? 1 : 0.25) * env; L[i] = v; R[i] = v * 0.85; }
    }),
    snap: (sr) => makeData(sr, 0.12, (L, R, n) => {
      const bp = new Biquad('bp', 3800, 1.5, sr);
      for (let i = 0; i < n; i++) { const t = i / sr; const v = bp.p(noise()) * Math.exp(-t / 0.018); L[i] = v; R[i] = v; }
    }),
    brushL: (sr) => loopFade(makeData(sr, 1.2, (L, R, n) => { // ブラシ：毛先のサッサッ
      const bp = new Biquad('bp', 5200, 0.9, sr), hp = new Biquad('hp', 2200, 0.7, sr);
      let am = 0;
      for (let i = 0; i < n; i++) { am += (rnd() - am) * 0.004; const v = hp.p(bp.p(noise())) * (0.5 + am); L[i] = v; R[i] = v * 0.95; }
    }), sr, 0.15),
    thunk: (sr) => makeData(sr, 0.25, (L, R, n) => { // 溝から詰まりが抜ける：鈍いポコッ
      const lp = new Biquad('lp', 700, 1.2, sr);
      let ph = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; ph += (180 - 90 * Math.min(1, t / 0.06)) / sr; const v = Math.sin(ph * 2 * Math.PI) * Math.exp(-t / 0.05) * 0.8 + lp.p(noise()) * Math.exp(-t / 0.03); L[i] = v; R[i] = v; }
    }),
    hoofKnock: (sr) => makeData(sr, 0.3, (L, R, n) => { // 脚を持ち上げる：蹄が床を離れるコトッ
      const lp = new Biquad('lp', 900, 0.9, sr);
      let ph = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; ph += (140 - 50 * t) / sr; const v = Math.sin(ph * 2 * Math.PI) * Math.exp(-t / 0.06) + lp.p(noise()) * Math.exp(-t / 0.02) * 0.8; L[i] = v; R[i] = v; }
    }),
    // ---- 蹄鉄外し ----
    kan: (sr) => makeData(sr, 0.75, (L, R, n) => { // クリンチを起こす「カン」：鋼の固有振動＋打撃
      const bp = new Biquad('bp', 4200, 0.9, sr), M = [[1180, 0.5, 0.16], [2310, 0.9, 0.11], [3470, 0.7, 0.085], [5230, 0.5, 0.05], [7410, 0.28, 0.03], [412, 0.5, 0.045]];
      for (let i = 0; i < n; i++) { const t = i / sr; let v = bp.p(noise()) * Math.exp(-t / 0.005) * 1.6; for (const [f, a, d] of M) v += Math.sin(t * 2 * Math.PI * f) * a * Math.exp(-t / d); const w = Math.sin(t * 2 * Math.PI * 2322) * 0.3 * Math.exp(-t / 0.12); v *= Math.min(1, t / 0.0006); L[i] = v + w; R[i] = v - w; }
    }),
    ki: (sr) => makeData(sr, 0.2, (L, R, n) => { // 「キッ」：刃がこじる短い擦過
      let ph = 0; const bp = new Biquad('bp', 3600, 3, sr);
      for (let i = 0; i < n; i++) { const t = i / sr; ph += (2100 + 1500 * Math.min(1, t / 0.07)) / sr; const e = Math.min(1, t / 0.004) * Math.exp(-t / 0.045); const s = ((ph % 1) * 2 - 1); const v = (bp.p(s + noise() * 0.6) * 1.2 + Math.sin(ph * 2 * Math.PI) * 0.25) * e; L[i] = v; R[i] = v * 0.94; }
    }),
    giri: (sr) => makeData(sr, 0.34, (L, R, n) => { // 「ギリッ」：釘が緩むスティックスリップ
      const b1 = new Biquad('bp', 1250, 7, sr), b2 = new Biquad('bp', 2650, 8, sr), b3 = new Biquad('bp', 480, 3, sr); let next = 0, im = 0;
      for (let i = 0; i < n; i++) { const t = i / sr, u = t / 0.3; if (t >= next) { im = 1 + rnd() * 0.5; next = t + (0.0048 + 0.011 * u * u) * (0.75 + rnd() * 0.5); } const x = im + noise() * 0.1; im *= 0.4; const e = Math.min(1, t / 0.01) * Math.max(0, 1 - u * 0.85) * (u < 1.1 ? 1 : 0); const v = (b1.p(x) * 1.5 + b2.p(x) + b3.p(x) * 0.9) * e; L[i] = v; R[i] = v * 0.96; }
    }),
    creak: (sr) => loopFade(makeData(sr, 2.4, (L, R, n) => { // 「キィ…」：めくれる金属の軋み（力で音程と音量が変わる）
      const bs = [[640, 14], [1270, 18], [1985, 20], [3120, 18]].map(([f, q]) => new Biquad('bp', f, q, sr)), lp = new Biquad('lp', 260, 0.8, sr); let ph = 0, am = 0.5, fr = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; fr += (noise() - fr) * 0.0006; am += ((rnd() < 0.0012 ? rnd() : am) - am) * 0.2; const f = 118 + 26 * Math.sin(t * 2.618) + fr * 900; ph += f / sr; const imp = (ph % 1) < f / sr ? 1 : 0; const x = imp * 3 + noise() * 0.05; const y = bs[0].p(x) * 1.1 + bs[1].p(x) * 1.2 + bs[2].p(x) * 0.9 + bs[3].p(x) * 0.45 + lp.p(noise()) * 0.3; const v = y * (0.45 + 0.55 * am); L[i] = v; R[i] = v * (0.9 + 0.1 * Math.sin(t * 5)); }
    }), sr, 0.2),
    peri: (sr) => makeData(sr, 0.62, (L, R, n) => { // 「ペリッ」：角質から剥がれる。細かい裂け音が加速して弾ける
      const b1 = new Biquad('bp', 1900, 1.1, sr), b2 = new Biquad('bp', 4600, 1.4, sr), b3 = new Biquad('bp', 900, 1.6, sr); let next = 0, im = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; const pre = t < 0.1; if (t >= next && t < 0.26) { im = pre ? 0.45 + t * 5 : 1.1 * Math.exp(-(t - 0.1) / 0.07); next = t + (pre ? 0.017 * (1 - t / 0.11) + 0.0009 : 0.002 + rnd() * 0.009); } const x = im * noise() * 2.4; im *= 0.965; const snap = t >= 0.1 && t < 0.107 ? noise() * (1 - (t - 0.1) / 0.007) * 2.2 : 0; const body = t >= 0.1 ? Math.sin((t - 0.1) * 2 * Math.PI * (310 - 420 * (t - 0.1))) * Math.exp(-(t - 0.1) / 0.035) * 0.8 : 0; const v = b1.p(x + snap) * 1.2 + b2.p(x + snap) * 0.9 + b3.p(x) * 0.7 + snap * 0.5 + body; L[i] = v; R[i] = v * 0.93 + b2.p(x) * 0.05; }
    }),
    goto: (sr) => makeData(sr, 0.5, (L, R, n) => { // 低い「ゴトッ」
      const lp = new Biquad('lp', 420, 0.9, sr); let ph = 0, p2 = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; ph += (58 + 70 * Math.exp(-t / 0.028)) / sr; const t2 = t - 0.085; let v = Math.sin(ph * 2 * Math.PI) * Math.exp(-t / 0.11) + lp.p(noise()) * Math.exp(-t / 0.03) * 1.3; if (t2 > 0) { p2 += (88 + 40 * Math.exp(-t2 / 0.02)) / sr; v += Math.sin(p2 * 2 * Math.PI) * Math.exp(-t2 / 0.06) * 0.55; } L[i] = v; R[i] = v; }
    }),
    chin: (sr) => makeData(sr, 0.9, (L, R, n) => { // 釘が抜ける小さな「チン」
      const M = [[3180, 1, 0.22], [5040, 0.55, 0.14], [8320, 0.3, 0.07], [6110, 0.22, 0.1]];
      for (let i = 0; i < n; i++) { const t = i / sr; let v = t < 0.0025 ? noise() * 0.5 : 0; for (const [f, a, d] of M) v += Math.sin(t * 2 * Math.PI * f) * a * Math.exp(-t / d); const w = Math.sin(t * 2 * Math.PI * 3194) * 0.35 * Math.exp(-t / 0.2); v *= Math.min(1, t / 0.0005); L[i] = v + w; R[i] = v - w; }
    }),
    za: (sr) => makeData(sr, 0.75, (L, R, n) => { // 土が崩れる「ザッ」
      const bp = new Biquad('bp', 2100, 0.8, sr), lp = new Biquad('lp', 700, 0.7, sr);
      for (let i = 0; i < n; i++) { const t = i / sr; const e = Math.min(1, t / 0.012) * (0.75 * Math.exp(-t / 0.09) + 0.25 * Math.exp(-t / 0.28)), g = rnd() < 0.05 ? 1.8 : 0.5; const v = (bp.p(noise() * g) + lp.p(noise()) * 0.6) * e; L[i] = v; R[i] = v * (0.85 + 0.15 * Math.sin(t * 40)); }
    }),
    karan: (sr) => makeData(sr, 1.3, (L, R, n) => { // 蹄鉄が地面で跳ねる「カラン」
      const bp = new Biquad('bp', 1500, 0.8, sr), M = [[742, 0.9, 0.2], [1496, 1, 0.3], [2384, 0.75, 0.24], [3722, 0.5, 0.16], [5210, 0.28, 0.09], [236, 0.6, 0.05]];
      for (let i = 0; i < n; i++) { const t = i / sr; let v = bp.p(noise()) * Math.exp(-t / 0.012) * 1.1, w = 0; for (const [f, a, d] of M) { v += Math.sin(t * 2 * Math.PI * f) * a * Math.exp(-t / d); w += Math.sin(t * 2 * Math.PI * f * 1.0055) * a * 0.4 * Math.exp(-t / d); } const e = Math.min(1, t / 0.0008); L[i] = (v + w) * e; R[i] = (v - w * 0.6) * e; }
    }),
    ambient: (sr) => loopFade(makeData(sr, 9, (L, R, n) => {
      const lp = new Biquad('lp', 260, 0.7, sr), lp2 = new Biquad('lp', 1200, 0.7, sr);
      let br = 0, br2 = 0;
      for (let i = 0; i < n; i++) {
        br = (br + noise() * 0.02) * 0.998; br2 = (br2 + noise() * 0.02) * 0.998;
        const t = i / sr;
        const creak = (t > 3.1 && t < 3.6) ? Math.sin(t * 2 * Math.PI * (180 + 40 * Math.sin(t * 30))) * 0.05 * Math.sin((t - 3.1) / 0.5 * Math.PI) : 0;
        L[i] = lp.p(br) * 2 + lp2.p(noise()) * 0.02 + creak; R[i] = lp.p(br2) * 2 + creak * 0.7;
      }
    }), sr, 0.6),
  };
  // BGM（静かなローファイ）は OfflineAudioContext でネイティブに非同期レンダリング（起動をブロックしない）
  function renderBgm(sr) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) return Promise.resolve(null);
    const bpm = 74, beat = 60 / bpm, bars = 4, dur = beat * 4 * bars, tail = 2.5;
    const total = Math.ceil((dur + tail) * sr);
    const ctx = new OAC(2, total, sr);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.connect(ctx.destination);
    const bus = ctx.createGain(); bus.gain.value = 0.5; bus.connect(lp);
    const nbuf = ctx.createBuffer(1, sr, sr); const nd = nbuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = noise();
    const pan = (node, p) => { if (ctx.createStereoPanner) { const s = ctx.createStereoPanner(); s.pan.value = p; node.connect(s); s.connect(bus); } else node.connect(bus); };
    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const ep = (t, f, len, amp, p) => {
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.008); g.gain.setTargetAtTime(0, t + 0.01, len / 3.2);
      const o = ctx.createOscillator(); o.frequency.value = f * (1 + (rnd() - 0.5) * 0.003); o.connect(g);
      const g2 = ctx.createGain(); g2.gain.setValueAtTime(amp * 0.22, t); g2.gain.setTargetAtTime(0, t, 0.12);
      const o2 = ctx.createOscillator(); o2.frequency.value = f * 2; o2.connect(g2); g2.connect(g);
      pan(g, p); o.start(t); o2.start(t); o.stop(t + len + 0.5); o2.stop(t + len + 0.5);
    };
    const bass = (t, f, len, amp) => { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.01); g.gain.setTargetAtTime(0, t + 0.02, len / 2.5); const o = ctx.createOscillator(); o.frequency.value = f; o.connect(g); g.connect(bus); o.start(t); o.stop(t + len + 0.3); };
    const kick = (t) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.65, t); g.gain.setTargetAtTime(0, t, 0.06); const o = ctx.createOscillator(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.12); o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.4); };
    const nz = (t, type, f, len, amp, p) => { const s = ctx.createBufferSource(); s.buffer = nbuf; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = ctx.createGain(); g.gain.setValueAtTime(amp, t); g.gain.setTargetAtTime(0, t, len); s.connect(fl); fl.connect(g); pan(g, p); s.start(t, rnd() * 0.5); s.stop(t + len * 6); };
    const chords = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
    for (let b = 0; b < bars; b++) {
      const t0 = b * 4 * beat, c = chords[b];
      c.forEach((m, k) => { ep(t0 + k * 0.012, mtof(m), beat * 3.2, 0.12, (k - 1.5) * 0.15); ep(t0 + beat * 2.5 + k * 0.01, mtof(m + (k === 3 ? 12 : 0)), beat * 1.8, 0.07, (k - 1.5) * 0.1); });
      bass(t0, mtof(c[0] - 12), beat * 2, 0.22); bass(t0 + beat * 2, mtof(c[0] - 12 + (b % 2 ? 7 : 0)), beat * 1.6, 0.18);
      for (let q = 0; q < 4; q++) {
        const tb = t0 + q * beat;
        if (q === 0 || q === 2) kick(tb);
        if (q === 3 && b % 2) kick(tb + beat * 0.5);
        if (q === 1 || q === 3) nz(tb, 'bandpass', 1800, 0.07, 0.35, 0);
        nz(tb, 'highpass', 7000, 0.015, 0.12, 0.2); nz(tb + beat * 0.6, 'highpass', 7000, 0.015, 0.08, 0.2);
      }
    }
    // ヴァイナルのチリチリ
    for (let k = 0; k < 40; k++) nz(rnd() * dur, 'highpass', 3000, 0.003, 0.25, rnd() - 0.5);
    const done = (buf) => {
      const loopN = Math.floor(dur * sr);
      return [0, 1].map(ci => { const c = buf.getChannelData(ci); const o = new Float32Array(loopN); o.set(c.subarray(0, loopN)); for (let i = loopN; i < c.length; i++) o[i - loopN] += c[i]; return o; });
    };
    return new Promise((res) => {
      ctx.oncomplete = (e) => res(done(e.renderedBuffer));
      const p = ctx.startRendering();
      if (p && p.then) p.then(b => res(done(b))).catch(() => res(null));
    });
  }
  // 基準：持続SE -27dBFS、瞬間的なSE（ピークが立つ）-31dBFS、BGM は SE 比 -6dB、環境音はさらに控えめ
  const TARGET = { bgm: -33, ambient: -40, rasp: -29, pick: -29, scrape: -33, brushL: -31, pop: -31, tick: -34, crack1: -29, crack2: -29, crack3: -29, squelch1: -30, squelch2: -30, rustle: -31, snap: -32, thunk: -29, kan: -29, ki: -32, giri: -29, creak: -31, peri: -26, goto: -25, chin: -30, za: -29, karan: -29, hoofKnock: -29, nip: -31, clang: -32, crumble: -30, warn: -30, chime: -30, ding: -31, sparkle: -31, growl: -29, snort: -28 };
  const SE_DEFAULT = -27;

  A.clipCurve = function () { // |x|<=0.6 は素通し、それ以上だけ丸める
    const n = 2049, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, a = Math.abs(x); c[i] = a <= 0.6 ? x : Math.sign(x) * (0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35)); } return c;
  };
  A.init = function () {
    if (!AC) return;
    try { A.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { A.ctx = new AC(); } catch (e2) { return; } }
    const ctx = A.ctx, sr = ctx.sampleRate;
    A.master = ctx.createGain();
    // 重なっても割れないよう、最後に遅延ゼロのソフトクリップを通す（コンプレッサーは先読みで遅れるため使わない）
    A.clip = ctx.createWaveShaper(); A.clip.curve = A.clipCurve(); A.master.connect(A.clip); A.clip.connect(ctx.destination); if (Object.keys(A.force || {}).some((k) => A.force[k])) A.master.gain.value = 0;
    A.seBus = ctx.createGain(); A.seBus.connect(A.master);
    A.bgmBus = ctx.createGain(); A.bgmBus.connect(A.master);
    A.ambBus = ctx.createGain(); A.ambBus.connect(A.master);
    A.buf = {};
    const t0 = performance.now();
    for (const k in GEN) {
      let ch = GEN[k](sr);
      ch = trimLead(ch, 0.0005);
      ch = normalize(k, ch, TARGET[k] != null ? TARGET[k] : SE_DEFAULT);
      const b = ctx.createBuffer(2, ch[0].length, sr);
      b.getChannelData(0).set(ch[0]); b.getChannelData(1).set(ch[1]);
      A.buf[k] = b;
    }
    A.genMs = Math.round(performance.now() - t0);
    const tb = performance.now();
    renderBgm(sr).then((ch) => {
      if (!ch) return;
      ch = normalize("bgm", ch, TARGET.bgm);
      const b = ctx.createBuffer(2, ch[0].length, sr); b.getChannelData(0).set(ch[0]); b.getChannelData(1).set(ch[1]);
      A.buf.bgm = b; A.bgmMs = Math.round(performance.now() - tb);
      if (A.music && !A.music.m) startBgmNode();
    });
    A.ok = true;
    const unlock = () => {
      if (ctx.state !== 'running') ctx.resume();
      if (!A.unlocked) { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, sr); s.connect(ctx.destination); s.start(0); A.unlocked = true; }
    };
    ['touchend', 'click', 'pointerup', 'keydown'].forEach(ev => window.addEventListener(ev, unlock, { passive: true }));
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else if (A.unlocked) ctx.resume(); });
    try { const v = JSON.parse(Platform.store.get('hoofmaster.vol') || '{}'); if (v.se != null) A.vol.se = v.se; if (v.bgm != null) A.vol.bgm = v.bgm; } catch (e) { /* 使えない環境 */ }
    A.applyVol();
    let mute = false; try { mute = Platform.store.get('hoofmaster.mute') === '1'; } catch (e) { /* 使えない環境 */ }
    A.setMuted(mute);
  };

  // プレイヤーが調整できる音量（0〜1）。BGM は環境音も一緒に動かす
  A.vol = { se: 0.8, bgm: 0.8 };
  A.applyVol = function () {
    if (!A.ctx) return;
    const t = A.ctx.currentTime;
    A.seBus.gain.setTargetAtTime(A.vol.se, t, 0.03);
    A.bgmBus.gain.setTargetAtTime(A.vol.bgm, t, 0.03);
    A.ambBus.gain.setTargetAtTime(A.vol.bgm, t, 0.03);
  };
  A.setVol = function (kind, v) {
    A.vol[kind] = HM.clamp(v, 0, 1); A.applyVol();
    try { Platform.store.set('hoofmaster.vol', JSON.stringify(A.vol)); } catch (e) { /* 使えない環境 */ }
  };
  // 外部からの強制ミュート（'sdk'＝CrazyGamesの設定、'ad'＝広告中）。ゲーム内のON/OFFより優先
  A.force = {};
  const silent = () => A.muted || Object.keys(A.force).some((k) => A.force[k]);
  A.applyMute = function () { if (A.master) A.master.gain.setTargetAtTime(silent() ? 0 : 1, A.ctx.currentTime, 0.02); };
  A.setForceMute = function (reason, on) { A.force[reason] = !!on; A.applyMute(); };
  A.setMuted = function (m) {
    A.muted = m; try { Platform.store.set('hoofmaster.mute', m ? '1' : '0'); } catch (e) { /* 使えない環境 */ }
    A.applyMute();
  };

  A.play = function (name, opt) {
    if (!A.ok || !A.buf[name]) return;
    opt = opt || {};
    const ctx = A.ctx, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = A.buf[name];
    s.playbackRate.value = opt.rate || 1;
    g.gain.value = opt.vol != null ? opt.vol : 1;
    s.connect(g); g.connect(opt.bus === 'amb' ? A.ambBus : A.seBus);
    s.start(opt.delay ? ctx.currentTime + opt.delay : 0);
  };

  A.loopStart = function (name) {
    if (!A.ok || A.loops[name]) return;
    const ctx = A.ctx, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = A.buf[name]; s.loop = true; g.gain.value = 0;
    s.connect(g); g.connect(A.seBus); s.start(0, Math.random() * 0.5);
    A.loops[name] = { s, g };
  };
  A.loopSet = function (name, vol, rate) {
    const l = A.loops[name]; if (!l) return;
    const t = A.ctx.currentTime;
    l.g.gain.setTargetAtTime(vol, t, 0.025);
    if (rate) l.s.playbackRate.setTargetAtTime(rate, t, 0.03);
  };
  A.loopStop = function (name) {
    const l = A.loops[name]; if (!l) return;
    const t = A.ctx.currentTime;
    l.g.gain.setTargetAtTime(0, t, 0.03);
    l.s.stop(t + 0.2);
    delete A.loops[name];
  };
  A.stopAllLoops = function () { Object.keys(A.loops).forEach(A.loopStop); };

  function startBgmNode() {
    const m = A.ctx.createBufferSource(); m.buffer = A.buf.bgm; m.loop = true; m.connect(A.bgmBus); m.start(0);
    A.music.m = m;
  }
  A.startMusic = function () {
    if (!A.ok || A.music) return;
    const ctx = A.ctx;
    const m = null;
    const a = ctx.createBufferSource(); a.buffer = A.buf.ambient; a.loop = true; a.connect(A.ambBus); a.start(0);
    A.music = { m, a };
    if (A.buf.bgm) startBgmNode();
    // 遠い馬の鼻息
    const snortLoop = () => { if (!A.muted && !(A.force.sdk || A.force.ad) && ctx.state === 'running') A.play('snort', { vol: 0.12, rate: 0.85 + Math.random() * 0.2, bus: 'amb' }); A.snortT = setTimeout(snortLoop, 9000 + Math.random() * 14000); };
    A.snortT = setTimeout(snortLoop, 6000);
  };
})(window.HM);
