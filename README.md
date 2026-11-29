# CrossDigits

A daily number fill-in puzzle. Every number in the bank goes into the grid exactly once, and you work out where each one goes from the digits it shares with the numbers that cross it.

## Play

Open the site, or install it from your browser:

- **iPhone / iPad (Safari):** Share button, then **Add to Home Screen**.
- **Android (Chrome):** menu, then **Install app** (or use the Install button in Settings).
- **Computer (Chrome / Edge):** the install icon in the address bar, or the Install button in Settings.

Once installed it works offline. Progress, streaks and stats are saved on the device.

## What's in it

- Daily 13×13 puzzle (easy on Mon and Tue, medium on Wed and Thu, hard Fri and Sat), a bigger 15×15 hard one on Sundays, plus a daily 7×7 Mini
- Practice puzzles in 7×7, 9×9, 11×11, 13×13, XL 15×15 and (on computer-size screens) XXL 17×17, at three levels
- Weekly themes, streaks, stats, a past-puzzles calendar and achievements
- Pencil marks, hints, a Check button, and a guided tutorial

## How it's built

Plain HTML, CSS and JavaScript with no build step.

| File | What it does |
| --- | --- |
| `index.html` | The whole app: layout, styles and game logic |
| `engine.js` | Puzzle generator, solver and difficulty grading (also runs in Node) |
| `patterns.js` | Ready-made grid shapes for 11×11 and up (rebuild with `node tools/make-patterns.js`) |
| `sw.js` | Service worker that caches the app for offline play |
| `manifest.webmanifest`, `icons/` | Lets browsers install it as an app |
| `test/` | Node tests for the generator |

Every puzzle comes from a seed, so the same date always gives the same daily puzzle on every device. Making a puzzle takes three steps:

1. **Grid shape.** A symmetric pattern of black squares where every entry is 3 to 8 digits long. On 11×11 and up there are at most four 7-digit and two 8-digit entries, plus a 6-digit cap that grows with the grid, matching the mix in printed Fill-In Numbers books. Finding a good shape takes seconds on the big grids, so shapes for 11×11 and up come ready-made from `patterns.js`, turned or flipped one of 8 ways. 7×7 and 9×9 shapes are made live.
2. **Digits.** Random digits fill the grid, and the generator checks that the puzzle has exactly one solution.
3. **Difficulty.** Each puzzle is graded by how many times you need the "shared digits" step.

Run the tests with `node --test test/*.test.js`. To try it locally, run `python3 -m http.server` in this folder and open http://localhost:8000.

When you change any app file, bump `VERSION` in `sw.js` so installed copies pick up the update.

## Hosting

Pushes to `main` run the tests and publish the site with GitHub Pages (`.github/workflows/pages.yml`).
