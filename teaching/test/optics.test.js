// Tests for lib/optics.js. Run from the docs folder with `node --test teaching/test/`.
import test from "node:test";
import assert from "node:assert/strict";
import {
  EXACT, PARAXIAL, planoConvex, thinLens, semiApertureForFNumber, traceRay, heightAt, axisCrossing,
  paraxialFocus, effectiveFocalLength, longitudinalError, longitudinalOrders, longitudinalCurve, rayFan, spotDiagram,
  rmsRadius, bestFocus, surfaceSag, lensOutline, bendingPoint,
} from "../lib/optics.js";

// The spherical-aberration page's lens: f = 100 mm, n = 1.5168 (so R = 51.68 mm), 5 mm thick,
// convex side to the light, at F/4 (marginal ray at 12.5 mm).
const lens = planoConvex({ f: 100, n: 1.5168, thickness: 5 });
const edge = semiApertureForFNumber(100, 4);

// The page's stages: each removes one more term, in this order.
const STAGES = [
  { name: "paraxial thin lens", lens: thinLens(100), approx: PARAXIAL, error: 0 },
  { name: "real plano-convex", lens, approx: EXACT, error: -1.73 },
  { name: "sine removed", lens, approx: { sine: true }, error: -0.50 },
  { name: "+ sag removed", lens, approx: { sine: true, sag: true }, error: -1.51 },
  { name: "+ tilt removed", lens, approx: { sine: true, sag: true, tilt: true }, error: -0.51 },
  { name: "+ tan removed", lens, approx: PARAXIAL, error: 0 },
];

const close = (actual, expected, tol, what) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${what}: ${actual} is not within ${tol} of ${expected}`);

test("lens has R = 51.68 mm and a paraxial focus 100 mm behind its principal plane", () => {
  close(1 / lens.surfaces[0].c, 51.68, 1e-12, "R");
  close(edge, 12.5, 0, "edge height");
  // Flat back face: back focal length f - t/n from the back vertex.
  close(paraxialFocus(lens), 5 + 100 - 5 / 1.5168, 1e-9, "paraxial focus");
  close(paraxialFocus(thinLens(100)), 100, 1e-12, "thin lens focus");
});

test("each stage's marginal-ray error matches the page's table (to 0.01 mm)", () => {
  for (const s of STAGES) close(longitudinalError(edge, s.lens, s.approx), s.error, 0.005, s.name);
});

test("the last stage and the thin lens have no aberration at any height", () => {
  for (const s of [STAGES[0], STAGES[5]]) {
    for (const h of [0.01, 1, 5, 10, 12.5, 20]) close(longitudinalError(h, s.lens, s.approx), 0, 1e-10, s.name);
  }
});

test("small heights give f = 100 mm in every stage", () => {
  for (const s of STAGES) close(effectiveFocalLength(1e-4, s.lens, s.approx), 100, 1e-6, s.name);
});

test("halving the height cuts the fan error ~8x and the longitudinal error ~4x (third order)", () => {
  for (const s of STAGES.slice(1, 5)) {
    const zFocus = paraxialFocus(s.lens);
    const fan = (h) => heightAt(traceRay(h, s.lens, s.approx), zFocus);
    const fanRatio = fan(edge) / fan(edge / 2);
    const lsaRatio = longitudinalError(edge, s.lens, s.approx) / longitudinalError(edge / 2, s.lens, s.approx);
    close(fanRatio, 8, 0.5, `${s.name} fan ratio`);
    close(lsaRatio, 4, 0.25, `${s.name} longitudinal ratio`);
  }
});

// Independent check of the real lens against Optiland: a one-off script traced the same lens
// (EPD 25 mm, IdealMaterial n = 1.5168, first vertex at z = 0) on 12 Dec 2026 and recorded each
// ray's height at the flat back face and where it then crosses the axis.
const OPTILAND = [
  { h: 12.5, yBack: 12.207689010821, zCross: 99.974848979278 },
  { h: 9.375, yBack: 9.115624943805, zCross: 100.738757704702 },
  { h: 6.25, yBack: 6.058514804025, zCross: 101.277116278554 },
  { h: 3.125, yBack: 3.023791845991, zCross: 101.597314030741 },
  { h: 0.125, yBack: 0.120879598357, zCross: 101.703416644060 },
];

test("the real lens agrees with Optiland", () => {
  for (const { h, yBack, zCross } of OPTILAND) {
    const ray = traceRay(h, lens, EXACT);
    close(ray.y, yBack, 1e-9, `height at back face, h = ${h}`);
    close(axisCrossing(ray), zCross, 1e-9, `axis crossing, h = ${h}`);
  }
});

test("rays that miss the sphere, pass beyond the lens's edge or are totally reflected give null", () => {
  assert.equal(traceRay(60, lens), null); // above the sphere's radius
  assert.equal(traceRay(30, lens), null); // the curved face is 5 mm deep at h = 21.6 mm
  assert.ok(traceRay(21, lens));
  // Flat face first, 20 mm thick: the curved back face reflects rays above R / n = 34 mm.
  const flatFirst = planoConvex({ f: 100, n: 1.5168, thickness: 20, flatFirst: true });
  assert.ok(traceRay(33, flatFirst));
  assert.equal(traceRay(35, flatFirst), null);
});

test("a tilted ray through the sphere is consistent with the sag and tan flags off", () => {
  // The first surface point lies on the sphere: c (z^2 + y^2) - 2 z = 0.
  const ray = traceRay(10, lens, EXACT, { angle: 0.05 });
  const { z, y } = ray.points[1];
  close(lens.surfaces[0].c * (z * z + y * y) - 2 * z, 0, 1e-12, "on the sphere");
  close((y - 10) / z, Math.tan(0.05), 1e-12, "travelled along tan u");
});

test("plot helpers: curve, fan, spot and best focus", () => {
  const curve = longitudinalCurve(lens, EXACT, edge, 10);
  assert.equal(curve.length, 11);
  assert.deepEqual(curve[0], { h: 0, pupil: 0, dz: 0 });
  close(curve[10].dz, longitudinalError(edge, lens), 1e-12, "curve end");

  const zFocus = paraxialFocus(lens);
  const fan = rayFan(lens, EXACT, edge, zFocus, 10);
  assert.equal(fan.length, 21);
  close(fan[0].pupil, -1, 1e-12, "fan start");
  close(fan[0].ey, -fan[20].ey, 1e-12, "fan is odd");
  close(fan[10].ey, 0, 1e-12, "centre ray on axis");

  const spot = spotDiagram(lens, EXACT, edge, zFocus, 4);
  assert.equal(spot.length, 1 + 6 * (1 + 2 + 3 + 4));
  const outer = spot.at(-1);
  close(Math.hypot(outer.x, outer.y), Math.abs(fan[20].ey), 1e-12, "edge of spot = edge of fan");

  // Best focus lies between the marginal ray's crossing and the paraxial focus, and beats nearby planes.
  const zBest = bestFocus(lens, EXACT, edge);
  assert.ok(zBest > zFocus + longitudinalError(edge, lens) && zBest < zFocus);
  const rms = (z) => rmsRadius(spotDiagram(lens, EXACT, edge, z));
  assert.ok(rms(zBest) < rms(zBest - 0.01) && rms(zBest) < rms(zBest + 0.01));
  close(bestFocus(lens, PARAXIAL, edge), zFocus, 1e-9, "paraxial best focus");
});

test("drawing helpers: sag, outline, thin lens position and the principal plane", () => {
  const c = lens.surfaces[0].c;
  close(surfaceSag(c, 12.5), 51.68 - Math.sqrt(51.68 ** 2 - 12.5 ** 2), 1e-12, "sag");
  assert.equal(surfaceSag(0, 5), 0);
  const outline = lensOutline(lens, 18, 10);
  assert.equal(outline.length, 22);
  close(outline[0].z, surfaceSag(c, 18), 1e-12, "outline starts on the curved face");
  close(outline.at(-1).z, 5, 0, "and ends on the flat back");
  close(paraxialFocus(thinLens(100, 1.7)), 101.7, 1e-12, "a thin lens away from z = 0");
  // Paraxially every ray bends on one plane, t (1 - 1/n) inside this lens; the real marginal ray does not.
  for (const h of [1, 6, 12.5]) {
    close(bendingPoint(h, traceRay(h, lens, PARAXIAL)), 5 * (1 - 1 / 1.5168), 1e-9, `principal plane, h = ${h}`);
  }
  assert.ok(bendingPoint(edge, traceRay(edge, lens)) > 2.5);
});

test("the longitudinal error split by order", () => {
  // Values the page's text quotes (stage 2, Higher orders).
  const at = (N) => longitudinalOrders(semiApertureForFNumber(100, N), lens);
  const f4 = at(4);
  close(f4.third, -1.699, 1e-3, "third order at F/4");
  close(f4.fifth, -0.029, 1e-3, "fifth order at F/4");
  close(f4.third + f4.fifth + f4.higher, longitudinalError(edge, lens), 1e-12, "the parts add up");
  close(f4.third / f4.total, 0.98, 0.005, "third order is 98% at F/4");
  const f23 = at(2.3);
  close(f23.total, -5.44, 0.01, "total at F/2.3");
  close(f23.fifth / f23.total, 0.05, 0.005, "fifth order is about 5% at F/2.3");
  // Third order goes as h^2 and fifth as h^4.
  close(at(8).third * 4, f4.third, 1e-9, "third order quarters at half the height");
  close(at(8).fifth * 16, f4.fifth, 1e-9, "fifth order drops 16 times");
});
