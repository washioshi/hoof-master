'use strict';
/* 種族定義と馬の個体生成 */
(function (HM) {
  // hard: 刃物の通りにくさ倍率 / mult: 報酬倍率 / temper: 足を引く頻度(0..1)
  const SPECIES = {
    thoroughbred: {
      id: 'thoroughbred', name: L('サラブレッド', "Thoroughbred"), rare: false, size: 0.9, width: 0.93, len: 1.03, wallT: 0.095,
      soleMargin: 0.024, hard: 0.9, mult: 1.0, temper: 0.45, dirt: 1.0, growth: 1.0, flare: 1.0, par: 50,
      colors: ['black', 'brown', 'striped'], coat: ['#5a3420', '#7a4a2a', '#2a1c14', '#8f5a32'],
      desc: L('薄く細い蹄壁、踵が低く崩れやすい。ニッパーを遅く切ると大きく欠ける。', "Thin hoof walls and low heels that crumble easily. Nip too late and big chunks break off."),
    },
    draft: {
      id: 'draft', name: L('ばんえい馬', "Draft Horse"), rare: false, size: 1.14, width: 1.06, len: 0.98, wallT: 0.135,
      soleMargin: 0.04, hard: 1.9, mult: 1.6, temper: 0.22, dirt: 1.45, growth: 1.25, flare: 1.1, par: 70,
      colors: ['black', 'brown', 'white'], coat: ['#6b4a2e', '#3b2a20', '#9a7552'],
      desc: L('巨大で硬い。ニッパーは2回噛まないと切れない。時間はかかるが高得点。', "Huge and hard. The nippers need two bites to cut. Slow, but high scoring."),
    },
    pony: {
      id: 'pony', name: L('ポニー', "Pony"), rare: false, size: 0.72, width: 0.95, len: 1.06, wallT: 0.115,
      soleMargin: 0.03, hard: 1.0, mult: 0.9, temper: 0.6, dirt: 1.1, growth: 0.9, flare: 0.9, par: 35,
      colors: ['black', 'white', 'striped'], coat: ['#c9b08a', '#4a3424', '#efe6d6'],
      desc: L('小さく縦長。素早く、細かく。', "Small and narrow. Work fast and precise."),
    },
    donkey: {
      id: 'donkey', name: L('ロバ', "Donkey"), rare: false, size: 0.7, width: 0.78, len: 1.18, wallT: 0.125,
      soleMargin: 0.032, hard: 1.15, mult: 1.0, temper: 0.95, dirt: 1.2, growth: 1.1, flare: 0.8, par: 35,
      colors: ['black', 'brown'], coat: ['#7c7268', '#5d544c'],
      desc: L('細長く立った蹄。頑固でよく足を引っ込める。', "Upright, narrow hooves. Stubborn and often pulls its leg away."),
    },
    unicorn: {
      id: 'unicorn', name: L('ユニコーン', "Unicorn"), rare: true, size: 0.92, width: 0.94, len: 1.0, wallT: 0.105,
      soleMargin: 0.03, hard: 1.0, mult: 2.4, temper: 0.35, dirt: 0.7, growth: 1.0, flare: 0.9, par: 50,
      colors: ['pearl'], coat: ['#f3eef8'], irid: 1, glow: 1,
      desc: L('真珠質の蹄。理想の深さで削った面だけが強く光る。光を頼りに精密に。', "Pearly hooves. Only surfaces trimmed to the ideal depth shine. Follow the glow."),
    },
    cerberus: {
      id: 'cerberus', name: L('ケルベロス', "Cerberus"), rare: true, monster: true, size: 1.0, width: 1, len: 1, wallT: 0.13,
      soleMargin: 0.032, hard: 1.1, mult: 2.6, temper: 0.3, dirt: 1.3, growth: 1.1, flare: 0.9, par: 60,
      colors: ['cerb'], coat: ['#26222a'], lobes: 3,
      desc: L('3つ割れの蹄。同じ指ばかり削ると、その頭が怒って足を引く。3指の高さを揃えよ。', "A three-toed hoof. Trim one toe too much and that head gets angry. Keep all three level."),
    },
    dragon: {
      id: 'dragon', name: L('ドラゴン', "Dragon"), rare: true, monster: true, size: 1.0, width: 0.98, len: 1.04, wallT: 0.125,
      soleMargin: 0.035, hard: 1.2, mult: 3.0, temper: 0.3, dirt: 0.8, growth: 1.0, flare: 0.6, par: 65,
      colors: ['dragon'], coat: ['#4a1612'], heat: 1, claws: 3,
      desc: L('熱で硬化した鱗の蹄。熱い所は刃が弾かれる。「水」で冷やしてから削れ。鉤爪はニッパーで。', "Scaly hooves hardened by heat. Hot spots repel blades: cool them with Water first. Nip the claws."),
    },
    golem: {
      id: 'golem', name: L('石の巨獣', "Stone Golem"), rare: true, monster: true, size: 1.08, width: 1.05, len: 0.98, wallT: 0.13,
      soleMargin: 0.04, hard: 6.0, mult: 2.8, temper: 0.12, dirt: 1.0, growth: 0.8, flare: 0.5, par: 60,
      colors: ['stone'], coat: ['#6d6a63'], stone: 1,
      desc: L('刃物はほぼ通らない岩の層。割れ線の上でニッパーを噛むと岩板が丸ごと剥がれる。', "Layers of rock that blades barely scratch. Bite along a crack line with the nippers to pop off a whole slab."),
    },
    slime: {
      id: 'slime', name: L('スライム馬', "Slime Horse"), rare: true, monster: true, size: 0.95, width: 1.0, len: 0.98, wallT: 0.125,
      soleMargin: 0.04, hard: 0.6, mult: 2.4, temper: 0.4, dirt: 1.0, growth: 0.9, flare: 0.8, par: 45,
      colors: ['slime'], coat: ['#56b870'], slime: 1, wobble: 1,
      desc: L('ぷるぷるの蹄。削った所がじわじわ戻る。オイルで固めた所だけ戻らない。', "Jiggly hooves that slowly grow back where you trim. Only oiled areas stay put."),
    },
  };
  HM.SPECIES = SPECIES;
  HM.SPECIES_ORDER = ['thoroughbred', 'pony', 'donkey', 'draft', 'unicorn', 'cerberus', 'dragon', 'golem', 'slime'];

  const NAME_A = window.LANG !== 'ja' ? ['Hayate', 'Amber', 'Crescent', 'Silver', 'Dawn', 'Camellia', 'Skylark', 'Breeze', 'Soma', 'Iron', 'Peach', 'Snow', 'Maple', 'Ibuki', 'Blossom', 'Blaze', 'Rin', 'Taiga', 'Pinewind', 'Midnight'] : ['ハヤテ', 'コハク', 'ミカヅキ', 'シロガネ', 'アカツキ', 'ツバキ', 'ヒバリ', 'ナギ', 'ソウマ', 'クロガネ', 'モモ', 'ユキ', 'カエデ', 'イブキ', 'サクラ', 'ホムラ', 'リン', 'タイガ', 'マツカゼ', 'ヨゾラ'];
  const NAME_B = window.LANG !== 'ja' ? ['', '', '', ' Light', ' King', ' Star', 'y', ' Star', ' Wind', ' the Great', ' Princess', ' Jr.'] : ['', '', '', 'ノヒカリ', 'オー', 'ボシ', 'マル', 'スター', 'ノカゼ', 'ダイオー', 'ヒメ', 'ジロー'];
  const MON_NAME = {
    unicorn: ['ルミナ', 'セレネ', 'オパール', 'ミルキーウェイ'],
    cerberus: ['ケルベロス三号', 'ガルム', 'オルトロスの兄'],
    dragon: ['イグニス', 'ヴァルカン', 'ホムラリュウ'],
    golem: ['イワオ', 'ガンセキ', 'モノリス'],
    slime: ['プルル', 'ゼリーノ', 'モチモチ'],
  };
  if (window.LANG !== 'ja') Object.assign(MON_NAME, {
    unicorn: ['Lumina', 'Selene', 'Opal', 'Milky Way'],
    cerberus: ['Cerberus III', 'Garm', 'Big Bro Orthrus'],
    dragon: ['Ignis', 'Vulcan', 'Blaze Drake'],
    golem: ['Boulder', 'Rocky', 'Monolith'],
    slime: ['Wobbles', 'Jellino', 'Mochi'],
  });
  const LEG = window.LANG !== 'ja' ? ['Front left', 'Front right', 'Hind left', 'Hind right'] : ['左前', '右前', '左後', '右後'];

  HM.LEGS = LEG;

  // 馬房レベルに応じた出現テーブル
  HM.pickSpecies = function (rnd, barnLv, daily) {
    if (daily) {
      const pool = ['thoroughbred', 'draft', 'donkey', 'unicorn', 'cerberus', 'dragon', 'golem', 'slime'];
      return pool[Math.floor(rnd() * pool.length)];
    }
    const r = rnd();
    if (barnLv >= 3 && r < 0.16) return rnd.pick(['cerberus', 'dragon', 'golem', 'slime']);
    if (barnLv >= 2 && r < 0.26) return 'unicorn';
    const base = barnLv >= 1 ? ['thoroughbred', 'thoroughbred', 'pony', 'donkey', 'draft'] : ['thoroughbred', 'thoroughbred', 'pony', 'donkey'];
    return rnd.pick(base);
  };

  HM.makeHorse = function (seed, speciesId, opts) {
    opts = opts || {};
    const rnd = HM.rng(seed);
    const sp = SPECIES[speciesId];
    const name = MON_NAME[speciesId] ? rnd.pick(MON_NAME[speciesId]) : rnd.pick(NAME_A) + rnd.pick(NAME_B);
    const color = rnd.pick(sp.colors);
    const hard = opts.daily ? 1.35 : 1;
    const horse = {
      seed, species: sp, name, color, coat: rnd.pick(sp.coat), daily: !!opts.daily,
      temper: HM.clamp(sp.temper * rnd.range(0.7, 1.3) * (opts.daily ? 1.2 : 1), 0, 1),
      hooves: [],
    };
    const baseGrowth = rnd.range(0.75, 1.2) * hard;
    for (let k = 0; k < 4; k++) {
      const hind = k >= 2;
      horse.hooves.push({
        seed: (seed * 31 + k * 977 + 13) >>> 0,
        sp, color, leg: LEG[k], hind,
        size: sp.size * rnd.range(0.96, 1.03),
        width: sp.width * (hind ? 0.93 : 1) * rnd.range(0.96, 1.04),
        len: sp.len * (hind ? 1.06 : 1) * rnd.range(0.97, 1.03),
        asym: rnd.range(-0.07, 0.07),
        growth: sp.growth * baseGrowth * rnd.range(0.85, 1.15),
        flare: sp.flare * rnd.range(0.5, 1.2) * hard,
        flareAng: rnd.range(-1.6, 1.6),
        unevenLen: rnd.range(-0.35, 0.35),
        cracks: Math.floor(rnd.range(0, 3.2) * hard),
        rings: rnd.range(0.2, 1.0),
        thrush: rnd() < 0.35 * hard ? rnd.range(0.4, 1) : 0,
        dirt: sp.dirt * rnd.range(0.8, 1.25) * hard,
        bars: rnd() < 0.5 ? rnd.range(0.5, 1) : rnd.range(0, 0.3),
        flake: rnd.range(0.8, 1.2) * hard,
      });
    }
    return horse;
  };
})(window.HM);
