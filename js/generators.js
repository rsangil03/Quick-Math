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
  // Families follow the patterns reported for Flow Traders, IMC and Optiver sequence tests.
  // Each family has a level (1 easy, 2 medium, 3 hard); gen(L) also scales numbers with the level L.
  // s.seqLevel: 1, 2 or 3 = that level; 0 = mixed; 4 = ramp (starts easy, ends hard, like IMC).
  function seqAlts(t, next) {
    // plausible wrong answers: the "obvious" rules that this sequence does not follow
    var n = t.length, a = t[n - 1], b = t[n - 2], c = t[n - 3], out = [];
    if (typeof a !== 'number' || typeof b !== 'number') return out;
    out.push(a + (a - b));
    if (typeof c === 'number') out.push(a + 2 * (a - b) - (b - c));
    if (b !== 0 && (a * a) % b === 0) out.push((a * a) / b);
    out.push(a + b);
    out.push(next + (a - b), next - (a - b));
    return out.filter(function (x) { return isFinite(x) && clean(x) !== clean(next) && (next < 0 || x >= 0) && t.indexOf(x) < 0; }).map(fmt);
  }
  function seqQ(terms, next, fam) {
    var shown = terms.map(function (x) { return typeof x === 'number' ? fmt(x) : fstr(x); }).join(', ') + ', ?';
    var q;
    if (typeof next === 'number') q = { prompt: shown, value: clean(next), answer: fmt(next), kind: 'num' };
    else if (next.d === 1) q = { prompt: shown, value: next.n, answer: String(next.n), kind: 'num' };
    else q = { prompt: shown, value: fval(next), answer: fstr(next), frac: next, kind: 'frac' };
    q.tag = 'Sequence: ' + fam; q.cat = 'seq';
    if (q.kind === 'num') q.alts = seqAlts(terms, q.value);
    return q;
  }
  function run(t0, n, step) { var t = [t0]; for (var i = 1; i < n; i++) t.push(step(t[i - 1], i, t)); return t; }
  function last(t, k) { return seqQ(t.slice(0, t.length - 1), t[t.length - 1], k); }
  var PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107, 109, 113];
  function digitSum(n) { return String(Math.abs(n)).split('').reduce(function (a, c) { return a + +c; }, 0); }
  function digitProd(n) { return String(Math.abs(n)).split('').reduce(function (a, c) { return +c ? a * +c : a; }, 1); }
  function sign() { return Math.random() < 0.5 ? 1 : -1; }

  var SEQ = {
    // ---- level 1 ----
    arithmetic: { lv: 1, gen: function (L) {
      var a = L === 3 ? R(100, 999) : R(1, 60);
      var d = L === 1 ? R(2, 9) * (Math.random() < 0.8 ? 1 : -1) : L === 2 ? pick([-9, -7, -6, -4, 6, 7, 8, 9, 11, 12, 13, 15, 17]) : R(13, 97) * sign();
      return last(run(a, 6, function (x) { return x + d; }), 'arithmetic');
    } },
    geometric: { lv: 1, gen: function (L) {
      var r = L === 1 ? R(2, 3) : L === 2 ? R(2, 4) : pick([2, 3, 4, 5, -2, -3]), a = R(1, L === 3 ? 9 : 5);
      if (L > 1 && Math.random() < 0.35 && r > 0) { // shrinking: ÷ r each time, all whole numbers
        var top = a * Math.pow(r, 5);
        return last(run(top, 6, function (x) { return x / r; }), 'geometric (÷)');
      }
      return last(run(a, 6, function (x) { return x * r; }), 'geometric');
    } },
    squares: { lv: 1, gen: function (L) {
      var cube = L > 1 && Math.random() < 0.35, n0 = cube ? R(1, L === 3 ? 6 : 4) : R(1, L === 3 ? 15 : 8), k = L === 1 ? R(-2, 2) : R(-5, 5);
      var t = []; for (var i = 0; i < 6; i++) t.push(Math.pow(n0 + i, cube ? 3 : 2) + k);
      return last(t, cube ? 'cubes' : 'squares');
    } },
    fibonacci: { lv: 1, gen: function (L) {
      var m = L === 1 ? 9 : L === 2 ? 20 : 60, t = [R(1, m), R(1, m)];
      for (var i = 2; i < 7; i++) t.push(t[i - 1] + t[i - 2]);
      return last(t, 'Fibonacci-like');
    } },
    halving: { lv: 1, gen: function (L) {
      var r = L === 1 ? 2 : pick([2, 2, 3, 4]), c = pick(r === 2 ? [1, 3, 5] : [1, 2]), top = c * Math.pow(r, R(1, 3));
      var t = [], f = F(top, 1); for (var i = 0; i < 7; i++) { t.push(f); f = F(f.n, f.d * r); }
      return seqQ(t.slice(0, 6), t[6], 'dividing into fractions');
    } },
    triangular: { lv: 1, gen: function (L) {
      var n0 = R(1, L === 1 ? 4 : 9), k = L === 1 ? 0 : R(-4, 6), t = [];
      for (var i = 0; i < 6; i++) { var n = n0 + i; t.push(n * (n + 1) / 2 + k); }
      return last(t, 'triangular numbers');
    } },

    // ---- level 2 ----
    'second differences': { lv: 2, gen: function (L) {
      var a = R(1, 30), d = R(1, 6), dd = L === 3 ? R(3, 9) * sign() : R(1, 5);
      return last(run(a, 6, function (x, i) { var y = x + d; d += dd; return y; }), 'second differences');
    } },
    'alternating operations': { lv: 2, gen: function (L) {
      var x = R(1, 9), y = L === 3 ? R(2, 4) : R(2, 3);
      return last(run(R(1, 9), 7, function (v, i) { return i % 2 ? v + x : v * y; }), 'alternating operations');
    } },
    'alternating differences': { lv: 2, gen: function (L) {
      var x = L === 3 ? R(10, 40) : R(4, 12), y = R(1, x - 1);
      return last(run(R(1, 30), 8, function (v, i) { return i % 2 ? v + x : v - y; }), 'alternating differences');
    } },
    interleaved: { lv: 2, gen: function (L) {
      var a = R(1, 20), d1 = R(2, 9), b = R(20, 60), d2 = -R(1, 6), geo = L === 3 && Math.random() < 0.5, b0 = R(1, 5), r = R(2, 3), t = [];
      for (var i = 0; i < 8; i++) {
        var j = Math.floor(i / 2);
        t.push(i % 2 ? (geo ? b0 * Math.pow(r, j) : b + j * d2) : a + j * d1);
      }
      return last(t, 'interleaved');
    } },
    'multiply and add': { lv: 2, gen: function (L) {
      var m = L === 3 ? R(2, 4) : R(2, 3), c = L === 3 ? R(-9, 9) || 1 : pick([-3, -2, -1, 1, 2, 3, 4, 5]);
      return last(run(R(1, 5), 6, function (x) { return x * m + c; }), 'multiply and add');
    } },
    primes: { lv: 2, gen: function (L) {
      var i0 = R(0, L === 3 ? 18 : 6), m = L === 3 ? pick([1, 2, 3]) : 1, k = R(-3, 3), t = [];
      for (var i = 0; i < 6; i++) t.push(PRIMES[i0 + i] * m + k);
      return last(t, 'primes');
    } },
    'growing multipliers': { lv: 2, gen: function (L) {
      var k0 = L === 3 ? R(1, 3) : 1, a = R(1, L === 3 ? 4 : 3);
      if (Math.random() < 0.4) { // ÷1, ÷2, ÷3 … from a factorial-sized start
        var top = a; for (var j = k0; j < k0 + 5; j++) top *= j;
        return last(run(top, 6, function (x, i) { return x / (k0 + i - 1); }), 'growing divisors');
      }
      return last(run(a, 6, function (x, i) { return x * (k0 + i); }), 'growing multipliers');
    } },
    'three-step cycle': { lv: 2, gen: function (L) {
      var a = R(1, 9), b = L === 3 ? R(2, 3) : 2, c = R(1, 9), ops = shuffle([
        function (x) { return x + a; }, function (x) { return x * b; }, function (x) { return x - c; }]);
      return last(run(R(1, 9), 8, function (x, i) { return ops[(i - 1) % 3](x); }), 'three-step cycle');
    } },
    'fraction patterns': { lv: 2, gen: function (L) {
      var k = R(1, 6), v = L === 3 ? R(0, 3) : R(0, 1), t = [];
      for (var i = 0; i < 6; i++) {
        var n = k + i;
        t.push(v === 0 ? F(n, n + 1) : v === 1 ? F(n, 2 * n + 1) : v === 2 ? F(n, n * n + 1) : F(2 * n - 1, 2 * n + 1));
      }
      return seqQ(t.slice(0, 5), t[5], 'fraction patterns');
    } },
    'digit sums': { lv: 2, gen: function (L) {
      var prod = L === 3 && Math.random() < 0.4;
      return last(run(R(10, L === 3 ? 199 : 60), 6, function (x) { return x + (prod ? digitProd(x) : digitSum(x)); }), prod ? 'add the digit product' : 'add the digit sum');
    } },
    'powers of 2': { lv: 2, gen: function (L) {
      var v = L === 3 ? R(0, 3) : 0, k = R(-3, 3), n0 = R(0, 3), t = [];
      for (var i = 0; i < 6; i++) {
        var n = n0 + i;
        t.push(v === 0 ? Math.pow(2, n) + k : v === 1 ? Math.pow(2, n) + n : v === 2 ? Math.pow(2, n) - n : n * Math.pow(2, n));
      }
      return last(t, ['2ⁿ + k', '2ⁿ + n', '2ⁿ − n', 'n · 2ⁿ'][v]);
    } },
    'n(n+1)': { lv: 2, gen: function (L) {
      var v = L === 3 ? R(0, 2) : R(0, 1), n0 = R(1, 6), t = [];
      for (var i = 0; i < 6; i++) {
        var n = n0 + i;
        t.push(v === 0 ? n * (n + 1) : v === 1 ? n * (n + 2) : n * (n + 1) * (n + 2));
      }
      return last(t, ['n(n+1)', 'n(n+2)', 'n(n+1)(n+2)'][v]);
    } },

    // ---- level 3 ----
    'growing differences': { lv: 3, gen: function () {
      var r = R(2, 3), d = R(1, 4) * sign(), a = R(1, 40);
      return last(run(a, 6, function (x) { var y = x + d; d *= r; return y; }), 'differences ×' + r);
    } },
    'square differences': { lv: 3, gen: function () {
      var cube = Math.random() < 0.3, a = R(1, 30), j0 = R(1, 3);
      return last(run(a, 6, function (x, i) { return x + Math.pow(j0 + i - 1, cube ? 3 : 2); }), cube ? 'differences are cubes' : 'differences are squares');
    } },
    'prime differences': { lv: 3, gen: function () {
      var i0 = R(0, 3), a = R(1, 30);
      return last(run(a, 7, function (x, i) { return x + PRIMES[i0 + i - 1]; }), 'differences are primes');
    } },
    'growing operations': { lv: 3, gen: function () {
      var addFirst = Math.random() < 0.6;
      return last(run(R(1, 5), 7, function (x, i) { return (i % 2 === 1) === addFirst ? x + i : x * i; }), addFirst ? '+1, ×2, +3, ×4 …' : '×1, +2, ×3, +4 …');
    } },
    recurrences: { lv: 3, gen: function () {
      var v = R(0, 3), t;
      if (v === 0) { t = [R(0, 3), R(1, 3), R(1, 4)]; for (var i = 3; i < 8; i++) t.push(t[i - 1] + t[i - 2] + t[i - 3]); return last(t, 'sum of previous three'); }
      if (v === 1) { t = [R(1, 4), R(1, 5)]; for (i = 2; i < 7; i++) t.push(2 * t[i - 1] + t[i - 2]); return last(t, '2 × previous + the one before'); }
      if (v === 2) { t = [R(1, 2), R(2, 3)]; for (i = 2; i < 7; i++) t.push(t[i - 1] * t[i - 2]); return last(t, 'product of previous two'); }
      t = [R(2, 9), R(2, 12)]; if (t[0] === t[1]) t[1]++;
      for (i = 2; i < 7; i++) t.push(t[i - 1] - t[i - 2]);
      return last(t, 'previous minus the one before');
    } },
    'Fibonacci fractions': { lv: 3, gen: function () {
      var f = [1, R(1, 2)]; for (var i = 2; i < 9; i++) f.push(f[i - 1] + f[i - 2]);
      var o = R(0, 1), t = []; for (i = 0; i < 6; i++) t.push(F(f[o + i], f[o + i + 1]));
      if (t[0].d === 1) { t.shift(); t.push(F(f[o + 6], f[o + 7])); }
      return seqQ(t.slice(0, 5), t[5], 'Fibonacci fractions');
    } }
  };
  var SEQ_KEYS = Object.keys(SEQ);
  QM.SEQ_LEVELS = { 1: 'Easy', 2: 'Medium', 3: 'Hard', 0: 'Mixed', 4: 'Ramp (easy → hard)' };
  function seqOf(L) {
    // families of this level count double; easier ones still appear with bigger numbers
    var pool = [];
    SEQ_KEYS.forEach(function (k) { var lv = SEQ[k].lv; if (lv <= L) { pool.push(k); if (lv === L) pool.push(k); } });
    var q, tries = 0;
    do { q = SEQ[pick(pool)].gen(L); tries++; } while (tries < 20 && !(Math.abs(q.value) < 1e6 && isFinite(q.value)));
    return q;
  }
  G.seq = function (s, ctx) {
    var L = s && s.seqLevel != null ? +s.seqLevel : 2;
    if (L === 0) L = pick([1, 2, 2, 3, 3]);
    else if (L === 4) {
      var n = s.mode === 'count' ? s.count : 40, i = ctx ? ctx.i : 0;
      L = Math.min(3, 1 + Math.floor((3 * i) / Math.max(1, n)));
    }
    return seqOf(Math.max(1, Math.min(3, L || 2)));
  };
  QM._SEQ = SEQ;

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
    // sequences: answers from the wrong-but-tempting rules come first
    if (q.alts && q.alts.length) cands = shuffle(q.alts.slice()).slice(0, Math.max(1, n - 2)).concat(cands);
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
    var last = '', count = 0;
    return function () {
      var q, tries = 0;
      do {
        var r = Math.random() * total, k = ops[0][0];
        for (var i = 0; i < ops.length; i++) { r -= ops[i][1]; if (r < 0) { k = ops[i][0]; break; } }
        q = G[k](s, { i: count });
        tries++;
      } while (q.prompt === last && tries < 5);
      last = q.prompt; count++;
      return q;
    };
  };

  QM._util = { R: R, pick: pick, shuffle: shuffle, fmt: fmt, F: F, G: G };
})();
