/*
 * Quick Math – progress layer (ranks, personal bests, streaks, history, JSON backup)
 * Plain browser script, no build step. Exposes window.QMProgress.
 *
 * Usage from the app, at the end of a run:
 *   const result = QMProgress.recordSession({
 *     presetId: 'optiver80',          // any string; known ids get calibrated bars
 *     label: 'Optiver 80 in 8',       // optional display name
 *     durationSec: 480,               // time limit (or time used)
 *     correct: 61, wrong: 3,          // counts
 *     scoring: 'net',                 // 'net' = correct - wrong, 'correct' = correct only
 *     questions: [{ prompt:'7*8', answer:56, given:56, ms:1800, ok:true, type:'mul' }], // optional
 *     startedAt: Date.now(),          // optional
 *     bar: 45,                        // optional: target (Gold score) for a preset without its own rank table (user edits in settings still win)
 *     unranked: false                 // optional: true = keep in history/streak but not in ranks or bests (e.g. mistake review)
 *   });
 *   QMProgress.defineTests({ lvl1: { label, scoring, durationSec, ranks: [silver, gold, platinum, diamond, master] } }); // once, at start
 *   Questions may carry `type` or `tag` (used for the built-in weak-spots table).
 *   renderDashboard(el, { weakSpots: false, historyLimit: 25, onImport: fn, onReset: fn }) ; export/import also carries every other 'qm.*' localStorage key.
 *   QMProgress.renderResult(document.getElementById('result'), result);
 *   QMProgress.renderDashboard(document.getElementById('progress'));
 */
(function (global) {
  'use strict';

  var KEY = 'qm.progress.v1';
  var VERSION = 1;
  var BUILD = '2026-12-23.1';   // shown on the Progress page; bump on every change so a stale cached copy is obvious
  var MAX_SESSIONS = 3000;          // history cap
  var KEEP_QUESTIONS_FOR = 100;      // keep per-question detail only for the latest N runs (storage size)

  // Labels for the known tests when the app has not called defineTests(). `bar` = target = the Gold score.
  var DEFAULT_PRESETS = {
    optiver80: { label: 'Optiver 80 in 8', bar: 58, scoring: 'net', durationSec: 480 },
    akuna80:   { label: 'Akuna 80 in 8 (typed)', bar: 60, scoring: 'net', durationSec: 480 },
    flow60:    { label: 'Flow Traders 60 in 6', bar: 44, scoring: 'net', durationSec: 360 },
    zetamac:   { label: 'Zetamac 120s', bar: 26, scoring: 'correct', durationSec: 120 },
    imcseq:    { label: 'IMC sequences', bar: 23, scoring: 'correct', durationSec: 1080 },
    maven:     { label: 'Maven style', bar: 38, scoring: 'correct', durationSec: 300 }
  };
  // Rank tables given by the app: id -> { label, scoring, durationSec, ranks }.
  var TESTS = {};
  // GUESS: for custom drills with no target, 13 correct per minute (= Level 2 Gold, 26 in 120 s).
  var FALLBACK_PER_MIN = 13;

  // Ranks start at a percentile of the young adults in published studies (estimates, see docs/mental-math-percentiles-research.md).
  // `shape` = starting score relative to Gold, used only for tests without their own table (custom presets).
  var RANKS = [
    { id: 'bronze',   name: 'Bronze',   shape: 0,    color: '#b0753e' },
    { id: 'silver',   name: 'Silver',   shape: 0.75, color: '#9aa4ad' },
    { id: 'gold',     name: 'Gold',     shape: 1,    color: '#d4a72c' },
    { id: 'platinum', name: 'Platinum', shape: 1.15, color: '#3fb6a8' },
    { id: 'diamond',  name: 'Diamond',  shape: 1.25, color: '#4c8ef7' },
    { id: 'master',   name: 'Master',   shape: 1.4,  color: '#a35cf0' }
  ];
  // Rank rule: median of the last 10 runs. A rank is lost only when the median falls more than 5% under its starting
  // score. Gold and above are reached at 90% accuracy over those runs; under 88% costs one rank, never more.
  var RANK_WINDOW = 10, MIN_RUNS = 5, CUSHION = 0.05, ACC_REACH = 0.90, ACC_LOSE = 0.88;

  var DEFAULT_SETTINGS = { dailyGoal: 2, bars: {} };

  // ---------- storage ----------
  function emptyData() {
    return { version: VERSION, sessions: [], settings: clone(DEFAULT_SETTINGS), createdAt: Date.now() };
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var memoryFallback = null;
  function load() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (!raw) return emptyData();
      var d = JSON.parse(raw);
      return normalise(d);
    } catch (e) {
      return memoryFallback || emptyData();
    }
  }
  function save(d) {
    trim(d);
    try { global.localStorage.setItem(KEY, JSON.stringify(d)); }
    catch (e) { memoryFallback = d; console.warn('QMProgress: could not write localStorage', e); }
  }
  function normalise(d) {
    if (!d || typeof d !== 'object') return emptyData();
    if (!Array.isArray(d.sessions)) d.sessions = [];
    d.settings = Object.assign(clone(DEFAULT_SETTINGS), d.settings || {});
    if (!d.settings.bars || typeof d.settings.bars !== 'object') d.settings.bars = {};
    // removed runs: id -> time removed. Kept so a sync with another device does not bring them back.
    if (!d.deleted || typeof d.deleted !== 'object') d.deleted = {};
    // better error classifier (v2): relabel automatic guesses the user never edited
    if (d.errVer !== 2) {
      d.sessions.forEach(function (x) {
        if (!x.questions || (x.errsAt && x.errsAt !== x.endedAt)) return;
        x.questions.forEach(function (q) { if (!q.ok) { var e = guessError(q); if (e) q.err = e; else delete q.err; } });
        x.errs = errCounts(x.questions); x.errsAt = x.endedAt;
      });
      d.errVer = 2;
    }
    d.version = VERSION;
    return d;
  }
  function trim(d) {
    d.sessions.sort(function (a, b) { return a.endedAt - b.endedAt; });
    if (d.sessions.length > MAX_SESSIONS) d.sessions = d.sessions.slice(-MAX_SESSIONS);
    var n = d.sessions.length;
    for (var i = 0; i < n - KEEP_QUESTIONS_FOR; i++) {
      var s = d.sessions[i];
      if (s.questions) { s.typeStats = s.typeStats || typeStatsOf(s.questions); delete s.questions; }
    }
  }

  // ---------- helpers ----------
  // ---------- error labels ----------
  // Five types, each with its own fix. A wrong answer is checked against the mistakes people typically
  // make with those numbers (lost carry or borrow, a wrong table fact, the decimal point in the wrong place,
  // the wrong method, or a different question solved), using the question's own numbers.
  var ERR_KINDS = [['fact', 'Fact'], ['carry', 'Carry'], ['place', 'Place value'], ['method', 'Method'], ['misread', 'Misread']];
  var ERR_FIX = {
    fact: 'A basic fact came out wrong (like 7 × 8 = 54). Drill that set in Tricks → Fact base until it is instant.',
    carry: 'A carry or borrow got lost. Work left to right and fold each carry into the running total as you go, or round and compensate (68 + 57 = 70 + 55).',
    place: 'Right digits, wrong size: the decimal point or the zeros. Estimate the size first (round both numbers), then place the point.',
    method: 'The approach was wrong, not a slip. Learn that section\u2019s method in Tricks and do its Which way?',
    misread: 'You answered a different question (other operation, swapped digits, wrong number). Read the whole question once before you start.'
  };
  function pnum(s) {
    s = String(s == null ? '' : s).trim().replace(/,/g, '.').replace(/[\u2212\u2013]/g, '-');
    var m = s.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    if (m) return +m[2] ? +m[1] / +m[2] : null;
    if (!/^-?\d*\.?\d+%?$/.test(s)) return null;
    var v = parseFloat(s); return isFinite(v) ? v : null;
  }
  function near(x, y) { return x != null && y != null && Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(y)); }
  function decs(x) { var t = String(+(+x).toFixed(8)); return t.indexOf('.') < 0 ? 0 : t.split('.')[1].length; }
  function revDigits(n) { var s = String(n); return s.indexOf('.') >= 0 || s.length < 2 ? null : +s.split('').reverse().join(''); }
  // a OP b in the prompt; fractions stay as numbers
  function parseQ(p) {
    p = String(p || '').replace(/[\u2212\u2013]/g, '-').replace(/\u00d7/g, '*').replace(/\u00f7/g, '/').replace(/\s*=\s*$/, '').trim();
    var N = '(\\d+(?:\\.\\d+)?(?:\\/\\d+)?)', m;
    var f = function (x) { return pnum(x); };
    if ((m = p.match(new RegExp('^' + N + ' ([-+*/]) ' + N + '$')))) return { t: 'bin', op: m[2], a: f(m[1]), b: f(m[3]), fa: m[1], fb: m[3] };
    if ((m = p.match(new RegExp('^' + N + ' ([-+*/]) \\? = ' + N + '$')))) return { t: 'miss2', op: m[2], a: f(m[1]), c: f(m[3]) };
    if ((m = p.match(new RegExp('^\\? ([-+*/]) ' + N + ' = ' + N + '$')))) return { t: 'miss1', op: m[1], b: f(m[2]), c: f(m[3]) };
    if ((m = p.match(new RegExp('^' + N + '% of ' + N + '$')))) return { t: 'pctof', p: f(m[1]), n: f(m[2]) };
    if ((m = p.match(new RegExp('^' + N + ' is what % of ' + N + '$')))) return { t: 'whatpct', x: f(m[1]), y: f(m[2]) };
    if ((m = p.match(new RegExp('^' + N + ' (increased|decreased) by ' + N + '%$')))) return { t: 'pctchg', n: f(m[1]), up: m[2] === 'increased', p: f(m[3]) };
    if ((m = p.match(/^(\d+)\/(\d+) of (\d+(?:\.\d+)?)$/))) return { t: 'fracof', u: +m[1], d: +m[2], n: +m[3] };
    if ((m = p.match(/^(\d+)\/(\d+) as a decimal$/))) return { t: 'fdec', u: +m[1], d: +m[2] };
    return null;
  }
  function calc(op, a, b) { return op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : b ? a / b : null; }
  // compare digit columns of two integers: how many differ, and whether every difference is a carry-sized ±1
  function columns(x, y) {
    var s = String(Math.abs(x)), t = String(Math.abs(y)), L = Math.max(s.length, t.length);
    s = s.padStart(L, '0'); t = t.padStart(L, '0');
    var n = 0, ones = true;
    for (var i = 0; i < L; i++) if (s[i] !== t[i]) { n++; var dd = Math.abs(+s[i] - +t[i]); if (dd !== 1 && dd !== 9) ones = false; }
    return { n: n, ones: ones };
  }
  function isPow10(r) { if (!(r > 0)) return false; var k = Math.log(r) / Math.LN10; return Math.abs(k - Math.round(k)) < 1e-9 && Math.round(k) !== 0; }
  // Typing slip: swapped neighbours, or one digit dropped or doubled
  function typo(g, a) {
    if (g === a) return false;
    if (g.length === a.length) {
      var d = []; for (var i = 0; i < g.length; i++) if (g[i] !== a[i]) d.push(i);
      return d.length === 2 && d[1] === d[0] + 1 && g[d[0]] === a[d[1]] && g[d[1]] === a[d[0]];
    }
    var lo = g.length < a.length ? g : a, hi = g.length < a.length ? a : g;
    if (hi.length !== lo.length + 1 || lo.length < 2) return false;
    for (var j = 0; j < hi.length; j++) if (hi.slice(0, j) + hi.slice(j + 1) === lo) return true;
    return false;
  }
  // + − × on numbers: carry, fact or method from the size and shape of the difference
  function arith(op, a, b, A, G) {
    var k = Math.pow(10, Math.max(decs(a), decs(b), decs(A), decs(G)));
    var ai = Math.round(a * k), bi = Math.round(b * k), Ai = Math.round(A * k), Gi = Math.round(G * k);
    if (op === '*') { k = Math.pow(10, Math.max(decs(A), decs(G))); Ai = Math.round(A * k); Gi = Math.round(G * k); }
    var diff = Gi - Ai, ad = Math.abs(diff), col = columns(Gi, Ai);
    if (op === '+' || op === '-') {
      // column-by-column without carrying (lost carry), or smaller-from-larger digit (lost borrow)
      var s = String(Math.abs(ai)), t = String(Math.abs(bi)), L = Math.max(s.length, t.length), nc = '', sl = '';
      s = s.padStart(L, '0'); t = t.padStart(L, '0');
      for (var i = 0; i < L; i++) { nc += op === '+' ? (+s[i] + +t[i]) % 10 : (+s[i] - +t[i] + 10) % 10; sl += Math.abs(+s[i] - +t[i]); }
      if (op === '+' && +nc === Gi) return 'carry';
      if (op === '-' && +sl === Gi) return 'carry';
      if (ad >= 10 && isPow10(ad)) return 'carry';
      if (col.n && col.ones && ad >= 10) return 'carry';
      if (col.n === 1) return 'fact';
      if (ad < 10) return 'fact';
      return ad <= Math.abs(Ai) * 0.15 ? 'carry' : 'method';
    }
    // multiplication
    var small = Math.min(Math.abs(a), Math.abs(b)), big = Math.max(Math.abs(a), Math.abs(b));
    if (big <= 12 && a === Math.round(a) && b === Math.round(b)) return 'fact';           // a times-table fact
    if (ad >= 10 && isPow10(ad)) return 'carry';
    var ua = Math.round(Math.abs(a) * Math.pow(10, decs(a))), ub = Math.round(Math.abs(b) * Math.pow(10, decs(b)));
    for (var p = 1; p <= 100000; p *= 10) for (var m = 1; m <= 9; m++) {
      if (ad === m * ua * p || ad === m * ub * p) return 'fact';                                  // one partial product off by m groups
    }
    if (col.n === 1 && !col.ones) return 'fact';
    if (col.n && col.ones) return 'carry';
    return ad <= Math.abs(Ai) * 0.1 ? 'fact' : 'method';
  }
  function guessError(q) {
    if (!q || q.ok) return null;
    var gs = String(q.given == null ? '' : q.given).trim(), as = String(q.answer == null ? '' : q.answer).trim();
    if (!gs) return null;
    var tag = String(q.tag || '');
    if (/^Sequence|^Letters/.test(tag)) {
      var gn = pnum(gs), an = pnum(as);
      if (gn != null && an != null && typo(gs, as)) return 'misread';
      return gn != null && an != null && Math.abs(gn - an) <= Math.max(2, Math.abs(an) * 0.05) ? 'fact' : 'method';
    }
    var G = pnum(gs), A = pnum(as);
    if (G == null || A == null) return 'misread';
    if (near(G, -A)) return 'misread';
    var gd = gs.replace(/[^0-9]/g, ''), ad = as.replace(/[^0-9]/g, '');
    // checked after the question's own likely mistakes: right digits at the wrong size, or a typing slip
    var shape = function () {
      if (A !== 0 && G !== 0 && isPow10(Math.abs(G / A)) && Math.abs(G / A) <= 1e4 && Math.abs(A / G) <= 1e4) return 'place';
      if (gd && ad && typo(gd, ad)) return 'misread';
      return null;
    };
    var P = parseQ(q.prompt);
    if (!P) return shape() || (Math.abs(G - A) <= Math.abs(A) * 0.1 ? 'fact' : 'method');
    var alt = function (v, kind) { return near(G, v) ? kind : null; }, r;
    if (P.t === 'bin') {
      var a = P.a, b = P.b, op = P.op, frac = /\//.test(P.fa + P.fb);
      // another operation on the same numbers, or the numbers read the wrong way round
      if (frac) {
        var fa0 = P.fa.split('/'), fb0 = P.fb.split('/');
        if (fa0.length === 2 && fb0.length === 2 && (op === '+' || op === '-') && (r = alt(calc(op, +fa0[0], +fb0[0]) / calc(op, +fa0[1], +fb0[1]), 'method'))) return r;
        if (op === '/' && ((r = alt(a * b, 'method')) || (r = alt(b / a, 'method')))) return r;
      }
      var ops = ['+', '-', '*', '/'];
      for (var i = 0; i < ops.length; i++) if (ops[i] !== op && (r = alt(calc(ops[i], a, b), 'misread'))) return r;
      if (op === '-' || op === '/') if ((r = alt(calc(op, b, a), 'misread'))) return r;
      var ra = revDigits(a), rb = revDigits(b);
      if (ra != null && (r = alt(calc(op, ra, b), 'misread'))) return r;
      if (rb != null && (r = alt(calc(op, a, rb), 'misread'))) return r;
      if (frac) {
        var fa = P.fa.split('/'), fb = P.fb.split('/');
        if (fa.length === 2 && fb.length === 2) {
          if ((op === '+' || op === '-') && (r = alt(calc(op, +fa[0], +fb[0]) / calc(op, +fa[1], +fb[1]), 'method'))) return r;   // added across
          if (op === '/' && (r = alt(a * b, 'method'))) return r;
          if (op === '/' && (r = alt(b / a, 'method'))) return r;   // flipped the wrong fraction
        }
        return shape() || (Math.abs(G - A) <= Math.abs(A) * 0.15 ? 'fact' : 'method');
      }
      if ((op === '+' || op === '-') && a === Math.round(a) && b === Math.round(b)) {
        // column by column without the carry, or the smaller digit taken from the larger (a skipped borrow)
        var cs = String(a), ct = String(b), cL = Math.max(cs.length, ct.length), nc = '', sl = '';
        cs = cs.padStart(cL, '0'); ct = ct.padStart(cL, '0');
        for (var ci = 0; ci < cL; ci++) { nc += op === '+' ? (+cs[ci] + +ct[ci]) % 10 : (+cs[ci] - +ct[ci] + 10) % 10; sl += Math.abs(+cs[ci] - +ct[ci]); }
        if ((op === '+' && +nc === G) || (op === '-' && (+sl === G || +nc === G))) return 'carry';
        if (arith(op, a, b, A, G) === 'carry' && !typo(gd, ad)) return 'carry';
      }
      if ((op === '+' || op === '-') && a === Math.round(a) && b === Math.round(b)) {
        var lost = arith(op, a, b, A, G);
        if (lost === 'carry' && String(Math.abs(G)).length < String(Math.abs(A)).length) return 'carry';   // the top carry dropped
      }
      if ((r = shape())) return r;
      // a decimal point lined up wrongly in + or −
      if ((op === '+' || op === '-') && (decs(a) || decs(b))) {
        var sh = [10, 0.1, 100, 0.01];
        for (var s2 = 0; s2 < sh.length; s2++) if (alt(calc(op, a * sh[s2], b), 1) || alt(calc(op, a, b * sh[s2]), 1)) return 'place';
      }
      if (op === '*' && (decs(a) || decs(b))) {
        for (var e = -3; e <= 3; e++) if (e && alt(A * Math.pow(10, e), 1)) return 'place';
      }
      if (op === '/') {
        if ((r = shape())) return r;
        if (A === Math.round(A) && Math.abs(G - A) === 1) return 'fact';
        if (G === Math.round(G) && Math.abs(G * b - a) < Math.abs(b) && Math.abs(G - A) < 1) return 'fact';
        if (A === Math.round(A) && Math.abs(G - A) <= 3 && b <= 12) return 'fact';
        if (A === Math.round(A) && G === Math.round(G)) {
          // check the multiplication back: G × b close to a means a slip in one step
          var back = columns(Math.round(G * b), Math.round(a));
          if (back.n === 1) return 'fact';
        }
        return Math.abs(G - A) <= Math.abs(A) * 0.1 ? 'carry' : 'method';
      }
      return arith(op, a, b, A, G);
    }
    if (P.t === 'miss2' || P.t === 'miss1') {
      // x op ? = c : using the same operation instead of its inverse is a method error
      var x = P.t === 'miss2' ? P.a : P.b, c = P.c, o = P.op;
      if ((r = alt(calc(o, x, c), 'method')) || (r = alt(calc(o, c, x), 'method'))) return r;
      if ((r = shape())) return r;
      if (o === '+') return arith('-', c, x, A, G);
      if (o === '-') return P.t === 'miss2' ? arith('-', x, c, A, G) : arith('+', c, x, A, G);
      if (o === '*') return Math.abs(G - A) <= Math.abs(A) * 0.1 ? 'carry' : (A === Math.round(A) && Math.abs(G - A) === 1 ? 'fact' : 'method');
      if (o === '/') return P.t === 'miss2' ? (Math.abs(G - A) <= Math.max(1, Math.abs(A) * 0.1) ? 'fact' : 'method') : arith('*', x, c, A, G);
    }
    if (P.t === 'pctof') {
      if ((r = alt(P.n / P.p * 100, 'method')) || (r = alt(P.n - P.p / 100 * P.n, 'method'))) return r;
      return shape() || (Math.abs(G - A) <= Math.abs(A) * 0.1 ? 'fact' : 'method');
    }
    if (P.t === 'whatpct') {
      if ((r = alt(P.y / P.x * 100, 'method')) || (r = alt(100 - A, 'method'))) return r;
      return shape() || (Math.abs(G - A) <= Math.abs(A) * 0.1 ? 'fact' : 'method');
    }
    if (P.t === 'pctchg') {
      var ch = P.n * P.p / 100;
      if ((r = alt(ch, 'method')) || (r = alt(P.up ? P.n + P.p : P.n - P.p, 'method'))) return r;
      if ((r = alt(P.up ? P.n - ch : P.n + ch, 'misread'))) return r;
      return shape() || (Math.abs(G - A) <= Math.abs(A) * 0.05 ? 'fact' : 'method');
    }
    if (P.t === 'fracof') {
      if ((r = alt(P.n / P.d, 'method')) || (r = alt(P.n * P.u, 'method')) || (r = alt(P.n * P.d / P.u, 'method'))) return r;
      return shape() || (Math.abs(G - A) <= Math.abs(A) * 0.1 ? 'fact' : 'method');
    }
    if (P.t === 'fdec') {
      if ((r = alt(P.d / P.u, 'misread'))) return r;
      return shape() || (Math.abs(G - A) <= Math.abs(A) * 0.15 ? 'fact' : 'method');
    }
    return 'method';
  }
  function errCounts(qs) { var c = {}; (qs || []).forEach(function (q) { if (!q.ok && q.err) c[q.err] = (c[q.err] || 0) + 1; }); return c; }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function median(a) {
    if (!a.length) return 0;
    var s = a.slice().sort(function (x, y) { return x - y; }), m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  function dayKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function addDays(key, n) {
    var p = key.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2] + n);
    return dayKey(d.getTime());
  }
  function typeStatsOf(questions) {
    var t = {};
    (questions || []).forEach(function (q) {
      var k = q.type || q.tag || 'other';
      t[k] = t[k] || { n: 0, ok: 0, ms: 0 };
      t[k].n++; if (q.ok) t[k].ok++; t[k].ms += +q.ms || 0;
    });
    return t;
  }

  function presetInfo(d, presetId, session) {
    var test = TESTS[presetId], base = test || DEFAULT_PRESETS[presetId] || {};
    var dur = (session && session.durationSec) || base.durationSec || 60;
    if (!session) { var prev = sessionsFor(d, presetId); session = prev[prev.length - 1]; }
    var edited = d.settings.bars[presetId], bar = edited, estimated = false;
    // a test with its own table always uses today's target, not the one saved with an old run
    if (bar == null && test && test.ranks) bar = test.ranks[1];
    if (bar == null && session && +session.bar > 0) bar = +session.bar;
    if (bar == null) bar = base.bar;
    if (bar == null) { bar = Math.max(1, Math.round(FALLBACK_PER_MIN * dur / 60)); estimated = true; }
    return {
      id: presetId,
      label: (session && session.label) || base.label || presetId,
      bar: bar,
      edited: edited != null,
      barEstimated: estimated,
      scoring: (session && session.scoring) || base.scoring || 'correct'
    };
  }
  // The ranks of one test with their starting scores. An edited target moves all of them in proportion.
  function ladder(presetId, bar) {
    var table = TESTS[presetId] && TESTS[presetId].ranks, out = [{ r: RANKS[0], min: 0 }];
    RANKS.slice(1).forEach(function (r, i) {
      if (table && table[i] == null) return;
      var min = table ? table[i] * bar / table[1] : r.shape * bar;
      out.push({ r: r, min: table && bar === table[1] ? min : Math.round(min * 2) / 2 });
    });
    return out;
  }

  // ---------- core computations ----------
  function sessionsFor(d, presetId) {
    return d.sessions.filter(function (s) { return s.presetId === presetId && !s.unranked; });
  }

  function computeRank(d, presetId) {
    var list = sessionsFor(d, presetId);
    if (!list.length) return null;
    var info = presetInfo(d, presetId, list[list.length - 1]);
    var L = ladder(presetId, info.bar), gold = L.findIndex(function (x) { return x.r.id === 'gold'; });
    var held = 0, low = false, med = 0, acc = 0;
    // replay the runs in order, because keeping a rank is easier than reaching it
    for (var i = 0; i < list.length; i++) {
      var w = list.slice(Math.max(0, i + 1 - RANK_WINDOW), i + 1), c = 0, x = 0, want = 0;
      med = median(w.map(function (s) { return s.score; }));
      w.forEach(function (s) { c += s.correct; x += s.wrong; });
      acc = c + x ? c / (c + x) : 0;
      for (var k = 0; k < L.length; k++) if (med >= L[k].min) want = k;
      if (want > held) held = acc >= ACC_REACH ? want : Math.max(held, Math.min(want, gold - 1));
      else if (want < held && med < L[held].min * (1 - CUSHION)) held = want;
      if (acc >= ACC_REACH) low = false; else if (acc < ACC_LOSE) low = true;
    }
    var lost = low && held >= gold, at = lost ? held - 1 : held, cur = L[at], next = L[at + 1] || null;
    var r = {
      id: cur.r.id, name: cur.r.name, color: cur.r.color, min: cur.min, accuracy: acc,
      ratio: med / info.bar, medianScore: Math.round(med * 10) / 10,
      // the score is there, the accuracy is not
      cappedByAccuracy: lost || (!!next && at + 1 >= gold && med >= next.min && acc < ACC_REACH),
      lostByAccuracy: lost,
      next: next ? { name: next.r.name, min: next.min } : null,
      nextScore: next ? next.min : null,
      goldOrMore: at >= gold,
      runs: Math.min(list.length, RANK_WINDOW),
      provisional: list.length < MIN_RUNS,
      presetId: presetId, label: info.label, bar: info.bar, barEstimated: info.barEstimated
    };
    return r;
  }

  function computeBests(d, presetId) {
    var list = sessionsFor(d, presetId);
    if (!list.length) return null;
    var b = { runs: list.length, bestScore: null, bestAccuracy: null, fastestSecPerAnswer: null, bestRunStreak: null };
    list.forEach(function (s) {
      if (!b.bestScore || s.score > b.bestScore.value) b.bestScore = { value: s.score, at: s.endedAt };
      var att = s.correct + s.wrong;
      // GUESS: accuracy only counts for runs with at least 20 answers, so a 3/3 run doesn't win.
      if (att >= 20 && (!b.bestAccuracy || s.accuracy > b.bestAccuracy.value)) b.bestAccuracy = { value: s.accuracy, at: s.endedAt };
      if (s.correct >= 10 && s.secPerAnswer && (!b.fastestSecPerAnswer || s.secPerAnswer < b.fastestSecPerAnswer.value))
        b.fastestSecPerAnswer = { value: s.secPerAnswer, at: s.endedAt };
      if (s.bestRunStreak != null && (!b.bestRunStreak || s.bestRunStreak > b.bestRunStreak.value))
        b.bestRunStreak = { value: s.bestRunStreak, at: s.endedAt };
    });
    return b;
  }

  function computeStreak(d) {
    var days = {};
    d.sessions.forEach(function (s) { var k = dayKey(s.endedAt); days[k] = (days[k] || 0) + 1; });
    var keys = Object.keys(days).sort();
    var longest = 0, run = 0, prev = null;
    keys.forEach(function (k) {
      run = prev && addDays(prev, 1) === k ? run + 1 : 1;
      if (run > longest) longest = run;
      prev = k;
    });
    var today = dayKey(Date.now()), current = 0, cursor = days[today] ? today : addDays(today, -1);
    while (days[cursor]) { current++; cursor = addDays(cursor, -1); }
    return { current: current, longest: longest, practisedToday: !!days[today], runsToday: days[today] || 0,
             dailyGoal: d.settings.dailyGoal, days: days };
  }

  function computeWeakSpots(d, lastN) {
    var agg = {};
    d.sessions.slice(-(lastN || 30)).forEach(function (s) {
      var t = s.typeStats || typeStatsOf(s.questions);
      Object.keys(t).forEach(function (k) {
        agg[k] = agg[k] || { n: 0, ok: 0, ms: 0 };
        agg[k].n += t[k].n; agg[k].ok += t[k].ok; agg[k].ms += t[k].ms;
      });
    });
    return Object.keys(agg).map(function (k) {
      var a = agg[k];
      return { type: k, answered: a.n, accuracy: a.n ? a.ok / a.n : 0, avgSec: a.n ? a.ms / a.n / 1000 : 0 };
    }).filter(function (x) { return x.answered >= 5; })
      .sort(function (a, b) { return (a.accuracy - b.accuracy) || (b.avgSec - a.avgSec); });
  }

  var onlineInFlight = null;
  // ---------- tiny raw-DEFLATE decoder (port of tinf, zlib licence) ----------
  // Used so a sync code can be read in any browser, even where DecompressionStream('deflate-raw')
  // is missing or throws (older iPhone Safari).
  var inflateRaw = (function () {
    function Tree() { this.table = new Uint16Array(16); this.trans = new Uint16Array(288); }
    var sltree = new Tree(), sdtree = new Tree();
    var lengthBits = new Uint8Array(30), lengthBase = new Uint16Array(30);
    var distBits = new Uint8Array(30), distBase = new Uint16Array(30);
    var clcidx = new Uint8Array([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
    function buildBitsBase(bits, base, delta, first) {
      var i, sum;
      for (i = 0; i < delta; ++i) bits[i] = 0;
      for (i = 0; i < 30 - delta; ++i) bits[i + delta] = (i / delta) | 0;
      for (sum = first, i = 0; i < 30; ++i) { base[i] = sum; sum += 1 << bits[i]; }
    }
    buildBitsBase(lengthBits, lengthBase, 4, 3);
    buildBitsBase(distBits, distBase, 2, 1);
    lengthBits[28] = 0; lengthBase[28] = 258;
    (function () {
      var i;
      for (i = 0; i < 7; ++i) sltree.table[i] = 0;
      sltree.table[7] = 24; sltree.table[8] = 152; sltree.table[9] = 112;
      for (i = 0; i < 24; ++i) sltree.trans[i] = 256 + i;
      for (i = 0; i < 144; ++i) sltree.trans[24 + i] = i;
      for (i = 0; i < 8; ++i) sltree.trans[24 + 144 + i] = 280 + i;
      for (i = 0; i < 112; ++i) sltree.trans[24 + 144 + 8 + i] = 144 + i;
      for (i = 0; i < 5; ++i) sdtree.table[i] = 0;
      sdtree.table[5] = 32;
      for (i = 0; i < 32; ++i) sdtree.trans[i] = i;
    })();
    var offs = new Uint16Array(16);
    function buildTree(t, lengths, off, num) {
      var i, sum;
      for (i = 0; i < 16; ++i) t.table[i] = 0;
      for (i = 0; i < num; ++i) t.table[lengths[off + i]]++;
      t.table[0] = 0;
      for (sum = 0, i = 0; i < 16; ++i) { offs[i] = sum; sum += t.table[i]; }
      for (i = 0; i < num; ++i) if (lengths[off + i]) t.trans[offs[lengths[off + i]]++] = i;
    }
    function D(src) { this.s = src; this.i = 0; this.tag = 0; this.bc = 0; this.out = []; this.lt = new Tree(); this.dt = new Tree(); }
    function bit(d) {
      if (!d.bc--) { if (d.i >= d.s.length) throw new Error('truncated'); d.tag = d.s[d.i++]; d.bc = 7; }
      var b = d.tag & 1; d.tag >>>= 1; return b;
    }
    function bits(d, num, base) {
      if (!num) return base;
      var val = 0;
      for (var i = 0; i < num; i++) val |= bit(d) << i;
      return val + base;
    }
    function sym(d, t) {
      var sum = 0, cur = 0, len = 0;
      do { cur = 2 * cur + bit(d); ++len; sum += t.table[len]; cur -= t.table[len]; } while (cur >= 0 && len < 16);
      if (len >= 16 && cur >= 0) throw new Error('bad code');
      return t.trans[sum + cur];
    }
    var lens = new Uint8Array(288 + 32);
    function dynTrees(d) {
      var hlit = bits(d, 5, 257), hdist = bits(d, 5, 1), hclen = bits(d, 4, 4), i, num, length;
      for (i = 0; i < 19; ++i) lens[i] = 0;
      for (i = 0; i < hclen; ++i) lens[clcidx[i]] = bits(d, 3, 0);
      var codeTree = new Tree();
      buildTree(codeTree, lens, 0, 19);
      for (num = 0; num < hlit + hdist;) {
        var s = sym(d, codeTree);
        switch (s) {
          case 16: { var prev = lens[num - 1]; for (length = bits(d, 2, 3); length; --length) lens[num++] = prev; break; }
          case 17: for (length = bits(d, 3, 3); length; --length) lens[num++] = 0; break;
          case 18: for (length = bits(d, 7, 11); length; --length) lens[num++] = 0; break;
          default: lens[num++] = s;
        }
      }
      buildTree(d.lt, lens, 0, hlit);
      buildTree(d.dt, lens, hlit, hdist);
    }
    function block(d, lt, dt) {
      var out = d.out;
      for (;;) {
        var s = sym(d, lt);
        if (s === 256) return;
        if (s < 256) out.push(s);
        else {
          s -= 257;
          var length = bits(d, lengthBits[s], lengthBase[s]);
          var ds = sym(d, dt);
          var dist = bits(d, distBits[ds], distBase[ds]);
          var start = out.length - dist;
          if (start < 0) throw new Error('bad distance');
          for (var k = 0; k < length; k++) out.push(out[start + k]);
        }
      }
    }
    function stored(d) {
      d.bc = 0;  // skip to byte boundary
      if (d.i + 4 > d.s.length) throw new Error('truncated');
      var len = d.s[d.i] | (d.s[d.i + 1] << 8);
      d.i += 4;
      if (d.i + len > d.s.length) throw new Error('truncated');
      for (var k = 0; k < len; k++) d.out.push(d.s[d.i++]);
    }
    return function (src) {
      var d = new D(src), last;
      do {
        last = bit(d);
        var type = bits(d, 2, 0);
        if (type === 0) stored(d);
        else if (type === 1) block(d, sltree, sdtree);
        else if (type === 2) { dynTrees(d); block(d, d.lt, d.dt); }
        else throw new Error('bad block');
      } while (!last);
      return new Uint8Array(d.out);
    };
  })();

  // ---------- small helpers for sync ----------
  function b64encode(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64decode(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    var bin = atob(str), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  // Sync codes v2: standard base64 (no '_' or '-': WhatsApp turns _text_ into italics and drops the
  // underscores when copied) plus a checksum, so any change made by a chat app is detected.
  function b64std(bytes) { return b64encode(bytes).replace(/-/g, '+').replace(/_/g, '/'); }
  function checksum(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  function wrapCode(kind, bytes) { var body = b64std(bytes); return 'QM2' + kind + ':' + body + '.' + checksum(body); }
  function localStorageGet(k) { try { return global.localStorage.getItem(k); } catch (e) { return null; } }
  function localStorageSet(k, v) { try { global.localStorage.setItem(k, v); } catch (e) {} }
  // File handles can't go in localStorage, so the linked sync file lives in IndexedDB.
  function idb() {
    return new Promise(function (res, rej) {
      if (!global.indexedDB) return rej(new Error('IndexedDB unavailable'));
      var r = global.indexedDB.open('qm-sync', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function idbGet(k) {
    return idb().then(function (db) { return new Promise(function (res, rej) {
      var q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { rej(q.error); };
    }); }).catch(function () { return null; });
  }
  function idbSet(k, v) {
    return idb().then(function (db) { return new Promise(function (res, rej) {
      var t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = function () { res(); }; t.onerror = function () { rej(t.error); };
    }); });
  }

  // ---------- public API ----------
  var API = {
    RANKS: RANKS,
    BUILD: BUILD,
    PRESETS: DEFAULT_PRESETS,
    RANK_RULE: { window: RANK_WINDOW, minRuns: MIN_RUNS, cushion: CUSHION, reach: ACC_REACH, lose: ACC_LOSE },
    // Tests with their own rank table: { id: { label, scoring, durationSec, ranks: [silver, gold, platinum, diamond, master] } }
    defineTests: function (map) { Object.keys(map).forEach(function (id) { TESTS[id] = map[id]; }); },
    // Starting score of every rank of one test, with the user's edited target applied.
    getLadder: function (presetId) {
      return ladder(presetId, presetInfo(load(), presetId).bar).map(function (x) { return { id: x.r.id, name: x.r.name, color: x.r.color, min: x.min }; });
    },

    recordSession: function (input) {
      var d = load();
      var presetId = String(input.presetId || 'custom');
      var correct = Math.max(0, +input.correct || 0), wrong = Math.max(0, +input.wrong || 0);
      var info = presetInfo(d, presetId, input);
      var score = info.scoring === 'net' ? correct - wrong : correct;
      var questions = Array.isArray(input.questions) ? input.questions : null;
      if (questions) questions.forEach(function (q) { if (!q.ok && !q.err) { var e = guessError(q); if (e) q.err = e; } });
      var runStreak = null, okMs = null;
      if (questions) {
        var cur = 0; runStreak = 0; var ms = 0, n = 0;
        questions.forEach(function (q) {
          if (q.ok) { cur++; if (cur > runStreak) runStreak = cur; if (q.ms) { ms += +q.ms; n++; } } else cur = 0;
        });
        okMs = n ? ms / n : null;
      }
      var dur = +input.durationSec || 0;
      var endedAt = +input.endedAt || Date.now();
      var session = {
        id: uid(),
        presetId: presetId,
        label: info.label,
        scoring: info.scoring,
        durationSec: dur,
        correct: correct,
        wrong: wrong,
        score: score,
        bar: info.bar,
        accuracy: correct + wrong ? correct / (correct + wrong) : 0,
        secPerAnswer: okMs != null ? Math.round(okMs / 10) / 100 : null,  // only measured when per-question times are given
        bestRunStreak: runStreak,
        startedAt: +input.startedAt || (endedAt - dur * 1000),
        endedAt: endedAt,
        questions: questions,
        typeStats: questions ? typeStatsOf(questions) : (input.typeStats || null),
        unranked: !!input.unranked,
        meta: input.meta || null
      };
      if (questions) { session.errs = errCounts(questions); session.errsAt = endedAt; }

      var bestsBefore = computeBests(d, presetId);
      var rankBefore = computeRank(d, presetId);
      var streakBefore = computeStreak(d);
      d.sessions.push(session);
      save(d);
      if (API.syncFileSupported()) API.syncNow(false).catch(function (e) { console.warn('QMProgress sync:', e); });
      if (API.getOnlineSync()) API.syncOnline().catch(function (e) { console.warn('QMProgress online sync:', e.message); });
      var rank = computeRank(d, presetId);
      var bests = computeBests(d, presetId);
      var streak = computeStreak(d);

      var newBests = [];
      if (bestsBefore && !session.unranked) {
        if (bests.bestScore && bestsBefore.bestScore && session.score > bestsBefore.bestScore.value) newBests.push({ kind: 'score', value: session.score, previous: bestsBefore.bestScore.value });
        if (bests.bestAccuracy && bests.bestAccuracy.at === endedAt && (!bestsBefore.bestAccuracy || session.accuracy > bestsBefore.bestAccuracy.value)) newBests.push({ kind: 'accuracy', value: session.accuracy, previous: bestsBefore.bestAccuracy ? bestsBefore.bestAccuracy.value : null });
        if (bests.fastestSecPerAnswer && bests.fastestSecPerAnswer.at === endedAt && bestsBefore.fastestSecPerAnswer) newBests.push({ kind: 'speed', value: session.secPerAnswer, previous: bestsBefore.fastestSecPerAnswer.value });
        if (bests.bestRunStreak && bests.bestRunStreak.at === endedAt && bestsBefore.bestRunStreak && session.bestRunStreak > bestsBefore.bestRunStreak.value) newBests.push({ kind: 'runStreak', value: session.bestRunStreak, previous: bestsBefore.bestRunStreak.value });
      }
      var rankChange = null;
      if (rank && rankBefore && rank.id !== rankBefore.id) {
        rankChange = RANKS.findIndex(function (r) { return r.id === rank.id; }) > RANKS.findIndex(function (r) { return r.id === rankBefore.id; }) ? 'up' : 'down';
      }
      if (session.unranked) { rank = null; rankBefore = null; }
      return {
        session: session, rank: rank, rankBefore: rankBefore, rankChange: rankChange,
        newBests: newBests, firstRun: !bestsBefore,
        streak: streak, streakExtended: streak.current > streakBefore.current,
        goalReached: streak.runsToday === streak.dailyGoal
      };
    },

    ERR_KINDS: ERR_KINDS,
    ERR_FIX: ERR_FIX,
    guessError: guessError,
    // Set the error label of one wrong answer (idx = position in session.questions).
    setErrorLabel: function (id, idx, label) {
      var d = load(), s = d.sessions.filter(function (x) { return x.id === id; })[0];
      if (!s || !s.questions || !s.questions[idx]) return false;
      if (label) s.questions[idx].err = label; else delete s.questions[idx].err;
      s.errs = errCounts(s.questions); s.errsAt = Date.now();
      save(d);
      return true;
    },
    // Error label totals over the last `days` days (and optionally one preset).
    errorSummary: function (days, presetId) {
      var d = load(), since = Date.now() - (days || 30) * 86400000, c = {}, n = 0, runs = 0;
      d.sessions.forEach(function (s) {
        if (s.endedAt < since || !s.errs || (presetId && s.presetId !== presetId)) return;
        runs++;
        Object.keys(s.errs).forEach(function (k) { c[k] = (c[k] || 0) + s.errs[k]; n += s.errs[k]; });
      });
      return { counts: c, total: n, runs: runs };
    },
    // Open History with one run's details showing.
    focusRun: function (id) {
      HIST.open = true; HIST.page = 1; HIST.detail = id; HIST.confirm = null;
      HIST.f = { test: '', cat: '', period: 'all', kind: 'all', result: 'all', sort: 'new' };
      var d = load(), i = d.sessions.length - 1 - d.sessions.map(function (s) { return s.id; }).indexOf(id);
      if (i >= PAGE) HIST.page = Math.ceil((i + 1) / PAGE);
    },
    // Remove one run for good (ranks, bests and streaks are recomputed from the runs that remain).
    deleteSession: function (id) {
      var d = load(), n = d.sessions.length;
      d.sessions = d.sessions.filter(function (s) { return s.id !== id; });
      if (d.sessions.length === n) return false;
      d.deleted[id] = Date.now();
      var keys = Object.keys(d.deleted);
      if (keys.length > 2000) keys.sort(function (a, b) { return d.deleted[a] - d.deleted[b]; }).slice(0, keys.length - 2000).forEach(function (k) { delete d.deleted[k]; });
      save(d);
      if (API.syncFileSupported()) API.syncNow(false).catch(function (e) { console.warn('QMProgress sync:', e); });
      return true;
    },
    getHistory: function (opts) {
      opts = opts || {};
      var list = load().sessions.slice();
      if (opts.presetId) list = list.filter(function (s) { return s.presetId === opts.presetId; });
      list.reverse();
      return opts.limit ? list.slice(0, opts.limit) : list;
    },
    getRank: function (presetId) { return computeRank(load(), presetId); },
    getBests: function (presetId) { return computeBests(load(), presetId); },
    getStreak: function () { return computeStreak(load()); },
    getWeakSpots: function (lastN) { return computeWeakSpots(load(), lastN); },
    getPresetsPlayed: function () {
      var seen = {}, out = [];
      load().sessions.forEach(function (s) { if (!s.unranked && !seen[s.presetId]) { seen[s.presetId] = 1; out.push(s.presetId); } });
      return out;
    },
    getOverview: function () {
      var d = load();
      var ids = API.getPresetsPlayed();
      return {
        totalRuns: d.sessions.length,
        streak: computeStreak(d),
        presets: ids.map(function (id) {
          return { presetId: id, rank: computeRank(d, id), bests: computeBests(d, id) };
        }).sort(function (a, b) { return (b.rank ? b.rank.ratio : 0) - (a.rank ? a.rank.ratio : 0); })
      };
    },

    getSettings: function () { return load().settings; },
    setBar: function (presetId, bar) {
      var d = load();
      if (bar == null || bar === '') delete d.settings.bars[presetId]; else d.settings.bars[presetId] = +bar;
      save(d);
    },
    getBar: function (presetId) { return presetInfo(load(), presetId).bar; },
    setDailyGoal: function (n) { var d = load(); d.settings.dailyGoal = Math.max(1, +n || 1); save(d); },

    resetAll: function () { try { global.localStorage.removeItem(KEY); } catch (e) {} memoryFallback = null; },
    // Clears this module's data AND every other 'qm.*' key (the whole app's saved state).
    resetEverything: function () {
      var removed = [];
      try {
        for (var i = global.localStorage.length - 1; i >= 0; i--) {
          var k = global.localStorage.key(i);
          if (k && k.indexOf('qm.') === 0) removed.push(k);
        }
        removed.forEach(function (k) { global.localStorage.removeItem(k); });
      } catch (e) {}
      memoryFallback = null;
      idbSet('syncFile', null).catch(function () {});  // otherwise the next sync would pull everything back
      // (removing 'qm.*' above also disconnects online sync, for the same reason)
      return removed;
    },

    exportJSON: function (opts) {
      var d = load();
      if (opts && opts.compact) {  // sync payloads: drop per-question detail, keep the per-type summary
        d.sessions = d.sessions.map(function (s) {
          if (!s.questions) return s;
          var c = Object.assign({}, s); c.typeStats = c.typeStats || typeStatsOf(c.questions); delete c.questions; return c;
        });
      }
      var extra = {};
      try {
        for (var i = 0; i < global.localStorage.length; i++) {
          var k = global.localStorage.key(i);
          if (k && k.indexOf('qm.') === 0 && k !== KEY && k.indexOf('qm.sync.') !== 0) extra[k] = global.localStorage.getItem(k);
        }
      } catch (e) {}
      return JSON.stringify({ app: 'quick-math-training', kind: 'progress', version: VERSION, exportedAt: new Date().toISOString(), data: d, otherKeys: extra }, null, opts && opts.compact ? 0 : 2);
    },
    downloadBackup: function () {
      var blob = new Blob([API.exportJSON()], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'quick-math-progress-' + dayKey(Date.now()) + '.json';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
    },
    // mode: 'merge' (default, keeps both, skips duplicates), 'replace', or 'sync'
    // (= merge runs; for settings and other app data, the device that practised most recently wins)
    importJSON: function (text, mode) {
      var parsed = typeof text === 'string' ? JSON.parse(text) : text;
      var incoming = parsed && parsed.data ? parsed.data : parsed;
      if (!incoming || !Array.isArray(incoming.sessions)) throw new Error('This is not Quick Math progress data.');
      var lastOf = function (list) { return list.reduce(function (m, s) { return Math.max(m, +s.endedAt || 0); }, 0); };
      var local0 = load();
      var incomingNewer = lastOf(incoming.sessions) > lastOf(local0.sessions);
      // Other app data (e.g. 'qm.trainer.v1'): replace = overwrite; merge = only fill keys this device lacks;
      // sync = overwrite when the incoming side has the most recent run.
      var other = (parsed && parsed.otherKeys) || {};
      var restoredKeys = [];
      try {
        Object.keys(other).forEach(function (k) {
          if (k.indexOf('qm.') !== 0 || k === KEY || typeof other[k] !== 'string') return;
          if (mode === 'replace' || (mode === 'sync' && incomingNewer) || global.localStorage.getItem(k) == null) {
            if (global.localStorage.getItem(k) !== other[k]) { global.localStorage.setItem(k, other[k]); restoredKeys.push(k); }
          }
        });
      } catch (e) {}
      incoming = normalise(clone(incoming));
      incoming.sessions = incoming.sessions.filter(function (s) {
        return s && s.presetId && typeof s.endedAt === 'number' && typeof s.correct === 'number';
      });
      var d;
      if (mode === 'replace') { d = incoming; }
      else {
        d = load();
        Object.keys(incoming.deleted || {}).forEach(function (k) { if (!d.deleted[k]) d.deleted[k] = incoming.deleted[k]; });
        d.sessions = d.sessions.filter(function (s) { return !d.deleted[s.id]; });
        var ids = {}, sig = {};
        d.sessions.forEach(function (s) { ids[s.id] = 1; sig[s.presetId + '|' + s.endedAt] = 1; });
        var added = 0;
        var byId = {}; d.sessions.forEach(function (s) { byId[s.id] = s; });
        incoming.sessions.forEach(function (s) {
          var mine = byId[s.id];
          if (mine && s.errs && (s.errsAt || 0) > (mine.errsAt || 0)) {
            mine.errs = s.errs; mine.errsAt = s.errsAt;
            if (mine.questions && s.questions && s.questions.length === mine.questions.length) mine.questions.forEach(function (q, i) { if (s.questions[i].err) q.err = s.questions[i].err; });
          }
          if (ids[s.id] || sig[s.presetId + '|' + s.endedAt] || d.deleted[s.id]) return;
          d.sessions.push(s); added++;
        });
        if (mode === 'sync' && incomingNewer) d.settings = incoming.settings;
        else d.settings.bars = Object.assign({}, incoming.settings.bars, d.settings.bars);
        save(d);
        return { added: added, total: d.sessions.length, restoredKeys: restoredKeys };
      }
      save(d);
      return { added: d.sessions.length, total: d.sessions.length, restoredKeys: restoredKeys };
    },
    importFile: function (file, mode) {
      return file.text().then(function (t) { return API.importJSON(t, mode); });
    },

    // ---------- cross-device sync, no server ----------
    // 1) Sync code: compressed text to copy/paste (or share) to another device. Applying it merges.
    // Codes are 'QM1z:' (raw deflate) when the browser can compress, else 'QM1j:' (plain). Reading never
    // depends on browser support: the built-in inflateRaw above decodes 'z' codes everywhere.
    makeSyncCode: function () {
      var json;
      try { json = API.exportJSON({ compact: true }); } catch (e) { return Promise.reject(e); }
      var plain = function () { return wrapCode('j', new TextEncoder().encode(json)); };
      try {
        if (typeof CompressionStream === 'undefined' || !Blob.prototype.stream) return Promise.resolve(plain());
        // prefer 'deflate-raw'; else 'deflate' (zlib) minus its 2-byte header and 4-byte checksum = the same raw data
        var cs, strip = false;
        try { cs = new CompressionStream('deflate-raw'); } catch (e) { cs = new CompressionStream('deflate'); strip = true; }
        var stream = new Blob([json]).stream().pipeThrough(cs);
        return new Response(stream).arrayBuffer().then(function (buf) {
          var bytes = new Uint8Array(buf);
          if (strip) bytes = bytes.subarray(2, bytes.length - 4);
          inflateRaw(bytes);  // self-check before handing it out
          return wrapCode('z', bytes);
        }).catch(plain);
      } catch (e) { return Promise.resolve(plain()); }
    },
    applySyncCode: function (code) {
      // drop spaces, line breaks and invisible marks that chat apps add
      var raw = String(code || '');
      code = raw.replace(/[^A-Za-z0-9+\/=_.:-]/g, '');
      if (!code) return Promise.reject(new Error('The box is empty. Long-press inside it and choose Paste, then press Merge.'));
      // the prefix may arrive as "qm2z:" (iPhone/WhatsApp change the case of the first letters)
      var start = code.search(/QM[12][ZJ]:/i);
      if (start < 0) return Promise.reject(new Error('That is not a Quick Math sync code (it should start with QM2). The box has ' +
        raw.length + ' characters starting with "' + raw.trim().slice(0, 12) + '".'));
      code = code.slice(start, start + 5).toUpperCase().replace(/[ZJ]:$/, function (x) { return x.toLowerCase(); }) + code.slice(start + 5);
      var m = /^QM([12])([zj]):([A-Za-z0-9+\/=_-]+)(?:\.([0-9a-f]{8}))?$/.exec(code);
      var damaged = new Error('The code was changed on the way (chat apps like WhatsApp can alter long codes). Send it with Share → Notes, Mail or AirDrop, or as a file with Export/Import.');
      if (!m) return Promise.reject(damaged);
      if (m[1] === '2' && (!m[4] || checksum(m[3]) !== m[4])) return Promise.reject(damaged);
      var text;
      try {
        var bytes = b64decode(m[3]);
        text = new TextDecoder().decode(m[2] === 'z' ? inflateRaw(bytes) : bytes);
        JSON.parse(text);
      } catch (e) { return Promise.reject(damaged); }
      try { return Promise.resolve(API.importJSON(text, 'sync')); } catch (e) { return Promise.reject(e); }
    },

    // 2) Linked sync file (Chrome / Edge desktop): pick a file inside a Google Drive, Dropbox or
    //    OneDrive folder on each computer. Every sync merges the file into this browser and writes the result back.
    syncFileSupported: function () { return typeof global.showSaveFilePicker === 'function'; },
    linkSyncFile: function (createNew) {
      var pick = createNew
        ? global.showSaveFilePicker({ suggestedName: 'quick-math-sync.json', types: [{ description: 'Quick Math sync file', accept: { 'application/json': ['.json'] } }] })
        : global.showOpenFilePicker({ types: [{ description: 'Quick Math sync file', accept: { 'application/json': ['.json'] } }] }).then(function (h) { return h[0]; });
      return pick.then(function (h) { return idbSet('syncFile', h).then(function () { return API.syncNow(true); }); });
    },
    unlinkSyncFile: function () { return idbSet('syncFile', null); },
    getSyncFileInfo: function () {
      return idbGet('syncFile').then(function (h) {
        if (!h) return null;
        return { name: h.name, lastSync: +(localStorageGet('qm.sync.last') || 0) || null };
      });
    },
    // interactive=true may show the browser's permission prompt (needs a click)
    syncNow: function (interactive) {
      return idbGet('syncFile').then(function (h) {
        if (!h) return { linked: false };
        var opt = { mode: 'readwrite' };
        return h.queryPermission(opt).then(function (p) {
          if (p === 'granted') return p;
          if (!interactive) return p;
          return h.requestPermission(opt);
        }).then(function (p) {
          if (p !== 'granted') return { linked: true, needsPermission: true, name: h.name };
          return h.getFile().then(function (f) { return f.text(); }).then(function (t) {
            var r = { added: 0, restoredKeys: [] };
            if (t && t.trim()) {
              try { r = API.importJSON(t, 'sync'); }
              catch (e) { throw new Error('The linked file "' + h.name + '" is not a Quick Math sync file.'); }
            }
            return h.createWritable().then(function (w) {
              return w.write(API.exportJSON({ compact: true })).then(function () { return w.close(); });
            }).then(function () {
              localStorageSet('qm.sync.last', String(Date.now()));
              return { linked: true, name: h.name, added: r.added, restoredKeys: r.restoredKeys, total: load().sessions.length };
            });
          });
        });
      });
    },

    // 3) Online sync with your own server (server/sync_server.py). Optional: the app works offline without it.
    //    Config is kept only on this device ('qm.sync.online') and is never exported.
    getOnlineSync: function () {
      try { var c = JSON.parse(localStorageGet('qm.sync.online') || 'null'); return c && c.url && c.key ? c : null; } catch (e) { return null; }
    },
    newSyncKey: function () {
      var b = new Uint8Array(24); (global.crypto || {}).getRandomValues ? global.crypto.getRandomValues(b) : b.forEach(function (_, i) { b[i] = Math.random() * 256; });
      return b64encode(b);
    },
    // Checks the server, stores the settings and runs a first sync.
    connectOnlineSync: function (url, key, token) {
      url = String(url || '').trim().replace(/\/+$/, '');
      key = String(key || '').trim();
      if (!/^https?:\/\//.test(url)) return Promise.reject(new Error('The server address must start with http:// or https://'));
      if (!/^[A-Za-z0-9_-]{20,128}$/.test(key)) return Promise.reject(new Error('The sync key should be at least 20 letters, digits, - or _.'));
      return fetch(url + '/api/health', { cache: 'no-store' }).then(function (r) { return r.json(); }, function () {
        throw new Error('Could not reach ' + url + '. Is the server running' + (global.location && global.location.protocol === 'https:' && url.indexOf('http:') === 0 ? ', and does it use https (an https page cannot call an http server)' : '') + '?');
      }).then(function (h) {
        if (!h || h.app !== 'quick-math-sync') throw new Error('That address answers, but it is not a Quick Math sync server.');
        if (h.tokenRequired && !token) throw new Error('This server needs its server password.');
        localStorageSet('qm.sync.online', JSON.stringify({ url: url, key: key, token: token || '' }));
        return API.syncOnline();
      });
    },
    disconnectOnlineSync: function () { try { global.localStorage.removeItem('qm.sync.online'); global.localStorage.removeItem('qm.sync.onlineLast'); } catch (e) {} },
    syncOnline: function () {
      if (onlineInFlight) return onlineInFlight;
      var c = API.getOnlineSync();
      if (!c) return Promise.resolve({ configured: false });
      var base = c.url + '/api/sync/' + encodeURIComponent(c.key);
      var hdr = c.token ? { 'X-QM-Token': c.token } : {};
      var total = { configured: true, url: c.url, added: 0, restoredKeys: [] };
      function attempt(n) {
        return fetch(base, { cache: 'no-store', headers: hdr }).then(function (res) {
          if (res.status === 401) throw new Error('The server password is wrong.');
          if (res.status === 404) return '*';
          if (!res.ok) throw new Error('Server error ' + res.status);
          var rev = (res.headers.get('ETag') || '').replace(/"/g, '');
          return res.text().then(function (t) {
            var r = API.importJSON(t, 'sync');
            total.added += r.added; total.restoredKeys = total.restoredKeys.concat(r.restoredKeys);
            return rev;
          });
        }).then(function (rev) {
          return fetch(base, { method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json', 'If-Match': rev }, hdr), body: API.exportJSON({ compact: true }) });
        }).then(function (res) {
          if (res.status === 409 && n < 4) return attempt(n + 1);   // another device synced at the same moment
          if (!res.ok) throw new Error('Server refused the upload (' + res.status + ').');
          localStorageSet('qm.sync.onlineLast', String(Date.now()));
          total.total = load().sessions.length;
          return total;
        });
      }
      onlineInFlight = attempt(1).then(function (r) { onlineInFlight = null; return r; }, function (e) {
        onlineInFlight = null;
        if (e instanceof TypeError) e = new Error('Could not reach the sync server (offline?). Your progress is safe here and will sync next time.');
        throw e;
      });
      return onlineInFlight;
    }
  };

  // ---------- UI ----------
  var CSS = [
    '.qm-p{font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:var(--qm-fg,#1d2330)}',
    '.qm-p *{box-sizing:border-box}',
    '.qm-p [hidden]{display:none!important}',
    '.qm-p h3{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:var(--qm-muted,#6b7280);margin:20px 0 8px;font-weight:600}',
    '.qm-p .qm-row{display:flex;gap:12px;flex-wrap:wrap}',
    '.qm-p .qm-card{background:var(--qm-card,#fff);border:1px solid var(--qm-line,#e5e7eb);border-radius:10px;padding:12px 14px;flex:1 1 160px;min-width:150px}',
    '.qm-p .qm-big{font-size:26px;font-weight:700;font-variant-numeric:tabular-nums}',
    '.qm-p .qm-sub{color:var(--qm-muted,#6b7280);font-size:12px}',
    '.qm-p .qm-badge{display:inline-block;padding:2px 10px;border-radius:999px;color:#fff;font-weight:700;font-size:12px;letter-spacing:.03em}',
    '.qm-p .qm-bar{height:6px;background:var(--qm-line,#e5e7eb);border-radius:3px;overflow:hidden;margin:6px 0 2px}',
    '.qm-p .qm-bar>i{display:block;height:100%;border-radius:3px}',
    '.qm-p table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}',
    '.qm-p th,.qm-p td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--qm-line,#e5e7eb);font-size:13px}',
    '.qm-p th{color:var(--qm-muted,#6b7280);font-weight:600}',
    '.qm-p .qm-pb{background:#fff4cc;color:#7a5600;border-radius:6px;padding:1px 6px;font-size:12px;font-weight:600}',
    '.qm-p button,.qm-p label.qm-btn{font:inherit;border:1px solid var(--qm-line,#d1d5db);background:var(--qm-card,#fff);color:inherit;border-radius:8px;padding:6px 12px;cursor:pointer}',
    '.qm-p button:hover,.qm-p label.qm-btn:hover{border-color:#9ca3af}',
    '.qm-p .qm-cal{display:grid;grid-template-columns:repeat(15,1fr);gap:3px;max-width:330px}',
    '.qm-p .qm-cal i{aspect-ratio:1;border-radius:3px;background:var(--qm-line,#e5e7eb)}',
    '.qm-p .qm-msg{margin-top:8px;font-size:13px}',
    '.qm-p input[type=number]{width:70px;font:inherit;padding:3px 6px;border:1px solid var(--qm-line,#d1d5db);border-radius:6px}',
    '.qm-p .qm-flash{font-size:15px;font-weight:600;margin:4px 0}',
    '.qm-p .qm-hfilters{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:4px 0 8px}',
    '.qm-p .qm-hfilters select{font:inherit;font-size:13px;padding:4px 6px;border:1px solid var(--qm-line,#d1d5db);border-radius:6px;background:transparent;color:inherit;max-width:100%}',
    '.qm-p button.qm-link{border:0;background:none;padding:2px 0;color:var(--qm-accent,#2563eb);text-decoration:underline;text-underline-offset:3px;font-size:13px}',
    '.qm-p .qm-hsum{margin:4px 0 6px}',
    '.qm-p .qm-hspark{color:var(--qm-muted,#6b7280);margin:2px 0 6px}',
    '.qm-p select.qm-err{font:inherit;font-size:12px;padding:1px 4px;background:transparent;color:inherit;border:1px solid var(--qm-line,#ddd);border-radius:3px}',
    '.qm-p .qm-errmix{margin-top:6px}',
    '.qm-p tr.qm-day td{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--qm-muted,#6b7280);padding-top:14px;border-bottom:0}',
    '.qm-p tr.qm-hrow{cursor:pointer}',
    '.qm-p tr.qm-hrow:hover td{background:var(--qm-hover,rgba(127,127,127,.06))}',
    '.qm-p tr.qm-hdetail td{font-size:12px;color:var(--qm-muted,#6b7280);padding-top:0}',
    '.qm-p td.qm-up{color:var(--qm-ok,#2f7d4f)}', '.qm-p td.qm-down{color:var(--qm-bad,#b8402f)}',
    '.qm-p .qm-hmore{padding:10px 0 0}',
    '.qm-p tr.qm-hdetail>td{padding:4px 8px 18px;white-space:normal;color:inherit;font-size:13px}',
    '.qm-p .qm-run{border-left:2px solid var(--qm-line,#e5e7eb);padding:6px 0 4px 16px;max-width:calc(100vw - 48px);overflow-x:auto}',
    '@media (max-width:640px){.qm-p .qm-run{padding-left:10px}.qm-p table.qm-runtbl td,.qm-p table.qm-runtbl th{font-size:12px;padding-right:6px}.qm-p table.qm-runtbl td:last-child{word-break:break-word}}',
    '.qm-p .qm-runhead{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}',
    '.qm-p .qm-runscore{font:600 30px var(--qm-mono,monospace)}',
    '.qm-p .qm-runhead span{color:var(--qm-muted,#6b7280);font-size:13px}',
    '.qm-p .qm-runstats{display:flex;flex-wrap:wrap;gap:6px 28px;margin:8px 0 4px}',
    '.qm-p .qm-runstats div{display:flex;flex-direction:column}',
    '.qm-p .qm-runstats span{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--qm-muted,#6b7280)}',
    '.qm-p .qm-runstats b{font:600 17px var(--qm-mono,monospace)}',
    '.qm-p .qm-runsub{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--qm-muted,#6b7280);margin:12px 0 2px}',
    '.qm-p table.qm-runtbl{max-width:640px}', '.qm-p table.qm-runtbl td,.qm-p table.qm-runtbl th{padding:4px 8px 4px 0;white-space:normal}',
    '.qm-p .qm-runact{margin-top:12px;font-size:13px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
    '.qm-p button.qm-dlink{color:var(--qm-bad,#b8402f)}', '.qm-p .qm-runact span{flex:1 1 100%}',
    '.qm-p button.qm-danger{color:#fff;background:var(--qm-bad,#b8402f);border-color:var(--qm-bad,#b8402f)}',
    '.qm-p table.qm-hist th,.qm-p table.qm-hist td:first-child{white-space:nowrap}',
    '@media (max-width:640px){.qm-p table.qm-hist th{white-space:normal}.qm-p table.qm-hist .qm-t{display:block;font-size:12px;color:var(--qm-muted,#6b7280)}.qm-p table.qm-hist .qm-rw,.qm-p table.qm-runtbl .qm-rw{display:none}.qm-p table.qm-hist th,.qm-p table.qm-hist td{padding:6px 5px}}',
    '@media (prefers-color-scheme:dark){.qm-p{--qm-fg:#e5e7eb;--qm-muted:#9ca3af;--qm-card:#1c212b;--qm-line:#323946}.qm-p .qm-pb{background:#4a3a00;color:#ffe08a}}'
  ].join('\n');
  function injectCSS() {
    if (document.getElementById('qm-progress-css')) return;
    var st = document.createElement('style'); st.id = 'qm-progress-css'; st.textContent = CSS;
    document.head.appendChild(st);
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pct(x) { return Math.round(x * 100) + '%'; }
  function fmtDate(ts) { return new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function badge(r) { return '<span class="qm-badge" style="background:' + r.color + '">' + esc(r.name) + '</span>'; }
  function progressToNext(r) {
    var what = 'Median ' + r.medianScore + ' of ' + (r.runs === 1 ? '1 run' : 'last ' + r.runs + ' runs'), f = 1, msg;
    if (r.next) f = Math.max(0, Math.min(1, (r.medianScore - r.min) / ((r.next.min - r.min) || 1)));
    if (r.cappedByAccuracy) msg = 'Your score is enough for ' + r.next.name + ', but accuracy is ' + pct(r.accuracy) + ' and it needs ' + pct(ACC_REACH) + '. Slow down a little.';
    else if (r.medianScore < r.min) msg = what + ' · ' + r.name + ' starts at ' + r.min + ', kept while you stay within 5%';
    else msg = r.next ? what + ' · ' + r.next.name + ' at ' + r.nextScore : what + ' · top rank. Keep it there.';
    return '<div class="qm-bar"><i style="width:' + Math.round(f * 100) + '%;background:' + r.color + '"></i></div><div class="qm-sub">' + esc(msg) + '</div>';
  }
  function sparkline(list, bar) {
    var pts = list.slice(-20);
    if (pts.length < 2) return '';
    var W = 220, H = 44, max = Math.max(bar * 1.25, Math.max.apply(null, pts.map(function (s) { return s.score; }))), min = Math.min(0, Math.min.apply(null, pts.map(function (s) { return s.score; })));
    function y(v) { return H - 3 - (v - min) / (max - min || 1) * (H - 6); }
    var path = pts.map(function (s, i) { return (i ? 'L' : 'M') + (i * (W - 4) / (pts.length - 1) + 2).toFixed(1) + ' ' + y(s.score).toFixed(1); }).join(' ');
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Recent scores">' +
      '<line x1="0" x2="' + W + '" y1="' + y(bar) + '" y2="' + y(bar) + '" stroke="currentColor" stroke-opacity=".3" stroke-dasharray="3 3"/>' +
      '<path d="' + path + '" fill="none" stroke="#4c8ef7" stroke-width="2" stroke-linejoin="round"/></svg>';
  }
  function calendar(days) {
    var today = dayKey(Date.now()), cells = '';
    for (var i = 44; i >= 0; i--) {
      var k = addDays(today, -i), n = days[k] || 0;
      var op = n ? Math.min(1, 0.35 + n * 0.2) : 0;
      cells += '<i title="' + k + ': ' + n + ' run' + (n === 1 ? '' : 's') + '"' + (n ? ' style="background:rgba(63,182,168,' + op + ')"' : '') + '></i>';
    }
    return '<div class="qm-cal">' + cells + '</div>';
  }

  // ---------- History: preview of the last runs, "Show all" with filters ----------
  // Filters are remembered on this device only ('quickmath.history', outside the qm.* keys: not exported or synced).
  var HKEY = 'quickmath.history', PREVIEW = 8, PAGE = 50;
  var HIST = { open: false, page: 1, detail: null, confirm: null, f: { test: '', cat: '', period: 'all', kind: 'all', result: 'all', sort: 'new' } };
  try { var hs = JSON.parse(localStorage.getItem(HKEY)); if (hs && hs.f) Object.keys(HIST.f).forEach(function (k) { if (hs.f[k] != null) HIST.f[k] = hs.f[k]; }); } catch (e) { /* ignore */ }
  function saveHist() { try { localStorage.setItem(HKEY, JSON.stringify({ f: HIST.f })); } catch (e) { /* ignore */ } }
  function filtersOn() { var f = HIST.f; return !!(f.test || f.cat || f.period !== 'all' || f.kind !== 'all' || f.result !== 'all' || f.sort !== 'new'); }
  function median(a) { if (!a.length) return 0; var b = a.slice().sort(function (x, y) { return x - y; }), m = b.length >> 1; return b.length % 2 ? b[m] : Math.round((b[m - 1] + b[m]) / 2 * 10) / 10; }
  function dayLabel(ts) {
    var k = dayKey(ts), t = dayKey(Date.now());
    if (k === t) return 'Today';
    if (k === addDays(t, -1)) return 'Yesterday';
    return new Date(ts).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: new Date(ts).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  }
  function fmtTime(ts) { return new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); }
  // the same summary the results screen shows when a run ends
  function runDetail(s, isPB, tg) {
    var q = s.questions || [], meta = s.meta || {};
    var okT = q.filter(function (x) { return x.ok && x.ms; }).map(function (x) { return +x.ms; });
    var avg = okT.length ? okT.reduce(function (a, b) { return a + b; }, 0) / okT.length / 1000 : s.secPerAnswer;
    var used = s.startedAt && s.endedAt ? Math.min(s.endedAt - s.startedAt, (s.durationSec || 1e9) * 1000) : 0;
    function mmss(ms) { var x = Math.round(ms / 1000); return Math.floor(x / 60) + ':' + ('0' + x % 60).slice(-2); }
    function stat(l, v) { return '<div><span>' + l + '</span><b>' + v + '</b></div>'; }
    var h = '<div class="qm-run">' +
      '<div class="qm-runhead"><b class="qm-runscore">' + s.score + '</b><span>' + (s.scoring === 'net' ? 'net score' : 'score') + (isPB ? ' · personal best' : '') +
      (tg > 0 ? ' · target ' + tg : '') + (meta.evaluation ? ' · ' + esc(meta.evaluation.text) + ' percentile' : '') + ' · ' + esc(new Date(s.endedAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</span></div>' +
      '<div class="qm-runstats">' + stat('Correct', s.correct) + stat('Wrong', s.wrong) +
      (meta.skipped || meta.unanswered ? stat('Skipped / unanswered', (meta.skipped || 0) + ' / ' + (meta.unanswered || 0)) : '') +
      stat('Accuracy', pct(s.accuracy)) + (avg ? stat('Avg time (right)', (+avg).toFixed(1) + ' s') : '') +
      (used ? stat('Time used', mmss(used)) : '') + (s.bestRunStreak ? stat('Longest correct run', s.bestRunStreak) : '') + '</div>';
    if (q.length) {
      var wrong = q.filter(function (x) { return !x.ok; }), slow = q.filter(function (x) { return x.ok; }).sort(function (a, b) { return b.ms - a.ms; }).slice(0, 5);
      if (wrong.length) h += '<div class="qm-runsub">Mistakes</div><table class="qm-runtbl"><tr><th>Question</th><th>You</th><th>Answer</th><th class="qm-rw">Time</th><th>Error</th></tr>' + wrong.map(function (x) {
        return '<tr><td>' + esc(x.prompt) + '</td><td class="qm-down">' + esc(x.given == null ? '' : x.given) + '</td><td>' + esc(x.answer) + '</td><td class="qm-rw">' + (x.ms / 1000).toFixed(1) + ' s</td><td>' + errSelect(s.id, q.indexOf(x), x.err) + '</td></tr>';
      }).join('') + '</table>' + errMix(s.errs);
      if (slow.length) h += '<div class="qm-runsub">Slowest right answers</div><table class="qm-runtbl"><tr><th>Question</th><th>Answer</th><th>Time</th><th>Type</th></tr>' + slow.map(function (x) {
        return '<tr><td>' + esc(x.prompt) + '</td><td>' + esc(x.answer) + '</td><td>' + (x.ms / 1000).toFixed(1) + ' s</td><td>' + esc(x.tag || x.type || '') + '</td></tr>';
      }).join('') + '</table>';
    } else {
      var t = s.typeStats || {}, parts = Object.keys(t).sort(function (a, b) { return t[b].n - t[a].n; }).map(function (k) { var x = t[k]; return esc(k) + ' ' + x.ok + '/' + x.n + (x.ms ? ', ' + (x.ms / x.n / 1000).toFixed(1) + ' s' : ''); });
      if (parts.length) h += '<div class="qm-runsub">By question type</div><div class="qm-sub">' + parts.join(' · ') + '</div>';
      h += errMix(s.errs);
      h += '<div class="qm-sub" style="margin-top:6px">The single questions are kept for your last ' + KEEP_QUESTIONS_FOR + ' runs on this device.</div>';
    }
    h += '<div class="qm-runact">' + (HIST.confirm === s.id ?
      '<span>Remove this run for good? Ranks and bests are recalculated.</span> <button class="qm-danger" data-hx="del-yes">Yes, remove</button> <button data-hx="del-no">Cancel</button>' :
      '<button class="qm-link qm-dlink" data-hx="del">Remove this run</button>') + '</div></div>';
    return h;
  }
  function errSelect(id, idx, cur) {
    return '<select class="qm-err" data-err="' + esc(id) + '|' + idx + '" aria-label="Error type"><option value="">?</option>' +
      ERR_KINDS.map(function (k) { return '<option value="' + k[0] + '"' + (cur === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') + '</select>';
  }
  function errMix(c) {
    var ks = ERR_KINDS.filter(function (k) { return c && c[k[0]]; });
    if (!ks.length) return '';
    return '<div class="qm-sub qm-errmix">Errors: ' + ks.map(function (k) { return k[1] + ' ' + c[k[0]]; }).join(' · ') + '</div>';
  }
  API.renderErrorSelect = errSelect;
  function renderHistory(box, d, opts) {
    var groupOf = opts.groupOf || function (id, s) { return s.unranked ? 'Practice' : 'Tests'; };
    // every run is compared with today's target of its test, also runs made before the target changed
    var targets = {};
    function target(s) {
      if (s.unranked) return 0;
      if (!(s.presetId in targets)) targets[s.presetId] = TESTS[s.presetId] || d.settings.bars[s.presetId] != null ? presetInfo(d, s.presetId, s).bar : null;
      return targets[s.presetId] != null ? targets[s.presetId] : s.bar;
    }
    var all = d.sessions.slice().reverse();
    var bestIds = {}, top = {};
    d.sessions.forEach(function (s) { if (!s.unranked && (!top[s.presetId] || s.score > top[s.presetId].score)) top[s.presetId] = s; });
    Object.keys(top).forEach(function (k) { bestIds[top[k].id] = 1; });
    var f = HIST.f, list = all;
    if (HIST.open) {
      var now = Date.now(), days = { d7: 7, d30: 30, d90: 90 }[f.period];
      list = all.filter(function (s) {
        if (f.test && s.presetId !== f.test) return false;
        if (f.cat && groupOf(s.presetId, s) !== f.cat) return false;
        if (days && s.endedAt < now - days * 86400000) return false;
        if (f.kind === 'ranked' && s.unranked) return false;
        if (f.kind === 'practice' && !s.unranked) return false;
        if (f.result === 'pb' && !bestIds[s.id]) return false;
        if (f.result === 'above' && (!(target(s) > 0) || s.score < target(s))) return false;
        if (f.result === 'below' && (!(target(s) > 0) || s.score >= target(s))) return false;
        if (f.result === 'acc90' && s.accuracy < 0.9) return false;
        return true;
      });
      if (f.sort === 'score') list.sort(function (a, b) { return b.score - a.score || b.endedAt - a.endedAt; });
      if (f.sort === 'acc') list.sort(function (a, b) { return b.accuracy - a.accuracy || b.endedAt - a.endedAt; });
      if (f.sort === 'cat') {
        var CAT = ['Levels', 'Firm tests', 'Topics', 'Evaluation', 'My presets', 'Drills and review'];
        var ci = function (s) { var i = CAT.indexOf(groupOf(s.presetId, s)); return i < 0 ? 99 : i; };
        list.sort(function (a, b) { return ci(a) - ci(b) || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0) || b.endedAt - a.endedAt; });
      }
    }
    var shown = HIST.open ? list.slice(0, HIST.page * PAGE) : list.slice(0, PREVIEW);
    var html = '';
    if (HIST.open) {
      // test dropdown: only tests that were run, grouped
      var seen = {}, groups = {}, order = [];
      all.forEach(function (s) {
        if (seen[s.presetId]) return; seen[s.presetId] = 1;
        var g = groupOf(s.presetId, s); if (!groups[g]) { groups[g] = []; order.push(g); }
        groups[g].push(s);
      });
      var tests = '<option value="">All tests</option>' + order.map(function (g) {
        return '<optgroup label="' + esc(g) + '">' + groups[g].sort(function (a, b) { return a.label < b.label ? -1 : 1; }).map(function (s) {
          return '<option value="' + esc(s.presetId) + '"' + (f.test === s.presetId ? ' selected' : '') + '>' + esc(s.label) + '</option>';
        }).join('') + '</optgroup>';
      }).join('');
      function sel(name, opts2) { return '<select data-hf="' + name + '">' + opts2.map(function (o) { return '<option value="' + o[0] + '"' + (f[name] === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; }
      html += '<div class="qm-hfilters">' + sel('cat', [['', 'All categories']].concat(order.slice().sort(function (a, b) { return a < b ? -1 : 1; }).map(function (g) { return [g, g]; }))) +
        '<select data-hf="test">' + tests + '</select>' +
        sel('period', [['all', 'All time'], ['d7', 'Last 7 days'], ['d30', 'Last 30 days'], ['d90', 'Last 90 days']]) +
        sel('kind', [['all', 'Ranked and practice'], ['ranked', 'Ranked only'], ['practice', 'Practice only']]) +
        sel('result', [['all', 'Any result'], ['pb', 'Personal bests'], ['above', 'Above target'], ['below', 'Below target'], ['acc90', '90%+ accuracy']]) +
        sel('sort', [['new', 'Newest first'], ['cat', 'By category'], ['score', 'Highest score'], ['acc', 'Highest accuracy']]) +
        (filtersOn() ? '<button class="qm-link" data-hx="clear">Clear filters</button>' : '') +
        '<button class="qm-link" data-hx="close">Show fewer</button></div>';
      var ranked = list.filter(function (s) { return target(s) > 0; });
      html += '<div class="qm-sub qm-hsum">' + list.length + ' run' + (list.length === 1 ? '' : 's') +
        (list.length ? ' · median score ' + median(list.map(function (s) { return s.score; })) + ' · accuracy ' + pct(list.reduce(function (a, s) { return a + s.accuracy; }, 0) / list.length) : '') +
        (ranked.length ? ' · ' + ranked.filter(function (s) { return s.score >= target(s); }).length + ' above target' : '') + '</div>';
      if (f.test && list.length > 1) {
        var chron = list.slice().sort(function (a, b) { return a.endedAt - b.endedAt; }), bar = target(chron[chron.length - 1]) || 0;
        html += '<div class="qm-hspark">' + sparkline(chron, bar) + '</div>';
      }
    }
    if (!shown.length) html += '<div class="qm-sub" style="padding:8px 0">No runs match these filters.</div>';
    else {
      html += '<table class="qm-hist"><tr><th>When</th><th>Test</th><th>Score</th><th>vs target</th><th>Acc</th><th class="qm-rw">Right / wrong</th></tr>';
      var lastDay = null, byDay = !HIST.open || f.sort === 'new', byCat = HIST.open && f.sort === 'cat', lastCat = null;
      shown.forEach(function (s) {
        var day = dayLabel(s.endedAt);
        if (byDay && day !== lastDay) { html += '<tr class="qm-day"><td colspan="6">' + esc(day) + '</td></tr>'; lastDay = day; }
        if (byCat) { var cg = groupOf(s.presetId, s); if (cg !== lastCat) { html += '<tr class="qm-day"><td colspan="6">' + esc(cg) + '</td></tr>'; lastCat = cg; } }
        var tg = target(s), vs = !(tg > 0) ? '' : (s.score - tg >= 0 ? '+' : '−') + Math.abs(s.score - tg);
        html += '<tr class="qm-hrow" data-hid="' + esc(s.id) + '"><td>' + (byDay ? fmtTime(s.endedAt) : esc(new Date(s.endedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + ' <span class="qm-t">' + fmtTime(s.endedAt) + '</span>') + '</td><td>' + esc(s.label) + (s.meta && s.meta.evaluation ? ' <span class="qm-sub">(' + esc(s.meta.evaluation.text) + ' percentile)</span>' : s.unranked ? ' <span class="qm-sub">(practice)</span>' : '') + '</td><td>' + s.score + (bestIds[s.id] ? ' <span class="qm-pb">PB</span>' : '') + '</td>' +
          '<td class="' + (vs ? (s.score >= tg ? 'qm-up' : 'qm-down') : '') + '">' + vs + '</td><td>' + pct(s.accuracy) + '</td><td class="qm-rw">' + s.correct + ' / ' + s.wrong + '</td></tr>';
        if (HIST.detail === s.id) html += '<tr class="qm-hdetail"><td colspan="6">' + runDetail(s, bestIds[s.id], target(s)) + '</td></tr>';
      });
      html += '</table>';
    }
    if (!HIST.open && all.length > PREVIEW) html += '<div class="qm-hmore"><button class="qm-link" data-hx="open">Show all ' + all.length + ' runs</button></div>';
    if (HIST.open && list.length > shown.length) html += '<div class="qm-hmore"><button class="qm-link" data-hx="more">Show ' + Math.min(PAGE, list.length - shown.length) + ' more</button></div>';
    box.innerHTML = html;
    box.onclick = function (e) {
      var b = e.target.closest('[data-hx]');
      if (b) {
        var a = b.getAttribute('data-hx');
        if (a === 'open') { HIST.open = true; HIST.page = 1; }
        if (a === 'close') { HIST.open = false; HIST.detail = null; }
        if (a === 'more') HIST.page++;
        if (a === 'del') HIST.confirm = HIST.detail;
        if (a === 'del-no') HIST.confirm = null;
        if (a === 'del-yes' && HIST.confirm) {
          API.deleteSession(HIST.confirm); HIST.confirm = null; HIST.detail = null;
          if (opts.onChange) return opts.onChange();
          d = load();
        }
        if (a === 'clear') { HIST.f = { test: '', cat: '', period: 'all', kind: 'all', result: 'all', sort: 'new' }; HIST.page = 1; saveHist(); }
        var y = window.scrollY; renderHistory(box, d, opts); window.scrollTo(0, y);
        return;
      }
      var r = e.target.closest('tr[data-hid]');
      if (r) { var id = r.getAttribute('data-hid'); HIST.detail = HIST.detail === id ? null : id; HIST.confirm = null; var y2 = window.scrollY; renderHistory(box, d, opts); window.scrollTo(0, y2); }
    };
    box.onchange = function (e) {
      var ek = e.target.getAttribute('data-err');
      if (ek) {
        var parts = ek.split('|');
        API.setErrorLabel(parts[0], +parts[1], e.target.value);
        d = load(); var y0 = window.scrollY; renderHistory(box, d, opts); window.scrollTo(0, y0);
        return;
      }
      var k = e.target.getAttribute('data-hf'); if (!k) return;
      HIST.f[k] = e.target.value; HIST.page = 1; saveHist();
      var y = window.scrollY; renderHistory(box, d, opts); window.scrollTo(0, y);
    };
  }

  API.renderResult = function (el, res) {
    injectCSS();
    var s = res.session, r = res.rank, lines = [];
    if (res.firstRun) lines.push('First run on this test. Your baseline is set.');
    if (res.rankChange === 'up') lines.push('Rank up: ' + res.rankBefore.name + ' → ' + r.name + '!');
    if (res.rankChange === 'down') lines.push('Rank dropped to ' + r.name + (r.lostByAccuracy ? ': accuracy fell under ' + pct(ACC_LOSE) + '.' : ': the median of your last ' + r.runs + ' runs fell.'));
    var names = { score: 'Best score', accuracy: 'Best accuracy', speed: 'Fastest pace', runStreak: 'Longest correct run' };
    res.newBests.forEach(function (b) {
      var v = b.kind === 'accuracy' ? pct(b.value) : b.kind === 'speed' ? b.value + ' s/answer' : b.value;
      var p = b.previous == null ? '' : ' (was ' + (b.kind === 'accuracy' ? pct(b.previous) : b.kind === 'speed' ? b.previous + ' s' : b.previous) + ')';
      lines.push('New personal best: ' + names[b.kind] + ' ' + v + p);
    });
    if (res.streakExtended) lines.push(res.streak.current + ' day streak' + (res.streak.current > 1 ? '. Keep it alive tomorrow.' : ' started.'));
    if (res.goalReached) lines.push('Daily goal reached (' + res.streak.dailyGoal + ' runs).');
    var vsBar = s.score - s.bar;
    el.innerHTML = '<div class="qm-p">' +
      '<div class="qm-row">' +
      '<div class="qm-card"><div class="qm-sub">' + esc(s.label) + ' · ' + (s.scoring === 'net' ? 'net score' : 'correct') + '</div><div class="qm-big">' + s.score + '</div>' +
      '<div class="qm-sub">' + (vsBar >= 0 ? '+' + vsBar + ' over' : Math.abs(vsBar) + ' under') + ' the target (' + s.bar + ')</div></div>' +
      '<div class="qm-card"><div class="qm-sub">Accuracy</div><div class="qm-big">' + pct(s.accuracy) + '</div><div class="qm-sub">' + s.correct + ' right · ' + s.wrong + ' wrong' + (s.secPerAnswer ? ' · ' + s.secPerAnswer + ' s/answer' : '') + '</div></div>' +
      (r ? '<div class="qm-card"><div class="qm-sub">Rank' + (r.provisional ? ' (provisional until ' + MIN_RUNS + ' runs)' : '') + '</div><div style="margin:6px 0">' + badge(r) + '</div>' + progressToNext(r) + '</div>' : '') +
      '</div>' +
      lines.map(function (l) { return '<div class="qm-flash">' + esc(l) + '</div>'; }).join('') +
      '</div>';
  };

  API.renderDashboard = function (el, opts) {
    injectCSS();
    opts = opts || {};
    var d = load(), ov = API.getOverview(), st = ov.streak;
    var html = '<div class="qm-p">';
    html += '<div class="qm-row">' +
      '<div class="qm-card"><div class="qm-sub">Day streak</div><div class="qm-big">' + st.current + '</div><div class="qm-sub">' + (st.practisedToday ? 'Done today' : (st.current ? 'Practise today to keep it' : 'Start one today')) + ' · best ' + st.longest + '</div></div>' +
      '<div class="qm-card"><div class="qm-sub">Today</div><div class="qm-big">' + st.runsToday + ' / ' + st.dailyGoal + '</div><div class="qm-sub">runs toward daily goal</div></div>' +
      '<div class="qm-card"><div class="qm-sub">Total runs</div><div class="qm-big">' + ov.totalRuns + '</div><div class="qm-sub">last 45 days below</div>' + calendar(st.days) + '</div>' +
      '</div>';

    html += '<h3>Ranks and personal bests</h3>';
    if (!ov.presets.length) html += '<div class="qm-sub">No runs yet. Finish a test to get your first rank.</div>';
    else {
      html += '<div class="qm-row">';
      ov.presets.forEach(function (p) {
        var r = p.rank, b = p.bests, list = sessionsFor(d, p.presetId);
        html += '<div class="qm-card" style="flex-basis:260px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><strong>' + esc(r.label) + '</strong>' + badge(r) + '</div>' +
          progressToNext(r) +
          '<div style="margin-top:6px">' + sparkline(list, r.bar) + '</div>' +
          '<div class="qm-sub">Best ' + b.bestScore.value +
          (b.bestAccuracy ? ' · best acc ' + pct(b.bestAccuracy.value) : '') +
          (b.fastestSecPerAnswer ? ' · fastest ' + b.fastestSecPerAnswer.value + ' s/ans' : '') +
          ' · ' + b.runs + (b.runs === 1 ? ' run' : ' runs') + ' · target ' + r.bar + (r.barEstimated ? ' (estimated)' : '') + '</div></div>';
      });
      html += '</div>';
    }

    var weak = opts.weakSpots === false ? [] : computeWeakSpots(d, 30);
    if (weak.length) {
      html += '<h3>Weak spots (last 30 runs)</h3><table><tr><th>Question type</th><th>Answered</th><th>Accuracy</th><th>Avg time</th></tr>';
      weak.slice(0, 6).forEach(function (w) {
        html += '<tr><td>' + esc(w.type) + '</td><td>' + w.answered + '</td><td>' + pct(w.accuracy) + '</td><td>' + w.avgSec.toFixed(1) + ' s</td></tr>';
      });
      html += '</table>';
    }

    if (d.sessions.length) html += '<h3>History</h3><div data-qm="history"></div>';

    html += '<h3>Settings and backup</h3><div class="qm-row" style="align-items:center">' +
      '<label>Daily goal <input type="number" min="1" max="20" data-qm="goal" value="' + st.dailyGoal + '"> runs</label>' +
      '<button data-qm="export">Export progress (JSON)</button>' +
      '<label class="qm-btn">Import progress<input type="file" accept="application/json,.json,text/plain" data-qm="import" hidden></label>' +
      '<button data-qm="bars">Edit targets</button>' +
      '<button data-qm="reset" style="color:#c0392b;border-color:#e3a59d">Reset progress</button>' +
      '</div><div class="qm-msg" data-qm="msg"></div><div data-qm="barsbox" hidden></div>' +
      '<h3>Sync between devices</h3>' +
      '<div class="qm-sub" style="margin-bottom:8px">Runs from both devices are combined, never overwritten. For settings and app data, the device with the most recent run wins.</div>' +
      '<div class="qm-row" style="align-items:center"><strong style="min-width:110px">Sync code</strong>' +
      '<button data-qm="code-make">Copy my sync code</button><button data-qm="code-paste">Paste a code from another device</button></div>' +
      '<div class="qm-msg" data-qm="syncmsg" style="font-weight:600"></div>' +
      '<div data-qm="codebox" hidden style="margin-top:8px"></div>' +
      '<div class="qm-row" style="align-items:center;margin-top:10px" data-qm="filerow"></div>' +
      '<div class="qm-row" style="align-items:center;margin-top:10px" data-qm="onlinerow"></div>' +
      '<div class="qm-sub" style="margin-top:14px;opacity:.7">Progress module ' + BUILD + '</div>' +
      '</div>';
    el.innerHTML = html;
    var hbox = el.querySelector('[data-qm=history]');
    if (hbox) renderHistory(hbox, d, opts);
    var syncMsg = el.querySelector('[data-qm=syncmsg]');
    if (!global.__qmErrHook) {
      global.__qmErrHook = true;
      global.addEventListener('error', function (ev) {
        var m = document.querySelector('[data-qm=syncmsg]');
        if (m) m.textContent = 'Error: ' + (ev.message || ev.error) + (ev.lineno ? ' (line ' + ev.lineno + ')' : '');
      });
      global.addEventListener('unhandledrejection', function (ev) {
        var m = document.querySelector('[data-qm=syncmsg]');
        if (m) m.textContent = 'Error: ' + (ev.reason && ev.reason.message || ev.reason);
      });
    }
    var refreshAfterSync = function (r, text) {
      API.renderDashboard(el, Object.assign({}, opts, { _skipAutoSync: true }));
      if (opts.onImport && (r.added || (r.restoredKeys && r.restoredKeys.length))) opts.onImport(r);
      el.querySelector('[data-qm=syncmsg]').textContent = text;
    };
    var syncText = function (r) {
      return 'Synced. ' + (r.added ? r.added + ' new run' + (r.added === 1 ? '' : 's') + ' added' : 'No new runs') +
        (r.restoredKeys && r.restoredKeys.length ? ', app data updated' : '') + '. ' + load().sessions.length + ' runs stored.';
    };

    // sync code
    var codebox = el.querySelector('[data-qm=codebox]');
    el.querySelector('[data-qm=code-make]').onclick = function () {
      var codeP = API.makeSyncCode();
      // Safari only allows clipboard writes during the click itself, so hand it a promise right away.
      var clipP = null;
      try {
        if (global.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
          clipP = navigator.clipboard.write([new ClipboardItem({ 'text/plain': codeP.then(function (c) { return new Blob([c], { type: 'text/plain' }); }) })])
            .then(function () { return true; }, function () { return false; });
        }
      } catch (e) { clipP = null; }
      codeP.then(function (code) {
        codebox.hidden = false;
        codebox.innerHTML = '<textarea readonly rows="3" autocapitalize="off" autocorrect="off" spellcheck="false" style="width:100%;font:12px monospace" data-qm="code"></textarea>' +
          '<div class="qm-sub">' + Math.round(code.length / 1024 * 10) / 10 + ' KB. Send it to your other device and paste it there with "Paste a code". Best via Notes, Mail or AirDrop; chat apps sometimes alter long codes.</div>' +
          (navigator.share ? '<button data-qm="code-share" style="margin-top:6px">Share…</button>' : '');
        var ta = codebox.querySelector('[data-qm=code]'); ta.value = code;
        try { ta.focus(); ta.setSelectionRange(0, code.length); } catch (e) {}
        var copied = (clipP || Promise.resolve(false)).then(function (ok) {
          if (ok) return true;
          return navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(code).then(function () { return true; }, function () { return false; }) : false;
        });
        copied.then(function (ok) { syncMsg.textContent = ok ? 'Sync code copied to the clipboard.' : 'Copy the whole code above (tap it, Select All, Copy), or use Share.'; });
        var sh = codebox.querySelector('[data-qm=code-share]');
        if (sh) sh.onclick = function () { navigator.share({ title: 'Quick Math sync code', text: code }).catch(function () {}); };
      }).catch(function (e) { syncMsg.textContent = 'Could not make a sync code: ' + e.message; });
    };
    el.querySelector('[data-qm=code-paste]').onclick = function () {
      codebox.hidden = false;
      codebox.innerHTML = '<textarea rows="3" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" style="width:100%;font:12px monospace" placeholder="Long-press here and choose Paste (the code starts with QM2…)" data-qm="code-in"></textarea>' +
        '<button type="button" data-qm="code-apply" style="margin-top:6px">Merge into this device</button>' +
        '<div class="qm-msg" data-qm="code-status" style="font-weight:600"></div>';
      var ta = codebox.querySelector('[data-qm=code-in]'); ta.focus();
      var st = codebox.querySelector('[data-qm=code-status]');
      // Try to fill the box from the clipboard (Safari shows a small "Paste" bubble to allow it).
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          navigator.clipboard.readText().then(function (t) {
            if (t && /QM[12][zj]:/i.test(t) && !ta.value) { ta.value = t; st.textContent = 'Code pasted from the clipboard. Press Merge.'; }
          }, function () {});
        }
      } catch (e) {}
      codebox.querySelector('[data-qm=code-apply]').onclick = function () {
        try { ta.blur(); } catch (e) {}
        st.textContent = 'Merging…';
        API.applySyncCode(ta.value).then(function (r) {
          refreshAfterSync(r, syncText(r));
          var m = el.querySelector('[data-qm=syncmsg]'); if (m && m.scrollIntoView) m.scrollIntoView({ block: 'center' });
        }).catch(function (e) {
          st.textContent = 'Sync failed: ' + e.message; syncMsg.textContent = '';
          if (st.scrollIntoView) st.scrollIntoView({ block: 'center' });
        });
      };
    };

    // online sync (own server)
    var onRow = el.querySelector('[data-qm=onlinerow]');
    var oc = API.getOnlineSync();
    if (!oc) {
      var guess = global.location && /^https?:$/.test(global.location.protocol) ? global.location.origin : '';
      onRow.innerHTML = '<strong style="min-width:110px">Online sync</strong>' +
        '<span class="qm-sub">Optional. Needs your own sync server (see server/README.md).</span>' +
        '<button data-qm="on-open">Set up…</button>' +
        '<div data-qm="on-form" hidden style="flex-basis:100%;display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center;max-width:620px">' +
        '<label>Server address</label><input data-qm="on-url" placeholder="https://quickmath.example.com" value="' + esc(guess) + '" style="font:inherit;padding:4px 6px">' +
        '<label>Sync key</label><span style="display:flex;gap:6px"><input data-qm="on-key" placeholder="paste the key from your other device" style="flex:1;font:12px monospace;padding:4px 6px"><button data-qm="on-gen">New key</button></span>' +
        '<label>Server password</label><input data-qm="on-token" placeholder="only if the server has one" type="password" style="font:inherit;padding:4px 6px">' +
        '<span></span><span><button data-qm="on-connect">Connect and sync</button></span>' +
        '<span></span><span class="qm-sub">First device: press "New key". Other devices: paste that same key. Anyone with the key can read and change this progress, so keep it private.</span>' +
        '</div>';
      onRow.querySelector('[data-qm=on-open]').onclick = function () { var f = onRow.querySelector('[data-qm=on-form]'); f.hidden = !f.hidden; };
      onRow.querySelector('[data-qm=on-gen]').onclick = function () { onRow.querySelector('[data-qm=on-key]').value = API.newSyncKey(); };
      onRow.querySelector('[data-qm=on-connect]').onclick = function () {
        syncMsg.textContent = 'Connecting…';
        API.connectOnlineSync(onRow.querySelector('[data-qm=on-url]').value, onRow.querySelector('[data-qm=on-key]').value, onRow.querySelector('[data-qm=on-token]').value)
          .then(function (r) { refreshAfterSync(r, 'Online sync on. ' + syncText(r)); })
          .catch(function (e) { syncMsg.textContent = 'Online sync: ' + e.message; });
      };
    } else {
      var last = +(localStorageGet('qm.sync.onlineLast') || 0);
      onRow.innerHTML = '<strong style="min-width:110px">Online sync</strong><span>On · <b>' + esc(oc.url.replace(/^https?:\/\//, '')) + '</b>' +
        (last ? ' · last synced ' + fmtDate(last) : '') + '</span>' +
        '<button data-qm="on-sync">Sync now</button><button data-qm="on-key-show">Show sync key</button><button data-qm="on-off">Turn off</button>' +
        '<div data-qm="on-keybox" hidden style="flex-basis:100%"><input readonly value="' + esc(oc.key) + '" style="width:100%;max-width:420px;font:12px monospace;padding:4px 6px"><div class="qm-sub">Enter this key on your other devices. Keep it private.</div></div>';
      onRow.querySelector('[data-qm=on-sync]').onclick = function () {
        API.syncOnline().then(function (r) { refreshAfterSync(r, syncText(r)); }).catch(function (e) { syncMsg.textContent = 'Online sync: ' + e.message; });
      };
      onRow.querySelector('[data-qm=on-key-show]').onclick = function () { var b = onRow.querySelector('[data-qm=on-keybox]'); b.hidden = !b.hidden; if (!b.hidden) b.querySelector('input').select(); };
      onRow.querySelector('[data-qm=on-off]').onclick = function () {
        if (!confirm('Turn off online sync on this device? Your progress stays here and on the server.')) return;
        API.disconnectOnlineSync(); API.renderDashboard(el, opts);
      };
      if (!opts._skipAutoSync) API.syncOnline().then(function (r) {
        if (r.added || (r.restoredKeys && r.restoredKeys.length)) refreshAfterSync(r, syncText(r));
        else { var ls = el.querySelector('[data-qm=onlinerow] span'); if (ls) ls.innerHTML = 'On · <b>' + esc(oc.url.replace(/^https?:\/\//, '')) + '</b> · last synced ' + fmtDate(Date.now()); }
      }).catch(function (e) { syncMsg.textContent = 'Online sync: ' + e.message; });
    }

    // linked sync file
    var fileRow = el.querySelector('[data-qm=filerow]');
    if (!API.syncFileSupported()) {
      fileRow.innerHTML = '<strong style="min-width:110px">Sync file</strong><span class="qm-sub">Automatic file sync (through a Google Drive, Dropbox or OneDrive folder) works in Chrome or Edge on a computer. Use the sync code here.</span>';
    } else {
      API.getSyncFileInfo().then(function (info) {
        if (!info) {
          fileRow.innerHTML = '<strong style="min-width:110px">Sync file</strong>' +
            '<button data-qm="file-new">Create sync file…</button><button data-qm="file-link">Link existing sync file…</button>' +
            '<span class="qm-sub" style="flex-basis:100%">Save it in a folder your cloud drive syncs (Drive, Dropbox, OneDrive). On your other computer, choose "Link existing" and pick the same file. After that every run saves to it automatically.</span>';
          var go = function (createNew) {
            API.linkSyncFile(createNew).then(function (r) { refreshAfterSync(r, 'Linked to ' + r.name + '. ' + syncText(r)); })
              .catch(function (e) { if (e && e.name !== 'AbortError') syncMsg.textContent = 'Could not link the file: ' + e.message; });
          };
          fileRow.querySelector('[data-qm=file-new]').onclick = function () { go(true); };
          fileRow.querySelector('[data-qm=file-link]').onclick = function () { go(false); };
          return;
        }
        fileRow.innerHTML = '<strong style="min-width:110px">Sync file</strong><span>Linked to <b>' + esc(info.name) + '</b>' +
          (info.lastSync ? ' · last synced ' + fmtDate(info.lastSync) : '') + '</span>' +
          '<button data-qm="file-sync">Sync now</button><button data-qm="file-unlink">Unlink</button>';
        fileRow.querySelector('[data-qm=file-sync]').onclick = function () {
          API.syncNow(true).then(function (r) {
            if (r.needsPermission) { syncMsg.textContent = 'The browser needs your permission to use ' + r.name + '. Click Sync now and choose Allow.'; return; }
            refreshAfterSync(r, syncText(r));
          }).catch(function (e) { syncMsg.textContent = 'Sync failed: ' + e.message; });
        };
        fileRow.querySelector('[data-qm=file-unlink]').onclick = function () {
          API.unlinkSyncFile().then(function () { API.renderDashboard(el, opts); });
        };
        // quiet sync when the dashboard opens, if the browser still has permission
        if (!opts._skipAutoSync) API.syncNow(false).then(function (r) {
          if (r && r.needsPermission) { syncMsg.textContent = 'Click "Sync now" to sync with ' + r.name + '.'; return; }
          if (r && r.linked && (r.added || (r.restoredKeys && r.restoredKeys.length))) refreshAfterSync(r, syncText(r));
        }).catch(function () {});
      });
    }

    var msg = el.querySelector('[data-qm=msg]');
    el.querySelector('[data-qm=goal]').onchange = function (e) { API.setDailyGoal(e.target.value); API.renderDashboard(el, opts); };
    el.querySelector('[data-qm=export]').onclick = function () { API.downloadBackup(); };
    el.querySelector('[data-qm=import]').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      var replace = d.sessions.length && !confirm('Merge with the progress already on this device?\n\nOK = merge (keeps both)\nCancel = replace everything here with the file');
      API.importFile(f, replace ? 'replace' : 'merge').then(function (r) {
        API.renderDashboard(el, opts);
        if (opts.onImport) opts.onImport(r);
        el.querySelector('[data-qm=msg]').textContent = 'Imported ' + r.added + ' runs. ' + r.total + ' runs stored now.';
      }).catch(function (err) { msg.textContent = 'Import failed: ' + err.message; });
    };
    el.querySelector('[data-qm=reset]').onclick = function () {
      if (!confirm('Delete ALL saved progress on this browser?\n\nRuns, ranks, personal bests, streaks, settings and the app\'s saved data will be erased. This cannot be undone.\n\nTip: press Cancel and use "Export progress" first to keep a backup.')) return;
      var removed = API.resetEverything();
      API.renderDashboard(el, opts);
      if (opts.onReset) opts.onReset(removed); else if (opts.onImport) opts.onImport({ added: 0, total: 0, restoredKeys: [], reset: true });
      el.querySelector('[data-qm=msg]').textContent = 'Progress reset. Everything on this browser starts from zero.';
    };
    el.querySelector('[data-qm=bars]').onclick = function () {
      var box = el.querySelector('[data-qm=barsbox]');
      box.hidden = !box.hidden;
      if (box.hidden) return;
      var known = Object.keys(TESTS).length ? TESTS : DEFAULT_PRESETS;
      var ids = Object.keys(known).concat(API.getPresetsPlayed().filter(function (id) { return !known[id]; }));
      box.innerHTML = '<table><tr><th>Test</th><th>Target (Gold)</th><th></th></tr>' + ids.map(function (id) {
        var inf = presetInfo(d, id);
        return '<tr><td>' + esc((known[id] || {}).label || inf.label) + '</td><td><input type="number" step="any" min="1" data-bar="' + esc(id) + '" value="' + inf.bar + '"></td><td class="qm-sub">' + (d.settings.bars[id] != null ? 'custom' : inf.barEstimated ? 'estimated' : 'default') + '</td></tr>';
      }).join('') + '</table><div class="qm-sub">The target is the Gold score, about the 90th percentile, estimated from published studies. Changing it moves the other ranks in proportion. Clear a box to restore the default.</div>';
      box.querySelectorAll('[data-bar]').forEach(function (inp) {
        inp.onchange = function () { API.setBar(inp.getAttribute('data-bar'), inp.value); API.renderDashboard(el, opts); };
      });
    };
  };

  global.QMProgress = API;
})(typeof window !== 'undefined' ? window : globalThis);
