# 馬の蹄の解剖学（ゲーム制作用メモ）

調査日: 2026-11-29 ／ 出典は末尾。資料間で細部が異なる点はその旨を記す。

## 外から見える構造（ゲームで描画するもの）

| 部位 | 位置・形 | 役割 | 色・質感（制作上の解釈） | 出典 |
|---|---|---|---|---|
| 蹄壁 Hoof Wall | 外周。底面から見ると厚みのある帯 | 体重を支える（壁・バー・蛙が負重） | 外側は暗色〜縞、内側ほど淡い。硬い角質 | Missouri G2740 |
| 白線 White Line | 壁とソールの境目 | 壁とソールの柔軟な結合部。感覚葉の位置を示す。幅は約1/8インチ（約3mm） | 淡黄〜クリームの細い帯 | Purdue ID-321-W, Extension.org |
| 蹄底 Sole | 白線の内側、緩い凹面 | 蹄骨を地面の硬い物から守る。厚さの目安 5〜7mm（Purdue）。通常は地面に触れない | 古い層は白っぽく粉っぽい（参考写真01） | Purdue, Missouri |
| 蹄叉 Frog | 踵から中心へ向かうV字 | スポンジ状で柔軟な負重部。衝撃吸収と牽引。状態は足の健康の指標 | 灰色のゴム質、触ると「しっかりしているがしなやか」 | Missouri, Extension.org, 清掃手順資料 |
| 側溝・中心溝 Sulci | 蛙の両脇と蛙の中央 | 蛙が接地したときの広がりの余地 | 泥・糞が詰まりやすい。蹄叉腐爛（thrush）は主にここで起きる | 清掃資料, MSD Vet Manual |
| 蹄支 Bars | 踵から内側へ、溝の外側に沿う | 踵が狭くなる（contracted heels）のを防ぐ | 壁に近い質感 | Extension.org |
| 蹄踵・蹄踵球 Heel / Heel bulbs | 後端の丸い2つの膨らみ | — | 皮膚、暗色、毛に隠れる | 外観写真 |
| 蹄冠 Coronary Band | 側面、壁の最上部（毛との境） | 壁の成長帯。壁に栄養を送る | 側面ビューで描画 | BHS, UMN |
| 蹄周（周膜）Periople | 壁表面を覆う | ニスのような被膜で水分を保つ | 側面の艶 | Missouri G2740 |

## 内部構造（描画しない・知識として区別）
- **蹄カプセル Hoof Capsule**：外側の角質構造全体。内側は軟部組織と骨（UMN）。
- **蹄骨 Coffin bone（P3）**：蹄内最大の骨で足の形を決める（UMN, The Horse）。
- **蹄葉 Laminae**：壁と蹄骨を結ぶ葉状組織。感覚葉と非感覚葉。一次葉約600枚、それぞれに100以上の二次葉（資料により数値に幅あり）。蹄葉炎ではここが弱る。
- **蹄底枕 Digital Cushion**：蹄の後部の脂肪性クッション。衝撃吸収と血流補助。成馬では負荷により線維軟骨化する（資料により位置の書き方に差）。

## ゲームへの反映
- 白線は「目安となる細い淡色帯」、ソールは「白っぽく粉っぽい古い層＋その下の滑らかな面」、蛙は「灰色ゴム質」で**清掃中に傷つける対象ではない**。
- **お手入れモードでは内部構造に一切触れない**（ピックとブラシは表面の汚れだけを扱う）。
- 医学的な健康判定はしない。

## 出典
- University of Missouri Extension G2740: https://extension.missouri.edu/publications/g2740
- University of Missouri Extension G2839: https://extension.missouri.edu/g2839
- Extension.org "Horse's hoof": https://horses.extension.org/external-parts-of-the-horse-hoof
- Purdue Extension ID-321-W: https://www.extension.purdue.edu/extmedia/id/id-321-w.pdf
- University of Minnesota, Large Animal Surgery "Foot anatomy": https://open.lib.umn.edu/largeanimalsurgery/chapter/foot-anatomy/
- British Horse Society "Hoof anatomy": https://www.bhs.org.uk/horse-care-and-welfare/health-care-management/hoof-care/hoof-anatomy
- The Horse "Horse Hoof Anatomy Part 1": https://thehorse.com/148888/horse-hoof-anatomy-part-1/
- Wikipedia "Horse hoof"（補助）: https://en.wikipedia.org/wiki/Horse_hoof
- 参考写真: `reference/01, 02`（Wikimedia Commons, `reference/SOURCES.txt`）
