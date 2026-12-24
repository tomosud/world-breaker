# WORLD BREAKER

実在の街へ降り立ち、飛び、壊すブラウザゲーム。世界中の建物・道路・地形を地図データからその場で 3D 生成します。

- 寺の反り屋根、五重塔、モスク、教会、ピラミッド、遺跡、城などは、地図の種別・屋根の属性・寸法・地域から自動で形を決めます（名所ごとの個別対応ではありません）
- 酔いにくいよう画面の揺れは控えめです。メニューの「画面の揺れ」で「なし・ひかえめ・つよめ」を選べます
- 地域の特色は、世界約 470 の国・州について集計した実際の屋根形・壁の素材・色と、気候の平年値を土台に、その場の道や店の名前の言葉、建物の詰まり具合を重ねて決めます。屋根・外壁・配色・高層ビルの形・地面の色・樹木（針葉樹／広葉樹／ヤシ）が変わります
- 建物はすべて「割れ目の入ったかたまり」に分解でき、支えを失うと崩れ落ちます
- 徒歩・ジャンプ・飛行（最高速は街の読み込みに合わせて自動調整、体当たりで貫通）
- 車と歩行者が行き交い、危険が迫ると逃げ出します。街角のドラム缶とガスタンクは爆発し、車やビルの中でもまれに誘爆します
- 空には旅客機と鳥の群れ、道路にはタンクローリー。どれも壊せます（旅客機は墜落して、タンクローリーはその場で大爆発）
- 遠くの建物が壊れると大爆発が見えます。1 発を板 1 枚で描くので軽いままです
- 壊した建物の名前や地名が表示されます
- 壊した物の被害額（円）をざっくり見積もって合計します
- 崩れ落ちている途中のかたまりも、撃つ・切る・体当たりでさらに砕けます
- 爆発や倒壊で地面が凹み、レーザーは建物を面で切断して地面に溝を残します
- 街灯、自販機、自転車、屋台などの小物が毎回ランダムに並び、まれに大爆発する物が混ざります
- 武器 6 種：プラズマ弾（当たるたびに跳ね返って数回壊す）/ レーザー / メテオ / ブラックホール / 爆弾（半径 110 m を吹き飛ばす。飛びながら落とせます）/ 犬
- 犬：小さいマントをつけた巨大な白い犬が、地平線から街を壊しながら走ってきて、周りを回り、尻尾を振って空へ飛んでいきます（一度に 1 匹）
- 走る・跳ぶ・飛ぶ勢いのままぶつかると、建物を突き破れます（速いほど大きく壊れます）
- 時刻は遊んでいる間に進みます（速さの変更・停止も可）。夜景、影、映り込み、光芒
- ビルド不要の静的ファイルのみ。API キーも不要

## 動かす

```bash
python3 -m http.server 8765
```

`http://localhost:8765` を開きます。GitHub Pages では、リポジトリの Settings → Pages で `main` ブランチの `/ (root)` を選ぶだけで動きます。

`#緯度,経度` を URL に付けると、その場所から始まります（例：`#48.8550,2.3010`）。

## 操作

| キー | 動作 |
| --- | --- |
| W A S D / マウス | 移動 / 視点 |
| クリック | 攻撃 |
| 1–6・右クリック | 武器の切り替え（6 を押すと犬が来ます。右クリックで選んだときは、クリックで呼びます） |
| Space | ジャンプ（飛行中は上昇） |
| F・Space 2 回 | 飛行の切り替え |
| C | 下降 |
| 移動キーを長押し / 2 回押し / Shift | 加速。押し続けるほど速くなり、最高速は街の読み込みが追いつく範囲で自動調整 |
| T / R | 時刻を進める / 戻す |
| M / H / Esc | 地図 / 表示を隠す / メニュー |

ゲームパッド：左スティック 移動 / 右スティック 視点 / A ジャンプ / B 下降 / Y 飛行 / LT 加速 / RT 攻撃 / LB・RB 武器

## 構成

| ファイル | 役割 |
| --- | --- |
| `src/worker.js` | 地図タイルの解析、地面の描画、建物メッシュ生成（Web Worker） |
| `src/forms.js` | 建物の形の判別と組み立て、追加属性の取得 |
| `src/culture.js` | 地域の特色の推定と、棟ごとの見た目の決定 |
| `src/world.js` | 地形 LOD、読み込み、当たり判定 |
| `src/destruct.js` | 建物の分解・支持判定・崩落・破片 |
| `src/shaders.js` | 空、建物、地面、水、ポストエフェクト |
| `src/traffic.js` | 車、歩行者、街角の爆発物 |
| `src/sky.js` | 旅客機と鳥の群れ |
| `src/regions.json` `tools/build-regions.py` | 国・州ごとの建物の傾向と気候の表、その作成処理 |
| `src/street.js` | 街角の小物と、大爆発する物 |
| `src/player.js` `src/fx.js` `src/audio.js` `src/map.js` `src/main.js` | 主人公、煙と光、音、世界地図、全体の進行 |

## データとライセンス

- 地図：© [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors（ODbL）、[OpenMapTiles](https://openmaptiles.org/)、[OpenFreeMap](https://openfreemap.org/)
- 建物の種別と屋根の形：© OpenStreetMap contributors, [Overture Maps Foundation](https://overturemaps.org/)（ODbL）
- 国・州ごとの建物の集計：© OpenStreetMap contributors（ODbL、[taginfo.geofabrik.de](https://taginfo.geofabrik.de/) から集計。`src/regions.json` も ODbL）、範囲は [Geofabrik](https://download.geofabrik.de/)、国境は [Natural Earth](https://www.naturalearthdata.com/)
- 気候の平年値：NOAA PSL の [CPC Global Unified](https://psl.noaa.gov/data/gridded/data.cpc.globalprecip.html) 降水量・気温（1991–2020）
- 標高：[Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)（AWS Open Data）
- 地名検索：[Nominatim](https://nominatim.org/)
- [three.js](https://threejs.org/)（MIT）、[earcut](https://github.com/mapbox/earcut)（ISC）— `vendor/` に同梱

建物の高さが地図に登録されていない場合は、面積などから推定しています。
