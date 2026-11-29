const test = require('node:test');
const assert = require('node:assert');
const Engine = require('../engine.js');

const cases = [[7, 'easy'], [9, 'medium'], [11, 'hard'], [13, 'easy'], [13, 'medium'], [15, 'hard'], [17, 'medium']];

for (const [N, level] of cases) {
  test(`${N}x${N} ${level} puzzle is valid and has one solution`, () => {
    const p = Engine.generate(20261128, N, level);
    assert.ok(p, 'generator returned a puzzle');
    for (const s of p.slots) {
      assert.ok(s.len >= 3 && s.len <= 8, 'entries are 3 to 8 digits');
    }
    const caps = N >= 11 ? { 6: Math.round(6 * N * N / 169), 7: 4, 8: 2 } : { 7: 4, 8: 4 };
    for (const len in caps) {
      assert.ok(p.slots.filter(s => s.len === +len).length <= caps[len], `at most ${caps[len]} entries of ${len} digits`);
    }
    assert.strictEqual(new Set(p.bank).size, p.bank.length, 'every number in the bank is different');
    for (let i = 0; i < N * N; i++) {
      assert.strictEqual(p.black[i], p.black[N * N - 1 - i], 'pattern is symmetric');
    }
    assert.strictEqual(Engine.countSolutions(p, 2, p.givens), 1, 'exactly one solution');
  });
}

test('the same seed gives the same puzzle', () => {
  const a = Engine.generate(42, 9, 'easy'), b = Engine.generate(42, 9, 'easy');
  assert.deepStrictEqual(a.bank, b.bank);
});

test('every stored pattern follows the grid rules', () => {
  const lib = require('../patterns.js');
  for (const N in lib) {
    const n = +N, caps = { 6: Math.round(6 * n * n / 169), 7: 4, 8: 2 };
    assert.ok(lib[N].length >= 50, `${N}x${N} library has enough patterns`);
    for (const code of lib[N]) {
      const black = Engine.decodePattern(code, n);
      assert.strictEqual(Engine.encodePattern(black, n), code);
      const runs = Engine.findRuns(black, n);
      for (const r of runs) assert.ok(r.len >= 3 && r.len <= 8, `${N}x${N} ${code}: run of ${r.len}`);
      for (const L in caps) assert.ok(runs.filter(r => r.len === +L).length <= caps[L], `${N}x${N} ${code}: too many ${L}s`);
    }
  }
});
