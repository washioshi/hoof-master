# 装蹄・蹄鉄外しの調査（2026-12-02）

参考にしたのは構造・手順・見た目の特徴だけです。他人の動画・画像・文章はゲームに使っていません。
蹄の構造の詳しい調査は `research/hoof_anatomy.md` にあります。

## 確認できたこと → ゲームでの扱い

| 事実 | 出典 | ゲーム |
|---|---|---|
| クリンチ（折り曲げた釘の先）を先に処理する。カッターの刃を下に当てて槌で打ち、下から真っ直ぐ起こす（切る・ヤスリで落とす方法もある） | A, B, D | 第1段階。刃は蹄冠側から入り、接地縁の方へはじく |
| クリンチが残ったまま引くと蹄壁を傷めやすい | D, E | 起こし方が甘い釘ほど蹄に残りやすい |
| 蹄鉄抜きは**踵の外縁**を咥え、長い柄を**つま先へ向けて対角線に**押し下げる。反対側も同様 | A, B | 第2段階。踵から下・内側への対角線が正しい向き |
| 左右の踵を**交互に**、少しずつ前へ進めて浮かせる | A, B | 片側だけ引き続けると進まない |
| 一気に引き剥がすと蹄壁が欠け、釘穴が広がる。安定した力と忍耐が要る | B, C | 強すぎ・急・斜めで負担がたまり、壁が欠ける |
| 最後はつま先側で外れる | A | 最後のひと引き |
| 残った釘は 1 本ずつ、**まっすぐ**引き抜く | A, B | 第4段階。上へまっすぐ引く |
| 釘は白線の外側から入り、蹄壁の表面へ抜ける（縁から約 15〜20 mm） | F | 釘穴とクリンチの位置 |
| 踵は動く必要があるため、釘はつま先〜蹄側だけに打つ | G | 釘を踵に置かない |
| 正しく行う装蹄は感覚のない角質だけを扱い、痛みはない | H | 馬は落ち着いて気持ちよさそうにする |

## 確認できなかったこと・設計上の判断
- **釘の本数 6〜8 本**：今回読めた資料に標準本数の記載はなく、指示書の値を採用。
- 釘の細かい間隔、音の高さ、力の強さの数値はゲームとしての調整値（`data/shoes.js`）。
- 溶岩・氷・黄金の蹄鉄は創作。
- 動画そのものは視聴していない（既存の `research/reference_video_analysis.md` と文章資料を参照）。

## 出典
- A. Pro Equine Grooms "How to Pull a Horseshoe" https://proequinegrooms.com/tips/legs-and-hooves/pulling-a-shoe （本文を確認）
- B. The Horse "Emergency Shoe Removal for Horses" https://thehorse.com/150649/emergency-shoe-removal-for-horses/ （本文を確認）
- C. EQUUS "How to remove a horseshoe…" https://mynewhorse.equusmagazine.com/2023/08/07/how-to-remove-a-horseshoe-from-your-horses-foot-properly/ （本文は 403。検索結果の要約のみ）
- D. Horse Side Vet Guide "Pull shoe" / "Clinch cutter" https://horsesidevetguide.com/drv/Skill/32/pull-shoe/ , https://horsesidevetguide.com/drv/Supply/88/clinch-cutter/ （検索結果の要約のみ）
- E. The Horse "Pulling a Shoe" https://thehorse.com/15904/pulling-a-shoe/ （検索結果の要約のみ）
- F. Wikipedia "Horse hoof" https://en.wikipedia.org/wiki/Horse_hoof （検索結果の要約のみ）
- G. University of Minnesota, Large Animal Surgery "Foot anatomy" https://open.lib.umn.edu/largeanimalsurgery/chapter/foot-anatomy/ （検索結果の要約のみ）
- H. Wikipedia "Horseshoe" https://en.wikipedia.org/wiki/Horseshoe （本文の主要部を確認）
- Mustad と American Farriers Journal の手順ページは 403 で読めなかったため、根拠にしていない。
