'use strict';
/* 蹄の描画：WebGL（法線ライティング＋スペキュラ）/ Canvas2D フォールバック */
(function (HM) {
  const VS = `
attribute vec2 a_pos;
uniform vec3 u_m0; uniform vec3 u_m1; uniform vec2 u_grid;
varying vec2 v_uv;
void main(){
  v_uv = a_pos / u_grid;
  vec2 p = vec2(dot(u_m0, vec3(a_pos,1.0)), dot(u_m1, vec3(a_pos,1.0)));
  gl_Position = vec4(p, 0.0, 1.0);
}`;
  const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_t0; uniform sampler2D u_t1;
uniform vec3 u_L; uniform vec3 u_L2; uniform float u_irid; uniform float u_time; uniform float u_wobble;
uniform vec3 u_emit; uniform float u_emitMode; uniform vec2 u_tex; uniform float u_cubic; uniform float u_detail;
uniform sampler2D u_t2; uniform float u_stripe;
varying vec2 v_uv;
// B-spline バイキュービック（4タップ）：拡大時のブロック感を消す
vec4 cubicW(float v){ vec4 n = vec4(1.0,2.0,3.0,4.0) - v; vec4 s = n*n*n; float x=s.x; float y=s.y-4.0*s.x; float z=s.z-4.0*s.y+6.0*s.x; float w=6.0-x-y-z; return vec4(x,y,z,w)*(1.0/6.0); }
vec4 bicubic(sampler2D tex, vec2 uv){
  vec2 ts = 1.0 / u_tex;
  vec2 p = uv * ts - 0.5;
  vec2 f = fract(p); p -= f;
  vec4 xc = cubicW(f.x), yc = cubicW(f.y);
  vec4 c = p.xxyy + vec2(-0.5, 1.5).xyxy;
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
  vec4 o = (c + vec4(xc.yw, yc.yw) / s) * u_tex.xxyy;
  vec4 s0 = texture2D(tex, o.xz), s1 = texture2D(tex, o.yz), s2 = texture2D(tex, o.xw), s3 = texture2D(tex, o.yw);
  float sx = s.x / (s.x + s.y), sy = s.z / (s.z + s.w);
  return mix(mix(s3, s2, sx), mix(s1, s0, sx), sy);
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec2 st = v_uv;
  if (u_wobble > 0.0) st += u_wobble * vec2(sin(v_uv.y*16.0 + u_time*3.1), cos(v_uv.x*14.0 + u_time*2.7)) * 0.004;
  vec4 a = texture2D(u_t0, st);
  vec4 b = texture2D(u_t1, st);
  if (u_cubic > 0.01) { a = mix(a, bicubic(u_t0, st), u_cubic); b = mix(b, bicubic(u_t1, st), u_cubic); }
  float cov = smoothstep(0.25, 0.75, a.a);
  if (cov < 0.004) discard;
  vec3 n = vec3(b.r*2.0-1.0, b.g*2.0-1.0, 0.0);
  if (u_detail > 0.01) { // 拡大時だけ効く微細な粒状感
    vec2 q = st / u_tex * 3.1;
    float d1 = vnoise(q), d2 = vnoise(q * 2.3 + 7.0);
    n.xy += (vec2(vnoise(q + 3.0), vnoise(q - 5.0)) - 0.5) * 0.22 * u_detail * (1.0 - b.b);
    a.rgb *= 1.0 + ((d1 * 0.6 + d2 * 0.4) - 0.5) * 0.12 * u_detail;
  }
  // 道具ごとの削り跡（画面解像度で描く）
  vec4 mk = texture2D(u_t2, st);
  float mt = floor(mk.r * 3.0 + 0.5);
  float fresh = mk.b * u_stripe;
  if (fresh > 0.01 && mt > 0.5) {
    vec2 gp = st / u_tex;
    float ang = mk.g * 6.2831853;
    if (mt > 1.5 && mt < 2.5) { // ラスプ：細かい平行な斜線の目＋粉
      vec2 d1 = vec2(cos(ang + 0.785), sin(ang + 0.785));
      float ph = dot(gp, d1) * 1.55;
      float s = sin(ph);
      float teeth = smoothstep(0.1, 0.95, s);
      a.rgb = mix(a.rgb, a.rgb * (0.86 + teeth * 0.26), fresh);
      n.xy += d1 * cos(ph) * 0.24 * fresh;
      vec2 d2 = vec2(-d1.y, d1.x);
      n.xy += d2 * cos(dot(gp, d2) * 2.3) * 0.07 * fresh;
    } else if (mt < 1.5) { // ナイフ：長い削ぎ面に浅いチャター
      vec2 d1 = vec2(cos(ang), sin(ang));
      n.xy += d1 * cos(dot(gp, d1) * 0.62) * 0.08 * fresh;
    } else { // ニッパー：刃に平行な剪断筋
      vec2 d1 = vec2(-sin(ang), cos(ang));
      float ph = dot(gp, d1) * 0.85 + vnoise(gp * 0.12) * 3.0;
      n.xy += d1 * cos(ph) * 0.12 * fresh;
      a.rgb *= 1.0 + cos(ph * 0.5) * 0.04 * fresh;
    }
  }
  n.z = sqrt(max(0.04, 1.0 - dot(n.xy, n.xy)));
  n = normalize(n);
  vec3 alb = pow(a.rgb, vec3(2.2));
  float gl = b.b;
  float dif = max(dot(n, u_L), 0.0);
  float rim = max(dot(n, u_L2), 0.0);
  vec3 lamp = vec3(1.0, 0.9, 0.76);
  vec3 H = normalize(u_L + vec3(0.0, 0.0, 1.0));
  float sp = pow(max(dot(n, H), 0.0), mix(10.0, 110.0, gl)) * gl * 1.7;
  vec3 col = alb * (vec3(0.16,0.15,0.16) + lamp * dif * 1.35 + vec3(0.36,0.45,0.62) * rim * 0.45);
  col += lamp * sp;
  if (u_irid > 0.0) {
    float hue = fract(dot(n.xy, vec2(0.9, 0.6)) * 1.6 + v_uv.x * 1.3 + v_uv.y * 0.9 + u_time * 0.04);
    vec3 rb = 0.5 + 0.5 * cos(6.2831 * (hue + vec3(0.0, 0.33, 0.67)));
    col = mix(col, col * (0.55 + rb * 0.9), 0.45 * u_irid) + rb * sp * 0.8 * u_irid;
  }
  float e = b.a;
  if (e > 0.0) {
    vec3 ec = u_emit;
    if (u_emitMode > 0.5 && u_emitMode < 1.5) { // 虹色の発光
      float hue = fract(v_uv.x * 1.7 + v_uv.y * 1.1 + u_time * 0.12);
      ec = 0.6 + 0.4 * cos(6.2831 * (hue + vec3(0.0, 0.33, 0.67)));
      e *= 0.85 + 0.15 * sin(u_time * 3.0 + v_uv.y * 30.0);
    } else if (u_emitMode > 1.5 && u_emitMode < 2.5) { // 熱
      ec = mix(vec3(0.75,0.1,0.02), vec3(1.0,0.5,0.12), e * e);
      e *= 0.85 + 0.15 * sin(u_time * 2.3 + v_uv.x * 40.0);
    }
    col += ec * e * 1.1;
  }
  col = col / (1.0 + col * 0.18);
  col = pow(col, vec3(1.0/2.2));
  gl_FragColor = vec4(col * cov, cov);
}`;

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = null;
      try {
        const opt = { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: false };
        this.gl = HM.qs.get('nogl') ? null : (canvas.getContext('webgl', opt) || canvas.getContext('experimental-webgl', opt));
      } catch (e) { this.gl = null; }
      if (this.gl) this.initGL(); else this.initFallback();
      this.hoof = null;
    }

    initGL() {
      const gl = this.gl;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      this.prog = p;
      this.loc = {};
      ['u_m0', 'u_m1', 'u_grid', 'u_t0', 'u_t1', 'u_L', 'u_L2', 'u_irid', 'u_time', 'u_wobble', 'u_emit', 'u_emitMode', 'u_tex', 'u_cubic', 'u_detail', 'u_t2', 'u_stripe'].forEach(n => this.loc[n] = gl.getUniformLocation(p, n));
      this.aPos = gl.getAttribLocation(p, 'a_pos');
      this.buf = gl.createBuffer();
      const mk = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
      this.tex0 = mk(); this.tex1 = mk(); this.tex2 = mk();
      gl.bindTexture(gl.TEXTURE_2D, this.tex2); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      canvas_lost(this);
    }

    initFallback() {
      this.ctx = this.canvas.getContext('2d');
      this.off = document.createElement('canvas');
      this.offCtx = null;
    }

    setHoof(hoof) {
      this.hoof = hoof;
      const W = hoof.W, H = hoof.H;
      if (!this.tmp || this.tmp.length < W * H * 4) this.tmp = new Uint8Array(W * H * 4);
      if (this.gl) {
        const gl = this.gl;
        gl.bindTexture(gl.TEXTURE_2D, this.tex0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, hoof.t0);
        gl.bindTexture(gl.TEXTURE_2D, this.tex1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, hoof.t1);
        gl.bindTexture(gl.TEXTURE_2D, this.tex2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, hoof.t2);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, W, 0, 0, H, W, H]), gl.STATIC_DRAW);
      } else {
        this.off.width = W; this.off.height = H;
        this.offCtx = this.off.getContext('2d');
        this.img = this.offCtx.createImageData(W, H);
        this.cpuLight(0, 0, W - 1, H - 1);
      }
      hoof.dirty = null;
    }

    upload(rect) {
      const hoof = this.hoof;
      if (!rect || !hoof) return;
      const W = hoof.W;
      if (this.gl) {
        const gl = this.gl;
        const w = rect.x1 - rect.x0 + 1, h = rect.y1 - rect.y0 + 1;
        const tmp = this.tmp;
        for (const [tex, src] of [[this.tex0, hoof.t0], [this.tex1, hoof.t1], [this.tex2, hoof.t2]]) {
          let k = 0;
          for (let y = rect.y0; y <= rect.y1; y++) { const s = (y * W + rect.x0) * 4; tmp.set(src.subarray(s, s + w * 4), k); k += w * 4; }
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, rect.x0, rect.y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, tmp.subarray(0, w * h * 4));
        }
      } else this.cpuLight(rect.x0, rect.y0, rect.x1, rect.y1);
    }

    cpuLight(x0, y0, x1, y1) {
      const hoof = this.hoof, W = hoof.W, d = this.img.data, t0 = hoof.t0, t1 = hoof.t1;
      const L = norm([-0.5, -0.62, 0.62]);
      const Hh = norm([L[0], L[1], L[2] + 1]);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const o = (y * W + x) * 4;
        const a = t0[o + 3] / 255;
        if (a <= 0.01) { d[o + 3] = 0; continue; }
        const nx = t1[o] / 127.5 - 1, ny = t1[o + 1] / 127.5 - 1, nz = Math.sqrt(Math.max(0.04, 1 - nx * nx - ny * ny));
        const dif = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
        const gl = t1[o + 2] / 255;
        const sp = Math.pow(Math.max(0, nx * Hh[0] + ny * Hh[1] + nz * Hh[2]), 10 + 100 * gl) * gl * 1.7;
        const e = t1[o + 3] / 255;
        const k = 0.22 + dif * 1.1;
        d[o] = Math.min(255, t0[o] * k + 250 * sp + e * 200);
        d[o + 1] = Math.min(255, t0[o + 1] * k + 228 * sp + e * 150);
        d[o + 2] = Math.min(255, t0[o + 2] * k * 0.96 + 200 * sp + e * 120);
        d[o + 3] = a * 255;
      }
      this.offCtx.putImageData(this.img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    }

    resize(cssW, cssH, dpr) {
      this.cssW = cssW; this.cssH = cssH; this.dpr = dpr;
      this.canvas.width = Math.round(cssW * dpr); this.canvas.height = Math.round(cssH * dpr);
      this.canvas.style.width = cssW + 'px'; this.canvas.style.height = cssH + 'px';
    }

    // view: {cx, cy, scale, rot, time, sway}
    draw(view) {
      const hoof = this.hoof; if (!hoof) return;
      const W = hoof.W, H = hoof.H, sp = hoof.sp;
      if (!this.gl) {
        const c = this.ctx; const dpr = this.dpr;
        c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.canvas.width, this.canvas.height);
        if (view.hidden) return;
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.translate(view.cx, view.cy); c.rotate(view.rot); c.scale(view.scale, view.scale); c.translate(-W / 2, -H / 2);
        c.imageSmoothingEnabled = true;
        c.drawImage(this.off, 0, 0);
        return;
      }
      const gl = this.gl;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (view.hidden) return;
      gl.useProgram(this.prog);
      const cs = Math.cos(view.rot) * view.scale, sn = Math.sin(view.rot) * view.scale;
      // grid → css: px = cs*(x-W/2) - sn*(y-H/2) + cx
      const ax = 2 / this.cssW, ay = -2 / this.cssH;
      const tx = -cs * W / 2 + sn * H / 2 + view.cx, ty = -sn * W / 2 - cs * H / 2 + view.cy;
      gl.uniform3f(this.loc.u_m0, cs * ax, -sn * ax, tx * ax - 1);
      gl.uniform3f(this.loc.u_m1, sn * ay, cs * ay, ty * ay + 1);
      gl.uniform2f(this.loc.u_grid, W, H);
      gl.uniform2f(this.loc.u_tex, 1 / W, 1 / H);
      const z = view.zoom || 1;
      gl.uniform1f(this.loc.u_cubic, HM.smooth(1.1, 1.7, z));
      gl.uniform1f(this.loc.u_detail, HM.smooth(1.15, 2.0, z));
      // 光は世界固定 → ローカルへ
      const sw = view.sway || 0;
      const Lw = norm([-0.5 + sw * 0.25, -0.62 + sw * 0.08, 0.62]);
      const L2w = norm([0.65, 0.55, 0.35]);
      const rl = (v) => { const c = Math.cos(-view.rot), s = Math.sin(-view.rot); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; };
      const L = rl(Lw), L2 = rl(L2w);
      gl.uniform3f(this.loc.u_L, L[0], L[1], L[2]);
      gl.uniform3f(this.loc.u_L2, L2[0], L2[1], L2[2]);
      gl.uniform1f(this.loc.u_irid, sp.irid ? 1 : 0);
      gl.uniform1f(this.loc.u_time, view.time || 0);
      gl.uniform1f(this.loc.u_wobble, sp.wobble ? 1 : 0);
      gl.uniform1f(this.loc.u_emitMode, sp.glow ? 1 : sp.heat ? 2 : 0);
      gl.uniform3f(this.loc.u_emit, sp.slime ? 0.3 : 1, sp.slime ? 0.9 : 1, sp.slime ? 0.45 : 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex0); gl.uniform1i(this.loc.u_t0, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex1); gl.uniform1i(this.loc.u_t1, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.tex2); gl.uniform1i(this.loc.u_t2, 2);
      gl.uniform1f(this.loc.u_stripe, HM.smooth(0.7, 1.4, view.scale * this.dpr));
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.enableVertexAttribArray(this.aPos);
      gl.vertexAttribPointer(this.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // 現在の蹄を固定姿勢で 2D キャンバスに写す（Before/After 用）
    snapshot(outW, outH, time) {
      const hoof = this.hoof;
      const out = document.createElement('canvas'); out.width = outW; out.height = outH;
      const c = out.getContext('2d');
      const cw = this.cssW, ch = this.cssH, b = hoof.bbox;
      // 蹄の外接矩形（出力と同じ縦横比に広げる）
      let bw = (b.x1 - b.x0 + 1) * 1.08, bh = (b.y1 - b.y0 + 1) * 1.06;
      if (bw / bh < outW / outH) bw = bh * outW / outH; else bh = bw * outH / outW;
      const sc = Math.min(cw / bw, ch / bh);
      const bcx = (b.x0 + b.x1) / 2 - hoof.W / 2, bcy = (b.y0 + b.y1) / 2 - hoof.H / 2;
      const view = { cx: cw / 2 - bcx * sc, cy: ch / 2 - bcy * sc, scale: sc, rot: 0, time: time || 0 };
      this.draw(view);
      const dpr = this.dpr;
      const sw = bw * sc * dpr, sh = bh * sc * dpr;
      c.drawImage(this.canvas, (cw * dpr - sw) / 2, (ch * dpr - sh) / 2, sw, sh, 0, 0, outW, outH);
      return out;
    }
  }

  function norm(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
  function canvas_lost(r) {
    r.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); r.lost = true; });
    r.canvas.addEventListener('webglcontextrestored', () => { r.lost = false; r.initGL(); if (r.hoof) r.setHoof(r.hoof); });
  }
  HM.Renderer = Renderer;
})(window.HM);
