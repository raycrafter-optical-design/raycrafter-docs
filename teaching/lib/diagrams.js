// Explanatory diagrams for the geometry behind ray optics, each a Diagram (figure.js) with a
// draggable handle and live numbers. They are not tied to one page: give each a container and the
// numbers of your lens.
//
// Every function returns an object with set(...) to move it from outside (e.g. to link two
// diagrams) and the Diagram itself as `diagram`. Angles are radians inside, degrees on screen.
//
//   thinLensDiagram       a thin lens bends a ray by h/f, so every ray crosses at f
//   refractionDiagram     Snell's law, n sin i = n' sin i', against n i = n' i'
//   sagDiagram            the depth of a spherical face, R - sqrt(R^2 - h^2) ~ h^2 / 2R
//   tiltDiagram           the lean of a sphere's normal, arcsin(h/R), against h/R
//   slopeDiagram          a ray's crossing distance, h / tan u, against h / u
//   bendingDiagram        where each ray of a lens "bends", and the principal plane
//   rayFanDiagram         how a spot diagram and a ray fan are made from the rays of a side view
//   longitudinalDiagram   how the longitudinal aberration plot is made from where rays cross the axis
//   fourTermsDiagram      where along a ray the sag, tilt, sine and tan terms arise

import { Diagram, Figure } from "./figure.js";
import { formatNumber } from "./scale.js";
import { traceRay, axisCrossing, paraxialFocus, bendingPoint, lensOutline, planoConvex, EXACT, PARAXIAL } from "./optics.js";

const deg = (a) => (a * 180) / Math.PI;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Lines of text at the top left of a diagram (in pixels from the corner). */
function notes(d, lines, { x = 10, y = 18, cls = "" } = {}) {
  const g = d.group(`notes ${cls}`.trim());
  lines.forEach((line, k) => {
    const t = d.text(d.x.invert(x), d.y.invert(y + k * 17), "", { parent: g });
    // A line is a string, or [text, cls] pairs for coloured parts.
    for (const [part, partCls] of typeof line === "string" ? [[line, ""]] : line) {
      const span = document.createElementNS(t.namespaceURI, "tspan");
      span.textContent = part;
      if (partCls) span.setAttribute("class", partCls);
      t.append(span);
    }
  });
  return g;
}

/** A paraxial lens at z = 0, as the bench draws it: a heavy line with arrowheads pointing out. */
function thinLens(d, y0, y1) {
  d.line(0, y0, 0, y1, "thin-lens");
  const [w, h] = [9 / d.x.k, 13 / Math.abs(d.y.k)]; // pixels, in data units
  for (const [y, sign] of [[y0, -1], [y1, 1]]) {
    d.polygon([[0, y + sign * h], [-w, y], [w, y]], "thin-lens-head");
  }
}

/**
 * A thin lens of focal length f bends a ray at height h so that its slope becomes -h/f. The ray
 * then drops h over a distance h / (h/f) = f: the same for every h.
 * @param {object} o  { f = 100, hMax = 50, h = 35 }
 */
export function thinLensDiagram(container, { f = 100, hMax = 50, h = 35 } = {}) {
  const d = new Diagram(container, { width: 720, height: 430, x: [-22, f * 1.12], y: [-hMax * 0.3, hMax * 1.16],
    label: "A thin lens bending a ray by h over f" });
  const state = { h };
  const draw = () => {
    d.clear();
    const { h } = state;
    d.line(-22, 0, f * 1.12, 0, "axis");
    thinLens(d, -hMax * 0.14, hMax * 1.08);
    d.text(0, hMax * 1.08, "lens", { anchor: "end", dx: -12, dy: -4, cls: "small" });
    // The same construction at half the height, faint, to show the bend halves too.
    d.polyline([[-22, h / 2], [0, h / 2], [f, 0]], "ray faint");
    d.polyline([[-22, h], [0, h], [f, 0]], "ray marginal");
    d.dot(f, 0, 3.5, "focus");
    d.text(f, 0, "F", { dx: 8, dy: -8, cls: "key" });
    d.dimension(0, 0, 0, h, "h",
      { offset: 18, labelDx: 10, labelDy: -(h * Math.abs(d.y.k)) / 4 }); // clear of the half-height ray
    d.dimension(0, 0, f, 0, "f", { offset: 36, labelDy: 12 });
    d.angleArc(f, 0, Math.PI, Math.PI - Math.atan(h / f), 130, "u", { labelR: 146 });
    notes(d, [
      [["slope after the lens  u = h / f = ", ""], [formatNumber(h / f, 3), "value"]],
      [["drops h over  h ÷ (h / f) = f = ", ""], [`${formatNumber(f, 0)} mm`, "value"], [", whatever h is", ""]],
    ], { x: 150 });
  };
  draw();
  const handle = d.handle(0, h, {
    label: "Ray height: drag up or down",
    keyStep: hMax / 25,
    constrain: (x, y) => [0, clamp(y, 1, hMax)],
    onDrag: (x, y) => { state.h = y; draw(); },
  });
  return { diagram: d, set(hNew) { state.h = hNew; handle.moveTo(0, hNew); draw(); } };
}

/**
 * A ray meets a flat surface (glass to the right) at incidence i. The refracted ray follows
 * Snell's law, n sin i = n' sin i'; the dashed one follows the paraxial law, n i = n' i'.
 * @param {object} o  { n1 = 1, n2 = 1.5168, i = 30 degrees in radians, onChange(i) }
 */
export function refractionDiagram(container, { n1 = 1, n2 = 1.5168, i = 0.5, onChange = () => {} } = {}) {
  const L = 10;
  const d = new Diagram(container, { width: 460, height: 300, x: [-L - 1, L + 1], y: [-L * 0.85, L * 0.85],
    label: "Refraction at a surface: Snell's law against its paraxial form" });
  const state = { i };
  const draw = () => {
    d.clear();
    const { i } = state;
    const [y0, y1] = d.y.domain;
    d.rect(0, y0, d.x.domain[1], y1, "glass");
    d.line(0, y0, 0, y1, "surface");
    d.line(-L, 0, L, 0, "normal");
    d.text(-L, 0, "normal", { dy: -5, cls: "small" });
    d.text(L * 0.5, y1, `glass, n′ = ${n2}`, { anchor: "middle", dy: 16, cls: "small" });
    d.text(-L * 0.5, 0, `air, n = ${n1}`, { anchor: "middle", dy: 18, cls: "small" });
    const iExact = Math.asin((n1 * Math.sin(i)) / n2);
    const iLinear = (n1 * i) / n2;
    d.arrow(-L * Math.cos(i), L * Math.sin(i), 0, 0, "ray");
    if (iLinear < Math.PI / 2) d.line(0, 0, L * Math.cos(iLinear), -L * Math.sin(iLinear), "ray paraxial-law");
    d.arrow(0, 0, L * Math.cos(iExact), -L * Math.sin(iExact), "ray");
    // The straight-on path, to show the bend.
    d.line(0, 0, L * 0.6 * Math.cos(i), -L * 0.6 * Math.sin(i), "faint-line");
    d.angleArc(0, 0, Math.PI, Math.PI - i, 52, "i", { labelR: 64 });
    d.angleArc(0, 0, 0, -iExact, 70, "i′", { labelR: 84, cls: "exact" });
    d.angleArc(0, 0, 0, -iLinear, 104, "", { cls: "paraxial-law" });
    notes(d, [
      [["i = ", ""], [`${formatNumber(deg(i), 1)}°`, "value"]],
      [["Snell: sin i′ = sin i / n′ → i′ = ", ""], [`${formatNumber(deg(iExact), 2)}°`, "value"]],
      [["paraxial: i′ = i / n′ = ", "paraxial-law"], [`${formatNumber(deg(iLinear), 2)}°`, "value"]],
      [["Snell bends it ", ""], [`${formatNumber(deg(iLinear - iExact), 2)}°`, "value"], [" more", ""]],
    ], { y: d.height - 70 });
  };
  draw();
  const handle = d.handle(-L * Math.cos(i), L * Math.sin(i), {
    label: "Angle of incidence: drag round",
    keyStep: 0.3,
    constrain: (x, y) => {
      const a = clamp(Math.atan2(y, -x), 0.02, 1.45);
      return [-L * Math.cos(a), L * Math.sin(a)];
    },
    onDrag: (x, y) => { state.i = Math.atan2(y, -x); draw(); onChange(state.i); },
  });
  return {
    diagram: d,
    set(iNew) { state.i = iNew; handle.moveTo(-L * Math.cos(iNew), L * Math.sin(iNew)); draw(); },
  };
}

/** A spherical face of radius R, vertex at the origin, centre at (R, 0), drawn up to hMax. */
function sphere(d, R, hMax) {
  const a = Math.asin(hMax / R);
  const points = Array.from({ length: 61 }, (_, k) => {
    const t = -a + (2 * a * k) / 60;
    return [R - R * Math.cos(t), R * Math.sin(t)];
  });
  const back = Math.max(R * 0.55, R - R * Math.cos(a));
  d.polygon([...points, [back, hMax], [back, -hMax]], "glass");
  d.polyline(points, "surface");
}

/**
 * The depth (sag) of a spherical face at height h, from the right triangle with its corner at the
 * sphere's centre: s = R - sqrt(R^2 - h^2), about h^2 / 2R. A ray at height h meets the face s
 * further along than the flat plane through the vertex; inside the glass the two paths run side
 * by side, s apart.
 * @param {object} o  { R = 51.68, n = 1.5168, h = 12.5, hMax = 0.8 R }
 */
export function sagDiagram(container, { R = 51.68, n = 1.5168, h = 12.5, hMax = R * 0.8 } = {}) {
  const d = new Diagram(container, { width: 560, height: 300, x: [-R * 0.95, R * 1.1], y: [-R * 0.14, hMax * 1.05],
    label: "The depth of a spherical face at height h" });
  const state = { h };
  const draw = () => {
    d.clear();
    const { h } = state;
    const s = R - Math.sqrt(R * R - h * h);
    sphere(d, R, hMax);
    d.line(-R * 0.95, 0, R * 1.1, 0, "axis");
    d.line(0, -R * 0.12, 0, hMax, "vertex-plane");
    d.text(0, -R * 0.12, "flat plane at the vertex", { dx: -4, dy: -4, cls: "small", anchor: "end" });
    d.dot(R, 0, 3, "centre");
    d.text(R, 0, "centre", { dy: -8, anchor: "middle", cls: "small" });
    d.dot(0, 0, 2.5);
    d.text(0, 0, "V", { dx: -12, dy: 14, cls: "small" });
    // The triangle: centre, the point on the face, and the foot of its height on the axis.
    d.polygon([[R, 0], [s, h], [s, 0]], "triangle");
    d.rightAngle(s, 0, 0, 8);
    d.text((R + s) / 2, h / 2, "R", { dx: 8, dy: -6, cls: "key" });
    d.dimension(s, 0, s, h, "h", { offset: -14, labelDx: -9 });
    d.dimension(s, 0, R, 0, "√(R² − h²)", { offset: 12, labelDy: 10 });
    // The ray: where it meets the plane and where it meets the face, then parallel inside the glass.
    const u = Math.asin(h / R) - Math.asin(h / R / n); // its slope in the glass is about the same for both
    d.line(-R * 0.95, h, s, h, "ray marginal");
    const run = R * 0.4;
    d.line(s, h, s + run, h - run * Math.tan(u), "ray marginal");
    d.line(0, h, run, h - run * Math.tan(u), "ray paraxial-law");
    d.dimension(0, h, s, h, "s", { offset: 14, labelDy: -9 });
    notes(d, [
      [["h = ", ""], [`${formatNumber(h, 1)} mm`, "value"], ["   R = ", ""], [`${formatNumber(R, 2)} mm`, "value"]],
      [["s = R − √(R² − h²) = ", ""], [`${formatNumber(s, 3)} mm`, "value"]],
      [["shortcut  h² / 2R = ", ""], [`${formatNumber((h * h) / (2 * R), 3)} mm`, "value"]],
      [["focus moves about s / n = ", ""], [`${formatNumber(s / n, 2)} mm`, "value"]],
    ]);
  };
  draw();
  const s0 = R - Math.sqrt(R * R - h * h);
  const handle = d.handle(s0, h, {
    label: "Ray height on the face: drag along it",
    keyStep: hMax / 25,
    constrain: (x, y) => {
      const hh = clamp(y, 0.5, hMax);
      return [R - Math.sqrt(R * R - hh * hh), hh];
    },
    onDrag: (x, y) => { state.h = y; draw(); },
  });
  return { diagram: d, set(hNew) { state.h = hNew; handle.moveTo(R - Math.sqrt(R * R - hNew * hNew), hNew); draw(); } };
}

/**
 * The lean of a spherical face at height h. The normal there runs to the centre, at an angle
 * phi from the axis with sin(phi) = h/R, so phi = arcsin(h/R). The paraxial shortcut uses h/R
 * instead: the angle whose arc, not whose height, is h. That point (Q) sits lower on the face.
 * @param {object} o  { R = 51.68, h = 25, hMax = 0.97 R, onChange(h) }
 */
export function tiltDiagram(container, { R = 51.68, h = 25, hMax = R * 0.97, onChange = () => {} } = {}) {
  const d = new Diagram(container, { width: 560, height: 340, x: [-R * 0.3, R * 1.15], y: [-R * 0.12, R * 1.02],
    label: "The lean of a spherical face: arcsin(h/R) against h/R" });
  const state = { h };
  const draw = () => {
    d.clear();
    const { h } = state;
    const phi = Math.asin(h / R);
    const lin = h / R;
    const P = [R - R * Math.cos(phi), h];
    const Q = [R - R * Math.cos(lin), R * Math.sin(lin)];
    sphere(d, R, R * 0.999);
    d.line(-R * 0.3, 0, R * 1.15, 0, "axis");
    d.dot(R, 0, 3, "centre");
    d.text(R, 0, "C", { dy: 15, anchor: "middle", cls: "small" });
    d.text(0, 0, "V", { dx: -12, dy: 14, cls: "small" });
    // The arc of length h from the vertex, and the angle h/R it spans.
    const arc = Array.from({ length: 41 }, (_, k) => {
      const t = (lin * k) / 40;
      return [R - R * Math.cos(t), R * Math.sin(t)];
    });
    d.polyline(arc, "arc-length");
    // Normals: from the centre through each point and on outwards.
    const out = 0.22;
    d.line(R, 0, P[0] - out * R * Math.cos(phi), P[1] + out * R * Math.sin(phi), "normal exact");
    d.line(R, 0, Q[0] - out * R * Math.cos(lin), Q[1] + out * R * Math.sin(lin), "normal paraxial-law");
    d.dimension(P[0], 0, P[0], h, "h", { offset: 12, labelDx: -10 });
    d.line(P[0], 0, P[0], h, "faint-line");
    d.dot(P[0], P[1], 3, "point exact");
    d.text(P[0], P[1], "P", { dx: -14, dy: -4, cls: "small" });
    d.dot(Q[0], Q[1], 3, "point paraxial-law");
    d.text(Q[0], Q[1], "Q", { dx: -14, dy: 6, cls: "small" });
    d.angleArc(R, 0, Math.PI, Math.PI - phi, 70, "φ", { cls: "exact", labelR: 82 });
    d.angleArc(R, 0, Math.PI, Math.PI - lin, 44, "h/R", { cls: "paraxial-law", labelR: 30 });
    notes(d, [
      [["P: height h. Its normal leans by φ = arcsin(h/R) = ", ""], [`${formatNumber(deg(phi), 2)}°`, "value"]],
      [["Q: arc length h. Leans by h/R = ", "paraxial-law"], [`${formatNumber(deg(lin), 2)}°`, "value"]],
      [["the sphere leans ", ""], [`${formatNumber(100 * (phi / lin - 1), 1)}%`, "value"], [" more than the shortcut", ""]],
    ]);
  };
  draw();
  const at = (hh) => [R - Math.sqrt(R * R - hh * hh), hh];
  const handle = d.handle(...at(h), {
    label: "Height on the face: drag along it",
    keyStep: R / 30,
    constrain: (x, y) => at(clamp(y, 0.5, hMax)),
    onDrag: (x, y) => { state.h = y; draw(); onChange(y); },
  });
  return { diagram: d, set(hNew) { state.h = hNew; handle.moveTo(...at(hNew)); draw(); } };
}

/**
 * A ray leaves a lens at height h aimed with a slope angle u in step with h (u = h / F, as a
 * perfect lens bends it). It reaches the axis after h / tan u; the paraxial shortcut says h / u = F.
 * @param {object} o  { F = 40, h = 15, hMax = 30 }
 */
export function slopeDiagram(container, { F = 40, h = 15, hMax = 30, onChange = () => {} } = {}) {
  const d = new Diagram(container, { width: 560, height: 310, x: [-8, F * 1.15], y: [-hMax * 0.2, hMax * 1.3],
    label: "A ray's crossing distance: h over tan u against h over u" });
  const state = { h };
  const draw = () => {
    d.clear();
    const { h } = state;
    const u = h / F;
    const dist = h / Math.tan(u);
    d.line(-8, 0, F * 1.15, 0, "axis");
    thinLens(d, -hMax * 0.12, hMax);
    d.polyline([[-8, h], [0, h], [dist, 0]], "ray marginal");
    d.line(dist, 0, F, -(F - dist) * Math.tan(u), "ray faint");
    d.polyline([[0, h], [F, 0]], "ray paraxial-law");
    // The ray carried straight on, as if the lens were not there: the lens turns it down by u.
    d.line(0, h, F * 0.5, h, "extension");
    d.angleArc(0, h, -u, 0, 70, "u", { labelR: 82 });
    d.rightAngle(0, 0, 0, 14);
    // Clear of the lens and of the right-angle mark, with its label outside it.
    d.dimension(0, 0, 0, h, "h", { offset: 26, labelDx: 10, cls: "big-label" });
    d.angleArc(dist, 0, Math.PI, Math.PI - u, 38, "u", { labelR: 50 });
    d.dot(dist, 0, 3.5, "crossing");
    d.text(dist, 0, "h / tan u", { dy: 16, anchor: "end", dx: 4, cls: "small" });
    d.dot(F, 0, 3.5, "focus");
    d.text(F, 0, "h / u", { dy: 16, anchor: "start", dx: 2, cls: "small paraxial-law" });
    notes(d, [
      [["u = h / F = ", ""], [`${formatNumber(deg(u), 1)}°`, "value"], ["  (", ""], [formatNumber(u, 3), "value"],
        [" rad);  tan u = ", ""], [formatNumber(Math.tan(u), 3), "value"]],
      [["crosses at h / tan u = ", ""], [formatNumber(dist, 2), "value"], ["; shortcut h / u = ", "paraxial-law"],
        [formatNumber(F, 2), "value"]],
      [["short by ", ""], [`${formatNumber(100 * (1 - dist / F), 1)}%`, "value"]],
    ], { x: 230 });
  };
  draw();
  const handle = d.handle(0, h, {
    label: "Ray height: drag up or down",
    keyStep: hMax / 25,
    constrain: (x, y) => [0, clamp(y, 1, hMax)],
    onDrag: (x, y) => { state.h = y; draw(); onChange(y); },
  });
  return { diagram: d, set(hNew) { state.h = hNew; handle.moveTo(0, hNew); draw(); } };
}

/**
 * Where each ray of a lens bends, as if all its bending happened at one place: the point where
 * the incoming ray, carried on, meets the outgoing ray, carried back. In a paraxial trace these
 * points lie on one plane (the principal plane), so the lens acts as a thin lens there. In a real
 * trace they bend away from it.
 * @param {object} o  { lens, semiDiameter, hMax, approximations = PARAXIAL, rays = 6, zRange }
 */
export function bendingDiagram(container, { lens, semiDiameter = 18, hMax = 16, approximations = PARAXIAL,
  rays = 6, zRange = [-14, 22] } = {}) {
  const d = new Diagram(container, { width: 560, height: 320, x: zRange, y: [-3, hMax * 1.18],
    label: "Where each ray bends: the principal plane" });
  const state = { approximations };
  const draw = () => {
    d.clear();
    d.polygon(lensOutline(lens, semiDiameter).map((p) => [p.z, p.y]), "glass");
    d.line(zRange[0], 0, zRange[1], 0, "axis");
    const paraxial = traceRay(1, lens, PARAXIAL);
    const zH = bendingPoint(1, paraxial);
    d.line(zH, -2, zH, hMax * 1.1, "principal-plane");
    d.text(zH, -2, "principal plane", { dx: 5, dy: -4, cls: "small" });
    const bends = [];
    for (let k = 1; k <= rays; k++) {
      const h = (hMax * k) / rays;
      const ray = traceRay(h, lens, state.approximations);
      if (!ray) continue;
      const zb = bendingPoint(h, ray);
      const pts = ray.points.map((p) => [p.z, p.y]);
      d.polyline([[zRange[0], h], ...pts, [zRange[1], ray.y + ray.slope * (zRange[1] - ray.z)]], "ray");
      d.line(pts[0][0], h, zb, h, "extension");
      d.line(ray.z, ray.y, zb, h, "extension");
      d.dot(zb, h, 3, "bend");
      bends.push([zb, h]);
    }
    d.polyline(bends, "bend-curve");
    const real = !state.approximations.sine;
    notes(d, [real
      ? "Real lens: the outer rays bend further along, off the plane."
      : "Paraxial: every ray bends on one plane, like a thin lens placed there."], { x: 10 });
  };
  draw();
  return { diagram: d, set(approx) { state.approximations = approx; draw(); } };
}


/**
 * How the spot diagram and the ray fan are made. Three panels on one height scale: a side view of
 * a thin lens with a row of rays and a draggable image plane; the image plane seen face on (the
 * spot); and the fan, where each ray's landing height is moved sideways to the ray's place in the
 * stop. One ray is picked out, and can be dragged up and down the stop.
 * @param {object} o  { f = 100, a = 12.5 (half the stop), z = 75 (image plane), rho = 0.6 (the ray, -1 to 1) }
 */
export function rayFanDiagram(container, { f = 100, a = 12.5, z = 75, rho = 0.6 } = {}) {
  const [W, H] = [900, 430];
  const [zL, zR] = [-40, 140]; // the side view, which the figure's own scales map
  const [zMin, zMax] = [55, 135]; // how far the image plane can go
  const yTop = a * 1.12;
  const d = new Figure(container, { width: W, height: H, margin: { top: 42, right: W - 390, bottom: 64, left: 10 },
    x: [zL, zR], y: [-yTop, yTop], className: "diagram ray-fan-diagram",
    label: "Rays in a side view, where they land on the image plane, and the ray fan made from them" });
  const ky = Math.abs(d.y.k); // pixels per mm of height, shared by all three panels
  const half = a * 0.52; // the two plots show this far either side of the axis
  const X = (px) => d.x.invert(px); // a pixel position across the figure, as an x for the drawing methods
  const spotCentre = 425 + half * ky;
  const sx = (mm) => X(spotCentre + mm * ky);
  const [fan0, fan1] = [650, 888];
  const fx = (r) => X(fan0 + ((r + 1) / 2) * (fan1 - fan0));
  const RAYS = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
  const state = { z, rho };

  const draw = () => {
    d.clear();
    const { z, rho } = state;
    const m = 1 - z / f; // landing height for each unit of height in the stop
    const land = (r) => r * a * m;
    const path = (r) => [[zL, r * a], [0, r * a], [zR, r * a * (1 - zR / f)]];

    // Each ray's landing point carried across to the two plots.
    for (const r of RAYS) d.line(z, land(r), fx(r), land(r), "guide");

    // Side view.
    d.line(zL, 0, zR, 0, "axis");
    for (const r of RAYS) d.polyline(path(r), "ray dim");
    d.polyline(path(rho), "ray chosen");
    thinLens(d, -a, a);
    d.text(0, a, "lens and stop", { anchor: "middle", dy: -22, cls: "small" });
    d.text(0, a, "+1 top edge", { anchor: "end", dx: -12, dy: -6, cls: "small halo" });
    d.text(0, 0, "0 centre", { anchor: "end", dx: -12, dy: -6, cls: "small halo" });
    d.text(0, -a, "−1 bottom edge", { anchor: "end", dx: -12, dy: 16, cls: "small halo" });
    d.line(z, -yTop * 0.96, z, yTop * 0.96, "image-plane");
    d.text(z, yTop * 0.96, "image plane", { anchor: "middle", dy: -6, cls: "small image-plane halo" });
    d.dot(f, 0, 3.5, "focus");
    d.text(f, 0, "focus", { anchor: "middle", dy: 18, cls: "small halo" });

    // The image plane seen face on: rays from rings all over the stop, and the side view's row.
    d.rect(sx(-half), -half, sx(half), half, "panel");
    d.line(sx(-half), 0, sx(half), 0, "zero");
    d.line(sx(0), -half, sx(0), half, "zero");
    d.text(sx(-half), half, "Spot diagram", { dy: -24, cls: "title" });
    d.text(sx(-half), half, "the image plane, face on", { dy: -8, cls: "small" });
    for (let k = 1; k <= 4; k++) {
      for (let j = 0; j < 6 * k; j++) {
        const t = Math.PI / 2 + (2 * Math.PI * j) / (6 * k);
        d.dot(sx(land(k / 4) * Math.cos(t)), land(k / 4) * Math.sin(t), 2, "spot-dot");
      }
    }
    for (const r of RAYS) d.dot(sx(0), land(r), 2.8, "row-dot");

    // The fan: the same landing heights, each moved across to its ray's place in the stop.
    d.rect(fx(-1), -half, fx(1), half, "panel");
    d.line(fx(-1), 0, fx(1), 0, "zero");
    d.line(fx(0), -half, fx(0), half, "zero");
    d.text(fx(-1), half, "Ray fan", { dy: -24, cls: "title" });
    d.text(fx(-1), half, "the same dots, moved across", { dy: -8, cls: "small" });
    for (const [r, name, anchor] of [[-1, "−1", "start"], [0, "0", "middle"], [1, "+1", "end"]]) {
      d.text(fx(r), -half, name, { anchor, dy: 16, cls: "tick" });
    }
    for (const [r, name, anchor] of [[-1, "bottom edge", "start"], [0, "centre", "middle"], [1, "top edge", "end"]]) {
      d.text(fx(r), -half, name, { anchor, dy: 31, cls: "small" });
    }
    d.text(fx(0), -half, "where the ray passed through the stop", { anchor: "middle", dy: 50, cls: "small" });
    for (const v of [-5, 5]) {
      d.line(fx(-1), v, fx(1), v, "grid");
      d.text(fx(-1), v, formatNumber(v, 0), { anchor: "end", dx: -5, baseline: "middle", cls: "tick" });
    }
    d.text(fx(-1), 0, "0", { anchor: "end", dx: -5, baseline: "middle", cls: "tick" });
    const yLabel = d.text(fx(-1), 0, "where it landed (mm)", { anchor: "middle", dx: -34, cls: "small halo" });
    const [lx, ly] = d.px(fx(-1), 0);
    yLabel.setAttribute("transform", `rotate(-90 ${lx - 34} ${ly})`);
    d.line(fx(-1), land(-1), fx(1), land(1), "fan-line");
    for (const r of RAYS) d.dot(fx(r), land(r), 2.8, "row-dot");

    // The chosen ray, through all three.
    d.line(z, land(rho), fx(rho), land(rho), "guide chosen");
    d.line(fx(rho), land(rho), fx(rho), -half, "guide chosen");
    d.dot(z, land(rho), 4, "chosen-dot");
    d.dot(sx(0), land(rho), 4, "chosen-dot");
    d.dot(fx(rho), land(rho), 4.5, "chosen-dot");

    const off = z - f;
    const y = land(rho);
    const signed = (v, digits) => `${v > 0 ? "+" : ""}${formatNumber(v, digits)}`;
    notes(d, [
      [["Image plane ", ""], [off === 0 ? "at the focus" :
        `${formatNumber(Math.abs(off), 0)} mm ${off < 0 ? "in front of" : "behind"} the focus`, "value"]],
      [["Chosen ray: through the stop at ", ""], [signed(rho, 2), "value chosen"], [", lands ", ""],
        [Math.abs(y) < 0.005 ? "on the axis" : `${formatNumber(Math.abs(y), 1)} mm ${y > 0 ? "above" : "below"} the axis`,
          "value chosen"]],
    ], { x: 10, y: H - 34 });
  };
  draw();
  const rayHandle = d.handle(0, rho * a, {
    label: "The chosen ray's height in the stop: drag up or down",
    keyStep: a / 20,
    constrain: (x, y) => [0, clamp(y, -a, a)],
    onDrag: (x, y) => { state.rho = y / a; draw(); },
  });
  const planeY = -yTop * 0.96;
  const planeHandle = d.handle(z, planeY, {
    label: "Image plane: drag along the axis",
    keyStep: 2.5,
    // Catches on the focus, so the flat fan is easy to find.
    constrain: (x) => [Math.abs(x - f) < 1.5 ? f : clamp(x, zMin, zMax), planeY],
    onDrag: (x) => { state.z = x; draw(); },
  });
  return {
    diagram: d,
    set({ z: zNew = state.z, rho: rhoNew = state.rho } = {}) {
      Object.assign(state, { z: zNew, rho: rhoNew });
      rayHandle.moveTo(0, rhoNew * a);
      planeHandle.moveTo(zNew, planeY);
      draw();
    },
  };
}

/**
 * How the longitudinal aberration plot is made. A side view of the lens (heights stretched); the few
 * millimetres round the focus magnified, where each ray's axis crossing shows; and, under that on the
 * same scale along the axis, the plot: each crossing dropped to its ray's height in the stop. One
 * ray is picked out, and can be dragged up and down the stop.
 * @param {object} o  { lens, a (half the stop), semiDiameter (drawn size of the lens), rho = 0.8 (the ray, 0 to 1) }
 */
export function longitudinalDiagram(container, { lens, a, semiDiameter = a * 1.4, rho = 0.8 }) {
  const [W, H] = [900, 560];
  // Three panels with their own scales, so the figure's coordinates are pixels, up from the bottom.
  const d = new Figure(container, { width: W, height: H, margin: { top: 0, right: 0, bottom: 0, left: 0 },
    x: [0, W], y: [0, H], className: "diagram longitudinal-diagram",
    label: "Where rays cross the axis near the focus, and the longitudinal aberration plot made from them" });
  const zFocus = paraxialFocus(lens);
  const trace = (r) => {
    const ray = traceRay(Math.max(r, 1e-3) * a, lens, EXACT); // at 0 exactly, a ray never crosses
    return { ray, dz: axisCrossing(ray) - zFocus };
  };
  const RAYS = [0.2, 0.4, 0.6, 0.8, 1];
  const edge = trace(1);
  const span = Math.abs(edge.dz);
  const [dz0, dz1] = [-span * 1.25, span * 0.3]; // the part magnified, from the paraxial focus

  // Side view, with heights stretched so that the rays stand apart.
  const side = { x0: 24, x1: 400, axis: 400 };
  const [zL, zR] = [-34, zFocus + 8];
  const k = (side.x1 - side.x0) / (zR - zL);
  const ky = 2 * k;
  const sx = (z) => side.x0 + (z - zL) * k;
  const sy = (y) => side.axis + y * ky;
  // Magnified focus, and the plot under it, on one scale along the axis.
  const right = { x0: 500, x1: 880 };
  const px = (dz) => right.x0 + ((dz - dz0) / (dz1 - dz0)) * (right.x1 - right.x0);
  const zoom = { y0: 330, y1: 500 };
  const zoomAxis = (zoom.y0 + zoom.y1) / 2;
  const yMax = Math.abs(edge.ray.slope) * span * 0.8; // mm, top of the magnified view
  const zy = (y) => zoomAxis + (y / yMax) * ((zoom.y1 - zoom.y0) / 2);
  const plot = { y0: 62, y1: 262 };
  const py = (r) => plot.y0 + (r / 1.05) * (plot.y1 - plot.y0);
  const state = { rho };

  const sidePath = ({ ray }, r, sign) =>
    [[zL, r * a], ...ray.points.map((p) => [p.z, p.y]), [zR, ray.y + ray.slope * (zR - ray.z)]]
      .map(([z, y]) => [sx(z), sy(sign * y)]);
  // The ray in the magnified view, cut off at the panel's edges.
  const zoomPath = ({ ray, dz }, sign) => {
    const reach = yMax / Math.abs(ray.slope);
    return [Math.max(dz0, dz - reach), Math.min(dz1, dz + reach)].map((v) => [px(v), zy(sign * ray.slope * (v - dz))]);
  };

  const draw = () => {
    d.clear();
    const { rho } = state;
    const rays = RAYS.map((r) => ({ r, t: trace(r) }));
    const chosen = trace(rho);

    // Each crossing dropped to its ray's height in the plot.
    for (const { r, t } of rays) d.line(px(t.dz), zoomAxis, px(t.dz), py(r), "guide");

    // Side view.
    d.line(side.x0, side.axis, side.x1, side.axis, "axis");
    d.polygon(lensOutline(lens, semiDiameter).map((p) => [sx(p.z), sy(p.y)]), "glass");
    for (const { r, t } of rays) for (const sign of [1, -1]) d.polyline(sidePath(t, r, sign), "ray dim");
    d.polyline(sidePath(chosen, rho, 1), "ray chosen");
    d.text(sx(0), sy(semiDiameter), "lens and stop", { anchor: "middle", dy: -8, cls: "small" });
    d.text(sx(0), sy(a), "1 edge", { anchor: "end", dx: -14, dy: -5, cls: "small halo" });
    d.text(sx(0), sy(0), "0 centre", { anchor: "end", dx: -14, dy: -5, cls: "small halo" });

    // The part that is magnified.
    const box = { x0: sx(zFocus + dz0) - 3, x1: sx(zFocus + dz1) + 3, y0: side.axis - 8, y1: side.axis + 8 };
    d.rect(box.x0, box.y0, box.x1, box.y1, "magnifier");
    d.line(box.x1, box.y1, right.x0, zoom.y1, "magnifier-line");
    d.line(box.x1, box.y0, right.x0, zoom.y0, "magnifier-line");

    // Magnified focus.
    d.rect(right.x0, zoom.y0, right.x1, zoom.y1, "magnifier");
    d.text(right.x0, zoom.y1, "At the focus, magnified", { dy: -24, cls: "title" });
    d.text(right.x0, zoom.y1, "where each ray crosses the axis", { dy: -8, cls: "small" });
    d.line(px(0), plot.y0, px(0), zoom.y1, "key-plane");
    d.text(px(0), zoom.y1, "paraxial focus", { anchor: "middle", dy: -8, cls: "small key-plane" });
    d.line(right.x0, zoomAxis, right.x1, zoomAxis, "axis");
    for (const { t } of rays) for (const sign of [1, -1]) d.polyline(zoomPath(t, sign), "ray dim");
    d.polyline(zoomPath(chosen, 1), "ray chosen");
    for (const { t } of rays) d.dot(px(t.dz), zoomAxis, 3, "crossing-dot");

    // The plot.
    d.rect(right.x0, plot.y0, right.x1, plot.y1, "panel");
    const step = span > 1.2 ? 0.5 : span > 0.5 ? 0.25 : 0.1;
    for (let j = Math.ceil(dz0 / step); j * step <= dz1; j++) {
      if (j !== 0) d.line(px(j * step), plot.y0, px(j * step), plot.y1, "grid");
      d.text(px(j * step), plot.y0, formatNumber(j * step, step === 0.25 ? 2 : 1), { anchor: "middle", dy: 16, cls: "tick" });
    }
    for (const [r, name] of [[0, "0 centre"], [0.5, "0.5"], [1, "1 edge"]]) {
      if (r > 0) d.line(right.x0, py(r), right.x1, py(r), "grid");
      d.text(right.x0, py(r), name, { anchor: "end", dx: -6, baseline: "middle", cls: "tick" });
    }
    d.text((right.x0 + right.x1) / 2, plot.y0, "where the ray crosses the axis, from the paraxial focus (mm)",
      { anchor: "middle", dy: 38, cls: "small" });
    const yMid = (plot.y0 + plot.y1) / 2;
    const yLabel = d.text(right.x0, yMid, "height in the stop", { anchor: "middle", dx: -58, cls: "small" });
    yLabel.setAttribute("transform", `rotate(-90 ${right.x0 - 58} ${H - yMid})`);
    d.polyline(Array.from({ length: 51 }, (_, j) => [px(trace(j / 50).dz), py(j / 50)]), "lsa-line");
    for (const { r, t } of rays) d.dot(px(t.dz), py(r), 3, "crossing-dot");

    // The chosen ray, through both.
    d.line(px(chosen.dz), zoomAxis, px(chosen.dz), py(rho), "guide chosen");
    d.line(right.x0, py(rho), px(chosen.dz), py(rho), "guide chosen");
    d.dot(px(chosen.dz), zoomAxis, 4.5, "chosen-dot");
    d.dot(px(chosen.dz), py(rho), 4.5, "chosen-dot");

    // Last, so that the dropped lines pass behind the words.
    d.text(right.x0, plot.y1, "Longitudinal aberration", { dy: -24, cls: "title halo" });
    d.text(right.x0, plot.y1, "the same dots, dropped to their rays' heights", { dy: -8, cls: "small halo" });

    const early = Math.abs(chosen.dz);
    notes(d, [
      [["Chosen ray", "chosen"], [": height in the stop ", ""], [formatNumber(rho, 2), "value chosen"]],
      [["Crosses the axis ", ""], [early < 0.005 ? "at the paraxial focus"
        : `${formatNumber(early, 2)} mm ${chosen.dz < 0 ? "in front of" : "behind"}`, "value"],
        [early < 0.005 ? "" : " the paraxial focus", ""]],
      [["So its point is at ", ""], [`${formatNumber(chosen.dz, 2)} across, ${formatNumber(rho, 2)} up`, "value"]],
    ], { x: 60, y: 370 });
  };
  draw();
  const handle = d.handle(sx(0), sy(rho * a), {
    label: "Chosen ray: drag up and down the stop",
    keyStep: (a * ky) / 20,
    constrain: (x, y) => [sx(0), clamp(y, sy(0), sy(a))],
    onDrag: (x, y) => { state.rho = (y - side.axis) / (a * ky); draw(); },
  });
  return { diagram: d, set(rhoNew) { state.rho = rhoNew; handle.moveTo(sx(0), sy(rhoNew * a)); draw(); } };
}

/**
 * The four places where a real ray departs from a paraxial one, numbered in the order of the
 * contributions chart: 1 how soon it comes down to the axis (tan), 2 how the face leans where it
 * meets the glass (tilt), 3 where it meets the glass (sag), 4 how much it bends (sine). Both rays
 * are traced, through a fat lens so the gaps show.
 * @param {object} o  { f = 60, n = 1.5168, thickness = 14, h = 20 (the ray), semiDiameter = 24 }
 */
export function fourTermsDiagram(container, { f = 60, n = 1.5168, thickness = 14, h = 20, semiDiameter = 24 } = {}) {
  const lens = planoConvex({ f, n, thickness });
  const R = 1 / lens.surfaces[0].c;
  const zFocus = paraxialFocus(lens);
  const [zL, zR] = [-26, zFocus + 8];
  const d = new Diagram(container, { width: 900, height: 390, x: [zL, zR], y: [-8, semiDiameter + 6],
    label: "One outer ray through a lens, with the four places where it departs from a paraxial ray" });
  const real = traceRay(h, lens, EXACT);
  const ideal = traceRay(h, lens, PARAXIAL);
  const zCross = axisCrossing(real);
  const [, P, back] = real.points;
  const mark = (x, y, number) => {
    const g = d.group("step-mark");
    d.dot(x, y, 11, "", g);
    d.text(x, y, number, { anchor: "middle", dy: 5, parent: g });
  };

  d.polygon(lensOutline(lens, semiDiameter).map((p) => [p.z, p.y]), "glass");
  d.line(zL, 0, zR, 0, "axis");
  d.line(0, 0, 0, semiDiameter, "vertex-plane");
  d.text(0, h / 3, "flat plane", { anchor: "end", dx: -8, cls: "small" });

  // The lean of the face: its normal, from outside the glass towards the centre of the sphere.
  const phi = Math.asin(h / R);
  const along = (t) => [P.z - t * Math.cos(phi), P.y + t * Math.sin(phi)];
  d.line(...along(11), ...along(-9), "normal exact");
  d.angleArc(P.z, P.y, Math.PI, Math.PI - phi, 40);

  // The two rays.
  d.polyline([[0, h], ...ideal.points.slice(1).map((p) => [p.z, p.y]), [zFocus, 0]], "paraxial-law");
  d.polyline([[zL, h], [P.z, P.y], [back.z, back.y], [zCross, 0]], "ray marginal");
  d.dimension(0, h, P.z, h, "", { offset: -14 });
  d.angleArc(zCross, 0, Math.PI, Math.PI + Math.atan(real.slope), 70);
  d.dot(zCross, 0, 4, "crossing");
  d.text(zCross, 0, "crosses early", { anchor: "middle", dy: 20, cls: "small" });
  d.dot(zFocus, 0, 4, "focus");
  d.text(zFocus, 0, "paraxial focus", { anchor: "middle", dy: 20, cls: "small" });

  // Each number beside its place on the path, with its words next to it.
  const words = (x, y, text, anchor) => d.text(x, y, text, { anchor, baseline: "middle", cls: "notes halo" });
  const tiltAt = along(12.6);
  mark(-1.8, h + 1.8, "3");
  words(-3.4, h + 1.8, "sag: meets the glass late", "end");
  mark(...tiltAt, "2");
  words(tiltAt[0] - 1.6, tiltAt[1], "tilt: the face leans too far", "end");
  mark(P.z + 3.4, h + 1.6, "4");
  mark(back.z + 2.4, back.y + 1.4, "4");
  words(back.z + 4, back.y + 1.8, "sine: bends too much, at both faces", "start");
  mark(zCross - 10.5, 1.9, "1");
  words(zCross - 12.1, 1.9, "tan: drops too fast", "end");
  return { diagram: d };
}
