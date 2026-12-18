# Quick Math Training

Mental-math trainer for quant and trading interview tests. Plain HTML, CSS and JavaScript: no install, no build step, no internet needed.

## Run it locally

Double-click `index.html` (or open it from your browser with File → Open). That's it.

Optional, if you prefer a local web address (some browsers keep separate storage for `file://` pages):

```bash
cd "Quick Math"
python3 -m http.server 8000
# then open http://localhost:8000
```

## Put it on a server

Upload the whole folder as is (`index.html`, `css/`, `js/`, `progress/`) to any static host:

- **GitHub Pages**: push the folder to a repo, then Settings → Pages → deploy from the main branch.
- **Netlify / Cloudflare Pages**: drag and drop the folder in their dashboard.
- **Your own server**: copy the folder into the web root of nginx / Apache.

Nothing runs on the server. Each person's progress stays in their own browser.

Optional online sync between devices: run `python3 server/sync_server.py` (it also serves the app). See [server/README.md](server/README.md).

## What's inside

- **Practice levels 1–5**: Foundations, Zetamac classic, Advanced, Expert mix, Elite (4-digit, 2-digit × 2-digit, +1 / −1).
- **Topic levels**: one area at a time (add & subtract, multiplication, division, decimals, fractions, percentages, missing operand, sequences, hard sequences), each ranked with its own target.
- **Firm-style simulations**: Optiver 80 in 8, Akuna 80 in 8 (typed), Flow Traders 60 in 6, Flow Traders sequences, Maven-style, IMC sequences. Clocks and scoring follow candidate reports; targets are editable (Progress → Edit score bars).
- **Number sequences**: 23 pattern families modelled on Flow Traders / IMC / Optiver sequence tests (arithmetic, geometric, primes and prime gaps, growing multipliers and divisors, three-step cycles, fraction patterns, digit sums, 2ⁿ ± n, triangular and n(n+1), recurrences…). Difficulty: easy, medium, hard, mixed, or ramp (easy → hard, used by the IMC simulation). Multiple-choice options include the answers of tempting wrong rules.
- **Custom drills**: choose question types (add, subtract, multiply, divide, decimals, fractions, percentages, missing operand, sequences), number ranges, time or question count, typed or multiple choice, penalty, skipping. Save them as your own presets.
- **Ranks** Bronze → Master from the median of your last 3 runs against each test's target (Gold and up need 90% accuracy), personal bests, day streak, history, weak spots by question type.
- **Mistake replay**: missed questions come back in later sessions (next session, then 2 days, then 7 days).
- **Tricks** page with shortcuts and reference tables.

## Keyboard

Typed: type the answer and press Enter (auto-advance can be switched on in Custom). Multiple choice: keys 1–5. Tab skips when allowed. Esc quits.

## Your data

Saved in the browser's localStorage (keys starting with `qm.`). Use Progress → Export to save a JSON backup and Import to restore it on another computer or after moving to a server.

## Files

- `index.html` – page and Tricks content
- `css/style.css` – styles (follows your system light/dark mode)
- `js/generators.js` – question generators, multiple-choice options, answer checking
- `js/presets.js` – levels, topic levels and firm simulations (edit here to add or change presets)
- `js/app.js` – screens and the timed session engine
- `progress/progress.js` – ranks, bests, streaks, history, backup
