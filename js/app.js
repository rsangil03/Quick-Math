/* Quick Math Training: app shell, session engine and views. */
(function () {
  'use strict';
  var QM = window.QM;
  // touch screen (phone, tablet): the app keypad replaces the system keyboard
  var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  var P = window.QMProgress || null; // ranks, bests, streaks, history, backup (progress/progress.js)
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pct(x) { return Math.round(x * 100) + '%'; }
  function mmss(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

  // ---------- trainer storage: custom presets, last custom settings, mistakes to replay ----------
  var TKEY = 'qm.trainer.v1';
  var DAY = 86400000;
  var T = loadT();
  function loadT() {
    try {
      var d = JSON.parse(localStorage.getItem(TKEY));
      if (d && d.version === 1) {
        d.mistakes = d.mistakes || []; d.customPresets = d.customPresets || [];
        d.tricks = d.tricks || {};
        // Tricks "Add & subtract" became Addition and Subtraction: both keep the old section's results
        if (!d.tricks.splitSub) {
          ['compare', 'speed'].forEach(function (k) { var o = d.tricks[k]; if (o && o.add && !o.sub) o.sub = JSON.parse(JSON.stringify(o.add)); });
          d.tricks.splitSub = 1;
        }
        // the old "Add & subtract" topic was split in two
        d.mistakes.forEach(function (m) { if (m.src === 'tp-addsub') m.src = /^Subtraction/.test(m.q && m.q.tag || '') ? 'tp-sub' : 'tp-add'; });
        return d;
      }
    } catch (e) { /* storage blocked or corrupt */ }
    return { version: 1, mistakes: [], customPresets: [], custom: null, tricks: {} };
  }
  function saveT() { try { localStorage.setItem(TKEY, JSON.stringify(T)); } catch (e) { /* ignore */ } }

  // Missed items come back next session, then after 2 days, then after 7, then retire.
  var BOX_GAP = [0, 2 * DAY, 7 * DAY];
  function slimQ(q) { return { prompt: q.prompt, value: q.value, answer: q.answer, kind: q.kind, frac: q.frac, tag: q.tag, cat: q.cat }; }
  // Each mistake remembers the preset it was made in and only comes back there (and in the global review).
  function addMistake(q, src) {
    var m = T.mistakes.filter(function (x) { return x.q.prompt === q.prompt; })[0];
    if (m) { m.box = 0; m.due = Date.now(); if (src) m.src = src; }
    else T.mistakes.push({ q: slimQ(q), box: 0, due: Date.now(), src: src || null });
    if (T.mistakes.length > 300) T.mistakes = T.mistakes.slice(-300);
  }
  // Right but slow answers: the slowest few of a run come back like mistakes until you answer them fast.
  function addSlow(r) {
    if (r.s.learn || r.p.id === 'review' || /^review:/.test(r.p.id)) return 0;
    var ok = r.log.filter(function (x) { return x.ok && !x.review && x._q && x.ms; });
    if (ok.length < 5) return 0;
    var t = ok.map(function (x) { return x.ms; }).sort(function (a, b) { return a - b; }), med = t[t.length >> 1];
    var cut = Math.max(2 * med, 4000), limit = Math.max(Math.round(med * 1.5), 2500), n = 0;
    ok.filter(function (x) { return x.ms > cut; }).sort(function (a, b) { return b.ms - a.ms; }).slice(0, 3).forEach(function (x) {
      if (T.mistakes.some(function (m) { return m.q.prompt === x.prompt; })) return;
      T.mistakes.push({ q: slimQ(x._q), box: 0, due: Date.now(), src: r.p.id, slow: true, limit: limit }); n++;
    });
    if (T.mistakes.length > 300) T.mistakes = T.mistakes.slice(-300);
    return n;
  }
  function reviewResult(q, ok, ms) {
    var m = T.mistakes.filter(function (x) { return x.q.prompt === q.prompt; })[0];
    if (!m) return;
    if (!ok) { m.box = 0; m.due = Date.now() + DAY / 2; m.slow = false; return; }
    if (m.slow && ms > m.limit) { m.due = Date.now() + DAY / 2; return; }
    m.box++;
    if (m.box >= BOX_GAP.length) T.mistakes.splice(T.mistakes.indexOf(m), 1);
    else m.due = Date.now() + BOX_GAP[m.box];
  }
  function dueMistakes(src) {
    var now = Date.now();
    return T.mistakes.filter(function (m) { return m.due <= now && (!src || m.src === src); });
  }
  function mistakeGroups() {
    var g = {}, order = [];
    dueMistakes().forEach(function (m) { var k = m.src || ''; if (!g[k]) { g[k] = 0; order.push(k); } g[k]++; });
    return order.map(function (k) { var p = k && findPreset(k); return { src: k, n: g[k], name: p ? p.name : k === 'mixrev' ? 'Mixed review' : k ? k.replace(/^drill-/, 'Drill: ').replace(/^fact-/, 'Fact base: ') : 'Older mistakes' }; });
  }

  // ---------- presets ----------
  function allPresets() { return QM.PRESETS.concat(T.customPresets); }
  function findPreset(id) { return allPresets().filter(function (p) { return p.id === id; })[0]; }
  function barFor(p) {
    // the user's edited bar wins, then the preset's own bar, then the progress module's estimate
    var edited = P && P.getSettings().bars[p.id];
    if (edited != null) return edited;
    if (p.bar) return p.bar;
    return P ? P.getBar(p.id) : '–';
  }
  var CARRY_OPTS = [['any', 'Any number', null, null], ['0', 'None', 0, 0], ['le1', 'At most 1', null, 1], ['1-2', '1 or 2', 1, 2], ['ge2', '2 or more', 2, null], ['ge3', '3 or more', 3, null]];
  function carryKey(s) { var k = CARRY_OPTS.filter(function (o) { return o[2] === (s.carryMin == null ? null : s.carryMin) && o[3] === (s.carryMax == null ? null : s.carryMax); })[0]; return k ? k[0] : 'any'; }
  // the progress module needs every test's rank table
  if (P && P.defineTests) {
    var defs = {};
    QM.PRESETS.forEach(function (p) { if (p.ranks) defs[p.id] = { label: p.name, scoring: p.settings.penalty ? 'net' : 'correct', durationSec: p.settings.seconds, ranks: p.ranks }; });
    P.defineTests(defs);
  }
  function scoringOf(s) { return s.penalty ? 'net' : 'correct'; }
  function describe(s) {
    var ops = Object.keys(s.ops).filter(function (k) { return s.ops[k] > 0; }).map(function (k) { return QM.OPS[k].split(' (')[0].toLowerCase(); });
    var len = s.mode === 'time' ? 'as many as you can in ' + mmss(s.seconds * 1000) : s.count + ' questions in ' + mmss(s.seconds * 1000);
    return cap(len) + '. ' + cap(ops.join(', ')) + '. ' + (s.answer === 'mc' ? s.choices + ' options' : 'Typed') + ', ' +
      (s.penalty ? '+1 / −1' : 'no penalty') + (s.allowSkip ? ', skipping allowed' : '') + '.' +
      (carryKey(s) !== 'any' ? ' Carries per sum or product: ' + CARRY_OPTS.filter(function (o) { return o[0] === carryKey(s); })[0][1].toLowerCase() + '.' : '') +
      (s.ops.seq > 0 && QM.SEQ_LEVELS ? ' Sequences: ' + QM.SEQ_LEVELS[s.seqLevel != null ? s.seqLevel : 2].split(' (')[0].toLowerCase() + ', ' + QM.SEQ_KINDS[s.seqKind != null ? s.seqKind : 1].toLowerCase() + '.' : '');
  }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  // ---------- views ----------
  var current = 'home';
  // Back and Quit return to the page a run was started from (with its scroll position)
  var PAGES = { home: 'Train', custom: 'Custom', progress: 'Progress', tricks: 'Tricks', levels: 'Levels and ranks' }, lastPage = 'home', pageScroll = {};
  function goBack() { var y = pageScroll[lastPage] || 0; show(lastPage); window.scrollTo(0, y); }
  function show(view) {
    if (PAGES[current] && view !== current) pageScroll[current] = window.scrollY;
    if (PAGES[view]) lastPage = view;
    current = view;
    $$('.view').forEach(function (v) { v.hidden = v.id !== 'view-' + view; });
    $$('.nav button').forEach(function (b) { b.classList.toggle('active', b.dataset.view === view); });
    document.body.classList.toggle('running', view === 'run');
    if (view !== 'run') document.body.classList.remove('kp-on');
    if (view === 'home') renderHome();
    if (view === 'custom') renderCustom();
    if (view === 'progress') renderProgress();
    if (view === 'tricks') renderTricks();
    if (view === 'levels') renderLevels();
    window.scrollTo(0, 0);
  }

  function rankBadge(id) {
    if (!P) return '';
    var r = P.getRank(id);
    if (!r) return '<span class="rank none">Unranked</span>';
    return '<span class="rank" style="--rc:' + r.color + '">' + esc(r.name) + (r.provisional ? '*' : '') + '</span>';
  }
  function bestOf(id) {
    if (!P) return null;
    var b = P.getBests(id);
    return b && b.bestScore ? b.bestScore.value : null;
  }

  function presetCard(p) {
    var best = bestOf(p.id);
    return '<button class="preset" data-start="' + esc(p.id) + '">' +
      '<span class="p-main"><span class="p-name">' + esc(p.name) + '</span>' + (p.means ? '<span class="p-means">' + esc(p.means) + '</span>' : '') + '<span class="p-desc">' + esc(p.desc || describe(p.settings)) + '</span></span>' +
      '<span class="p-rank">' + rankBadge(p.id) + '</span>' +
      '<span class="p-num"><small>Target</small>' + esc(barFor(p)) + '</span>' +
      '<span class="p-num"><small>Best</small>' + (best != null ? best : '–') + '</span>' +
      '</button>';
  }

  // ---------- Train: Today plan (levels only), lists ----------
  // Move up once the level's rank is Gold or higher (median of the last 10 runs, so one good or bad run does not decide).
  function levelDone(id) { var r = P && P.getRank(id); return !!r && r.goldOrMore && !r.provisional; }
  function todayLevel(levels) {
    if (T.todayLevel && findPreset(T.todayLevel)) return findPreset(T.todayLevel);
    for (var i = 0; i < levels.length; i++) if (!levelDone(levels[i].id)) return levels[i];
    return levels[levels.length - 1];
  }
  function levelStatus(lv) {
    var r = P && P.getRank(lv.id);
    if (!r) return 'Gold at ' + barFor(lv) + ' · no runs yet';
    var now = 'median ' + r.medianScore + ' of ' + (r.runs === 1 ? '1 run' : 'last ' + r.runs + ' runs') + (r.provisional ? ' (' + P.RANK_RULE.minRuns + ' needed)' : '');
    return (r.goldOrMore ? r.name + (r.next ? ', ' + r.next.name + ' at ' + r.nextScore : '') : 'Gold at ' + barFor(lv)) + ' · ' + now + (r.cappedByAccuracy ? ' · accuracy ' + pct(r.accuracy) + ', needs ' + pct(P.RANK_RULE.reach) : '');
  }
  var TOPIC_OF = [[/^Addition/, 'tp-add'], [/^Subtraction/, 'tp-sub'], [/^Multiplication/, 'tp-mul'], [/^Division/, 'tp-div'], [/^Decimal/, 'tp-dec'],
    [/^Fraction/, 'tp-frac'], [/percent|^Percent/i, 'tp-pct'], [/^Missing/, 'tp-miss'], [/^Sequence|^Letters/, 'tp-seq']];
  function topicForTag(tag) { for (var i = 0; i < TOPIC_OF.length; i++) if (TOPIC_OF[i][0].test(tag)) return TOPIC_OF[i][1]; return null; }
  // weakest question type in the last 10 runs of one level
  function weakestIn(id) {
    if (!P) return null;
    var agg = {};
    P.getHistory({ presetId: id, limit: 10 }).forEach(function (sx) {
      var t = sx.typeStats || {};
      Object.keys(t).forEach(function (k) { var a = agg[k] = agg[k] || { n: 0, ok: 0, ms: 0 }; a.n += t[k].n; a.ok += t[k].ok; a.ms += t[k].ms; });
    });
    var list = Object.keys(agg).filter(function (k) { return agg[k].n >= 5 && topicForTag(k); }).map(function (k) {
      var a = agg[k]; return { type: k, acc: a.ok / a.n, sec: a.ms / a.n / 1000, topic: topicForTag(k) };
    }).sort(function (a, b) { return (a.acc - b.acc) || (b.sec - a.sec); });
    return list[0] || null;
  }
  function ranToday(id) {
    if (!P) return false;
    var h = P.getHistory({ presetId: id, limit: 1 })[0];
    return !!h && new Date(h.endedAt).toDateString() === new Date().toDateString();
  }
  function todayBlock(levels) {
    var lv = todayLevel(levels), idx = levels.indexOf(lv), due = dueMistakes(lv.id).length;
    var weak = weakestIn(lv.id), wp = weak && findPreset(weak.topic), next = levels[idx + 1];
    function row(done, label, what, btn) {
      return '<div class="today-row' + (done ? ' done' : '') + '"><span class="t-mark">' + (done ? '✓' : '') + '</span><span class="t-label">' + label + '</span><span class="t-what">' + what + '</span>' + btn + '</div>';
    }
    var pick = '<select id="today-level" aria-label="Level for today"><option value="">Auto (' + esc(todayLevelAuto(levels).name.split(' · ')[0]) + ')</option>' +
      levels.map(function (l) { return '<option value="' + l.id + '"' + (T.todayLevel === l.id ? ' selected' : '') + '>' + esc(l.name) + '</option>'; }).join('') + '</select>';
    var html = '<section class="today"><div class="today-head"><h2>Today</h2><span class="sub">Improve on ' + esc(lv.name) + '</span>' + pick + '</div>';
    html += due ? row(false, 'Warm-up', due + ' question' + (due > 1 ? 's' : '') + ' to redo from this level (past mistakes' + (dueMistakes(lv.id).some(function (m) { return m.slow; }) ? ' and slow answers' : '') + ')', '<button class="tk-btn" data-start="review:' + lv.id + '">Start</button>')
      : row(true, 'Warm-up', 'No past mistakes due from this level', '');
    if (!wp) { wp = defaultTopic(lv); }
    html += row(ranToday(wp.id), 'Technique', esc(wp.name) + ' <small>' + (weak ? '(your weakest here: ' + esc(weak.type) + ', ' + pct(weak.acc) + ', ' + weak.sec.toFixed(1) + ' s)' : '(lowest-ranked topic in this level; after about 20 answers here it picks your weakest question type)') + ' · or learn a trick in <button class="link" data-view="tricks">Tricks</button></small>',
      '<button class="tk-btn" data-start="' + wp.id + '">Start</button>');
    html += row(ranToday(lv.id), 'Level run', esc(lv.name) + ' <small>· ' + esc(levelStatus(lv)) + '</small>', '<button class="tk-btn strong" data-start="' + lv.id + '">Start</button>');
    var lastRun = P && P.getHistory({ presetId: lv.id, limit: 1 })[0], today = new Date().toDateString();
    var reviewed = lastRun && T.reviewed && T.reviewed[lastRun.id];
    html += lastRun && new Date(lastRun.endedAt).toDateString() === today
      ? row(!!reviewed, 'Review', 'Go through your last run: mistakes and slowest answers. Check the type of each mistake: fact, carry, place value, method or misread', '<button class="tk-btn" data-review-run="' + esc(lastRun.id) + '">Open</button>')
      : row(false, 'Review', '<small>After today\'s level run, look over its mistakes and slowest answers.</small>', '');
    if (levelDone(lv.id) && next) html += '<p class="tip">You hold ' + esc(P.getRank(lv.id).name) + ' here: ready for <button class="link" data-start="' + next.id + '">' + esc(next.name) + '</button>.</p>';
    return html + '</section>';
  }
  // topic to practise when there is not enough data yet: the lowest-ranked topic among the level's question types
  var OP_TOPIC = { add: 'tp-add', sub: 'tp-sub', mul: 'tp-mul', div: 'tp-div', dec: 'tp-dec', frac: 'tp-frac', pct: 'tp-pct', miss: 'tp-miss' };
  function defaultTopic(lv) {
    var ids = [];
    Object.keys(lv.settings.ops).forEach(function (k) { if (lv.settings.ops[k] > 0 && OP_TOPIC[k] && ids.indexOf(OP_TOPIC[k]) < 0) ids.push(OP_TOPIC[k]); });
    var o = topicOrder(ids.map(findPreset).filter(Boolean));
    return o.list.filter(function (p) { return P && P.getRank(p.id); })[0] || findPreset(ids[ids.length > 2 ? 2 : ids.length - 1]) || findPreset('tp-mul');
  }
  function todayLevelAuto(levels) { var keep = T.todayLevel; T.todayLevel = null; var l = todayLevel(levels); T.todayLevel = keep; return l; }

  // Topics sorted by weakness (rank ratio), the three weakest marked
  function topicOrder(topics) {
    var played = [], rest = [];
    topics.forEach(function (p) { var r = P && P.getRank(p.id); if (r) played.push({ p: p, r: r.ratio }); else rest.push(p); });
    played.sort(function (a, b) { return a.r - b.r; });
    return { list: played.map(function (x) { return x.p; }).concat(rest), weak: played.slice(0, 3).map(function (x) { return x.p.id; }) };
  }
  // Mixed review: the three weakest topics interleaved, never the same topic twice in a row
  function mixedReviewPreset(topics) {
    var o = topicOrder(topics.filter(function (p) { return !/seq|letters/.test(p.id); }));
    var pick = o.list.slice(0, 3), gens = pick.map(function (p) { return QM.makeGenerator(p.settings); });
    var last = -1;
    return { id: 'mixrev', name: 'Mixed review', unranked: true, group: 'topics', slash: pick.some(function (p) { return p.id === 'tp-frac'; }),
      desc: 'Your weakest topics mixed question by question: ' + pick.map(function (p) { return p.name; }).join(', ') + '. Mixing beats practising one type at a time weeks later. Three minutes, practice only.',
      settings: QM.mergeSettings({ ops: { add: 1 }, seconds: 180, review: true }),
      gen: function () { var i; do { i = Math.floor(Math.random() * gens.length); } while (gens.length > 1 && i === last); last = i; return gens[i](); } };
  }

  // ---------- evaluation (Math4Speed format): percentiles instead of ranks ----------
  function evalRuns(id) { return P ? P.getHistory({ presetId: id }).filter(function (s) { return s.meta && s.meta.evaluation; }) : []; }
  function dateOf(ts) { return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }
  function evalSection() {
    var list = QM.PRESETS.filter(function (p) { return p.group === 'eval'; }), last = evalRuns('m4s')[0], due;
    if (!last) due = 'Not taken yet.';
    else {
      var on = last.endedAt + QM.EVAL.EVERY_DAYS * DAY;
      due = 'Last full evaluation on ' + dateOf(last.endedAt) + '. ' + (on <= Date.now() ? 'Time for the next one.' : 'Next one from ' + dateOf(on) + '.');
    }
    return '<section><h2>Evaluation</h2><p class="sub">The test from a study of 1,063 young adults, to see where you stand. Take the full one every two weeks. It does not change your ranks. ' + esc(due) + '</p>' +
      '<div class="plist evals">' + list.map(function (p) {
        var r = evalRuns(p.id)[0];
        return '<button class="preset" data-start="' + p.id + '"><span class="p-main"><span class="p-name">' + esc(p.name) + '</span><span class="p-desc">' + esc(p.desc) + '</span></span>' +
          '<span class="p-rank">' + (r ? '<span class="p-pct">' + esc(r.meta.evaluation.text) + ' percentile</span>' : '<span class="rank none">Not taken</span>') + '</span>' +
          '<span class="p-num"><small>Out of</small>' + p.pages.length * QM.EVAL.PER_PAGE + '</span>' +
          '<span class="p-num"><small>Last</small>' + (r ? r.score : '–') + '</span></button>';
      }).join('') + '</div></section>';
  }
  function evalResult(r) {
    var pages = r.p.pages.map(function (k, i) {
      var c = r.pageLog[i].correct, w = r.pageLog[i].wrong, x = QM.EVAL.percentile(k, c);
      return { page: k, correct: c, wrong: w, value: x.value, text: x.text };
    });
    var all = pages.length > 1 ? QM.EVAL.percentile('all', r.correct) : pages[0];
    return { value: all.value, text: all.text, pages: pages };
  }
  function renderEvalResults(r, result, ev, used) {
    var full = ev.pages.length > 1, n = r.correct + r.wrong;
    var before = evalRuns(r.p.id).filter(function (s) { return !result || s.id !== result.session.id; }).slice(0, 5);
    var html = '<div class="results"><h2>' + (full ? 'Full evaluation' : 'Evaluation: ' + esc(QM.EVAL.PAGE_NAMES[ev.pages[0].page].toLowerCase())) + '</h2>' +
      '<div class="big-score"><b>' + r.correct + '</b><span>of ' + r.p.settings.count + ' · ' + esc(ev.text) + ' percentile</span></div>';
    html += '<table class="tbl"><tr><th>Page</th><th>Correct</th><th>Wrong</th><th>Percentile</th></tr>' + ev.pages.map(function (x) {
      return '<tr><td>' + QM.EVAL.PAGE_NAMES[x.page] + '</td><td>' + x.correct + ' / ' + QM.EVAL.PER_PAGE + '</td><td>' + x.wrong + '</td><td>' + esc(x.text) + '</td></tr>';
    }).join('') + '</table>';
    html += '<p class="sub">Percentiles compare you with 1,063 young adults, mostly university students. They answered on paper and you typed, so treat yours as approximate. Wrong answers do not count against you.' + (full ? '' : ' One page alone is a little easier than four in a row.') + '</p>';
    if (before.length) html += '<h3>Earlier results</h3><table class="tbl"><tr><th>Date</th><th>Correct</th><th>Percentile</th></tr>' + before.map(function (s) {
      return '<tr><td>' + dateOf(s.endedAt) + '</td><td>' + s.score + '</td><td>' + esc(s.meta.evaluation.text) + '</td></tr>';
    }).join('') + '</table>';
    var wrong = r.log.filter(function (x) { return !x.ok; });
    if (wrong.length) html += '<h3>Mistakes</h3><table class="tbl"><tr><th>Question</th><th>You</th><th>Answer</th><th>Time</th></tr>' + wrong.map(function (x) {
      return '<tr><td>' + esc(x.prompt) + '</td><td class="bad">' + esc(x.given) + '</td><td>' + esc(x.answer) + '</td><td>' + (x.ms / 1000).toFixed(1) + ' s</td></tr>';
    }).join('') + '</table>';
    if (!n) html += '<p class="sub">No answers given, so this run was not saved.</p>';
    html += '<div class="actions"><button class="primary" data-view="home">Home</button><button data-view="progress">Progress</button>' + (full ? '' : '<button id="again">Again</button>') + '</div></div>';
    $('#view-results').innerHTML = html;
    pending = r.p; resultsAt = Date.now();
    show('results');
    $('#view-results .primary').focus({ preventScroll: true });
  }

  // ---------- what levels and ranks mean ----------
  function renderLevels() {
    var by = function (g) { return QM.PRESETS.filter(function (p) { return p.group === g; }); };
    var rule = P && P.RANK_RULE;
    var html = '<div class="levels"><h2>Levels and ranks</h2><p class="sub"><button class="link" data-view="home">Back to Train</button></p>';
    html += '<h3>The five levels</h3><table class="tbl means">' + by('levels').map(function (p) { return '<tr><td><b>' + esc(p.name) + '</b></td><td>' + esc(p.means) + '</td></tr>'; }).join('') + '</table>';
    if (!P) { $('#view-levels').innerHTML = html + '</div>'; return; }
    var MEAN = { bronze: 'Building up.', silver: 'About the top 25%.', gold: 'About the top 10%. Time to try the next level.', platinum: 'About the top 5%.', diamond: 'About the top 2.5%.', master: 'About the top 1%. The long-term goal.' };
    html += '<h3>The six ranks</h3><p class="sub">Compared with the young adults in published studies, mostly university students.</p><table class="tbl means">' + P.RANKS.map(function (r) {
      return '<tr><td><span class="rank" style="--rc:' + r.color + '">' + r.name + '</span></td><td>' + MEAN[r.id] + '</td></tr>';
    }).join('') + '</table>';
    html += '<h3>How your rank is worked out</h3><ul class="plain">' +
      '<li>It uses the median score of your last ' + rule.window + ' runs, so one good or bad run does not decide it. It is provisional (marked *) until ' + rule.minRuns + ' runs.</li>' +
      '<li>You reach Gold and higher ranks with ' + pct(rule.reach) + ' accuracy over those runs. Below ' + pct(rule.lose) + ' costs one rank, never more.</li>' +
      '<li>You keep a rank until your median falls more than ' + pct(rule.cushion) + ' below its starting score.</li>' +
      '<li>The target of each test is its Gold score. You can change it in Progress, under Edit targets.</li></ul>';
    html += '<h3>Starting score of each rank</h3>' + [['levels', 'Practice levels'], ['topics', 'Topic levels'], ['firms', 'Firm-style simulations']].map(function (g) {
      return '<div class="scroll"><table class="tbl ladder"><tr><th>' + g[1] + '</th>' + P.RANKS.slice(1).map(function (r) { return '<th>' + r.name + '</th>'; }).join('') + '</tr>' + by(g[0]).map(function (p) {
        var L = {}; P.getLadder(p.id).forEach(function (x) { L[x.id] = x.min; });
        return '<tr><td>' + esc(p.name) + '</td>' + P.RANKS.slice(1).map(function (r) { return '<td>' + (L[r.id] != null ? L[r.id] : '–') + '</td>'; }).join('') + '</tr>';
      }).join('') + '</table></div>';
    }).join('');
    html += '<p class="sub">A dash means the test has too few questions to separate that rank. In your own presets, the other ranks are set in proportion to your target and are not percentiles.</p>' +
      '<p class="tip">These scores are estimates based on published studies. No study tested these exact levels. Levels 1 and 2 are the closest; Levels 3 to 5 and the firm tests are rough. The firm-test ranks compare you with students in general, not with other applicants. To see where you stand on a test that was measured, take the <button class="link" data-start="m4s">full evaluation</button>.</p></div>';
    $('#view-levels').innerHTML = html;
  }

  function topicsOpen() { try { return localStorage.getItem('quickmath.topics') === 'all'; } catch (e) { return false; } }
  function renderHome() {
    var levels = QM.PRESETS.filter(function (p) { return p.group === 'levels'; });
    var firms = QM.PRESETS.filter(function (p) { return p.group === 'firms'; });
    var topics = QM.PRESETS.filter(function (p) { return p.group === 'topics'; });
    var due = dueMistakes().length;
    var streak = P ? P.getStreak() : null;
    var html = '';
    if (streak) {
      html += '<div class="streak">' +
        '<span><b>' + streak.current + '</b> day streak</span>' +
        '<span>Today: <b>' + streak.runsToday + '</b> / ' + streak.dailyGoal + ' sessions</span>' +
        (due ? '<button class="link" data-start="review">Review ' + due + ' past mistake' + (due > 1 ? 's' : '') + '</button>' : '') +
        '</div>';
    } else if (due) {
      html += '<div class="streak"><button class="link" data-start="review">Review ' + due + ' past mistakes</button></div>';
    }
    html += todayBlock(levels);
    html += '<div class="home-cols"><section><h2>Practice levels</h2><p class="sub">Short daily runs. The target is the Gold score: move up when your rank is Gold. <button class="link" data-view="levels">What do levels and ranks mean?</button></p><div class="plist">' + levels.map(presetCard).join('') + '</div></section>';
    html += '<section><h2>Firm-style simulations</h2><p class="sub">Exact clocks and scoring of reported online tests. Formats are candidate-reported and can change.</p><div class="plist">' + firms.map(presetCard).join('') + '</div></section></div>';
    var o = topicOrder(topics), open = topicsOpen(), shownT = open ? o.list : o.list.slice(0, 6);
    function tcard(p) { var c = presetCard(p); return o.weak.indexOf(p.id) >= 0 ? c.replace('<span class="p-name">' + esc(p.name) + '</span>', '<span class="p-name">' + esc(p.name) + ' <span class="weak">weak</span></span>') : c; }
    var mr = mixedReviewPreset(topics);
    html += '<section><h2>Topic levels</h2><p class="sub">One area at a time, weakest first. Targets are estimates you can edit in Progress.</p>' +
      '<div class="plist compact"><button class="preset" data-start="mixrev"><span class="p-main"><span class="p-name">Mixed review</span><span class="p-desc">' + esc(mr.desc) + '</span></span><span class="p-rank"><span class="rank none">Practice</span></span><span class="p-num"></span><span class="p-num"></span></button></div>' +
      '<div class="plist compact home-cols">' +
      '<div>' + shownT.slice(0, Math.ceil(shownT.length / 2)).map(tcard).join('') + '</div>' +
      '<div>' + shownT.slice(Math.ceil(shownT.length / 2)).map(tcard).join('') + '</div></div>' +
      '<p class="sub"><button class="link" id="topics-toggle">' + (open ? 'Show fewer topics' : 'Show all ' + topics.length + ' topics') + '</button></p></section>';
    html += evalSection();
    html += '<h2>My presets</h2>';
    if (T.customPresets.length) {
      html += '<div class="plist">' + T.customPresets.map(function (p) {
        return presetCard(p).replace('</button>', '') + '<span class="del" data-del="' + esc(p.id) + '" title="Delete preset">✕</span></button>';
      }).join('') + '</div>';
    } else {
      html += '<p class="sub">Build your own drill in <button class="link" data-view="custom">Custom</button> and save it here.</p>';
    }
    $('#view-home').innerHTML = html;
  }
  document.addEventListener('change', function (e) {
    if (e.target.id !== 'today-level') return;
    T.todayLevel = e.target.value || null; saveT(); renderHome();
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('#topics-toggle')) return;
    try { localStorage.setItem('quickmath.topics', topicsOpen() ? 'few' : 'all'); } catch (err) { /* ignore */ }
    var y = window.scrollY; renderHome(); window.scrollTo(0, y);
  });

  // ---------- custom builder ----------
  function customDefaults() {
    return T.custom || QM.mergeSettings({ ops: { add: 1, sub: 1, mul: 1, div: 1 }, review: true });
  }
  function renderCustom() {
    var s = customDefaults();
    var opsHtml = Object.keys(QM.OPS).map(function (k) {
      return '<label class="chk"><input type="checkbox" name="op" value="' + k + '"' + (s.ops[k] > 0 ? ' checked' : '') + '> ' + esc(QM.OPS[k]) + '</label>';
    }).join('');
    var diffHtml = Object.keys(QM.DIFFICULTY).map(function (k) {
      return '<button type="button" class="chip" data-diff="' + k + '">' + k + ' · ' + QM.DIFFICULTY[k].label + '</button>';
    }).join('');
    function num(name, label, min, max) {
      return '<label>' + label + '<input type="number" name="' + name + '" value="' + esc(s[name]) + '" min="' + min + '"' + (max ? ' max="' + max + '"' : '') + '></label>';
    }
    function tog(name, label) {
      return '<label class="chk"><input type="checkbox" name="' + name + '"' + (s[name] ? ' checked' : '') + '> ' + label + '</label>';
    }
    $('#view-custom').innerHTML =
      '<h2>Custom drill</h2><form id="custom-form" class="form">' +
      '<fieldset><legend>Difficulty</legend><div class="chips">' + diffHtml + '</div><p class="sub">Fills the number ranges below; you can still edit them.</p>' +
      '<div class="row">' + num('addMin', 'Add/subtract from', 0) + num('addMax', 'to', 1) + '</div>' +
      '<div class="row">' + num('mulAMin', 'Multiply: first factor from', 1) + num('mulAMax', 'to', 1) + '</div>' +
      '<div class="row">' + num('mulBMin', 'Second factor from', 1) + num('mulBMax', 'to', 1) + '</div>' +
      '<div class="row"><label>Carries and borrows (+, −, ×)<select name="carries">' + CARRY_OPTS.map(function (o) { return '<option value="' + o[0] + '"' + (carryKey(s) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div>' +
      '<p class="sub">Carries are what make sums slow and error-prone. Raise them before adding digits.</p>' +
      '<p class="sub">Division uses the multiplication ranges in reverse. Decimals, fractions, percentages, missing operands and sequences use their own built-in ranges.</p></fieldset>' +
      '<fieldset><legend>Question types</legend><div class="ops">' + opsHtml + '</div>' +
      '<div class="row"><label>Sequence difficulty<select name="seqLevel">' + [1, 2, 3, 5, 0, 4].map(function (k) {
        return '<option value="' + k + '"' + (+(s.seqLevel != null ? s.seqLevel : 2) === k ? ' selected' : '') + '>' + esc(QM.SEQ_LEVELS[k]) + '</option>';
      }).join('') + '</select></label>' +
      '<label>Sequence type<select name="seqKind">' + [0, 1, 2].map(function (k) {
        return '<option value="' + k + '"' + (+(s.seqKind != null ? s.seqKind : 1) === k ? ' selected' : '') + '>' + esc(QM.SEQ_KINDS[k]) + '</option>';
      }).join('') + '</select></label></div>' +
      '<p class="sub">Easy: arithmetic, geometric, squares, Fibonacci, halving into fractions. Medium adds primes, growing multipliers, three-step cycles, fraction patterns, digit sums, 2ⁿ. Hard is mostly the tough ones: growing or prime differences, factorials, recurrences, numbers glued together, fractions with two rules, ÷ then + cycles. Expert uses only those. Letters: alphabet steps, positions (A=1), pairs, and initials of days, months, planets or numbers. Type letter answers as letters.</p></fieldset>' +
      '<fieldset><legend>Clock</legend>' +
      '<label class="chk"><input type="radio" name="mode" value="time"' + (s.mode === 'time' ? ' checked' : '') + '> As many as possible in the time</label>' +
      '<label class="chk"><input type="radio" name="mode" value="count"' + (s.mode === 'count' ? ' checked' : '') + '> Fixed number of questions</label>' +
      '<div class="row">' + num('seconds', 'Time limit (seconds)', 10) + num('count', 'Questions (fixed mode)', 1, 500) + '</div></fieldset>' +
      '<fieldset><legend>Answers and scoring</legend>' +
      '<label class="chk"><input type="radio" name="answer" value="typed"' + (s.answer === 'typed' ? ' checked' : '') + '> Typed</label>' +
      '<label class="chk"><input type="radio" name="answer" value="mc"' + (s.answer === 'mc' ? ' checked' : '') + '> Multiple choice</label>' +
      '<div class="row">' + num('choices', 'Options (multiple choice)', 2, 6) + '</div>' +
      tog('penalty', 'Penalty: −1 for a wrong answer') +
      tog('allowSkip', 'Allow skipping (Tab)') +
      tog('autoAdvance', 'Typed: move on as soon as the answer is right (no Enter)') +
      tog('feedback', 'Show right / wrong after each answer') +
      tog('review', 'Mix in past mistakes that are due') +
      '</fieldset>' +
      '<div class="actions"><button type="submit" class="primary">Start</button></div>' +
      '<fieldset><legend>Save as a preset</legend><div class="row">' +
      '<label>Name<input name="pname" placeholder="e.g. Decimal sprint"></label>' +
      '<label>Target score (optional)<input type="number" name="pbar" min="1"></label></div>' +
      '<button type="button" id="save-preset">Save preset</button></fieldset>' +
      '</form>';
  }
  function readCustom() {
    var f = $('#custom-form'), s = QM.mergeSettings({}), ops = {};
    $$('input[name=op]', f).forEach(function (i) { if (i.checked) ops[i.value] = 1; });
    s.ops = ops;
    var co = CARRY_OPTS.filter(function (o) { return o[0] === f.elements.carries.value; })[0] || CARRY_OPTS[0];
    s.carryMin = co[2]; s.carryMax = co[3];
    ['addMin', 'addMax', 'mulAMin', 'mulAMax', 'mulBMin', 'mulBMax', 'seconds', 'count', 'choices'].forEach(function (n) {
      var v = parseInt(f.elements[n].value, 10); if (!isNaN(v)) s[n] = v;
    });
    if (s.addMin > s.addMax) { var t = s.addMin; s.addMin = s.addMax; s.addMax = t; }
    if (s.mulAMin > s.mulAMax) { t = s.mulAMin; s.mulAMin = s.mulAMax; s.mulAMax = t; }
    if (s.mulBMin > s.mulBMax) { t = s.mulBMin; s.mulBMin = s.mulBMax; s.mulBMax = t; }
    s.mulAMin = Math.max(1, s.mulAMin); s.seconds = Math.max(10, s.seconds); s.count = Math.max(1, s.count);
    s.choices = Math.min(6, Math.max(2, s.choices));
    s.mode = f.elements.mode.value; s.answer = f.elements.answer.value;
    s.seqLevel = parseInt(f.elements.seqLevel.value, 10) || 0;
    s.seqKind = parseInt(f.elements.seqKind.value, 10) || 0;
    ['penalty', 'allowSkip', 'autoAdvance', 'feedback', 'review'].forEach(function (n) { s[n] = f.elements[n].checked; });
    return s;
  }

  // ---------- ready screen ----------
  var pending = null, resultsAt = 0;
  function openReady(p) {
    pending = p;
    var s = p.settings, best = (p.id === 'review' || p.unranked) ? null : bestOf(p.id);
    var r = P && p.id !== 'review' && !p.unranked ? P.getRank(p.id) : null;
    var html = '<div class="ready"><h2>' + esc(p.pages && p.pages.length === 1 ? 'Evaluation: ' + p.name.toLowerCase() : p.name) + '</h2><p>' + esc(p.desc || describe(s)) + '</p>';
    if (p.id !== 'review' && !p.unranked) {
      html += '<div class="stats">' +
        '<div><span>Target</span><b>' + esc(barFor(p)) + '</b></div>' +
        '<div><span>Your best</span><b>' + (best != null ? best : '–') + '</b></div>' +
        '<div><span>Rank</span><b>' + (r ? esc(r.name) + (r.next ? '</b><small>' + esc(r.next.name) + ' at ' + r.nextScore + '</small>' : '</b>') : 'Unranked</b>') + '</div>' +
        '</div>';
    }
    if (p.pages) html += '<p class="tip">Answer as many as you can. You cannot skip, you will not see what is right or wrong until the end, and wrong answers do not cost points.</p>';
    if (p.exam) html += '<p class="tip">' + esc(QM.EXAM_TIP) + '</p>';
    html += '<p class="keys">' + (s.answer === 'mc' ? 'Answer with keys 1–' + s.choices + ' or click.' : (s.autoAdvance ? 'Type the answer; a right answer moves on by itself. Enter submits.' : 'Type the answer and press Enter.')) +
      (s.allowSkip ? ' Tab skips.' : '') + ' Esc quits.' + (hasFrac(s) && s.answer !== 'mc' ? ' Type fractions as 5/12.' : '') + '</p>';
    if (touch && s.answer !== 'mc') html += '<p class="kp-pref">Keyboard: <button class="link" id="kp-toggle">' + (kpPref() === 'app' ? 'app keypad' : 'phone keyboard') + '</button> <small>(tap to switch)</small></p>';
    html += '<div class="actions"><button class="primary" id="go">Start (Enter)</button><button id="back">Back</button></div></div>';
    $('#view-ready').innerHTML = html;
    show('ready');
    $('#go').focus();
  }
  function hasFrac(s) { return s.ops.frac > 0; }

  // ---------- session engine ----------
  var run = null;
  function startRun(p) {
    var s = p.settings;
    var gen = p.queue ? queueGen(p.queue) : p.gen ? p.gen : QM.makeGenerator(s);
    run = {
      p: p, s: s, gen: gen, reviewPool: s.review && !p.queue ? dueMistakes(p.id).slice(0, 15) : [],
      n: 0, correct: 0, wrong: 0, skipped: 0, log: [], q: null, qStart: 0,
      best: (p.id === 'review' || p.unranked) ? null : bestOf(p.id), total: s.seconds * 1000, usedBefore: 0
    };
    if (p.pages) { run.page = -1; run.pageLog = []; }
    var items = (p.queue || []).concat(run.reviewPool.map(function (m) { return m.q; }));
    run.kpSlash = !!p.slash || s.ops.frac > 0 || s.ops.seq > 0 || items.some(function (q) { return q.kind === 'frac' || q.cat === 'seq'; });
    $('#view-run').classList.toggle('learn', !!s.learn);
    $('#q-card').classList.remove('ok', 'bad');
    show('run');
    $('#run-name').textContent = p.name;
    run.start = performance.now();
    run.startedAt = Date.now();
    if (p.pages) startPage(); else next();
    tick();
    run.timer = setInterval(tick, 200);
  }
  function queueGen(list) {
    var i = 0;
    return function () { var q = list[i++]; if (q) q.review = true; return q || null; };
  }
  // Evaluation: each page has its own 50 questions and its own clock, with a break in between
  function startPage() {
    run.page++; run.onBreak = false; run.waiting = false;
    var k = run.p.pages[run.page], list = QM.EVAL.page50(k), i = 0;
    run.pageN = run.n; run.pageLog.push({ correct: 0, wrong: 0 });
    run.gen = function () { return list[i++] || null; };
    $('#run-name').textContent = 'Evaluation: ' + QM.EVAL.PAGE_NAMES[k].toLowerCase();
    run.start = performance.now();
    next(); tick();
  }
  function pageBreak() {
    run.usedBefore += Math.min(run.total, performance.now() - run.start);
    run.onBreak = run.waiting = true;
    showKeypad(false);
    var k = run.p.pages[run.page + 1];
    $('#q-text').textContent = 'Page ' + (run.page + 1) + ' of ' + run.p.pages.length + ' done';
    $('#answer-area').innerHTML = '<div class="explain pbreak"><p>Take a short break. The clock is stopped.</p><p>Next: <b>' + QM.EVAL.PAGE_NAMES[k].toLowerCase() + '</b>, 50 questions in two minutes.</p>' +
      '<button class="primary" id="learn-next">Start page ' + (run.page + 2) + ' (Enter)</button></div>';
    run.breakAt = Date.now();
    $('#learn-next').focus({ preventScroll: true });
  }
  function next() {
    if (run.p.pages && run.n - run.pageN >= QM.EVAL.PER_PAGE) return finish();
    if (run.s.mode === 'count' && run.n >= run.s.count) return finish();
    var q = null;
    if (run.reviewPool.length && run.n % 4 === 3) { q = run.reviewPool.shift().q; q = Object.assign({}, q, { review: true }); }
    if (!q) q = run.gen();
    if (!q) return finish();
    run.q = q; run.n++;
    if (run.s.answer === 'mc' && !q.options) q.options = QM.mcOptions(q, run.s.choices);
    renderQuestion();
    run.qStart = performance.now();
  }
  function renderQuestion() {
    var q = run.q, s = run.s;
    $('#q-text').textContent = q.prompt + (q.cat === 'seq' || q.noEq || /[=?]/.test(q.prompt) ? '' : ' =');
    $('#q-review').hidden = !q.review;
    var hint = s.learn ? (q.ask || (q.tag && q.cat !== 'seq' ? q.tag : '')) : '';
    $('#q-hint').textContent = hint; $('#q-hint').hidden = !hint;
    var area = $('#answer-area');
    if (isMC(q)) {
      area.innerHTML = '<div class="options">' + q.options.map(function (o, i) {
        return '<button class="opt" data-opt="' + i + '"><kbd>' + (i + 1) + '</kbd> ' + esc(o) + '</button>';
      }).join('') + '</div>';
    } else {
      // On touch screens the app's own keypad replaces the phone keyboard (letter answers excepted).
      // Otherwise: iPhone number pads have no '/' or '−', so fractions and sequences get the text keyboard.
      var kp = kpActive(q);
      var mode = kp ? 'none' : (q.kind === 'text' || q.kind === 'frac' || hasFrac(s) || s.ops.seq > 0) ? 'text' : 'decimal';
      area.innerHTML = '<form id="ans-form" class="ans-form' + (kp ? ' kp' : '') + '" autocomplete="off">' +
        '<input id="ans" class="ans" data-qn="' + run.n + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" inputmode="' + mode + '"' + (kp ? ' readonly tabindex="-1"' : '') + '>' +
        '<button type="submit" id="ans-go" class="primary">Enter ↵</button></form>' +
        (s.allowSkip ? '<button id="skip" class="ghost">Skip' + (kp ? '' : ' (Tab)') + '</button>' : '');
      if (!kp) $('#ans').focus();
    }
    showKeypad(!isMC(q) && kpActive(q));
    updateHud();
  }
  function answer(given, ok, skipped) {
    var q = run.q, ms = Math.round(performance.now() - run.qStart);
    if (skipped) run.skipped++;
    else if (ok) run.correct++;
    else run.wrong++;
    if (run.pageLog) run.pageLog[run.page][ok ? 'correct' : 'wrong']++;
    run.log.push({ prompt: q.prompt, answer: q.answer, given: skipped ? '' : given, ms: ms, ok: !!ok, skipped: !!skipped, tag: q.tag, review: !!q.review, _q: q });
    if (q.review) reviewResult(q, ok, ms);
    else if (!ok && !run.s.learn) addMistake(q, run.p.id);
    if (run.s.feedback && !skipped) flash(ok);
    if (run.s.learn) return explain(q, given, ok);
    next();
  }
  function isMC(q) { return !!run && (run.s.answer === 'mc' || !!(q && q.mc)); }
  // Learn mode: after each answer, show the trick applied to these numbers; Enter goes on.
  function explain(q, given, ok) {
    run.waiting = true;
    showKeypad(false);
    var steps = (q.steps || []).slice();
    if (q.cat === 'seq') {
      steps = ['Pattern: ' + String(q.tag || '').replace(/^Sequence: /, '')];
      var t = (q.terms || []).concat([q.value]);
      if (t.every(function (x) { return typeof x === 'number'; })) {
        steps.push('Differences: ' + t.slice(1).map(function (x, i) { var d = Math.round((x - t[i]) * 1e6) / 1e6; return (d >= 0 ? '+' : '−') + Math.abs(d); }).join(', '));
      }
    }
    $('#answer-area').innerHTML = '<div class="explain">' +
      '<div class="verdict ' + (ok ? 'ok' : 'bad') + '">' + (ok ? 'Right' : 'Not quite' + (given !== '' ? ': you said ' + esc(given) : '')) + ' · answer <b>' + esc(q.answer) + '</b></div>' +
      (steps.length ? '<ol class="steps">' + steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' : '') +
      '<button class="primary" id="learn-next">' + (run.s.mode === 'count' && run.n >= run.s.count ? 'See results' : 'Next') + ' (Enter)</button></div>';
    $('#learn-next').focus({ preventScroll: true });
    updateHud();
  }
  function learnNext() {
    // a last Enter typed as the clock ran out must not skip the break
    if (run && run.onBreak) { if (Date.now() - run.breakAt > 800) startPage(); return; }
    if (run && run.waiting) { run.waiting = false; next(); }
  }
  function flash(ok) {
    var el = $('#q-card');
    el.classList.remove('ok', 'bad'); void el.offsetWidth; el.classList.add(ok ? 'ok' : 'bad');
    clearTimeout(flash.t); flash.t = setTimeout(function () { el.classList.remove('ok', 'bad'); }, 650);
  }
  function score() { return run.s.penalty ? run.correct - run.wrong : run.correct; }
  function tick() {
    if (!run || run.onBreak) return;
    var elapsed = performance.now() - run.start, left = run.total - elapsed;
    $('#run-time').textContent = mmss(left);
    $('#run-time').classList.toggle('low', left < 10000);
    $('#run-bar').style.width = Math.min(100, (elapsed / run.total) * 100) + '%';
    if (run.best != null && run.best > 0) {
      var diff = score() - Math.floor(run.best * Math.min(1, elapsed / run.total));
      var el = $('#run-pace');
      el.textContent = (diff >= 0 ? '+' : '') + diff + ' vs best pace';
      el.className = diff >= 0 ? 'good' : 'behind';
    } else $('#run-pace').textContent = '';
    if (left <= 0) finish();
  }
  function updateHud() {
    // no score while an evaluation runs: right or wrong is shown at the end
    $('#run-score').parentNode.hidden = !!run.p.pages;
    if (run.p.pages) { $('#run-count').textContent = 'Q ' + (run.n - run.pageN) + ' / ' + QM.EVAL.PER_PAGE + (run.p.pages.length > 1 ? ' · page ' + (run.page + 1) + ' of ' + run.p.pages.length : ''); return; }
    $('#run-score').textContent = score();
    $('#run-count').textContent = run.s.mode === 'count' ? 'Q ' + run.n + ' / ' + run.s.count : 'Q ' + run.n;
  }
  function quit() {
    if (!run) return;
    clearInterval(run.timer); run = null; saveT();
    goBack();
  }
  function finish() {
    if (!run || run.done || run.onBreak) return;
    if (run.p.pages && run.page < run.p.pages.length - 1) return pageBreak();
    run.done = true;
    clearInterval(run.timer);
    var r = run, p = r.p, used = r.usedBefore + Math.min(r.total, performance.now() - r.start);
    var unanswered = r.s.mode === 'count' ? r.s.count - (r.correct + r.wrong + r.skipped) : 0;
    // the question on screen when time ran out does not count
    if (r.s.mode === 'time') r.n = r.correct + r.wrong + r.skipped;
    trickProgress(r);
    r.slowAdded = p.pages ? 0 : addSlow(r);
    saveT();
    if (r.s.learn) { renderLearnResults(r); run = null; return; }
    var result = null, ev = p.pages ? evalResult(r) : null;
    if (P && (r.correct + r.wrong) > 0) {
      result = P.recordSession({
        presetId: p.id, label: p.pages && p.pages.length === 1 ? 'Evaluation: ' + p.name.toLowerCase() : p.name, durationSec: r.s.seconds * (p.pages ? p.pages.length : 1), correct: r.correct, wrong: r.wrong,
        scoring: scoringOf(r.s), bar: (p.id === 'review' || p.unranked) ? undefined : barFor(p), unranked: p.id === 'review' || !!p.unranked,
        startedAt: r.startedAt,
        questions: r.log.filter(function (x) { return !x.skipped; }).map(function (x) {
          return { prompt: x.prompt, answer: x.answer, given: x.given, ms: x.ms, ok: x.ok, tag: x.tag };
        }),
        meta: ev ? { skipped: 0, unanswered: unanswered, evaluation: ev } : { skipped: r.skipped, unanswered: unanswered }
      });
    }
    if (ev) renderEvalResults(r, result, ev, used); else renderResults(r, result, unanswered, used);
    run = null;
  }

  function renderResults(r, result, unanswered, used) {
    var answered = r.correct + r.wrong, acc = answered ? r.correct / answered : 0;
    var okTimes = r.log.filter(function (x) { return x.ok; }).map(function (x) { return x.ms; });
    var avg = okTimes.length ? okTimes.reduce(function (a, b) { return a + b; }, 0) / okTimes.length / 1000 : 0;
    var sc = r.s.penalty ? r.correct - r.wrong : r.correct;
    var html = '<div class="results"><h2>' + esc(r.p.name) + '</h2>' +
      '<div class="big-score"><b>' + sc + '</b><span>' + (r.s.penalty ? 'net score' : 'score') + '</span></div>' +
      '<div class="stats">' +
      '<div><span>Correct</span><b>' + r.correct + '</b></div>' +
      '<div><span>Wrong</span><b>' + r.wrong + '</b></div>' +
      (r.skipped || unanswered ? '<div><span>Skipped / unanswered</span><b>' + r.skipped + ' / ' + unanswered + '</b></div>' : '') +
      '<div><span>Accuracy</span><b>' + pct(acc) + '</b></div>' +
      '<div><span>Avg time (right)</span><b>' + avg.toFixed(1) + ' s</b></div>' +
      '<div><span>Time used</span><b>' + mmss(used) + '</b></div>' +
      '</div>';
    html += '<div id="progress-result"></div>';
    // accuracy gate advice
    if (answered >= 10) {
      if (acc < 0.9) html += '<p class="tip">Accuracy below 90%. Slow down a little: in timed tests a wrong answer usually costs more than the seconds you save.</p>';
      else if (P && result && result.rank && !result.rank.provisional && result.rank.goldOrMore && r.p.group === 'levels') {
        html += '<p class="tip">' + (r.p.id === 'lvl5' ? 'You hold ' + result.rank.name + ' on the hardest level: the firm tests are next. Master is the long-term goal.' : 'You hold ' + result.rank.name + ' on this level: time to try the next one.') + '</p>';
      }
    }
    var wrong = r.log.filter(function (x) { return !x.ok && !x.skipped; });
    var sq = result && result.session && result.session.questions, sid = result && result.session && result.session.id;
    var slow = r.log.filter(function (x) { return x.ok; }).sort(function (a, b) { return b.ms - a.ms; }).slice(0, 5);
    if (wrong.length) {
      var labels = !!(sq && P.renderErrorSelect);
      html += '<h3>Mistakes</h3><p class="sub">These come back in later sessions until you get them right three times.' + (labels ? ' The error type is a guess: change it if it is wrong.' : '') + '</p><table class="tbl" id="res-mistakes"><tr><th>Question</th><th>You</th><th>Answer</th><th>Time</th>' + (labels ? '<th>Error</th>' : '') + '</tr>' +
        wrong.map(function (x) {
          var i = labels ? sq.findIndex(function (y) { return y.prompt === x.prompt && y.ms === x.ms && !y.ok; }) : -1;
          return '<tr><td>' + esc(x.prompt) + '</td><td class="bad">' + esc(x.given) + '</td><td>' + esc(x.answer) + '</td><td>' + (x.ms / 1000).toFixed(1) + ' s</td>' +
            (labels ? '<td>' + (i >= 0 ? P.renderErrorSelect(sid, i, sq[i].err) : '') + '</td>' : '') + '</tr>';
        }).join('') + '</table><div id="res-errfix">' + errFix(result.session.errs) + '</div>';
    }
    if (slow.length) {
      html += '<h3>Slowest right answers</h3>' + (r.slowAdded ? '<p class="sub">The ' + (r.slowAdded === 1 ? 'slowest one comes' : r.slowAdded + ' slowest come') + ' back in later runs of this test until you answer ' + (r.slowAdded === 1 ? 'it' : 'them') + ' quickly.</p>' : '') + '<table class="tbl"><tr><th>Question</th><th>Answer</th><th>Time</th><th>Type</th></tr>' +
        slow.map(function (x) { return '<tr><td>' + esc(x.prompt) + '</td><td>' + esc(x.answer) + '</td><td>' + (x.ms / 1000).toFixed(1) + ' s</td><td>' + esc(x.tag) + '</td></tr>'; }).join('') + '</table>';
    }
    html += '<div class="actions"><button class="primary" id="again">Again (Enter)</button>' + (lastPage !== 'home' ? '<button id="back">Back to ' + PAGES[lastPage] + '</button>' : '') + '<button data-view="home">Home</button><button data-view="progress">Progress</button><button data-view="tricks">Tricks</button></div></div>';
    $('#view-results').innerHTML = html;
    pending = r.p;
    resultsAt = Date.now();
    show('results');
    if (P && result) P.renderResult($('#progress-result'), result);
    else if (!answered) $('#progress-result').innerHTML = '<p class="sub">No answers given, so this run was not saved.</p>';
    $('#again').focus({ preventScroll: true });
  }

  // ---------- error labels ----------
  var ERR_FIX_LINK = { fact: ['tricks', 'Fact base'], carry: ['tricks', 'Addition tricks'], method: ['tricks', 'Which way?'], misread: null };
  function errFix(c) {
    if (!P || !P.ERR_KINDS || !c) return '';
    var ks = P.ERR_KINDS.filter(function (k) { return c[k[0]]; }).sort(function (a, b) { return c[b[0]] - c[a[0]]; });
    if (!ks.length) return '';
    return '<dl class="errfix">' + ks.map(function (k) {
      return '<dt>' + k[1] + ' <span class="sub">' + c[k[0]] + '</span></dt><dd>' + esc(P.ERR_FIX[k[0]]) + '</dd>';
    }).join('') + '</dl>';
  }
  function errorSummary() {
    if (!P || !P.errorSummary) return '';
    var e = P.errorSummary(30);
    if (!e.total) return '<h3>Error types</h3><p class="sub">No labelled mistakes in the last 30 days. After a run, each mistake gets a type (fact, carry, place value, method or misread) that you can change.</p>';
    var ks = P.ERR_KINDS.filter(function (k) { return e.counts[k[0]]; }).sort(function (a, b) { return e.counts[b[0]] - e.counts[a[0]]; });
    return '<h3>Error types</h3><p class="sub">Last 30 days, ' + e.total + ' mistake' + (e.total === 1 ? '' : 's') + ' in ' + e.runs + ' run' + (e.runs === 1 ? '' : 's') + '. Fix the biggest group first.</p>' +
      '<table class="tbl errsum">' + ks.map(function (k) {
        var n = e.counts[k[0]], pc = Math.round(n / e.total * 100);
        return '<tr><td>' + k[1] + '</td><td class="num">' + n + '</td><td class="num">' + pc + '%</td><td>' + esc(P.ERR_FIX[k[0]]) + '</td></tr>';
      }).join('') + '</table>';
  }

  // ---------- progress view ----------
  function historyGroup(id) {
    var p = findPreset(id), g = p && p.group;
    if (g === 'levels') return 'Levels';
    if (g === 'firms') return 'Firm tests';
    if (g === 'eval') return 'Evaluation';
    if (g === 'topics' || id === 'tp-addsub') return 'Topics';
    if (g === 'mine' || /^c_/.test(id)) return 'My presets';
    return 'Drills and review';
  }
  function renderProgress() {
    var el = $('#view-progress');
    var due = T.mistakes.length;
    el.innerHTML = '<h2>Progress</h2><p class="sub"><button class="link" data-view="levels">What do levels and ranks mean?</button></p><div id="dash"></div>' +
      '<h3>Mistake replay</h3><p class="sub">' + due + ' question' + (due === 1 ? '' : 's') + ' waiting' + (T.mistakes.filter(function (m) { return m.slow; }).length ? ' (' + T.mistakes.filter(function (m) { return m.slow; }).length + ' were right but slow)' : '') + ', ' + dueMistakes().length + ' due now.' +
      (dueMistakes().length ? ' <button class="link" data-start="review">Review all</button>' : '') + '</p>' +
      (dueMistakes().length ? '<p class="sub">By level: ' + mistakeGroups().map(function (g) { return '<button class="link" data-start="review:' + esc(g.src) + '">' + esc(g.name) + ' ' + g.n + '</button>'; }).join(' · ') + '</p>' : '') +
      errorSummary();
    if (P) P.renderDashboard($('#dash'), { onImport: function () { T = loadT(); renderProgress(); }, groupOf: historyGroup,
      onChange: function () { var y = window.scrollY; renderProgress(); window.scrollTo(0, y); } });
    else $('#dash').innerHTML = '<p class="sub">progress/progress.js is missing, so ranks and history are off.</p>';
  }

  // ---------- events ----------
  // focused 2-minute drills launched from the Tricks page (practice only, not ranked)
  var DRILLS = {
    add: { name: 'Drill: 3-digit addition', s: { ops: { add: 1 }, addMin: 100, addMax: 999 } },
    sub: { name: 'Drill: 3-digit subtraction', s: { ops: { sub: 1 }, addMin: 100, addMax: 999 } },
    mul2: { name: 'Drill: 2-digit multiplication', s: { ops: { mul: 1 }, mulAMin: 11, mulAMax: 99, mulBMin: 11, mulBMax: 99 } },
    div: { name: 'Drill: division', s: { ops: { div: 1 }, mulAMin: 3, mulAMax: 25, mulBMin: 11, mulBMax: 99 } },
    dec: { name: 'Drill: decimals', s: { ops: { dec: 1 } } },
    frac: { name: 'Drill: fractions', s: { ops: { frac: 1 } } },
    pct: { name: 'Drill: percentages', s: { ops: { pct: 1 } } },
    mc: { name: 'Drill: multiple choice with penalty', s: { ops: { add: 2, sub: 2, mul: 2, div: 1, dec: 2, frac: 1, miss: 2 }, addMin: 10, addMax: 999, mulAMin: 2, mulAMax: 20, mulBMin: 10, mulBMax: 99, answer: 'mc', penalty: true } },
    seq: { name: 'Drill: number sequences', s: { ops: { seq: 1 }, seconds: 300, seqLevel: 0 } },
    seqhard: { name: 'Drill: hard sequences', s: { ops: { seq: 1 }, seconds: 300, seqLevel: 3 } },
    seqlet: { name: 'Drill: letter sequences', s: { ops: { seq: 1 }, seconds: 300, seqLevel: 0, seqKind: 2 } },
    mixed: { name: 'Drill: everything mixed', s: { ops: { add: 1, sub: 1, mul: 1, div: 1, dec: 1, frac: 1, pct: 1, miss: 1 }, addMin: 10, addMax: 999, mulAMin: 2, mulAMax: 20, mulBMin: 10, mulBMax: 99, seconds: 180 } }
  };
  function startDrill(k) {
    var d = DRILLS[k]; if (!d) return;
    var s = QM.mergeSettings(d.s); if (!d.s.seconds) s.seconds = 120; s.review = true;
    openReady({ id: 'drill-' + k, name: d.name, unranked: true, settings: s,
      desc: describe(s) + ' Practice only: not counted for ranks.' });
  }

  // ---------- Tricks: learn untimed, choose the method, then speed ----------
  var DRILL_SEC = { add: 'add', sub: 'sub', mul2: 'mul', div: 'div', dec: 'dec', frac: 'frac', pct: 'pct', mc: 'check', seq: 'seq', seqhard: 'seq', seqlet: 'seq', mixed: 'mixed' };
  var LEARN_N = 8, LEARNED_AT = 6;
  function tk() { T.tricks = T.tricks || {}; ['learn', 'compare', 'speed', 'facts'].forEach(function (k) { T.tricks[k] = T.tricks[k] || {}; }); return T.tricks; }
  function learnSettings() { return QM.mergeSettings({ ops: {}, mode: 'count', count: LEARN_N, seconds: 3600, feedback: true, learn: true }); }
  function startLearn(id) {
    if (id === 'seq') {
      var g = QM.makeGenerator(QM.mergeSettings({ ops: { seq: 1 }, seqLevel: 0, seqKind: 1 }));
      return openReady({ id: 'learn-seq', name: 'Learn: number sequences', unranked: true, learn: true, sec: 'seq', slash: true, gen: g, settings: learnSettings(),
        desc: LEARN_N + ' sequences, untimed. After each answer you see the pattern and the differences. Check the list on the Tricks page in order.' });
    }
    var info = QM.trickById(id); if (!info) return;
    openReady({ id: 'learn-' + id, name: 'Learn: ' + info.t.name, unranked: true, learn: true, trick: id, sec: info.sec.id, slash: info.sec.id === 'frac',
      gen: function () { return QM.trickQuestion(id); }, settings: learnSettings(),
      desc: info.t.when + ' Example: ' + info.t.ex + '. ' + LEARN_N + ' questions, untimed. After each answer you see the steps for those numbers.' });
  }
  function startCompare(secId) {
    var sec = QM.TRICK_SECTIONS.filter(function (x) { return x.id === secId; })[0]; if (!sec) return;
    openReady({ id: 'which-' + secId, name: 'Which way? ' + sec.title, unranked: true, learn: true, compareSec: secId,
      gen: function () { return QM.compareQuestion(secId); }, settings: learnSettings(),
      desc: 'Pick the fastest method for each problem (keys 1–4 or click). No need to solve it. ' + LEARN_N + ' questions, untimed, with the steps after each one.' });
  }
  function startFact(id) {
    var set = QM.FACT_SETS.filter(function (x) { return x.id === id; })[0]; if (!set) return;
    var s = QM.mergeSettings({ ops: {}, seconds: 90, feedback: true });
    openReady({ id: 'fact-' + id, name: 'Fact base: ' + set.name, unranked: true, factSet: id, slash: !!set.slash,
      gen: function () { return QM.factQuestion(id); }, settings: s,
      desc: 'Large shuffled set, forward and reverse (' + set.ex + '). 90 seconds, typed. Aim for under 1 second each. Practice only: not counted for ranks.' + (set.slash ? ' Type fractions as 3/8.' : '') });
  }
  function trickProgress(r) {
    var p = r.p, n = r.correct + r.wrong, d = tk(), now = Date.now(), acc = n ? r.correct / n : 0;
    if (!n) return;
    function upd(map, key, extra) { var o = map[key] || {}; o.best = Math.max(o.best || 0, r.correct); o.last = r.correct; o.acc = acc; o.n = n; o.runs = (o.runs || 0) + 1; o.at = now; if (extra) extra(o); map[key] = o; }
    if (p.trick) upd(d.learn, p.trick);
    else if (p.id === 'learn-seq') upd(d.learn, 'seq');
    if (p.compareSec) upd(d.compare, p.compareSec);
    if (p.factSet) upd(d.facts, p.factSet, function (o) { o.bestAcc = Math.max(o.bestAcc || 0, acc); });
    if (/^drill-/.test(p.id) && DRILL_SEC[p.id.slice(6)]) upd(d.speed, p.id.slice(6), function (o) { o.bestAcc = Math.max(o.bestAcc || 0, n >= 10 ? acc : 0); });
  }
  function renderLearnResults(r) {
    var p = r.p, n = r.correct + r.wrong, good = r.correct >= LEARNED_AT;
    var wrong = r.log.filter(function (x) { return !x.ok; });
    var sec = QM.TRICK_SECTIONS.filter(function (x) { return x.id === p.sec || x.id === p.compareSec; })[0];
    var html = '<div class="results"><h2>' + esc(p.name) + '</h2>' +
      '<div class="big-score"><b>' + r.correct + ' / ' + n + '</b><span>right</span></div>';
    if (p.compareSec) html += '<p class="tip">' + (good ? 'You pick the right method. Now use it under the clock: run the speed drill.' : 'Read the rule beside each trick, then go again. Picking the method that fits the numbers is what makes fast people fast.') + '</p>';
    else html += '<p class="tip">' + (good ? 'Learned. ' + (sec && sec.compare ? 'Next: Which way? for this section, then the speed drill.' : 'Next: the speed drill for this section.') : 'Under ' + LEARNED_AT + ' of ' + LEARN_N + '. Read the steps of the ones you missed, then go again.') + '</p>';
    if (wrong.length) {
      html += '<h3>Missed</h3><table class="tbl"><tr><th>Question</th><th>You</th><th>Answer</th></tr>' +
        wrong.map(function (x) { return '<tr><td>' + esc(x.prompt) + '</td><td class="bad">' + esc(x.given) + '</td><td>' + esc(x.answer) + '</td></tr>'; }).join('') + '</table>';
    }
    html += '<div class="actions"><button class="primary" id="again">Again (Enter)</button>' +
      (sec && sec.compare && !p.compareSec ? '<button data-compare="' + sec.id + '">Which way?</button>' : '') +
      (sec && sec.drill ? '<button data-drill="' + sec.drill + '">Speed drill</button>' : '') +
      (p.id === 'learn-seq' ? '<button data-drill="seq">Speed drill</button>' : '') +
      '<button data-view="tricks">Back to Tricks</button></div></div>';
    $('#view-results').innerHTML = html;
    pending = p; resultsAt = Date.now();
    show('results');
    $('#again').focus({ preventScroll: true });
  }

  function renderTricks() {
    var d = tk();
    function mark(rec) {
      if (!rec) return '<span class="tk-mark" title="Not tried yet">○</span>';
      if (rec.best >= LEARNED_AT) return '<span class="tk-mark done" title="Learned: best ' + rec.best + ' / ' + LEARN_N + '">✓</span>';
      return '<span class="tk-mark part" title="Best ' + rec.best + ' / ' + LEARN_N + '">' + rec.best + '/' + LEARN_N + '</span>';
    }
    function learnedIn(sec) { return sec.tricks.filter(function (t) { var x = d.learn[t.id]; return x && x.best >= LEARNED_AT; }).length; }
    function speedTxt(key) { var x = d.speed[key]; return x ? 'last ' + pct(x.acc) + ' · ' + x.last + ' right' : ''; }
    // contents
    var toc = '<a href="#tk-facts" data-tk="tk-facts">Fact base</a>' + QM.TRICK_SECTIONS.map(function (sec) {
      return '<a href="#tk-' + sec.id + '" data-tk="tk-' + sec.id + '">' + esc(sec.title) + ' <small>' + learnedIn(sec) + '/' + sec.tricks.length + '</small></a>';
    }).join('') + '<a href="#tk-seq" data-tk="tk-seq">Sequences</a><a href="#tk-errors" data-tk="tk-errors">Label your errors</a><a href="#tk-strat" data-tk="tk-strat">Test strategy</a>';
    $('#tk-toc').innerHTML = toc;
    // fact base
    $('#tk-fact-rows').innerHTML = QM.FACT_SETS.map(function (f) {
      var x = d.facts[f.id];
      return '<div class="tk-row"><span class="tk-main"><b>' + esc(f.name) + '</b><code>' + esc(f.ex) + '</code></span>' +
        '<span class="tk-stat">' + (x ? 'best ' + x.best + ' in 90 s · last ' + pct(x.acc) : '') + '</span>' +
        '<button class="tk-btn" data-fact="' + f.id + '">Drill 90 s</button></div>';
    }).join('');
    // sections
    $('#tk-secs').innerHTML = QM.TRICK_SECTIONS.map(function (sec) {
      var cmp = d.compare[sec.id];
      return '<article class="tk-sec" id="tk-' + sec.id + '"><header><h3>' + esc(sec.title) + '</h3><span class="tk-count">' + learnedIn(sec) + ' of ' + sec.tricks.length + ' learned</span></header>' +
        sec.tricks.map(function (t) {
          return '<div class="tk-row">' + mark(d.learn[t.id]) + '<span class="tk-main"><b>' + esc(t.name) + '</b><span class="tk-when">' + esc(t.when) + '</span><code>' + esc(t.ex) + '</code></span>' +
            '<button class="tk-btn" data-learn="' + t.id + '">Learn</button></div>';
        }).join('') +
        '<div class="tk-steps">' +
        (sec.compare ? '<button class="tk-btn" data-compare="' + sec.id + '">Which way?</button><span class="tk-stat">' + (cmp ? 'best ' + cmp.best + ' / ' + LEARN_N : 'pick the method that fits') + '</span>' : '') +
        '<button class="tk-btn strong" data-drill="' + sec.drill + '">Speed drill · 2 min</button><span class="tk-stat">' + speedTxt(sec.drill) + '</span></div>' +
        '</article>';
    }).join('');
    var sq = d.learn.seq;
    $('#tk-seq-steps').innerHTML = mark(sq) + '<button class="tk-btn" data-learn="seq">Learn (untimed, pattern shown)</button>' +
      '<button class="tk-btn strong" data-drill="seq">Speed · 5 min</button><button class="tk-btn" data-drill="seqhard">Hard</button><button class="tk-btn" data-drill="seqlet">Letters</button>' +
      '<span class="tk-stat">' + speedTxt('seq') + '</span>';
  }

  function startById(id) {
    if (id === 'review' || /^review:/.test(id)) {
      var src = id === 'review' ? null : id.slice(7);
      var items = (src === '' ? dueMistakes().filter(function (m) { return !m.src; }) : dueMistakes(src)).slice(0, 40).map(function (m) { return Object.assign({}, m.q); });
      if (!items.length) return;
      var sp = src && findPreset(src);
      openReady({ id: 'review', reviewId: id, name: 'Mistake review' + (sp ? ': ' + sp.name : ''), queue: items, slash: items.some(function (q) { return q.kind === 'frac'; }),
        desc: items.length + ' past mistakes that are due' + (sp ? ' from ' + sp.name : ', from every level') + '. Typed, untimed feel (10 minutes max).',
        settings: QM.mergeSettings({ ops: {}, mode: 'count', count: items.length, seconds: 600, autoAdvance: false, feedback: true }) });
      return;
    }
    if (id === 'mixrev') return openReady(mixedReviewPreset(QM.PRESETS.filter(function (x) { return x.group === 'topics'; })));
    var p = findPreset(id);
    if (p) openReady(p);
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-review-run],[data-drill],[data-learn],[data-compare],[data-fact],[data-tk],[data-del],[data-start],[data-view],[data-opt],[data-diff],#go,#back,#again,#skip,#quit,#save-preset,#learn-next');
    if (!t) return;
    if (t.id === 'learn-next') return learnNext();
    if (t.dataset.reviewRun) {
      T.reviewed = T.reviewed || {}; T.reviewed[t.dataset.reviewRun] = Date.now();
      var keys = Object.keys(T.reviewed); if (keys.length > 60) delete T.reviewed[keys[0]];
      saveT();
      if (P && P.focusRun) P.focusRun(t.dataset.reviewRun);
      show('progress');
      var row = document.querySelector('tr[data-hid="' + t.dataset.reviewRun + '"]');
      if (row) row.scrollIntoView({ block: 'start' });
      return;
    }
    if (t.dataset.drill) return startDrill(t.dataset.drill);
    if (t.dataset.learn) return startLearn(t.dataset.learn);
    if (t.dataset.compare) return startCompare(t.dataset.compare);
    if (t.dataset.fact) return startFact(t.dataset.fact);
    if (t.dataset.tk) { var el = document.getElementById(t.dataset.tk); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (t.dataset.del) {
      e.stopPropagation();
      T.customPresets = T.customPresets.filter(function (p) { return p.id !== t.dataset.del; });
      saveT(); renderHome(); return;
    }
    if (t.dataset.start) return startById(t.dataset.start);
    if (t.dataset.view) { e.preventDefault(); return show(t.dataset.view); }
    if (t.dataset.opt != null && run && !run.waiting) { var o = run.q.options[+t.dataset.opt]; return answer(o, o === run.q.answer); }
    if (t.dataset.diff) {
      var d = QM.DIFFICULTY[t.dataset.diff], f = $('#custom-form');
      Object.keys(d).forEach(function (k) { if (f.elements[k]) f.elements[k].value = d[k]; });
      return;
    }
    if (t.id === 'go' && pending) return startRun(pending);
    if (t.id === 'back') return goBack();
    if (t.id === 'again' && pending) return pending.id === 'review' ? startById(pending.reviewId || 'review') : pending.learn ? startRun(pending) : openReady(pending);
    if (t.id === 'skip' && run) return answer('', false, true);
    if (t.id === 'quit') return quit();
    if (t.id === 'save-preset') {
      var s = readCustom(), f2 = $('#custom-form');
      var name = f2.elements.pname.value.trim() || 'My drill ' + (T.customPresets.length + 1);
      var bar = parseInt(f2.elements.pbar.value, 10);
      T.customPresets.push({ id: 'c_' + Date.now(), group: 'mine', name: name, bar: bar > 0 ? bar : undefined, settings: s });
      T.custom = s; saveT();
      if (P && bar > 0) P.setBar(T.customPresets[T.customPresets.length - 1].id, bar);
      show('home');
    }
  });

  // light / dark theme (dark by default); stored outside the qm.* keys so it is not synced
  function setTheme(th) {
    document.documentElement.dataset.theme = th;
    try { localStorage.setItem('quickmath.theme', th); } catch (e) { /* ignore */ }
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = th === 'light' ? '#f4f1ea' : '#1e1d1a';
  }
  document.getElementById('theme-toggle').addEventListener('click', function () {
    setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  });
  if (document.documentElement.dataset.theme === 'light') setTheme('light');

  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'custom-form') return;
    e.preventDefault();
    var s = readCustom();
    T.custom = s; saveT();
    openReady({ id: 'custom', name: 'Custom drill', settings: s });
  });

  // ---------- on-screen keypad (touch screens) ----------
  // Built in HTML so it follows the app's style; the phone keyboard never opens. The choice is
  // kept per device outside the qm.* keys, like the theme, so it is not synced or exported.
  function kpPref() { try { return localStorage.getItem('quickmath.keypad') || 'app'; } catch (e) { return 'app'; } }
  function kpActive(q) { return touch && kpPref() === 'app' && !!run && !isMC(q) && q.kind !== 'text'; }
  function showKeypad(on) {
    var pad = $('#keypad');
    pad.hidden = !on;
    document.body.classList.toggle('kp-on', on);
    if (on) $('[data-k="/"]', pad).disabled = !run.kpSlash;
  }
  function kpPress(k) {
    var inp = $('#ans');
    if (!run || !inp || !inp.readOnly) return;
    if (k === 'enter') return submitTyped();
    var v = inp.value;
    if (k === 'back') v = v.slice(0, -1);
    else if (k === '−') v = v.charAt(0) === '-' ? v.slice(1) : '-' + v; // sign toggles, wherever the cursor is
    else if (v.length < 14) v += k;
    inp.value = v;
    inp.classList.remove('invalid');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  }
  (function () {
    var pad = document.getElementById('keypad'), held = null, rep = null;
    function release() { if (held) held.classList.remove('down'); held = null; clearTimeout(rep); }
    pad.addEventListener('pointerdown', function (e) {
      var b = e.target.closest('button[data-k]');
      e.preventDefault(); // no focus change, no text selection, no double-tap zoom
      if (!b || b.disabled) return;
      release();
      held = b; b.classList.add('down');
      kpPress(b.dataset.k);
      if (b.dataset.k === 'back') rep = setTimeout(function again() { kpPress('back'); rep = setTimeout(again, 70); }, 450);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { pad.addEventListener(t, release); });
    pad.addEventListener('click', function (e) { e.preventDefault(); });
    pad.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  })();
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('#kp-toggle')) return;
    try { localStorage.setItem('quickmath.keypad', kpPref() === 'app' ? 'system' : 'app'); } catch (err) { /* ignore */ }
    e.target.textContent = kpPref() === 'app' ? 'app keypad' : 'phone keyboard';
  });

  // Typed answers: Enter on a keyboard, the on-screen Enter button, or the iPhone keyboard's
  // Done / tick (which only blurs the field and fires 'change') all submit once per question.
  function submitTyped() {
    var inp = $('#ans');
    if (!run || !inp || +inp.dataset.qn !== run.n) return;
    var v = inp.value;
    if (v.trim() === '') { inp.focus(); return; }
    if (run.q.kind === 'text' ? !QM.normText(v) : QM.parseAnswer(v) === null) { inp.classList.add('invalid'); inp.focus(); return; }
    inp.dataset.qn = '-1';
    answer(v, QM.check(run.q, v));
  }
  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'ans-form') return;
    e.preventDefault();
    submitTyped();
  });
  // keep the keyboard open on phones: tapping the Enter button must not blur the field first
  document.addEventListener('mousedown', function (e) {
    if (e.target.closest && e.target.closest('#ans-go')) e.preventDefault();
  });
  // only on touch screens: the iPhone tick/Done just closes the keyboard (fires 'change');
  // on a computer, leaving the window must not submit a half-typed answer
  document.addEventListener('change', function (e) {
    if (touch && e.target.id === 'ans') submitTyped();
  });
  // error label on the results screen
  document.addEventListener('change', function (e) {
    var k = e.target.getAttribute && e.target.getAttribute('data-err');
    if (!k || !P || !e.target.closest('#view-results')) return;
    var parts = k.split('|');
    P.setErrorLabel(parts[0], +parts[1], e.target.value);
    var d = JSON.parse(localStorage.getItem('qm.progress.v1') || '{}'), ses = (d.sessions || []).filter(function (x) { return x.id === parts[0]; })[0];
    var box = $('#res-errfix'); if (box && ses) box.innerHTML = errFix(ses.errs);
  });

  document.addEventListener('input', function (e) {
    if (e.target.id !== 'ans' || !run || !run.s.autoAdvance) return;
    if (QM.check(run.q, e.target.value)) answer(e.target.value, true);
  });

  document.addEventListener('keydown', function (e) {
    if (current === 'run' && run) {
      if (e.key === 'Escape') { e.preventDefault(); return quit(); }
      if (run.waiting) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); learnNext(); } return; }
      if (run.s.allowSkip && e.key === 'Tab') { e.preventDefault(); return answer('', false, true); }
      if (isMC(run.q)) {
        var i = parseInt(e.key, 10) - 1;
        if (i >= 0 && i < run.q.options.length) { e.preventDefault(); var o = run.q.options[i]; answer(o, o === run.q.answer); }
        return;
      }
      var inp = $('#ans');
      if (inp && inp.readOnly && !e.metaKey && !e.ctrlKey && !e.altKey) {
        var k = e.key === 'Backspace' ? 'back' : e.key === 'Enter' ? 'enter' : e.key === '-' ? '−' : e.key === ',' ? '.' : e.key;
        if (/^([0-9.\/−]|back|enter)$/.test(k)) { e.preventDefault(); kpPress(k); }
      }
      return; // typed answers go through the form submit below

    }
    if (e.key === 'Enter' && (current === 'ready' || current === 'results') && !/^(INPUT|SELECT)$/.test(document.activeElement.tagName)) {
      if (current === 'results' && Date.now() - resultsAt < 800) { e.preventDefault(); return; }
      e.preventDefault();
      var btn = $(current === 'ready' ? '#go' : '#again');
      if (btn) btn.click();
    }
    if (e.key === 'Escape' && current === 'ready') goBack();
  });

  // first paint
  if (!P) console.warn('QMProgress not found: ranks and history are disabled.');
  show('home');
  QM.app = { show: show, startById: startById, _state: function () { return { run: run, T: T }; } };
})();
