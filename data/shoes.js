'use strict';
/* 蹄鉄外しの調整値。数値だけを変えれば手応えが変わる（ロジックは js/shoe.js）
   hold    外れにくさ 0..1   brittle 欠けやすさ 0..1
   nails   釘の本数 [最小,最大]  bend 釘先の曲がり  rust 錆  wear 摩耗  warp 歪み（各 [最小,最大]） */
(function (HM) {
  HM.SHOE_DATA = {
    types: {
      iron:     { name: L('鉄の蹄鉄', 'Iron shoe'),       hold: 0.40, rust: [0.15, 0.55], wear: [0.15, 0.6], warp: [0, 0.15], look: { col: [192, 190, 187], metal: 1, rough: 0.46 } },
      rusty:    { name: L('錆びた蹄鉄', 'Rusty shoe'),     hold: 0.68, rust: [0.7, 1.0],   wear: [0.3, 0.7],  warp: [0, 0.2],  look: { col: [168, 160, 152], metal: 0.95, rough: 0.55 } },
      aluminum: { name: L('アルミの蹄鉄', 'Aluminum shoe'), hold: 0.22, rust: [0, 0],       wear: [0.4, 0.9],  warp: [0.1, 0.3], look: { col: [226, 228, 231], metal: 1, rough: 0.34 } },
      warped:   { name: L('歪んだ蹄鉄', 'Warped shoe'),    hold: 0.58, rust: [0.2, 0.5],   wear: [0.4, 0.8],  warp: [0.7, 1],  look: { col: [186, 183, 179], metal: 1, rough: 0.45 } },
      worn:     { name: L('すり減った蹄鉄', 'Worn-out shoe'), hold: 0.34, rust: [0.1, 0.4], wear: [0.85, 1],  warp: [0.1, 0.4], look: { col: [204, 202, 199], metal: 1, rough: 0.36 } },
      gold:     { name: L('黄金の蹄鉄', 'Golden shoe'),    hold: 0.50, rust: [0, 0],       wear: [0, 0.3],    warp: [0, 0.1],  look: { col: [255, 200, 92], metal: 1, rough: 0.2 } },
      lava:     { name: L('溶岩の蹄鉄', 'Lava shoe'),      hold: 0.74, rust: [0, 0],       wear: [0.2, 0.5],  warp: [0.2, 0.5], look: { col: [46, 34, 32], metal: 0.1, rough: 0.85, emit: [255, 92, 18] } },
      ice:      { name: L('氷の蹄鉄', 'Ice shoe'),         hold: 0.62, rust: [0, 0],       wear: [0.1, 0.4],  warp: [0, 0.15], look: { col: [178, 222, 246], metal: 0, rough: 0.1, emit: [40, 110, 160], alpha: 0.86 } },
    },
    // 種族ごと：p = [裸足, 前2本だけ, 4本とも] の割合
    species: {
      thoroughbred: { p: [0.12, 0.58, 0.30], types: ['aluminum', 'aluminum', 'iron', 'worn'], nails: [6, 7], bend: [0.1, 0.5], brittle: 0.75 },
      draft:        { p: [0.12, 0.60, 0.28], types: ['iron', 'rusty', 'warped'],               nails: [7, 8], bend: [0.4, 0.9], brittle: 0.25 },
      pony:         { p: [0.35, 0.55, 0.10], types: ['iron', 'worn'],                          nails: [6, 6], bend: [0.1, 0.5], brittle: 0.4 },
      donkey:       { p: [0.40, 0.50, 0.10], types: ['rusty', 'worn', 'warped'],               nails: [6, 6], bend: [0.3, 0.9], brittle: 0.35 },
      unicorn:      { p: [0, 1, 0],          types: ['gold'],                                  nails: [7, 7], bend: [0, 0.3],   brittle: 0.5 },
      cerberus:     { p: [0, 1, 0],          types: ['ice'],                                   nails: [8, 8], bend: [0.2, 0.6], brittle: 0.55 },
      dragon:       { p: [0, 1, 0],          types: ['lava'],                                  nails: [8, 8], bend: [0.4, 0.9], brittle: 0.3 },
      golem:        { p: [1, 0, 0],          types: ['iron'], nails: [6, 6], bend: [0, 0], brittle: 0 },
      slime:        { p: [1, 0, 0],          types: ['iron'], nails: [6, 6], bend: [0, 0], brittle: 0 },
    },
    stamps: ['HM', '3', '5', '00', 'II', 'SAKURA', 'No.7', 'K', '1', 'ASO', 'X', '88'],
    tune: {
      swing: 0.78,        // 金槌の振りの周期（秒）
      posTol: 46,         // 当てる位置の許容（CSS px）
      perfect: 0.80, good: 0.48,
      notches: 2,         // 片側あたり何回で浮くか（左右交互 → 計 4 回＋最後のひと引き）
      liftRate: 0.84,     // ちょうど良い力で引いた時の浮く速さ（/秒）
      bandC: 0.46, bandHold: 0.14, bandW: 0.34, bandWHold: 0.10, bandEnd: 0.10,
      imbalance: 0.55,    // 左右差の限度
      jerk: 5.2,          // 急に引いたとみなす速さ（力/秒）
      peelTime: 0.75,     // 最後のひと引きに必要な時間
      chipRate: 2.6,
      nailPull: 0.16,     // 残り釘：画面短辺に対する引く距離
      bonus: 30,          // 綺麗に外れた時の最大コイン
      weight: 0.12,       // 蹄の点数に占める割合
    },
  };
})(window.HM);
