# CREDITS

## ゲームに含まれる素材
すべて**このリポジトリ内のコードによる手続き生成**です。外部の画像・音声・フォント・ライブラリは同梱していません（CC0 素材も未使用）。

| 種類 | 生成方法 | ファイル |
|---|---|---|
| 蹄のテクスチャ・高さマップ・部位マスク | Value noise / fBm / ドメインワープした Voronoi を合成 | `js/hoof.js` |
| 汚れ（乾いた泥の塊・湿った泥・溝の詰まり・砂）・小石・藁 | 手続き生成と Canvas 描画 | `js/clean.js` |
| 蹄のライティング・削り跡の筋・虹色・発光 | WebGL フラグメントシェーダ | `js/render.js` |
| 納屋の背景・脚・手袋・道具・パーティクル・側面ビュー | Canvas 2D による描画 | `js/fx.js` |
| 効果音・環境音 | JavaScript で波形を合成（ノイズ＋バイクアッドフィルタ＋エンベロープ） | `js/audio.js` |
| BGM（ローファイ） | OfflineAudioContext のオシレータ／ノイズで合成 | `js/audio.js` |
| OGP 画像 `og.png` | 本ゲームの描画を自動プレイで撮影・合成 | `og.png` |
| アイコン | 手書き SVG | `icon.svg` |

フォントは端末のシステムフォント（ヒラギノ / Noto Sans JP / 游ゴシック 等）を CSS で指定しているだけで、同梱していません。

## 参考にしたもの（ゲームには含まれていません）
`reference/` の写真は、蹄の構造・色・質感・道具の形を**観察するためだけ**に使いました。ゲームの素材・テクスチャとしての使用、同梱、トレースはしていません。
出典とライセンスは `reference/SOURCES.txt` を参照してください（Wikimedia Commons：Alex brollo / Jonathan Bean / Thesupermat / Federico Miani / BLW）。

> 公開リポジトリにする場合、`reference/` フォルダは CC BY-SA 画像を含むため**公開対象から外してください**（`.gitignore` 済み）。
