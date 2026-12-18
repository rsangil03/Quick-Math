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
        return d;
      }
    } catch (e) { /* storage blocked or corrupt */ }
    return { version: 1, mistakes: [], customPresets: [], custom: null };
  }
  function saveT() { try { localStorage.setItem(TKEY, JSON.stringify(T)); } catch (e) { /* ignore */ } }

  // Missed items come back next session, then after 2 days, then after 7, then retire.
  var BOX_GAP = [0, 2 * DAY, 7 * DAY];
  function slimQ(q) { return { prompt: q.prompt, value: q.value, answer: q.answer, kind: q.kind, frac: q.frac, tag: q.tag, cat: q.cat }; }
  function addMistake(q) {
    var m = T.mistakes.filter(function (x) { return x.q.prompt === q.prompt; })[0];
    if (m) { m.box = 0; m.due = Date.now(); }
    else T.mistakes.push({ q: slimQ(q), box: 0, due: Date.now() });
    if (T.mistakes.length > 300) T.mistakes = T.mistakes.slice(-300);
  }
  function reviewResult(q, ok) {
    var m = T.mistakes.filter(function (x) { return x.q.prompt === q.prompt; })[0];
    if (!m) return;
    if (!ok) { m.box = 0; m.due = Date.now() + DAY / 2; return; }
    m.box++;
    if (m.box >= BOX_GAP.length) T.mistakes.splice(T.mistakes.indexOf(m), 1);
    else m.due = Date.now() + BOX_GAP[m.box];
  }
  function dueMistakes(cats) {
    var now = Date.now();
    return T.mistakes.filter(function (m) { return m.due <= now && (!cats || cats[m.q.cat]); });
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
  function scoringOf(s) { return s.penalty ? 'net' : 'correct'; }
  function describe(s) {
    var ops = Object.keys(s.ops).filter(function (k) { return s.ops[k] > 0; }).map(function (k) { return QM.OPS[k].split(' (')[0].toLowerCase(); });
    var len = s.mode === 'time' ? 'as many as you can in ' + mmss(s.seconds * 1000) : s.count + ' questions in ' + mmss(s.seconds * 1000);
    return cap(len) + '. ' + cap(ops.join(', ')) + '. ' + (s.answer === 'mc' ? s.choices + ' options' : 'Typed') + ', ' +
      (s.penalty ? '+1 / −1' : 'no penalty') + (s.allowSkip ? ', skipping allowed' : '') + '.' +
      (s.ops.seq > 0 && QM.SEQ_LEVELS ? ' Sequences: ' + QM.SEQ_LEVELS[s.seqLevel != null ? s.seqLevel : 2].split(' (')[0].toLowerCase() + ', ' + QM.SEQ_KINDS[s.seqKind != null ? s.seqKind : 1].toLowerCase() + '.' : '');
  }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  // ---------- views ----------
  var current = 'home';
  function show(view) {
    current = view;
    $$('.view').forEach(function (v) { v.hidden = v.id !== 'view-' + view; });
    $$('.nav button').forEach(function (b) { b.classList.toggle('active', b.dataset.view === view); });
    document.body.classList.toggle('running', view === 'run');
    if (view !== 'run') document.body.classList.remove('kp-on');
    if (view === 'home') renderHome();
    if (view === 'custom') renderCustom();
    if (view === 'progress') renderProgress();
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
      '<span class="p-main"><span class="p-name">' + esc(p.name) + '</span><span class="p-desc">' + esc(p.desc || describe(p.settings)) + '</span></span>' +
      '<span class="p-rank">' + rankBadge(p.id) + '</span>' +
      '<span class="p-num"><small>Target</small>' + esc(barFor(p)) + '</span>' +
      '<span class="p-num"><small>Best</small>' + (best != null ? best : '–') + '</span>' +
      '</button>';
  }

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
    html += '<div class="home-cols"><section><h2>Practice levels</h2><p class="sub">Short daily runs. Aim for 90% accuracy before moving up a level.</p><div class="plist">' + levels.map(presetCard).join('') + '</div></section>';
    html += '<section><h2>Firm-style simulations</h2><p class="sub">Exact clocks and scoring of reported online tests. Formats are candidate-reported and can change.</p><div class="plist">' + firms.map(presetCard).join('') + '</div></section></div>';
    html += '<section><h2>Topic levels</h2><p class="sub">One area at a time. Use them to fix the weak spots your Progress page shows. Targets are guesses you can edit.</p><div class="plist home-cols">' +
      '<div>' + topics.slice(0, Math.ceil(topics.length / 2)).map(presetCard).join('') + '</div>' +
      '<div>' + topics.slice(Math.ceil(topics.length / 2)).map(presetCard).join('') + '</div></div></section>';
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
    var html = '<div class="ready"><h2>' + esc(p.name) + '</h2><p>' + esc(p.desc || describe(s)) + '</p>';
    if (p.id !== 'review' && !p.unranked) {
      html += '<div class="stats">' +
        '<div><span>Target</span><b>' + esc(barFor(p)) + '</b></div>' +
        '<div><span>Your best</span><b>' + (best != null ? best : '–') + '</b></div>' +
        '<div><span>Rank</span><b>' + (r ? esc(r.name) + (r.next ? '</b><small>' + esc(r.next.name) + ' at ' + r.nextScore + '</small>' : '</b>') : 'Unranked</b>') + '</div>' +
        '</div>';
    }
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
    var gen = p.queue ? queueGen(p.queue) : QM.makeGenerator(s);
    var cats = null;
    if (s.review && !p.queue) { cats = {}; Object.keys(s.ops).forEach(function (k) { if (s.ops[k] > 0) cats[k] = 1; }); }
    run = {
      p: p, s: s, gen: gen, reviewPool: cats ? dueMistakes(cats).slice(0, 15) : [],
      n: 0, correct: 0, wrong: 0, skipped: 0, log: [], q: null, qStart: 0,
      best: (p.id === 'review' || p.unranked) ? null : bestOf(p.id), total: s.seconds * 1000
    };
    var items = (p.queue || []).concat(run.reviewPool.map(function (m) { return m.q; }));
    run.kpSlash = s.ops.frac > 0 || s.ops.seq > 0 || items.some(function (q) { return q.kind === 'frac' || q.cat === 'seq'; });
    show('run');
    $('#run-name').textContent = p.name;
    run.start = performance.now();
    run.startedAt = Date.now();
    next();
    tick();
    run.timer = setInterval(tick, 200);
  }
  function queueGen(list) {
    var i = 0;
    return function () { var q = list[i++]; if (q) q.review = true; return q || null; };
  }
  function next() {
    if (run.s.mode === 'count' && run.n >= run.s.count) return finish();
    var q = null;
    if (run.reviewPool.length && run.n % 4 === 3) { q = run.reviewPool.shift().q; q = Object.assign({}, q, { review: true }); }
    if (!q) q = run.gen();
    if (!q) return finish();
    run.q = q; run.n++;
    if (run.s.answer === 'mc') q.options = QM.mcOptions(q, run.s.choices);
    renderQuestion();
    run.qStart = performance.now();
  }
  function renderQuestion() {
    var q = run.q, s = run.s;
    $('#q-text').textContent = q.prompt + (q.cat === 'seq' ? '' : ' =');
    $('#q-review').hidden = !q.review;
    var area = $('#answer-area');
    if (s.answer === 'mc') {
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
    showKeypad(s.answer !== 'mc' && kpActive(q));
    updateHud();
  }
  function answer(given, ok, skipped) {
    var q = run.q, ms = Math.round(performance.now() - run.qStart);
    if (skipped) run.skipped++;
    else if (ok) run.correct++;
    else run.wrong++;
    run.log.push({ prompt: q.prompt, answer: q.answer, given: skipped ? '' : given, ms: ms, ok: !!ok, skipped: !!skipped, tag: q.tag, review: !!q.review });
    if (q.review) reviewResult(q, ok);
    else if (!ok) addMistake(q);
    if (run.s.feedback && !skipped) flash(ok);
    next();
  }
  function flash(ok) {
    var el = $('#q-card');
    el.classList.remove('ok', 'bad'); void el.offsetWidth; el.classList.add(ok ? 'ok' : 'bad');
  }
  function score() { return run.s.penalty ? run.correct - run.wrong : run.correct; }
  function tick() {
    if (!run) return;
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
    $('#run-score').textContent = score();
    $('#run-count').textContent = run.s.mode === 'count' ? 'Q ' + run.n + ' / ' + run.s.count : 'Q ' + run.n;
  }
  function quit() {
    if (!run) return;
    clearInterval(run.timer); run = null; saveT();
    show('home');
  }
  function finish() {
    if (!run || run.done) return;
    run.done = true;
    clearInterval(run.timer);
    var r = run, p = r.p, used = Math.min(r.total, performance.now() - r.start);
    var unanswered = r.s.mode === 'count' ? r.s.count - (r.correct + r.wrong + r.skipped) : 0;
    // the question on screen when time ran out does not count
    if (r.s.mode === 'time') r.n = r.correct + r.wrong + r.skipped;
    saveT();
    var result = null;
    if (P && (r.correct + r.wrong) > 0) {
      result = P.recordSession({
        presetId: p.id, label: p.name, durationSec: r.s.seconds, correct: r.correct, wrong: r.wrong,
        scoring: scoringOf(r.s), bar: (p.id === 'review' || p.unranked) ? undefined : barFor(p), unranked: p.id === 'review' || !!p.unranked,
        startedAt: r.startedAt,
        questions: r.log.filter(function (x) { return !x.skipped; }).map(function (x) {
          return { prompt: x.prompt, answer: x.answer, given: x.given, ms: x.ms, ok: x.ok, tag: x.tag };
        }),
        meta: { skipped: r.skipped, unanswered: unanswered }
      });
    }
    renderResults(r, result, unanswered, used);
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
      else if (P && result && result.rank && !result.rank.provisional && result.rank.accuracy >= 0.9 && result.rank.ratio >= 1.05 && r.p.group === 'levels') {
        html += '<p class="tip">' + (r.p.id === 'lvl5' ? '90%+ accuracy and above target on Elite: you are ready for the firm tests. Raise the target in Progress to keep pushing.' : '90%+ accuracy and above target over your last runs: time to try the next level.') + '</p>';
      }
    }
    var wrong = r.log.filter(function (x) { return !x.ok && !x.skipped; });
    var slow = r.log.filter(function (x) { return x.ok; }).sort(function (a, b) { return b.ms - a.ms; }).slice(0, 5);
    if (wrong.length) {
      html += '<h3>Mistakes</h3><p class="sub">These come back in later sessions until you get them right three times.</p><table class="tbl"><tr><th>Question</th><th>You</th><th>Answer</th><th>Time</th></tr>' +
        wrong.map(function (x) { return '<tr><td>' + esc(x.prompt) + '</td><td class="bad">' + esc(x.given) + '</td><td>' + esc(x.answer) + '</td><td>' + (x.ms / 1000).toFixed(1) + ' s</td></tr>'; }).join('') + '</table>';
    }
    if (slow.length) {
      html += '<h3>Slowest right answers</h3><table class="tbl"><tr><th>Question</th><th>Answer</th><th>Time</th><th>Type</th></tr>' +
        slow.map(function (x) { return '<tr><td>' + esc(x.prompt) + '</td><td>' + esc(x.answer) + '</td><td>' + (x.ms / 1000).toFixed(1) + ' s</td><td>' + esc(x.tag) + '</td></tr>'; }).join('') + '</table>';
    }
    html += '<div class="actions"><button class="primary" id="again">Again (Enter)</button><button data-view="home">Home</button><button data-view="progress">Progress</button><button data-view="tricks">Tricks</button></div></div>';
    $('#view-results').innerHTML = html;
    pending = r.p;
    resultsAt = Date.now();
    show('results');
    if (P && result) P.renderResult($('#progress-result'), result);
    else if (!answered) $('#progress-result').innerHTML = '<p class="sub">No answers given, so this run was not saved.</p>';
    $('#again').focus({ preventScroll: true });
  }

  // ---------- progress view ----------
  function renderProgress() {
    var el = $('#view-progress');
    var due = T.mistakes.length;
    el.innerHTML = '<h2>Progress</h2><div id="dash"></div>' +
      '<h3>Mistake replay</h3><p class="sub">' + due + ' question' + (due === 1 ? '' : 's') + ' waiting, ' + dueMistakes().length + ' due now.' +
      (dueMistakes().length ? ' <button class="link" data-start="review">Review now</button>' : '') + '</p>';
    if (P) P.renderDashboard($('#dash'), { onImport: function () { T = loadT(); renderProgress(); } });
    else $('#dash').innerHTML = '<p class="sub">progress/progress.js is missing, so ranks and history are off.</p>';
  }

  // ---------- events ----------
  // focused 2-minute drills launched from the Tricks page (practice only, not ranked)
  var DRILLS = {
    add: { name: 'Drill: 3-digit add & subtract', s: { ops: { add: 1, sub: 1 }, addMin: 100, addMax: 999 } },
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

  function startById(id) {
    if (id === 'review') {
      var items = dueMistakes().slice(0, 40).map(function (m) { return Object.assign({}, m.q); });
      if (!items.length) return;
      openReady({ id: 'review', name: 'Mistake review', queue: items,
        desc: items.length + ' past mistakes that are due. Typed, untimed feel (10 minutes max).',
        settings: QM.mergeSettings({ ops: {}, mode: 'count', count: items.length, seconds: 600, autoAdvance: false, feedback: true }) });
      return;
    }
    var p = findPreset(id);
    if (p) openReady(p);
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-drill],[data-del],[data-start],[data-view],[data-opt],[data-diff],#go,#back,#again,#skip,#quit,#save-preset');
    if (!t) return;
    if (t.dataset.drill) return startDrill(t.dataset.drill);
    if (t.dataset.del) {
      e.stopPropagation();
      T.customPresets = T.customPresets.filter(function (p) { return p.id !== t.dataset.del; });
      saveT(); renderHome(); return;
    }
    if (t.dataset.start) return startById(t.dataset.start);
    if (t.dataset.view) { e.preventDefault(); return show(t.dataset.view); }
    if (t.dataset.opt != null && run) { var o = run.q.options[+t.dataset.opt]; return answer(o, o === run.q.answer); }
    if (t.dataset.diff) {
      var d = QM.DIFFICULTY[t.dataset.diff], f = $('#custom-form');
      Object.keys(d).forEach(function (k) { if (f.elements[k]) f.elements[k].value = d[k]; });
      return;
    }
    if (t.id === 'go' && pending) return startRun(pending);
    if (t.id === 'back') return show('home');
    if (t.id === 'again' && pending) return pending.id === 'review' ? startById('review') : openReady(pending);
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
  function kpActive(q) { return touch && kpPref() === 'app' && !!run && run.s.answer !== 'mc' && q.kind !== 'text'; }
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

  document.addEventListener('input', function (e) {
    if (e.target.id !== 'ans' || !run || !run.s.autoAdvance) return;
    if (QM.check(run.q, e.target.value)) answer(e.target.value, true);
  });

  document.addEventListener('keydown', function (e) {
    if (current === 'run' && run) {
      if (e.key === 'Escape') { e.preventDefault(); return quit(); }
      if (run.s.allowSkip && e.key === 'Tab') { e.preventDefault(); return answer('', false, true); }
      if (run.s.answer === 'mc') {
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
    if (e.key === 'Enter' && (current === 'ready' || current === 'results') && document.activeElement.tagName !== 'INPUT') {
      if (current === 'results' && Date.now() - resultsAt < 800) { e.preventDefault(); return; }
      e.preventDefault();
      var btn = $(current === 'ready' ? '#go' : '#again');
      if (btn) btn.click();
    }
    if (e.key === 'Escape' && current === 'ready') show('home');
  });

  // first paint
  if (!P) console.warn('QMProgress not found: ranks and history are disabled.');
  show('home');
  QM.app = { show: show, startById: startById, _state: function () { return { run: run, T: T }; } };
})();
