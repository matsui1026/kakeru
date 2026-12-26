// 端末間の同期。項目ごとに更新時刻を持ち、新しいほうを残す。
// 項目: w:語 = 記録と筆跡、d:日付 = 練習した日、start = 開始級、entry = 入社日、wipe = 全消去した時刻
const Sync = ({ db, save, known, onchange, onstatus }) => {
  const ABC = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ", DATE = /^\d{4}-\d\d-\d\d$/, DAY = 864e5, STEP = [1, 2, 5, 12, 30, 60];
  const num = v => Math.max(0, Math.floor(+v) || 0);
  let busy = false, again = false, timer = 0;
  const d = () => db();
  const clean = s => String(s).toUpperCase().replace(/[^0-9A-Z]/g, "");
  const show = k => k.replace(/(.{4})(?=.)/g, "$1-");
  // 同期に対応する前の記録には時刻がないので、次の復習日から最後に書いた日を割り出す
  const stamp = r => num(r.t) || Math.max(1, (num(r.d) - STEP[Math.min(5, num(r.s))]) * DAY);

  function get(id) {
    const b = d(), k = id.slice(2);
    if (id[0] === "w" && id[1] === ":") { const r = b.rec[k]; return r && { s: r.s, d: r.d, n: r.n, k: r.k, t: stamp(r), ...(b.ink[k] ? { i: b.ink[k] } : {}) }; }
    if (id[0] === "d") return b.days[k] && { n: b.days[k], t: num(b.dt[k]) || Math.max(1, Date.parse(k)) };
    if (id === "start") return b.start != null && { v: b.start, t: num(b.st) || 1 };
    if (id === "entry") return b.et && { v: b.set.entry, t: b.et };
    if (id === "wipe") return b.wipe && { t: b.wipe };
  }
  // 受け取った項目を、手元より新しいときだけ取り込む
  function put(id, v) {
    const b = d(), k = id.slice(2), t = num(v && v.t), cur = get(id); if (!t || (cur && cur.t >= t)) return false;
    if (id.startsWith("w:")) {
      if (!known(k)) return false; b.rec[k] = { s: Math.min(5, num(v.s)), d: num(v.d), n: num(v.n), k: num(v.k), t };
      if (typeof v.i === "string" && /^[0-9a-z,|]*$/.test(v.i)) b.ink[k] = v.i;
    } else if (id.startsWith("d:") && DATE.test(k)) { b.days[k] = Math.max(1, num(v.n)); b.dt[k] = t; }
    else if (id === "start") { b.start = Math.min(5, num(v.v)); b.st = t; }
    else if (id === "entry" && DATE.test(v.v)) { b.set.entry = v.v; b.et = t; }
    else if (id === "wipe") b.wipe = t; else return false;
    return true;
  }
  function sweep() {                              // 全消去より前の記録を落とす
    const b = d(), w = b.wipe; if (!w) return;
    for (const k in b.rec) if (stamp(b.rec[k]) <= w) { delete b.rec[k]; delete b.ink[k]; delete b.dirty["w:" + k]; }
    for (const k in b.days) if ((num(b.dt[k]) || Date.parse(k)) <= w) { delete b.days[k]; delete b.dt[k]; delete b.dirty["d:" + k]; }
  }
  const all = () => { const b = d(); return [...Object.keys(b.rec).map(k => "w:" + k), ...Object.keys(b.days).map(k => "d:" + k), "start", "entry", "wipe"].filter(get); };
  function touch(...ids) { const b = d(); if (!b.key) return; for (const id of ids) b.dirty[id] = 1; clearTimeout(timer); timer = setTimeout(run, 2500); }

  async function call(body) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
    try { const r = await fetch(SYNC_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body), signal: c.signal }); if (!r.ok) throw Error("http"); return await r.json(); }
    finally { clearTimeout(t); }
  }
  // 失敗しても未送信の印は残るので、次の機会に送り直す
  async function run(join) {
    clearTimeout(timer); const b = d(); if (!SYNC_URL || !b.key) return false; if (busy) { again = true; return false; }
    busy = true; onstatus("sync"); let ok = false, err = "offline"; const key = b.key;
    try {
      do {
        const ids = Object.keys(b.dirty).slice(0, 200), items = {}, sent = {};
        for (const id of ids) { const v = get(id); if (v) { items[id] = v; sent[id] = v.t; } else delete b.dirty[id]; }
        const r = await call({ key, since: b.rev, items, join: join === true || undefined });
        if (d() !== b || b.key !== key) return false;
        if (!r.ok) { err = r.error; throw Error(err); }
        for (const id in sent) { const v = get(id); if (!v || v.t === sent[id]) delete b.dirty[id]; }
        let ch = false; for (const id in r.items) ch = put(id, r.items[id]) || ch;
        sweep(); b.rev = num(r.rev); b.synced = Date.now(); save(); if (ch) onchange(); join = false;
      } while (Object.keys(b.dirty).length);
      ok = true;
    } catch (e) {} finally { busy = false; onstatus(ok ? "ok" : err); }
    if (again) { again = false; run(); }
    return ok || err;
  }
  function open(key) { const b = d(); b.key = key; b.rev = 0; b.synced = 0; b.dirty = {}; for (const id of all()) b.dirty[id] = 1; }
  return {
    touch, run, put, stamp, sweep, show, on: () => !!(SYNC_URL && d().key),
    async create() { const n = crypto.getRandomValues(new Uint8Array(16)); open([...n].map(x => ABC[x & 31]).join("")); save(); return run(); },
    async join(text) {
      const k = clean(text); if (k.length !== 16 || [...k].some(c => !ABC.includes(c))) return "bad_key"; if (k === d().key) return run();
      const b = d(), old = [b.key, b.rev, b.dirty, b.synced]; open(k); const r = await run(true);
      if (r !== true) { [b.key, b.rev, b.dirty, b.synced] = old; } save(); return r;
    },
    leave() { const b = d(); b.key = null; b.rev = 0; b.dirty = {}; b.synced = 0; clearTimeout(timer); save(); },
  };
};
