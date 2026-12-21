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

  // ---------- carries ----------
  // Carries and borrows are what make mental arithmetic slow and error-prone (Imbo et al.), so difficulty
  // is set by how many a question needs: s.carryMin / s.carryMax (null = any) for +, − and ×.
  function addCarries(a, b) { var c = 0, k = 0; while (a > 0 || b > 0) { var x = a % 10 + b % 10 + k; k = x >= 10 ? 1 : 0; c += k; a = Math.floor(a / 10); b = Math.floor(b / 10); } return c; }
  function subBorrows(a, b) { var c = 0, k = 0; while (a > 0 || b > 0) { var x = a % 10 - b % 10 - k; k = x < 0 ? 1 : 0; c += k; a = Math.floor(a / 10); b = Math.floor(b / 10); } return c; }
  function mulCarries(a, b) {
    var c = 0, parts = [], ad = String(a).split('').reverse().map(Number);
    String(b).split('').reverse().forEach(function (d, i) {
      var k = 0;
      ad.forEach(function (x, j) { var p = x * +d + k; k = Math.floor(p / 10); if (k && j < ad.length - 1) c++; });
      parts.push(a * +d * Math.pow(10, i));
    });
    for (var i = 1, sum = parts[0]; i < parts.length; i++) { c += addCarries(sum, parts[i]); sum += parts[i]; }
    return c;
  }
  QM.carries = { add: addCarries, sub: subBorrows, mul: mulCarries };
  function carryOk(s, n) { return (s.carryMin == null || n >= s.carryMin) && (s.carryMax == null || n <= s.carryMax); }
  function carryTag(n, word) { return n === 0 ? 'no ' + word : n === 1 ? '1 ' + word : '2+ ' + (word === 'carry' ? 'carries' : word + 's'); }
  // draw until the carry count fits the setting; ranges that can't fit it fall back to any count
  function withCarries(s, draw, count) {
    var t = 0, x;
    do { x = draw(); t++; } while (t < 300 && !carryOk(s, count(x)));
    return x;
  }

  G.add = function (s) {
    var x = withCarries(s, function () { return [R(s.addMin, s.addMax), R(s.addMin, s.addMax)]; }, function (x) { return addCarries(x[0], x[1]); });
    return numQ(x[0] + ' + ' + x[1], x[0] + x[1], 'Addition · ' + carryTag(addCarries(x[0], x[1]), 'carry'), 'add');
  };
  G.sub = function (s) {
    var x = withCarries(s, function () { return [R(s.addMin, s.addMax), R(s.addMin, s.addMax)]; }, function (x) { return subBorrows(x[0] + x[1], x[0]); });
    return numQ((x[0] + x[1]) + ' − ' + x[0], x[1], 'Subtraction · ' + carryTag(subBorrows(x[0] + x[1], x[0]), 'borrow'), 'sub');
  };
  G.mul = function (s) {
    var x = withCarries(s, function () { return [R(s.mulAMin, s.mulAMax), R(s.mulBMin, s.mulBMax)]; }, function (x) { return mulCarries(Math.max(x[0], x[1]), Math.min(x[0], x[1])); });
    var a = x[0], b = x[1], d = [digits(a), digits(b)].sort();
    return numQ(a + ' × ' + b, a * b, 'Multiplication ' + d[0] + 'd × ' + d[1] + 'd · ' + carryTag(mulCarries(Math.max(a, b), Math.min(a, b)), 'carry'), 'mul');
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
    q.tag = 'Sequence: ' + fam; q.cat = 'seq'; q.terms = terms;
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
    arithmetic: { lv: 1, d: 0.3, gen: function (L) {
      var a = L === 3 ? R(100, 999) : R(1, 60);
      var d = L === 1 ? R(2, 9) * (Math.random() < 0.8 ? 1 : -1) : L === 2 ? pick([-9, -7, -6, -4, 6, 7, 8, 9, 11, 12, 13, 15, 17]) : R(13, 97) * sign();
      return last(run(a, 6, function (x) { return x + d; }), 'arithmetic');
    } },
    geometric: { lv: 1, d: 1, gen: function (L) {
      var r = L === 1 ? R(2, 3) : L === 2 ? R(2, 4) : pick([2, 3, 4, 5, -2, -3]), a = R(1, L === 3 ? 9 : 5);
      if (L > 1 && Math.random() < 0.35 && r > 0) { // shrinking: ÷ r each time, all whole numbers
        var top = a * Math.pow(r, 5);
        return last(run(top, 6, function (x) { return x / r; }), 'geometric (÷)');
      }
      return last(run(a, 6, function (x) { return x * r; }), 'geometric');
    } },
    squares: { lv: 1, d: 1.5, gen: function (L) {
      var cube = L > 1 && Math.random() < 0.35, n0 = cube ? R(1, L === 3 ? 6 : 4) : R(1, L === 3 ? 15 : 8), k = L === 1 ? R(-2, 2) : R(-5, 5);
      var t = []; for (var i = 0; i < 6; i++) t.push(Math.pow(n0 + i, cube ? 3 : 2) + k);
      return last(t, cube ? 'cubes' : 'squares');
    } },
    fibonacci: { lv: 1, d: 1.8, gen: function (L) {
      var m = L === 1 ? 9 : L === 2 ? 20 : 60, t = [R(1, m), R(1, m)];
      for (var i = 2; i < 7; i++) t.push(t[i - 1] + t[i - 2]);
      return last(t, 'Fibonacci-like');
    } },
    halving: { lv: 1, d: 2.3, gen: function (L) {
      var r = L === 1 ? 2 : pick([2, 2, 3, 4]), c = pick(r === 2 ? [1, 3, 5] : [1, 2]), top = c * Math.pow(r, R(1, 3));
      var t = [], f = F(top, 1); for (var i = 0; i < 7; i++) { t.push(f); f = F(f.n, f.d * r); }
      return seqQ(t.slice(0, 6), t[6], 'dividing into fractions');
    } },
    triangular: { lv: 1, d: 1.5, gen: function (L) {
      var n0 = R(1, L === 1 ? 4 : 9), k = L === 1 ? 0 : R(-4, 6), t = [];
      for (var i = 0; i < 6; i++) { var n = n0 + i; t.push(n * (n + 1) / 2 + k); }
      return last(t, 'triangular numbers');
    } },

    // ---- level 2 ----
    'second differences': { lv: 2, d: 3.8, gen: function (L) {
      var a = R(1, 30), d = R(1, 6), dd = L === 3 ? R(3, 9) * sign() : R(1, 5);
      return last(run(a, 6, function (x, i) { var y = x + d; d += dd; return y; }), 'second differences');
    } },
    'alternating operations': { lv: 2, d: 2.6, gen: function (L) {
      var x = R(1, 9), y = L === 3 ? R(2, 4) : R(2, 3);
      return last(run(R(1, 9), 7, function (v, i) { return i % 2 ? v + x : v * y; }), 'alternating operations');
    } },
    'alternating differences': { lv: 2, d: 2.1, gen: function (L) {
      var x = L === 3 ? R(10, 40) : R(4, 12), y = R(1, x - 1);
      return last(run(R(1, 30), 8, function (v, i) { return i % 2 ? v + x : v - y; }), 'alternating differences');
    } },
    interleaved: { lv: 2, d: 2.1, gen: function (L) {
      var a = R(1, 20), d1 = R(2, 9), b = R(20, 60), d2 = -R(1, 6), geo = L === 3 && Math.random() < 0.5, b0 = R(1, 5), r = R(2, 3), t = [];
      for (var i = 0; i < 8; i++) {
        var j = Math.floor(i / 2);
        t.push(i % 2 ? (geo ? b0 * Math.pow(r, j) : b + j * d2) : a + j * d1);
      }
      return last(t, 'interleaved');
    } },
    'multiply and add': { lv: 2, d: 3, gen: function (L) {
      var m = L === 3 ? R(2, 4) : R(2, 3), c = L === 3 ? R(-9, 9) || 1 : pick([-3, -2, -1, 1, 2, 3, 4, 5]);
      return last(run(R(1, 5), 6, function (x) { return x * m + c; }), 'multiply and add');
    } },
    primes: { lv: 2, d: 2, gen: function (L) {
      var i0 = R(0, L === 3 ? 18 : 6), m = L === 3 ? pick([1, 2, 3]) : 1, k = R(-3, 3), t = [];
      for (var i = 0; i < 6; i++) t.push(PRIMES[i0 + i] * m + k);
      return last(t, 'primes');
    } },
    'growing multipliers': { lv: 2, d: 3.8, gen: function (L) {
      var k0 = L === 3 ? R(1, 3) : 1, a = R(1, L === 3 ? 4 : 3);
      if (Math.random() < 0.4) { // ÷1, ÷2, ÷3 … from a factorial-sized start
        var top = a; for (var j = k0; j < k0 + 5; j++) top *= j;
        return last(run(top, 6, function (x, i) { return x / (k0 + i - 1); }), 'growing divisors');
      }
      return last(run(a, 6, function (x, i) { return x * (k0 + i); }), 'growing multipliers');
    } },
    'three-step cycle': { lv: 2, d: 3.6, gen: function (L) {
      var a = R(1, 9), b = L === 3 ? R(2, 3) : 2, c = R(1, 9), ops = shuffle([
        function (x) { return x + a; }, function (x) { return x * b; }, function (x) { return x - c; }]);
      return last(run(R(1, 9), 8, function (x, i) { return ops[(i - 1) % 3](x); }), 'three-step cycle');
    } },
    'fraction patterns': { lv: 2, d: 3.3, gen: function (L) {
      var k = R(1, 6), v = L === 3 ? R(0, 3) : R(0, 1), t = [];
      for (var i = 0; i < 6; i++) {
        var n = k + i;
        t.push(v === 0 ? F(n, n + 1) : v === 1 ? F(n, 2 * n + 1) : v === 2 ? F(n, n * n + 1) : F(2 * n - 1, 2 * n + 1));
      }
      return seqQ(t.slice(0, 5), t[5], 'fraction patterns');
    } },
    'digit sums': { lv: 2, d: 3.5, gen: function (L) {
      var prod = L === 3 && Math.random() < 0.4;
      return last(run(R(10, L === 3 ? 199 : 60), 6, function (x) { return x + (prod ? digitProd(x) : digitSum(x)); }), prod ? 'add the digit product' : 'add the digit sum');
    } },
    'powers of 2': { lv: 2, d: 2.8, gen: function (L) {
      var v = L === 3 ? R(0, 3) : 0, k = R(-3, 3), n0 = R(0, 3), t = [];
      for (var i = 0; i < 6; i++) {
        var n = n0 + i;
        t.push(v === 0 ? Math.pow(2, n) + k : v === 1 ? Math.pow(2, n) + n : v === 2 ? Math.pow(2, n) - n : n * Math.pow(2, n));
      }
      return last(t, ['2ⁿ + k', '2ⁿ + n', '2ⁿ − n', 'n · 2ⁿ'][v]);
    } },
    'n(n+1)': { lv: 2, d: 2.6, gen: function (L) {
      var v = L === 3 ? R(0, 2) : R(0, 1), n0 = R(1, 6), t = [];
      for (var i = 0; i < 6; i++) {
        var n = n0 + i;
        t.push(v === 0 ? n * (n + 1) : v === 1 ? n * (n + 2) : n * (n + 1) * (n + 2));
      }
      return last(t, ['n(n+1)', 'n(n+2)', 'n(n+1)(n+2)'][v]);
    } },

    // ---- level 3 ----
    'growing differences': { lv: 3, d: 4.3, gen: function () {
      var r = R(2, 3), d = R(1, 4) * sign(), a = R(1, 40);
      return last(run(a, 6, function (x) { var y = x + d; d *= r; return y; }), 'differences ×' + r);
    } },
    'square differences': { lv: 3, d: 4.5, gen: function () {
      var cube = Math.random() < 0.3, a = R(1, 30), j0 = R(1, 3);
      return last(run(a, 6, function (x, i) { return x + Math.pow(j0 + i - 1, cube ? 3 : 2); }), cube ? 'differences are cubes' : 'differences are squares');
    } },
    'prime differences': { lv: 3, d: 4.6, gen: function () {
      var i0 = R(0, 3), a = R(1, 30);
      return last(run(a, 7, function (x, i) { return x + PRIMES[i0 + i - 1]; }), 'differences are primes');
    } },
    'growing operations': { lv: 3, d: 5, gen: function () {
      var addFirst = Math.random() < 0.6;
      return last(run(R(1, 5), 7, function (x, i) { return (i % 2 === 1) === addFirst ? x + i : x * i; }), addFirst ? '+1, ×2, +3, ×4 …' : '×1, +2, ×3, +4 …');
    } },
    recurrences: { lv: 3, d: 4.6, gen: function () {
      var v = R(0, 3), t;
      if (v === 0) { t = [R(0, 3), R(1, 3), R(1, 4)]; for (var i = 3; i < 8; i++) t.push(t[i - 1] + t[i - 2] + t[i - 3]); return last(t, 'sum of previous three'); }
      if (v === 1) { t = [R(1, 4), R(1, 5)]; for (i = 2; i < 7; i++) t.push(2 * t[i - 1] + t[i - 2]); return last(t, '2 × previous + the one before'); }
      if (v === 2) { t = [1, R(2, 3)]; for (i = 2; i < 7; i++) t.push(t[i - 1] * t[i - 2]); return last(t, 'product of previous two'); }
      t = [R(2, 9), R(2, 12)]; if (t[0] === t[1]) t[1]++;
      for (i = 2; i < 7; i++) t.push(t[i - 1] - t[i - 2]);
      return last(t, 'previous minus the one before');
    } },
    'Fibonacci fractions': { lv: 3, d: 4.6, gen: function () {
      var f = [1, R(1, 2)]; for (var i = 2; i < 9; i++) f.push(f[i - 1] + f[i - 2]);
      var o = R(0, 1), t = []; for (i = 0; i < 6; i++) t.push(F(f[o + i], f[o + i + 1]));
      if (t[0].d === 1) { t.shift(); t.push(F(f[o + 6], f[o + 7])); }
      return seqQ(t.slice(0, 5), t[5], 'Fibonacci fractions');
    } },

    // ---- harder patterns reported for Flow Traders, IMC, Optiver, Akuna and Maven ----
    'ratio 1.5': { lv: 2, d: 2, gen: function (L) {
      var r = L === 3 && Math.random() < 0.4 ? 2.5 : 1.5, c = R(1, 3);
      return last(run(c * 32, 6, function (x) { return x * r; }), '× ' + r);
    } },
    'squares and cubes': { lv: 3, d: 4.2, gen: function () {
      var k = R(1, 4), t = [];
      for (var i = 0; i < 7; i++) t.push(Math.pow(k + i, (i % 2) ? 3 : 2));
      return last(t, 'squares and cubes alternate');
    } },
    factorials: { lv: 3, d: 4.2, gen: function () {
      var v = R(0, 2), n0 = R(1, 2), t = [];
      for (var i = 0; i < 6; i++) {
        var n = n0 + i, f = 1; for (var j = 2; j <= n; j++) f *= j;
        t.push(v === 0 ? f + n : v === 1 ? f - n : f * 2 + 1);
      }
      return last(t, ['n! + n', 'n! − n', '2 · n! + 1'][v]);
    } },
    'third differences': { lv: 3, d: 5.6, gen: function () {
      var a = R(1, 20), d = R(1, 5), dd = R(1, 4), ddd = R(1, 3) * sign();
      return last(run(a, 7, function (x) { var y = x + d; d += dd; dd += ddd; return y; }), 'third differences');
    } },
    'Fibonacci differences': { lv: 3, d: 4.8, gen: function () {
      var g = [R(1, 2), R(1, 3)]; for (var i = 2; i < 8; i++) g.push(g[i - 1] + g[i - 2]);
      return last(run(R(1, 30), 7, function (x, i) { return x + g[i - 1]; }), 'differences are Fibonacci');
    } },
    'zigzag steps': { lv: 3, d: 4.6, gen: function () {
      var a = R(10, 60), k = R(1, 3);
      if (Math.random() < 0.5) return last(run(a, 8, function (x, i) { return x + (i % 2 ? 1 : -1) * k * i; }), '+1, −2, +3, −4 …');
      return last(run(R(1, 6), 7, function (x, i) { return i % 2 ? x * 2 : x - (i / 2) * k; }), '×2, then subtract a growing amount');
    } },
    'times n plus n': { lv: 3, d: 5, gen: function () {
      var v = R(0, 2), c = R(1, 3);
      return last(run(c, 6, function (x, i) { return v === 0 ? x * i + i : v === 1 ? x * 2 + i : x * 3 - i; }), ['× n + n', '× 2 + n', '× 3 − n'][v]);
    } },
    'skip recurrences': { lv: 3, d: 5.6, gen: function () {
      var v = R(0, 2), t = [R(1, 4), R(1, 5), R(2, 6)];
      for (var i = 3; i < 9; i++) t.push(v === 0 ? t[i - 1] + t[i - 3] : v === 1 ? t[i - 2] + t[i - 3] : 3 * t[i - 1] - t[i - 2]);
      return last(t, ['previous + three back', 'two back + three back', '3 × previous − the one before'][v]);
    } },
    'squares of a series': { lv: 3, d: 4.6, gen: function () {
      var v = R(0, 2), i0 = R(0, 3), f = [1, 1, 2, 3, 5, 8, 13, 21, 34], t = [];
      for (var i = 0; i < 6; i++) t.push(v === 0 ? PRIMES[i0 + i] * PRIMES[i0 + i] : v === 1 ? PRIMES[i0 + i] * PRIMES[i0 + i] - 1 : f[i0 + i] * f[i0 + i]);
      return last(t, ['primes squared', 'primes squared − 1', 'Fibonacci squared'][v]);
    } },
    concatenated: { lv: 3, d: 4.8, gen: function () {
      // two sequences written side by side: 318, 516, 714, 912 → 1110
      var a = R(1, 6), da = R(1, 3), b = R(20, 80), db = R(1, 4) * sign(), t = [];
      for (var i = 0; i < 6; i++) t.push(+(String(a + i * da) + String(b + i * db)));
      return last(t, 'two sequences glued together');
    } },
    'fraction two rules': { lv: 3, d: 5.6, gen: function () {
      // numerator and denominator each follow their own rule
      for (var tries = 0; tries < 30; tries++) {
        var na = R(1, 9), nd = R(1, 4), dv = R(0, 2), d0 = R(2, 5), t = [], ok = true;
        for (var i = 0; i < 6; i++) {
          var n = na + i * nd, d = dv === 0 ? d0 * Math.pow(2, i) : dv === 1 ? (d0 + i) * (d0 + i) : PRIMES[d0 + i];
          if (gcd(n, d) !== 1 || n === d) { ok = false; break; }
          t.push(F(n, d));
        }
        if (ok) return seqQ(t.slice(0, 5), t[5], 'fractions: top and bottom follow separate rules');
      }
      t = []; for (i = 0; i < 6; i++) t.push(F(2 * i + 1, Math.pow(2, i + 1)));
      return seqQ(t.slice(0, 5), t[5], 'fractions: top and bottom follow separate rules');
    } },
    'fraction operations': { lv: 3, d: 5.6, gen: function () {
      var r = pick([2, 3]), c = R(1, 3), f = F(R(1, 9), 1), t = [f];
      for (var i = 1; i < 7; i++) { f = i % 2 ? F(f.n, f.d * r) : F(f.n + c * f.d, f.d); t.push(f); }
      return seqQ(t.slice(0, 6), t[6], '÷' + r + ', then +' + c);
    } },

    // ---- compositional families (automatic item generation, see docs/sequence-generation-research.md) ----
    // two-step items: the differences (or ratios) of the series are themselves a series of another kind
    'two-step': { lv: 2, d: 4, gen: function (L) {
      var inner = innerSeries(L), prod = inner.small && Math.random() < 0.35, a = R(1, prod ? 3 : 30), t = [a];
      for (var i = 0; i < 6; i++) t.push(prod ? t[i] * inner.v[i] : t[i] + inner.v[i]);
      var q = last(t, (prod ? 'ratios are ' : 'differences are ') + inner.name);
      q.d = (prod ? 4.3 : 3.8) + inner.w; return q;
    } },
    // two independent series braided together (parallel sequences)
    'interleave two': { lv: 2, d: 3, gen: function (L) {
      var A = innerSeries(L), B = innerSeries(L), n = R(7, 8), t = [];
      for (var i = 0; i <= n; i++) t.push(i % 2 ? B.v[(i - 1) / 2] : A.v[i / 2]);
      var q = last(t, 'interleaved: ' + A.name + ' and ' + B.name);
      q.d = 1.9 + 0.6 * (A.w + B.w) + (A.name === B.name ? 0 : 0.4); return q;
    } },
    // runs of equal terms (object cluster formation)
    clusters: { lv: 2, d: 2.6, gen: function () {
      var t = [], v = R(1, 9), k = R(2, 7) * (Math.random() < 0.8 ? 1 : -1), j, q;
      if (Math.random() < 0.5) {
        var r = R(2, 3), n = R(2 * r + 1, 3 * r);
        for (j = 0; t.length <= n; j++) for (var c = 0; c < r; c++) t.push(v + j * k);
        q = last(t.slice(0, n + 1), 'runs of ' + r); q.d = 2.6; return q;
      }
      for (j = 1; t.length < 12; j++) for (c = 0; c < j; c++) t.push(v + (j - 1) * k);
      var m = R(7, 10);
      q = last(t.slice(0, m + 1), 'runs that grow by one'); q.d = 3.3; return q;
    } }
  };
  // building blocks for the compositional families: value lists with a difficulty weight
  function innerSeries(L) {
    var big = L >= 3, c, k, i, v = [], o = R(0, big ? 7 : 5);
    switch (o) {
      case 0: c = R(1, big ? 12 : 6); k = R(1, big ? 6 : 3) * (Math.random() < 0.8 ? 1 : -1);
        for (i = 0; i < 6; i++) v.push(c + i * k); return { v: v, w: 0, name: 'arithmetic', small: c > 0 && c + 5 * k > 0 && c + 5 * k <= 8 };
      case 1: c = R(1, 3); k = R(2, 3);
        for (i = 0; i < 6; i++) v.push(c * Math.pow(k, i)); return { v: v, w: 0.6, name: 'geometric' };
      case 2: v = [R(1, 3), R(1, 4)]; for (i = 2; i < 6; i++) v.push(v[i - 1] + v[i - 2]); return { v: v, w: 1.8, name: 'Fibonacci-like' };
      case 3: c = R(0, 4); for (i = 0; i < 6; i++) v.push(PRIMES[c + i]); return { v: v, w: 1, name: 'primes' };
      case 4: c = R(1, 4); for (i = 0; i < 6; i++) v.push((c + i) * (c + i)); return { v: v, w: 0.8, name: 'squares' };
      case 5: c = R(3, 9); k = R(1, c - 1); for (i = 0; i < 6; i++) v.push(i % 2 ? -k : c); return { v: v, w: 0.8, name: '+' + c + ', −' + k + ' alternating' };
      case 6: c = R(1, 3); for (i = 0; i < 6; i++) v.push(Math.pow(c + i, 3)); return { v: v, w: 1.4, name: 'cubes' };
      default: c = R(1, 3); for (i = 0; i < 6; i++) v.push((c + i) * (c + i + 1) / 2); return { v: v, w: 1, name: 'triangular' };
    }
  }

  // ---------- a small solver: the simple rules a test-taker would try first ----------
  // Used three ways: (1) reject items where a simple rule fits the shown terms but gives a different answer,
  // (2) lower the difficulty of items that a simpler rule explains, (3) turn near-fits into distractors.
  function isInt(x) { return Math.abs(x - Math.round(x)) < 1e-9; }
  function diffs(t) { var o = []; for (var i = 1; i < t.length; i++) o.push(t[i] - t[i - 1]); return o; }
  function allEq(a) { for (var i = 1; i < a.length; i++) if (Math.abs(a[i] - a[0]) > 1e-9) return false; return a.length > 0; }
  function fitRules(t, minChecks) {
    var out = [], n = t.length, i, mc = minChecks == null ? 2 : minChecks;
    // polynomials up to degree 3 (constant first, second, third differences)
    var rows = [t.slice()];
    for (var d = 1; d <= 3 && n - d >= 1; d++) {
      rows.push(diffs(rows[d - 1]));
      if (n - d - 1 >= mc && allEq(rows[d])) {
        var nx = rows[d][0];
        for (var r = d - 1; r >= 0; r--) nx = rows[r][rows[r].length - 1] + nx;
        out.push({ name: ['', 'constant difference', 'second differences', 'third differences'][d], cost: [0, 0.3, 3.8, 5.6][d], next: nx });
        break;
      }
    }
    // constant ratio
    if (t.every(function (x) { return x !== 0; }) && n - 2 >= mc) {
      var rs = []; for (i = 1; i < n; i++) rs.push(t[i] / t[i - 1]);
      if (allEq(rs) && Math.abs(rs[0]) !== 1) out.push({ name: 'constant ratio', cost: 1, next: t[n - 1] * rs[0] });
    }
    // x → p·x + q
    if (n - 3 >= mc && t[1] !== t[0]) {
      var p = (t[2] - t[1]) / (t[1] - t[0]), q = t[1] - p * t[0], ok = isInt(p) && isInt(q) && Math.abs(p) <= 6 && p !== 0 && p !== 1;
      for (i = 3; ok && i < n; i++) if (Math.abs(p * t[i - 1] + q - t[i]) > 1e-9) ok = false;
      if (ok) out.push({ name: '× ' + p + ' + ' + q, cost: 3, next: p * t[n - 1] + q });
    }
    // a(n) = p·a(n−1) + q·a(n−2)
    if (n - 4 >= mc) {
      var det = t[1] * t[1] - t[2] * t[0];
      if (det !== 0) {
        var P = (t[2] * t[1] - t[3] * t[0]) / det, Q = (t[3] * t[1] - t[2] * t[2]) / det, ok2 = isInt(P) && isInt(Q) && Math.abs(P) <= 3 && Math.abs(Q) <= 3 && Q !== 0;
        for (i = 4; ok2 && i < n; i++) if (Math.abs(P * t[i - 1] + Q * t[i - 2] - t[i]) > 1e-9) ok2 = false;
        if (ok2) out.push({ name: 'recurrence', cost: P === 1 && Q === 1 ? 1.8 : 3.5, next: P * t[n - 1] + Q * t[n - 2] });
      }
    }
    // differences with a constant ratio
    var dd = diffs(t);
    if (n - 3 >= mc && dd.every(function (x) { return x !== 0; })) {
      var dr = []; for (i = 1; i < dd.length; i++) dr.push(dd[i] / dd[i - 1]);
      if (allEq(dr) && Math.abs(dr[0]) !== 1 && isInt(dr[0])) out.push({ name: 'differences × ' + dr[0], cost: 4.3, next: t[n - 1] + dd[dd.length - 1] * dr[0] });
    }
    // a block that repeats (period 1 to 3), judged on the shown tail
    for (var per = 1; per <= 3; per++) {
      var reps = 0;
      for (i = n - 1; i - per >= 0 && Math.abs(t[i] - t[i - per]) < 1e-9; i--) reps++;
      if (reps >= per + Math.max(1, mc)) { out.push({ name: 'repeating block', cost: 0.5, next: t[n - per] }); break; }
    }
    // two interleaved arithmetic sequences
    if (n >= 6) {
      var ev = t.filter(function (x, j) { return j % 2 === 0; }), od = t.filter(function (x, j) { return j % 2 === 1; });
      if (allEq(diffs(ev)) && allEq(diffs(od)) && ev.length + od.length - 4 >= mc) {
        var s2 = n % 2 === 0 ? ev : od;
        out.push({ name: 'two interleaved', cost: 2, next: s2[s2.length - 1] + (s2[1] - s2[0]) });
      }
    }
    return out;
  }
  QM.fitRules = fitRules; QM._vet = function (q, b) { return vet(q, b); };
  function sizeBonus(t) {
    var mx = 0, neg = 0;
    t.forEach(function (x) { if (typeof x === 'number') { mx = Math.max(mx, Math.abs(x)); if (x < 0) neg = 0.3; } });
    return (mx >= 1000 ? 0.5 * (Math.log(mx) / Math.LN10 - 2) : 0) + neg;
  }
  // checks one generated item; returns false if a simple rule gives another answer
  function vet(q, base) {
    q.diff = (q.d != null ? q.d : base) + sizeBonus(q.terms || []);
    if (q.kind !== 'num' || !q.terms || !q.terms.every(function (x) { return typeof x === 'number'; })) return true;
    var fits = fitRules(q.terms), i;
    for (i = 0; i < fits.length; i++) {
      if (Math.abs(fits[i].next - q.value) > 1e-9) return false;
      q.diff = Math.min(q.diff, fits[i].cost + sizeBonus(q.terms));
    }
    // near-fits on the last terms make good wrong options
    var near = fitRules(q.terms.slice(-4), 0).concat(fitRules(q.terms.slice(-5), 1));
    near.forEach(function (f) { var x = clean(f.next); if (x !== q.value && isFinite(x) && isInt(x) && (q.value < 0 || x >= 0)) q.alts.push(fmt(x)); });
    return true;
  }


  // ---------- letter sequences (Flow Traders, Akuna and Maven mix them in) ----------
  function ch(p) { return String.fromCharCode(65 + (((p - 1) % 26) + 26) % 26); }
  function pos(c) { return c.charCodeAt(0) - 64; }
  function letterQ(terms, ans, fam, alts) {
    var q = { prompt: terms.join(', ') + ', ?', value: ans, answer: ans, kind: 'text', tag: 'Letters: ' + fam, cat: 'seq' };
    q.alts = (alts || []).filter(function (a) { return a && a !== ans; });
    return q;
  }
  function near(c) { var p = pos(c); return [ch(p + 1), ch(p - 1), ch(p + 2), ch(p - 2)]; }
  var LISTS = [
    ['days of the week', 'MTWTFSS', true], ['months', 'JFMAMJJASOND', true], ['planets', 'MVEMJSUN', false],
    ['ordinals: first, second, third …', 'FSTFFSSENT', false], ['numbers: one, two, three …', 'OTTFFSSENT', false],
    ['musical notes: do, re, mi …', 'DRMFSLT', true], ['rainbow colours', 'ROYGBIV', false]
  ];
  var LET = {
    'letter steps': { lv: 1, d: 1.5, gen: function (L) {
      var s = (L === 1 ? R(2, 4) : R(3, 7)) * (L === 1 || Math.random() < 0.7 ? 1 : -1), a = L === 1 ? R(1, 26 - 5 * s) : R(1, 26), t = [];
      for (var i = 0; i < 6; i++) t.push(ch(a + i * s));
      return letterQ(t.slice(0, 5), t[5], 'constant step', near(t[5]).concat(ch(a + 5 * s + 1)));
    } },
    'letter growing steps': { lv: 2, d: 3, gen: function (L) {
      var v = L === 3 ? R(0, 1) : 0, a = R(1, 6), d = R(1, 2), t = [ch(a)], p = a;
      for (var i = 1; i < 6; i++) { p += v === 0 ? d + i - 1 : Math.pow(2, i - 1); t.push(ch(p)); }
      if (v) t = t.slice(0, 5);
      return letterQ(t.slice(0, t.length - 1), t[t.length - 1], v ? 'steps double' : 'steps grow by one', near(t[t.length - 1]));
    } },
    'letter interleaved': { lv: 2, d: 3, gen: function () {
      var a = R(1, 8), da = R(1, 3), b = R(19, 26), db = -R(1, 3), t = [];
      for (var i = 0; i < 7; i++) { var j = Math.floor(i / 2); t.push(i % 2 ? ch(b + j * db) : ch(a + j * da)); }
      return letterQ(t.slice(0, 6), t[6], 'two letter sequences interleaved', near(t[6]).concat(ch(b + 3 * db)));
    } },
    'letter pairs': { lv: 2, d: 3, gen: function () {
      var a = R(1, 8), da = R(1, 3), b = Math.random() < 0.5 ? 27 - a : a + R(1, 3), db = (b > 13 ? -1 : 1) * R(1, 3), t = [];
      for (var i = 0; i < 5; i++) t.push(ch(a + i * da) + ch(b + i * db));
      var ans = t[4], p0 = ans[0], p1 = ans[1];
      return letterQ(t.slice(0, 4), ans, 'paired letters', [near(p0)[0] + p1, p0 + near(p1)[0], near(p0)[1] + p1, p0 + near(p1)[1], p1 + p0]);
    } },
    'letter positions': { lv: 3, d: 4, gen: function () {
      var v = R(0, 3), t = [], i0, f = [1, 1, 2, 3, 5, 8, 13, 21];
      for (var i = 0; i < 6; i++) t.push(ch(v === 0 ? (i + 1) * (i + 1) : v === 1 ? PRIMES[i] : v === 2 ? f[i + 1] : (i + 1) * (i + 2) / 2));
      if (v === 0) return letterQ(t.slice(0, 4), t[4], 'positions are squares', near(t[4]));
      return letterQ(t.slice(0, 5), t[5], ['positions are squares', 'positions are primes', 'positions are Fibonacci', 'positions are triangular'][v], near(t[5]));
    } },
    initials: { lv: 2, d: 3, gen: function () {
      var l = pick(LISTS), w = l[1], n = w.length, k = 5, st = l[2] ? R(0, n - 1) : R(0, n - k - 1), t = [];
      for (var i = 0; i <= k; i++) t.push(w[(st + i) % n]);
      var other = LISTS.map(function (x) { return x[1][(st + k) % x[1].length]; });
      return letterQ(t.slice(0, k), t[k], 'initials of ' + l[0], other.concat(near(t[k])));
    } },
    'letters and numbers': { lv: 2, d: 3, gen: function () {
      var a = R(1, 5), d = R(2, 4), t = [];
      for (var i = 0; i < 6; i++) { var p = a + i * d; t.push(i % 2 ? ch(p) : String(p)); }
      var ans = t[5];
      return letterQ(t.slice(0, 5), ans, 'numbers and letter positions alternate', near(ans).concat(ch(a + 6 * d)));
    } }
  };
  var SEQ_KEYS = Object.keys(SEQ), LET_KEYS = Object.keys(LET);
  QM.SEQ_LEVELS = { 1: 'Easy', 2: 'Medium', 3: 'Hard', 5: 'Expert (hard patterns only)', 0: 'Mixed', 4: 'Ramp (easy → hard)' };
  QM.SEQ_KINDS = { 0: 'Numbers only', 1: 'Numbers and letters', 2: 'Letters only' };
  function poolFor(fams, keys, L) {
    // Easy: level-1 patterns. Medium: levels 1–2. Hard: level 2 and mostly level 3. Expert: level 3 only.
    var pool = [];
    keys.forEach(function (k) {
      var lv = fams[k].lv, w = 0;
      if (L === 1) w = lv === 1 ? 1 : 0;
      else if (L === 2) w = lv === 1 ? 1 : lv === 2 ? 2 : 0;
      else if (L === 3) w = lv === 2 ? 1 : lv === 3 ? 3 : 0;
      else w = lv === 3 ? 1 : 0;
      for (var i = 0; i < w; i++) pool.push(k);
    });
    if (!pool.length) pool = keys.filter(function (k) { return fams[k].lv <= Math.min(L, 3); });
    return pool;
  }
  // difficulty bands, on the scale of the LLTM weights in the research (0 = plain arithmetic)
  var BANDS = { 1: [0, 2.6], 2: [1.5, 4.6], 3: [3.5, 99], 5: [4.8, 99] };
  function seqOf(L, letters) {
    var fams = letters ? LET : SEQ, keys = letters ? LET_KEYS : SEQ_KEYS;
    // few letter patterns are truly hard, so Expert letters use the Hard mix
    var pool = poolFor(fams, keys, letters && L === 5 ? 3 : L), band = BANDS[L] || BANDS[2], q, k, best = null, tries = 0;
    while (tries++ < 60) {
      k = pick(pool);
      q = fams[k].gen(Math.min(3, L));
      if (q.kind !== 'text' && !(Math.abs(q.value) < 1e6 && isFinite(q.value))) continue;
      if (!vet(q, fams[k].d)) continue;          // ambiguous: a simpler rule gives another answer
      if (!best) best = q;
      if (letters || (q.diff >= band[0] && q.diff < band[1])) { best = q; break; }
    }
    q = best || q;
    delete q.terms;
    return q;
  }
  G.seq = function (s, ctx) {
    var L = s && s.seqLevel != null ? +s.seqLevel : 2;
    if (L === 0) L = pick([1, 2, 2, 3, 3, 3]);
    else if (L === 4) {
      // like IMC: a quarter easy, then medium, the last 45% hard
      var n = s.mode === 'count' ? s.count : 40, f = (ctx ? ctx.i : 0) / Math.max(1, n);
      L = f < 0.25 ? 1 : f < 0.55 ? 2 : 3;
    }
    if ([1, 2, 3, 5].indexOf(L) < 0) L = 2;
    var kind = s && s.seqKind != null ? +s.seqKind : 1;
    var letters = kind === 2 || (kind === 1 && Math.random() < 0.2);
    return seqOf(L, letters);
  };
  QM._SEQ = SEQ; QM._LET = LET;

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
  function textDistractors(ans) {
    var out = [];
    [1, -1, 2, -2, 3, -3, 4, 5].forEach(function (k) {
      out.push(ans.split('').map(function (c, i) {
        if (!/[A-Z]/.test(c) || (ans.length > 1 && i !== (k > 0 ? ans.length - 1 : 0))) return c;
        return String.fromCharCode(65 + ((c.charCodeAt(0) - 65 + k) % 26 + 26) % 26);
      }).join(''));
    });
    return out;
  }
  QM.mcOptions = function (q, n) {
    var opts = [q.answer], seen = {};
    seen[q.answer] = 1;
    if (q.kind === 'text') {
      var tc = shuffle((q.alts || []).slice()).slice(0, Math.max(1, n - 2)).concat(textDistractors(q.answer));
      for (var t = 0; t < tc.length && opts.length < n; t++) if (!seen[tc[t]]) { seen[tc[t]] = 1; opts.push(tc[t]); }
      return shuffle(opts);
    }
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
  QM.normText = function (str) { return String(str).toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  QM.check = function (q, str) {
    if (q.kind === 'text') return QM.normText(str) === QM.normText(q.answer);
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
