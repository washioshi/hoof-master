/* =========================================================
 *  プラットフォーム層（言語 / 保存 / スクリプトの読み込み）
 *  言語を決めてから（英語 / 日本語）、ゲーム本体のスクリプトを順に読み込む。外部とは通信しない。
 * ========================================================= */
(function () {
  const VERSION = '5';
  const GAME_SCRIPTS = [
    'js/util.js', 'data/shoes.js', 'js/species.js', 'js/hoof.js', 'js/clean.js', 'js/render.js',
    'js/audio.js', 'js/fx.js', 'vendor/three.iife.min.js', 'js/shoe.js', 'js/shoe3d.js', 'js/shoestage.js', 'js/game.js',
  ];

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.async = false; // ダウンロードは並行、実行は順番どおり
      s.onload = resolve; s.onerror = () => reject(new Error('load failed: ' + src));
      document.head.appendChild(s);
    });
  }
  function pickLang() {
    const forced = new URLSearchParams(location.search).get('lang');
    if (forced === 'ja' || forced === 'en') return forced;
    return /^ja/i.test((navigator.languages && navigator.languages[0]) || navigator.language || '') ? 'ja' : 'en';
  }
  // 文字（HTML の data-en を英語に差し替え）
  function applyHtmlLang(lang) {
    document.documentElement.lang = lang;
    if (lang !== 'en') return;
    document.querySelectorAll('[data-en]').forEach((el) => { el.innerHTML = el.getAttribute('data-en'); });
    document.querySelectorAll('[data-en-label]').forEach((el) => { el.setAttribute('aria-label', el.getAttribute('data-en-label')); });
    document.title = 'Hoof Master';
  }

  window.LANG = 'en';
  window.L = (ja, en) => (window.LANG === 'ja' ? ja : en);
  window.Platform = {
    store: {
      get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
      set(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* 使えない環境 */ } },
    },
  };

  function boot() {
    window.LANG = pickLang();
    applyHtmlLang(window.LANG);
    GAME_SCRIPTS.forEach((src) => loadScript(src + '?v=' + VERSION).catch((e) => console.error(e)));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
