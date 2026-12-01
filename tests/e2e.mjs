/* 実ブラウザ操作による通し確認（node 18+ と playwright-core、Chrome が必要）
   使い方: PW=<playwright-core のある node_modules> node tests/e2e.mjs [full|special|perf]
   蹄鉄外し（成功・すべり・欠け・残り釘）→ 汚れ落とし → 削蹄 → 整形 → 結果 → 再起動してセーブ復元 を操作し、evidence/ に画像を残す */
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(path.join(process.env.PW || process.cwd(), 'x.js'));
const { chromium } = require('playwright-core');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), EV = path.join(ROOT, 'evidence'), PORT = 8231;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); try { const d = fs.readFileSync(p); r.setHeader('content-type', T[path.extname(p)] || ''); r.end(d); } catch { r.statusCode = 404; r.end(); } }).listen(PORT);
const br = await chromium.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '  ok  ' : '  NG  ') + m); };
const only = process.argv[2];

async function open(name, w, h, q, touch, ctx) {
  const c = ctx || await br.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: touch ? 2 : 1 });
  const p = await c.newPage(); p.errs = []; p.ext = []; p.W = w; p.H = h;
  p.on('pageerror', e => p.errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /THREE|WebGL/.test(m.text()))) p.errs.push(m.text()); });
  p.on('request', r => { if (!r.url().startsWith('http://localhost:' + PORT) && !/^(data|blob):/.test(r.url())) p.ext.push(r.url()); });
  await p.goto(`http://localhost:${PORT}/?${q}`); await p.waitForFunction(() => window.HM && HM.ready, null, { timeout: 30000 });
  const cdp = touch ? await c.newCDPSession(p) : null, pt = (x, y) => [{ x, y, id: 1 }];
  p.down = (x, y) => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x, y) }) : p.mouse.move(x, y).then(() => p.mouse.down());
  p.mv = (x, y) => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x, y) }) : p.mouse.move(x, y);
  p.up = () => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : p.mouse.up();
  p.touch = touch; p.shot = (n) => p.screenshot({ path: path.join(EV, n + '.jpg'), type: 'jpeg', quality: 80, scale: 'css' });
  return p;
}
const st = (p) => p.evaluate(() => {
  const l = HM.ShoeStage.logic, d = HM.ShoeStage.d3, on = HM.ShoeStage.on; let t = null;
  if (on && l.phase === 'clinch' && d.view === 'clinch') t = d.project(d.cl[l.idx].p);
  if (on && l.phase === 'nails') t = d.project(d.nails[l.left[l.nail]].position);
  return { on, ph: HM.state.phase, lp: l && l.phase, idx: l && l.idx, t, want: l && l.want, used: l && l.used, F: l && l.F, b: l && l.band(), chips: l && l.chips, score: l && l.score };
});
const sleep = (p, ms) => p.waitForTimeout(ms);
const tap = (p, sel) => p.touch ? p.tap(sel) : p.click(sel);

// 蹄鉄外しを実際の入力で最後まで。mode: good=丁寧 / rough=強引 / slip=一度外す
async function removeShoe(p, mode, ev) {
  ok(await p.evaluate(() => HM.ShoeStage.on && HM.ShoeStage.d3.root.children.length >= 5), '蹄と蹄鉄の3Dがある');
  const t0 = Date.now(), shot = {};
  const S = async (k) => { if (ev && !shot[k]) { shot[k] = 1; await p.shot(ev + k); } };
  while (Date.now() - t0 < 90000) {
    const s = await st(p); if (!s.on) break;
    if (s.lp === 'clinch') {
      if (!s.t) { await sleep(p, 60); continue; }
      if (s.idx >= 1) await S('1_clinch');
      if (mode === 'slip' && !shot.slip) { shot.slip = 1; await p.down(p.W * 0.9, p.H * 0.9); await p.up(); continue; }
      await p.evaluate((m) => new Promise(r => { const t = performance.now(), f = () => HM.ShoeStage.logic.swing > (m === 'rough' ? 0.2 : 0.9) || performance.now() - t > 1500 ? r() : requestAnimationFrame(f); f(); }), mode);
      const c = (await st(p)).t; if (!c) continue;
      const y = c.y + (p.touch ? 26 : 0);
      await p.down(c.x, y); await p.mv(c.x, y - 12); await p.mv(c.x, y - 30); await p.up(); await sleep(p, 90);
    } else if (s.lp === 'pull' || s.lp === 'peel') {
      const sg = s.want === 0 ? 1 : -1, peel = s.lp === 'peel', x0 = p.W * (s.want === 0 ? 0.38 : 0.62), y0 = p.H * 0.42, D = Math.min(p.W, p.H) * 0.42;
      await sleep(p, 500); await p.down(x0, y0); let f = 0;
      for (let k = 0; k < 120; k++) {
        const q = await st(p); if (!q.on || q.lp !== s.lp || q.used) break;
        const goal = mode === 'rough' ? 1.15 : (q.b[0] + q.b[1]) / 2; f += Math.max(-0.1, Math.min(mode === 'rough' ? 0.5 : 0.07, goal - f));
        const a = peel ? 0 : 0.26 * sg; await p.mv(x0 + (a + (mode === 'rough' ? 0.5 : 0)) * f * D, y0 + 0.966 * f * D); await sleep(p, 25);
        if (q.F > 0.3) await S(peel ? '3_peel' : '2_pull');
      }
      await p.up(); await sleep(p, 130);
    } else if (s.lp === 'pop') { await sleep(p, 60); await S('4_pop'); await sleep(p, 320); await S('5_fly'); await sleep(p, 200); }
    else if (s.lp === 'nails') {
      await sleep(p, 500); const c = (await st(p)).t; if (!c) continue;
      await S('6_nail'); const m = Math.min(p.W, p.H) * 0.2;
      await p.down(c.x, c.y); for (let k = 1; k <= 6; k++) { await p.mv(c.x, c.y - m * k / 6); await sleep(p, 20); } await p.up(); await sleep(p, 120);
    } else { await sleep(p, 400); await S('7_reveal'); await sleep(p, 100); }
  }
  return { sec: (Date.now() - t0) / 1000, ...(await st(p)) };
}
// 道具のドラッグ（実際の入力）。グリッド座標の線を画面座標へ
async function strokes(p, tool, lines) {
  await tap(p, '#tool-' + tool); await sleep(p, 40);
  for (const l of lines) {
    const pts = await p.evaluate((a) => a.map(q => HM.G.toScreen(q[0], q[1])), l), o = p.touch ? 30 : 0;
    await p.down(pts[0].x, pts[0].y + o); for (let k = 1; k < pts.length; k++) await p.mv(pts[k].x, pts[k].y + o); await p.up();
  }
}
const rows = (p, reg, step) => p.evaluate(([reg, step]) => {
  const h = HM.state.hoof, R = HM.R, out = [], b = h.bbox;
  for (let y = b.y0; y <= b.y1; y += step) {
    let a = null;
    for (let x = b.x0; x <= b.x1 + 1; x += 2) {
      const i = Math.round(y) * h.W + Math.round(x), r = h.reg[i], inn = h.cov[i] > 0.3 && (reg === 'all' ? r !== R.BULB : r === R.SOLE || r === R.BAR || r === R.WL);
      if (inn && a == null) a = x;
      if (!inn && a != null) { const m = reg === 'all' ? 4 : 17; if (x - a > m * 2 + 6) { const n = Math.ceil((x - a) / 14), l = []; for (let k = 0; k <= n; k++) l.push([a + m + (x - a - 2 * m) * k / n, y]); out.push(l); } a = null; }
    }
  }
  return out;
}, [reg, step]);
const ring = (p, k, n, m = 2.45) => p.evaluate(([k, n, m]) => { const h = HM.state.hoof, o = h.shoeOut || HM.shoeOutline(h), l = []; for (let i = 0; i <= n; i++) { const th = -m + 2 * m * i / n, r = o.r(th) * k; l.push([o.cx + Math.sin(th) * r, o.cy + Math.cos(th) * r]); } return l; }, [k, n, m]);
const errsOf = async (p) => p.errs.filter(e => !/AudioContext/.test(e)).concat(await p.evaluate(() => HM.errors || []));

async function full(tag, w, h, lang, touch) {
  console.log(`== 通し ${tag} ${w}x${h} ${lang} ${touch ? 'タッチ' : 'マウス'}`);
  const p = await open(tag, w, h, 'lang=' + lang, touch); await sleep(p, 500); await p.shot(tag + '_0_title');
  ok(await p.evaluate(() => !document.getElementById('btnCare')), 'ピック/ブラシ単体モードのボタンが無い');
  const over = await p.evaluate(() => [...document.querySelectorAll('#title button, #title .chk')].filter(b => { const r = b.getBoundingClientRect(); return r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.top < 0; }).length);
  ok(over === 0, 'タイトルの操作部品が画面内');
  const small = await p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 10.5).length);
  ok(small === 0, '小さすぎる文字が無い（' + small + '）');
  await tap(p, '#btnStart'); await sleep(p, 500); await p.shot(tag + '_0_inspect');
  ok(await p.evaluate(() => !!HM.state.shoe && HM.state.shoe.tutorial), '最初の1頭は必ず蹄鉄あり（易しい）');
  ok(await p.evaluate(() => document.getElementById('inspGo').getBoundingClientRect().bottom <= innerHeight), '検分の開始ボタンが画面内');
  await p.evaluate(() => { HM.audio.log = []; const o = HM.audio.play; HM.audio.play = (n, a) => { HM.audio.log.push(n); o(n, a); }; });
  await tap(p, '#inspGo'); const r = await removeShoe(p, 'good', tag + '_');
  ok(!r.on && r.ph === 'work', `蹄鉄が外れて作業へ（${r.sec.toFixed(1)}秒・${r.score}点・欠け${r.chips}）`);
  ok(r.chips === 0, '最初の1本は欠けずに成功');
  const snd = await p.evaluate(() => [...new Set(HM.audio.log)]);
  ok(['kan', 'ki', 'giri', 'peri', 'goto', 'chin', 'za', 'karan'].every(k => snd.includes(k)), '音のレイヤーが全て鳴る ' + snd.join(','));
  ok(await p.evaluate(() => HM.state.save.shoes.length === 1), '棚に1本保存'); await sleep(p, 900); await p.shot(tag + '_8_after');
  const tb = await p.evaluate(() => [...document.querySelectorAll('#toolbar .tool:not(.hidden)')].filter(b => { const r = b.getBoundingClientRect(); return r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.left < -1 || r.top < -1 || b.scrollWidth > b.clientWidth + 2; }).length);
  ok(tb === 0, '道具ボタンが画面内に収まる');
  await strokes(p, 'pick', await rows(p, 'all', 13)); await strokes(p, 'pick', await rows(p, 'all', 9)); await strokes(p, 'brush', await rows(p, 'all', 18)); await sleep(p, 600);
  const s1 = await p.evaluate(() => HM.state.hoof.stats()); ok(s1.clean > 0.7, '汚れ落とし ' + s1.clean.toFixed(2)); await p.shot(tag + '_9_clean');
  const sr = await rows(p, 'sole', 14); await strokes(p, 'knife', sr); await strokes(p, 'knife', sr); await sleep(p, 600);
  const s2 = await p.evaluate(() => HM.state.hoof.stats()); ok(s2.sole > 0.3, '削蹄（ソール） ' + s2.sole.toFixed(2)); await p.shot(tag + '_10_trim');
  await tap(p, '#tool-nipper');
  for (const q of await ring(p, 0.97, 26)) {
    const c = await p.evaluate(a => HM.G.toScreen(a[0], a[1]), q); await p.down(c.x, c.y + (touch ? 30 : 0));
    await p.evaluate(() => new Promise(r => { const t = performance.now(), f = () => (HM.state.nip && HM.state.nip.charge > 0.74) || performance.now() - t > 1500 ? r() : requestAnimationFrame(f); f(); })); await p.up();
  }
  await sleep(p, 600); const s3 = await p.evaluate(() => HM.state.hoof.stats()); ok(s3.wallTask > 0.3, '整形（蹄壁） ' + s3.wallTask.toFixed(2));
  const rr = await ring(p, 0.98, 60, 2.0), back = rr.slice().reverse(); await strokes(p, 'rasp', [rr, back, rr, back]);
  await strokes(p, 'oil', [await ring(p, 0.96, 60), (await ring(p, 0.92, 60)).reverse()]); await sleep(p, 700); await p.shot(tag + '_11_finish');
  await tap(p, '#finishBtn'); await sleep(p, 900); if (await p.evaluate(() => HM.state.screen === 'confirm')) { await tap(p, '#cfYes'); await sleep(p, 900); }
  ok(await p.evaluate(() => HM.state.screen === 'hoofDone'), '1蹄の結果 ' + await p.evaluate(() => HM.state.results[0] && HM.state.results[0].score + '点')); await p.shot(tag + '_12_result');
  ok(await p.evaluate(() => { const r = document.getElementById('hdNext').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.width > 0; }), '結果の次へボタンが画面内');
  for (let k = 1; k < 4; k++) {
    await tap(p, '#hdNext'); await sleep(p, 300); await tap(p, '#inspGo');
    if (k === 1) { const r2 = await removeShoe(p, 'good'); ok(!r2.on, `2本目の蹄鉄（${r2.sec.toFixed(1)}秒・${r2.score}点）`); }
    await p.waitForFunction(() => HM.state.phase === 'work', null, { timeout: 8000 }); await sleep(p, 200); await p.evaluate(() => HM.G.finishHoof(false)); await sleep(p, 900);
  }
  await tap(p, '#hdNext'); await sleep(p, 500); ok(await p.evaluate(() => HM.state.screen === 'result'), '1頭の結果画面'); await p.shot(tag + '_13_horse');
  const sv = await p.evaluate(() => JSON.parse(localStorage.getItem('hoofmaster.v1'))), e1 = await errsOf(p); await p.close();
  const p2 = await open(tag, w, h, 'lang=' + lang, touch, p.context()), sv2 = await p2.evaluate(() => JSON.parse(JSON.stringify(HM.state.save)));
  ok(sv2.coins === sv.coins && sv2.shoes.length === 2 && sv2.horses === 1, `再起動でセーブ復元（コイン${sv2.coins}・蹄鉄${sv2.shoes.length}本）`);
  await tap(p2, '#btnShelf'); await sleep(p2, 900); await p2.evaluate(() => document.querySelector('.shoe').click()); await sleep(p2, 500);
  ok(await p2.evaluate(() => document.querySelectorAll('.shoe canvas').length === 2), '棚に画像つきで並ぶ'); await p2.shot(tag + '_14_shelf');
  const e = [...e1, ...await errsOf(p2)]; ok(e.length === 0, 'エラーなし ' + e.slice(0, 2)); ok(p.ext.length === 0, '外部通信なし ' + p.ext.slice(0, 2)); await p2.context().close();
}
async function special() {
  await Promise.resolve(); console.log('== 失敗・欠け・裸足・種族・設定・旧セーブ');
  let p = await open('x', 844, 390, 'lang=ja');
  const prep = async (sp, seed) => { await p.evaluate(([sp, seed]) => { HM.state.save.shoes = [{ type: '旧', seed: 0 }]; HM.G.startHorse({ species: sp, seed }); }, [sp, seed]); await p.waitForFunction(() => HM.state.screen === 'inspect' && document.getElementById('loading').classList.contains('hidden')); };
  const seed = await p.evaluate(() => { for (let s = 1; s < 200; s++) { const x = HM.makeShoes(HM.makeHorse(s, 'thoroughbred'), false); if (x[0] && x[0].brittle > 0.7) return s; } });
  await prep('thoroughbred', seed); await tap(p, '#inspGo'); const a = await removeShoe(p, 'rough', 'rough_');
  ok(!a.on && a.chips > 0, `強引に引くと欠ける（欠け${a.chips}・${a.score}点・${a.sec.toFixed(1)}秒）`); await sleep(p, 800); await p.shot('rough_8_after');
  await prep('thoroughbred', seed); await tap(p, '#inspGo'); const b = await removeShoe(p, 'slip');
  ok(!b.on && b.score > a.score, `丁寧な方が高得点（${b.score} > ${a.score}、${b.sec.toFixed(1)}秒）、外した位置は「すべった」で進行`);
  const bare = await p.evaluate(() => { for (let s = 1; s < 300; s++) if (!HM.makeShoes(HM.makeHorse(s, 'pony'), false)[0]) return s; });
  await prep('pony', bare); await sleep(p, 200); await p.shot('bare_inspect'); await tap(p, '#inspGo'); await sleep(p, 1500);
  ok(await p.evaluate(() => HM.state.phase === 'work' && !HM.state.shoe), '裸足は蹄鉄外しを飛ばす'); await p.shot('bare_work');
  for (const [sp, t] of [['unicorn', 'gold'], ['dragon', 'lava'], ['cerberus', 'ice'], ['draft', null], ['donkey', null], ['golem', 0], ['slime', 0]]) {
    const sd = await p.evaluate((sp) => { for (let s = 1; s < 99; s++) if (HM.makeShoes(HM.makeHorse(s, sp), false)[0]) return s; return 3; }, sp);
    await prep(sp, sd); await tap(p, '#inspGo');
    if (t === 0) { await sleep(p, 1500); ok(await p.evaluate(() => HM.state.phase === 'work'), sp + '：裸足'); continue; }
    const r = await removeShoe(p, 'good', 'sp_' + sp + '_'), ty = await p.evaluate(() => HM.state.shoe.type);
    ok(!r.on && (!t || ty === t), `${sp}：${ty} 外れた（${r.sec.toFixed(1)}秒・${r.score}点・欠け${r.chips}）`);
  }
  ok(await p.evaluate(() => {
    const run = () => { const s = HM.makeShoe(HM.makeHorse(77, 'draft').hooves[0], 'iron', false), l = new HM.ShoeLogic(s), log = []; for (let k = 0; k < 20000 && l.phase !== 'pop'; k++) { if (l.phase === 'clinch' && k % 73 === 0) l.hit((k % 5) / 5, (k % 3) / 3); l.step(1 / 120, { active: k % 260 > 40, side: l.want, force: 0.6 + (k % 7) * 0.05, align: 0.9 }); log.push(...l.take().map(e => JSON.stringify(e))); } return l.phase + l.score + log.join(); };
    const x = run(); return x === run() && x.startsWith('pop');
  }), '同じ seed と操作なら同じ結果');
  ok(await p.evaluate(() => { const f = (s) => JSON.stringify(HM.makeShoes(HM.makeHorse(s, 'draft'), false)); return f(5) === f(5) && f(5) !== f(6); }), '馬ごとに蹄鉄が違い、seed で再現する');
  const e = await errsOf(p); ok(e.length === 0, 'エラーなし ' + e.slice(0, 2));
  const mem = []; for (let k = 0; k < 6; k++) { await prep('draft', 14); mem.push(await p.evaluate(() => { const m = HM.ShoeStage.d3.r.info.memory; return m.geometries + m.textures; })); }
  ok(Math.max(...mem.slice(1)) - mem[1] <= 2, 'GPU 資源が増え続けない ' + mem.join(' '));
  const mix = await p.evaluate(async () => { const A = HM.audio, sr = A.ctx.sampleRate, o = new OfflineAudioContext(2, sr * 1.5, sr), w = o.createWaveShaper(); w.curve = A.clipCurve(); w.connect(o.destination); [['peri', 1, 1, 0], ['goto', 1, 0.95, 0], ['giri', 0.6, 1.25, 0], ['za', 0.9, 0.85, 0.07], ['kan', 0.4, 0.62, 0.02], ['karan', 1, 1, 0.1]].forEach(([n, v, r, d]) => { const s = o.createBufferSource(), g = o.createGain(); s.buffer = A.buf[n]; s.playbackRate.value = r; g.gain.value = v; s.connect(g); g.connect(w); s.start(0.05 + d); }); const b = await o.startRendering(); let m = 0; for (let k = 0; k < 2; k++) for (const v of b.getChannelData(k)) m = Math.max(m, Math.abs(v)); return m; });
  ok(mix < 1, '外れる瞬間の音が重なっても割れない（ピーク ' + mix.toFixed(2) + '）');
  ok(await p.evaluate(() => { const h = HM.makeHorse(11, 'cerberus').hooves[0], H = new HM.Hoof(h, {}), s = HM.makeShoe(h, 'ice'); return s.th.every(t => { const q = HM.shoePoint(H, t, HM.shoeNailK(H)); return H.cov0[Math.round(q.y) * H.W + Math.round(q.x)] > 0.5 && [HM.R.WALL, HM.R.WL].includes(H.reg[Math.round(q.y) * H.W + Math.round(q.x)]); }); }), 'ケルベロスの釘穴が指の蹄壁にある');
  const ms = await p.evaluate(() => { const f = HM.makeHorse(14, 'draft').hooves[0], a = performance.now(), h = new HM.Hoof(f, {}), b = performance.now(), s = HM.makeShoe(f, 'iron'); HM.ShoeStage.prepare(h, s, '#664422'); return [b - a, performance.now() - b].map(Math.round); });
  console.log('      生成時間 蹄モデル/3D(ms): ' + ms);
  await prep('unicorn', 3); await tap(p, '#inspGo'); await sleep(p, 1500); await tap(p, '#btnMenu');
  const t1 = await p.evaluate(() => HM.ShoeStage.logic.t); await sleep(p, 400); const t2 = await p.evaluate(() => HM.ShoeStage.logic.t);
  ok(t1 === t2, '一時停止中は止まる'); await p.shot('pause'); await tap(p, '#pResume'); await sleep(p, 200); await tap(p, '#btnMenu'); await tap(p, '#pQuit'); await sleep(p, 300);
  ok(await p.evaluate(() => !HM.ShoeStage.on && HM.state.screen === 'title'), '途中でタイトルへ戻れる'); await p.context().close();

  p = await open('c', 390, 844, 'lang=en'); await p.click('label:has(#calm-t)'); ok(await p.evaluate(() => HM.state.save.calm), '演出軽減を保存');
  await p.click('#btnStart'); await p.click('#inspGo'); const c = await removeShoe(p, 'good', 'calm_'); ok(!c.on, '演出軽減でも外せる'); ok((await errsOf(p)).length === 0, 'エラーなし'); await p.context().close();

  const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { if (!localStorage.getItem('hoofmaster.v1')) localStorage.setItem('hoofmaster.v1', JSON.stringify({ coins: 321, up: { knife: 2 }, zukan: { pony: { seen: 3, best: 80 } }, titles: ['装蹄師'], horses: 7, careDone: 9 })); });
  p = await open('o', 390, 844, 'lang=ja&care=1', false, ctx);
  ok(await p.evaluate(() => HM.state.save.coins === 321 && HM.state.save.up.knife === 2 && HM.state.save.horses === 7 && HM.state.screen === 'title'), '旧セーブを壊さず読み込み、?care=1 は無視');
  await p.click('#btnStart'); await sleep(p, 300); ok(await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('hoofmaster.v1')); return s.careDone === 9 && s.coins === 321; }), '廃止項目は消さずに残る'); await ctx.close();

  p = await open('n', 390, 844, 'lang=ja&nogl=1'); await p.click('#btnStart'); await p.click('#inspGo'); await sleep(p, 1600); ok(await p.evaluate(() => HM.state.phase === 'work'), 'WebGL なしでも遊べる（蹄鉄外しは省略）'); await p.context().close();
  const fc = await br.newContext({ viewport: { width: 844, height: 390 } }), fp = await fc.newPage();
  await fp.goto('file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'))); await fp.waitForFunction(() => window.HM && HM.ready && HM.Shoe3D, null, { timeout: 20000 }); ok(true, 'file:// で起動'); await fc.close();
}
async function perf() {
  console.log('== 速度（CPU 4倍低速・スマホ解像度 DPR2）');
  for (const [w, h] of [[390, 844], [844, 390]]) {
    const p = await open('f', w, h, 'lang=ja', true), c = await p.context().newCDPSession(p);
    await p.tap('#btnStart'); await p.tap('#inspGo'); await sleep(p, 1500); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const m = () => p.evaluate(() => new Promise(r => { let n = 0, mx = 0; const t0 = performance.now(); let l = t0; const f = (t) => { n++; mx = Math.max(mx, t - l); l = t; if (t - t0 > 3000) r({ fps: n / (t - t0) * 1000, mx, q: HM.state.quality }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
    const a = await m(); await p.evaluate(() => { const l = HM.ShoeStage.logic; l.idx = l.s.nails; l.phase = 'peel'; l.lift = [1, 1]; l.q.fill(0.2); }); await sleep(p, 600);
    await p.evaluate(() => HM.ShoeStage.logic.pop()); const b = await m();
    await p.setViewportSize({ width: h, height: w }); await sleep(p, 400); ok(await p.evaluate(() => Math.abs(HM.ShoeStage.d3.w - innerWidth) < 2 && Math.abs(HM.ShoeStage.d3.cam.aspect - innerWidth / innerHeight) < 0.02), '途中で端末を回転しても画面が合う');
    ok(b.q === 0, '十分速い端末では画質を下げない（段階 ' + b.q + '）');
    ok(a.fps >= 30 && b.fps >= 30, `${w}x${h} クリンチ ${a.fps.toFixed(0)}fps / 外れる瞬間 ${b.fps.toFixed(0)}fps（最長 ${b.mx.toFixed(0)}ms・品質段階 ${b.q}）`); await p.context().close();
  }
}
try {
  if (!only || only === 'full') { await full('portrait', 390, 844, 'ja', true); await full('landscape', 844, 390, 'en', true); await full('pc', 1280, 720, 'ja', false); }
  if (!only || only === 'special') await special();
  if (!only || only === 'perf') await perf();
} catch (e) { fail++; console.log('  NG  中断: ' + e.stack); }
console.log(`\n合格 ${pass} / 不合格 ${fail}`); await br.close(); srv.close(); process.exit(fail ? 1 : 0);
