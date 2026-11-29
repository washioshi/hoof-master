# HOOF MASTER — 蹄削り職人

汚れて伸びた蹄を、自分の手で正しい形へ。削る手触りと削り跡の気持ちよさを味わうブラウザゲーム。
ビルド不要・外部依存なし（GitHub Pages にそのまま置けば動きます）。スマホ縦持ち優先。

## 遊び方
1. **検分**：側面から蹄を見て、伸び・張り出し・ひび・気性を確認。点線が今回の目標形。
2. **ピック**：溝の泥と藁をドラッグで掻き出す。
3. **ナイフ**：白い古い層（フレーク）をスワイプで削ぐ。中央のV字（蛙）は削らない。削りすぎるとピンク→赤（敏感層）。
4. **ニッパー**：外周を長押し→ゲージが**緑**のときに離して切る。早いと浅く、遅いと深すぎ。
5. **ラスプ**：外周を往復スワイプで平らに。張り出しは外側から削れていく。
6. **オイル**：塗って艶を出す →「仕上げ完了」で採点、Before/After 比較とシェア。

1頭＝4蹄。種族ごとに別の遊びになるギミックあり（ばんえい馬・ユニコーン・ケルベロス・ドラゴン・石の巨獣・スライム馬 など）。

### 操作
- スマホ：ドラッグ＝削る／2本指＝回転・拡大／蹄の外をドラッグ＝回転
- PC：ドラッグ＝削る／ホイール＝拡大／右ドラッグ・蹄の外ドラッグ＝回転／`1`〜`6` 道具／`V` 側面ビュー／`0` 視点リセット

## ファイル構成
```
index.html        画面とUI
css/style.css
js/util.js        乱数・ノイズ・Voronoi
js/species.js     種族と個体生成
js/hoof.js        蹄モデル（部位マスク・heightmap・削り処理・採点）
js/render.js      WebGL 描画（CPU フォールバックあり）
js/fx.js          背景・脚・道具・パーティクル・側面ビュー
js/audio.js       効果音/BGM の合成と RMS 正規化
js/game.js        ゲーム進行・入力・UI・シェア
og.png            OGP 画像（1200×630）
DESIGN.md         参考画像の観察メモと設計
CREDITS.md        素材の出典
```

## ローカルで動かす
`index.html` をブラウザで開くだけで動きます（ES modules を使っていないので `file://` でも可）。
HTTP で確認する場合の例：`jwebserver -p 8123`（JDK 18+）や `python -m http.server`。

デバッグ用 URL パラメータ：`?species=dragon&seed=1&skip=1`（種族指定で即開始）、`?nogl=1`（Canvas2D フォールバック）、`?res=1`（低解像度）。

## GitHub Pages へのデプロイ
```sh
git remote add origin https://github.com/<ユーザー名>/hoof-master.git
git push -u origin main
```
GitHub のリポジトリ設定 → Pages → Branch: `main` / `(root)` を選んで保存。
`index.html` の `og:url` / `og:image` は `https://fumiya-lol.github.io/hoof-master/` を仮定しています。別の URL で公開する場合は書き換えてください。
更新時は `index.html` 内の `?v=1` を `?v=2` … と上げるとキャッシュが確実に切り替わります。
