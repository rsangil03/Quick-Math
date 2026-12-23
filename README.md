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
- **Firm-style simulations**: Optiver 80 in 8, Akuna 80 in 8 (typed), Flow Traders 60 in 6, Flow Traders sequences, Maven-style, IMC sequences, Akuna sequences (typed), Maven sequences 30 in 6, Optiver number logic. Clocks and scoring follow candidate reports; targets are editable (Progress → Edit targets).
- **Number and letter sequences**: 39 number and 7 letter pattern families modelled on Flow Traders, IMC, Optiver, Akuna and Maven sequence tests (primes and prime gaps, factorials, growing multipliers, operation cycles, fractions with two rules, glued numbers, recurrences, alphabet positions, initials of days/months/planets…). Difficulty: easy, medium, hard, expert, mixed or ramp; numbers, letters or both. Items are built from rule templates, given a difficulty score, and checked by a small solver so no simpler rule gives another answer. Research notes: `docs/sequence-research.md` (firm tests) and `docs/sequence-generation-research.md` (how to generate sequences).
- **Custom drills**: choose question types (add, subtract, multiply, divide, decimals, fractions, percentages, missing operand, sequences), number ranges, time or question count, typed or multiple choice, penalty, skipping. Save them as your own presets.
- **Evaluation**: the Math4Speed format (four pages of 50 questions, two minutes each) or one operation alone, with an approximate percentile against 1,063 young adults.
- **Ranks** Bronze → Master from the median of your last 10 runs. Silver, Gold, Platinum, Diamond and Master start at about the 75th, 90th, 95th, 97.5th and 99th percentile, estimated from published studies. Reaching Gold needs 90% accuracy. The app explains them under "What do levels and ranks mean?". Also personal bests, day streak, history, weak spots by question type.
- **Mistake replay**: missed questions come back in later sessions (next session, then 2 days, then 7 days).
- **Tricks** page with shortcuts and reference tables.

## Keyboard

Typed: type the answer and press Enter (auto-advance can be switched on in Custom). Multiple choice: keys 1–5. Tab skips when allowed. Esc quits.

On phones and tablets typed answers use the app's own keypad (0–9, −, /, ., delete, Enter), so the system keyboard never opens. The `/` key is greyed out in drills without fractions or sequences, and letter sequences still use the phone keyboard. To use the phone keyboard everywhere, tap "Keyboard: app keypad" on the screen before a run; the choice is saved on that device.

## Your data

Saved in the browser's localStorage (keys starting with `qm.`). Use Progress → Export to save a JSON backup and Import to restore it on another computer or after moving to a server.

## Files

- `index.html` – page and Tricks content
- `css/style.css` – styles (follows your system light/dark mode)
- `js/generators.js` – question generators, multiple-choice options, answer checking
- `js/presets.js` – levels, topic levels and firm simulations (edit here to add or change presets)
- `js/evaluation.js` – Math4Speed-format questions and percentile table
- `js/app.js` – screens and the timed session engine
- `progress/progress.js` – ranks, bests, streaks, history, backup
