/* Quick Math Training: built-in levels and firm-style test simulations.
   Bars ("competitive score") are candidate-reported or guesses; every bar can be edited in the app. */
(function () {
  'use strict';
  var QM = (window.QM = window.QM || {});

  var BASE = {
    addMin: 2, addMax: 100, mulAMin: 2, mulAMax: 12, mulBMin: 2, mulBMax: 100,
    mode: 'time', seconds: 120, count: 80,
    answer: 'typed', choices: 4, seqLevel: 2, seqKind: 1,
    penalty: false, allowSkip: false, autoAdvance: false, feedback: true, review: false, carryMin: null, carryMax: null
  };
  function S(over) { var o = {}, k; for (k in BASE) o[k] = BASE[k]; for (k in over) o[k] = over[k]; return o; }
  QM.BASE_SETTINGS = BASE;
  QM.mergeSettings = S;

  var EXAM_MIX = { add: 3, sub: 3, mul: 3, div: 2, dec: 3, frac: 2, miss: 2 };

  QM.PRESETS = [
    // ---- practice levels ----
    { id: 'lvl1', group: 'levels', name: 'Level 1 · Foundations', bar: 45,
      desc: 'Add and subtract 2–50 with at most one carry or borrow, times tables to 12 × 12 and the matching divisions. Two minutes, typed.',
      settings: S({ ops: { add: 1, sub: 1, mul: 1, div: 1 }, addMax: 50, mulBMax: 12, carryMax: 1, review: true }) },
    { id: 'zetamac', group: 'levels', name: 'Level 2 · Zetamac classic', bar: 60,
      desc: 'The usual free benchmark: add and subtract 2–100, 2–12 × 2–100 and the matching divisions. Carries are not limited. Two minutes, typed.',
      settings: S({ ops: { add: 1, sub: 1, mul: 1, div: 1 } }) },
    { id: 'lvl3', group: 'levels', name: 'Level 3 · Advanced', bar: 35,
      desc: 'Add and subtract up to 3 digits, 11–30 × 11–99, division by 11–30, and decimals. Every sum, difference and product has 1 or 2 carries or borrows. Two minutes, typed.',
      settings: S({ ops: { add: 1, sub: 1, mul: 1, div: 1, dec: 1 }, addMin: 10, addMax: 999, mulAMin: 11, mulAMax: 30, mulBMin: 11, mulBMax: 99, carryMin: 1, carryMax: 2, review: true }) },
    { id: 'lvl4', group: 'levels', name: 'Level 4 · Expert mix', bar: 30,
      desc: 'Everything mixed: up to 3-digit add and subtract, 6–30 × 11–99, division, decimals, fractions, percentages and missing operands. Sums, differences and products have 2 or more carries or borrows. Three minutes, typed. Fractions can be typed as 5/12.',
      settings: S({ seconds: 180, ops: { add: 1, sub: 1, mul: 1, div: 1, dec: 1, frac: 1, pct: 1, miss: 1 }, addMin: 10, addMax: 999, mulAMin: 6, mulAMax: 30, mulBMin: 11, mulBMax: 99, carryMin: 2, review: true }) },
    { id: 'lvl5', group: 'levels', name: 'Level 5 · Elite', bar: 26,
      desc: 'Harder than the firm tests: 3–4-digit add and subtract and 11–99 × 11–99, all with 3 or more carries or borrows, division by 2-digit numbers, and everything from Level 4. +1 / −1 penalty. Three minutes, typed. Target is a guess.',
      settings: S({ seconds: 180, penalty: true, ops: { add: 2, sub: 2, mul: 2, div: 2, dec: 2, frac: 1, pct: 1, miss: 1 }, addMin: 100, addMax: 9999, mulAMin: 11, mulAMax: 99, mulBMin: 11, mulBMax: 99, carryMin: 3, review: true }) },

    // ---- topic levels: one area at a time, two to five minutes ----
    { id: 'tp-add', group: 'topics', name: 'Addition', bar: 45,
      desc: '3-digit addition. Two minutes.',
      settings: S({ ops: { add: 1 }, addMin: 100, addMax: 999, review: true }) },
    { id: 'tp-sub', group: 'topics', name: 'Subtraction', bar: 38,
      desc: '3- and 4-digit subtraction (the reverse of 3-digit additions). Two minutes.',
      settings: S({ ops: { sub: 1 }, addMin: 100, addMax: 999, review: true }) },
    { id: 'tp-mul', group: 'topics', name: 'Multiplication', bar: 30,
      desc: '2-digit × 1-digit up to 2-digit × 2-digit. Two minutes.',
      settings: S({ ops: { mul: 1 }, mulAMin: 3, mulAMax: 30, mulBMin: 11, mulBMax: 99, review: true }) },
    { id: 'tp-div', group: 'topics', name: 'Division', bar: 32,
      desc: '3- and 4-digit numbers divided by 3 to 25, whole answers. Two minutes.',
      settings: S({ ops: { div: 1 }, mulAMin: 3, mulAMax: 25, mulBMin: 11, mulBMax: 99, review: true }) },
    { id: 'tp-dec', group: 'topics', name: 'Decimals', bar: 28,
      desc: 'Add, subtract, multiply and divide decimals. Two minutes.',
      settings: S({ ops: { dec: 1 }, review: true }) },
    { id: 'tp-frac', group: 'topics', name: 'Fractions', bar: 22,
      desc: 'Fraction arithmetic, fraction of a number, fraction to decimal. Type answers as 5/12. Two minutes.',
      settings: S({ ops: { frac: 1 }, review: true }) },
    { id: 'tp-pct', group: 'topics', name: 'Percentages', bar: 28,
      desc: 'Percent of a number, what percent, percent change. Two minutes.',
      settings: S({ ops: { pct: 1 }, review: true }) },
    { id: 'tp-miss', group: 'topics', name: 'Missing operand', bar: 30,
      desc: 'Find the missing number: 66 × ? = 138.6. Two minutes.',
      settings: S({ ops: { miss: 1 }, review: true }) },
    { id: 'tp-seq', group: 'topics', name: 'Sequences', bar: 16,
      desc: 'Find the next term, mixed difficulty, numbers and some letters. Five minutes.',
      settings: S({ seconds: 300, ops: { seq: 1 }, seqLevel: 0, seqKind: 1, review: true }) },
    { id: 'tp-seqhard', group: 'topics', name: 'Hard sequences', bar: 10,
      desc: 'Growing and prime differences, factorials, recurrences, glued numbers, two-rule fractions. Five minutes.',
      settings: S({ seconds: 300, ops: { seq: 1 }, seqLevel: 3, seqKind: 0, review: true }) },
    { id: 'tp-seqexpert', group: 'topics', name: 'Expert sequences', bar: 8,
      desc: 'Only the hardest patterns, no warm-up. Five minutes.',
      settings: S({ seconds: 300, ops: { seq: 1 }, seqLevel: 5, seqKind: 0, review: true }) },
    { id: 'tp-letters', group: 'topics', name: 'Letter sequences', bar: 16,
      desc: 'Alphabet steps, letter positions, pairs, and initials (days, months, planets, one-two-three). Type letters. Five minutes.',
      settings: S({ seconds: 300, ops: { seq: 1 }, seqLevel: 0, seqKind: 2, review: true }) },

    // ---- firm-style simulations ----
    { id: 'optiver80', group: 'firms', exam: true, name: 'Optiver 80 in 8', bar: 65,
      desc: '80 questions in 8 minutes. Integers, decimals, fractions, missing operands. 4 options, no skipping, +1 / −1.',
      settings: S({ mode: 'count', count: 80, seconds: 480, answer: 'mc', choices: 4, penalty: true, autoAdvance: false, feedback: false,
        ops: EXAM_MIX, addMin: 10, addMax: 999, mulAMin: 2, mulAMax: 20, mulBMin: 10, mulBMax: 99 }) },
    { id: 'akuna80', group: 'firms', exam: true, name: 'Akuna 80 in 8 (typed)', bar: 65,
      desc: '80 questions in 8 minutes, typed answers. +1 right, −1 wrong, 0 skipped (Tab skips).',
      settings: S({ mode: 'count', count: 80, seconds: 480, penalty: true, allowSkip: true, autoAdvance: false, feedback: false,
        ops: { add: 3, sub: 3, mul: 3, div: 2, dec: 3 }, addMin: 10, addMax: 999, mulAMin: 2, mulAMax: 20, mulBMin: 10, mulBMax: 99 }) },
    { id: 'flow60', group: 'firms', exam: true, name: 'Flow Traders 60 in 6', bar: 49,
      desc: '60 questions in 6 minutes. Integers, decimals, fractions, missing values. 4 options, no skipping, +1 / −1.',
      settings: S({ mode: 'count', count: 60, seconds: 360, answer: 'mc', choices: 4, penalty: true, autoAdvance: false, feedback: false,
        ops: EXAM_MIX, addMin: 10, addMax: 999, mulAMin: 2, mulAMax: 20, mulBMin: 10, mulBMax: 99 }) },
    { id: 'flowseq', group: 'firms', exam: true, name: 'Flow Traders sequences', bar: 18,
      desc: '26 number and letter sequences in 25 minutes, mixed difficulty, later ones stack several rules. 5 options, +1 / −1. Target score is a guess.',
      settings: S({ mode: 'count', count: 26, seconds: 1500, answer: 'mc', choices: 5, penalty: true, autoAdvance: false, feedback: false, ops: { seq: 1 }, seqLevel: 0, seqKind: 1 }) },
    { id: 'maven', group: 'firms', exam: true, name: 'Maven-style numerical', bar: 40,
      desc: 'About 50 questions in 5 minutes with percentages and fractions, typed, no penalty. Format reportedly changing; target is a placeholder.',
      settings: S({ mode: 'count', count: 50, seconds: 300, allowSkip: true, autoAdvance: false, feedback: false,
        ops: { add: 2, sub: 2, mul: 2, div: 2, dec: 2, frac: 2, pct: 3 }, addMin: 10, addMax: 999, mulAMin: 2, mulAMax: 20, mulBMin: 10, mulBMax: 99 }) },
    { id: 'imcseq', group: 'firms', exam: true, name: 'IMC sequences', bar: 16,
      desc: '24 number sequences in 18 minutes, getting harder as you go, no going back. 5 options, no penalty. Candidates report needing about 60–70%.',
      settings: S({ mode: 'count', count: 24, seconds: 1080, answer: 'mc', choices: 5, autoAdvance: false, feedback: false, ops: { seq: 1 }, seqLevel: 4, seqKind: 0 }) },
    { id: 'akunaseq', group: 'firms', exam: true, name: 'Akuna sequences (typed)', bar: 18,
      desc: '24 sequences in 12 minutes, typed answers: numbers, fractions or letters. No penalty, Tab skips. Some candidates report 16 minutes. Target is a guess.',
      settings: S({ mode: 'count', count: 24, seconds: 720, allowSkip: true, autoAdvance: false, feedback: false, ops: { seq: 1 }, seqLevel: 0, seqKind: 1 }) },
    { id: 'mavenseq', group: 'firms', exam: true, name: 'Maven sequences 30 in 6', bar: 20,
      desc: '30 number and letter sequences in 6 minutes: 12 seconds each. 5 options, no penalty. A newer format is reported as 20 typed in 4 minutes. Target is a guess.',
      settings: S({ mode: 'count', count: 30, seconds: 360, answer: 'mc', choices: 5, autoAdvance: false, feedback: false, ops: { seq: 1 }, seqLevel: 2, seqKind: 1 }) },
    { id: 'optiverseq', group: 'firms', exam: true, name: 'Optiver number logic', bar: 18,
      desc: '26 sequences on one 25-minute clock, 5 options, +1 / −1, 0 for a skip. Format from a single practice site. Target is a guess.',
      settings: S({ mode: 'count', count: 26, seconds: 1500, answer: 'mc', choices: 5, penalty: true, allowSkip: true, autoAdvance: false, feedback: false, ops: { seq: 1 }, seqLevel: 3, seqKind: 0 }) }
  ];

  // Quick-fill difficulty levels for the custom builder.
  QM.DIFFICULTY = {
    1: { label: 'Easy', addMin: 2, addMax: 50, mulAMin: 2, mulAMax: 12, mulBMin: 2, mulBMax: 12 },
    2: { label: 'Medium', addMin: 2, addMax: 100, mulAMin: 2, mulAMax: 12, mulBMin: 2, mulBMax: 100 },
    3: { label: 'Hard', addMin: 10, addMax: 999, mulAMin: 11, mulAMax: 30, mulBMin: 11, mulBMax: 99 },
    4: { label: 'Expert', addMin: 100, addMax: 9999, mulAMin: 11, mulAMax: 99, mulBMin: 11, mulBMax: 99 }
  };

  QM.EXAM_TIP = 'A fast heartbeat before a test is your body getting ready to perform. Use it. ' +
    'In a +1 / −1 test a wrong answer costs more than a skip: if you are guessing blind, move on.';
})();
