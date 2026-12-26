/**
 * 「書ける四月」の記録を端末間で共有する保管庫。
 * このスクリプト自身の保存領域だけを使い、Google ドライブやメールなどには一切触れない（追加の権限は不要）。
 * 保存するのは練習の記録だけ。氏名、メールアドレス、筆跡は受け取らない。
 */
var MAX_ITEMS = 500, MAX_VALUE = 200, MAX_KEY = 60000, MAX_TOTAL = 450000, CHUNK = 2900;   // 1 項目 9KB、全体 500KB の制限内に収める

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
    var store = PropertiesService.getScriptProperties(), all = store.getProperties(), key = digest(q.key);
    var n = Number(all[key]) || 0, text = '';
    for (var i = 0; i < n; i++) text += all[key + ':' + i];
    var box = text ? JSON.parse(text) : { rev: 0, items: {} };           // items: 項目 → [改訂番号, 内容]
    if (q.join && !n) return out({ ok: false, error: 'not_found' });
    var since = Number(q.since) || 0, next = box.rev + 1, sent = {}, wrote = false;
    ids.forEach(function (id) {
      var v = q.items[id], t = v && Number(v.t), had = own(box.items, id);
      if (!/^(w:[^\s"\\<>&]{1,8}|d:\d{4}-\d\d-\d\d|start|entry|wipe)$/.test(id) || !(t > 0)) return;
      if (JSON.stringify(v).length > MAX_VALUE || (had && t < Number(had[1].t))) return;
      box.items[id] = [next, v]; sent[id] = 1; wrote = true;
    });
    if (wrote) {
      box.rev = next; text = JSON.stringify(box);
      var total = text.length; for (var k in all) if (k !== key && k.indexOf(key + ':')) total += k.length + all[k].length;
      if (text.length > MAX_KEY || total > MAX_TOTAL) return out({ ok: false, error: 'full' });
      var put = {}, m = 0; for (var p = 0; p < text.length; p += CHUNK) put[key + ':' + m++] = text.slice(p, p + CHUNK);
      put[key] = String(m); store.setProperties(put);
      for (var j = m; j < n; j++) store.deleteProperty(key + ':' + j);
    }
    // 前回より後に変わった項目と、送った側のほうが古かった項目を返す
    var items = {};
    Object.keys(box.items).forEach(function (id) { if (!sent[id] && (box.items[id][0] > since || (q.items && own(q.items, id)))) items[id] = box.items[id][1]; });
    return out({ ok: true, rev: box.rev, items: items });
  } catch (x) {
    return out({ ok: false, error: 'server' });
  } finally { lock.releaseLock(); }
}

function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined; }
function digest(s) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s)); }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
