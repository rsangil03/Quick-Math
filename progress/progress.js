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
 *     bar: 45,                        // optional: competitive score for this preset (user edits in settings still win)
 *     unranked: false                 // optional: true = keep in history/streak but not in ranks or bests (e.g. mistake review)
 *   });
 *   Questions may carry `type` or `tag` (used for the built-in weak-spots table).
 *   renderDashboard(el, { weakSpots: false, historyLimit: 25, onImport: fn, onReset: fn }) ; export/import also carries every other 'qm.*' localStorage key.
 *   QMProgress.renderResult(document.getElementById('result'), result);
 *   QMProgress.renderDashboard(document.getElementById('progress'));
 */
(function (global) {
  'use strict';

  var KEY = 'qm.progress.v1';
  var VERSION = 1;
  var BUILD = '2026-12-18.3';   // shown on the Progress page; bump on every change so a stale cached copy is obvious
  var MAX_SESSIONS = 3000;          // history cap
  var KEEP_QUESTIONS_FOR = 60;      // keep per-question detail only for the latest N runs (storage size)

  // Bars = "competitive" score for each test, from the research doc. All editable in settings.
  // GUESS: candidate-reported, no firm publishes cut-offs.
  var DEFAULT_PRESETS = {
    optiver80: { label: 'Optiver 80 in 8', bar: 65, scoring: 'net', durationSec: 480 },
    akuna80:   { label: 'Akuna 80 in 8 (typed)', bar: 65, scoring: 'net', durationSec: 480 },
    flow60:    { label: 'Flow Traders 60 in 6', bar: 49, scoring: 'net', durationSec: 360 },
    zetamac:   { label: 'Zetamac 120s', bar: 60, scoring: 'correct', durationSec: 120 },
    imcseq:    { label: 'IMC sequences', bar: 16, scoring: 'correct', durationSec: 1440 },
    maven:     { label: 'Maven style (placeholder bar)', bar: 40, scoring: 'net', durationSec: 600 }
  };
  // GUESS: for custom drills with no known bar, 30 correct per minute (= Zetamac 60 in 120s).
  var FALLBACK_PER_MIN = 30;

  // Rank = median of the last 3 runs / bar. Gold and above also need >= 90 % accuracy.
  var RANKS = [
    { id: 'bronze',   name: 'Bronze',   min: 0,    color: '#b0753e' },
    { id: 'silver',   name: 'Silver',   min: 0.50, color: '#9aa4ad' },
    { id: 'gold',     name: 'Gold',     min: 0.75, color: '#d4a72c' },
    { id: 'platinum', name: 'Platinum', min: 0.90, color: '#3fb6a8' },
    { id: 'diamond',  name: 'Diamond',  min: 1.05, color: '#4c8ef7' },
    { id: 'master',   name: 'Master',   min: 1.20, color: '#a35cf0' }
  ];
  var RANK_WINDOW = 3;
  var ACCURACY_GATE = 0.90;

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
    var base = DEFAULT_PRESETS[presetId] || {};
    var dur = (session && session.durationSec) || base.durationSec || 60;
    if (!session) { var prev = sessionsFor(d, presetId); session = prev[prev.length - 1]; }
    var bar = d.settings.bars[presetId];
    var estimated = false;
    if (bar == null && session && +session.bar > 0) bar = +session.bar;
    if (bar == null) bar = base.bar;
    if (bar == null) { bar = Math.max(1, Math.round(FALLBACK_PER_MIN * dur / 60)); estimated = true; }
    return {
      id: presetId,
      label: (session && session.label) || base.label || presetId,
      bar: bar,
      barEstimated: estimated,
      scoring: (session && session.scoring) || base.scoring || 'correct'
    };
  }

  function rankFromRatio(ratio, accuracy) {
    var r = RANKS[0];
    for (var i = 0; i < RANKS.length; i++) if (ratio >= RANKS[i].min) r = RANKS[i];
    var capped = false;
    if (r.min >= RANKS[2].min && accuracy < ACCURACY_GATE) { r = RANKS[1]; capped = true; }
    var idx = RANKS.indexOf(r), next = RANKS[idx + 1] || null;
    return { id: r.id, name: r.name, color: r.color, ratio: ratio, accuracy: accuracy, cappedByAccuracy: capped,
             next: next ? { name: next.name, ratio: next.min } : null };
  }

  // ---------- core computations ----------
  function sessionsFor(d, presetId) {
    return d.sessions.filter(function (s) { return s.presetId === presetId && !s.unranked; });
  }

  function computeRank(d, presetId) {
    var list = sessionsFor(d, presetId);
    if (!list.length) return null;
    var info = presetInfo(d, presetId, list[list.length - 1]);
    var recent = list.slice(-RANK_WINDOW);
    var ratio = median(recent.map(function (s) { return s.score / info.bar; }));
    var c = 0, w = 0;
    recent.forEach(function (s) { c += s.correct; w += s.wrong; });
    var acc = c + w ? c / (c + w) : 0;
    var r = rankFromRatio(ratio, acc);
    r.provisional = list.length < RANK_WINDOW;
    r.presetId = presetId; r.label = info.label; r.bar = info.bar; r.barEstimated = info.barEstimated;
    r.medianScore = Math.round(ratio * info.bar * 10) / 10;
    if (r.next) r.nextScore = Math.ceil(r.next.ratio * info.bar);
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

    recordSession: function (input) {
      var d = load();
      var presetId = String(input.presetId || 'custom');
      var correct = Math.max(0, +input.correct || 0), wrong = Math.max(0, +input.wrong || 0);
      var info = presetInfo(d, presetId, input);
      var score = info.scoring === 'net' ? correct - wrong : correct;
      var questions = Array.isArray(input.questions) ? input.questions : null;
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

    deleteSession: function (id) {
      var d = load(); d.sessions = d.sessions.filter(function (s) { return s.id !== id; }); save(d);
    },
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
        var ids = {}, sig = {};
        d.sessions.forEach(function (s) { ids[s.id] = 1; sig[s.presetId + '|' + s.endedAt] = 1; });
        var added = 0;
        incoming.sessions.forEach(function (s) {
          if (ids[s.id] || sig[s.presetId + '|' + s.endedAt]) return;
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
    if (!r.next) return '<div class="qm-sub">Top rank. Keep it there.</div>';
    var cur = RANKS.find(function (x) { return x.id === r.id; });
    var span = r.next.ratio - (r.cappedByAccuracy ? RANKS[1].min : cur.min);
    var f = Math.max(0, Math.min(1, (r.ratio - (r.cappedByAccuracy ? RANKS[1].min : cur.min)) / span));
    var msg = r.cappedByAccuracy
      ? 'Score is high enough, but accuracy ' + pct(r.accuracy) + ' is under ' + pct(ACCURACY_GATE) + '. Slow down a little.'
      : 'Median ' + r.medianScore + ' of last ' + RANK_WINDOW + ' · ' + r.next.name + ' at ' + r.nextScore;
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

  API.renderResult = function (el, res) {
    injectCSS();
    var s = res.session, r = res.rank, lines = [];
    if (res.firstRun) lines.push('First run on this test. Your baseline is set.');
    if (res.rankChange === 'up') lines.push('Rank up: ' + res.rankBefore.name + ' → ' + r.name + '!');
    if (res.rankChange === 'down') lines.push('Rank dropped to ' + r.name + '. One bad run, go again.');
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
      '<div class="qm-sub">' + (vsBar >= 0 ? '+' + vsBar + ' over' : Math.abs(vsBar) + ' under') + ' the competitive bar (' + s.bar + ')</div></div>' +
      '<div class="qm-card"><div class="qm-sub">Accuracy</div><div class="qm-big">' + pct(s.accuracy) + '</div><div class="qm-sub">' + s.correct + ' right · ' + s.wrong + ' wrong' + (s.secPerAnswer ? ' · ' + s.secPerAnswer + ' s/answer' : '') + '</div></div>' +
      (r ? '<div class="qm-card"><div class="qm-sub">Rank' + (r.provisional ? ' (provisional, ' + RANK_WINDOW + ' runs needed)' : '') + '</div><div style="margin:6px 0">' + badge(r) + '</div>' + progressToNext(r) + '</div>' : '') +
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
          ' · ' + b.runs + (b.runs === 1 ? ' run' : ' runs') + ' · bar ' + r.bar + (r.barEstimated ? ' (estimated)' : '') + '</div></div>';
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

    var hist = d.sessions.slice().reverse().slice(0, opts.historyLimit || 25);
    if (hist.length) {
      var bestIds = {};
      ov.presets.forEach(function (p) {
        var top = sessionsFor(d, p.presetId).reduce(function (a, s) { return !a || s.score > a.score ? s : a; }, null);
        if (top) bestIds[top.id] = 1;
      });
      html += '<h3>History</h3><table><tr><th>When</th><th>Test</th><th>Score</th><th>Acc</th><th>Right / wrong</th></tr>';
      hist.forEach(function (s) {
        html += '<tr><td>' + fmtDate(s.endedAt) + '</td><td>' + esc(s.label) + (s.unranked ? ' <span class="qm-sub">(practice)</span>' : '') + '</td><td>' + s.score + (bestIds[s.id] ? ' <span class="qm-pb">PB</span>' : '') + '</td><td>' + pct(s.accuracy) + '</td><td>' + s.correct + ' / ' + s.wrong + '</td></tr>';
      });
      html += '</table>';
    }

    html += '<h3>Settings and backup</h3><div class="qm-row" style="align-items:center">' +
      '<label>Daily goal <input type="number" min="1" max="20" data-qm="goal" value="' + st.dailyGoal + '"> runs</label>' +
      '<button data-qm="export">Export progress (JSON)</button>' +
      '<label class="qm-btn">Import progress<input type="file" accept="application/json,.json,text/plain" data-qm="import" hidden></label>' +
      '<button data-qm="bars">Edit score bars</button>' +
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
      var ids = Object.keys(DEFAULT_PRESETS).concat(API.getPresetsPlayed().filter(function (id) { return !DEFAULT_PRESETS[id]; }));
      box.innerHTML = '<table><tr><th>Test</th><th>Competitive bar</th><th></th></tr>' + ids.map(function (id) {
        var inf = presetInfo(d, id);
        return '<tr><td>' + esc((DEFAULT_PRESETS[id] || {}).label || id) + '</td><td><input type="number" data-bar="' + esc(id) + '" value="' + inf.bar + '"></td><td class="qm-sub">' + (d.settings.bars[id] != null ? 'custom' : inf.barEstimated ? 'estimated' : 'default') + '</td></tr>';
      }).join('') + '</table><div class="qm-sub">Bars are candidate-reported guesses. Ranks are your median of the last ' + RANK_WINDOW + ' runs divided by the bar. Clear a box to restore the default.</div>';
      box.querySelectorAll('[data-bar]').forEach(function (inp) {
        inp.onchange = function () { API.setBar(inp.getAttribute('data-bar'), inp.value); API.renderDashboard(el, opts); };
      });
    };
  };

  global.QMProgress = API;
})(typeof window !== 'undefined' ? window : globalThis);
