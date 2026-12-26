// 手書き照合: 書いた画と KanjiVG の画を突き合わせ、最も近い常用漢字と直すべき画を返す。
// 画は [[x,y],...] の配列。お手本の座標系は 327×327（KanjiVG の 109 を 3 倍）。
const Recog = (() => {
  const K = 10;                      // 1 画あたりの標本点
  const DB = new Map();              // 字 → {paths, n, pts(遅延)}
  const byCount = new Map();         // 画数 → [字]

  function load(rows) {
    for (const [ch, s] of rows) {
      const paths = s.split("|");
      DB.set(ch, { paths, n: paths.length, pts: null, f: null });
      if (!byCount.has(paths.length)) byCount.set(paths.length, []);
      byCount.get(paths.length).push(ch);
    }
  }

  // 相対 c だけで書かれたパスを折れ線にする
  function flatten(d) {
    const v = d.match(/-?\d+/g).map(Number);
    let x = v[0], y = v[1];
    const out = [[x, y]];
    for (let i = 2; i + 5 < v.length; i += 6) {
      const [a, b, c, e, f, g] = v.slice(i, i + 6);
      for (let k = 1; k <= 6; k++) {
        const t = k / 6, u = 1 - t, p = 3 * u * u * t, q = 3 * u * t * t, r = t * t * t;
        out.push([x + p * a + q * c + r * f, y + p * b + q * e + r * g]);
      }
      x += f; y += g;
    }
    return out;
  }

  function resample(pts, n = K) {
    const L = [0];
    for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = L[L.length - 1], out = [];
    if (!total) return Array.from({ length: n }, () => [pts[0][0], pts[0][1]]);
    for (let k = 0, j = 0; k < n; k++) {
      const t = total * k / (n - 1);
      while (j < L.length - 2 && L[j + 1] < t) j++;
      const s = L[j + 1] - L[j], r = s ? (t - L[j]) / s : 0;
      out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * r, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * r]);
    }
    return out;
  }

  // 字全体を 1×1 に収める変換。細長い字は無理に引き伸ばさない
  function frame(strokes) {
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (const s of strokes) for (const [x, y] of s) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
    const w = c - a, h = d - b, m = Math.max(w, h, 1e-6);
    return { cx: (a + c) / 2, cy: (b + d) / 2, sx: 1 / Math.max(w, m * .55), sy: 1 / Math.max(h, m * .55) };
  }
  const apply = (f, s) => s.map(([x, y]) => [(x - f.cx) * f.sx, (y - f.cy) * f.sy]);

  function template(ch) {
    const t = DB.get(ch);
    if (t && !t.f) { t.pts = t.paths.map(flatten); t.f = frame(t.pts); t.k = t.pts.map(s => apply(t.f, resample(s))); }
    return t;
  }

  const hyp = (x, y) => Math.sqrt(x * x + y * y);   // Math.hypot は遅い
  function dist(a, b) {
    let f = 0, r = 0;
    for (let i = 0; i < K; i++) {
      f += hyp(a[i][0] - b[i][0], a[i][1] - b[i][1]);
      r += hyp(a[i][0] - b[K - 1 - i][0], a[i][1] - b[K - 1 - i][1]);
    }
    // 向きの違いも見る（位置が近い別の画を取り違えないため）
    const ax = a[K - 1][0] - a[0][0], ay = a[K - 1][1] - a[0][1], bx = b[K - 1][0] - b[0][0], by = b[K - 1][1] - b[0][1];
    const v = hyp(ax - bx, ay - by), w = hyp(ax + bx, ay + by);
    f = f / K + v * .25; r = r / K + w * .25 + .06;
    return f <= r ? [f, 0] : [r, 1];
  }

  // ハンガリアン法（正方行列）
  function assign(c) {
    const n = c.length, u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1);
    for (let i = 1; i <= n; i++) {
      p[0] = i; let j0 = 0; const minv = new Float64Array(n + 1).fill(Infinity), used = new Uint8Array(n + 1);
      do {
        used[j0] = 1; const i0 = p[j0]; let d = Infinity, j1 = 0;
        for (let j = 1; j <= n; j++) if (!used[j]) {
          const cur = c[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
          if (minv[j] < d) { d = minv[j]; j1 = j; }
        }
        for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else minv[j] -= d;
        j0 = j1;
      } while (p[j0]);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const res = new Int32Array(n); for (let j = 1; j <= n; j++) res[p[j] - 1] = j - 1; return res;
  }

  const GAP = .34;                   // 相手のいない画の重み
  // 割り当てを解く前の下限。これが現在の上位より悪い字は計算を省く
  function bound(U, T, limit) {
    const m = U.length, n = T.length, N = Math.max(m, n); let sum = Math.max(0, N - m) * GAP;
    for (let i = 0; i < m; i++) {
      let lo = m > n ? GAP : 9;
      for (let j = 0; j < n && lo > 0; j++) {
        const a = U[i], b = T[j], x = a[4][0] - b[4][0], y = a[4][1] - b[4][1];
        if (Math.abs(x) + Math.abs(y) > lo * 3 + .5) continue;
        const d = dist(a, b)[0]; if (d < lo) lo = d;
      }
      sum += lo; if (sum / N > limit) return false;
    }
    return true;
  }
  function match(U, T) {
    const m = U.length, n = T.length, N = Math.max(m, n), C = [], R = [];
    for (let i = 0; i < N; i++) {
      C.push(new Float64Array(N)); R.push(new Uint8Array(N));
      for (let j = 0; j < N; j++) {
        if (i < m && j < n) { const [d, r] = dist(U[i], T[j]); C[i][j] = d; R[i][j] = r; } else C[i][j] = GAP;
      }
    }
    const a = assign(C); let sum = 0, worst = 0;
    for (let i = 0; i < N; i++) { const c = C[i][a[i]]; sum += c; if (i < m && a[i] < n && c > worst) worst = c; }
    return { cost: sum / N, worst, a, C, R, m, n };
  }

  const prep = strokes => { const f = frame(strokes); return strokes.map(s => apply(f, resample(s))); };

  // 近い字の順位表
  function rank(strokes, span = 2, top = 5, limit = 9) {
    const U = prep(strokes), out = [];
    for (const d of [0, -1, 1, -2, 2].filter(d => Math.abs(d) <= span))
      for (const ch of byCount.get(U.length + d) || []) {
        const T = template(ch).k;
        if (Math.abs(d) * GAP / Math.max(U.length, T.length) > limit || !bound(U, T, limit)) continue;
        const c = match(U, T).cost;
        if (c < limit) { out.push([ch, c]); out.sort((a, b) => a[1] - b[1]); if (out.length > top) out.pop(); if (out.length === top) limit = out[top - 1][1]; }
      }
    return out;
  }

  // 書いた字 strokes をお手本 ch として採点する
  // 返り値: verdict = ok | near | ng | blank、直すべき画（お手本を書いた字の位置に合わせた座標）など
  function judge(ch, strokes, strict = false) {
    const t = template(ch);
    strokes = strokes.filter(s => s.length);
    if (!strokes.length) return { verdict: "blank", missing: [], extra: [], off: [], look: null, order: null, fit: null };
    const uf = frame(strokes), U = strokes.map(s => apply(uf, resample(s)));
    let T = t.k, f = [1, 0, 1, 0], r = match(U, T);
    // 画の抜けで外枠がずれるため、対応の取れた画だけで位置と大きさを合わせ直す
    for (let it = 0; it < 3; it++) {
      const pr = []; for (let i = 0; i < r.m; i++) if (r.a[i] < r.n) pr.push([r.C[i][r.a[i]], i, r.a[i], r.R[i][r.a[i]]]);
      pr.sort((a, b) => a[0] - b[0]); const use = pr.slice(0, Math.max(2, Math.ceil(pr.length * .8))), nf = [];
      for (const ax of [0, 1]) {
        let n = 0, sx = 0, sy = 0, xx = 0, xy = 0;
        for (const [, i, j, rev] of use) for (let k = 0; k < K; k++) { const x = t.k[j][k][ax], y = U[i][rev ? K - 1 - k : k][ax]; n++; sx += x; sy += y; xx += x * x; xy += x * y; }
        const v = xx - sx * sx / n + n * .01, c = xy - sx * sy / n + n * .01, s = Math.min(1.45, Math.max(.6, c / v));
        nf.push(s, (sy - s * sx) / n);
      }
      f = nf; T = t.k.map(s => s.map(([x, y]) => [x * f[0] + f[1], y * f[2] + f[3]]));
      r = match(U, T);
    }
    const ink = [].concat(...strokes.map(s => apply(uf, resample(s, 28)))), mod = [].concat(...t.pts.map(s => apply(t.f, resample(s, 28)).map(([x, y]) => [x * f[0] + f[1], y * f[2] + f[3]])));
    const far = (s, cloud) => { let q = 0; for (const [x, y] of s) { let m = 9; for (const [a, b] of cloud) { const d = (a - x) * (a - x) + (b - y) * (b - y); if (d < m) m = d; } q += Math.sqrt(m); } return q / s.length; };
    const missing = [], extra = [], off = [], C1 = strict ? .055 : .07, C2 = strict ? .27 : .34;
    // 続け字の判定: 前後の画がお手本より明らかに長く、抜けた画の上まで伸びているか
    const len = s => { let q = 0; for (let k = 1; k < s.length; k++) q += hyp(s[k][0] - s[k - 1][0], s[k][1] - s[k - 1][1]); return q; };
    const joined = j => [j - 1, j + 1].some(p => {
      const u = p < 0 || p >= r.n ? -1 : r.a.indexOf(p);
      return u >= 0 && u < r.m && len(U[u]) > len(T[p]) + len(T[j]) * .35 && far(T[j], apply(uf, resample(strokes[u], 28))) < .13;
    });
    for (let i = 0; i < r.a.length; i++) {
      const j = r.a[i];
      if (i >= r.m) { if (far(T[j], ink) > C1 || !joined(j)) missing.push(j); }
      else if (j >= r.n) { if (far(U[i], mod) > C1) extra.push(i); }
      else if (r.C[i][j] > C2 && (r.C[i][j] > C2 * 1.7 || far(T[j], ink) > C1 || far(U[i], mod) > C1)) off.push([i, j]);
    }
    const base = match(U, t.k).cost, others = rank(strokes, 2, 1, base).filter(o => o[0] !== ch);
    const gap = others.length ? base - others[0][1] : 0, look = gap > (strict ? .006 : .012) ? others[0][0] : null;
    const bad = missing.length + extra.length + off.length, gapN = Math.abs(r.m - r.n);
    let verdict = "ok";
    if (r.cost > (strict ? .19 : .24) || bad > Math.max(1, r.n * .2) || gapN > Math.max(2, r.n * .3)) verdict = "ng";
    else if (bad || look) verdict = "near";
    if (look && gap > .05) verdict = "ng";
    // 書き順: 画数が合い、字形も合っているときだけ見る
    let order = null;
    if (r.m === r.n && !off.length) for (let i = 0; i < r.m; i++) if (r.a[i] !== i) { order = [i + 1, r.a[i] + 1]; break; }
    // お手本座標 → 書いた座標: x*sx+tx, y*sy+ty
    const sx = t.f.sx * f[0] / uf.sx, sy = t.f.sy * f[2] / uf.sy;
    const fit = [sx, (f[1] / uf.sx) + uf.cx - t.f.cx * sx, sy, (f[3] / uf.sy) + uf.cy - t.f.cy * sy];
    return { verdict, missing, extra, off, look, order, fit, cost: r.cost, m: r.m, n: r.n };
  }

  return { load, judge, DB, flatten, resample, template, rank, match, prep, frame, has: ch => DB.has(ch) };
})();
if (typeof module !== "undefined") module.exports = Recog;
