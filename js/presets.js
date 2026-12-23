/* Quick Math Training: built-in levels and firm-style test simulations.
   `bar` is the target: the Gold score, about the 90th percentile. `ranks` holds the starting scores of
   Silver, Gold, Platinum, Diamond and Master (75th, 90th, 95th, 97.5th, 99th percentile); null = the test has too
   few questions to separate that rank. All are estimates from published studies, see
   docs/mental-math-percentiles-research.md. Every target can be edited in the app and moves the other ranks with it. */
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
    { id: 'lvl1', group: 'levels', name: 'Level 1 · Foundations', bar: 47, ranks: [39, 47, 52, 57, 63],
      means: 'The facts everything else is built on: small sums and times tables.',
      desc: 'Add and subtract 2–50 with at most one carry or borrow, times tables to 12 × 12 and the matching divisions. Two minutes, typed.',
      settings: S({ ops: { add: 1, sub: 1, mul: 1, div: 1 }, addMax: 50, mulBMax: 12, carryMax: 1, review: true }) },
    { id: 'zetamac', group: 'levels', name: 'Level 2 · Zetamac classic', bar: 26, ranks: [19, 26, 31, 34, 38],
      means: 'The usual free practice format, with numbers up to 100.',
      desc: 'The usual free benchmark: add and subtract 2–100, 2–12 × 2–100 and the matching divisions. Carries are not limited. Two minutes, typed.',
      settings: S({ ops: { add: 1, sub: 1, mul: 1, div: 1 } }) },
    { id: 'lvl3', group: 'levels', name: 'Level 3 · Advanced', bar: 12, ranks: [9, 12, 14, 16, 18],
      means: 'Long calculations where you hold several steps in your head.',
      desc: 'Add and subtract up to 3 digits, 11–30 × 11–99, division by 11–30, and decimals. Every sum, difference and product has 1 or 2 carries or borrows. Two minutes, typed.',
      settings: S({ ops: { add: 1, sub: 1, mul: 1, div: 1, dec: 1 }, addMin: 10, addMax: 999, mulAMin: 11, mulAMax: 30, mulBMin: 11, mulBMax: 99, carryMin: 1, carryMax: 2, review: true }) },
    { id: 'lvl4', group: 'levels', name: 'Level 4 · Expert mix', bar: 20, ranks: [15, 20, 24, 26, 29],
      means: 'Every question type mixed, so you must switch method quickly.',
      desc: 'Everything mixed: up to 3-digit add and subtract, 6–30 × 11–99, division, decimals, fractions, percentages and missing operands. Sums, differences and products have 2 or more carries or borrows. Three minutes, typed. Fractions can be typed as 5/12.',
      settings: S({ seconds: 180, ops: { add: 1, sub: 1, mul: 1, div: 1, dec: 1, frac: 1, pct: 1, miss: 1 }, addMin: 10, addMax: 999, mulAMin: 6, mulAMax: 30, mulBMin: 11, mulBMax: 99, carryMin: 2, review: true }) },
    { id: 'lvl5', group: 'levels', name: 'Level 5 · Elite', bar: 17, ranks: [13, 17, 20, 22, 25],
      means: 'The largest numbers, and a wrong answer costs a point.',
      desc: 'Harder than the firm tests: 3–4-digit add and subtract and 11–99 × 11–99, all with 3 or more carries or borrows, division by 2-digit numbers, and everything from Level 4. +1 / −1 penalty. Three minutes, typed.',
      settings: S({ seconds: 180, penalty: true, ops: { add: 2, sub: 2, mul: 2, div: 2, dec: 2, frac: 1, pct: 1, miss: 1 }, addMin: 100, addMax: 9999, mulAMin: 11, mulAMax: 99, mulBMin: 11, mulBMax: 99, carryMin: 3, review: true }) },

    // ---- topic levels: one area at a time, two to five minutes ----
    { id: 'tp-add', group: 'topics', name: 'Addition', bar: 25, ranks: [21, 25, 28, 30, 32],
      desc: '3-digit addition. Two minutes.',
      settings: S({ ops: { add: 1 }, addMin: 100, addMax: 999, review: true }) },
    { id: 'tp-sub', group: 'topics', name: 'Subtraction', bar: 18, ranks: [15, 18, 21, 24, 28],
      desc: '3- and 4-digit subtraction (the reverse of 3-digit additions). Two minutes.',
      settings: S({ ops: { sub: 1 }, addMin: 100, addMax: 999, review: true }) },
    { id: 'tp-mul', group: 'topics', name: 'Multiplication', bar: 11, ranks: [8, 11, 14, 15, 16],
      desc: '2-digit × 1-digit up to 2-digit × 2-digit. Two minutes.',
      settings: S({ ops: { mul: 1 }, mulAMin: 3, mulAMax: 30, mulBMin: 11, mulBMax: 99, review: true }) },
    { id: 'tp-div', group: 'topics', name: 'Division', bar: 9, ranks: [6, 9, 10, 12, 13],
      desc: '3- and 4-digit numbers divided by 3 to 25, whole answers. Two minutes.',
      settings: S({ ops: { div: 1 }, mulAMin: 3, mulAMax: 25, mulBMin: 11, mulBMax: 99, review: true }) },
    { id: 'tp-dec', group: 'topics', name: 'Decimals', bar: 19, ranks: [14, 19, 22, 25, 28],
      desc: 'Add, subtract, multiply and divide decimals. Two minutes.',
      settings: S({ ops: { dec: 1 }, review: true }) },
    { id: 'tp-frac', group: 'topics', name: 'Fractions', bar: 16, ranks: [12, 16, 18, 19, 22],
      desc: 'Fraction arithmetic, fraction of a number, fraction to decimal. Type answers as 5/12. Two minutes.',
      settings: S({ ops: { frac: 1 }, review: true }) },
    { id: 'tp-pct', group: 'topics', name: 'Percentages', bar: 15, ranks: [11, 15, 18, 20, 22],
      desc: 'Percent of a number, what percent, percent change. Two minutes.',
      settings: S({ ops: { pct: 1 }, review: true }) },
    { id: 'tp-miss', group: 'topics', name: 'Missing operand', bar: 13, ranks: [10, 13, 16, 18, 21],
      desc: 'Find the missing number: 66 × ? = 138.6. Two minutes.',
      settings: S({ ops: { miss: 1 }, review: true }) },
    { id: 'tp-seq', group: 'topics', name: 'Sequences', bar: 7.5, ranks: [6.5, 7.5, 8.5, 9, 9.5],
      desc: 'Find the next term, mixed difficulty, numbers and some letters. Five minutes.',
      settings: S({ seconds: 300, ops: { seq: 1 }, seqLevel: 0, seqKind: 1, review: true }) },
    { id: 'tp-seqhard', group: 'topics', name: 'Hard sequences', bar: 6.5, ranks: [5.5, 6.5, 7, 7.5, 8],
      desc: 'Growing and prime differences, factorials, recurrences, glued numbers, two-rule fractions. Five minutes.',
      settings: S({ seconds: 300, ops: { seq: 1 }, seqLevel: 3, seqKind: 0, review: true }) },
    { id: 'tp-seqexpert', group: 'topics', name: 'Expert sequences', bar: 5, ranks: [4, 5, null, null, 6],
      desc: 'Only the hardest patterns, no warm-up. Five minutes.',
      settings: S({ seconds: 300, ops: { seq: 1 }, seqLevel: 5, seqKind: 0, review: true }) },
    { id: 'tp-letters', group: 'topics', name: 'Letter sequences', bar: 13, ranks: [11, 13, 14, 15, 17],
      desc: 'Alphabet steps, letter positions, pairs, and initials (days, months, planets, one-two-three). Type letters. Five minutes.',
      settings: S({ seconds: 300, ops: { seq: 1 }, seqLevel: 0, seqKind: 2, review: true }) },

    // ---- firm-style simulations ----
    { id: 'optiver80', group: 'firms', exam: true, name: 'Optiver 80 in 8', bar: 58, ranks: [44, 58, 68, 72, 76],
      desc: '80 questions in 8 minutes. Integers, decimals, fractions, missing operands. 4 options, no skipping, +1 / −1.',
      settings: S({ mode: 'count', count: 80, seconds: 480, answer: 'mc', choices: 4, penalty: true, autoAdvance: false, feedback: false,
        ops: EXAM_MIX, addMin: 10, addMax: 999, mulAMin: 2, mulAMax: 20, mulBMin: 10, mulBMax: 99 }) },
    { id: 'akuna80', group: 'firms', exam: true, name: 'Akuna 80 in 8 (typed)', bar: 60, ranks: [45, 60, 70, 72, 76],
      desc: '80 questions in 8 minutes, typed answers. +1 right, −1 wrong, 0 skipped (Tab skips).',
      settings: S({ mode: 'count', count: 80, seconds: 480, penalty: true, allowSkip: true, autoAdvance: false, feedback: false,
        ops: { add: 3, sub: 3, mul: 3, div: 2, dec: 3 }, addMin: 10, addMax: 999, mulAMin: 2, mulAMax: 20, mulBMin: 10, mulBMax: 99 }) },
    { id: 'flow60', group: 'firms', exam: true, name: 'Flow Traders 60 in 6', bar: 44, ranks: [33, 44, 51, 54, 57],
      desc: '60 questions in 6 minutes. Integers, decimals, fractions, missing values. 4 options, no skipping, +1 / −1.',
      settings: S({ mode: 'count', count: 60, seconds: 360, answer: 'mc', choices: 4, penalty: true, autoAdvance: false, feedback: false,
        ops: EXAM_MIX, addMin: 10, addMax: 999, mulAMin: 2, mulAMax: 20, mulBMin: 10, mulBMax: 99 }) },
    { id: 'flowseq', group: 'firms', exam: true, name: 'Flow Traders sequences', bar: 23, ranks: [18, 23, null, null, 26],
      desc: '26 number and letter sequences in 25 minutes, mixed difficulty, later ones stack several rules. 5 options, +1 / −1.',
      settings: S({ mode: 'count', count: 26, seconds: 1500, answer: 'mc', choices: 5, penalty: true, autoAdvance: false, feedback: false, ops: { seq: 1 }, seqLevel: 0, seqKind: 1 }) },
    { id: 'maven', group: 'firms', exam: true, name: 'Maven-style numerical', bar: 38, ranks: [28, 38, 45, 49, 50],
      desc: 'About 50 questions in 5 minutes with percentages and fractions, typed, no penalty. Format reportedly changing.',
      settings: S({ mode: 'count', count: 50, seconds: 300, allowSkip: true, autoAdvance: false, feedback: false,
        ops: { add: 2, sub: 2, mul: 2, div: 2, dec: 2, frac: 2, pct: 3 }, addMin: 10, addMax: 999, mulAMin: 2, mulAMax: 20, mulBMin: 10, mulBMax: 99 }) },
    { id: 'imcseq', group: 'firms', exam: true, name: 'IMC sequences', bar: 23, ranks: [20, 23, null, null, 24],
      desc: '24 number sequences in 18 minutes, getting harder as you go, no going back. 5 options, no penalty. Candidates report needing about 60–70%.',
      settings: S({ mode: 'count', count: 24, seconds: 1080, answer: 'mc', choices: 5, autoAdvance: false, feedback: false, ops: { seq: 1 }, seqLevel: 4, seqKind: 0 }) },
    { id: 'akunaseq', group: 'firms', exam: true, name: 'Akuna sequences (typed)', bar: 18, ranks: [16, 18, 20, 21, 23],
      desc: '24 sequences in 12 minutes, typed answers: numbers, fractions or letters. No penalty, Tab skips. Some candidates report 16 minutes.',
      settings: S({ mode: 'count', count: 24, seconds: 720, allowSkip: true, autoAdvance: false, feedback: false, ops: { seq: 1 }, seqLevel: 0, seqKind: 1 }) },
    { id: 'mavenseq', group: 'firms', exam: true, name: 'Maven sequences 30 in 6', bar: 16, ranks: [14, 16, 17, 18, 20],
      desc: '30 number and letter sequences in 6 minutes: 12 seconds each. 5 options, no penalty. A newer format is reported as 20 typed in 4 minutes.',
      settings: S({ mode: 'count', count: 30, seconds: 360, answer: 'mc', choices: 5, autoAdvance: false, feedback: false, ops: { seq: 1 }, seqLevel: 2, seqKind: 1 }) },
    { id: 'optiverseq', group: 'firms', exam: true, name: 'Optiver number logic', bar: 24, ranks: [20, 24, null, null, 26],
      desc: '26 sequences on one 25-minute clock, 5 options, +1 / −1, 0 for a skip. Format from a single practice site.',
      settings: S({ mode: 'count', count: 26, seconds: 1500, answer: 'mc', choices: 5, penalty: true, allowSkip: true, autoAdvance: false, feedback: false, ops: { seq: 1 }, seqLevel: 3, seqKind: 0 }) },

    // ---- evaluation: Math4Speed format (js/evaluation.js). Percentiles, no ranks. ----
    { id: 'm4s', group: 'eval', unranked: true, name: 'Full evaluation', pages: ['add', 'sub', 'mul', 'div'],
      desc: 'Four pages: addition, subtraction, multiplication, division. 50 questions and two minutes per page, with a short break between pages.',
      settings: S({ ops: { add: 1, sub: 1, mul: 1, div: 1 }, mode: 'count', count: 200, seconds: 120, feedback: false }) },
    { id: 'm4s-add', group: 'eval', unranked: true, name: 'Addition only', pages: ['add'],
      desc: 'Two 2-digit numbers, half with a carry. 50 questions, two minutes.',
      settings: S({ ops: { add: 1 }, mode: 'count', count: 50, seconds: 120, feedback: false }) },
    { id: 'm4s-sub', group: 'eval', unranked: true, name: 'Subtraction only', pages: ['sub'],
      desc: 'Two 2-digit numbers, half with a borrow. 50 questions, two minutes.',
      settings: S({ ops: { sub: 1 }, mode: 'count', count: 50, seconds: 120, feedback: false }) },
    { id: 'm4s-mul', group: 'eval', unranked: true, name: 'Multiplication only', pages: ['mul'],
      desc: 'Half times tables up to 9 × 9, half such as 7 × 18. 50 questions, two minutes.',
      settings: S({ ops: { mul: 1 }, mode: 'count', count: 50, seconds: 120, feedback: false }) },
    { id: 'm4s-div', group: 'eval', unranked: true, name: 'Division only', pages: ['div'],
      desc: 'Half such as 56 ÷ 7, half such as 126 ÷ 9 or 108 ÷ 12. 50 questions, two minutes.',
      settings: S({ ops: { div: 1 }, mode: 'count', count: 50, seconds: 120, feedback: false }) }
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
