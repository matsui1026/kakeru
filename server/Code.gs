/**
 * @OnlyCurrentDoc
 * 「書ける四月」の記録を端末間で共有する保管庫。
 * スプレッドシートの「拡張機能 > Apps Script」に貼り付け、ウェブアプリとしてデプロイして使う。
 * 保存するのは練習の記録と筆跡だけ。氏名やメールアドレスは受け取らない。
 */
var SHEET = 'records', MAX_ITEMS = 500, MAX_SIZE = 12000, MAX_ROWS_PER_KEY = 2000, MAX_ROWS = 60000;

function doGet() { return out({ ok: true, app: 'kakeru' }); }

function doPost(e) {
  var q;
  try { q = JSON.parse(e.postData.contents); } catch (x) { return out({ ok: false, error: 'bad_request' }); }
  if (!q || !/^[2-9A-HJ-NP-Z]{16}$/.test(q.key || '')) return out({ ok: false, error: 'bad_key' });
  var ids = Object.keys(q.items || {});
  if (ids.length > MAX_ITEMS) return out({ ok: false, error: 'too_many' });
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return out({ ok: false, error: 'busy' });
  try {
    var key = digest(q.key), sh = sheet(), last = sh.getLastRow();
    var rows = last ? sh.getRange(1, 1, last, 5).getValues() : [];
    var mine = {}, count = 0, rev = 0;                       // 列: 鍵, 項目, 改訂番号, 更新時刻, 内容
    rows.forEach(function (r, i) { if (r[0] === key) { mine[r[1]] = i; count++; rev = Math.max(rev, Number(r[2])); } });
    if (q.join && !count) return out({ ok: false, error: 'not_found' });
    var since = Number(q.since) || 0, next = rev + 1, changed = [], added = [], sent = {};
    ids.forEach(function (id) {
      var v = q.items[id], t = v && Number(v.t);
      if (!/^(w:.{1,8}|d:\d{4}-\d\d-\d\d|start|entry|wipe)$/.test(id) || !(t > 0)) return;
      t = Math.min(t, Date.now() + 60000);
      var s = JSON.stringify(v); if (s.length > MAX_SIZE) return;
      var i = mine[id];
      if (i === undefined) {
        if (count + added.length >= MAX_ROWS_PER_KEY || rows.length + added.length >= MAX_ROWS) return;
        added.push([key, id, next, t, s]); sent[id] = 1;
      } else if (t >= Number(rows[i][3])) { rows[i] = [key, id, next, t, s]; changed.push(i); sent[id] = 1; }
    });
    if (changed.length > 30) sh.getRange(1, 1, rows.length, 5).setValues(rows);
    else changed.forEach(function (i) { sh.getRange(i + 1, 1, 1, 5).setValues([rows[i]]); });
    if (added.length) sh.getRange(rows.length + 1, 1, added.length, 5).setNumberFormat('@').setValues(added);
    var items = {};
    Object.keys(mine).forEach(function (id) { var r = rows[mine[id]]; if (!sent[id] && Number(r[2]) > since) items[id] = JSON.parse(r[4]); });
    // 送った側が古かった項目は、改訂番号に関係なく新しいほうを返す
    ids.forEach(function (id) { if (mine[id] !== undefined && !sent[id]) items[id] = JSON.parse(rows[mine[id]][4]); });
    return out({ ok: true, rev: changed.length || added.length ? next : rev, items: items });
  } catch (x) {
    return out({ ok: false, error: 'server' });
  } finally { lock.releaseLock(); }
}

function sheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(SHEET);
  if (!sh) { sh = ss.insertSheet(SHEET); sh.getRange('A:E').setNumberFormat('@'); }
  return sh;
}
function digest(s) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s)); }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
