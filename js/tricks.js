/* Quick Math Training: the Tricks library.
   Each trick has a rule, a worked example and its own question generator. Every generated
   question carries `steps`: the trick applied to those exact numbers, shown after you answer
   in Learn mode. Sections also define "Which way?" sets (pick the method that fits the numbers)
   and the Fact base sets (tables, squares, fractions, powers, complements) with reverse forms.
   Plain script (no modules) so the app also works when index.html is opened from disk. */
(function () {
  'use strict';
  var QM = (window.QM = window.QM || {});

  function R(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function clean(x) { var r = Math.round(x * 1e8) / 1e8; return r === 0 ? 0 : r; }
  function fmt(x) { return String(clean(x)); }
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a; }
  function F(n, d) { if (d < 0) { n = -n; d = -d; } var g = gcd(n, d) || 1; return { n: n / g, d: d / g }; }
  function fstr(f) { return f.d === 1 ? String(f.n) : f.n + '/' + f.d; }
  function sign(x) { return x > 0 ? '+' + fmt(x) : x < 0 ? '−' + fmt(-x) : '0'; }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  var SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function sup(n) { return String(n).split('').map(function (c) { return SUP[c]; }).join(''); }

  function num(prompt, value, steps, cat) {
    return { prompt: prompt, value: clean(value), answer: fmt(value), kind: 'num', steps: steps || [], cat: cat || 'trick' };
  }
  function frac(prompt, f, steps, cat) {
    if (f.d === 1) return num(prompt, f.n, steps, cat);
    return { prompt: prompt, value: f.n / f.d, answer: fstr(f), frac: f, kind: 'frac', steps: steps || [], cat: cat || 'trick' };
  }
  // multiple choice with options chosen by the trick (e.g. only one option has the right last digit)
  function mc(q, decoys) {
    var seen = {}, opts = [q.answer];
    seen[q.answer] = 1;
    decoys.forEach(function (d) { var s = typeof d === 'string' ? d : fmt(d); if (!seen[s] && opts.length < 4) { seen[s] = 1; opts.push(s); } });
    q.options = shuffle(opts); q.mc = true;
    return q;
  }

  // ---------- addition ----------
  var T = {};
  function nearRound(n) { var r = n % 100; return r <= 3 || r >= 97; }
  T.ltr = function () {
    var a, b; do { a = R(234, 789); b = R(156, 689); } while (nearRound(a) || nearRound(b) || a % 10 >= 8 || b % 10 >= 8);
    var h = Math.floor(a / 100) * 100 + Math.floor(b / 100) * 100;
    var t = (Math.floor(a / 10) % 10) * 10 + (Math.floor(b / 10) % 10) * 10;
    var u = a % 10 + b % 10;
    return num(a + ' + ' + b, a + b, [
      'Hundreds: ' + Math.floor(a / 100) * 100 + ' + ' + Math.floor(b / 100) * 100 + ' = ' + h,
      'Tens: ' + (Math.floor(a / 10) % 10) * 10 + ' + ' + (Math.floor(b / 10) % 10) * 10 + ' = ' + t + '  →  ' + (h + t),
      'Units: ' + a % 10 + ' + ' + b % 10 + ' = ' + u + '  →  ' + (h + t + u)]);
  };
  T.roundc = function () {
    var off = R(1, 4), round = 100 * R(2, 6), b = round - off, a; do { a = R(121, 689); } while (nearRound(a));
    return num(b + ' + ' + a, a + b, [b + ' = ' + round + ' − ' + off, round + ' + ' + a + ' = ' + (round + a), (round + a) + ' − ' + off + ' = ' + (a + b)]);
  };
  // move a few units from one number to the other so one becomes round (no carry left)
  T.give = function () {
    var a = 10 * R(2, 8) + R(7, 9), b, k = 10 - a % 10;
    do { b = R(23, 89); } while (b % 10 < k + 1 || b % 10 >= 7);
    return num(a + ' + ' + b, a + b, ['Move ' + k + ' from ' + b + ' to ' + a + ': ' + (a + k) + ' + ' + (b - k), '= ' + (a + b)]);
  };

  // ---------- subtraction ----------
  // jump: keep the first number whole and take away hundreds, tens, units in turn (fewer errors than splitting both numbers)
  T.jump = function () {
    var a, b; do { a = R(412, 987); b = R(123, a - 100); } while (nearRound(a) || nearRound(b) || a - b < 80 || a % 10 >= b % 10);
    var bh = Math.floor(b / 100) * 100, bt = (Math.floor(b / 10) % 10) * 10, bu = b % 10;
    return num(a + ' − ' + b, a - b, [
      a + ' − ' + bh + ' = ' + (a - bh),
      (a - bh) + ' − ' + bt + ' = ' + (a - bh - bt),
      (a - bh - bt) + ' − ' + bu + ' = ' + (a - b) + '  (cross the ten in your head: ' + (a - bh - bt) + ' → ' + (Math.floor((a - bh - bt) / 10) * 10) + ' → ' + (a - b) + ')']);
  };
  T.roundsub = function () {
    var off = R(1, 4), round = 100 * R(1, 4), b = round - off, a; do { a = R(round + 120, 980); } while (nearRound(a));
    return num(a + ' − ' + b, a - b, [b + ' = ' + round + ' − ' + off, a + ' − ' + round + ' = ' + (a - round), 'You took away ' + off + ' too many, so add it back: ' + (a - round) + ' + ' + off + ' = ' + (a - b)]);
  };
  T.countup = function () {
    var a = 100 * R(3, 9) + R(1, 15), b = a - R(9, 45);
    var steps = [], cur = b, tot = 0, jumps = [];
    var t10 = Math.ceil(cur / 10) * 10; if (t10 > cur && t10 <= a) { jumps.push([cur, t10]); cur = t10; }
    var t100 = Math.ceil(cur / 100) * 100; if (t100 > cur && t100 <= a) { jumps.push([cur, t100]); cur = t100; }
    if (a > cur) jumps.push([cur, a]);
    jumps.forEach(function (j) { tot += j[1] - j[0]; steps.push(j[0] + ' → ' + j[1] + '  (+' + (j[1] - j[0]) + ')'); });
    steps.push('Add the jumps: ' + jumps.map(function (j) { return j[1] - j[0]; }).join(' + ') + ' = ' + tot);
    return num(a + ' − ' + b, a - b, steps);
  };
  T.complement = function () {
    var n;
    if (Math.random() < 0.3) {
      do { n = R(11, 98); } while (n % 10 === 0);
      return num('100 − ' + n, 100 - n, ['Tens digit to 9: ' + Math.floor(n / 10) + ' → ' + (9 - Math.floor(n / 10)), 'Units digit to 10: ' + n % 10 + ' → ' + (10 - n % 10), '= ' + (100 - n)]);
    }
    do { n = R(101, 989); } while (n % 10 === 0);
    var d = String(n).split('').map(Number);
    return num('1000 − ' + n, 1000 - n, [
      'First two digits to 9: ' + d[0] + ' → ' + (9 - d[0]) + ', ' + d[1] + ' → ' + (9 - d[1]),
      'Last digit to 10: ' + d[2] + ' → ' + (10 - d[2]),
      '= ' + (1000 - n)]);
  };
  T.shift = function () {
    var b = 10 * R(2, 7) + R(7, 9), a = R(b + 12, 99), k = Math.ceil(b / 10) * 10 - b;
    return num(a + ' − ' + b, a - b, ['Add ' + k + ' to both numbers, so the second is round', a + ' − ' + b + ' = ' + (a + k) + ' − ' + (b + k), '= ' + (a - b)]);
  };

  // ---------- multiplication ----------
  T.split1 = function () {
    var a; do { a = R(13, 98); } while (a % 10 === 0);
    var b = R(3, 9), t = a - a % 10;
    return num(a + ' × ' + b, a * b, [a + ' × ' + b + ' = ' + t + '×' + b + ' + ' + a % 10 + '×' + b, '= ' + t * b + ' + ' + (a % 10) * b, '= ' + a * b]);
  };
  T.split2 = function () {
    var a, b; do { a = R(21, 89); b = R(12, 39); } while (a % 5 === 0 || b % 5 === 0 || Math.abs(a - b) < 8);
    var bt = b - b % 10, bu = b % 10;
    return num(a + ' × ' + b, a * b, [a + ' × ' + b + ' = ' + a + '×' + bt + ' + ' + a + '×' + bu, '= ' + a * bt + ' + ' + a * bu, '= ' + a * b]);
  };
  T.dh = function () {
    var a = pick([12, 14, 16, 18, 22, 24, 26, 28, 32, 36, 44, 48]), b = pick([15, 25, 35, 45, 55, 75]);
    var x = a, y = b, steps = [];
    while (x % 2 === 0 && y % 10 !== 0) { x /= 2; y *= 2; steps.push('Halve ' + (x * 2) + ', double ' + (y / 2) + ': ' + x + ' × ' + y); }
    steps.push('= ' + a * b);
    return num(a + ' × ' + b, a * b, steps);
  };
  T.x25 = function () {
    if (Math.random() < 0.6) {
      var n = 4 * R(3, 40) + (Math.random() < 0.25 ? R(1, 3) : 0);
      return num(n + ' × 25', n * 25, ['× 25 = × 100 ÷ 4', n + ' × 100 = ' + n * 100, n * 100 + ' ÷ 4 = ' + fmt(n * 25)]);
    }
    var m = R(13, 198);
    return num(m + ' × 5', m * 5, ['× 5 = × 10 ÷ 2', m + ' × 10 = ' + m * 10, m * 10 + ' ÷ 2 = ' + fmt(m * 5)]);
  };
  T.x99 = function () {
    var n = R(12, 89);
    if (Math.random() < 0.3) return num(n + ' × 9', n * 9, ['× 9 = × 10 − once', n + ' × 10 = ' + n * 10, n * 10 + ' − ' + n + ' = ' + n * 9]);
    if (Math.random() < 0.3) return num(n + ' × 101', n * 101, ['× 101 = × 100 + once', n + ' × 100 = ' + n * 100, n * 100 + ' + ' + n + ' = ' + n * 101]);
    return num(n + ' × 99', n * 99, ['× 99 = × 100 − once', n + ' × 100 = ' + n * 100, n * 100 + ' − ' + n + ' = ' + n * 99]);
  };
  T.x11 = function () {
    var n = R(12, 98), a = Math.floor(n / 10), b = n % 10, s = a + b;
    var steps = ['Outer digits ' + a + ' and ' + b + ', middle = ' + a + ' + ' + b + ' = ' + s];
    if (s > 9) steps.push('Middle is over 9: carry 1 → ' + (a + 1) + ' | ' + (s - 10) + ' | ' + b);
    steps.push('= ' + n * 11);
    return num(n + ' × 11', n * 11, steps);
  };
  T.dos = function () {
    var m = 10 * R(2, 9), k = R(1, 6);
    return num((m - k) + ' × ' + (m + k), (m - k) * (m + k), ['Both are ' + k + ' from ' + m + ': (' + m + ' − ' + k + ')(' + m + ' + ' + k + ') = ' + m + '² − ' + k + '²', m * m + ' − ' + k * k + ' = ' + (m * m - k * k)]);
  };
  T.near100 = function () {
    var a = R(91, 99), b = R(91, 99), da = 100 - a, db = 100 - b;
    return num(a + ' × ' + b, a * b, ['Distances from 100: ' + da + ' and ' + db, 'First part: ' + a + ' − ' + db + ' = ' + (a - db), 'Last two digits: ' + da + ' × ' + db + ' = ' + pad2(da * db), '= ' + (a - db) + pad2(da * db)]);
  };
  T.sq5 = function () {
    var a = R(1, 12), n = 10 * a + 5;
    return num(n + '²', n * n, ['Tens part ' + a + ' × next number ' + (a + 1) + ' = ' + a * (a + 1), 'Then say 25 on the end', '= ' + a * (a + 1) + '25']);
  };
  T.sq50 = function () {
    var k; do { k = R(-9, 9); } while (k === 0);
    var n = 50 + k;
    return num(n + '²', n * n, ['(50 ' + (k > 0 ? '+ ' + k : '− ' + -k) + ')² = 2500 ' + (k > 0 ? '+ ' : '− ') + Math.abs(100 * k) + ' + ' + k * k, '= ' + n * n]);
  };

  // ---------- division ----------
  T.simplify = function () {
    var q = R(12, 45), d = pick([12, 14, 16, 18, 24, 28, 32, 36, 48]), N = q * d, x = N, y = d, steps = [];
    while (x % 2 === 0 && y % 2 === 0 && y > 9) { x /= 2; y /= 2; steps.push('Halve both: ' + x + ' ÷ ' + y); }
    steps.push('= ' + q);
    return num(N + ' ÷ ' + d, q, steps);
  };
  T.d5 = function () {
    if (Math.random() < 0.5) {
      var n = 5 * R(13, 199);
      return num(n + ' ÷ 5', n / 5, ['÷ 5 = × 2 ÷ 10', n + ' × 2 = ' + n * 2, n * 2 + ' ÷ 10 = ' + n / 5]);
    }
    var m = 25 * R(6, 79);
    return num(m + ' ÷ 25', m / 25, ['÷ 25 = × 4 ÷ 100', m + ' × 4 = ' + m * 4, m * 4 + ' ÷ 100 = ' + m / 25]);
  };
  T.splitdiv = function () {
    var d = R(3, 9), q = R(102, 189), N = d * q, big = d * 100, rest = N - big;
    return num(N + ' ÷ ' + d, q, ['Split into parts ' + d + ' goes into: ' + N + ' = ' + big + ' + ' + rest, big + ' ÷ ' + d + ' = 100, ' + rest + ' ÷ ' + d + ' = ' + (q - 100), '= ' + q]);
  };

  // ---------- decimals ----------
  T.point = function () {
    var a = R(2, 9), b = R(2, 9), pa = R(1, 2), pb = R(1, 2);
    var x = a / Math.pow(10, pa), y = b / Math.pow(10, pb), places = pa + pb;
    return num(fmt(x) + ' × ' + fmt(y), x * y, ['Ignore the points: ' + a + ' × ' + b + ' = ' + a * b, 'Decimal places: ' + pa + ' + ' + pb + ' = ' + places, '= ' + fmt(x * y)]);
  };
  T.shiftdiv = function () {
    var ans = R(2, 12), b, shift;
    if (Math.random() < 0.6) { b = R(2, 9) / 10; shift = 10; } else { b = R(2, 9) / 100; shift = 100; }
    var a = clean(ans * b);
    return num(fmt(a) + ' ÷ ' + fmt(b), ans, ['Multiply both by ' + shift + ': ' + fmt(a * shift) + ' ÷ ' + fmt(b * shift), '= ' + ans]);
  };
  T.friendly = function () {
    var t = R(0, 3), n;
    if (t === 0) { n = 2 * R(6, 49); return num(n + ' × 1.5', n * 1.5, ['× 1.5 = the number + half of it', n + ' + ' + n / 2 + ' = ' + n * 1.5]); }
    if (t === 1) { n = 4 * R(4, 49); return num(n + ' × 0.25', n / 4, ['× 0.25 = a quarter: halve twice', n + ' → ' + n / 2 + ' → ' + n / 4]); }
    if (t === 2) { n = R(13, 199); return num(n + ' × 0.2', n * 0.2, ['× 0.2 = × 2 ÷ 10', n + ' × 2 = ' + n * 2 + ', ÷ 10 = ' + fmt(n * 0.2)]); }
    n = R(13, 99); return num(n + ' × 0.5', n / 2, ['× 0.5 = halve', '= ' + fmt(n / 2)]);
  };

  // ---------- fractions ----------
  var DEN = [3, 4, 5, 6, 7, 8, 9, 12];
  T.fof = function () {
    var d = pick([3, 4, 5, 6, 8, 12, 15, 16, 20]), n; do { n = R(1, d - 1); } while (gcd(n, d) !== 1);
    var N = d * R(3, 15);
    return num(n + '/' + d + ' of ' + N, N / d * n, ['Divide first: ' + N + ' ÷ ' + d + ' = ' + N / d, 'Then multiply: ' + N / d + ' × ' + n + ' = ' + N / d * n]);
  };
  T.fadd = function () {
    var b = pick(DEN), d, a, c; do { d = pick(DEN); a = R(1, b - 1); c = R(1, d - 1); } while (d === b || gcd(a, b) !== 1 || gcd(c, d) !== 1);
    var sub = Math.random() < 0.4 && a / b > c / d;
    var top = sub ? a * d - c * b : a * d + c * b, f = F(top, b * d);
    var steps = ['Cross-multiply: ' + a + '×' + d + ' ' + (sub ? '−' : '+') + ' ' + c + '×' + b + ' = ' + top + ', over ' + b + '×' + d + ' = ' + b * d];
    if (f.d !== b * d) steps.push('Simplify: ' + top + '/' + b * d + ' = ' + fstr(f));
    return frac(a + '/' + b + (sub ? ' − ' : ' + ') + c + '/' + d, f, steps);
  };
  T.fcmp = function () {
    var a, b, c, d, v1, v2;
    do { b = R(5, 12); d = R(5, 12); a = R(Math.ceil(b / 2), b - 1); c = R(Math.ceil(d / 2), d - 1); v1 = a / b; v2 = c / d; }
    while (gcd(a, b) !== 1 || gcd(c, d) !== 1 || v1 === v2 || Math.abs(v1 - v2) > 0.08 || b === d);
    var big = v1 > v2 ? F(a, b) : F(c, d);
    var q = frac('Bigger: ' + a + '/' + b + ' or ' + c + '/' + d, big, ['Cross-multiply: ' + a + ' × ' + d + ' = ' + a * d + ', ' + c + ' × ' + b + ' = ' + c * b, (a * d > c * b ? a + '/' + b : c + '/' + d) + ' wins']);
    q.noEq = true;
    return mc(q, [fstr(v1 > v2 ? F(c, d) : F(a, b))]);
  };
  T.fdiv = function () {
    var a = R(1, 8), b = R(a + 1, 9), c = R(1, 8), d = R(c + 1, 9), f = F(a * d, b * c);
    return frac(a + '/' + b + ' ÷ ' + c + '/' + d, f, ['Flip the second and multiply: ' + a + '/' + b + ' × ' + d + '/' + c, '= ' + a * d + '/' + b * c + (fstr(f) !== a * d + '/' + b * c ? ' = ' + fstr(f) : '')]);
  };

  // ---------- percentages ----------
  T.swap = function () {
    var y = pick([25, 50, 20, 75, 10]), x;
    if (y === 25 || y === 75) x = 4 * R(3, 24); else if (y === 50) x = 2 * R(6, 49); else x = 10 * R(2, 19) + (y === 20 ? 5 * R(0, 1) : 0);
    return num(x + '% of ' + y, x * y / 100, ['Swap: ' + x + '% of ' + y + ' = ' + y + '% of ' + x, '= ' + fmt(x * y / 100)]);
  };
  T.build = function () {
    var p = pick([15, 35, 45, 12, 17, 23, 65, 85, 32]), n = 20 * R(6, 45), ten = n / 10, one = n / 100;
    var tens = Math.floor(p / 10), rest = p % 10, steps = ['10% = ' + fmt(ten)], parts = [];
    if (tens) { parts.push(fmt(ten * tens)); if (tens > 1) steps.push(tens * 10 + '% = ' + tens + ' × ' + fmt(ten) + ' = ' + fmt(ten * tens)); }
    if (rest === 5) { steps.push('5% = half of 10% = ' + fmt(ten / 2)); parts.push(fmt(ten / 2)); }
    else if (rest) { steps.push('1% = ' + fmt(one) + ', so ' + rest + '% = ' + fmt(one * rest)); parts.push(fmt(one * rest)); }
    steps.push(parts.join(' + ') + ' = ' + fmt(n * p / 100));
    return num(p + '% of ' + n, n * p / 100, steps);
  };
  T.chain = function () {
    var a = pick([10, 20, 25, 50]), b = pick([10, 20, 25, 50]), up = Math.random() < 0.7;
    var f1 = 1 + a / 100, f2 = up ? 1 - b / 100 : 1 + b / 100, net = clean((f1 * f2 - 1) * 100);
    var q = num('+' + a + '% then ' + (up ? '−' : '+') + b + '%: net change in %', net, [fmt(f1) + ' × ' + fmt(f2) + ' = ' + fmt(f1 * f2), 'Net change = ' + sign(net) + '%']);
    q.noEq = true;
    return q;
  };
  T.reverse = function () {
    var p = pick([25, 20, 50, 10, 5]), orig = 20 * R(2, 30), after = orig * (1 + p / 100), fx = { 25: '1.25 = 5/4, so × 4/5', 20: '1.2 = 6/5, so × 5/6', 50: '1.5 = 3/2, so × 2/3', 10: '1.1, so ÷ 1.1', 5: '1.05, so ÷ 1.05' };
    var q = num('After +' + p + '% it is ' + fmt(after) + '. Before?', orig, ['Divide by the factor ' + fx[p], fmt(after) + ' → ' + orig]);
    q.noEq = true;
    return q;
  };

  // ---------- checking & multiple choice ----------
  T.lastdigit = function () {
    var a, b; do { a = R(13, 89); b = R(13, 89); } while (a % 10 === 0 || b % 10 === 0 || a % 10 === 5 || b % 10 === 5);
    var p = a * b, ld = p % 10, dec = [];
    [-22, -14, -8, 6, 12, 18, 24, -4].forEach(function (k) { if ((p + k) % 10 !== ld) dec.push(p + k); });
    var q = num(a + ' × ' + b, p, ['Last digits: ' + a % 10 + ' × ' + b % 10 + ' = ' + (a % 10) * (b % 10) + ' → ends in ' + ld, 'Only ' + p + ' ends in ' + ld]);
    return mc(q, shuffle(dec));
  };
  T.size = function () {
    var a = R(11, 99) / 10, b = R(12, 89), p = clean(a * b);
    var q = num(fmt(a) + ' × ' + b, p, ['Round both: ≈ ' + Math.round(a) + ' × ' + Math.round(b / 10) * 10 + ' = ' + Math.round(a) * Math.round(b / 10) * 10, 'So the answer is about that size: ' + fmt(p) + ', not 10× bigger or smaller']);
    return mc(q, [p * 10, p / 10, p + R(1, 9) / 10 * (Math.random() < 0.5 ? 1 : -1) * 10]);
  };
  T.digitsum = function () {
    var a = R(23, 89), b = R(23, 89), p = a * b, dec = [];
    function ds(n) { while (n > 9) n = String(n).split('').reduce(function (s, c) { return s + +c; }, 0); return n; }
    [10, -10, 20, -20, 30, 100, -100].forEach(function (k) { if (ds(p + k) !== ds(p)) dec.push(p + k); });
    var q = num(a + ' × ' + b, p, ['Digit sums: ' + a + ' → ' + ds(a) + ', ' + b + ' → ' + ds(b) + ', ' + ds(a) + ' × ' + ds(b) + ' → ' + ds(ds(a) * ds(b)), 'Only ' + p + ' has digit sum ' + ds(p) + ' (the options share the last digit)']);
    return mc(q, shuffle(dec));
  };

  // ---------- sections ----------
  // drill: key of the app's 2-minute speed drills (app.js DRILLS)
  QM.TRICK_SECTIONS = [
    { id: 'add', title: 'Add', drill: 'add', tricks: [
      { id: 'ltr', name: 'Work left to right', when: 'Any 2–3 digit sum. Big parts first, as you say the number, and fold each carry in as you go.', ex: '478 + 365 → 700 → 830 → 843' },
      { id: 'roundc', name: 'Round and compensate', when: 'One number is just below a round one (398, 197).', ex: '398 + 247 = 400 + 247 − 2 = 645' },
      { id: 'give', name: 'Give and take', when: 'One number ends in 7, 8 or 9: move the few units it needs from the other number.', ex: '68 + 57 = 70 + 55 = 125' }],
      compare: ['ltr', 'roundc', 'give'] },
    { id: 'sub', title: 'Subtract', drill: 'sub', tricks: [
      { id: 'jump', name: 'Subtract in jumps', when: 'The default. Keep the first number whole and take away hundreds, then tens, then units. Splitting both numbers into columns leads to the smaller-from-larger mistake.', ex: '784 − 368 → 484 → 424 → 416' },
      { id: 'roundsub', name: 'Round and compensate', when: 'The number you take away is just below a round one (297, 198).', ex: '523 − 297 = 523 − 300 + 3 = 226' },
      { id: 'countup', name: 'Count up', when: 'The two numbers are close together: add on from the smaller.', ex: '903 − 886: 886 → 890 → 900 → 903 = 4 + 10 + 3 = 17' },
      { id: 'shift', name: 'Same change on both sides', when: 'The number you take away ends in 7, 8 or 9: add the same to both.', ex: '83 − 47 = 86 − 50 = 36' },
      { id: 'complement', name: 'Complements to 100 and 1000', when: 'Subtracting from 100 or 1000 (change, missing amounts).', ex: '1000 − 374: 3→6, 7→2, 4→6 = 626' }],
      compare: ['jump', 'roundsub', 'countup', 'complement'] },
    { id: 'mul', title: 'Multiply', drill: 'mul2', tricks: [
      { id: 'split1', name: 'Split a factor', when: 'Two digits × one digit: tens and units separately.', ex: '37 × 6 = 180 + 42 = 222' },
      { id: 'split2', name: 'Split the smaller 2-digit factor', when: 'Two digits × two digits with no shortcut.', ex: '47 × 23 = 940 + 141 = 1081' },
      { id: 'x25', name: '× 5 and × 25', when: 'Multiplying by 5 or 25: use 10 or 100 and divide.', ex: '64 × 25 = 6400 ÷ 4 = 1600' },
      { id: 'x99', name: '× 9, × 99, × 101', when: 'A factor next to 10 or 100.', ex: '36 × 99 = 3600 − 36 = 3564' },
      { id: 'x11', name: '× 11', when: 'A 2-digit number × 11.', ex: '47 × 11 → 4 | 11 | 7 → 517' },
      { id: 'dh', name: 'Double and halve', when: 'An even number × one ending in 5.', ex: '16 × 35 = 8 × 70 = 560' },
      { id: 'dos', name: 'Difference of squares', when: 'Both numbers the same distance from a round one.', ex: '48 × 52 = 50² − 2² = 2496' },
      { id: 'near100', name: 'Near 100', when: 'Both numbers in the 90s.', ex: '97 × 94: 97 − 6 = 91 | 3 × 6 = 18 → 9118' },
      { id: 'sq5', name: 'Squares ending in 5', when: '15², 35², 85²…', ex: '65²: 6 × 7 = 42 | 25 → 4225' },
      { id: 'sq50', name: 'Squares near 50', when: '41² to 59².', ex: '53² = 2500 + 300 + 9 = 2809' }],
      compare: ['split2', 'x25', 'x99', 'dh', 'dos', 'near100'] },
    { id: 'div', title: 'Divide', drill: 'div', tricks: [
      { id: 'simplify', name: 'Simplify first', when: 'Both numbers share a factor (both even).', ex: '840 ÷ 24 = 420 ÷ 12 = 210 ÷ 6 = 35' },
      { id: 'd5', name: '÷ 5 and ÷ 25', when: 'Dividing by 5 or 25: double or × 4, then shift.', ex: '345 ÷ 5 = 690 ÷ 10 = 69' },
      { id: 'splitdiv', name: 'Split the dividend', when: 'A 1-digit divisor and a 3-digit number.', ex: '882 ÷ 7 = (700 + 182) ÷ 7 = 100 + 26' }],
      compare: ['simplify', 'd5', 'splitdiv'] },
    { id: 'dec', title: 'Decimals', drill: 'dec', tricks: [
      { id: 'point', name: 'Ignore the point, then place it', when: 'Multiplying decimals.', ex: '0.6 × 0.07 → 42, 3 places → 0.042' },
      { id: 'shiftdiv', name: 'Shift both when dividing', when: 'Dividing by a decimal.', ex: '4.8 ÷ 0.6 = 48 ÷ 6 = 8' },
      { id: 'friendly', name: 'Friendly multipliers', when: '× 1.5, × 0.5, × 0.25, × 0.2.', ex: '68 × 1.5 = 68 + 34 = 102' }] },
    { id: 'frac', title: 'Fractions', drill: 'frac', tricks: [
      { id: 'fof', name: 'Fraction of a number: divide first', when: '3/8 of 64 and similar.', ex: '3/8 of 64 = 8 × 3 = 24' },
      { id: 'fadd', name: 'Add and subtract by cross-multiplying', when: 'Different denominators.', ex: '2/3 + 3/4 = (8 + 9)/12 = 17/12' },
      { id: 'fcmp', name: 'Compare by cross-multiplying', when: 'Which of two fractions is bigger.', ex: '5/7 vs 7/10 → 50 vs 49 → 5/7' },
      { id: 'fdiv', name: 'Divide by flipping', when: 'A fraction ÷ a fraction.', ex: '4/9 ÷ 2/3 = 4/9 × 3/2 = 2/3' }] },
    { id: 'pct', title: 'Percentages', drill: 'pct', tricks: [
      { id: 'swap', name: 'Swap the numbers', when: 'x% of y is hard but y% of x is easy.', ex: '16% of 25 = 25% of 16 = 4' },
      { id: 'build', name: 'Build from 10%, 5% and 1%', when: 'Any other percentage.', ex: '35% of 260 = 78 + 13 = 91' },
      { id: 'chain', name: 'Changes multiply', when: 'One change after another.', ex: '+20% then −20% → 1.2 × 0.8 = 0.96 → −4%' },
      { id: 'reverse', name: 'Reverse a percentage', when: 'You know the value after the change.', ex: 'After +25% it is 150 → 150 ÷ 1.25 = 120' }],
      compare: ['swap', 'build'] },
    { id: 'check', title: 'Checking & multiple choice', drill: 'mc', tricks: [
      { id: 'lastdigit', name: 'Last digit first', when: 'Options of the same size: work out only the last digit.', ex: '47 × 23 ends in 1 → only 1081 fits' },
      { id: 'size', name: 'Size check', when: 'Options differ by 10×. Round both numbers and keep only the size. When estimating, rounding down is faster and safer than rounding up.', ex: '6.6 × 21 ≈ 7 × 20 = 140 → pick 138.6, not 1386' },
      { id: 'digitsum', name: 'Digit-sum check', when: 'Options share the last digit.', ex: '34 × 27: 7 × 9 → 0 · 918 → 0 ✓' }] }
  ];

  // Generators for every trick id
  QM.TRICK_GEN = T;
  QM.trickById = function (id) {
    var out = null;
    QM.TRICK_SECTIONS.forEach(function (s) { s.tricks.forEach(function (t) { if (t.id === id) out = { t: t, sec: s }; }); });
    return out;
  };
  QM.trickQuestion = function (id) {
    var q = T[id](), info = QM.trickById(id);
    q.tag = info ? info.t.name : id;
    q.trick = id;
    return q;
  };

  // "Which way?": a problem built for one trick, answer = that trick's name
  QM.compareQuestion = function (secId) {
    var sec = QM.TRICK_SECTIONS.filter(function (s) { return s.id === secId; })[0];
    var ids = sec.compare, id = pick(ids), base = T[id](), info = QM.trickById(id);
    var others = shuffle(ids.filter(function (x) { return x !== id; })).slice(0, 3);
    var q = {
      prompt: base.prompt, answer: info.t.name, value: info.t.name, kind: 'text', noEq: true, mc: true,
      options: shuffle([info.t.name].concat(others.map(function (x) { return QM.trickById(x).t.name; }))),
      steps: ['Best: ' + info.t.name + '. ' + info.t.when].concat(base.steps), tag: 'Which way: ' + sec.title, cat: 'trick', ask: 'Which way is fastest?'
    };
    return q;
  };

  // ---------- Fact base ----------
  // Forward and reverse forms, since memory for 7 × 8 does not transfer to 56 ÷ 7 (Rickard & Bourne 1996).
  var FD = [[1, 2], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5], [1, 8], [3, 8], [5, 8], [7, 8], [1, 16], [3, 16], [5, 16], [1, 20], [1, 25], [1, 40], [1, 50], [1, 80], [1, 3], [2, 3], [1, 6], [5, 6], [1, 9], [1, 11], [1, 12], [1, 7]];
  function rd(x) { return Math.round(x * 10000) / 10000; }
  QM.FACT_SETS = [
    { id: 'tables', name: 'Times tables to 12 × 12', ex: '7 × 8 · 56 ÷ 7 · 7 × ? = 56', gen: function () { return tableQ(R(2, 12), R(2, 12)); } },
    { id: 'teens', name: '13–20 × 2–9', ex: '17 × 8 · 136 ÷ 8 · 17 × ? = 136', gen: function () { return tableQ(R(13, 20), R(2, 9)); } },
    { id: 'squares', name: 'Squares 1–30', ex: '23² · √529', gen: function () {
      var n = R(4, 30);
      return Math.random() < 0.6 ? num(n + '²', n * n, [n + '² = ' + n * n], 'fact') : num('√' + n * n, n, [n + '² = ' + n * n], 'fact');
    } },
    { id: 'fracdec', name: 'Fractions ↔ decimals ↔ %', ex: '3/8 → 0.375 · 0.375 → 3/8 · 37.5% → 3/8', slash: true, gen: function () {
      var p = pick(FD), f = F(p[0], p[1]), v = p[0] / p[1], term = [3, 6, 7, 9, 11, 12].indexOf(p[1]) < 0, t = R(0, 2);
      var line = fstr(f) + ' = ' + (term ? fmt(v) : '≈ ' + rd(v)) + ' = ' + (term ? fmt(v * 100) : '≈ ' + rd(v * 100).toFixed(2)) + '%';
      if (t === 0 && term) return num(fstr(f) + ' as a decimal', v, [line], 'fact');
      if (t === 1) { var q = frac((term ? fmt(v) : rd(v).toFixed(4)) + ' as a fraction', f, [line], 'fact'); q.noEq = true; return q; }
      var q2 = frac((term ? fmt(v * 100) : rd(v * 100).toFixed(2)) + '% as a fraction', f, [line], 'fact'); q2.noEq = true; return q2;
    } },
    { id: 'pow2', name: 'Powers of 2', ex: '2⁹ · 512 = 2^?', gen: function () {
      var k = R(2, 12);
      if (Math.random() < 0.6) return num('2' + sup(k), Math.pow(2, k), ['2' + sup(k) + ' = ' + Math.pow(2, k)], 'fact');
      var q = num(Math.pow(2, k) + ' = 2 to the power ?', k, ['2' + sup(k) + ' = ' + Math.pow(2, k)], 'fact'); q.noEq = true; return q;
    } },
    { id: 'comp', name: 'Pairs to 100 and 1000', ex: '100 − 37 · 374 + ? = 1000', gen: function () {
      var big = Math.random() < 0.5, tot = big ? 1000 : 100, n;
      do { n = big ? R(101, 989) : R(11, 98); } while (n % 10 === 0);
      if (Math.random() < 0.5) return num(tot + ' − ' + n, tot - n, [n + ' + ' + (tot - n) + ' = ' + tot], 'fact');
      var q = num(n + ' + ? = ' + tot, tot - n, [n + ' + ' + (tot - n) + ' = ' + tot], 'fact'); q.noEq = true; return q;
    } },
    { id: 'cubes', name: 'Cubes to 12', ex: '7³ · ∛343', gen: function () {
      var n = R(2, 12);
      return Math.random() < 0.6 ? num(n + '³', n * n * n, [n + '³ = ' + n * n * n], 'fact') : num('∛' + n * n * n, n, [n + '³ = ' + n * n * n], 'fact');
    } }
  ];
  function tableQ(a, b) {
    var t = R(0, 2), line = [a + ' × ' + b + ' = ' + a * b];
    if (t === 0) return num(Math.random() < 0.5 ? a + ' × ' + b : b + ' × ' + a, a * b, line, 'fact');
    if (t === 1) { var d = Math.random() < 0.5 ? a : b; return num(a * b + ' ÷ ' + d, a * b / d, line, 'fact'); }
    var q = num(a + ' × ? = ' + a * b, b, line, 'fact'); q.noEq = true; return q;
  }
  QM.factQuestion = function (setId) {
    var set = QM.FACT_SETS.filter(function (s) { return s.id === setId; })[0];
    var q = set.gen(); q.tag = 'Fact: ' + set.name; return q;
  };
})();
