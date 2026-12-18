# Sequence tests at trading firms: research notes

Collected 18 December 2026 for the Quick Math sequence generator (`js/generators.js`).
No firm publishes its questions, cut-offs or exact format. Everything below comes from
practice sites and candidate reports, so treat formats as "most often reported", not official.

## Firm formats

| Firm | Reported format | Answer | Scoring | In the app |
|---|---|---|---|---|
| Flow Traders | 26 questions in 25 min (≈ 60 s each). Numbers, fractions and letters; later questions stack rules | Multiple choice, 5 options | +1 / −1 / 0 skipped (simulator); no published pass mark | `flowseq` |
| IMC | ≈ 24 questions in 18 min (≈ 45 s each), getting harder; no going back | Multiple choice, 5 options | +1 / 0, no penalty; candidates report needing 60–70 % | `imcseq` (ramp easy → hard) |
| Optiver ("number logic") | 26 sequences in 25 min (one practice site only) | Multiple choice, 5 options | +1 / −1 / 0 for a skip | `optiverseq` |
| Akuna Capital | 24 questions in 12 min (some reports say 16), on HackerRank next to a maths test | Typed: number, decimal, fraction or letter | +1 / 0, no penalty; one guide says aim for 21+ of 24 | `akunaseq` |
| Maven Securities | 30 number and letter sequences in 6 min (12 s each) as part of the numerical test. A newer format is reported as 20 typed in 4 min | Multiple choice, 5 options | +1 / 0, no penalty | `mavenseq` |
| All Options | ≈ 26 in 25 min (one article) | not found | not found | – |
| SIG, Jane Street | No sequence test found in the sources read | – | – | – |

Time per question ranges from 12 s (Maven) to about a minute (Flow, Optiver), so the same
patterns need very different speed. Where wrong answers cost a point, skipping beats guessing.

## Pattern types that come up

Number patterns, roughly from easiest to hardest:

1. **Arithmetic**: constant difference. `5, 12, 19, 26 → 33`
2. **Geometric**: constant ratio, including 1.5, 2.5, negative ratios and dividing. `3, 6, 12, 24 → 48`
3. **Special series**: squares, cubes, primes, factorials, triangular, powers of 2, with a shift. `3, 8, 15, 24 → 35`
4. **Fibonacci-like**: each term from the two before. `2, 3, 5, 8 → 13`
5. **Growing differences**: `1, 2, 4, 7, 11 → 16`; second and third differences.
6. **Differences that are a known series**: squares, primes, Fibonacci, doubling. `5, 6, 10, 19, 35 → 60`
7. **Interleaved / alternating**: two sequences braided, or two operations alternating. `2, 10, 4, 20, 6 → 30`, `20, 26, 23, 29, 26 → 32`
8. **Operation cycles** of two or three steps. `3, 5, 10, 7, 9, 18, 15 → 17` (+2, ×2, −3)
9. **Growing multipliers / divisors**: `1, 2, 6, 24, 120 → 720`, `720, 720, 360, 120 → 30`
10. **Fractions**: halving `1/2, 1/4, 1/8 → 1/16`; numerator and denominator with separate rules; alternating ÷ and +.
11. **Recurrences**, including ones that skip terms (two or three back) and products.
12. **"Power towers" / glued numbers**: two sequences written side by side. `318, 516, 714, 912 → 1110`
13. **Digit patterns** (digit sums, reversals): reported as rare.

Letter patterns (Flow Traders, Akuna and Maven mix these in):

1. **Alphabet steps**, constant or growing; convert to positions A=1 … Z=26. `B, E, H, K → N`, `A, C, F, J → O`
2. **Paired letters**: `AZ, BY, CX → DW`
3. **Interleaved letters** and letters alternating with numbers.
4. **Positions that are a known series**: squares `A, D, I, P → Y`, primes `B, C, E, G, K → M`.
5. **Initials of real-world lists**: days, months, planets (`M, V, E, M, J → S`), ordinals (`F, S, T, F, F`),
   one, two, three (`O, T, T, F, F`), musical notes, rainbow colours.

Harder questions "combine two of these rules, or link terms that aren't next to each other" (Akuna guide);
later Flow questions "alternate two patterns, interleave sequences or stack several rules".

## How the app uses this

How items are generated, scored for difficulty and checked for a single answer: see `sequence-generation-research.md`.


- **Families**: 39 number families (3 of them compositional) and 7 letter families, each tagged easy (1), medium (2) or hard (3).
- **Difficulty** (`seqLevel`): Easy = level 1 families; Medium = levels 1–2; Hard = mostly level 3 with some level 2 and bigger numbers;
  Expert = level 3 only; Mixed = a random level per question, weighted towards hard; Ramp = easy → medium → hard through the test (IMC).
- **Type** (`seqKind`): numbers only, numbers and letters (about 1 in 5 is letters), letters only.
- **Multiple choice**: wrong options come from tempting wrong rules (linear or ratio extrapolation, sum of the last two, neighbouring letters,
  the same position in another initials list), then near misses.
- **Typed**: fractions as `5/12`, letters as letters (any case).

## Training advice from the sources

- Short sessions, 5–15 minutes, 3–4 times a week or daily, beat long sessions.
- Start on multiple choice, then move to typed answers, which are harder and closer to Akuna.
- Check in order: differences, ratios, second differences, every other term, known series, letters as positions, initials.
- Aim for about 90 % accuracy at a level before moving up; mix pattern types so you never know what is next.
- Do full-length mocks at the real clock, and work out every sequence you missed afterwards.

## Sources

- TraderMath, "Number Sequence Tests in Trading Interviews" (pasted by Rodrigo, updated 7 Nov 2026), and https://www.tradermath.org/articles/mastering-sequence-problems-trading-interviews
- QuantVault: https://quantvault.org/number-sequence-test-practice.html, https://quantvault.org/imc-24-in-18.html, https://quantvault.org/number-sequence-test-trading-interviews.html
- EverythingQuant: https://everythingquant.com/online-assessments/flow-traders-sequences-test/, https://everythingquant.com/online-assessments/akuna-capital-sequences-test/, https://everythingquant.com/online-assessments/maven-sequences-test/
- TradingInterview sequences course: https://www.tradinginterview.com/courses/sequences/
- TraderMath firm practice pages (Flow Traders, Akuna, Maven new format): https://www.tradermath.org/sequences/maven-securities/sequence-test/new-format/lobby
- Planet-initials question reported for Akuna: https://thewallstreetquants.com/solution/akuna/next-letter-in-planet-sequence
- Glassdoor candidate reviews for IMC and Akuna (anecdotal).
