# 無料素材・サイトの調査

調査日: 2026-11-29
ライセンス情報の多くは**第三者のまとめ記事**経由で確認したもの。実際に素材を使う場合は、各サイトの公式ライセンスページで個別に再確認すること（下表「要確認」）。

| サイト | 種類 | ライセンス（調査時点の情報） | 商用 | 改変 | クレジット | 確認状況 |
|---|---|---|---|---|---|---|
| Poly Haven | HDRI・テクスチャ・3D | CC0（全アセット） | 可 | 可 | 不要 | 公式 https://polyhaven.com/license を参照。要再確認 |
| ambientCG | PBRテクスチャ | CC0（クレジットは任意の好意） | 可 | 可 | 不要 | まとめ記事経由。要確認 |
| Kenney | 2D/3D/音 | CC0 | 可 | 可 | 不要 | まとめ記事経由。要確認 |
| OpenGameArt | 各種 | 素材ごとに CC0 / CC-BY / CC-BY-SA / GPL 等 | 素材次第 | 素材次第 | 素材次第 | 個別確認必須 |
| Freesound | 効果音 | 音ごとに CC0 / CC-BY / CC-BY-NC 等が混在。**NC は商用不可** | 素材次第 | 素材次第 | CC-BY は必要 | 個別確認必須 |
| Pixabay | 画像・音・動画 | 独自の Content License（帰属不要との記述あり） | 要確認 | 要確認 | 要確認 | 公式文面を未確認 |
| Mixkit | 音・動画 | 独自ライセンス | 要確認 | 要確認 | 要確認 | 未確認 |
| Sketchfab | 3Dモデル | モデルごとに CC 各種／有料 | 素材次第 | 素材次第 | 素材次第 | 個別確認必須 |
| Blender | 制作ツール | GPL（ツール自体。作った成果物は作者のもの） | — | — | — | — |

## 本プロジェクトでの判断
- **今回は外部素材を使っていない**。蹄・汚れ・道具・背景は手続き生成、音は JavaScript とブラウザ内の合成で作成（既存方針と同じ）。
- 理由：①ライセンス管理を不要にでき公開が安全、②汚れの種類ごとに挙動と見た目を一致させるには手続き生成のほうが制御しやすい、③ダウンロード量が小さくスマホで速い。
- 将来 CC0 テクスチャ（例：ambientCG の土・泥）を足す場合は `source_and_license.md` と `CREDITS.md` に1件ずつ記録する。

## 出典
- https://polyhaven.com/license
- https://app.cinevva.com/guides/game-asset-licenses.html（まとめ記事）
- https://app.cinevva.com/guides/game-assets-guide（まとめ記事）
- https://www.github.com/madjin/awesome-cc0（CC0 素材リスト）
