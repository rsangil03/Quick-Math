# Fast mental math: what the research supports

Collected 21 December 2026 for Quick Math Training. Spanish version: [Claude Doc](https://claude.ai/artifact/USkzvpbgDvni3qSQCgSktw).

The research backs no single magic trick. What makes people faster is having basic facts in memory,
picking the strategy that fits the numbers, avoiding carries that overload working memory, and
practising in a spaced, interleaved way.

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
- [Article on Vedic mathematics, Dartmouth Undergraduate Journal of Science](https://sites.dartmouth.edu/dujs/?p=10000)
