/* Quick Math Training: question generators.
   Plain script (no modules) so the app also works when index.html is opened from disk. */
(function () {
  'use strict';
  var QM = (window.QM = window.QM || {});

  // ---------- helpers ----------
  function R(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function clean(x) { var r = Math.round(x * 1e8) / 1e8; return r === 0 ? 0 : r; }
  function fmt(x) { return String(clean(x)); }
  function decimals(x) { var s = fmt(x), i = s.indexOf('.'); return i < 0 ? 0 : s.length - i - 1; }
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a; }
  function F(n, d) { if (d < 0) { n = -n; d = -d; } var g = gcd(n, d) || 1; return { n: n / g, d: d / g }; }
  function fstr(f) { return f.d === 1 ? String(f.n) : f.n + '/' + f.d; }
  function fval(f) { return f.n / f.d; }
  function terminating(d) { while (d % 2 === 0) d /= 2; while (d % 5 === 0) d /= 5; return d === 1; }
  function digits(n) { return String(Math.abs(Math.trunc(n))).length; }

  function numQ(prompt, value, tag, cat) {
    return { prompt: prompt, value: clean(value), answer: fmt(value), kind: 'num', tag: tag, cat: cat };
  }
  function fracQ(prompt, f, tag, cat) {
    if (f.d === 1) return numQ(prompt, f.n, tag, cat);
    return { prompt: prompt, value: fval(f), answer: fstr(f), frac: f, kind: 'frac', tag: tag, cat: cat };
  }

  // ---------- generators by operation ----------
  var G = {};

  G.add = function (s) {
    var a = R(s.addMin, s.addMax), b = R(s.addMin, s.addMax);
    return numQ(a + ' + ' + b, a + b, 'Addition', 'add');
  };
  G.sub = function (s) {
    var a = R(s.addMin, s.addMax), b = R(s.addMin, s.addMax);
    return numQ((a + b) + ' − ' + a, b, 'Subtraction', 'sub');
  };
  G.mul = function (s) {
    var a = R(s.mulAMin, s.mulAMax), b = R(s.mulBMin, s.mulBMax);
    var d = [digits(a), digits(b)].sort();
    return numQ(a + ' × ' + b, a * b, 'Multiplication ' + d[0] + 'd × ' + d[1] + 'd', 'mul');
  };
  G.div = function (s) {
    var a = Math.max(2, R(s.mulAMin, s.mulAMax)), b = R(s.mulBMin, s.mulBMax);
    return numQ((a * b) + ' ÷ ' + a, b, 'Division by ' + digits(a) + '-digit', 'div');
  };

  G.dec = function () {
    var t = R(0, 3), a, b;
    if (t === 0) {
      a = R(101, 9999) / 100; b = R(101, 9999) / 100;
      return numQ(fmt(a) + ' + ' + fmt(b), a + b, 'Decimal + −', 'dec');
    }
    if (t === 1) {
      a = R(101, 9999) / 100; b = R(101, 9999) / 100;
      if (a < b) { var t2 = a; a = b; b = t2; }
      return numQ(fmt(a) + ' − ' + fmt(b), a - b, 'Decimal + −', 'dec');
    }
    if (t === 2) {
      a = R(11, 99) / 10; b = Math.random() < 0.5 ? R(2, 9) : R(2, 9) / 10;
      return numQ(fmt(a) + ' × ' + fmt(b), a * b, 'Decimal ×', 'dec');
    }
    var ans = R(11, 99) / 10;
    b = Math.random() < 0.5 ? R(2, 9) : R(2, 9) / 10;
    return numQ(fmt(ans * b) + ' ÷ ' + fmt(b), ans, 'Decimal ÷', 'dec');
  };

  var DEN = [2, 3, 4, 5, 6, 8, 9, 10, 12];
  function properF() { var d = pick(DEN); return F(R(1, d - 1), d); }
  G.frac = function () {
    var t = R(0, 4), a, b;
    if (t === 0 || t === 1) {
      a = properF(); b = properF();
      if (t === 1) {
        if (fval(a) === fval(b)) b = F(b.n, b.d + 1);
        if (fval(a) < fval(b)) { var tmp = a; a = b; b = tmp; }
        return fracQ(fstr(a) + ' − ' + fstr(b), F(a.n * b.d - b.n * a.d, a.d * b.d), 'Fraction + −', 'frac');
      }
      return fracQ(fstr(a) + ' + ' + fstr(b), F(a.n * b.d + b.n * a.d, a.d * b.d), 'Fraction + −', 'frac');
    }
    if (t === 2) {
      a = properF(); b = properF();
      if (Math.random() < 0.5) return fracQ(fstr(a) + ' × ' + fstr(b), F(a.n * b.n, a.d * b.d), 'Fraction × ÷', 'frac');
      return fracQ(fstr(a) + ' ÷ ' + fstr(b), F(a.n * b.d, a.d * b.n), 'Fraction × ÷', 'frac');
    }
    if (t === 3) {
      var d = pick([4, 5, 8, 16, 20, 25, 40]);
      var f = F(R(1, d - 1), d);
      return numQ(fstr(f) + ' as a decimal', fval(f), 'Fraction → decimal', 'frac');
    }
    a = properF();
    var N = a.d * R(2, 20);
    return numQ(fstr(a) + ' of ' + N, (a.n * N) / a.d, 'Fraction of a number', 'frac');
  };

  G.pct = function () {
    var t = R(0, 2), p, n, m;
    if (t === 0) {
      p = pick([1, 2.5, 5, 10, 12.5, 15, 20, 25, 30, 40, 45, 60, 75, 80, 120, 150]);
      n = R(2, 60) * pick([2, 4, 5, 10]);
      return numQ(fmt(p) + '% of ' + n, (p * n) / 100, 'Percent of a number', 'pct');
    }
    if (t === 1) {
      p = pick([5, 10, 15, 20, 25, 40, 50, 60, 75, 80, 125, 150]);
      m = R(2, 40) * pick([4, 10, 20]);
      return numQ(fmt((p * m) / 100) + ' is what % of ' + m, p, 'What percent', 'pct');
    }
    n = R(2, 50) * pick([4, 10, 20]);
    p = pick([5, 10, 15, 20, 25, 30, 40, 50]);
    var up = Math.random() < 0.5;
    return numQ(n + (up ? ' increased' : ' decreased') + ' by ' + p + '%', n * (1 + (up ? p : -p) / 100), 'Percent change', 'pct');
  };

  G.miss = function () {
    var t = R(0, 3), a, b;
    if (t === 0) {
      a = R(11, 99); b = R(11, 49) / 10;
      return numQ(a + ' × ? = ' + fmt(a * b), b, 'Missing operand ×', 'miss');
    }
    if (t === 1) {
      a = R(10, 999); b = R(10, 999);
      return numQ('? + ' + a + ' = ' + (a + b), b, 'Missing operand + −', 'miss');
    }
    if (t === 2) {
      a = R(10, 999); b = R(10, 999);
      return numQ((a + b) + ' − ? = ' + a, b, 'Missing operand + −', 'miss');
    }
    var d = R(2, 12), q = R(3, 99);
    return numQ((d * q) + ' ÷ ? = ' + q, d, 'Missing operand ÷', 'miss');
  };

  // Number sequences: find the next term.
  function seqQ(terms, next, fam) {
    return { prompt: terms.join(', ') + ', ?', value: next, answer: fmt(next), kind: 'num', tag: 'Sequence: ' + fam, cat: 'seq' };
  }
  var SEQ = {
    arithmetic: function () {
      var a = R(1, 60), d = pick([-9, -7, -6, -4, -3, 3, 4, 6, 7, 8, 9, 11, 12, 13, 15, 17]), t = [];
      for (var i = 0; i < 5; i++) t.push(a + i * d);
      return seqQ(t, a + 5 * d, 'arithmetic');
    },
    geometric: function () {
      var a = R(1, 6), r = R(2, 4), t = [a];
      for (var i = 1; i < 5; i++) t.push(t[i - 1] * r);
      return seqQ(t, t[4] * r, 'geometric');
    },
    'second differences': function () {
      var a = R(1, 30), d = R(1, 6), dd = R(1, 5), t = [a];
      for (var i = 1; i < 6; i++) { t.push(t[i - 1] + d); d += dd; }
      return seqQ(t.slice(0, 5), t[5], 'second differences');
    },
    'alternating operations': function () {
      var x = R(1, 9), y = R(2, 3), t = [R(1, 9)];
      for (var i = 1; i < 7; i++) t.push(i % 2 ? t[i - 1] + x : t[i - 1] * y);
      return seqQ(t.slice(0, 6), t[6], 'alternating operations');
    },
    'alternating differences': function () {
      var x = R(4, 12), y = R(1, x - 1), t = [R(1, 30)];
      for (var i = 1; i < 8; i++) t.push(i % 2 ? t[i - 1] + x : t[i - 1] - y);
      return seqQ(t.slice(0, 7), t[7], 'alternating differences');
    },
    interleaved: function () {
      var a = R(1, 20), d1 = R(2, 9), b = R(20, 60), d2 = -R(1, 6), t = [];
      for (var i = 0; i < 8; i++) t.push(i % 2 ? b + ((i - 1) / 2) * d2 : a + (i / 2) * d1);
      return seqQ(t.slice(0, 7), t[7], 'interleaved');
    },
    fibonacci: function () {
      var t = [R(1, 9), R(1, 9)];
      for (var i = 2; i < 7; i++) t.push(t[i - 1] + t[i - 2]);
      return seqQ(t.slice(0, 6), t[6], 'Fibonacci-like');
    },
    powers: function () {
      var cube = Math.random() < 0.35, n0 = R(1, cube ? 4 : 8), k = R(-5, 5), t = [];
      for (var i = 0; i < 6; i++) t.push(Math.pow(n0 + i, cube ? 3 : 2) + k);
      return seqQ(t.slice(0, 5), t[5], cube ? 'cubes' : 'squares');
    },
    'multiply and add': function () {
      var m = R(2, 3), c = pick([-3, -2, -1, 1, 2, 3, 4, 5]), t = [R(1, 5)];
      for (var i = 1; i < 6; i++) t.push(t[i - 1] * m + c);
      return seqQ(t.slice(0, 5), t[5], 'multiply and add');
    }
  };
  var SEQ_KEYS = Object.keys(SEQ);
  G.seq = function () { return SEQ[pick(SEQ_KEYS)](); };

  // ---------- multiple choice ----------
  function numDistractors(v) {
    var dp = decimals(v), u = Math.pow(10, -dp), out = [], cv = clean(v);
    function add(x) {
      x = clean(x);
      if (cv >= 0 && x < 0) return;
      if (x === cv || !isFinite(x)) return;
      out.push(fmt(x));
    }
    [1, 2, 3].forEach(function (k) { add(v + k * u); add(v - k * u); });
    add(v + 10 * u); add(v - 10 * u);
    if (Math.abs(v) >= 100 && dp === 0) { add(v + 100); add(v - 100); }
    var s = fmt(v).split(''), idx = [];
    s.forEach(function (c, i) { if (/\d/.test(c)) idx.push(i); });
    if (idx.length >= 2) {
      var i = idx[idx.length - 2], j = idx[idx.length - 1], c2 = s.slice();
      var tmp = c2[i]; c2[i] = c2[j]; c2[j] = tmp;
      add(parseFloat(c2.join('')));
    }
    if (dp > 0) { add(v * 10); add(v / 10); }
    return out;
  }
  function fracDistractors(f) {
    var cands = [F(f.n + 1, f.d), F(f.n, f.d + 1), F(f.n * 2, f.d + 1), F(f.d, f.n)];
    if (f.n > 1) cands.push(F(f.n - 1, f.d));
    if (f.d > 2) cands.push(F(f.n, f.d - 1));
    var out = [];
    cands.forEach(function (c) { if (c.d > 0 && fval(c) !== fval(f)) out.push(fstr(c)); });
    return out;
  }
  QM.mcOptions = function (q, n) {
    var opts = [q.answer], seen = {};
    seen[q.answer] = 1;
    var cands = shuffle(q.kind === 'frac' ? fracDistractors(q.frac) : numDistractors(q.value));
    for (var i = 0; i < cands.length && opts.length < n; i++) {
      if (!seen[cands[i]]) { seen[cands[i]] = 1; opts.push(cands[i]); }
    }
    var k = 4;
    while (opts.length < n) {
      var x = fmt(q.value + k * (k % 2 ? 1 : -1));
      if (!seen[x]) { seen[x] = 1; opts.push(x); }
      k++;
    }
    return shuffle(opts);
  };

  // ---------- answer checking ----------
  QM.parseAnswer = function (str) {
    var s = String(str).trim().replace(/−/g, '-').replace(/,/g, '.').replace(/\s+/g, '');
    if (!s) return null;
    if (s.indexOf('/') >= 0) {
      var parts = s.split('/');
      if (parts.length !== 2) return null;
      var n = QM.parseAnswer(parts[0]), d = QM.parseAnswer(parts[1]);
      if (n === null || d === null || d === 0) return null;
      return n / d;
    }
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
    return parseFloat(s);
  };
  QM.check = function (q, str) {
    var x = QM.parseAnswer(str);
    if (x === null) return false;
    if (Math.abs(x - q.value) < 1e-6) return true;
    // 1/3 typed as 0.33 is fine when the fraction has no exact decimal
    if (q.kind === 'frac' && !terminating(q.frac.d)) {
      var dp = (String(str).split(/[.,]/)[1] || '').length;
      if (dp >= 2 && Math.abs(x - q.value) < 0.006) return true;
    }
    return false;
  };

  // ---------- session generator ----------
  QM.OPS = {
    add: 'Addition', sub: 'Subtraction', mul: 'Multiplication', div: 'Division',
    dec: 'Decimals', frac: 'Fractions', pct: 'Percentages', miss: 'Missing operand (66 × ? = 138.6)', seq: 'Number sequences'
  };
  QM.makeGenerator = function (s) {
    var ops = [], total = 0;
    Object.keys(s.ops || {}).forEach(function (k) {
      var w = Number(s.ops[k]) || 0;
      if (w > 0 && G[k]) { ops.push([k, w]); total += w; }
    });
    if (!ops.length) { ops = [['add', 1]]; total = 1; }
    var last = '';
    return function () {
      var q, tries = 0;
      do {
        var r = Math.random() * total, k = ops[0][0];
        for (var i = 0; i < ops.length; i++) { r -= ops[i][1]; if (r < 0) { k = ops[i][0]; break; } }
        q = G[k](s);
        tries++;
      } while (q.prompt === last && tries < 5);
      last = q.prompt;
      return q;
    };
  };

  QM._util = { R: R, pick: pick, shuffle: shuffle, fmt: fmt, F: F, G: G };
})();
