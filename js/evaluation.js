/* Evaluation in the Math4Speed format (Loenneker et al., 2024, doi 10.1037/cep0000347): four pages of 50 questions,
   two minutes each. Same number ranges and the same half easy, half harder mix as the study, with new numbers each time. */
(function () {
  'use strict';
  var QM = (window.QM = window.QM || {});
  var PAGE_NAMES = { add: 'Addition', sub: 'Subtraction', mul: 'Multiplication', div: 'Division' };

  // Correct answers at each percentile, read from the study's published curves (1,063 young adults, on paper).
  var PCT = [5, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 95, 99];
  var SCORES = {
    add: [15, 18, 21, 22, 23, 25, 27, 29, 31, 32, 34, 38, 42, 48],
    sub: [6, 8, 11, 12, 13, 15, 17, 19, 21, 22, 23, 27, 31, 42],
    mul: [6, 8, 10, 12, 13, 15, 17, 19, 22, 24, 27, 34, 41, 48],
    div: [4, 5, 8, 9, 11, 13, 16, 19, 22, 23, 25, 32, 37, 46],
    all: [38, 45, 54, 58, 62, 69, 77, 85, 95, 101, 107, 126, 145, 178]
  };
  // -> { value: 1..99, text: 'about the 83rd' }
  function percentile(page, score) {
    var s = SCORES[page], n = s.length, v;
    if (score < s[0]) return { value: 4, text: 'below the 5th' };
    if (score > s[n - 1]) return { value: 99.5, text: 'above the 99th' };
    for (var i = n - 1; i > 0 && s[i] > score; i--) { /* find the step the score is on */ }
    v = i === n - 1 ? 99 : PCT[i] + (PCT[i + 1] - PCT[i]) * (score - s[i]) / (s[i + 1] - s[i]);
    v = Math.round(v);
    return { value: v, text: 'about the ' + v + ordinal(v) };
  }
  function ordinal(n) { var d = n % 10, t = n % 100; return t > 10 && t < 14 ? 'th' : d === 1 ? 'st' : d === 2 ? 'nd' : d === 3 ? 'rd' : 'th'; }

  function ri(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = ri(0, i), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function q(prompt, value, tag, cat) { return { prompt: prompt, value: value, answer: String(value), kind: 'num', tag: tag, cat: cat }; }
  // One candidate question; `hard` = with a carry or borrow, or with a 12-19 number
  function one(page, hard) {
    var a, b, c;
    if (page === 'add') {
      do { a = ri(12, 75); b = ri(12, 75); } while (a === b || a % 10 === 0 || b % 10 === 0 || a + b > 99 || (a + b) % 10 === 0 || (a % 10 + b % 10 > 9) !== hard);
      return q(a + ' + ' + b, a + b, 'Addition \u00b7 ' + (hard ? '1 carry' : 'no carry'), 'add');
    }
    if (page === 'sub') {
      do { a = ri(35, 98); b = ri(12, 79); } while (a - b < 11 || a % 10 === 0 || b % 10 === 0 || (a - b) % 10 === 0 || (a % 10 < b % 10) !== hard);
      return q(a + ' \u2212 ' + b, a - b, 'Subtraction \u00b7 ' + (hard ? '1 borrow' : 'no borrow'), 'sub');
    }
    a = ri(2, 9);
    if (hard) b = ri(12, 19); else do { b = ri(2, 9); } while (b === a);
    if (Math.random() < 0.5) { c = a; a = b; b = c; }
    if (page === 'mul') return q(a + ' \u00d7 ' + b, a * b, 'Multiplication ' + (hard ? '1d \u00d7 2d' : '1d \u00d7 1d'), 'mul');
    return q(a * b + ' \u00f7 ' + b, a, 'Division by ' + (b > 9 ? '2' : '1') + '-digit', 'div');
  }
  // 25 easy and 25 harder questions, shuffled, none repeated
  function page50(page) {
    var seen = {}, out = [];
    [false, true].forEach(function (hard) {
      var n = 0;
      while (n < 25) {
        var x = one(page, hard), key = x.prompt.split(/ [+\u00d7] /).sort().join('|');
        if (seen[key]) continue;
        seen[key] = 1; out.push(x); n++;
      }
    });
    return shuffle(out);
  }

  QM.EVAL = { PAGE_NAMES: PAGE_NAMES, PER_PAGE: 50, EVERY_DAYS: 14, PCT: PCT, SCORES: SCORES, percentile: percentile, page50: page50 };
})();
