/* =========================================================
 *  プラットフォーム層（CrazyGames SDK v3 / 言語 / 保存）
 *  - CrazyGames 上では SDK を使う。それ以外（GitHub Pages・ローカル）では
 *    SDK が読めなくても、何もせずにそのまま動く。
 *  - 言語を決めてから（英語 / 日本語）、ゲーム本体のスクリプトを順に読み込む。
 * ========================================================= */
(function () {
  const VERSION = '4';
  const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
  const GAME_SCRIPTS = [
    'js/util.js', 'data/shoes.js', 'js/species.js', 'js/hoof.js', 'js/clean.js', 'js/render.js',
    'js/audio.js', 'js/fx.js', 'vendor/three.iife.min.js', 'js/shoe.js', 'js/shoe3d.js', 'js/shoestage.js', 'js/game.js',
  ];
  const SAVE_KEYS = ['hoofmaster.v1', 'hoofmaster.vol', 'hoofmaster.mute'];
  const params = new URLSearchParams(location.search);

  let sdk = null;          // window.CrazyGames.SDK（使えるときだけ）
  let adBusy = false;

  function loadScript(src, timeoutMs) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      let done = false;
      const fin = (ok) => { if (done) return; done = true; ok ? resolve() : reject(new Error('load failed: ' + src)); };
      s.onload = () => fin(true);
      s.onerror = () => fin(false);
      if (timeoutMs) setTimeout(() => fin(false), timeoutMs);
      document.head.appendChild(s);
    });
  }
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

  /* ---------- SDK ---------- */
  async function initSdk() {
    // CrazyGames には提出しない方針。外部 SDK は明示した時だけ読む（通常は外部通信なしで起動する）
    if (location.protocol === 'file:' || !params.has('crazygames')) return;
    try {
      await loadScript(SDK_URL, 6000);
      const S = window.CrazyGames && window.CrazyGames.SDK;
      if (!S) return;
      await withTimeout(S.init(), 6000);
      if (S.environment === 'disabled') return;   // CrazyGames 以外のドメイン
      sdk = S;
    } catch (e) { sdk = null; }
  }
  const safe = (fn) => { try { return fn(); } catch (e) { return undefined; } };

  /* ---------- 言語（SDK の locale → ブラウザ → 英語） ---------- */
  function pickLang() {
    const forced = params.get('lang');
    if (forced === 'ja' || forced === 'en') return forced;
    let loc = '';
    if (sdk) loc = safe(() => { const si = sdk.user && sdk.user.systemInfo; return si && (si.locale || si.language || ''); }) || '';
    if (!loc) loc = (navigator.languages && navigator.languages[0]) || navigator.language || '';
    return /^ja/i.test(String(loc)) ? 'ja' : 'en';
  }

  /* ---------- 保存（CrazyGames では Data モジュール、他は localStorage） ---------- */
  const hasData = () => !!(sdk && sdk.data && typeof sdk.data.getItem === 'function');
  const store = {
    get(key) {
      if (hasData()) { const v = safe(() => sdk.data.getItem(key)); return v == null ? null : v; }
      try { return localStorage.getItem(key); } catch (e) { return null; }
    },
    set(key, value) {
      if (hasData()) { safe(() => sdk.data.setItem(key, value)); return; }
      try { localStorage.setItem(key, value); } catch (e) {}
    },
  };
  function migrateLocalSaves() {
    if (!hasData()) return;
    SAVE_KEYS.forEach((k) => {
      const cur = safe(() => sdk.data.getItem(k));
      if (cur != null) return;
      let local = null;
      try { local = localStorage.getItem(k); } catch (e) {}
      if (local != null) safe(() => sdk.data.setItem(k, local));
    });
  }

  /* ---------- 文字（HTML の data-en を英語に差し替え） ---------- */
  function applyHtmlLang(lang) {
    document.documentElement.lang = lang;
    if (lang !== 'en') return;
    document.querySelectorAll('[data-en]').forEach((el) => { el.innerHTML = el.getAttribute('data-en'); });
    document.querySelectorAll('[data-en-label]').forEach((el) => { el.setAttribute('aria-label', el.getAttribute('data-en-label')); });
    document.title = 'Hoof Master';
  }

  /* ---------- 公開 API ---------- */
  window.LANG = 'en';
  window.L = (ja, en) => (window.LANG === 'ja' ? ja : en);

  let playing = false;
  const muteListeners = [];
  window.Platform = {
    store,
    get onCrazyGames() { return !!sdk; },
    /** 遊んでいる最中か（SDK の gameplayStart / Stop） */
    gameplay(on) {
      if (on === playing) return;
      playing = on;
      if (sdk) safe(() => (on ? sdk.game.gameplayStart() : sdk.game.gameplayStop()));
    },
    happytime() { if (sdk) safe(() => sdk.game.happytime()); },
    /** CrazyGames の「音をミュート」設定 */
    get sdkMuted() { return !!(sdk && safe(() => sdk.game.settings && sdk.game.settings.muteAudio)); },
    onMuteSetting(fn) { muteListeners.push(fn); },
    /**
     * 区切りの良いところ（ゲームオーバー後）の広告。
     * 広告が無い・ブロック・クールダウン中でも必ず done() を呼ぶ。
     * hooks.pause(true/false) で音とゲームを止める。
     */
    midgameAd(done, hooks) {
      if (!sdk || adBusy || !sdk.ad) { done(); return; }
      adBusy = true;
      let finished = false;
      const end = () => {
        if (finished) return; finished = true; adBusy = false;
        if (hooks && hooks.pause) hooks.pause(false);
        done();
      };
      const guard = setTimeout(end, 45000); // 万一コールバックが来なくても止まらないように
      try {
        sdk.ad.requestAd('midgame', {
          adStarted: () => { if (hooks && hooks.pause) hooks.pause(true); },
          adFinished: () => { clearTimeout(guard); end(); },
          adError: () => { clearTimeout(guard); end(); },
        });
      } catch (e) { clearTimeout(guard); end(); }
    },
  };

  /* ---------- 起動 ---------- */
  async function boot() {
    await initSdk();
    if (sdk) {
      safe(() => sdk.game.loadingStart());
      migrateLocalSaves();
      safe(() => sdk.game.addSettingsChangeListener((s) => muteListeners.forEach((fn) => fn(!!(s && s.muteAudio)))));
    }
    window.LANG = pickLang();
    applyHtmlLang(window.LANG);
    // async=false で順番どおりに実行される。ダウンロードは並行
    await Promise.all(GAME_SCRIPTS.map((src) => loadScript(src + '?v=' + VERSION).catch((e) => console.error(e))));
    if (sdk) safe(() => sdk.game.loadingStop());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
