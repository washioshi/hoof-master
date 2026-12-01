'use strict';
/* HOOF MASTER — 共通ユーティリティ（乱数・ノイズ・Voronoi） */
window.HM = window.HM || {};
/* platform.js を通さずに読み込まれた場合の予備（言語・保存・CrazyGames 機能を無効化） */
if (!window.L) {
  window.LANG = window.LANG || (/^ja/i.test(navigator.language || '') ? 'ja' : 'en');
  window.L = (ja, en) => (window.LANG === 'ja' ? ja : en);
}
if (!window.Platform) {
  window.Platform = {
    store: {
      get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
      set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 使えない環境 */ } },
    },
    onCrazyGames: false, sdkMuted: false,
    gameplay() {}, happytime() {}, onMuteSetting() {}, midgameAd(done) { done(); },
  };
}
(function (HM) {
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  HM.clamp = clamp;
  HM.lerp = (a, b, t) => a + (b - a) * t;
  HM.smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // mulberry32
  HM.rng = function (seed) {
    let s = (seed >>> 0) || 1;
    const f = function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = (a, b) => a + (b - a) * f();
    f.int = (a, b) => Math.floor(a + (b - a + 1) * f());
    f.pick = (arr) => arr[Math.floor(f() * arr.length)];
    return f;
  };

  HM.hashStr = function (str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };

  function hash2(ix, iy, seed) {
    let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  HM.hash2 = hash2;

  HM.Noise = function (seed) {
    const n = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      const fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };
    this.n = n;
    this.fbm = (x, y, o) => {
      o = o || 4;
      let s = 0, a = 0.5, f = 1, t = 0;
      for (let i = 0; i < o; i++) { s += a * n(x * f + i * 17.3, y * f - i * 9.1); t += a; a *= 0.5; f *= 2.03; }
      return s / t;
    };
  };

  // Voronoi: 結果は共有配列に書く（割り当て削減）
  const vo = { d1: 0, d2: 0, id: 0, px: 0, py: 0 };
  HM.voronoi = function (x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    let d1 = 9, d2 = 9, id = 0, bx = 0, by = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j;
      const px = cx + 0.1 + 0.8 * hash2(cx, cy, seed), py = cy + 0.1 + 0.8 * hash2(cx, cy, seed + 17);
      const dx = px - x, dy = py - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; id = ((cx * 73856093) ^ (cy * 19349663)) >>> 0; bx = px; by = py; }
      else if (d < d2) d2 = d;
    }
    vo.d1 = d1; vo.d2 = d2; vo.id = id; vo.px = bx; vo.py = by;
    return vo;
  };

  HM.todayStr = function () {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  HM.qs = new URLSearchParams(location.search);
})(window.HM);
