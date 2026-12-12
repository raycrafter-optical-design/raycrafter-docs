// Scales and tick marks: pure functions, no DOM, tested in test/scale.test.js.

/** A linear map from a data interval (domain) to a pixel interval (range), and back. */
export class LinearScale {
  constructor([d0, d1], [r0, r1]) {
    this.domain = [d0, d1];
    this.range = [r0, r1];
    this.k = (r1 - r0) / (d1 - d0);
  }

  /** Pixel position of a data value. */
  map(v) {
    return this.range[0] + (v - this.domain[0]) * this.k;
  }

  /** Data value at a pixel position. */
  invert(p) {
    return this.domain[0] + (p - this.range[0]) / this.k;
  }
}

/** The "nice" number (1, 2, 2.5 or 5 times a power of ten) at or above |x|. */
export function niceCeil(x) {
  const a = Math.abs(x);
  if (a === 0) return 0;
  const p = 10 ** Math.floor(Math.log10(a));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= a * (1 - 1e-12)) return m * p;
  return 10 * p;
}

/**
 * Tick positions for an axis from min to max: about `count` evenly spaced round values that lie
 * inside the interval. Returns { step, ticks }.
 */
export function niceTicks(min, max, count = 5) {
  const step = niceCeil((max - min) / Math.max(count, 1));
  const first = Math.ceil(min / step - 1e-9) * step;
  const ticks = [];
  for (let v = first; v <= max + step * 1e-9; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return { step, ticks };
}

/** A tick label with as many decimals as the step needs (0.25 -> 2, 5 -> 0). */
export function formatTick(v, step) {
  let decimals = 0;
  while (decimals < 8 && Math.abs(Math.round(step * 10 ** decimals) - step * 10 ** decimals) > 1e-6) decimals++;
  return formatNumber(v, decimals);
}

/** A number for text, with a real minus sign and `decimals` places. */
export function formatNumber(v, decimals = 2) {
  const s = v.toFixed(decimals);
  return (Number(s) === 0 ? s.replace("-", "") : s).replace("-", "−");
}
