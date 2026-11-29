'use strict';
/* 種族定義と馬の個体生成 */
(function (HM) {
  // hard: 刃物の通りにくさ倍率 / mult: 報酬倍率 / temper: 足を引く頻度(0..1)
  const SPECIES = {
    thoroughbred: {
      id: 'thoroughbred', name: 'サラブレッド', rare: false, size: 0.9, width: 0.93, len: 1.03, wallT: 0.095,
      soleMargin: 0.024, hard: 0.9, mult: 1.0, temper: 0.45, dirt: 1.0, growth: 1.0, flare: 1.0, par: 50,
      colors: ['black', 'brown', 'striped'], coat: ['#5a3420', '#7a4a2a', '#2a1c14', '#8f5a32'],
      desc: '薄く細い蹄壁、踵が低く崩れやすい。ニッパーを遅く切ると大きく欠ける。',
    },
    draft: {
      id: 'draft', name: 'ばんえい馬', rare: false, size: 1.14, width: 1.06, len: 0.98, wallT: 0.135,
      soleMargin: 0.04, hard: 1.9, mult: 1.6, temper: 0.22, dirt: 1.45, growth: 1.25, flare: 1.1, par: 70,
      colors: ['black', 'brown', 'white'], coat: ['#6b4a2e', '#3b2a20', '#9a7552'],
      desc: '巨大で硬い。ニッパーは2回噛まないと切れない。時間はかかるが高得点。',
    },
    pony: {
      id: 'pony', name: 'ポニー', rare: false, size: 0.72, width: 0.95, len: 1.06, wallT: 0.115,
      soleMargin: 0.03, hard: 1.0, mult: 0.9, temper: 0.6, dirt: 1.1, growth: 0.9, flare: 0.9, par: 35,
      colors: ['black', 'white', 'striped'], coat: ['#c9b08a', '#4a3424', '#efe6d6'],
      desc: '小さく縦長。素早く、細かく。',
    },
    donkey: {
      id: 'donkey', name: 'ロバ', rare: false, size: 0.7, width: 0.78, len: 1.18, wallT: 0.125,
      soleMargin: 0.032, hard: 1.15, mult: 1.0, temper: 0.95, dirt: 1.2, growth: 1.1, flare: 0.8, par: 35,
      colors: ['black', 'brown'], coat: ['#7c7268', '#5d544c'],
      desc: '細長く立った蹄。頑固でよく足を引っ込める。',
    },
    unicorn: {
      id: 'unicorn', name: 'ユニコーン', rare: true, size: 0.92, width: 0.94, len: 1.0, wallT: 0.105,
      soleMargin: 0.03, hard: 1.0, mult: 2.4, temper: 0.35, dirt: 0.7, growth: 1.0, flare: 0.9, par: 50,
      colors: ['pearl'], coat: ['#f3eef8'], irid: 1, glow: 1,
      desc: '真珠質の蹄。理想の深さで削った面だけが強く光る。光を頼りに精密に。',
    },
    cerberus: {
      id: 'cerberus', name: 'ケルベロス', rare: true, monster: true, size: 1.0, width: 1, len: 1, wallT: 0.13,
      soleMargin: 0.032, hard: 1.1, mult: 2.6, temper: 0.3, dirt: 1.3, growth: 1.1, flare: 0.9, par: 60,
      colors: ['cerb'], coat: ['#26222a'], lobes: 3,
      desc: '3つ割れの蹄。同じ指ばかり削ると、その頭が怒って足を引く。3指の高さを揃えよ。',
    },
    dragon: {
      id: 'dragon', name: 'ドラゴン', rare: true, monster: true, size: 1.0, width: 0.98, len: 1.04, wallT: 0.125,
      soleMargin: 0.035, hard: 1.2, mult: 3.0, temper: 0.3, dirt: 0.8, growth: 1.0, flare: 0.6, par: 65,
      colors: ['dragon'], coat: ['#4a1612'], heat: 1, claws: 3,
      desc: '熱で硬化した鱗の蹄。熱い所は刃が弾かれる。「水」で冷やしてから削れ。鉤爪はニッパーで。',
    },
    golem: {
      id: 'golem', name: '石の巨獣', rare: true, monster: true, size: 1.08, width: 1.05, len: 0.98, wallT: 0.13,
      soleMargin: 0.04, hard: 6.0, mult: 2.8, temper: 0.12, dirt: 1.0, growth: 0.8, flare: 0.5, par: 60,
      colors: ['stone'], coat: ['#6d6a63'], stone: 1,
      desc: '刃物はほぼ通らない岩の層。割れ線の上でニッパーを噛むと岩板が丸ごと剥がれる。',
    },
    slime: {
      id: 'slime', name: 'スライム馬', rare: true, monster: true, size: 0.95, width: 1.0, len: 0.98, wallT: 0.125,
      soleMargin: 0.04, hard: 0.6, mult: 2.4, temper: 0.4, dirt: 1.0, growth: 0.9, flare: 0.8, par: 45,
      colors: ['slime'], coat: ['#56b870'], slime: 1, wobble: 1,
      desc: 'ぷるぷるの蹄。削った所がじわじわ戻る。オイルで固めた所だけ戻らない。',
    },
  };
  HM.SPECIES = SPECIES;
  HM.SPECIES_ORDER = ['thoroughbred', 'pony', 'donkey', 'draft', 'unicorn', 'cerberus', 'dragon', 'golem', 'slime'];

  const NAME_A = ['ハヤテ', 'コハク', 'ミカヅキ', 'シロガネ', 'アカツキ', 'ツバキ', 'ヒバリ', 'ナギ', 'ソウマ', 'クロガネ', 'モモ', 'ユキ', 'カエデ', 'イブキ', 'サクラ', 'ホムラ', 'リン', 'タイガ', 'マツカゼ', 'ヨゾラ'];
  const NAME_B = ['', '', '', 'ノヒカリ', 'オー', 'ボシ', 'マル', 'スター', 'ノカゼ', 'ダイオー', 'ヒメ', 'ジロー'];
  const MON_NAME = {
    unicorn: ['ルミナ', 'セレネ', 'オパール', 'ミルキーウェイ'],
    cerberus: ['ケルベロス三号', 'ガルム', 'オルトロスの兄'],
    dragon: ['イグニス', 'ヴァルカン', 'ホムラリュウ'],
    golem: ['イワオ', 'ガンセキ', 'モノリス'],
    slime: ['プルル', 'ゼリーノ', 'モチモチ'],
  };
  const LEG = ['左前', '右前', '左後', '右後'];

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
