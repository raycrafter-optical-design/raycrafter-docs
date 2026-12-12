// Tests for lib/scale.js. Run from the docs folder with `node --test teaching/test/`.
import test from "node:test";
import assert from "node:assert/strict";
import { LinearScale, niceCeil, niceTicks, formatTick, formatNumber } from "../lib/scale.js";

test("LinearScale maps and inverts, including a flipped range", () => {
  const s = new LinearScale([-1, 1], [200, 0]);
  assert.equal(s.map(-1), 200);
  assert.equal(s.map(0.5), 50);
  assert.equal(s.invert(50), 0.5);
});

test("niceCeil rounds up to 1, 2, 2.5 or 5 times a power of ten", () => {
  assert.deepEqual([0.9, 1, 1.1, 2.2, 3, 7, 0.013, 230].map(niceCeil), [1, 1, 2, 2.5, 5, 10, 0.02, 250]);
  assert.equal(niceCeil(0), 0);
  assert.equal(niceCeil(-3), 5);
});

test("niceTicks gives round values inside the interval, with an exact zero", () => {
  assert.deepEqual(niceTicks(-1, 1, 4).ticks, [-1, -0.5, 0, 0.5, 1]);
  const { step, ticks } = niceTicks(-0.3, 0.7, 5);
  assert.equal(step, 0.2);
  assert.ok(ticks.includes(0));
  assert.ok(ticks.every((t) => t >= -0.3 && t <= 0.7 + 1e-12));
});

test("tick and number labels use a real minus sign and the step's decimals", () => {
  assert.equal(formatTick(-0.25, 0.25), "−0.25");
  assert.equal(formatTick(100, 50), "100");
  assert.equal(formatTick(0.5, 0.5), "0.5");
  assert.equal(formatNumber(-0.0001, 2), "0.00");
  assert.equal(formatNumber(-1.729, 2), "−1.73");
});
