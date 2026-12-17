// Ray tracing for the teaching pages: pure functions, no DOM, so they run in the browser and under
// `node --test` alike.
//
// The trace is meridional: rays stay in the plane containing the optical axis. Light travels from
// left to right along z; y is the height above the axis. Lengths are in mm, angles in radians.
//
// Its purpose is to take a real lens apart one approximation at a time. `traceRay` takes an
// `approximations` object with one flag per term that separates a real (exact) trace from a
// paraxial one. Each flag switches one or two lines, marked "APPROXIMATION" below:
//
//   sine  Snell's law n sin i = n' sin i' becomes n i = n' i'.
//   sag   The ray meets the surface on the flat plane through its vertex, not on the curved face.
//   tilt  The surface normal at height y leans at y/R, not arcsin(y/R).
//   tan   A ray's slope (height gained per unit of z) is its angle u, not tan u.
//
// With no flags set the trace is exact. With all four set it is a paraxial trace of the same thick
// lens, and every ray from a distant on-axis point crosses the axis at the same place.
//
// Sign conventions (those of most optics textbooks):
//   - u is the ray's angle to the axis, positive when the ray climbs.
//   - A surface's curvature c = 1/R is positive when its centre lies to the right of its vertex.
//   - The normal at height y leans at phi, with sin(phi) = c y. The angle of incidence is
//     i = u + phi, and after refraction u' = i' - phi.
//
// Off-axis fields: `traceRay` takes an optional starting angle, and every step works for a tilted
// ray (the surface intersection is a full line-circle solution), so fields can be added later. The
// spot, fan and longitudinal helpers below assume an on-axis object.

/** No approximations: an exact trace. */
export const EXACT = Object.freeze({ sine: false, sag: false, tilt: false, tan: false });

/** All four approximations: a paraxial trace. */
export const PARAXIAL = Object.freeze({ sine: true, sag: true, tilt: true, tan: true });

// ---------------------------------------------------------------------------------------------
// Lenses
//
// A lens is { surfaces: [...] } in order along z. A surface is one of:
//   { z, c, n }      a spherical (or flat, c = 0) refracting surface with its vertex at z,
//                    curvature c, and refractive index n after it;
//   { z, f, n }      an ideal thin lens of focal length f at z (n after it, normally 1).
// The medium before the first surface has index 1.
// ---------------------------------------------------------------------------------------------

/**
 * A plano-convex singlet with its first vertex at z = 0.
 * @param {object} p
 * @param {number} p.f          focal length (mm); with one flat face this is exact for any thickness
 * @param {number} p.n          refractive index of the glass
 * @param {number} p.thickness  centre thickness (mm)
 * @param {boolean} [p.flatFirst=false]  true for the flat face towards the light
 */
export function planoConvex({ f, n, thickness, flatFirst = false }) {
  const R = f * (n - 1);
  const surfaces = flatFirst
    ? [{ z: 0, c: 0, n }, { z: thickness, c: -1 / R, n: 1 }]
    : [{ z: 0, c: 1 / R, n }, { z: thickness, c: 0, n: 1 }];
  return { surfaces };
}

/** An ideal thin lens of focal length f at z: every approximation leaves it unchanged on axis. */
export function thinLens(f, z = 0) {
  return { surfaces: [{ z, f, n: 1 }] };
}

/** The depth of a face of curvature c at height y below the plane of its vertex (signed, along z). */
export function surfaceSag(c, y) {
  return c === 0 ? 0 : (c * y * y) / (1 + Math.sqrt(1 - c * c * y * y));
}

/**
 * The outline of a singlet for drawing: [{z, y}] round the glass, for faces cut off at height
 * semiDiameter. Only for a lens of two refracting surfaces.
 */
export function lensOutline(lens, semiDiameter, steps = 40) {
  const [front, back] = lens.surfaces;
  const face = (s, from, to) => Array.from({ length: steps + 1 }, (_, k) => {
    const y = from + ((to - from) * k) / steps;
    return { z: s.z + surfaceSag(s.c, y), y };
  });
  return [...face(front, -semiDiameter, semiDiameter), ...face(back, semiDiameter, -semiDiameter)];
}

/** The semi-aperture (radius of the stop, mm) that gives F-number N for focal length f. */
export function semiApertureForFNumber(f, N) {
  return f / (2 * N);
}

// ---------------------------------------------------------------------------------------------
// The trace
// ---------------------------------------------------------------------------------------------

/**
 * The direction a ray travels in for each unit of distance along it: (dz, dy).
 * APPROXIMATION tan: with the flag set, the ray climbs u per unit of z instead of tan u.
 */
function direction(u, approx) {
  return approx.tan ? [1, u] : [Math.cos(u), Math.sin(u)];
}

/** The slope dy/dz of a ray at angle u (see `direction`). */
function slope(u, approx) {
  return approx.tan ? u : Math.tan(u);
}

/**
 * Move a ray at (z, y) with angle u on to a surface. Returns the new [z, y], or null if it misses.
 */
function moveToSurface(z, y, u, surface, approx) {
  const [L, M] = direction(u, approx);
  const c = surface.c ?? 0;
  const dz = z - surface.z;
  // APPROXIMATION sag: meet the flat plane through the vertex instead of the curved face.
  const curve = approx.sag ? 0 : c;
  // Points on the face satisfy curve (dz^2 + y^2) - 2 dz = 0. Substituting the ray
  // (dz + s L, y + s M) gives a s^2 - 2 B s + C = 0; this root is the near one and is stable as
  // curve -> 0.
  const a = curve * (L * L + M * M);
  const B = L - curve * (dz * L + y * M);
  const C = curve * (dz * dz + y * y) - 2 * dz;
  const disc = B * B - a * C;
  if (disc < 0) return null;
  const s = C / (B + Math.sqrt(disc));
  // A surface behind the ray: it met the previous face beyond this one's edge (the lens has no rim).
  if (s < 0) return null;
  return [z + s * L, y + s * M];
}

/**
 * Bend a ray at height y with angle u through a surface, from index n to index nNext.
 * Returns the new angle, or NaN for total internal reflection or a ray beyond the sphere's edge.
 */
function refract(y, u, n, surface, approx) {
  if (surface.f !== undefined) {
    // An ideal thin lens sends every ray from one point to one point: slope' = slope - y/f.
    return approx.tan ? u - y / surface.f : Math.atan(Math.tan(u) - y / surface.f);
  }
  const c = surface.c;
  // The normal's lean phi from the axis, with sin(phi) = c y.
  // APPROXIMATION tilt: the lean grows in step with height, phi = c y, as a paraxial lens assumes.
  const phi = approx.tilt ? c * y : Math.asin(c * y);
  const i = u + phi;
  // APPROXIMATION sine: Snell's law on the angles themselves, n i = n' i'.
  const iNext = approx.sine ? (n * i) / surface.n : Math.asin((n * Math.sin(i)) / surface.n);
  return iNext - phi;
}

/**
 * Trace one meridional ray through a lens.
 *
 * The ray starts on the plane of the first surface's vertex at height h, at angle `angle` to the
 * axis (0 for an object at infinity on axis). It is not yet refracted there.
 *
 * @param {number} h             starting height (mm)
 * @param {object} lens          see "Lenses" above
 * @param {object} [approximations=EXACT]  { sine, sag, tilt, tan }; missing flags count as false
 * @param {object} [options]
 * @param {number} [options.angle=0]  starting angle (radians), for future off-axis fields
 * @returns {{points: {z: number, y: number}[], z: number, y: number, u: number, slope: number} | null}
 *   `points` are where the ray starts and meets each surface (for drawing); z, y, u are its state
 *   after the last surface and `slope` its dy/dz there. Null if the ray misses a surface, meets
 *   it beyond the lens's edge (where the faces cross), or is totally internally reflected.
 */
export function traceRay(h, lens, approximations = EXACT, { angle = 0 } = {}) {
  const approx = { ...EXACT, ...approximations };
  let z = lens.surfaces[0].z;
  let y = h;
  let u = angle;
  let n = 1;
  const points = [{ z, y }];
  for (const surface of lens.surfaces) {
    const hit = moveToSurface(z, y, u, surface, approx);
    if (!hit) return null;
    [z, y] = hit;
    u = refract(y, u, n, surface, approx);
    if (Number.isNaN(u)) return null;
    n = surface.n;
    points.push({ z, y });
  }
  return { points, z, y, u, slope: slope(u, approx) };
}

/** The height at which a traced ray (from `traceRay`) crosses the plane at zPlane. */
export function heightAt(ray, zPlane) {
  return ray.y + ray.slope * (zPlane - ray.z);
}

/**
 * Where a ray that entered parallel to the axis at height h, once traced, would have bent if all
 * its bending happened at one place: the z where its incoming line (y = h) meets its outgoing
 * line. For a paraxial trace this is the same plane (the principal plane) at every height.
 */
export function bendingPoint(h, ray) {
  return ray.z + (h - ray.y) / ray.slope;
}

/** Where a traced ray crosses the axis (Infinity if it leaves parallel to it). */
export function axisCrossing(ray) {
  return ray.slope === 0 ? Infinity : ray.z - ray.y / ray.slope;
}

/** The paraxial focus of a lens for an object at infinity on axis: the z where all rays meet. */
export function paraxialFocus(lens) {
  return axisCrossing(traceRay(1, lens, PARAXIAL));
}

/**
 * The effective focal length seen by a ray entering parallel to the axis at height h:
 * the entry height divided by the exit angle's slope. At small h this tends to the paraxial value.
 */
export function effectiveFocalLength(h, lens, approximations = EXACT) {
  return -h / traceRay(h, lens, approximations).slope;
}

// ---------------------------------------------------------------------------------------------
// Aberration plots for an on-axis object at infinity. By symmetry a ray at pupil height h behaves
// the same in every direction, so one meridional trace per height is enough.
// ---------------------------------------------------------------------------------------------

/**
 * Longitudinal spherical aberration of a ray at height h: where it crosses the axis, minus the
 * paraxial focus (mm). Negative means it crosses before (to the left of) the paraxial focus.
 */
export function longitudinalError(h, lens, approximations = EXACT) {
  return axisCrossing(traceRay(h, lens, approximations)) - paraxialFocus(lens);
}

/**
 * `longitudinalError` of the exact ray at height h, split by order: { third, fifth, higher, total }
 * (mm). The error is a series in even powers of the height, a h^2 + b h^4 + ...: the h^2 term is
 * third-order spherical aberration, the h^4 term fifth-order, and `higher` is the rest. a and b
 * are found from two rays near the axis, where the terms after them are too small to matter.
 */
export function longitudinalOrders(h, lens) {
  const f = effectiveFocalLength(1, lens, PARAXIAL);
  const [h1, h2] = [f / 200, f / 100];
  const [e1, e2] = [h1, h2].map((k) => longitudinalError(k, lens) / k ** 2); // each a + b k^2
  const b = (e2 - e1) / (h2 ** 2 - h1 ** 2);
  const a = e1 - b * h1 ** 2;
  const total = longitudinalError(h, lens);
  const [third, fifth] = [a * h ** 2, b * h ** 4];
  return { third, fifth, higher: total - third - fifth, total };
}

/** Heights from 0 to the semi-aperture in `count` equal steps (count + 1 values). */
function heights(semiAperture, count) {
  return Array.from({ length: count + 1 }, (_, k) => (semiAperture * k) / count);
}

/**
 * The longitudinal aberration curve: [{ h, pupil, dz }] for heights 0 .. semiAperture, where
 * pupil = h / semiAperture and dz is `longitudinalError` (at h = 0 its limit, 0).
 */
export function longitudinalCurve(lens, approximations, semiAperture, count = 50) {
  const zFocus = paraxialFocus(lens);
  return heights(semiAperture, count).map((h) => {
    const dz = h === 0 ? 0 : axisCrossing(traceRay(h, lens, approximations)) - zFocus;
    return { h, pupil: h / semiAperture, dz };
  });
}

/**
 * The ray fan at an image plane: [{ h, pupil, ey }] for pupil = -1 .. 1, where ey is the ray's
 * height at the plane (its transverse error, since the ideal image is on the axis).
 */
export function rayFan(lens, approximations, semiAperture, zImage, count = 50) {
  return heights(2 * semiAperture, 2 * count).map((s) => {
    const h = s - semiAperture;
    return { h, pupil: h / semiAperture, ey: heightAt(traceRay(h, lens, approximations), zImage) };
  });
}

/**
 * Sample points across a circular pupil of radius 1 in hexapolar rings: the centre, then ring k
 * (k = 1 .. rings) of 6k points at radius k / rings.
 */
export function hexapolarPupil(rings) {
  const points = [{ px: 0, py: 0 }];
  for (let k = 1; k <= rings; k++) {
    for (let j = 0; j < 6 * k; j++) {
      const t = (2 * Math.PI * j) / (6 * k);
      points.push({ px: (k / rings) * Math.cos(t), py: (k / rings) * Math.sin(t) });
    }
  }
  return points;
}

/**
 * The spot diagram at an image plane: [{ x, y }] (mm), one point per hexapolar pupil sample.
 * Each ring's height is traced once; the ray lands on the line through the axis in the same
 * direction as it entered, at its signed fan error.
 */
export function spotDiagram(lens, approximations, semiAperture, zImage, rings = 12) {
  const errorAtRadius = new Map();
  return hexapolarPupil(rings).map(({ px, py }) => {
    const r = Math.hypot(px, py);
    if (r === 0) return { x: 0, y: 0 };
    if (!errorAtRadius.has(r)) {
      errorAtRadius.set(r, heightAt(traceRay(r * semiAperture, lens, approximations), zImage));
    }
    const scale = errorAtRadius.get(r) / r;
    return { x: px * scale, y: py * scale };
  });
}

/** The RMS radius (mm) of a spot diagram's points about the axis. */
export function rmsRadius(spot) {
  return Math.sqrt(spot.reduce((sum, { x, y }) => sum + x * x + y * y, 0) / spot.length);
}

/**
 * The image plane z with the smallest RMS spot about the axis, over the same hexapolar sample as
 * `spotDiagram`. Each ray's height is linear in z, so the best plane is a least-squares solution:
 * with height y + s z, the RMS is least at z = -sum(y s) / sum(s^2).
 */
export function bestFocus(lens, approximations, semiAperture, rings = 12) {
  let ys = 0;
  let ss = 0;
  for (let k = 1; k <= rings; k++) {
    const ray = traceRay((k / rings) * semiAperture, lens, approximations);
    const y = heightAt(ray, 0); // the ray's height is y + slope * z
    // Each ring has 6k equally weighted points.
    ys += 6 * k * y * ray.slope;
    ss += 6 * k * ray.slope * ray.slope;
  }
  return -ys / ss;
}
