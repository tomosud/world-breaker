# WORLD BREAKER

ビルド不要の静的サイト（ES modules、three.js r188 を同梱、API キーなし）。世界中の実在の街を飛び回り、建物を壊すブラウザゲーム。

**作業を始める前に `docs/引き継ぎ.md` を読む。** いまの状態、残りの作業、確かめ方が書いてある。

- 返事・コメント・画面の文字は日本語
- 動かす：`python3 tools/serve.py`（Windows は `py tools/serve.py`）→ `http://localhost:8765/#35.6595,139.7005`
- `main` に push すると、そのまま https://tomosud.github.io/world-breaker/ に公開される。未確認の物は別の枝に置く
- `src/sites.js` と `src/monuments/*.bin` は `tools/build-monuments.py` が書き出す。手で直さない
- 1 行が長い書き方なので、行の途中に `//` を入れない（後ろが全部消える）。直したら必ず `node --check`
- 軽さが最優先。新しい物は、近くに無いとき描画 0 回・処理 0.05 ミリ秒未満に抑える
- 重さは内蔵ブラウザではなく、実際の画面サイズの Chrome で、タブ 1 つだけで測る
