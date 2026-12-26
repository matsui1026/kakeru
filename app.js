{
const $ = id => document.getElementById(id);
const BOX = 327;                                  // 1 マスの内部座標
const LV = [["5級", "小学校修了程度"], ["4級", "中学校在学程度"], ["3級", "中学校卒業程度"], ["準2級", "高校在学程度"], ["2級", "高校卒業・大学・一般"], ["準1級〜", "常用漢字の外まで"]];
const SC = {
  doc: ["書類・手続き", "入社書類、役所の届け、部屋の契約"],
  mail: ["メール・電話", "依頼、お礼、お詫び、伝言メモ"],
  meet: ["会議・議事録", "ノートやホワイトボードで手が止まる語"],
  deal: ["契約・取引", "見積もりから契約の締結まで"],
  money: ["お金・経理", "領収書、給与明細、経費精算"],
  org: ["組織・評価", "社内の制度、面談、報告書"],
  rite: ["冠婚葬祭", "のし袋、芳名帳、年賀状"],
  news: ["経済ニュース", "朝の話題についていくための語"],
  basic: ["うっかり漢字", "読めるのに、書こうとすると出てこない"],
};
const ALL = WORDS.map(([a, y, o, s, n, g, l]) => ({ a, y, o, s, n, g, l, chars: [...a], w: a + o }));
const byA = new Map(ALL.map(w => [w.a, w]));
const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const kata = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 96));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const still = matchMedia("(prefers-reduced-motion:reduce)");
const question = w => esc(w.s).replace(/\[(.+?)\]/, `<b>${kata(w.y)}</b>`);
const filled = w => esc(w.s).replace(/\[(.+?)\]/, "<b>$1</b>");

/* ---------- 日付（端末の現地時間） ---------- */
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const dayNo = s => { const [y, m, d] = s.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const today = () => iso(new Date());
const nextApril = () => { const d = new Date(); return (d.getFullYear() + (d.getMonth() >= 3 ? 1 : 0)) + "-04-01"; };

/* ---------- 保存 ---------- */
const KEY = "kakeru.v1";
const fresh = () => ({ set: { entry: nextApril(), size: 10, strict: 0, pen: 1, auto: false, again: true, left: false }, rec: {}, ink: {}, days: {}, start: null, first: today(), ses: null, key: null, rev: 0, dirty: {}, dt: {}, synced: 0 });
let db = fresh();
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.rec) db = { ...db, ...s, set: { ...db.set, ...s.set } }; } catch (e) {}
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { db.ink = {}; try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e2) {} }   // 容量不足なら筆跡だけ手放す
};
const state = w => { const r = db.rec[w.a]; return !r ? 0 : r.s > 0 ? 2 : 1; };   // 0 未着手 1 練習中 2 書ける
const STEP = [1, 2, 5, 12, 30, 60];               // 復習の間隔（日）
function record(w, ok, hinted) {
  const r = db.rec[w.a] || { s: 0, n: 0, k: 0 }, t = dayNo(today());
  const early = ok && r.s > 0 && r.d > t;          // 期日前の正解では間隔を延ばさない
  r.n++; if (ok) r.k++;
  r.s = !ok ? 0 : hinted ? Math.min(r.s, 1) : early ? r.s : Math.min(5, r.s + 1);
  if (!early) r.d = t + STEP[ok ? r.s : 0];
  r.t = Date.now(); db.rec[w.a] = r; const day = today(); db.days[day] = (db.days[day] || 0) + 1; db.dt[day] = r.t;
  sync.touch("w:" + w.a, "d:" + day);
}
const sync = Sync({ db: () => db, save: () => save(), known: a => byA.has(a), onchange: () => refresh(), onstatus: s => syncView(s) });
// 筆跡は 36 進 2 桁の座標列にして小さく保存する
const packInk = ink => ink.map(c => c.map(s => { const q = Recog.resample(s, Math.min(14, Math.max(2, s.length))); return q.map(p => p.map(v => Math.max(0, Math.min(1295, Math.round(v + 200))).toString(36).padStart(2, "0")).join("")).join(""); }).join(",")).join("|");
const unpackInk = t => t.split("|").map(c => c ? c.split(",").map(s => (s.match(/.{4}/g) || []).map(q => [parseInt(q.slice(0, 2), 36) - 200, parseInt(q.slice(2), 36) - 200])) : []);

/* ---------- 筆順データ ---------- */
let ready = false, pct = 0;
const loading = (async () => {
  const res = await fetch("strokes.json"); if (!res.ok) throw new Error(res.status);
  const rd = res.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; pct = Math.min(99, got / 10300 | 0); if (cur === "home") showLoad(); }
  Recog.load(JSON.parse(await new Blob(parts).text())); ready = true;
})();
const showLoad = () => { $("trymsg").textContent = `お手本を読み込んでいます ${pct}%`; };

/* ---------- 手書き盤 ---------- */
let penSeen = false;
class Board {
  constructor(el, onchange) {
    this.el = el; this.onchange = onchange || (() => {}); this.word = null; this.strokes = []; this.lock = true;
    el.innerHTML = '<div class="grid"><div class="cs"></div><canvas></canvas><svg aria-hidden="true"></svg></div>';
    this.grid = el.firstChild; this.cs = this.grid.children[0]; this.cv = this.grid.children[1]; this.svg = this.grid.children[2]; this.cx = this.cv.getContext("2d");
    this.ro = new ResizeObserver(() => this.layout()); this.ro.observe(el);
    const c = this.cv;
    c.addEventListener("pointerdown", e => this.down(e)); c.addEventListener("pointermove", e => this.move(e));
    for (const t of ["pointerup", "pointercancel"]) c.addEventListener(t, e => this.up(e));
    // iPad の拡大、選択、スクリブルを抑える
    for (const t of ["touchstart", "touchmove"]) el.addEventListener(t, e => e.preventDefault(), { passive: false });
    for (const t of ["contextmenu", "selectstart", "dragstart"]) el.addEventListener(t, e => e.preventDefault());
  }
  setWord(w) { this.word = w; this.strokes = []; this.dim = new Set(); this.live = null; this.svg.innerHTML = ""; this.cv.style.opacity = 1; this.lock = false; this.layout(); }
  layout() {
    if (!this.word) return; const n = this.word.chars.length, W = this.el.clientWidth, H = this.el.clientHeight; if (!W || !H) return;
    let best = 0, cols = n;
    // 横一列を優先し、折り返すほうがはっきり大きく書けるときだけ段を分ける
    for (let k = n; k >= 1; k--) { const s = Math.min(W / k, H / Math.ceil(n / k)); if (s > best * 1.25) { best = s; cols = k; } }
    const c = this.c = Math.floor(Math.min(best, 460)), rows = Math.ceil(n / cols); this.cols = cols;
    Object.assign(this.grid.style, { width: cols * c + "px", height: rows * c + "px", left: (W - cols * c) / 2 + "px", top: (H - rows * c) / 2 + "px" });
    this.cs.innerHTML = this.word.chars.map((_, i) => { const [x, y] = this.at(i); return `<div class="cell" style="left:${x * c - 1}px;top:${y * c - 1}px;width:${c + 2}px;height:${c + 2}px"></div>`; }).join("");
    const p = this.pad = Math.round(c * .08), w = cols * c + p * 2, h = rows * c + p * 2, dpr = Math.min(3, devicePixelRatio || 1);
    this.cv.width = w * dpr; this.cv.height = h * dpr; Object.assign(this.cv.style, { left: -p + "px", top: -p + "px", width: w + "px", height: h + "px" });
    this.cx.setTransform(dpr * c / BOX, 0, 0, dpr * c / BOX, dpr * p, dpr * p);
    this.svg.setAttribute("viewBox", `0 0 ${cols * BOX} ${rows * BOX}`); Object.assign(this.svg.style, { left: 0, top: 0, width: cols * c + "px", height: rows * c + "px" });
    this.draw();
  }
  at(i) { return [i % this.cols, i / this.cols | 0]; }
  draw() {
    const g = this.cx; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); g.restore();
    const cs = getComputedStyle(this.el), ink = cs.color, faint = cs.getPropertyValue("--grid").trim() || ink; g.strokeStyle = g.fillStyle = ink; g.lineCap = g.lineJoin = "round";
    for (const s of this.strokes) { const [x, y] = this.at(s.cell), off = this.dim.has(s.cell); if (off) g.strokeStyle = g.fillStyle = faint; this.trace(s.p, 0, x * BOX, y * BOX); if (off) g.strokeStyle = g.fillStyle = ink; }
    if (this.live) this.trace(this.live.p, 0, 0, 0);
  }
  trace(p, from, ox, oy) {
    const g = this.cx;
    if (p.length === 1) { g.beginPath(); g.arc(p[0][0] + ox, p[0][1] + oy, p[0][2] / 2, 0, 7); g.fill(); return; }
    for (let i = Math.max(1, from); i < p.length; i++) {
      const a = p[i - 1], b = p[i], z = p[i - 2] || a;
      g.beginPath(); g.lineWidth = b[2]; g.moveTo((z[0] + a[0]) / 2 + ox, (z[1] + a[1]) / 2 + oy);
      g.quadraticCurveTo(a[0] + ox, a[1] + oy, (a[0] + b[0]) / 2 + ox, (a[1] + b[1]) / 2 + oy);
      if (i === p.length - 1) g.lineTo(b[0] + ox, b[1] + oy); g.stroke();
    }
  }
  pt(e) {
    const r = this.cv.getBoundingClientRect(), k = BOX / this.c, x = (e.clientX - r.left - this.pad) * k, y = (e.clientY - r.top - this.pad) * k;
    const L = this.live, q = L && L.p[L.p.length - 1]; let w = 12;
    if (e.pointerType === "pen" && e.pressure > 0) w = 5 + e.pressure * 15;
    else if (q) w = 15 - Math.min(7, Math.hypot(x - q[0], y - q[1]) * .22);        // 指やマウスは速さで太さを変える
    w *= db.set.pen; if (q) w = q[2] * .7 + w * .3;
    return [x, y, w];
  }
  down(e) {
    if (this.lock || this.live || e.button > 0) return;
    if (e.pointerType === "pen") penSeen = true; else if (e.pointerType === "touch" && penSeen) return;   // ペン使用中は手のひらを無視
    try { this.cv.setPointerCapture(e.pointerId); } catch (x) {}
    this.live = { id: e.pointerId, p: [] }; this.live.p.push(this.pt(e)); this.trace(this.live.p, 0, 0, 0); e.preventDefault();
  }
  move(e) {
    const L = this.live; if (!L || L.id !== e.pointerId) return;
    const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : [], from = L.p.length;
    for (const c of ev.length ? ev : [e]) { const q = this.pt(c), l = L.p[L.p.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 1.6) L.p.push(q); }
    if (L.p.length > from) this.trace(L.p, from, 0, 0);
  }
  up(e) {
    const L = this.live; if (!L || L.id !== e.pointerId) return; this.live = null;
    if (e.type === "pointercancel" && L.p.length < 3) { this.draw(); return; }
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of L.p) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); }
    const rows = Math.ceil(this.word.chars.length / this.cols), cl = (v, m) => Math.max(0, Math.min(m - 1, Math.floor(v / BOX)));
    const X = cl((a + c) / 2, this.cols), Y = cl((b + d) / 2, rows), cell = Math.min(this.word.chars.length - 1, Y * this.cols + X);
    this.strokes.push({ cell, p: L.p.map(q => [q[0] - X * BOX, q[1] - Y * BOX, q[2]]) }); this.draw(); this.onchange();
  }
  undo() { this.strokes.pop(); this.draw(); this.onchange(); }
  clear() { this.strokes = []; this.dim = new Set(); this.svg.innerHTML = ""; this.cv.style.opacity = 1; this.draw(); this.onchange(); }
  ink() { return this.word.chars.map((_, i) => this.strokes.filter(s => s.cell === i).map(s => s.p.map(q => [q[0], q[1]]))); }
  group(i, inner, t = "") { const [x, y] = this.at(i); return `<g transform="translate(${x * BOX} ${y * BOX})${t}">${inner}</g>`; }
  ghost(limit) { this.svg.innerHTML = this.word.chars.map((ch, i) => this.group(i, Recog.template(ch).paths.slice(0, limit).map(d => `<path class="ghost" d="${d}"/>`).join(""))).join(""); }
  // 朱入れ
  mark(js) {
    this.dim = new Set();
    this.svg.innerHTML = js.map((j, i) => {
      const t = Recog.template(this.word.chars[i]);
      if (j.verdict === "ok") return this.group(i, `<path class="ring" d="${RING}"/>`);
      if (j.verdict !== "near" || j.look) { this.dim.add(i); return this.group(i, t.paths.map(d => `<path class="fix" d="${d}"/>`).join("")); }
      const [sx, tx, sy, ty] = j.fit, ink = this.strokes.filter(s => s.cell === i);
      return this.group(i, `<g transform="matrix(${sx} 0 0 ${sy} ${tx} ${ty})">` + [...j.missing, ...j.off.map(o => o[1])].map(k => `<path class="fix" d="${t.paths[k]}"/>`).join("") + "</g>" +
        j.extra.map(k => { const p = ink[k].p, m = p[p.length >> 1]; return `<path class="fix" d="M${m[0] - 20},${m[1] - 20}l40 40m0-40l-40 40"/>`; }).join(""));
    }).join("");
    this.cv.style.opacity = 1; this.draw(); this.reveal(120);
  }
  reveal(gap) { return play(this.svg, gap); }
  model(cls = "fix") { this.svg.innerHTML = this.word.chars.map((ch, i) => this.group(i, Recog.template(ch).paths.map(d => `<path class="${cls}" d="${d}"/>`).join(""))).join(""); this.cv.style.opacity = .15; return this.reveal(260); }
}
const RING = "M122,300C28,276 2,160 46,82C98,-6 246,-12 298,84C346,184 274,322 150,308C106,302 74,276 56,246";
function play(svg, gap) {
  if (still.matches) return 0; let t = 0;
  for (const p of svg.querySelectorAll("path")) {
    const L = p.getTotalLength() + 2, d = p.classList.contains("ring") ? 420 : Math.max(140, Math.min(480, L * 1.6));
    p.style.strokeDasharray = L;
    p.animate([{ strokeDashoffset: L, opacity: 0 }, { strokeDashoffset: L * .98, opacity: 1, offset: .02 }, { strokeDashoffset: 0, opacity: 1 }], { duration: d, delay: t, fill: "backwards", easing: "ease-out" }).onfinish = () => { p.style.strokeDasharray = ""; };
    t += d + (gap - 120);
  }
  return t;
}
const judgeAll = (w, ink) => w.chars.map((ch, i) => Recog.judge(ch, ink[i], !!+db.set.strict));

// 保存した筆跡を小さな SVG にする
function own(ink, js) {
  const n = ink.length;
  return `<svg class="own" viewBox="-6 -6 ${n * BOX + 12} ${BOX + 12}" role="img" aria-label="自分の字">` + ink.map((c, i) =>
    `<g transform="translate(${i * BOX} 0)"><rect width="${BOX}" height="${BOX}"/>${c.map(s => `<path class="me${js && !js[i] ? " faint" : ""}" stroke-width="13" d="M${s.map(p => p.map(v => Math.round(v)).join(",")).join("L")}${s.length < 2 ? "l1 1" : ""}"/>`).join("")}${js ? (js[i] ? `<path class="ring" d="${RING}"/>` : ready ? "@" + i : "") : ""}</g>`).join("") + "</svg>";
}
const ownMarked = (w, ink, oks) => own(ink, oks).replace(/@(\d)/g, (_, i) => Recog.template(w.chars[i]).paths.map(d => `<path class="fix" d="${d}"/>`).join(""));

/* ---------- 出題 ---------- */
function choose(pool, n) {
  const t = dayNo(today()), due = shuffle(pool.filter(w => db.rec[w.a] && db.rec[w.a].d <= t)), neu = shuffle(pool.filter(w => !db.rec[w.a]));
  const rest = pool.filter(w => db.rec[w.a] && db.rec[w.a].d > t).sort((a, b) => db.rec[a.a].d - db.rec[b.a].d);
  const nd = neu.length ? Math.min(due.length, Math.ceil(n * .6)) : due.length;
  return shuffle([...due.slice(0, nd), ...neu, ...due.slice(nd), ...rest].slice(0, n));
}
function dailySet(n) {
  const t = dayNo(today()), due = shuffle(ALL.filter(w => db.rec[w.a] && db.rec[w.a].d <= t)).slice(0, Math.ceil(n * .6)), out = [...due], s = db.start ?? 1;
  // 開始級を中心に、一つ上の級も少し混ぜる。使い切ったら上の級、最後に下の級へ
  const by = LV.map((_, l) => shuffle(ALL.filter(w => w.l === l && !db.rec[w.a]))), order = [...LV.keys()].filter(l => l >= s).concat([...LV.keys()].filter(l => l < s).reverse()).filter(l => by[l].length);
  for (let k = 0; out.length < n && order.length; k++) { const l = k % 3 === 2 && order[1] !== undefined ? order[1] : order[0]; out.push(by[l].pop()); for (let i = order.length - 1; i >= 0; i--) if (!by[order[i]].length) order.splice(i, 1); }
  if (out.length < n) out.push(...choose(ALL.filter(w => !out.includes(w)), n - out.length));
  return shuffle(out);
}

/* ---------- 練習画面 ---------- */
let S = null, phase = "write", J = null, autoT = 0;
const board = new Board($("board"), () => { if (phase !== "mark") tools(); });
const wordNow = () => byA.get(S.q[S.i].a);
async function begin(mode, words, label) {
  if (!words.length) return;
  S = { mode, label, q: words.map(w => ({ a: w.a })), i: 0, res: [] }; go("drill"); await ask();
}
async function ask(ink) {
  clearTimeout(autoT); const w = wordNow(), it = S.q[S.i]; phase = "write"; J = null; S.hint = S.hint || 0;
  $("meta").textContent = `${LV[w.l][0].replace("〜", "")}相当、${SC[w.g][0]}` + (it.re ? "（もう一度）" : "");
  $("q").innerHTML = question(w); $("answer").hidden = true; $("askbody").scrollTop = 0;
  board.setWord(w); if (ink) { board.strokes = ink; board.draw(); }
  ticks(); tools(); db.ses = { mode: S.mode, label: S.label, q: S.q, i: S.i, res: S.res }; save();
  if (!ready) { try { await loading; } catch (e) { $("tools").innerHTML = "<span>お手本を読み込めませんでした。通信を確認してページを開き直してください。</span>"; return; } tools(); }
}
function ticks() {
  $("ticks").innerHTML = S.q.map((_, k) => { const r = S.res[k]; return `<i class="${r ? (r.ok ? "ok" : "no") : k === S.i ? "now" : ""}"></i>`; }).join("");
  $("ticks").setAttribute("aria-label", `${S.q.length}問中${S.i + 1}問目`);
}
const btn = (id, label, cls = "line", off) => `<button id="${id}" class="${cls}"${off ? " disabled" : ""}>${label}</button>`;
function tools() {
  if (!S) return; const has = board.strokes.length > 0;
  $("tools").innerHTML = phase === "write"
    ? btn("t-undo", "一画戻す", "line", !has) + btn("t-clear", "消す", "line", !has) + (S.mode === "diag" ? "" : btn("t-hint", S.hint ? "全体を見る" : "ヒント", "line", S.hint > 1 || !ready)) + btn("t-check", !ready ? "準備中" : has ? "答え合わせ" : "わからない", "go", !ready)
    : phase === "trace" ? btn("t-undo", "一画戻す", "line", !has) + btn("t-clear2", "消す", "line", !has) + btn("t-next", "次へ", "go")
    : btn("t-model", "筆順を見る") + (S.mode === "diag" ? "" : btn("t-trace", "なぞって練習")) + btn("t-next", S.i + 1 < S.q.length || (retry() && S.res[S.i] && !S.res[S.i].ok) ? "次へ" : "結果を見る", "go");
}
$("tools").addEventListener("click", e => { const b = e.target.closest("button"); if (b && !b.disabled) act(b.id); });
function act(id) {
  clearTimeout(autoT);
  if (id === "t-undo") board.undo();
  if (id === "t-clear") { board.strokes = []; board.draw(); tools(); }
  if (id === "t-clear2") { board.strokes = []; board.draw(); tools(); }
  if (id === "t-hint") { S.hint++; board.ghost(S.hint > 1 ? 99 : 2); tools(); }
  if (id === "t-check") check();
  if (id === "t-model") { board.model(); }
  if (id === "t-trace") { phase = "trace"; board.clear(); board.lock = false; board.ghost(99); tools(); }
  if (id === "t-next") next();
}
function check() {
  const w = wordNow(), ink = board.ink(); J = judgeAll(w, ink); phase = "mark"; board.lock = true; board.live = null; board.mark(J);
  const auto = J.every(j => j.verdict === "ok"), ok = auto && !(S.hint > 1);
  S.res[S.i] = { a: w.a, ok, hint: S.hint, each: J.map(j => j.verdict === "ok"), ink: board.strokes.length ? packInk(ink) : "" };
  answer(w, auto); ticks(); tools();
  if (ok && +db.set.auto) autoT = setTimeout(next, 1500);
}
const retry = () => +db.set.again && S.mode !== "diag" && !S.q[S.i].re;
function advice(w) {
  const out = [];
  J.forEach((j, i) => {
    const c = `「${w.chars[i]}」`, nth = a => a.map(k => k + 1).join("、") + "画目";
    if (j.verdict === "blank") out.push([`${c}が空欄です。筆順を見て覚えましょう。`]);
    else if (j.look) out.push([`${c}が「${j.look}」に見えます。違いを確かめてください。`]);
    else if (j.verdict === "ng") out.push([`${c}の形がお手本と離れています。`]);
    else if (j.verdict === "near") {
      if (j.missing.length) out.push([`${c}の${nth(j.missing)}が足りません。`]);
      if (j.off.length) out.push([`${c}の${nth(j.off.map(o => o[1]).sort((a, b) => a - b))}の位置か向きがずれています。`]);
      if (j.extra.length) out.push([`${c}に余分な画があります。`]);
    } else if (j.order) out.push([`${c}の書き順は、${j.order[0]}画目あたりがお手本と違うようです。`, 1]);
  });
  return out;
}
function answer(w, auto) {
  const r = S.res[S.i], near = !auto && J.some(j => j.verdict === "near" || j.verdict === "ok") && !J.some(j => j.verdict === "blank");
  $("answer").innerHTML = `<div class="verdict" role="status"><strong>${auto ? (S.hint > 1 ? "お手本どおり" : "正解") : near ? "惜しい" : "ここで覚える"}</strong><span>${esc(w.w)}</span></div>
    <ul class="note">${advice(w).map(([t, soft]) => `<li${soft ? ' class="soft"' : ""}>${t}</li>`).join("")}</ul><p>${esc(w.n)}</p>
    <div class="self">自分の判定<button data-ok="1" aria-pressed="${r.ok}">書けた</button><button data-ok="0" aria-pressed="${!r.ok}">まだ</button></div>`;
  $("answer").hidden = false; if (innerWidth <= 760 || innerHeight > innerWidth) $("answer").scrollIntoView({ block: "nearest" });
}
$("answer").addEventListener("click", e => {
  const b = e.target.closest("[data-ok]"); if (!b) return; clearTimeout(autoT);
  const r = S.res[S.i]; r.ok = b.dataset.ok === "1"; r.self = true;
  for (const x of $("answer").querySelectorAll("[data-ok]")) x.setAttribute("aria-pressed", String((x.dataset.ok === "1") === r.ok)); ticks(); if (phase === "mark") tools();
});
function next() {
  clearTimeout(autoT); const r = S.res[S.i], w = wordNow(); if (!r) return;
  // やり直し分は、同じ日の再挑戦なので習得段階は動かさない
  if (!S.q[S.i].re) { record(w, r.ok, r.hint > 0); if (!r.ok && retry()) S.q.push({ a: w.a, re: 1 }); }
  if (r.ink) { db.ink[w.a] = r.ink; if (db.rec[w.a]) db.rec[w.a].t = Date.now(); sync.touch("w:" + w.a); }
  S.hint = 0; S.i++; if (S.i < S.q.length) ask(); else finish();
}
$("quit").onclick = () => { clearTimeout(autoT); if (phase !== "write" && S.res[S.i]) { next(); if (cur === "result") return; } S = null; go("home"); };
addEventListener("keydown", e => {
  if (cur !== "drill" || e.repeat || $("card").open) return;
  if (e.key === "Enter" && e.target.tagName !== "BUTTON") { const b = $("tools").querySelector(".go"); if (b && !b.disabled) act(b.id); }
  if (e.key === "z" && phase !== "mark") board.undo();
});

/* ---------- 結果 ---------- */
let last = null;
function finish() {
  last = S; S = null; db.ses = null;
  const main = last.q.map((q, k) => ({ ...q, r: last.res[k] })).filter(x => !x.re), ok = main.filter(x => x.r.ok), miss = main.filter(x => !x.r.ok);
  let head, sub, extra = "", acts;
  if (last.mode === "diag") {
    const hit = LV.map((_, l) => main.filter(x => byA.get(x.a).l === l && x.r.ok).length), l = hit.findIndex(h => h < 2); db.start = l < 0 ? 5 : l; db.st = Date.now(); sync.touch("start");
    head = `${LV[db.start][0].replace("〜", "")}から始めるのが、ちょうどよさそうです`; sub = `12語中${ok.length}語が書けました。「今日の${db.set.size}問」は、この級を中心に出題します。`;
    extra = `<div class="scale">${hit.map((h, k) => `<div><span>${LV[k][0]}</span><span>${[0, 1].map(q => `<i class="${q < h ? "on" : ""}"></i>`).join("")}</span><em>${k === db.start ? "ここから" : ""}</em></div>`).join("")}</div>`;
    acts = btn("r-today", `今日の${db.set.size}問をはじめる`, "go");
  } else {
    const all = ALL.filter(w => state(w) === 2).length;
    head = `${main.length}問中${ok.length}問、書けました`; sub = (miss.length ? `「${miss.slice(0, 3).map(x => byA.get(x.a).w).join("」「")}」${miss.length > 3 ? "など" : ""}は、明日の復習に入ります。` : "すべて正解です。間隔をあけて、忘れたころにもう一度出題します。") + `これまでに書けた語は${all}語です。`;
    acts = btn("r-more", "続けてもう1回", "go") + (miss.length ? btn("r-miss", `まだの${miss.length}語だけ練習`) : "");
  }
  save(); go("result");
  $("result").innerHTML = `<section class="sum"><h1>${head}</h1><p>${sub}</p><div class="acts">${acts}${btn("r-home", "ホームへ")}</div></section>
    <section class="band">${extra}<div class="head"><h2>今回の字</h2><p>朱色はお手本です。押すと意味と筆順を確認できます。</p></div><div class="gallery">${main.map(x => {
      const w = byA.get(x.a), ink = x.r.ink ? unpackInk(x.r.ink) : w.chars.map(() => []), oks = x.r.self ? w.chars.map(() => x.r.ok) : x.r.each;
      return `<button data-w="${w.a}">${ownMarked(w, ink, oks)}<span><b>${esc(w.w)}</b>　${w.y}${w.o}</span></button>`; }).join("")}</div></section>`;
}
let again = () => {};
$("result").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.w) return openCard(byA.get(b.dataset.w));
  if (b.id === "r-home") go("home"); if (b.id === "r-today") startToday(); if (b.id === "r-more") again();
  if (b.id === "r-miss") begin("miss", last.q.filter((q, k) => !q.re && !last.res[k].ok).map(q => byA.get(q.a)));
});

/* ---------- ホーム ---------- */
const startToday = () => { again = startToday; begin("today", dailySet(+db.set.size)); };
const startPool = pool => { const f = () => begin("pool", choose(pool, +db.set.size)); again = f; f(); };
function startDiag() { again = startToday; begin("diag", LV.flatMap((_, l) => shuffle(ALL.filter(w => w.l === l && w.chars.length === 2)).slice(0, 2))); }
$("today").onclick = startToday; $("diag").onclick = startDiag;
$("resume").onclick = () => { const s = db.ses; if (!s) return; S = { ...s, hint: 0 }; again = startToday; go("drill"); ask(); };
const sq = w => ["", "a", "b"][state(w)];
function home() {
  const t = dayNo(today()), end = dayNo(db.set.entry), left = end - t, rest = ALL.filter(w => state(w) !== 2).length, due = ALL.filter(w => db.rec[w.a] && db.rec[w.a].d <= t).length;
  const [, m, d] = db.set.entry.split("-").map(Number);
  $("count").textContent = left > 0 ? `入社まで、あと${left}日` : "今日も一語、手で書く";
  $("pace").textContent = (!rest ? "全語が書けるようになりました。復習で定着させましょう。" : left > 0 ? `残りは${rest}語。1日${Math.ceil(rest / left)}語ずつ書けるようにすると、${m}月${d}日に間に合います。` : `残りは${rest}語です。`) + (due ? `今日の復習は${due}語です。` : "");
  $("today").textContent = `今日の${db.set.size}問をはじめる`; $("resume").hidden = !(db.ses && db.ses.i < db.ses.q.length);
  const s0 = Math.min(dayNo(db.first), t), span = left > 0 ? Math.min(end - s0, 400) : 0, did = new Set(Object.keys(db.days).map(dayNo));
  $("days").innerHTML = Array.from({ length: span }, (_, k) => `<i class="${did.has(s0 + k) ? "on" : ""}${s0 + k === t ? " now" : ""}"></i>`).join("");
  $("days").setAttribute("aria-label", `入社までの日数を表すマス。練習した日は${did.size}日`); $("daysnote").textContent = span ? "マス一つが一日。練習した日が埋まります。" : "";
  $("levels").innerHTML = LV.map(([n, d], l) => { const ws = ALL.filter(w => w.l === l), k = ws.filter(w => state(w) === 2).length; return `<button data-l="${l}" aria-label="${n}、${d}、${ws.length}語中${k}語が書ける"><strong>${n}</strong><small>${d}</small><div class="map">${ws.map(w => `<i class="${sq(w)}"></i>`).join("")}</div><span class="num">${k} / ${ws.length}語</span></button>`; }).join("");
  $("scenes").innerHTML = Object.entries(SC).map(([g, [n, d]]) => { const ws = ALL.filter(w => w.g === g), k = ws.filter(w => state(w) === 2).length, ex = ws.filter(w => w.chars.length === 2 && w.l > 1).slice(0, 4); return `<button data-g="${g}"><strong>${n}</strong><em>${k} / ${ws.length}語</em><span>${d}</span><q>${ex.map(w => w.a).join("　")}</q></button>`; }).join("");
}
$("levels").onclick = e => { const b = e.target.closest("button"); if (b) startPool(ALL.filter(w => w.l === +b.dataset.l)); };
$("scenes").onclick = e => { const b = e.target.closest("button"); if (b) startPool(ALL.filter(w => w.g === b.dataset.g)); };

// ホームの一語: 一字目はお手本が書き、二字目を続けて書いてもらう
const TRY = ["把握", "懸念", "貢献", "契約", "締結", "進捗", "真摯", "慎重", "承諾", "掲載", "徹底", "円滑", "概要", "恐縮"].map(a => byA.get(a)).filter(Boolean);
const tryW = TRY[dayNo(today()) % TRY.length];
const tryBoard = new Board($("tryboard"), () => { $("trycheck").disabled = !ready || !tryBoard.strokes.length; });
function tryReset() {
  tryBoard.setWord(tryW); $("tryq").innerHTML = question(tryW); $("trycheck").disabled = true; $("trycheck").textContent = "答え合わせ";
  if (!ready) return showLoad(); $("trymsg").textContent = "続きの一字を、右のマスに書いてください。";
  tryBoard.svg.innerHTML = tryBoard.group(0, Recog.template(tryW.chars[0]).paths.map(d => `<path class="demo" d="${d}"/>`).join("")); play(tryBoard.svg, 190);
}
$("tryclear").onclick = tryReset;
$("trycheck").onclick = () => {
  if (tryBoard.lock) return startToday();
  const ink = tryBoard.ink(); let j = Recog.judge(tryW.chars[1], ink[1], false); const two = ink[0].length > 0 && j.verdict === "blank" ? "右のマスに書いてください。" : "";
  if (two) { $("trymsg").textContent = two; return; }
  tryBoard.lock = true; const first = tryBoard.group(0, Recog.template(tryW.chars[0]).paths.map(d => `<path class="demo" d="${d}"/>`).join(""));
  J = [{ verdict: "ok" }, j]; const msg = advice(tryW).find(a => !a[1]); tryBoard.mark(J);
  tryBoard.svg.firstChild.outerHTML = first; $("trymsg").textContent = j.verdict === "ok" ? `正解です。「${tryW.a}」は${tryW.n.split("。")[0]}。` : msg[0]; $("trycheck").textContent = `このまま${db.set.size}問`;
};

/* ---------- 単語帳 ---------- */
const F = { l: new Set(), g: new Set(), s: new Set() };
const chips = (id, key, items) => { $(id).innerHTML = items.map(([v, t]) => `<button data-v="${v}" aria-pressed="false">${t}</button>`).join(""); $(id).onclick = e => { const b = e.target.closest("button"); if (!b) return; const v = b.dataset.v; F[key].has(v) ? F[key].delete(v) : F[key].add(v); b.setAttribute("aria-pressed", String(F[key].has(v))); list(); }; };
chips("flv", "l", LV.map((l, i) => [String(i), l[0]])); chips("fsc", "g", Object.entries(SC).map(([k, v]) => [k, v[0]])); chips("fst", "s", [["0", "まだ書いていない"], ["1", "練習中"], ["2", "書ける"]]);
let shown = [];
function list() {
  const q = $("find").value.trim();
  shown = ALL.filter(w => (!F.l.size || F.l.has(String(w.l))) && (!F.g.size || F.g.has(w.g)) && (!F.s.size || F.s.has(String(state(w)))) && (!q || (w.w + w.y + w.o + w.n + kata(w.y)).includes(q)));
  $("hits").textContent = shown.length + "語"; $("pickgo").textContent = `この中から${Math.min(shown.length, +db.set.size)}問`; $("pickgo").disabled = !shown.length;
  $("list").innerHTML = shown.map(w => `<button data-w="${w.a}"><i class="${sq(w)}"></i><b>${esc(w.w)}</b><span>${w.y}${w.o}</span></button>`).join("") || '<p class="none">当てはまる語がありません。条件を減らしてください。</p>';
}
$("find").oninput = list; $("pickgo").onclick = () => startPool([...shown]);
$("list").onclick = e => { const b = e.target.closest("button"); if (b) openCard(byA.get(b.dataset.w)); };
function openCard(w) {
  const r = db.rec[w.a], n = w.chars.length, dlg = $("card");
  dlg.innerHTML = `<div class="show"><svg viewBox="0 0 ${n * BOX} ${BOX}" role="img" aria-label="${w.a}のお手本">${ready ? w.chars.map((c, i) => `<g transform="translate(${i * BOX} 0)">${Recog.template(c).paths.map(d => `<path class="model" d="${d}"/>`).join("")}</g>`).join("") : ""}</svg></div>
    <div class="detail"><h3>${esc(w.w)}<span>${w.y}${w.o}</span></h3><p class="q">${filled(w)}</p><p>${esc(w.n)}</p><small>${LV[w.l][0].replace("〜", "")}相当、${SC[w.g][0]}。${r ? `${+r.n}回書いて${+r.k}回正解。` : "まだ書いていません。"}</small>${db.ink[w.a] ? `<div><small>前回の自分の字</small>${own(unpackInk(db.ink[w.a]))}</div>` : ""}
    <div class="acts">${btn("c-write", "この語を書く", "go")}${btn("c-play", "筆順を見る")}${btn("c-close", "閉じる")}</div></div>`;
  dlg.showModal();
}
$("card").onclick = e => {
  const dlg = $("card"), b = e.target.closest("button"); if (e.target === dlg) return dlg.close(); if (!b) return;
  if (b.id === "c-close") dlg.close(); if (b.id === "c-play") play(dlg.querySelector(".show svg"), 260);
  if (b.id === "c-write") { const a = dlg.querySelector("h3").firstChild.data, w = ALL.find(x => x.w === a); dlg.close(); again = startToday; begin("one", [w]); }
};

/* ---------- 設定 ---------- */
const FIELDS = ["entry", "size", "strict", "pen", "auto", "again", "left"];
function setup() { for (const k of FIELDS) { const e = $("s-" + k); if (e.type === "checkbox") e.checked = !!db.set[k]; else e.value = String(db.set[k]); } document.body.classList.toggle("left", !!db.set.left); }
$("form").addEventListener("change", e => { const k = e.target.id.slice(2), v = e.target.type === "checkbox" ? e.target.checked : k === "entry" ? (e.target.value || nextApril()) : +e.target.value; db.set[k] = v; if (k === "entry") { db.et = Date.now(); sync.touch("entry"); } save(); setup(); });
$("copy").onclick = async () => { const c = JSON.stringify({ kakeru: 1, rec: db.rec, days: db.days, start: db.start, first: db.first, entry: db.set.entry }); $("code").value = c; try { await navigator.clipboard.writeText(c); $("movemsg").textContent = "コピーしました。自分の字の画像は含まれません。"; } catch (e) { $("code").select(); $("movemsg").textContent = "上の欄のコードを選択してコピーしてください。"; } };
$("restore").onclick = () => {
  try {
    const c = JSON.parse($("code").value), date = /^\d{4}-\d\d-\d\d$/; if (c.kakeru !== 1) throw 0; let n = 0; const ids = [];
    // 今ある記録は消さず、語ごとに新しいほうを残す
    const live = t => db.wipe && t <= db.wipe ? Date.now() : t;
    for (const a in c.rec) if (byA.has(a)) { n++; if (sync.put("w:" + a, { ...c.rec[a], i: undefined, t: live(sync.stamp(c.rec[a])) })) ids.push("w:" + a); }
    for (const d in c.days) if (date.test(d) && !db.days[d]) { sync.put("d:" + d, { n: c.days[d], t: live(Date.parse(d)) }); ids.push("d:" + d); }
    if (db.start == null && c.start != null && sync.put("start", { v: c.start, t: Date.now() })) ids.push("start");
    if (!db.et && date.test(c.entry) && c.entry !== db.set.entry && sync.put("entry", { v: c.entry, t: Date.now() })) ids.push("entry");
    if (date.test(c.first) && c.first < db.first) db.first = c.first;
    save(); sync.touch(...ids); setup(); $("movemsg").textContent = `${n}語の記録を取り込みました。`;
  } catch (e) { $("movemsg").textContent = "コードを読み取れませんでした。先頭から末尾まで貼り付けてください。"; }
};
let wipeT = 0;
$("wipe").onclick = () => {
  const b = $("wipe"), label = "すべての記録を消す"; if (!wipeT) { b.textContent = sync.on() ? "もう一度押すと、同期中の全端末から消えます" : "もう一度押すと消えます"; wipeT = setTimeout(() => { wipeT = 0; b.textContent = label; }, 4000); return; }
  clearTimeout(wipeT); wipeT = 0; const { set, key, rev, et } = db; db = { ...fresh(), set, key, rev, et, wipe: Date.now() }; save(); sync.touch("wipe"); b.textContent = "消しました"; setTimeout(() => { b.textContent = label; }, 3000);
};

/* ---------- 端末間の同期 ---------- */
const refresh = () => { if (cur === "home") home(); if (cur === "words") list(); if (cur === "setup") setup(); };
const WHY = { offline: "通信できませんでした。記録はこの端末に残っています。次につながったときに同期します。", bad_key: "コードは英数字16文字です。もう一度確かめてください。", not_found: "このコードの記録が見つかりません。打ち間違いがないか確かめてください。", busy: "混み合っています。少し待ってからもう一度お試しください。" };
const standalone = navigator.standalone === true || matchMedia("(display-mode:standalone)").matches;
const ios = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
let syncS = "";
function syncView(s) {
  if (s !== undefined) syncS = s; if (!SYNC_URL) return;
  const on = sync.on(), at = db.synced ? new Date(db.synced) : null, when = at ? `${iso(at) === today() ? "" : at.getMonth() + 1 + "月" + at.getDate() + "日 "}${at.getHours()}:${String(at.getMinutes()).padStart(2, "0")}` : "";
  $("sync").hidden = false; $("sync-off").hidden = on; $("sync-on").hidden = !on; $("addhome").hidden = !ios || standalone;
  $("synccode").textContent = on ? sync.show(db.key) : "";
  $("syncstate").textContent = syncS === "sync" ? "同期しています…" : on && syncS && syncS !== "ok" ? WHY[syncS] || WHY.offline : when ? `最後の同期 ${when}` : "";
  $("syncnote").hidden = false; $("syncnote").textContent = !on ? "iPhoneとiPadで記録を共有する" : syncS === "sync" ? "同期しています…" : syncS && syncS !== "ok" ? "未同期の記録があります" : when ? `同期済み ${when}` : "同期の設定";
}
$("sync-new").onclick = async e => { e.target.disabled = true; await sync.create(); e.target.disabled = false; syncView(); };
$("sync-join").onclick = async e => { const b = e.target; b.disabled = true; $("joinmsg").textContent = "つないでいます…"; const r = await sync.join($("joincode").value); b.disabled = false; $("joinmsg").textContent = r === true ? "" : WHY[r] || WHY.offline; if (r === true) { $("joincode").value = ""; setup(); } syncS = r === true ? "ok" : ""; syncView(); };
$("sync-copy").onclick = async () => { try { await navigator.clipboard.writeText(sync.show(db.key)); $("syncstate").textContent = "コピーしました。もう一方の端末で貼り付けてください。"; } catch (e) { getSelection().selectAllChildren($("synccode")); $("syncstate").textContent = "コードを選択しました。コピーしてください。"; } };
$("sync-now").onclick = () => sync.run();
$("sync-leave").onclick = () => { sync.leave(); syncS = ""; syncView(); $("joinmsg").textContent = "この端末の同期をやめました。記録は残っています。"; };
document.addEventListener("visibilitychange", () => { sync.run(); });
addEventListener("online", () => sync.run());
if ("serviceWorker" in navigator && /(\.github\.io|^localhost)$/.test(location.hostname)) navigator.serviceWorker.register("sw.js").catch(() => {});

/* ---------- 画面の切り替え ---------- */
let cur = null;
function go(v) {
  if (cur === v && v !== "home") return; cur = v;
  for (const m of document.querySelectorAll(".view")) m.hidden = m.id !== v;
  document.body.classList.toggle("drilling", v === "drill");
  for (const a of document.querySelectorAll(".top nav a")) a.hash === "#" + v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  if (v === "home") { home(); if (location.hash && location.hash !== "#home") history.replaceState(null, "", "#home"); }
  if (v === "words") list(); if (v === "setup") setup();
  if (v === "drill" || v === "result") { try { history.replaceState(null, "", "#" + v); } catch (e) {} }
  scrollTo(0, 0);
}
const route = () => { const h = location.hash.slice(1); if (h === cur) return; if (cur === "drill") S = null; go(["words", "setup"].includes(h) ? h : "home"); };
addEventListener("hashchange", route);
const repaint = () => { board.draw(); tryBoard.draw(); };
new MutationObserver(repaint).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", repaint);

// 公開版の差し替えで開き直されても、書きかけの問題から続ける
const start = d => { setup(); route(); if (d && d.S && d.S.q && d.S.q.every(q => byA.has(q.a))) { S = d.S; again = startToday; go("drill"); ask(d.ink); } };
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => (S && phase === "write" ? { S, ink: board.strokes } : {}));
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
syncView(); sync.run();
tryReset(); loading.then(tryReset, () => { $("trymsg").textContent = "お手本を読み込めませんでした。通信を確認してページを開き直してください。"; });
}
