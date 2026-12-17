// The spherical-aberration page: its six stages and the wiring between the controls, the bench,
// the plots and the diagrams. Everything reusable is in lib/; the words are in the HTML.

import {
  EXACT, PARAXIAL, planoConvex, thinLens, semiApertureForFNumber, traceRay, heightAt, axisCrossing,
  paraxialFocus, longitudinalCurve, longitudinalOrders, rayFan, spotDiagram, rmsRadius, bestFocus, lensOutline, bendingPoint,
} from "./lib/optics.js";
import { Bench } from "./lib/bench.js";
import { SpotDiagram, RayFan, LongitudinalAberration, ContributionBars, FunctionPlot, StackedBars } from "./lib/plots.js";
import { StageBar } from "./lib/stages.js";
import { niceCeil, formatNumber } from "./lib/scale.js";
import {
  thinLensDiagram, rayFanDiagram, longitudinalDiagram, fourTermsDiagram, refractionDiagram, sagDiagram, tiltDiagram, slopeDiagram, bendingDiagram,
} from "./lib/diagrams.js";

// ---------------------------------------------------------------------------------------------
// The lens and the stages
// ---------------------------------------------------------------------------------------------

const F = 100;
const N_GLASS = 1.5168;
const THICKNESS = 5;
const SEMI_DIAMETER = 18; // drawn size of the lens: room for F/3
const REAL = planoConvex({ f: F, n: N_GLASS, thickness: THICKNESS });
const R = 1 / REAL.surfaces[0].c;
const Z_FOCUS = paraxialFocus(REAL);
// Stage 1's thin lens sits at the real lens's principal plane, so all six share one focus.
const Z_PRINCIPAL = bendingPoint(1, traceRay(1, REAL, PARAXIAL));
const THIN = thinLens(F, Z_PRINCIPAL);

// The order the terms are removed in, largest first (as Rob chose).
const TERMS = ["sine", "sag", "tilt", "tan"];
const TERM_NAMES = { sine: "sine", sag: "sag", tilt: "tilt", tan: "tan" };

const STAGES = [
  { label: "Paraxial lens", title: "A paraxial thin lens", lens: THIN, approx: PARAXIAL,
    caption: "A perfect thin lens: every ray meets at the focus." },
  { label: "Real lens", title: "A real plano-convex lens", lens: REAL, approx: EXACT,
    caption: "The same focal length in glass: the outer rays cross early. That is spherical aberration." },
  ...TERMS.map((term, k) => {
    const removed = TERMS.slice(0, k + 1);
    const approx = Object.fromEntries(TERMS.map((t) => [t, removed.includes(t)]));
    const words = {
      sine: ["− sine", "Snell's sine removed: n i = n′ i′", "Refraction without the sine: the biggest term goes."],
      sag: ["− sag", "The depth of the surface removed", "Rays bend on a flat plane: the error grows, because the sag was cancelling the rest."],
      tilt: ["− tilt", "The tilt made proportional to height", "The face tilts by h/R, not arcsin(h/R)."],
      tan: ["− tan", "Slope taken as the angle", "Rays travel with slope u, not tan u: no aberration left. This is stage 1's lens."],
    }[term];
    return { label: words[0], title: words[1], caption: words[2], lens: REAL, approx, removed };
  }),
];

// ---------------------------------------------------------------------------------------------
// State and computing a stage
// ---------------------------------------------------------------------------------------------

// atBest: the image plane sits at the shown stage's best focus, and follows the aperture, until the
// user puts it somewhere else.
const state = { stage: 0, fNumber: 4, imagePlane: Z_FOCUS, atBest: true, overlay: false, byHeight: false };
// Rays drawn on the bench each side of the axis, and rings in the spot diagram: a multiple of it, so
// that every drawn ray has its own ring.
const RAYS_PER_SIDE = 5;
const SPOT_RINGS = 10;
const semiAperture = () => semiApertureForFNumber(F, state.fNumber);
const bestFocusOf = (stage) => bestFocus(stage.lens, stage.approx, semiAperture());

/** Everything the bench and plots need for one stage at the current aperture and an image plane. */
function compute(stage, imagePlane = state.imagePlane) {
  const a = semiAperture();
  const { lens, approx } = stage;
  const zEnd = Math.max(Z_FOCUS + 12, imagePlane + 6);
  const rays = [];
  for (let k = -RAYS_PER_SIDE; k <= RAYS_PER_SIDE; k++) {
    const h = (a * k) / RAYS_PER_SIDE;
    const ray = traceRay(h, lens, approx);
    if (!ray) continue;
    const edge = Math.abs(k) === RAYS_PER_SIDE;
    rays.push({
      points: [{ z: -25, y: h }, ...ray.points, { z: zEnd, y: heightAt(ray, zEnd) }],
      cls: k === 0 ? "ray chief" : edge ? "ray marginal" : "ray",
      label: k === 0 ? "chief ray, on the axis" : k === RAYS_PER_SIDE ? "marginal ray" : null,
      labelCls: k === 0 ? "chief" : "marginal",
    });
  }
  const marginalRay = traceRay(a, lens, approx);
  const ring = spotDiagram(lens, approx, a, imagePlane, SPOT_RINGS);
  const um = (v) => v * 1000;
  const spot = ring.map((p) => [um(p.x), um(p.y)]);
  return {
    rays,
    marginalError: axisCrossing(marginalRay) - Z_FOCUS,
    spot: spot.slice(0, spot.length - 60),
    spotEdge: spot.slice(spot.length - 60),
    rms: um(rmsRadius(ring)),
    fan: rayFan(lens, approx, a, imagePlane, 40).map((p) => [p.pupil, um(p.ey)]),
    lsa: longitudinalCurve(lens, approx, a, 40).map((p) => [p.dz, p.pupil]),
  };
}

/**
 * A stage's result with everything coloured by the ray's distance from the axis in the stop: the
 * bench's rays, and the same rays' points as groups for the spot diagram and the ray fan.
 */
function colourByHeight(result, stage) {
  const a = semiAperture();
  const cls = (k) => `by-height height-${Math.abs(k)}`;
  const spot = [...result.spot, ...result.spotEdge];
  const spotGroups = [];
  const fanGroups = [];
  for (let k = 0; k <= RAYS_PER_SIDE; k++) {
    // Ring r of the hexapolar sample is 6r points, after the centre and the rings inside it.
    const r = (k * SPOT_RINGS) / RAYS_PER_SIDE;
    const start = r === 0 ? 0 : 1 + 3 * r * (r - 1);
    spotGroups.push({ cls: cls(k), points: spot.slice(start, start + (6 * r || 1)) });
    const landing = heightAt(traceRay((a * k) / RAYS_PER_SIDE, stage.lens, stage.approx), state.imagePlane) * 1000;
    const p = k / RAYS_PER_SIDE;
    fanGroups.push({ cls: cls(k), points: k === 0 ? [[0, landing]] : [[-p, -landing], [p, landing]] });
  }
  const rays = result.rays.map((ray, j) => {
    const c = cls(j - RAYS_PER_SIDE);
    return { ...ray, cls: `ray ${c}`, labelCls: c };
  });
  return { ...result, rays, spotGroups, fanGroups };
}

/** The four contributions at this aperture: each term's step in marginal ray error as it is removed. */
function contributions() {
  const a = semiAperture();
  const errors = STAGES.slice(1).map((s) => axisCrossing(traceRay(a, s.lens, s.approx)) - Z_FOCUS);
  // errors[k] is stage k+2; removing term k changes it from errors[k] to errors[k+1].
  return TERMS.map((term, k) => ({ term, value: errors[k] - errors[k + 1], error: errors[k] }));
}

/** Plot ranges for this aperture, the same for every stage so sizes compare. */
function ranges() {
  const a = semiAperture();
  let fanMax = 0;
  let lsaMin = 0;
  let lsaMax = 0;
  for (const s of STAGES.slice(1)) {
    for (const p of rayFan(s.lens, s.approx, a, Z_FOCUS, 20)) fanMax = Math.max(fanMax, Math.abs(p.ey));
    for (const p of longitudinalCurve(s.lens, s.approx, a, 20)) {
      lsaMin = Math.min(lsaMin, p.dz);
      lsaMax = Math.max(lsaMax, p.dz);
    }
  }
  const lsaSpan = niceCeil(Math.max(-lsaMin, lsaMax) * 1.1);
  return {
    spot: niceCeil(fanMax * 1000 * 1.05),
    fan: niceCeil(fanMax * 1000 * 1.05),
    lsa: [lsaMin < 0 ? -lsaSpan : -lsaSpan * 0.25, lsaMax > 0 ? lsaSpan : lsaSpan * 0.25],
  };
}

// ---------------------------------------------------------------------------------------------
// The bench and the plots
// ---------------------------------------------------------------------------------------------

const $ = (id) => document.getElementById(id);

const bench = new Bench($("bench"), {
  onImagePlane: (z) => { state.imagePlane = z; state.atBest = false; updatePlots(); },
});
const plots = {
  spot: new SpotDiagram($("plot-spot")),
  fan: new RayFan($("plot-fan")),
  lsa: new LongitudinalAberration($("plot-lsa")),
};
// The contributions: beside the bench, and again in stage 2's notes, where they are explained.
const termsTitle = "Contributions to marginal ray error";
const termCharts = [
  new ContributionBars($("plot-terms"), { title: termsTitle }),
  new ContributionBars($("plot-terms-copy"), { title: termsTitle }),
];

let currentRanges = null;
function applyRanges() {
  currentRanges = ranges();
  plots.spot.setRange(currentRanges.spot);
  plots.fan.setRange(currentRanges.fan);
  plots.lsa.setRange(...currentRanges.lsa);
  const c = contributions();
  // One scale for all stages: every bar, with room for the numbers.
  const values = c.map((t) => t.value);
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const span = niceCeil((hi - lo) * 1.05 || 1);
  for (const w of termCharts) w.setRange(lo - span * 0.22, hi + span * 0.22, c.length);
}

function scene(stage, result) {
  const a = semiAperture();
  const isThin = stage.lens === THIN;
  const planes = [{ z: Z_FOCUS, cls: "key-plane", h: a * 0.45, label: "paraxial focus" }];
  if (stage.approx.sag && !isThin) planes.push({ z: 0, cls: "vertex-plane", h: SEMI_DIAMETER, label: "rays bend here" });
  return {
    lens: isThin ? { thin: { z: Z_PRINCIPAL, h: SEMI_DIAMETER } } : { outline: lensOutline(REAL, SEMI_DIAMETER) },
    stop: { z: isThin ? Z_PRINCIPAL : 0, h: a },
    rays: result.rays,
    planes,
    imagePlane: state.imagePlane,
    extent: { z0: -62, z1: Z_FOCUS + 14, y0: -SEMI_DIAMETER - 6, y1: SEMI_DIAMETER + 6 },
  };
}

/** The previous stage, if the overlay is on and this stage offers it (stages 4 to 6). */
function ghostStage() {
  return state.overlay && state.stage >= 3 ? STAGES[state.stage - 1] : null;
}

function updatePlots() {
  const stage = STAGES[state.stage];
  if (state.atBest) state.imagePlane = bestFocusOf(stage);
  let now = compute(stage);
  if (state.byHeight && state.stage === 1) now = colourByHeight(now, stage);
  // The previous stage is drawn as its own page shows it: at its best focus, unless the user has
  // placed the plane, when both share it.
  const ghostOf = ghostStage();
  const ghost = ghostOf ? compute(ghostOf, state.atBest ? bestFocusOf(ghostOf) : state.imagePlane) : null;

  const s = scene(stage, now);
  if (ghost) s.ghostRays = ghost.rays.map((r) => ({ ...r, cls: "ray", label: null }));
  bench.setScene(s);

  plots.spot.update({ points: now.spot, edge: now.spotEdge, ghost: ghost ? [...ghost.spot, ...ghost.spotEdge] : null,
    note: `RMS radius ${formatNumber(now.rms, 1)} µm`, groups: now.spotGroups });
  plots.fan.update({ fan: now.fan, ghost: ghost?.fan, groups: now.fanGroups });
  plots.lsa.update({ curve: now.lsa, ghost: ghost?.lsa });

  const c = contributions();
  const removed = state.stage === 0 ? TERMS : stage.removed ?? [];
  // Rows from the top: tan, tilt, sag, sine.
  const rows = [...c].reverse().map((t) => ({ label: TERM_NAMES[t.term], value: t.value, on: !removed.includes(t.term) }));
  for (const w of termCharts) w.update({ rows });

  $("readouts").innerHTML =
    `Marginal ray crosses <b>${formatNumber(now.marginalError, 2)} mm</b> from the paraxial focus` +
    ` · image plane at <b>${formatNumber(state.imagePlane - Z_FOCUS, 3)} mm</b>` +
    ` · RMS spot <b>${formatNumber(now.rms, 1)} µm</b>`;
}

function showStage(index) {
  state.stage = index;
  state.atBest = true; // every stage opens at its own best focus
  const stage = STAGES[index];
  $("stage-caption").innerHTML = `<b>Stage ${index + 1}: ${stage.title}.</b> ${stage.caption}`;
  for (const section of document.querySelectorAll("[data-stage]")) {
    section.hidden = Number(section.dataset.stage) !== index + 1;
  }
  $("overlay-label").hidden = index < 3;
  $("by-height-label").hidden = index !== 1;
  // A paraxial lens has no longitudinal aberration and no terms: stage 1 leaves them out.
  for (const id of ["plot-lsa", "plot-terms", "summary"]) $(id).hidden = index === 0;
  updatePlots();
  updateDiagramMarks();
}

// ---------------------------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------------------------

$("fit").addEventListener("click", () => bench.fit());
$("zoom-focus").addEventListener("click", () => {
  const e = Math.max(Math.abs(compute(STAGES[state.stage]).marginalError), 0.4);
  bench.zoomTo({ z0: Z_FOCUS - 1.6 * e, z1: Z_FOCUS + 0.5 * e, y0: -0.05, y1: 0.05 });
});
$("paraxial-focus").addEventListener("click", () => {
  state.imagePlane = Z_FOCUS;
  state.atBest = false;
  updatePlots();
});
$("best-focus").addEventListener("click", () => {
  state.atBest = true;
  updatePlots();
});
$("by-height").addEventListener("change", (event) => {
  state.byHeight = event.target.checked;
  updatePlots();
});
$("aperture").addEventListener("input", (event) => {
  state.fNumber = Number(event.target.value);
  $("aperture-value").textContent = `F/${state.fNumber.toFixed(1)}`;
  applyRanges();
  updatePlots();
  updateDiagramMarks();
});
$("overlay").addEventListener("change", (event) => {
  state.overlay = event.target.checked;
  updatePlots();
});

// ---------------------------------------------------------------------------------------------
// The diagrams in the text
// ---------------------------------------------------------------------------------------------

const range = (x0, x1, n = 120) => Array.from({ length: n + 1 }, (_, k) => x0 + ((x1 - x0) * k) / n);
const deg = (a) => (a * 180) / Math.PI;
const rad = (d) => (d * Math.PI) / 180;

thinLensDiagram($("d-thin"), { f: F });

// Stage 1: how the spot diagram and ray fan are made, with the bench's lens at F/4.
rayFanDiagram($("d-fan"), { f: F, a: semiApertureForFNumber(F, 4) });

// Stage 2: how the longitudinal plot is made, with the bench's lens at F/4.
longitudinalDiagram($("d-lsa"), { lens: REAL, a: semiApertureForFNumber(F, 4), semiDiameter: SEMI_DIAMETER });

// Stage 2: where the four terms arise.
fourTermsDiagram($("d-four"));

// Stage 2: the third-order growth of the real lens's errors.
const cubic = new FunctionPlot($("d-cubic"), {
  title: "Error, as a fraction of the marginal ray's", xLabel: "height in the stop, ρ", yLabel: "fraction of marginal error",
  width: 520, height: 280, x: [0, 1], y: [0, 1.05],
  marker: { value: 0.8, min: 0.05, max: 1, label: "Height in the stop", onDrag: () => drawCubic() },
});
function drawCubic() {
  const a = semiAperture();
  const fanAt = (rho) => heightAt(traceRay(rho * a, REAL), Z_FOCUS);
  const lsaAt = (rho) => axisCrossing(traceRay(rho * a, REAL)) - Z_FOCUS;
  const fanEdge = fanAt(1);
  const lsaEdge = lsaAt(1);
  const rhos = range(0.01, 1, 60);
  const rho = cubic.marker.value;
  cubic.update({
    curves: [
      { points: rhos.map((r) => [r, r ** 2]), cls: "reference", label: "ρ²", labelAt: [0.62, 0.62 ** 2], anchor: "end" },
      { points: rhos.map((r) => [r, r ** 3]), cls: "reference", label: "ρ³", labelAt: [0.8, 0.8 ** 3], anchor: "start", labelDx: 6, labelDy: 12 },
      { points: rhos.map((r) => [r, lsaAt(r) / lsaEdge]), cls: "lsa", label: "longitudinal", labelAt: [0.42, (0.42 ** 2)], anchor: "end", labelDy: -8,
        hover: (x, y) => `ρ ${formatNumber(x, 2)}: ${formatNumber(y, 3)} of the marginal ray's` },
      { points: rhos.map((r) => [r, fanAt(r) / fanEdge]), cls: "fan", label: "fan", labelAt: [0.9, 0.9 ** 3], anchor: "start", labelDx: 8, labelDy: 14,
        hover: (x, y) => `ρ ${formatNumber(x, 2)}: ${formatNumber(y, 3)} of the marginal ray's` },
    ],
    marks: [
      { x: rho, y: lsaAt(rho) / lsaEdge, cls: "lsa" }, { x: rho / 2, y: lsaAt(rho / 2) / lsaEdge, cls: "lsa" },
      { x: rho, y: fanAt(rho) / fanEdge, cls: "fan" }, { x: rho / 2, y: fanAt(rho / 2) / fanEdge, cls: "fan" },
    ],
  });
  const l1 = lsaAt(rho);
  const l2 = lsaAt(rho / 2);
  const f1 = fanAt(rho) * 1000;
  const f2 = fanAt(rho / 2) * 1000;
  $("d-cubic-readout").innerHTML =
    `At ρ = ${formatNumber(rho, 2)} (h = ${formatNumber(rho * a, 2)} mm): longitudinal ${formatNumber(l1, 3)} mm, ` +
    `at ρ/2 ${formatNumber(l2, 3)} mm: <b>÷ ${formatNumber(l1 / l2, 2)}</b>. ` +
    `Fan ${formatNumber(f1, 1)} µm, at ρ/2 ${formatNumber(f2, 1)} µm: <b>÷ ${formatNumber(f1 / f2, 2)}</b>.`;
}

// Stage 2: the marginal ray's longitudinal error split by order, at apertures from F/8 to about as
// wide as a lens this thin can be made. It does not follow the aperture slider.
{
  const rows = [8, 4, 2.8, 2.3].map((N) => {
    const o = longitudinalOrders(semiApertureForFNumber(F, N), REAL);
    return { label: `F/${N}`, note: `${formatNumber(o.total, 2)} mm`,
      parts: [{ value: o.third, cls: "order-3" }, { value: o.fifth, cls: "order-5" }, { value: o.higher, cls: "order-higher" }] };
  });
  const widest = Math.min(...rows.map((row) => row.parts.reduce((sum, part) => sum + part.value, 0)));
  new StackedBars($("d-orders"), {
    title: "The marginal ray's longitudinal error, by order", xLabel: "longitudinal error (mm)",
    width: 560, height: 250, x: [widest * 1.2, 0], y: [-0.5, rows.length - 0.5],
  }).update({ rows, key: [{ label: "third order", cls: "order-3" }, { label: "fifth order", cls: "order-5" },
    { label: "seventh and higher", cls: "order-higher" }] });
}

// Stage 3: the sine and the angle, linked to the refraction diagram.
const edgeIncidence = () => Math.asin(semiAperture() / R);
const sineCurve = new FunctionPlot($("d-sine-curve"), {
  title: "The angle and its sine", xLabel: "angle of incidence i (degrees)", yLabel: "radians",
  width: 520, height: 280, x: [0, 90], y: [0, 1.6],
  marker: { value: 50, min: 1, max: 83, label: "Angle of incidence", onDrag: (d) => { snell.set(rad(d)); drawSine(); } },
});
function drawSine() {
  const ds = range(0, 90);
  const i = rad(sineCurve.marker.value);
  const e = deg(edgeIncidence());
  sineCurve.update({
    curves: [
      { points: ds.map((d) => [d, rad(d)]), cls: "paraxial-law", label: "i", labelAt: [88, rad(88)], labelDy: 16, anchor: "end",
        hover: (d, y) => `i = ${formatNumber(d, 1)}° = ${formatNumber(y, 3)} rad` },
      { points: ds.map((d) => [d, Math.sin(rad(d))]), cls: "exact", label: "sin i", labelAt: [88, 1], labelDy: 16, anchor: "end",
        hover: (d, y) => `sin ${formatNumber(d, 1)}° = ${formatNumber(y, 3)}` },
    ],
    gaps: [{ x: deg(i), y0: Math.sin(i), y1: i, label: `gap ${formatNumber(i - Math.sin(i), 3)} ≈ i³/6 = ${formatNumber(i ** 3 / 6, 3)}` }],
    marks: [{ x: e, y: Math.sin(rad(e)), cls: "edge", label: `marginal ray, ${formatNumber(e, 1)}°`, dy: 16 }],
  });
}
const snell = refractionDiagram($("d-snell"), { n2: N_GLASS, i: rad(50), onChange: (i) => { sineCurve.setMarker(deg(i)); drawSine(); } });

// Stage 4: the sag.
sagDiagram($("d-sag"), { R, n: N_GLASS, h: 12.5 });

// Stage 5: the tilt, with its curve.
const tiltCurve = new FunctionPlot($("d-tilt-curve"), {
  title: "Lean of the face", xLabel: "h / R", yLabel: "lean (radians)", width: 520, height: 280, x: [0, 1], y: [0, 1.6],
  marker: { value: 0.75, min: 0.02, max: 0.97, label: "Height on the face", onDrag: (x) => { tilt.set(x * R); drawTilt(); } },
});
function drawTilt() {
  const xs = range(0, 1, 200);
  const x = tiltCurve.marker.value;
  const e = semiAperture() / R;
  tiltCurve.update({
    curves: [
      { points: xs.map((v) => [v, v]), cls: "paraxial-law", label: "h/R", labelAt: [0.97, 0.97], labelDy: 16, anchor: "end" },
      { points: xs.map((v) => [v, Math.asin(v)]), cls: "exact", label: "arcsin(h/R)", labelAt: [0.9, Math.asin(0.9)], anchor: "end", labelDx: -8 },
    ],
    gaps: [{ x, y0: x, y1: Math.asin(x), label: `${formatNumber(deg(Math.asin(x) - x), 2)}° more`, anchor: "end" }],
    marks: [{ x: e, y: Math.asin(e), cls: "edge", label: "marginal ray", dy: -8, dx: -6, anchor: "end" }],
  });
}
const tilt = tiltDiagram($("d-tilt"), { R, h: 0.75 * R, onChange: (h) => { tiltCurve.setMarker(h / R); drawTilt(); } });

// Stage 6: tan, with its curve, and the bending points.
const TAN_F = 40;
const tanCurve = new FunctionPlot($("d-tan-curve"), {
  title: "The slope and the angle", xLabel: "angle u (degrees)", yLabel: "radians, or slope",
  width: 520, height: 280, x: [0, 60], y: [0, 1.75],
  marker: { value: deg(22 / TAN_F), min: 1, max: 58, label: "Angle", onDrag: (d) => { tan.set(rad(d) * TAN_F); drawTan(); } },
});
function drawTan() {
  const ds = range(0, 60);
  const u = rad(tanCurve.marker.value);
  const edge = traceRay(semiAperture(), REAL);
  const ue = -Math.atan(edge.slope);
  tanCurve.update({
    curves: [
      { points: ds.map((d) => [d, rad(d)]), cls: "paraxial-law", label: "u", labelAt: [58, rad(58)], labelDy: 16, anchor: "end" },
      { points: ds.map((d) => [d, Math.tan(rad(d))]), cls: "exact", label: "tan u", labelAt: [56, Math.tan(rad(56))], anchor: "end", labelDx: -8 },
    ],
    gaps: [{ x: deg(u), y0: u, y1: Math.tan(u), label: `gap ${formatNumber(Math.tan(u) - u, 3)} ≈ u³/3 = ${formatNumber(u ** 3 / 3, 3)}` }],
    marks: [{ x: deg(ue), y: Math.tan(ue), cls: "edge", label: `marginal ray, ${formatNumber(deg(ue), 1)}°`, dx: -8, dy: -24 }],
  });
}
const tan = slopeDiagram($("d-tan"), { F: TAN_F, h: 22, hMax: 30, onChange: (h) => { tanCurve.setMarker(deg(h / TAN_F)); drawTan(); } });

const bending = bendingDiagram($("d-bending"), { lens: REAL, semiDiameter: SEMI_DIAMETER, hMax: 16 });
for (const b of document.querySelectorAll("[data-bending]")) {
  b.addEventListener("click", () => {
    bending.set(b.dataset.bending === "real" ? EXACT : PARAXIAL);
    for (const other of document.querySelectorAll("[data-bending]")) other.classList.toggle("on", other === b);
  });
}

/** Redraw the diagrams that mark the marginal ray (they follow the aperture). */
function updateDiagramMarks() {
  drawCubic();
  drawSine();
  drawTilt();
  drawTan();
}

// ---------------------------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------------------------

applyRanges();
const stageBar = new StageBar($("stages"), { stages: STAGES, onChange: showStage });
stageBar.start();
bench.fit();
