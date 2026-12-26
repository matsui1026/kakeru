# 書ける四月

社会人になる前に、仕事と暮らしで使う漢字を手で書いて覚える書き取りアプリです。iPad・iPhone・パソコンのブラウザーで動きます。

**ひらく**: https://matsui1026.github.io/kakeru/

Safari の共有ボタンから「ホーム画面に追加」すると、アプリのように開けます。一度開けば圏外でも練習できます。

## 構成

| ファイル | 役割 |
| --- | --- |
| `index.html` `app.css` `app.js` | 画面と練習の進行 |
| `recog.js` | 手書きの照合と採点 |
| `words.js` | 出題データ（369語） |
| `strokes.json` | 筆順データ（KanjiVG を軽量化） |
| `sync.js` `config.js` | 端末間の同期と、その接続先 |
| `sw.js` `manifest.webmanifest` | ホーム画面アプリとオフライン対応 |
| `server/Code.gs` | 記録の保管庫（Google Apps Script） |
| `tools/` | 出題データの元と、確認用スクリプト |

同期を使うには、`server/` の内容で Google Apps Script を作り、ウェブアプリとしてデプロイし、`…/exec` の URL を `config.js` の `SYNC_URL` に書きます。空のあいだは同期の画面が出ません。

## ライセンス

`strokes.json` は [KanjiVG](https://kanjivg.tagaini.net/)（© Ulrich Apel）を加工したもので、[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) に従います。級の区分は目安で、日本漢字能力検定協会とは関係ありません。
