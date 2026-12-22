# Fast mental math: what the research supports

Collected 21 December 2026 for Quick Math Training. Spanish version: [Claude Doc](https://claude.ai/artifact/USkzvpbgDvni3qSQCgSktw).

The research backs no single magic trick. What makes people faster is having basic facts in memory,
picking the strategy that fits the numbers, avoiding carries that overload working memory, and
practising in a spaced, interleaved way. The training plan below turns this into a daily routine.

## What makes a fast calculator

| Principle | Finding | Study |
|---|---|---|
| Retrieve instead of compute | Chinese adults solve simple addition and multiplication almost entirely by memory retrieval; non-Asian Canadians use more procedures and are slower, especially on large problems. | [Campbell & Xue, 2001](https://www.apa.org/monitor/julaug01/memory) |
| Pick the strategy that fits the numbers | For 903 − 886, counting up is faster; for 502 − 18, direct subtraction is. About two thirds of adults choose well, and they are the fastest and most accurate. | [Subtraction by addition, J. Numerical Cognition 2022](https://jnc.psychopen.eu/index.php/jnc/article/view/7271) |
| Carries are the bottleneck | Each carry or borrow adds time and errors; two cost more than one, and carrying 2 or 3 costs more than carrying 1. They load executive working memory. | [Imbo, Vandierendonck & Vergauwe](https://core.ac.uk/download/55753956.pdf) |
| Experts use learnable tricks | Calculating prodigies' feats are explained by memorised tables, patterns and step-by-step decomposition; deliberate practice predicts performance better than talent. | [Review on mental athletes, 2017](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5449434/) |

Memory is specific: practising 4 × 7 transfers to 7 × 4, but not to 28 ÷ 4 or 4 × _ = 28.
Multiplication, division and missing operands each need their own practice
([Rickard & Bourne, 1996](https://rickardlab.ucsd.edu/pdf/Rickard-Bourne1996.pdf)).

## Tricks by operation and their evidence

The supported tricks are the ones that cut carries or digits held in mind, used on the right numbers.
"Evidence" says whether a study tests the trick directly or it only follows from the principles above.

| Trick | When to use it | Why it works | Evidence | In the app |
|---|---|---|---|---|
| Count up (subtract by adding) | Small differences: 903 − 886 → 886 + 17 | Avoids borrows; most fast adults pick it on their own | Direct (J. Numerical Cognition 2022) | Yes |
| Direct subtraction | Large differences: 502 − 18 | Counting up is longer and more error-prone here | Direct (same study) | Yes, implicit |
| Round and compensate | 47 + 38 → 47 + 40 − 2; 6 × 98 → 600 − 12 | Swaps carries for a one-digit adjustment | Inferred (carry cost) | Yes |
| Left to right | 2–3 digit addition and multiplication | Gives the big digit first and leaves carries for the end | Inferred; older children use it more on hard problems | Yes |
| Split a factor | 36 × 7 → 30 × 7 + 6 × 7 | Breaks the problem into facts already retrieved from memory | Direct: learning the rule transfers to new problems (78 % vs 15 % for rote, Delazer 2005) | Yes |
| Double and halve, ×5, ×25, near 100, difference of squares | When a factor is near a round number | Fewer carries and fewer digits in memory | Inferred; algebra is sound, no speed studies | Yes |
| Truncate when estimating | Multiple choice and size checks | Rounding down was faster (3.9 s vs 6.3 s) and more accurate than rounding up | Direct ([estimation study, children and adults](https://pmc.ncbi.nlm.nih.gov/articles/PMC5067409)) | Partly ("Size check") |
| Memorise squares, fraction–decimal pairs, tables to 20 | Always | Turns computation into retrieval, as expert calculators do | Direct (Campbell & Xue; 2017 review) | Yes, as reference tables |

### Addition and subtraction as separate sections (Dec 2026)

The Tricks page now has separate Add and Subtract sections, matching the separate Addition and
Subtraction topics in Train.

- **Subtract in jumps is the default.** Keep the first number whole and take away hundreds, tens and
  units in turn (784 − 368 → 484 → 424 → 416). The alternative, splitting both numbers into columns, is
  called error-prone for subtraction because it invites the smaller-from-larger mistake (52 − 18 = 46).
  Jump was also the strategy most people used on their own: 60% of first attempts in a study of 147 pupils
  ([Hickendorff 2022](https://scholarlypublications.universiteitleiden.nl/access/item%3A3514995/view)).
- **Compensation for subtraction** (523 − 297 = 523 − 300 + 3). In the same study it was the fastest correct
  method for 19–39% of the problems suited to it, but people chose it on their own only 1–4% of the time.
  It is worth learning on purpose.
- **Count up** for close numbers and **direct subtraction** for distant ones (see the table above). Borrow
  problems are the slow, error-prone ones: 82% vs 91% correct and about twice as slow in
  [Caviola et al. 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6057409). Each of these strategies avoids
  a written-style borrow.
- **Addition** keeps left to right and round and compensate, and adds give and take (68 + 57 = 70 + 55).
  Give and take is the addition form of compensation, so it removes the carry rather than holding it.

Each section has its own Which way? and speed drill, so subtraction can be practised alone.

The practical rule is to choose between two or three strategies based on the numbers, not to apply
the same one every time. In the subtraction study, people who switched by problem were fastest and
most accurate.

## How to practise

How you practise matters as much as the trick: the same exercises in a different order change
results weeks later.

1. **Interleave problem types.** In a randomised trial with 787 students, mixing problem types
   instead of grouping them gave 61 % vs 38 % on a surprise test a month later (d = 0.83)
   ([Rohrer et al., 2020](https://Www.Gwern.net/doc/psychology/spaced-repetition/2019-rohrer.pdf)).
2. **Use large problem sets, even though it feels harder.** With a small set of multiplications people
   memorise sooner during training, but days later those who practised a large set do better
   ([Psychonomic Bulletin & Review, 2008](https://link.springer.com/article/10.3758/PBR.15.3.656)).
3. **Learn the rule, not just the answer.** After five sessions, rule training and rote drill gave the
   same speed, but the rule gave 96 % accuracy vs 76 %, and 78 % vs 15 % on new problems
   ([Delazer et al., 2005](https://sites.uni.edu/gabriele/page4/files/delazer-et-al002c-002820050029-learning-by-stategies.pdf)).
4. **Compare two strategies side by side.** Seeing two methods on the same problem made students more
   flexible and led them to pick the easier one more often
   ([Star & Rittle-Johnson](https://core.ac.uk/download/28937512.pdf)).
5. **Space sessions, and dose the timer.** With daily or every-other-day sessions, timed practice gave
   faster answers; with weekly or longer gaps, untimed practice did better. Time pressure also raised
   stress ([J. Numerical Cognition, 2023](https://jnc.psychopen.eu/index.php/jnc/article/view/7721)).
6. **Practise each operation separately.** Multiplication does not transfer to division or missing
   operands, so each test format needs its own practice (Rickard & Bourne, 1996).

Time pressure pushes people toward simpler strategies, and anxiety takes up working memory, which is
exactly what carries use ([2017 review](https://pmc.ncbi.nlm.nih.gov/articles/PMC5585192)).

## What lacks evidence

- **Vedic mathematics.** The tricks are algebraically correct, but I found no controlled studies
  measuring whether they make adults faster; the "sutras" themselves do not appear in Vedic texts
  ([Dartmouth Undergraduate Journal of Science](https://sites.dartmouth.edu/dujs/?p=10000)). Only
  the ones that match the table above are useful.
- **Mental abacus for adults.** Five years of training in children improved calculation and visuospatial
  memory but not general intelligence, and the authors call the transfer limited
  ([J. Neuroscience, 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6697396)). Not worth it to prepare
  for a test in weeks.
- **General brain training.** None of the studies reviewed shows that training working memory in the
  abstract speeds up calculation; what improves is the specific task practised.

## Training plan: how to improve and practise

This plan turns the findings above into a routine. Each step names the finding it rests on; where a
step is my own judgement rather than a study, it says so.

### 1. Measure where you start

Take the firm test you are aiming for once (for example *Optiver 80 in 8* or *Level 2 · Zetamac
classic*) and note the score, accuracy and which topics you missed. Repeat it every week; everything
else in between is training, not testing. Judge progress on the median of your last three runs, not
on a single good one (the app's ranks already do this).

### 2. Build the fact base first (weeks 1–2)

Retrieval beats calculation, and the gap is largest on big problems (Campbell & Xue). Before speed
work, make these instant (under about 1 second each):

| Set | Range |
|---|---|
| Multiplication tables | to 12 × 12 solid, then 13–20 × 2–9 |
| Squares | 1² to 30² |
| Fractions as decimals and percentages | 1/2 to 1/12, plus 1/16, 1/20, 1/25 |
| Powers of 2 | 2¹ to 2¹² |
| Complements | pairs to 100 and to 1000 |

Practise the reverse forms too (56 ÷ 7, 7 × _ = 56, √361): memory does not transfer from × to ÷ or
to missing operands (Rickard & Bourne). Use a large, shuffled set rather than a few facts at a time:
small sets feel faster in training but are remembered worse days later (Psychonomic Bulletin &
Review 2008).

### 3. Learn each trick in three steps

Rules transfer to new problems; rote answers don't (Delazer 2005). For each trick on the Tricks page:

1. **Understand.** Work 5–10 problems untimed, saying the steps out loud.
2. **Contrast.** Solve a few problems two ways and decide which is faster for those numbers
   (count up for 903 − 886, subtract directly for 502 − 18). Comparing methods side by side builds
   the habit of choosing (Star & Rittle-Johnson).
3. **Speed up.** Only then run the timed drill for that topic. Move on when accuracy stays at
   90 % or more.

One or two new tricks a week is enough; more than that crowds the timed practice.

### 4. Daily session (20–30 minutes, 5–6 days a week)

| Block | Time | What | Why |
|---|---|---|---|
| Warm-up | 3 min | Review past mistakes that are due (Home screen) | Spaced retrieval of your own weak items |
| Technique | 8–10 min | One topic preset on your weakest area, or the trick of the week | Targeted practice on what is slow |
| Mixed run | 5–10 min | A level preset or firm test, all topics mixed | Interleaving: 61 % vs 38 % a month later (Rohrer 2020) |
| Review | 2–3 min | Read the results screen; label each error | Know which kind of error to fix |

Short daily sessions are better than one long weekly one. If you can only practise once a week or
less, do part of it untimed: in the 2023 spacing study, timed practice helped only when sessions
were a day or two apart.

### 5. Label your errors

Most errors happen at carries and borrows (Imbo et al.). After each run, sort mistakes into four
kinds, and fix each with a different tool. The labels are my own suggestion, not from a study.

| Kind | Example | Fix |
|---|---|---|
| Fact | 7 × 8 = 54 | Add to the fact set in step 2 |
| Carry | 68 + 57 = 115 | Switch strategy: round and compensate, or left to right |
| Strategy | Counting up on 502 − 18 | Redo it the other way; add to "two ways" practice |
| Misread | Answered 6 × 9 for 6 × 8 | Slow the first glance; it is attention, not maths |

### 6. Raise the difficulty at the right moment

Accuracy first: in timed tests a wrong answer usually costs more than the time saved, and on −1
penalty tests a blind guess loses points. Move up a level once you are above the target on three
runs in a row with 90 %+ accuracy. Raise difficulty by adding carries and larger numbers, not only
more digits, because carries are what make problems hard.

### 7. The last week before a test

- Take the exact firm format every other day so the timing and answer style are familiar.
- Keep the daily mixed run; drop new tricks.
- Sleep normally the night before; cramming facts the day before adds little.
- When you notice a fast heartbeat, tell yourself the arousal can help you perform. In a small study
  (28 students), reading that message before a practice GRE raised maths scores on the practice test
  and on the real GRE one to three months later; verbal scores did not change
  ([Jamieson et al., 2010](https://ehplab.squarespace.com/s/Jamieson2010GRE.pdf)). The app's exam tip
  uses this idea.

## What to change in Quick Math Training

The Tricks page already covers almost every supported trick; what is missing is how they are practised.
Proposals, highest impact first:

1. **Slow-fact review.** Store the time for each fact (tables to 20, squares to 30, common fractions)
   and bring back the slowest ones in later sessions. Targets the strongest principle: retrieve
   instead of compute.
2. **Mixed mode by default.** The topic presets (tp-mul, tp-div…) are blocked practice; add a
   "Mixed review" that interleaves weak topics.
3. **"Two ways" cards in Tricks.** Show the same problem solved with two strategies and which one
   fits (903 − 886 vs 502 − 18), instead of one trick per card.
4. **Carry-based difficulty.** Have generators count carries, and make levels rise first in number and
   size of carries, not just in number of digits.
5. **Untimed learn mode.** For a new trick, a few untimed rounds before the timed drill.

1 and 4 touch `js/generators.js` and `progress/progress.js`; 2, 3 and 5 are small changes to presets
and the Tricks page.

## Sources

- [Campbell & Xue, Cognitive arithmetic across cultures (APA Monitor summary)](https://www.apa.org/monitor/julaug01/memory)
- [Hickendorff 2022, Flexibility and adaptivity in arithmetic strategy use, J. Numerical Cognition](https://scholarlypublications.universiteitleiden.nl/access/item%3A3514995/view)
- [Caviola et al. 2018, Children's strategy choices on complex subtraction problems, Frontiers in Psychology](https://pmc.ncbi.nlm.nih.gov/articles/PMC6057409)
- [Adults' Use of Subtraction by Addition and its Association With Executive Functions, J. Numerical Cognition](https://jnc.psychopen.eu/index.php/jnc/article/view/7271)
- [Imbo, Vandierendonck & Vergauwe, The role of working memory in carrying and borrowing](https://core.ac.uk/download/55753956.pdf)
- [Dazzled by the Mystery of Mentalism, Frontiers in Human Neuroscience 2017](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5449434/)
- [Rickard & Bourne, 1996](https://rickardlab.ucsd.edu/pdf/Rickard-Bourne1996.pdf)
- [Estimation strategies and math anxiety, PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC5067409)
- [Rohrer et al., randomised trial of interleaved practice](https://Www.Gwern.net/doc/psychology/spaced-repetition/2019-rohrer.pdf)
- [Practice set size and retrieval, Psychonomic Bulletin & Review 2008](https://link.springer.com/article/10.3758/PBR.15.3.656)
- [Delazer et al., Learning by strategies and learning by drill](https://sites.uni.edu/gabriele/page4/files/delazer-et-al002c-002820050029-learning-by-stategies.pdf)
- [Star & Rittle-Johnson, It pays to compare](https://core.ac.uk/download/28937512.pdf)
- [Distributed Practice and Time Pressure Interact, J. Numerical Cognition 2023](https://jnc.psychopen.eu/index.php/jnc/article/view/7721)
- [Review on anxiety, time pressure and strategies, PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC5585192)
- [Mental abacus training, J. Neuroscience 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6697396)
- [Jamieson et al., Turning the knots in your stomach into bows, 2010](https://ehplab.squarespace.com/s/Jamieson2010GRE.pdf)
- [Article on Vedic mathematics, Dartmouth Undergraduate Journal of Science](https://sites.dartmouth.edu/dujs/?p=10000)
