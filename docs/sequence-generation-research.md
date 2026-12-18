# How to generate number sequences automatically: research notes

Collected 18 December 2026 to redesign the sequence generator in `js/generators.js`.
The companion file `sequence-research.md` covers what the firms' tests look like; this one covers
**how to build a generator** that produces good items on its own: varied, at a chosen difficulty,
with one clear answer and believable wrong options.

## 1. What the research says

### Automatic item generation (psychometrics)

Psychologists have generated number-series items by computer for decades. The method is
"automatic item generation": an expert writes an **item model** (a rule template with free
parameters), and a program fills in the parameters to clone many items from it.

**Sun, Liu & Luo (2019), "Automatic Generation of Number Series Reasoning Items of High Difficulty"**
(Frontiers in Psychology 10:884) built a generator from three ingredients:

- *number element*: integers, fractions or square roots;
- *operation*: arithmetic (`a(n+1) = a(n) + k`), geometric (`× k`), additive (`a(n+2) = a(n+1) + a(n)`) or multiplicative (`a(n+2) = a(n+1) × a(n)`);
- *number of steps*: one-step rules, or **two-step** rules where the differences or ratios of the series form a second series that follows one of the same four operations.

They fitted a Linear Logistic Test Model (LLTM), which predicts difficulty as a sum of weights for
each ingredient. Their weights (logits, relative to an integer arithmetic item):

| Ingredient | Extra difficulty |
|---|---|
| geometric operation | +0.98 |
| additive (Fibonacci-like) | +1.77 |
| multiplicative recurrence | +2.12 |
| second step, arithmetic | +3.81 |
| second step, geometric | +4.26 |
| fractions | +3.15 (but −1.78 when combined with a geometric rule) |
| square roots | +2.22 |

The model explained about 77% of the item-level variance (r = 0.88). The lesson: **difficulty is
predictable and roughly additive in the parts of the rule**, and a second step is the biggest jump.

**Loe, Sun, Simonfy & Doebler (2018), "Evaluating an Automated Number Series Item Generator Using
Linear Logistic Test Models"** (Journal of Intelligence 6(2):20; R package `numGen`) built 13
item models out of five "cognitive operators". Their LLTM puts them in this order of difficulty
(approximate extra logits over plain succession):

| Operator | Example | Extra difficulty |
|---|---|---|
| apprehension of succession | `10 20 30 40 → 50` | baseline |
| parallel sequences (interleaved) | `1 10 2 20 3 30 → 4` | ≈ +1.9 |
| object cluster formation (runs) | `1 1 1 5 5 → 5` | ≈ +2.5 |
| non-progressive coefficient patterns (next value from the two before) | `1 1 2 3 5 8 → 13` | ≈ +3.0 |
| progressive coefficient patterns (the step itself changes) | `2 4 7 11 16 → 22` | ≈ +4.1 |

**Arendasy & Sommer (2012)**, cited by both, name four item features that drive difficulty:
*periodicity* (how many interleaved strands), *rule span* (how many operations link two terms),
*number of rules*, and *rule complexity*. **Holzman, Pellegrino & Glaser (1983)**, building on
Simon & Kotovsky's model of series completion (find the relations, find the period, describe the
pattern, extend it), found that working-memory load and arithmetic content together explain over
70% of difficulty; adults are hurt less by arithmetic than children, so for adults **rule structure
matters more than number size**.

### Solvers and "the simplest rule"

A sequence never has a unique continuation in strict logic: any finite list fits infinitely many
rules. Puzzles work because people pick the **simplest** rule. Two lines of work make this usable:

- **Strannegård, Amirghasemi & Ulfsbäcker (2013), "An Anthropomorphic Method for Number Sequence
  Problems"** (Cognitive Systems Research): a solver with a library of patterns and *bounded*
  computation (it drops patterns too demanding for a human to decode). It scored above IQ 140 on
  an IQ test's sequence items where other programs scored under 100. A follow-up, "Bounded
  Kolmogorov Complexity Based on Cognitive Models", searches for the **shortest** term that
  reproduces the sequence under human-like limits. The idea: the intended answer is the one with
  the shortest human-computable description.
- **Colton (2002), "Automated Puzzle Generation"** (AISB, HR system) generated next-in-sequence
  puzzles and named the central difficulty as making sure the concept that explains the sequence
  is unique; it notes that many sequence puzzles are solved by taking differences. The general
  puzzle-generation literature (De Kegel & Haahr, "Procedural Puzzle Generation: A Survey", IEEE
  ToG 2019) describes the same split: **constructive** generation (build the item from a rule, so it
  always has a solution) plus a **solver check** afterwards (make sure there is not a second, simpler
  solution). Sudoku generators do exactly this: build, then run a solver to certify uniqueness.

### Distractors

The psychometric papers use typed answers, so they don't cover wrong options. Practice sites and
test-prep advice describe the useful kind: answers that a tempting but wrong rule produces (the
rule fits the last few terms but not all of them), plus near misses from arithmetic slips.

### Open-source and apps

`numGen` (R, Loe et al.) is the only published generator found with a difficulty model. Other public
tools (sequence-rule detectors, puzzle apps) handle only basic families and do not certify uniqueness.

## 2. Design used in the app

The generator follows the "constructive generation + solver check" recipe.

1. **Item models.** 39 number families and 7 letter families. Each family is a parameterised rule
   (start values, steps, ratios, offsets are drawn at random), so each family clones many items.
2. **Compositional families** (from Sun et al. and Loe et al.):
   - *two-step*: the differences or ratios of the series are themselves arithmetic, geometric,
     Fibonacci-like, primes, squares, cubes, triangular or an alternating +a/−b series;
   - *interleave two*: any two of those building blocks braided together (parallel sequences);
   - *clusters*: runs of equal terms, fixed length or growing by one.
   These give more than a hundred distinct rule combinations on their own.
3. **Difficulty score.** Each family carries a base score on the LLTM scale above (0 = plain
   arithmetic, about 4 = a two-step rule, about 5.5 = three-level differences, skip recurrences or
   fractions with two rules). Compositional items add the weight of each building block. Large
   numbers add a little (+0.5 per extra digit above three) and negatives add 0.3, following the
   finding that for adults structure matters more than size.
4. **Solver check.** A small solver tries the rules a person tries first: constant difference,
   second and third differences, constant ratio, `× p + q`, `a(n) = p·a(n−1) + q·a(n−2)`,
   differences with a constant ratio, two interleaved arithmetic series, and a repeating block.
   A rule only counts if it is confirmed by at least two terms beyond its own parameters.
   - If such a rule fits the shown terms but gives **a different answer**, the item is ambiguous and is thrown away
     (for example `524, 821, 1118, 1415, 1712` was meant as two glued sequences but is also +297 each time).
   - If it gives **the same answer**, the item's difficulty drops to that simpler rule's score (shortest-description idea).
5. **Difficulty bands.** Each level samples families and keeps the first item whose score lands in its band:
   Easy < 2.6, Medium 1.5–4.6, Hard ≥ 3.5, Expert ≥ 4.8. Mixed and Ramp pick a level per question.
6. **Distractors.** Wrong options come first from rules that fit only the last four or five terms (the solver's
   near-fits), then from common wrong extrapolations (repeat the last difference, the last ratio, add the last two),
   then near misses. Letter items use neighbouring letters and the same position in other initials lists.

Tested: 2,000 to 3,000 generated items per family and level, with no wrong answer key, no duplicate or missing
correct option, and the share of items the solver rejects per family (most families 100% clean; glued numbers,
digit sums and clusters lose 1–13% to ambiguity).

## 3. Ideas not yet built

- Fit the difficulty weights to Rodrigo's own answers (time and accuracy per tag are already stored).
- Square-root items (Sun et al. found them hard, +2.2), though trading tests rarely use them.
- Show more terms automatically when a rule has many parameters, instead of discarding the item.

## Sources

- Sun, Liu & Luo (2019), Front. Psychol. 10:884: https://pmc.ncbi.nlm.nih.gov/articles/PMC6491774/
- Loe, Sun, Simonfy & Doebler (2018), J. Intell. 6(2):20: https://pmc.ncbi.nlm.nih.gov/articles/PMC6480725/ (doi 10.3390/jintelligence6020020)
- Holzman, Pellegrino & Glaser (1983), "Cognitive variables in series completion", J. Educ. Psychol. 75(4), 603–618
- Strannegård, Amirghasemi & Ulfsbäcker (2013), "An Anthropomorphic Method for Number Sequence Problems": https://research.chalmers.se/en/publication/162382
- Colton (2002), "Automated Puzzle Generation", AISB symposium: http://ccg.doc.gold.ac.uk/wp-content/uploads/2016/08/colton_aisb02.pdf (could not be fetched; summarised from search results)
- De Kegel & Haahr (2019), "Procedural Puzzle Generation: A Survey": https://ieeexplore.ieee.org/abstract/document/8718565/
- Automatic item generation overview: https://en.wikipedia.org/wiki/Automatic_item_generation
