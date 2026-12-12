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

import { Diagram } from "./figure.js";
import { formatNumber } from "./scale.js";
import { traceRay, bendingPoint, lensOutline, PARAXIAL } from "./optics.js";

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

/**
 * A thin lens of focal length f bends a ray at height h so that its slope becomes -h/f. The ray
 * then drops h over a distance h / (h/f) = f: the same for every h.
 * @param {object} o  { f = 100, hMax = 25, h = 12.5 }
 */
export function thinLensDiagram(container, { f = 100, hMax = 25, h = 12.5 } = {}) {
  const d = new Diagram(container, { width: 560, height: 230, x: [-22, f * 1.12], y: [-hMax * 0.45, hMax * 1.12],
    label: "A thin lens bending a ray by h over f" });
  const state = { h };
  const draw = () => {
    d.clear();
    const { h } = state;
    d.line(-22, 0, f * 1.12, 0, "axis");
    d.line(0, -hMax * 0.4, 0, hMax, "thin-lens");
    d.text(0, hMax, "lens", { anchor: "middle", dy: -6, cls: "small" });
    // The same construction at half the height, faint, to show the bend halves too.
    d.polyline([[-22, h / 2], [0, h / 2], [f, 0]], "ray faint");
    d.polyline([[-22, h], [0, h], [f, 0]], "ray marginal");
    d.dot(f, 0, 3.5, "focus");
    d.text(f, 0, "F", { dy: 16, anchor: "middle", cls: "key" });
    d.dimension(0, 0, 0, h, "h", { offset: 14, labelDx: -10 });
    d.dimension(0, 0, f, 0, "f", { offset: 14, labelDy: 10 });
    d.angleArc(f, 0, Math.PI, Math.PI - Math.atan(h / f), 46, "u", { labelR: 58 });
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
  const d = new Diagram(container, { width: 560, height: 260, x: [-8, F * 1.15], y: [-hMax * 0.2, hMax * 1.08],
    label: "A ray's crossing distance: h over tan u against h over u" });
  const state = { h };
  const draw = () => {
    d.clear();
    const { h } = state;
    const u = h / F;
    const dist = h / Math.tan(u);
    d.line(-8, 0, F * 1.15, 0, "axis");
    d.line(0, -hMax * 0.15, 0, hMax, "thin-lens");
    d.polyline([[-8, h], [0, h], [dist, 0]], "ray marginal");
    d.line(dist, 0, F, -(F - dist) * Math.tan(u), "ray faint");
    d.polyline([[0, h], [F, 0]], "ray paraxial-law");
    d.rightAngle(0, 0, 0, 8);
    d.dimension(0, 0, 0, h, "h", { offset: 12, labelDx: -10 });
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

