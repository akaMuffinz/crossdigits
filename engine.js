// ---- CrossDigits engine: puzzle model, generator, solvers ----
const Engine = (() => {
  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const MIN = 3, MAX = 8;
  // Most entries of each long length in 11x11 and 13x13 grids (book pages: 4-6 sixes, 2-4 sevens, no eights;
  // eights come in symmetric pairs, so 2 means at most one pair)
  const CAP = { 6: 6, 7: 4, 8: 2 };

  // Find runs of white cells. Returns list of {dir, r, c, len, cells:[idx]}
  function findRuns(black, N, minLen = 1) {
    const runs = [];
    for (const dir of ['A', 'D']) for (let i = 0; i < N; i++) {
      let start = -1;
      for (let j = 0; j <= N; j++) {
        const r = dir === 'A' ? i : j, c = dir === 'A' ? j : i;
        const w = j < N && !black[r * N + c];
        if (w && start < 0) start = j;
        if (!w && start >= 0) {
          const len = j - start;
          if (len >= minLen) {
            const cells = [];
            for (let k = start; k < j; k++) cells.push(dir === 'A' ? i * N + k : k * N + i);
            runs.push({ dir, r: dir === 'A' ? i : start, c: dir === 'A' ? start : i, len, cells });
          }
          start = -1;
        }
      }
    }
    return runs;
  }

  function connected(black, N) {
    const start = black.findIndex(b => !b); if (start < 0) return false;
    const seen = new Uint8Array(N * N), st = [start]; seen[start] = 1; let n = 1;
    while (st.length) { const x = st.pop(), r = Math.floor(x / N), c = x % N;
      for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) { const rr = r + dr, cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue; const y = rr * N + cc;
        if (!black[y] && !seen[y]) { seen[y] = 1; n++; st.push(y); } } }
    return n === black.filter(b => !b).length;
  }

  // Symmetric block pattern, built by simulated annealing so it looks like the puzzle books:
  //  - every white cell is in an across AND a down entry of 3..9 digits (hard rule)
  //  - blocks are mostly single squares or short bars scattered through the middle,
  //    not big black chunks along the edges
  //  - the mix of entry lengths is close to the book's (lots of 3s and 4s, a few long ones)
  const TARGET = { 3: .32, 4: .35, 5: .17, 6: .09, 7: .06, 8: .01 };  // counted from Steve's 4 book pages (244 entries)
  function patternCost(black, N, wantSingle) {
    const runs = findRuns(black, N);
    let hard = 0; const hist = {};
    for (const r of runs) {
      if (r.len < MIN) hard += 3 - r.len + 1;
      else if (r.len > MAX) hard += r.len - MAX;
      else hist[r.len] = (hist[r.len] || 0) + 1;
    }
    // caps on long entries for the big grids; smaller grids keep Steve's 4-and-4 cap on 7s and 8s
    // bigger grids get proportionally more 6s; 7s and 8s stay capped at Steve's numbers
    const caps = N >= 11 ? { ...CAP, 6: Math.round(CAP[6] * N * N / 169) } : { 7: 4, 8: 4 };
    for (const L in caps) if ((hist[L] || 0) > caps[L]) hard += hist[L] - caps[L];
    const total = runs.length || 1;
    let shape = 0;
    for (let L = 3; L <= MAX; L++) shape += Math.abs((hist[L] || 0) / total - (TARGET[L] || 0));
    let edge = 0, clump = 0, blacks = 0;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (!black[r * N + c]) continue; blacks++;
      if (r === 0 || c === 0 || r === N - 1 || c === N - 1) edge++;
      let nb = 0;
      if (r > 0 && black[(r - 1) * N + c]) nb++; if (r < N - 1 && black[(r + 1) * N + c]) nb++;
      if (c > 0 && black[r * N + c - 1]) nb++; if (c < N - 1 && black[r * N + c + 1]) nb++;
      if (nb >= 2) clump++;
      if (nb >= 3) clump += 2;
      if (r < N - 1 && c < N - 1 && black[r * N + c + 1] && black[(r + 1) * N + c] && black[(r + 1) * N + c + 1]) clump += 6; // no 2x2 chunks
    }
    const ratio = blacks / (N * N), lo = N >= 11 ? 0.15 : 0.13, hi = N >= 11 ? 0.20 : 0.17;
    const dens = ratio < lo ? (lo - ratio) * 40 : ratio > hi ? (ratio - hi) * 40 : 0;
    // medium puzzles start empty, so they need a length with only one entry as a way in
    const single = !wantSingle || Object.values(hist).some(v => v === 1) ? 0 : 3;
    return { cost: single + hard * 10 + shape * 55 + edge * 0.9 + clump * 1.5 + dens, hard };
  }
  function makePattern(N, rand, wantSingle) {
    for (let attempt = 0; attempt < 30; attempt++) {
      const black = new Uint8Array(N * N), half = Math.ceil(N * N / 2);
      const flip = i => { const v = black[i] ? 0 : 1; black[i] = v; black[N * N - 1 - i] = v; };
      for (let k = 0; k < Math.round(N * N * 0.09); k++) flip(Math.floor(rand() * half));
      let cur = patternCost(black, N, wantSingle), best = null, bestCost = Infinity;
      const iters = 60 * N * N;
      for (let it = 0; it < iters; it++) {
        const T = 1.2 * (1 - it / iters) + 0.02;
        const i = Math.floor(rand() * half); flip(i);
        const nxt = patternCost(black, N, wantSingle);
        if (nxt.cost <= cur.cost || rand() < Math.exp((cur.cost - nxt.cost) / T)) {
          cur = nxt;
          if (!cur.hard && cur.cost < bestCost && connected(black, N)) { bestCost = cur.cost; best = black.slice(); }
        } else flip(i);
      }
      if (best) return best;
    }
    return null;
  }

  // ---- solvers ----
  // puzzle: {N, black, slots:[{dir,r,c,len,cells}], bank:[string]}
  // state: grid digits (array, '' = empty), assign: slot -> bank index
  function fits(word, slot, grid) {
    for (let k = 0; k < slot.len; k++) { const g = grid[slot.cells[k]]; if (g && g !== word[k]) return false; }
    return true;
  }

  // Count solutions up to `limit` by backtracking (MRV).
  function countSolutions(p, limit = 2, givens = {}) {
    const grid = Array(p.N * p.N).fill(''), used = new Uint8Array(p.bank.length);
    const filled = new Int32Array(p.slots.length).fill(-1);
    const byLen = {}; p.bank.forEach((w, i) => (byLen[w.length] ||= []).push(i));
    let count = 0, nodes = 0;
    const place = (s, w) => { const prev = []; p.slots[s].cells.forEach((x, k) => { prev.push(grid[x]); grid[x] = p.bank[w][k]; }); used[w] = 1; filled[s] = w; return prev; };
    const unplace = (s, w, prev) => { p.slots[s].cells.forEach((x, k) => grid[x] = prev[k]); used[w] = 0; filled[s] = -1; };
    for (const s in givens) place(+s, givens[s]);
    (function rec() {
      if (count >= limit || ++nodes > 2e6) return;
      let best = -1, bestC = null;
      for (let s = 0; s < p.slots.length; s++) {
        if (filled[s] >= 0) continue;
        const c = byLen[p.slots[s].len].filter(w => !used[w] && fits(p.bank[w], p.slots[s], grid));
        if (!c.length) return;
        if (!bestC || c.length < bestC.length) { best = s; bestC = c; if (c.length === 1) break; }
      }
      if (best < 0) { count++; return; }
      for (const w of bestC) { const prev = place(best, w); rec(); unplace(best, w, prev); if (count >= limit) return; }
    })();
    return nodes > 2e6 ? -1 : count;
  }

  // One forced move a person can spot from the digits already written in:
  //  - slot single: only one unused number of that length fits a slot
  //  - number single: an unused number fits only one empty slot
  // placed: slot -> bank index. Returns {slot, word, why} or null.
  function findMove(p, placed) {
    const grid = Array(p.N * p.N).fill(''), used = new Set(Object.values(placed));
    for (const s in placed) p.slots[s].cells.forEach((x, k) => grid[x] = p.bank[placed[s]][k]);
    const where = {};
    for (let s = 0; s < p.slots.length; s++) {
      if (placed[s] !== undefined) continue;
      const c = [];
      p.bank.forEach((w, i) => { if (!used.has(i) && w.length === p.slots[s].len && fits(w, p.slots[s], grid)) c.push(i); });
      if (c.length === 1) return { slot: s, word: c[0], why: 'slot' };
      c.forEach(i => (where[i] ||= []).push(s));
    }
    for (const i in where) if (where[i].length === 1) return { slot: where[i][0], word: +i, why: 'number' };
    return null;
  }

  function logicSolve(p, givens = {}) {
    const placed = { ...givens }; let steps = 0, m;
    while ((m = findMove(p, placed))) { placed[m.slot] = m.word; steps++; }
    const solved = Object.keys(placed).length === p.slots.length && p.slots.every((_, s) => placed[s] === p.solution[s]);
    return { solved, steps };
  }

  // Harder logic ("shared digits"): a number stays possible for an entry only if, at every
  // crossing, some number still possible for the crossing entry agrees on that digit.
  // Combined with the simple singles, this narrows every entry down. Returns one entry
  // that ends up with a single possible number, or null.
  function deepForced(p, placed) {
    const S = p.slots.length, used = new Set(Object.values(placed));
    const cand = p.slots.map((sl, s) => placed[s] !== undefined ? new Set([placed[s]]) :
      new Set(p.bank.map((w, i) => i).filter(i => !used.has(i) && p.bank[i].length === sl.len)));
    const cross = p.cross || (p.cross = (() => {
      const cr = p.slots.map(() => []), at = {};
      p.slots.forEach((sl, s) => sl.cells.forEach((x, k) => (at[x] ||= []).push([s, k])));
      for (const x in at) if (at[x].length === 2) { const [[a, i], [b, j]] = at[x]; cr[a].push([i, b, j]); cr[b].push([j, a, i]); }
      return cr; })());
    let changed = true;
    while (changed) {
      changed = false;
      for (let s = 0; s < S; s++) for (const [i, t, j] of cross[s]) {
        const digits = new Set([...cand[t]].map(w => p.bank[w][j]));
        for (const w of [...cand[s]]) if (!digits.has(p.bank[w][i])) { cand[s].delete(w); changed = true; }
      }
      for (let s = 0; s < S; s++) if (cand[s].size === 1) { const w = [...cand[s]][0];
        for (let t = 0; t < S; t++) if (t !== s && cand[t].delete(w)) changed = true; }
      const where = {}; cand.forEach((c, s) => c.forEach(w => (where[w] ||= []).push(s)));
      for (const w in where) if (where[w].length === 1) { const c = cand[where[w][0]];
        if (c.size > 1) { c.clear(); c.add(+w); changed = true; } }
      if (cand.some(c => c.size === 0)) return null;
    }
    // prefer the entry with the most digits already filled in (easiest to see)
    let best = null, bestFilled = -1;
    for (let s = 0; s < S; s++) if (placed[s] === undefined && cand[s].size === 1) {
      const f = p.slots[s].cells.filter(x => p.slots.some((o, t) => t !== s && placed[t] !== undefined && o.cells.includes(x))).length;
      if (f > bestFilled) { bestFilled = f; best = { slot: s, word: [...cand[s]][0], why: 'cross' }; }
    }
    return best;
  }

  // Solve like a person: simple steps whenever possible, the shared-digits step only when stuck.
  // Returns {solved, deep}: deep = how many times the harder step was needed.
  function grade(p, givens = {}) {
    const placed = { ...givens }; let deep = 0, m;
    while (Object.keys(placed).length < p.slots.length) {
      m = findMove(p, placed);
      if (!m) { m = deepForced(p, placed); if (!m) break; deep++; }
      placed[m.slot] = m.word;
    }
    const solved = p.slots.every((_, s) => placed[s] === p.solution[s]);
    return { solved, deep };
  }

  // level: 'easy'  -> one starter number, solvable with simple steps
  //        'medium'-> starts empty, solvable with simple steps
  //        'hard'  -> starts empty, needs the shared-digits step
  // Deterministic per seed; if one random stream gives up, move on to the next.
  // digits: optional string of allowed digits (themed weeks), e.g. '123456789' for no zeros
  function generate(seed, N = 13, level = 'easy', digits = '0123456789') {
    for (let k = 0; k < 6; k++) { const p = generateOnce(seed + k * 7919, N, level, digits); if (p) { p.seed = seed; return p; } }
    return null;
  }
  // ---- pattern library (patterns.js, built by tools/make-patterns.js) ----
  const LIB = typeof CD_PATTERNS !== 'undefined' ? CD_PATTERNS
    : (typeof require !== 'undefined' ? (() => { try { return require('./patterns.js'); } catch { return {}; } })() : {});
  // top half of the cells (the rest mirrors it), 4 cells per hex digit
  function encodePattern(black, N) {
    const half = Math.ceil(N * N / 2); let s = '';
    for (let i = 0; i < half; i += 4) { let v = 0; for (let k = 0; k < 4; k++) if (i + k < half && black[i + k]) v |= 8 >> k; s += v.toString(16); }
    return s;
  }
  function decodePattern(code, N) {
    const black = new Uint8Array(N * N), half = Math.ceil(N * N / 2);
    for (let i = 0; i < half; i++) if (parseInt(code[i >> 2], 16) & (8 >> (i & 3))) { black[i] = 1; black[N * N - 1 - i] = 1; }
    return black;
  }
  // a stored pattern, turned or flipped one of 8 ways (each keeps the 180-degree symmetry) for variety
  function libraryPattern(N, rand) {
    const list = LIB[N]; if (!list || !list.length) return null;
    const src = decodePattern(list[Math.floor(rand() * list.length)], N), t = Math.floor(rand() * 8);
    const black = new Uint8Array(N * N);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      let rr = t & 4 ? c : r, cc = t & 4 ? r : c;
      if (t & 1) rr = N - 1 - rr; if (t & 2) cc = N - 1 - cc;
      black[rr * N + cc] = src[r * N + c];
    }
    return black;
  }
  function generateOnce(seed, N, level, digits) {
    const rand = rng(seed);
    for (let attempt = 0; attempt < 12; attempt++) {
      const black = libraryPattern(N, rand) || makePattern(N, rand, false); if (!black) continue;
      const slots = findRuns(black, N, 2);
      for (let fill = 0; fill < 25; fill++) { // several digit fills per pattern
        const p = tryFill(black, slots, N, rand, seed, level, digits);
        if (p) { p.attempts = attempt + 1; return p; }
      }
    }
    return null;
  }
  function tryFill(black, slots, N, rand, seed, level, digits = '0123456789') {
    const sol = Array(N * N).fill('');
    black.forEach((b, i) => { if (!b) sol[i] = digits[Math.floor(rand() * digits.length)]; });
    const answers = slots.map(s => s.cells.map(x => sol[x]).join(''));
    if (new Set(answers).size !== answers.length) return null;
    const bank = [...answers].sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
    const p = { N, black: Array.from(black), slots, bank, seed, level, givens: {} };
    p.solution = answers.map(a => bank.indexOf(a));
    // easy: simple steps only once one starter number is in (p.givens; the app places it only if the
    //       player turns on 'Start with one number placed'), and at most one harder step without it
    // medium: starts empty, the harder step needed at most twice (usually just to get going)
    // hard: starts empty, the harder step needed three or more times
    if (level !== 'easy') {
      const g = grade(p);
      if (!g.solved) return null;
      const split = N <= 9 ? 2 : 3;   // small grids have fewer places to need the harder step
      if (level === 'medium' && g.deep >= split) return null;
      if (level === 'hard' && g.deep < split) return null;
    } else {
      // the starting number is an opt-in setting, so easy must also work from an empty grid:
      // at most one harder step to get going (two on the big grids), then simple steps
      const g = grade(p);
      if (!g.solved || g.deep > (N >= 15 ? 2 : 1)) return null;
      const simple = logicSolve(p).solved;
      const order = slots.map((_, i) => [i, slots[i].len + rand()]).sort((a, b) => b[1] - a[1]).map(a => a[0]);
      const s = simple ? order[0] : order.find(s => logicSolve(p, { [s]: p.solution[s] }).solved);
      if (s === undefined) return null;
      p.givens = { [s]: p.solution[s] };
    }
    // one solution even with nothing placed (givens only ever narrow it further)
    if (countSolutions(p, 2) !== 1) return null;
    return p;
  }
  return { makePattern, encodePattern, decodePattern, libraryPattern, rng, generate, countSolutions, logicSolve, deepForced, grade, findMove, findRuns };
})();
if (typeof module !== 'undefined') module.exports = Engine;
