'use strict';
/* 蹄鉄外しの3D描画（Three.js）。蹄底は削蹄と同じ Hoof モデルの色・法線・高さをそのまま使う。
   座標：蹄底面が XY 平面、+Z が蹄底の向く方向（手前・上）、つま先が -Y、踵が +Y。重力は -Z。 */
(function (HM) {
  const THREE = window.THREE, TAU = Math.PI * 2;
  if (!THREE) { HM.Shoe3D = null; return; }
  const V3 = THREE.Vector3, lerp = HM.lerp, clamp = HM.clamp, smooth = HM.smooth;
  const HEEL = 2.62, THK = 0.1, WEB = 0.215, GROUND = -2.35;

  // ---------- テクスチャ（すべて手続き生成） ----------
  function tex(w, h, data, srgb, rep) {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
    t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
  }
  function normalFrom(hgt, w, h, k) {
    const n = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const l = hgt[y * w + (x + w - 1) % w], r = hgt[y * w + (x + 1) % w], u = hgt[Math.max(0, y - 1) * w + x], d = hgt[Math.min(h - 1, y + 1) * w + x];
      const nx = (l - r) * k, ny = (u - d) * k, s = 1 / Math.hypot(nx, ny, 1), o = (y * w + x) * 4;
      n[o] = 128 + nx * s * 127; n[o + 1] = 128 + ny * s * 127; n[o + 2] = 128 + s * 127; n[o + 3] = 255;
    }
    return n;
  }
  // 蹄鉄の金属：v 0..0.5 が接地面（w 方向）、0.5..1 が側面など
  function shoeMaps(s, small) {
    const W = small ? 256 : 512, H = small ? 64 : 112, look = HM.SHOE_DATA.types[s.type].look, nz = new HM.Noise(s.seed % 99991 + 3);
    const r = HM.rng((s.seed ^ 0x1234) >>> 0);
    // 刻印と擦り傷は canvas に描いて高さへ
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    c.fillStyle = '#808080'; c.fillRect(0, 0, W, H);
    const scr = small ? 90 : 320;
    for (let k = 0; k < scr; k++) {
      const x = r() * W, y = r() * H * 0.5, a = (r() - 0.5) * 1.1, l = (4 + r() * r() * 46) * W / 512;
      c.strokeStyle = `rgba(${r() < 0.5 ? 40 : 190},${r() < 0.5 ? 40 : 190},0,${0.1 + r() * 0.35})`; c.lineWidth = 0.4 + r() * 0.9;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.4); c.stroke();
    }
    c.fillStyle = '#202020'; c.font = `bold ${Math.round(H * 0.17)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    [0.13, 0.87].forEach((u) => { c.save(); c.translate(u * W, H * 0.13); c.fillText(s.stamp, 0, 0); c.restore(); });
    const px = c.getImageData(0, 0, W, H).data;
    const col = new Uint8Array(W * H * 4), orm = new Uint8Array(W * H * 4), em = new Uint8Array(W * H * 4), hg = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, o = i * 4, u = x / W, v = y / H, ground = v < 0.5;
      const bx = x * 768 / W, by = y * 160 / H;
      const n1 = nz.fbm(bx / 22, by / 22, 4), n2 = nz.fbm(bx / 5 + 40, by / 5, 3), n3 = nz.n(bx / 1.6, by / 1.6);
      const mark = (px[o] - 128) / 128;
      const toe = Math.exp(-Math.pow((u - 0.5) / 0.2, 2));
      const polish = ground ? clamp(s.wear * (0.35 + 0.9 * toe) + (n1 - 0.5), 0, 1) : 0;
      let rust = Math.min(1, s.rust * 1.25) * smooth(0.6 - s.rust * 0.3, 0.86 - s.rust * 0.1, n1 * 0.75 + n2 * 0.35) * (1 - polish * 0.75);
      const pit = rust * smooth(0.5, 0.75, n2);
      let R = look.col[0], G = look.col[1], B = look.col[2];
      const tone = 0.82 + 0.28 * n1 + 0.1 * (n3 - 0.5) + polish * 0.16; R *= tone; G *= tone; B *= tone;
      const rc = [104 + 60 * n2, 52 + 34 * n2, 24 + 14 * n2]; R = lerp(R, rc[0], rust); G = lerp(G, rc[1], rust); B = lerp(B, rc[2], rust);
      if (mark < -0.3) { const k = -mark * 0.6; R *= 1 - k; G *= 1 - k; B *= 1 - k; }
      // 泥の残り
      const mud = (look.emit || s.type === 'gold' ? 0.25 : 1) * smooth(0.56, 0.74, nz.fbm(bx / 34 + 9, by / 26 + 5, 4)) * (1 - polish * 0.8) * 0.3 * Math.min(1, s.pack);
      R = lerp(R, 92, mud); G = lerp(G, 70, mud); B = lerp(B, 46, mud);
      let e = 0;
      if (look.emit) {
        const vo = HM.voronoi(bx / 26 + n1 * 1.6, by / 26 + n2, 7), ck = 1 - smooth(0.02, s.type === 'lava' ? 0.16 : 0.08, vo.d2 - vo.d1);
        e = s.type === 'lava' ? ck : 0.18 + ck * 0.5; hg[i] -= s.type === 'lava' ? ck * 0.8 : ck * 0.2;
      }
      col[o] = clamp(R, 0, 255); col[o + 1] = clamp(G, 0, 255); col[o + 2] = clamp(B, 0, 255); col[o + 3] = 255;
      const rough = clamp(look.rough + (n2 - 0.5) * 0.25 - polish * 0.14 + rust * 0.42 + mud * 0.5 + Math.abs(mark) * 0.12, 0.06, 1);
      orm[o] = 255; orm[o + 1] = rough * 255; orm[o + 2] = clamp(look.metal * (1 - rust * 0.85) * (1 - mud), 0, 1) * 255; orm[o + 3] = 255;
      em[o] = e * 255; em[o + 1] = e * 255; em[o + 2] = e * 255; em[o + 3] = 255;
      hg[i] += mark * 0.5 + (n2 - 0.5) * (0.5 + rust * 1.6) + (n3 - 0.5) * (0.12 + rust * 0.5) - pit * 0.8 + mud * 0.6;
    }
    return { map: tex(W, H, col, true), orm: tex(W, H, orm, false), nrm: tex(W, H, normalFrom(hg, W, H, 1.1), false), em: look.emit ? tex(W, H, em, true) : null, look };
  }
  function shoeMaterial(s, small) {
    const m = shoeMaps(s, small);
    const mat = new THREE.MeshStandardMaterial({ map: m.map, roughnessMap: m.orm, metalnessMap: m.orm, normalMap: m.nrm, metalness: 1, roughness: 1, envMapIntensity: 1.25, side: THREE.DoubleSide });
    mat.normalScale.set(1.1, 1.1);
    if (m.em) { mat.emissiveMap = m.em; mat.emissive = new THREE.Color(m.look.emit[0] / 255, m.look.emit[1] / 255, m.look.emit[2] / 255); mat.emissiveIntensity = s.type === 'lava' ? 2.6 : 0.5; }
    if (m.look.alpha) { mat.transparent = true; mat.opacity = m.look.alpha; }
    return mat;
  }

  // ---------- 蹄鉄メッシュ ----------
  // out(th) → 外周の点 [x,y]
  function buildShoe(s, out, webK) {
    const N = 100, th = [], O = [], I = [];
    for (let k = 0; k <= N; k++) { const a = (k / N * 2 - 1) * HEEL; th.push(a); O.push(out(a)); }
    for (let k = 0; k <= N; k++) { // 内側の輪郭：法線方向へ鉄の幅だけ内へ
      const a = O[Math.max(0, k - 1)], b = O[Math.min(N, k + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      let nx = -ty, ny = tx; if (nx * O[k][0] + ny * O[k][1] > 0) { nx = -nx; ny = -ny; }
      const u = Math.abs(k / N * 2 - 1), w = WEB * (webK || 1) * (1.06 - 0.2 * u) * (u > 0.93 ? Math.sqrt(Math.max(0.05, 1 - Math.pow((u - 0.93) / 0.075, 2))) : 1);
      I.push([O[k][0] + nx * w, O[k][1] + ny * w]);
    }
    const r = HM.rng((s.seed ^ 0x51) >>> 0), wp = [r() * 6, r() * 6];
    const nailU = s.th.map(t => t / HEEL);
    // 断面（q: 0 内側 → 1 外側、z）を帯に分ける。[q0,z0,q1,z1,v0,v1,crease?]
    const strips = [[0, 0.012, 0, 0.8, 0.52, 0.62], [0, 0.8, 0.07, 1, 0.62, 0.64], [0.07, 1, 0.5, 1, 0.02, 0.26], [0.5, 1, 0.59, 'c', 0.26, 0.3], [0.59, 'c', 0.73, 'c', 0.3, 0.36], [0.73, 'c', 0.82, 1, 0.36, 0.41], [0.82, 1, 0.94, 1, 0.41, 0.49], [0.94, 1, 1, 0.82, 0.64, 0.66], [1, 0.82, 1.012, 0, 0.68, 0.82], [1.012, 0, 0, 0.012, 0.84, 0.99]];
    const pos = [], uv = [], idx = [], meta = [];
    for (const st of strips) {
      const base = pos.length / 3;
      for (let k = 0; k <= N; k++) {
        const u = k / N * 2 - 1, au = Math.abs(u);
        const thin = 1 - s.wear * 0.38 * Math.exp(-Math.pow(u / 0.28, 2)) - s.wear * 0.1 * Math.exp(-Math.pow((u - 0.6) / 0.2, 2));
        const cr = smooth(0.1, 0.17, au) * (1 - smooth(0.66, 0.74, au)) * (s.type === 'ice' || s.type === 'lava' ? 0.5 : 1);
        for (let e = 0; e < 2; e++) {
          const q = st[e * 2], zz = st[e * 2 + 1], f = zz === 'c' ? 1 - 0.52 * cr : zz;
          let x = lerp(I[k][0], O[k][0], q), y = lerp(I[k][1], O[k][1], q), z = f * THK * (zz ? thin : 1);
          const wz = s.warp * (Math.sin(u * 4 + wp[0]) * 0.03 + Math.sin(u * 7 + wp[1]) * 0.012) * (0.35 + au); z += Math.max(0, wz) + 0.004;
          x += s.warp * u * au * 0.06 * Math.sin(wp[1]);
          pos.push(x, y, z); uv.push(k / N, lerp(st[4], st[5], e)); meta.push(u);
        }
      }
      for (let k = 0; k < N; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    // 踵の端のふた
    for (const k of [0, N]) {
      const a = pos.length / 3; [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([q, z]) => { pos.push(lerp(I[k][0], O[k][0], q), lerp(I[k][1], O[k][1], q), z * THK * 0.96 + 0.004); uv.push(k / N, 0.7 + q * 0.1); meta.push(k ? 1 : -1); });
      idx.push(a, a + 1, a + 2, a, a + 2, a + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(idx); g.computeVertexNormals();
    const at = (u, q) => { const f = clamp((u + 1) / 2, 0, 1) * N, i = Math.min(N - 1, Math.floor(f)), t = f - i; return [lerp(lerp(I[i][0], O[i][0], q), lerp(I[i + 1][0], O[i + 1][0], q), t), lerp(lerp(I[i][1], O[i][1], q), lerp(I[i + 1][1], O[i + 1][1], q), t)]; };
    return { g, rest: new Float32Array(pos), u: new Float32Array(meta), at, nailU };
  }
  const genericOut = (s) => (th) => {
    const dx = Math.sin(th), dy = Math.cos(th), n = 2.4; let r = 1 / Math.pow(Math.pow(Math.abs(dx) / s.ax, n) + Math.pow(Math.abs(dy) / s.ay, n), 1 / n);
    if (dy < 0) r *= 1 - 0.1 * dy * dy; r *= 1 + s.asym * dx * (dy > 0 ? 1 : 0.5); return [dx * r * s.size, -dy * r * s.size];
  };
  // ケルベロス：指ごとの3つの蹄鉄を1つにまとめる（ud: 指の並び、R0=1 の座標）
  function triOuts(size) {
    const base = genericOut({ ax: 0.8, ay: 1, asym: 0, size: 1 }), my = -0.32 / 3;
    return [-1, 0, 1].map(k => (th) => { const p = base(th), u = p[0] * 0.5, v = -p[1] * 0.5, c = Math.cos(k * 0.34), n = Math.sin(k * 0.34); return [(k * 0.86 + u * c - v * n) * size, -((-Math.abs(k) * 0.16 - my) + u * n + v * c) * size]; });
  }
  function buildTri(s, size) {
    const parts = triOuts(size).map((f) => { // buildShoe は中心まわりの輪郭を想定するので、各指の中心へ寄せて作る
      let mx = 0, my = 0; for (let k = 0; k < 24; k++) { const p = f(k / 24 * TAU); mx += p[0] / 24; my += p[1] / 24; }
      const b = buildShoe(s, (th) => { const p = f(th); return [p[0] - mx, p[1] - my]; }, 0.62); for (let i = 0; i < b.rest.length; i += 3) { b.rest[i] += mx; b.rest[i + 1] += my; }
      return Object.assign(b, { mx, my });
    });
    const n = parts.reduce((a, p) => a + p.rest.length, 0), rest = new Float32Array(n), uv = new Float32Array(n / 3 * 2), idx = []; let o = 0;
    parts.forEach(p => { rest.set(p.rest, o); uv.set(p.g.attributes.uv.array, o / 3 * 2); for (const i of p.g.index.array) idx.push(i + o / 3); o += p.rest.length; p.g.dispose(); });
    let y0 = 9, y1 = -9; for (let i = 1; i < n; i += 3) { y0 = Math.min(y0, rest[i]); y1 = Math.max(y1, rest[i]); }
    const uOf = (x, y) => (x < 0 ? -1 : 1) * clamp((y - y0) / (y1 - y0), 0, 1), u = new Float32Array(n / 3); for (let i = 0; i < u.length; i++) u[i] = uOf(rest[i * 3], rest[i * 3 + 1]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(rest.slice(), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const loc = (d, t, q) => { const p = parts[d].at(t, q); return [p[0] + parts[d].mx, p[1] + parts[d].my]; };
    const at = (t, q) => { const f = clamp((t + 1) / 2 * 3, 0, 2.999), d = Math.floor(f); return loc(d, (f - d) * 2 - 1, q); };
    // 外周の方向 th に一番近い、鉄の中央線上の点（釘の位置）
    const near = (th) => { let best = null, bd = 9; for (let d = 0; d < 3; d++) for (let k = -40; k <= 40; k++) { const p = loc(d, k / 42, 0.66), e = Math.abs(Math.atan2(p[0], -p[1]) - th) - Math.hypot(p[0], p[1]) * 0.35; if (e < bd) { bd = e; best = p; } } return best; };
    return { g, rest, u, at, near, uOf, bars: [[loc(0, 0.3, 0.8), loc(1, -0.3, 0.8)], [loc(1, 0.3, 0.8), loc(2, -0.3, 0.8)]] };
  }
  function barMesh(b, mat) { const [p, q] = b, m = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.08, 0.11, 0.06), mat); m.position.set((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0.045); m.rotation.z = Math.atan2(q[1] - p[1], q[0] - p[0]); m.castShadow = true; return m; }
  function nailHead(mat) { // 角錐台の釘頭＋軸
    const g = new THREE.Group();
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.022, 0.05, 4), mat); h.rotation.x = Math.PI / 2; h.position.z = 0.012; h.rotation.y = Math.PI / 4; h.scale.x = 1.35; g.add(h);
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.008, 0.42, 5), mat); sh.rotation.x = Math.PI / 2; sh.position.z = -0.22; sh.visible = false; g.add(sh);
    return g;
  }
  function holeMesh() { return new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.036, 0.02), new THREE.MeshBasicMaterial({ color: 0x0a0807 })); }

  function makeEnv(renderer) { // 納屋の作業灯を映り込ませる環境
    const sc = new THREE.Scene();
    sc.add(new THREE.Mesh(new THREE.BoxGeometry(20, 20, 14), new THREE.MeshBasicMaterial({ color: 0x5c5148, side: THREE.BackSide })));
    const lamp = (x, y, z, w, h, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m); };
    lamp(-5, -4, 6, 3.2, 2.2, 0xffd9a0, 22); lamp(6, 5, 4, 1.4, 5, 0xc4d6ee, 4.5); lamp(4, -7, 4, 5, 0.7, 0xffe6c8, 6); lamp(0, 8, 3, 8, 1, 0xffc080, 2.4); lamp(0.5, -2.2, 6.6, 9, 7, 0xf1f1f0, 1.45); lamp(-8, 3, 1, 1, 4, 0xffb070, 2);
    const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(sc, 0.03); p.dispose(); return rt.texture;
  }

  class Shoe3D {
    constructor(canvas) {
      const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
      this.canvas = canvas; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x120c08); this.scene.fog = new THREE.Fog(0x120c08, 8, 17);
      this.scene.environment = makeEnv(r); this.scene.environmentIntensity = 0.85;
      this.cam = new THREE.PerspectiveCamera(36, 1, 0.1, 60); this.cam.up.set(0, 0, 1);
      const key = this.key = new THREE.SpotLight(0xffe6c4, 92, 24, 0.5, 0.6, 1.9); key.position.set(-3.4, -2.6, 5.4); key.target.position.set(0, 0, -0.4); key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02; key.shadow.camera.near = 2; key.shadow.camera.far = 14;
      this.fill = new THREE.DirectionalLight(0xffe9d0, 1.5); this.scene.add(this.fill, this.fill.target);
      const rim = new THREE.DirectionalLight(0x8fb4ff, 0.75); rim.position.set(4, 4, 2);
      this.scene.add(key, key.target, rim, new THREE.HemisphereLight(0xd8cbb8, 0x4a3524, 0.9));
      this.floor(); this.makeTools(); this.makeDebris();
      this.root = new THREE.Group(); this.scene.add(this.root);
      this.cp = new V3(0, -4, 4); this.ct = new V3(); this.tp = new V3(0, -4, 4); this.tt = new V3(); this.quality = 0; this.calm = false; this.time = 0; this.shake = 0;
    }
    resize(w, h, dpr) { this.w = w; this.h = h; const k = [1, 0.78, 0.5, 0.36][this.quality]; this.r.setPixelRatio(Math.max(0.5, Math.min(2, dpr) * k)); this.r.setSize(w, h, false); this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px'; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
    setQuality(q) { this.quality = q; this.r.shadowMap.enabled = q < 2; this.key.castShadow = q < 2; this.resize(this.w, this.h, window.devicePixelRatio || 1); }

    floor() {
      const W = 512, cv = document.createElement('canvas'); cv.width = cv.height = W; const c = cv.getContext('2d'), r = HM.rng(91), nz = new HM.Noise(4);
      const im = c.createImageData(W, W); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const wx = smooth(W - 60, W, x), wy = smooth(W - 60, W, y), f = (X, Y) => nz.fbm(X / 40, Y / 40, 4), n = lerp(lerp(f(x, y), f(x - W, y), wx), lerp(f(x, y - W), f(x - W, y - W), wx), wy), k = 0.6 + n * 0.7 + (HM.hash2(x, y, 3) - 0.5) * 0.2, o = (y * W + x) * 4; im.data[o] = 74 * k; im.data[o + 1] = 56 * k; im.data[o + 2] = 38 * k; im.data[o + 3] = 255; }
      c.putImageData(im, 0, 0);
      for (let k = 0; k < 900; k++) { const x = r() * W, y = r() * W, a = r() * TAU, l = 8 + r() * 34, v = 90 + r() * 110; c.strokeStyle = `rgba(${v | 0},${v * 0.78 | 0},${v * 0.4 | 0},${0.3 + r() * 0.6})`; c.lineWidth = 0.8 + r() * 1.6; for (const ox of [0, -W, W]) for (const oy of [0, -W, W]) { c.beginPath(); c.moveTo(x + ox, y + oy); c.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); c.stroke(); } }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); t.anisotropy = 4;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshStandardMaterial({ map: t, roughness: 1, envMapIntensity: 0.3 })); m.position.z = GROUND; m.receiveShadow = true; this.scene.add(m);
    }
    makeTools() {
      const steel = this.steel = new THREE.MeshStandardMaterial({ color: 0xa7abb0, metalness: 1, roughness: 0.32 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x75787d, metalness: 0.8, roughness: 0.45 });
      const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a30, roughness: 0.62 }), red = new THREE.MeshStandardMaterial({ color: 0xa8231c, roughness: 0.5 });
      const add = (g, geo, mat, p, rot) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); if (rot) m.rotation.set(...rot); m.castShadow = true; g.add(m); return m; };
      // クリンチカッター：刃先が原点、柄が -Z 側（蹄冠側）から入る
      const cc = this.cutter = new THREE.Group();
      const blade = new THREE.BoxGeometry(0.11, 0.05, 0.34, 1, 1, 6), bp = blade.attributes.position; // 先へ薄くなる平刃
      for (let i = 0; i < bp.count; i++) { const k = 0.5 - bp.getZ(i) / 0.34; bp.setY(i, bp.getY(i) * (0.06 + 0.94 * Math.pow(Math.max(0, k), 0.8))); } blade.computeVertexNormals();
      add(cc, blade, steel, [0, 0, -0.17]);
      add(cc, new THREE.CylinderGeometry(0.042, 0.052, 0.5, 14), dark, [0, 0, -0.56], [Math.PI / 2, 0, 0]);
      add(cc, new THREE.CylinderGeometry(0.06, 0.06, 0.05, 14), steel, [0, 0, -0.83], [Math.PI / 2, 0, 0]); cc.scale.setScalar(0.8);
      const hm = this.hammer = new THREE.Group();
      hm.scale.setScalar(0.85); add(hm, new THREE.CylinderGeometry(0.1, 0.1, 0.34, 18), dark, [0, 0, 0], [Math.PI / 2, 0, 0]);
      add(hm, new THREE.CylinderGeometry(0.112, 0.1, 0.06, 18), steel, [0, 0, 0.18], [Math.PI / 2, 0, 0]);
      add(hm, new THREE.CylinderGeometry(0.035, 0.05, 1.3, 10), wood, [0, 0.7, -0.02]);
      // 蹄鉄抜き：顎が原点、柄が +Z
      const pl = this.pull = new THREE.Group(); this.arms = [];
      for (const sg of [-1, 1]) {
        const a = new THREE.Group();
        add(a, new THREE.TorusGeometry(0.15, 0.05, 8, 14, Math.PI * 0.8), steel, [0, 0, 0.17], [Math.PI / 2, sg > 0 ? -1.4 : Math.PI + 1.4, 0]).scale.set(1, 1, 1.3);
        add(a, new THREE.BoxGeometry(0.13, 0.055, 0.1), steel, [sg * 0.035, 0, 0.02], [0, sg * 0.5, 0]);
        const c = new THREE.CatmullRomCurve3([new V3(sg * 0.02, 0, 0.3), new V3(-sg * 0.06, 0, 0.5), new V3(-sg * 0.13, 0, 1.1), new V3(-sg * 0.1, 0, 2.0)]);
        add(a, new THREE.TubeGeometry(c, 18, 0.045, 8), steel, [0, 0, 0]);
        add(a, new THREE.CylinderGeometry(0.066, 0.066, 0.75, 10), red, [-sg * 0.11, 0, 1.75], [Math.PI / 2, 0, sg * 0.05]);
        pl.add(a); this.arms.push(a);
      }
      add(pl, new THREE.CylinderGeometry(0.06, 0.06, 0.15, 14), dark, [0, 0, 0.36]);
      this.scene.add(cc, hm, pl); cc.visible = hm.visible = pl.visible = false;
    }
    makeDebris() {
      const N = this.DN = 150; this.deb = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), N);
      this.deb.frustumCulled = false; this.deb.castShadow = true; this.D = []; this.dm = new THREE.Matrix4(); const c = new THREE.Color(1, 1, 1);
      this.dm.makeScale(0, 0, 0); for (let k = 0; k < N; k++) { this.deb.setMatrixAt(k, this.dm); this.deb.setColorAt(k, c); this.D.push({ life: 0 }); } this.di = 0; this.scene.add(this.deb);
      const PN = this.PN = 130, cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      const geo = new THREE.BufferGeometry(); this.pp = new Float32Array(PN * 3).fill(-99); this.pc = new Float32Array(PN * 4);
      geo.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); geo.setAttribute('color', new THREE.BufferAttribute(this.pc, 4));
      this.pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), size: 0.42, transparent: true, depthWrite: false, vertexColors: true, sizeAttenuation: true })); this.pts.frustumCulled = false; this.P = []; for (let k = 0; k < PN; k++) this.P.push({ life: 0 }); this.pi = 0; this.scene.add(this.pts);
      // 火花・光の粒
      this.sp = new Float32Array(60 * 3).fill(-99); this.sc = new Float32Array(60 * 4); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(this.sp, 3)); sg.setAttribute('color', new THREE.BufferAttribute(this.sc, 4));
      this.sparks = new THREE.Points(sg, new THREE.PointsMaterial({ map: this.pts.material.map, size: 0.07, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending })); this.sparks.frustumCulled = false; this.Sk = []; for (let k = 0; k < 60; k++) this.Sk.push({ life: 0 }); this.si = 0; this.scene.add(this.sparks);
    }
    chunk(p, n, col, size, sp, dir) {
      n = Math.round(n * [1, 0.6, 0.35, 0.2][this.quality]); const c = new THREE.Color();
      for (let k = 0; k < n; k++) {
        const d = this.D[this.di], i = this.di; this.di = (this.di + 1) % this.DN; const a = Math.random() * TAU, s = sp * (0.3 + Math.random());
        d.p = new V3(p.x + (Math.random() - 0.5) * 0.15, p.y + (Math.random() - 0.5) * 0.15, p.z); d.v = new V3(Math.cos(a) * s, Math.sin(a) * s, sp * (0.4 + Math.random() * 0.9)); if (dir) d.v.addScaledVector(dir, sp);
        const z = size * (0.35 + Math.random() * Math.random() * 1.4); d.s = new V3(z, z * (0.5 + Math.random() * 0.5), z * (0.25 + Math.random() * 0.5)); d.e = new THREE.Euler(Math.random() * 6, Math.random() * 6, 0); d.w = (Math.random() - 0.5) * 16; d.life = 2.6;
        const v = 0.7 + Math.random() * 0.5; c.setRGB(col[0] / 255 * v, col[1] / 255 * v, col[2] / 255 * v, THREE.SRGBColorSpace); this.deb.setColorAt(i, c);
      }
      this.deb.instanceColor.needsUpdate = true;
    }
    dust(p, n, col, spread) {
      n = Math.round(n * [1, 0.6, 0.35, 0.2][this.quality]);
      for (let k = 0; k < n; k++) { const d = this.P[this.pi]; this.pi = (this.pi + 1) % this.PN; const a = Math.random() * TAU, s = spread * Math.random(); d.p = new V3(p.x + Math.cos(a) * s * 0.4, p.y + Math.sin(a) * s * 0.4, p.z); d.v = new V3(Math.cos(a) * s, Math.sin(a) * s, 0.15 + Math.random() * 0.5); d.life = d.max = 0.7 + Math.random() * 1.3; d.col = col; d.a = 0.12 + Math.random() * 0.2; }
    }
    spark(p, n, col) {
      n = Math.round(n * [1, 0.7, 0.4, 0.3][this.quality]);
      for (let k = 0; k < n; k++) { const d = this.Sk[this.si]; this.si = (this.si + 1) % 60; const a = Math.random() * TAU, s = 0.8 + Math.random() * 2; d.p = p.clone(); d.v = new V3(Math.cos(a) * s, Math.sin(a) * s, 0.4 + Math.random() * 2); d.life = d.max = 0.25 + Math.random() * 0.4; d.col = col || [1, 0.72, 0.32]; }
    }

    // ---------- 1つの蹄を組み立てる ----------
    setup(hoof, spec, coat) {
      this.clear(); this.hoof = hoof; this.spec = spec;
      HM.shoePoint(hoof, 0, 1); const o = this.o = hoof.shoeOut, S = this.S = 1 / (Math.min(hoof.W, hoof.H) * 0.385);
      this.hs = 105 * hoof.K * S; // 高さ 1 → ワールド
      let sum = 0, n = 0; for (let i = 0; i < hoof.N; i += 7) if (hoof.reg[i] === HM.R.WALL && hoof.cov0[i] > 0.9 && !hoof.flare[i]) { sum += hoof.top[i] + hoof.ex[i]; n++; } this.hw = n ? sum / n : 0.7;
      this.out = (th) => { const r = o.r(th) * S * 0.995; return [Math.sin(th) * r, -Math.cos(th) * r]; };
      this.buildSole(); this.buildWall(coat);
      const tri = hoof.digits.length > 1, sh = this.shoe = tri ? buildTri(spec, this.sizeK = hoof.spec.size) : buildShoe(spec, this.out); this.mat = shoeMaterial(spec);
      this.grp = new THREE.Group(); this.mesh = new THREE.Mesh(sh.g, this.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.grp.add(this.mesh);
      const nm = this.nailMat = spec.type === 'lava' || spec.type === 'ice' ? this.mat : new THREE.MeshStandardMaterial({ color: spec.type === 'gold' ? 0xffd27a : spec.rust > 0.6 ? 0xa58468 : 0xc9c8c5, metalness: 0.95, roughness: 0.35 + spec.rust * 0.3 });
      this.nails = []; this.holes = [];
      if (tri) sh.bars.forEach(b => { const m = barMesh(b, this.mat); m.userData.rest = m.position.clone(); m.userData.u = sh.uOf(m.position.x, m.position.y); this.grp.add(m); this.holes.push(m); });
      spec.th.forEach((t, k) => {
        const p = tri ? sh.near(t) : sh.at(t / HEEL, 0.66), u = tri ? sh.uOf(p[0], p[1]) : t / HEEL, z = THK * 0.5; const g = nailHead(nm); g.userData.rest = new V3(p[0], p[1], z + 0.004); g.userData.u = u; g.position.copy(g.userData.rest); g.rotation.z = -t; g.children.forEach(m => { m.castShadow = true; }); this.grp.add(g); this.nails.push(g);
        const hl = holeMesh(); hl.userData.rest = new V3(p[0], p[1], THK * 0.47); hl.userData.u = u; hl.rotation.z = -t; this.grp.add(hl); this.holes.push(hl);
      });
      this.root.add(this.grp); this.buildClinches(); this.deform(0, 0, 0, 0, 0);
      this.fly = null; this.loose = []; this.grp.position.set(0, 0, 0); this.grp.quaternion.identity();
      this.setView('intro', true);
    }
    clear() {
      const kill = (o) => o.traverse && o.traverse(m => { if (m.geometry) m.geometry.dispose(); const a = m.material ? [].concat(m.material) : []; a.forEach(t => { ['map', 'roughnessMap', 'metalnessMap', 'normalMap', 'emissiveMap', 'bumpMap'].forEach(k => t[k] && t[k].dispose()); if (t !== this.steel) t.dispose(); }); });
      while (this.root.children.length) { const c = this.root.children[0]; this.root.remove(c); kill(c); }
      (this.loose || []).forEach(l => this.scene.remove(l.g)); this.loose = [];
      this.D.forEach(d => { d.life = 0; }); this.P.forEach(d => { d.life = 0; }); this.Sk.forEach(d => { d.life = 0; });
    }
    gw(x, y) { return [(x - this.o.cx) * this.S, -(y - this.o.cy) * this.S]; }
    buildSole() {
      const h = this.hoof, W = h.W, H = h.H, nx = 108, ny = 130, pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), nor = new Float32Array(nx * ny * 3), idx = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, gx = i / (nx - 1) * (W - 1), gy = j / (ny - 1) * (H - 1), p = this.gw(gx, gy); pos[k * 3] = p[0]; pos[k * 3 + 1] = p[1]; uv[k * 2] = (gx + 0.5) / W; uv[k * 2 + 1] = (gy + 0.5) / H; nor[k * 3 + 2] = 1; if (i < nx - 1 && j < ny - 1) idx.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
      this.soleN = [nx, ny]; this.sA = new Uint8Array(W * H * 4); this.sN = new Uint8Array(W * H * 4); this.sR = new Uint8Array(W * H * 4); this.sE = new Uint8Array(W * H * 4);
      const sp = h.sp, m = new THREE.MeshStandardMaterial({ map: tex(W, H, this.sA, true), normalMap: tex(W, H, this.sN, false), roughnessMap: tex(W, H, this.sR, false), metalness: 0, roughness: 1, alphaTest: 0.5, envMapIntensity: 0.55, side: THREE.DoubleSide });
      if (sp.heat || sp.glow || sp.slime) { m.emissiveMap = tex(W, H, this.sE, true); m.emissive = new THREE.Color(sp.heat ? 0xff5a18 : sp.slime ? 0x4ce070 : 0xe8d8ff); m.emissiveIntensity = sp.heat ? 1.6 : 0.5; }
      this.sole = new THREE.Mesh(g, m); this.sole.receiveShadow = true; this.sole.castShadow = false; this.root.add(this.sole); this.refreshSole();
    }
    refreshSole() {
      const h = this.hoof, W = h.W, H = h.H, N = W * H, a = this.sA, n = this.sN, r = this.sR, e = this.sE; h.flush();
      a.set(h.t0);
      for (let i = 0; i < N; i++) { const o = i * 4, x = h.t1[o] / 127.5 - 1, y = h.t1[o + 1] / 127.5 - 1; n[o] = h.t1[o]; n[o + 1] = h.t1[o + 1]; n[o + 2] = 128 + Math.sqrt(Math.max(0.04, 1 - x * x - y * y)) * 127; n[o + 3] = 255; r[o + 1] = 255 - h.t1[o + 2] * 0.75; r[o + 3] = 255; e[o] = e[o + 1] = e[o + 2] = h.t1[o + 3]; e[o + 3] = 255; }
      const m = this.sole.material;[m.map, m.normalMap, m.roughnessMap, m.emissiveMap].forEach(t => { if (t) t.needsUpdate = true; });
      const [nx, ny] = this.soleN, pos = this.sole.geometry.attributes.position, cs = 3;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const gx = Math.round(i / (nx - 1) * (W - 1)), gy = Math.round(j / (ny - 1) * (H - 1)); let s = 0, c = 0;
        for (let y = -cs; y <= cs; y += cs) for (let x = -cs; x <= cs; x += cs) { const X = clamp(gx + x, 0, W - 1), Y = clamp(gy + y, 0, H - 1), q = Y * W + X; if (h.cov[q] > 0.5) { s += h.top[q] + h.ex[q] - h.deep[q] + h.dirt[q]; c++; } }
        pos.setZ(j * nx + i, Math.min(0.004, ((c ? s / c : this.hw) - this.hw) * this.hs * (c ? 1 : 0)));
      }
      pos.needsUpdate = true;
    }
    wallPt(th, t) { // t: 0 接地縁 → 1 蹄冠
      const o = this.o, S = this.S, e = o.edge(th) * S * 0.992, toe = Math.cos(th), hgt = 0.62 + 0.26 * toe, rc = o.r(th) * S * (0.8 - 0.06 * toe);
      const cy = 0.2 * t, f = t + 0.1 * Math.sin(t * Math.PI) * (toe > 0 ? -1 : 0.6), r = lerp(e, rc, f);
      const x = Math.sin(th) * r, y = -Math.cos(th) * r + cy + 0.14 * t * Math.max(0, toe);
      return new V3(x, y, -t * hgt - 0.004 - smooth(2.45, 2.75, Math.abs(th)) * 0.17 * (1 - t));
    }
    buildWall(coat) {
      const NU = 120, NV = 14, h = this.hoof, pos = [], uv = [], col = [], idx = [];
      const pal = { black: [92, 88, 88], brown: [134, 106, 80], white: [204, 192, 168], striped: [106, 102, 102], pearl: [236, 230, 244], cerb: [88, 76, 98], dragon: [130, 44, 34], stone: [120, 116, 108], slime: [76, 184, 106] }[h.spec.color] || [60, 58, 58];
      for (let v = 0; v <= NV; v++) for (let u = 0; u <= NU; u++) {
        const th = (u / NU * 2 - 1) * Math.PI, p = this.wallPt(th, v / NV), b = smooth(2.45, 2.75, Math.abs(th)); pos.push(p.x, p.y, p.z); uv.push(u / NU, v / NV);
        const k = 1 - 0.5 * b; col.push(k, k * (1 - b * 0.06), k * (1 - b * 0.1));
        if (u < NU && v < NV) { const a = v * (NU + 1) + u; idx.push(a, a + 1, a + NU + 1, a + 1, a + NU + 2, a + NU + 1); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3)); g.setIndex(idx); g.computeVertexNormals();
      const W = 512, H = 128, A = new Uint8Array(W * H * 4), Rg = new Uint8Array(W * H * 4), hg = new Float32Array(W * H), nz = new HM.Noise(h.spec.seed + 17), rings = 5 + h.spec.rings * 6;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const v = y / H, i = y * W + x, o = i * 4, X = x * 1.5, Y = y * 1.5, fib = nz.fbm(X / 2.6, Y / 46, 3), fine = HM.hash2(x, y >> 4, 3), big = nz.fbm(X / 60, Y / 40, 4), ring = Math.sin((v + nz.n(X / 70, 3) * 0.06) * rings * TAU);
        let k = 0.62 + fib * 0.5 + (fine - 0.5) * 0.12 + ring * 0.05 * h.spec.rings + (big - 0.5) * 0.5; const st = h.spec.color === 'striped' && Math.sin(X / 42 + big * 4) > 0.35 ? 1 : 0;
        const per = smooth(0.8, 1, v), low = 1 - smooth(0, 0.2, v), mud = smooth(0.5, 0.75, nz.fbm(X / 26 + 9, Y / 22, 4) + low * 0.22) * 0.75;
        let R = lerp(pal[0], 190, st * 0.6) * k, G = lerp(pal[1], 176, st * 0.6) * k, B = lerp(pal[2], 150, st * 0.6) * k;
        R = lerp(R, 168 * k, per * 0.5); G = lerp(G, 150 * k, per * 0.5); B = lerp(B, 124 * k, per * 0.5);
        R = lerp(R, 104, mud); G = lerp(G, 82, mud); B = lerp(B, 56, mud);
        A[o] = clamp(R, 0, 255); A[o + 1] = clamp(G, 0, 255); A[o + 2] = clamp(B, 0, 255); A[o + 3] = 255; Rg[o + 1] = clamp(0.5 + mud * 0.45 + (fib - 0.5) * 0.4, 0.2, 1) * 255; Rg[o + 3] = 255;
        hg[i] = fib * 1.4 + (fine - 0.5) * 0.25 + ring * 0.5 * h.spec.rings + mud * 0.9;
      }
      const m = new THREE.MeshStandardMaterial({ map: tex(W, H, A, true, true), normalMap: tex(W, H, normalFrom(hg, W, H, 0.9), false, true), roughnessMap: tex(W, H, Rg, false, true), vertexColors: true, envMapIntensity: 0.6, side: THREE.DoubleSide });
      this.wall = new THREE.Mesh(g, m); this.wall.castShadow = this.wall.receiveShadow = true; this.root.add(this.wall); this.wallN = [NU, NV];
      // 繋〜脚（毛並みの筋を付けた管）
      const ring = (z, k, ox) => { const a = []; for (let u = 0; u <= 48; u++) { const th = u / 48 * TAU - Math.PI, p = this.wallPt(th, 1); a.push(new V3(p.x * k, (p.y - 0.28) * k + 0.28 + ox, z == null ? p.z : z)); } return a; };
      const rs = [ring(null, 1.02, 0), ring(null, 1.05, 0.04), ring(-1.05, 0.9, 0.2), ring(-1.5, 0.74, 0.48), ring(-2.0, 0.68, 0.86), ring(-2.6, 0.8, 1.3), ring(-3.4, 0.7, 1.9)];
      rs[1].forEach((p, i) => { p.z -= 0.06; void i; });
      const lp = [], lu = [], li = []; rs.forEach((a, v) => a.forEach((p, u) => { lp.push(p.x, p.y, p.z); lu.push(u / 48 * 6, v); if (v < rs.length - 1 && u < 48) { const q = v * 49 + u; li.push(q, q + 1, q + 49, q + 1, q + 50, q + 49); } }));
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lp), 3)); lg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(lu), 2)); lg.setIndex(li); lg.computeVertexNormals();
      const cc = parseInt(coat.slice(1), 16), C = [cc >> 16 & 255, cc >> 8 & 255, cc & 255].map(v => 26 + v * 0.98), F = 160, fa = new Uint8Array(F * F * 4), fh = new Float32Array(F * F), fz = new HM.Noise(61);
      for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) { const k = 0.35 + fz.fbm(x / 1.8, y / 22 + Math.sin(x / 40) * 0.6, 3) * 1.05, o = (y * F + x) * 4; fa[o] = Math.min(255, C[0] * k); fa[o + 1] = Math.min(255, C[1] * k); fa[o + 2] = Math.min(255, C[2] * k); fa[o + 3] = 255; fh[y * F + x] = k * 2.2; }
      const leg = new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ map: tex(F, F, fa, true, true), normalMap: tex(F, F, normalFrom(fh, F, F, 0.8), false, true), roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 0.4 })); leg.castShadow = leg.receiveShadow = true; this.root.add(leg); this.leg = leg;
      // 蹄冠の毛（細い三角形の束）
      const hp = [], hc = [], rr = HM.rng(h.spec.seed + 3), draft = h.sp.id === 'draft', cnt = draft ? 2600 : 1500, tmp = new THREE.Color();
      for (let k = 0; k < cnt; k++) {
        const th = rr() * TAU - Math.PI, p = this.wallPt(th, 1.0), len = (0.1 + rr() * 0.13) * (draft ? 1.9 : 1), up = rr() * 0.22; p.z -= up - 0.015; const ox = Math.sin(th), oy = -Math.cos(th);
        p.x += ox * (0.014 - up * 0.1); p.y += oy * (0.014 - up * 0.1); const tw = (rr() - 0.5) * 0.05, w = 0.0045 + rr() * 0.004, q = this.wallPt(th + tw, 1 - len * 0.75);
        hp.push(p.x - oy * w, p.y + ox * w, p.z, p.x + oy * w, p.y - ox * w, p.z, q.x + ox * (0.02 + rr() * 0.035), q.y + oy * (0.02 + rr() * 0.035), q.z - up * 0.9 + 0.02); const v = 0.45 + rr() * 0.8; tmp.setRGB(C[0] / 255 * v, C[1] / 255 * v, C[2] / 255 * v, THREE.SRGBColorSpace); for (let j = 0; j < 3; j++) hc.push(tmp.r, tmp.g, tmp.b);
      }
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(hp), 3)); fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(hc), 3)); fg.computeVertexNormals();
      const fur = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, envMapIntensity: 0.4 })); this.root.add(fur);
    }
    buildClinches() {
      this.cl = this.spec.th.map((t, k) => {
        const p = this.wallPt(t, 0.3), p2 = this.wallPt(t, 0.22), a = this.wallPt(t + 0.04, 0.3), b = this.wallPt(t - 0.04, 0.3);
        const up = p2.clone().sub(p).normalize(), side = a.clone().sub(b).normalize(); let n = side.clone().cross(up).normalize(); if (n.x * p.x + n.y * (p.y - 0.06) < 0) n.negate();
        const g = new THREE.Group(); g.position.copy(p).addScaledVector(n, 0.006); side.copy(n).cross(up).normalize(); up.copy(side).cross(n).normalize(); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, n, up));
        const hinge = new THREE.Group(), len = 0.1 + this.spec.bends[k] * 0.035, tip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, len), this.nailMat); tip.position.set(0, 0.008, len / 2); tip.castShadow = true; hinge.add(tip); hinge.rotation.z = (HM.hash2(this.spec.seed, k, 3) - 0.5) * this.spec.bends[k] * 0.8;
        const hole = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.012, 0.04), new THREE.MeshBasicMaterial({ color: 0x0d0907 })); hole.position.y = -0.004;
        g.add(hinge, hole); this.root.add(g); return { g, hinge, p, n, up, side, a: 0, to: 0, kick: 0 };
      });
    }
    raise(k, v) { this.cl[k].to = v; this.cl[k].kick = 1; }
    chip(th, size) { // 蹄壁の縁を欠けさせる
      const pos = this.wall.geometry.attributes.position, [NU, NV] = this.wallN, w = 0.1 + 0.07 * size;
      for (let v = 0; v <= 3; v++) for (let u = 0; u <= NU; u++) { const a = (u / NU * 2 - 1) * Math.PI, d = Math.abs(a - th); if (d > w * 1.5) continue; const k = (1 - smooth(w * 0.5, w * 1.5, d)) * (1 - v / 4) * (0.7 + 0.5 * HM.hash2(u, 1, 9)), i = v * (NU + 1) + u; pos.setX(i, pos.getX(i) * (1 - 0.1 * k * size)); pos.setY(i, pos.getY(i) * (1 - 0.1 * k * size)); pos.setZ(i, pos.getZ(i) - 0.07 * k * size); }
      pos.needsUpdate = true; this.wall.geometry.computeVertexNormals(); void NV;
      const p = this.wallPt(th, 0.04), dir = new V3(Math.sin(th), -Math.cos(th), 0); this.chunk(p, 12, [176, 160, 130], 0.05, 1.3, dir); this.chunk(p, 8, [70, 64, 60], 0.055, 1.3, dir); this.dust(p, 8, [0.8, 0.74, 0.62], 0.5); this.refreshSole();
    }
    // 蹄鉄のしなり：踵側ほど大きく持ち上がる
    bend(u, L, R, peel, flex) { const a = Math.abs(u), l = u < 0 ? L : R, o = u < 0 ? R : L, v = (l * 0.85 + o * 0.15) * 0.2 + flex * (u < 0 === this.flexL ? 1 : 0.25) * 0.07; return v * Math.pow(a, 1.55) + peel * (0.04 + 0.22 * a); }
    deform(L, R, peel, flex, shake) {
      const g = this.mesh.geometry.attributes.position, r = this.shoe.rest, U = this.shoe.u, n = U.length;
      for (let i = 0; i < n; i++) { const z = this.bend(U[i], L, R, peel, flex); g.array[i * 3] = r[i * 3]; g.array[i * 3 + 1] = r[i * 3 + 1] - z * 0.16 * Math.abs(U[i]); g.array[i * 3 + 2] = r[i * 3 + 2] + z; }
      g.needsUpdate = true; const k = L + '|' + R + '|' + peel.toFixed(2) + '|' + flex.toFixed(2); if (k !== this.bk) { this.bk = k; this.mesh.geometry.computeVertexNormals(); }
      for (const a of [this.nails, this.holes]) for (const m of a) { if (m.userData.stay) continue; const z = this.bend(m.userData.u, L, R, peel, flex), q = m.userData.rest; m.position.set(q.x, q.y, q.z + z); if (a === this.nails && m.children[1]) m.children[1].visible = z > 0.06; }
      if (!this.fly) this.grp.position.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0);
    }
    heel(side) { const p = this.shoe.at(side === 0 ? -0.95 : 0.95, 0.75); return new V3(p[0], p[1], THK * 0.7); }
    chipDir(th) { return this.wallPt(th, 0.05); }

    // 外れた瞬間：蹄鉄が剛体になって飛ぶ
    release(leftNails) {
      leftNails.forEach(k => { const m = this.nails[k]; m.userData.stay = true; const p = m.position.clone(); m.children[1].visible = true; this.grp.remove(m); m.position.set(p.x, p.y, 0.07); this.root.add(m); });
      this.deform(1, 1, 1, 0, 0);
      this.cl.forEach(c => { c.g.visible = false; });
      leftNails.forEach(k => { this.cl[k].g.visible = true; });
      this.grp.position.set(0, 0, 0); const sd = 1;
      this.fly = { v: new V3(sd * 0.75, -0.95, 3.2), w: new V3(-4.2, sd * 2.6, sd * 1.8), b: 0, rest: false };
      const s = this.spec, mud = [84, 64, 42]; for (let k = -4; k <= 4; k++) { const p = this.shoe.at(k / 4.6, 0.2), v = new V3(p[0], p[1], 0.04); this.chunk(v, 4 + 3 * s.pack, mud, 0.05, 0.9); this.dust(v, 4, [0.62, 0.52, 0.4], 0.8); if (s.rust > 0.25) this.chunk(v, 3 * s.rust + 1, [150, 72, 30], 0.022, 1.2); }
      if (s.type === 'lava') this.spark(new V3(0, -0.3, 0.2), 40, [1, 0.45, 0.1]); if (s.type === 'gold') this.spark(new V3(0, -0.3, 0.2), 40, [1, 0.85, 0.4]); if (s.type === 'ice') this.spark(new V3(0, -0.3, 0.2), 40, [0.6, 0.85, 1]);
    }
    popNail(m, onGround) { this.root.remove(m); this.scene.add(m); this.spark(m.position, 5, [1, 0.9, 0.7]); this.dust(m.position, 4, [0.6, 0.5, 0.4], 0.3); this.loose.push({ g: m, v: new V3((Math.random() - 0.3) * 1.2, -0.8 - Math.random() * 0.5, 2.6), w: new V3(9, 5, 7), b: 0, onGround }); }

    setView(name, snap, arg) {
      const asp = this.w / this.h, fit = Math.max(1, 0.69 / Math.max(0.3, asp)), sz = 0.62 + 0.4 * this.spec.size; this.view = name; this.viewArg = arg;
      if (name === 'clinch') { const c = this.cl[arg], d = 2.35 * Math.max(1, 0.6 / asp); const out = new V3(c.n.x, c.n.y, 0).normalize(); this.tp.copy(c.p).addScaledVector(out, d).add(new V3(0, 0, d * 0.42)); this.tt.copy(c.p).add(new V3(0, 0, -0.03)).addScaledVector(out, -0.12); }
      else if (name === 'pull') { const d = 5.0 * fit * sz; this.tt.set(0, -0.1, 0.12); this.tp.set(0, -d * 0.66, d * 0.75); }
      else if (name === 'peel') { const d = 4.4 * fit * sz; this.tt.set(0, -0.1, 0.1); this.tp.set(0, -d * 0.68, d * 0.72); }
      else if (name === 'pop') { const d = 5.6 * fit * sz; this.tt.set(0.1, -0.3, -0.15); this.tp.set(0.15, -d * 0.6, d * 0.8); }
      else if (name === 'nail') { const m = this.nails[arg], d = 3.0 * Math.max(1, 0.62 / asp); this.tt.copy(m.position).multiplyScalar(0.8); this.tp.set(m.position.x * 0.5, this.tt.y - d * 0.6, d * 0.8); }
      else if (name === 'reveal') { const d = 4.3 * fit * sz; this.tt.set(0, 0, 0); this.tp.set(0, -d * 0.2, d); }
      else { const d = 5.6 * fit * sz; this.tt.set(0, 0, -0.25); this.tp.set(d * 0.35, -d * 0.82, d * 0.42); }
      if (snap) { this.cp.copy(this.tp); this.ct.copy(this.tt); }
    }
    project(p) { const v = p.clone().project(this.cam); return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h }; }

    update(dt, rdt, ground) { // dt: 演出の時間（スロー込み） / rdt: 実時間
      this.time += dt; const k = 1 - Math.exp(-rdt * (this.view === 'pop' ? 3.2 : this.view === 'clinch' ? 9 : 5)); this.cp.lerp(this.tp, k); this.ct.lerp(this.tt, k);
      this.shake *= Math.exp(-rdt * 9);
      for (const c of this.cl) { c.kick = Math.max(0, c.kick - rdt * 5); c.a += (c.to - c.a) * (1 - Math.exp(-rdt * 26)); c.hinge.rotation.x = -(c.a * 1.35 + c.kick * 0.12 * Math.sin(this.time * 70)); }
      const phys = (p, q, o, rad) => {
        o.v.z -= 9.2 * dt; p.addScaledVector(o.v, dt); const w = o.w.length(); if (w > 0.01) q.premultiply(new THREE.Quaternion().setFromAxisAngle(o.w.clone().divideScalar(w), w * dt));
        if (p.z < GROUND + rad && o.v.z < 0) { p.z = GROUND + rad; const hit = -o.v.z; if (hit > 0.55 && o.b < 6) { o.b++; o.v.z *= -0.38; o.v.x *= 0.6; o.v.y *= 0.6; o.w.multiplyScalar(0.55); if (ground) ground(o, hit); this.dust(new V3(p.x, p.y, GROUND + 0.1), hit > 2 ? 10 : 4, [0.5, 0.4, 0.28], 0.9); } else { o.v.set(0, 0, 0); o.w.set(0, 0, 0); o.rest = true; } }
        if (o.b > 0) { // 接地後は平らに寝ていく
          const up = new V3(0, 0, 1).applyQuaternion(q), t = new V3(0, 0, up.z >= 0 ? 1 : -1); q.premultiply(new THREE.Quaternion().identity().slerp(new THREE.Quaternion().setFromUnitVectors(up, t), Math.min(1, dt * (3 + o.b * 2))));
        }
      };
      if (this.fly && !this.fly.rest) phys(this.grp.position, this.grp.quaternion, this.fly, 0.06);
      for (const l of this.loose) if (!l.rest) phys(l.g.position, l.g.quaternion, l, 0.04);
      const e = new THREE.Quaternion(); let any = false;
      this.D.forEach((d, i) => { if (d.life <= 0) return; any = true; d.life -= dt; d.v.z -= 8.5 * dt; d.p.addScaledVector(d.v, dt); if (d.p.z < GROUND + 0.02) { d.p.z = GROUND + 0.02; d.v.multiplyScalar(0.25); d.v.z = Math.abs(d.v.z); d.w *= 0.3; } d.e.x += d.w * dt; d.e.y += d.w * 0.7 * dt; e.setFromEuler(d.e); const s = d.life <= 0 ? 0 : Math.min(1, d.life * 2.5); this.dm.compose(d.p, e, d.s.clone().multiplyScalar(s)); this.deb.setMatrixAt(i, this.dm); });
      if (any || this.anyD) this.deb.instanceMatrix.needsUpdate = true; this.anyD = any;
      this.P.forEach((d, i) => { if (d.life <= 0) { this.pp[i * 3 + 2] = -99; this.pc[i * 4 + 3] = 0; return; } d.life -= dt; d.v.multiplyScalar(Math.exp(-dt * 1.8)); d.p.addScaledVector(d.v, dt); this.pp.set([d.p.x, d.p.y, d.p.z], i * 3); const a = d.life / d.max; this.pc.set([d.col[0], d.col[1], d.col[2], d.a * Math.max(0, a) * Math.min(1, (1 - a) * 8)], i * 4); });
      this.pts.geometry.attributes.position.needsUpdate = this.pts.geometry.attributes.color.needsUpdate = true;
      this.Sk.forEach((d, i) => { if (d.life <= 0) { this.sp[i * 3 + 2] = -99; this.sc[i * 4 + 3] = 0; return; } d.life -= dt; d.v.z -= 6 * dt; d.p.addScaledVector(d.v, dt); this.sp.set([d.p.x, d.p.y, d.p.z], i * 3); this.sc.set([d.col[0] * 2.4, d.col[1] * 2.4, d.col[2] * 2.4, clamp(d.life / d.max, 0, 1)], i * 4); });
      this.sparks.geometry.attributes.position.needsUpdate = this.sparks.geometry.attributes.color.needsUpdate = true;
    }
    render() {
      const s = this.calm ? 0 : this.shake, br = Math.sin(this.time * 1.5) * 0.006; this.root.position.z = br; // 呼吸でわずかに上下
      this.cam.position.set(this.cp.x + (Math.random() - 0.5) * s, this.cp.y + (Math.random() - 0.5) * s, this.cp.z + (Math.random() - 0.5) * s);
      this.cam.lookAt(this.ct); this.fill.position.copy(this.cp).add(new V3(-1.2, 0, 1.2)); this.fill.target.position.copy(this.ct); this.r.render(this.scene, this.cam);
    }
    snapshot(w, h) { // 現在の蹄を正面から撮る（Before 用）
      const cp = this.cam.position.clone(), q = this.cam.quaternion.clone(), v = [this.cutter.visible, this.hammer.visible, this.pull.visible]; this.cutter.visible = this.hammer.visible = this.pull.visible = false;
      const d = 3.15 * (0.6 + 0.42 * this.spec.size) * Math.max(1, (w / h) / (this.w / this.h)); this.cam.position.set(0, -d * 0.3, d); this.cam.lookAt(0, -0.02, 0); this.r.render(this.scene, this.cam);
      const c = document.createElement('canvas'); c.width = w; c.height = h; const pr = this.r.getPixelRatio(), W = this.w * pr, H = this.h * pr; let sw = W, sh = W * h / w; if (sh > H) { sh = H; sw = H * w / h; }
      c.getContext('2d').drawImage(this.canvas, (W - sw) / 2, (H - sh) / 2, sw, sh, 0, 0, w, h);
      this.cam.position.copy(cp); this.cam.quaternion.copy(q);[this.cutter.visible, this.hammer.visible, this.pull.visible] = v; return c;
    }
  }

  // 図鑑の棚用：蹄鉄1つの画像
  let thumb = null;
  Shoe3D.thumb = function (s, size, ang) {
    if (!thumb) {
      const cv = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
      const sc = new THREE.Scene(); sc.environment = makeEnv(r); const l = new THREE.DirectionalLight(0xffe0b8, 1.6); l.position.set(-2, -1.5, 3); sc.add(l); const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); cam.up.set(0, 1, 0); cam.position.set(0, -1.5, 3.9); cam.lookAt(0, 0, 0); thumb = { cv, r, sc, cam };
    }
    const { cv, r, sc, cam } = thumb; r.setSize(size, size, false);
    const full = Object.assign({ th: [], asym: 0, pack: 0.6, warp: 0 }, s), tri = full.sp === 'cerberus', b = tri ? buildTri(full, 0.78) : buildShoe(full, genericOut(Object.assign({}, full, { size: 0.88 + 0.12 * (full.size || 1) }))), mat = shoeMaterial(full, size < 200), g = new THREE.Group();
    g.add(new THREE.Mesh(b.g, mat)); if (tri) b.bars.forEach(q => g.add(barMesh(q, mat)));
    full.th.forEach(t => { const p = tri ? b.near(t) : b.at(t / HEEL, 0.66), m = holeMesh(); m.position.set(p[0], p[1], THK * 0.47); m.rotation.z = -t; g.add(m); });
    g.rotation.z = Math.PI + (ang || 0); sc.add(g); r.render(sc, cam);
    const out = document.createElement('canvas'); out.width = out.height = size; out.getContext('2d').drawImage(cv, 0, 0);
    sc.remove(g); b.g.dispose();[mat.map, mat.roughnessMap, mat.normalMap, mat.emissiveMap].forEach(t => t && t.dispose()); mat.dispose(); return out;
  };
  Shoe3D.GROUND = GROUND; Shoe3D.THK = THK;
  HM.Shoe3D = Shoe3D;
})(window.HM);
