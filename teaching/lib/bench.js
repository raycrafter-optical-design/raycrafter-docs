// Bench: the side view of an optical bench, drawn in SVG like RayCrafter's own: lenses, rays, the
// optical axis, the stop and marked planes, on a faint square grid. Drag to pan, wheel or pinch to
// zoom; +, - and 0 zoom in, out and back to fit when it has the keyboard focus. It does not zoom out
// past the fit view. The image plane can be dragged along the axis.
//
// The scene is given in mm (z along the axis, y up) and drawn in screen pixels at the current view,
// so lines and labels keep their size at any zoom.
//
// Use:
//   const bench = new Bench(element, { onImagePlane: (z) => ... });
//   bench.setScene({ lens: { outline: [{z, y}, ...] },
//                    rays: [{ points: [{z, y}, ...], cls: "ray", label: "marginal ray", labelCls: "marginal" }],
//                    planes: [{ z: 101.7, cls: "key-plane", label: "Paraxial focus" }],
//                    imagePlane: 101.7, extent: { z0: -20, z1: 115, y0: -20, y1: 20 } });
//   bench.fit();

import { svg, clear, pointsAttr, eventToViewBox, onDrag } from "./svg.js";
import { niceCeil, formatNumber } from "./scale.js";

export class Bench {
  /**
   * @param {HTMLElement} container  the bench fills it; give it a height in CSS
   * @param {object} [o]
   * @param {(z: number) => void} [o.onImagePlane]  called while the image plane is dragged
   * @param {string} [o.label]  accessible description
   */
  constructor(container, { onImagePlane = () => {}, label = "Side view of the lens and rays" } = {}) {
    this.container = container;
    this.onImagePlane = onImagePlane;
    this.svg = svg("svg", { class: "bench", tabindex: 0, role: "img", "aria-label": label }, container);
    this.layer = svg("g", {}, this.svg);
    this.planeGroup = svg("g", { class: "image-plane" }, this.svg);
    this.planeLine = svg("line", {}, this.planeGroup);
    this.planeHit = svg("line", { class: "hit" }, this.planeGroup);
    this.planeKnob = svg("circle", { r: 7, class: "knob", tabindex: 0, role: "slider",
      "aria-label": "Image plane position: drag, or use the arrow keys" }, this.planeGroup);
    this.planeLabel = svg("text", { "text-anchor": "middle" }, this.planeGroup);
    this.scene = null;
    this.view = { zc: 0, yc: 0, k: 1 };
    this.size = { w: 600, h: 300 };
    this.pointers = new Map();

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    this.setUpPanZoom();
    this.setUpPlaneDrag();
  }

  /** The drawing: see the file's comment for the fields. Keeps the current view. */
  setScene(scene) {
    this.scene = scene;
    this.render();
  }

  /** Move the image plane (mm) without calling onImagePlane. */
  setImagePlane(z) {
    if (this.scene) this.scene.imagePlane = z;
    this.renderPlane();
  }

  /** Show the scene's whole extent. */
  fit() {
    const { z0, z1, y0, y1 } = this.scene.extent;
    this.zoomTo({ z0, z1, y0, y1 });
  }

  /** The scale of the fit view, the furthest out the bench zooms. */
  fitScale() {
    return this.scene ? this.scaleFor(this.scene.extent) : 0;
  }

  /** The scale (px per mm) at which the region fills the bench, with a small margin. */
  scaleFor({ z0, z1, y0, y1 }) {
    return 0.92 * Math.min(this.size.w / (z1 - z0), this.size.h / (y1 - y0));
  }

  /** Show at least the region z0..z1, y0..y1 (mm), at the same scale across and up. */
  zoomTo({ z0, z1, y0, y1 }) {
    const k = this.scaleFor({ z0, z1, y0, y1 });
    this.view = { zc: (z0 + z1) / 2, yc: (y0 + y1) / 2, k };
    this.render();
  }

  /** Zoom by a factor about a screen point (default: the centre). */
  zoomBy(factor, sx = this.size.w / 2, sy = this.size.h / 2) {
    const z = this.toZ(sx);
    const y = this.toY(sy);
    const k = Math.min(2e5, this.view.k * factor);
    // Zooming out stops at the fit view, position and all.
    if (factor < 1 && k <= this.fitScale()) return this.fit();
    // Keep the point under (sx, sy) where it is.
    this.view = { k, zc: z - (sx - this.size.w / 2) / k, yc: y + (sy - this.size.h / 2) / k };
    this.render();
  }

  // Screen <-> mm.
  sx(z) { return this.size.w / 2 + (z - this.view.zc) * this.view.k; }
  sy(y) { return this.size.h / 2 - (y - this.view.yc) * this.view.k; }
  toZ(sx) { return this.view.zc + (sx - this.size.w / 2) / this.view.k; }
  toY(sy) { return this.view.yc - (sy - this.size.h / 2) / this.view.k; }

  resize() {
    const r = this.container.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    // Keep the same part of the scene in view: scale with the window, about the centre.
    if (this.fitted) this.view.k *= Math.min(r.width / this.size.w, r.height / this.size.h);
    this.size = { w: r.width, h: r.height };
    this.svg.setAttribute("viewBox", `0 0 ${r.width} ${r.height}`);
    if (this.scene && !this.fitted) {
      this.fitted = true;
      this.fit();
    } else if (this.view.k < this.fitScale()) this.fit(); // a change of shape can leave it too far out
    else this.render();
  }

  render() {
    clear(this.layer);
    if (!this.scene) return;
    const s = this.scene;
    const { w, h } = this.size;
    const g = (cls) => svg("g", { class: cls }, this.layer);
    const line = (parent, z1, y1, z2, y2, cls) =>
      svg("line", { x1: this.sx(z1), y1: this.sy(y1), x2: this.sx(z2), y2: this.sy(y2), class: cls || null }, parent);
    const path = (parent, points, cls, closed = false) =>
      svg(closed ? "polygon" : "polyline", { points: pointsAttr(points.map((p) => [this.sx(p.z), this.sy(p.y)])),
        class: cls || null, fill: closed ? null : "none" }, parent);

    // A square grid about 30 px across, in round mm.
    const step = niceCeil(30 / this.view.k);
    const grid = g("grid");
    for (let z = Math.ceil(this.toZ(0) / step) * step; z <= this.toZ(w); z += step) line(grid, z, this.toY(0), z, this.toY(h));
    for (let y = Math.ceil(this.toY(h) / step) * step; y <= this.toY(0); y += step) line(grid, this.toZ(0), y, this.toZ(w), y);

    line(g("axis"), this.toZ(0), 0, this.toZ(w), 0);

    const lens = g("lens");
    if (s.lens?.outline) path(lens, s.lens.outline, "glass", true);
    if (s.lens?.thin) {
      // A paraxial lens: a line with arrowheads pointing out, as RayCrafter draws it.
      const { z, h: half } = s.lens.thin;
      const t = g("thin-lens");
      line(t, z, -half, z, half);
      for (const sign of [1, -1]) {
        const x = this.sx(z);
        const y = this.sy(sign * half);
        svg("polygon", { points: pointsAttr([[x, y - sign * 9], [x - 6, y], [x + 6, y]]) }, t);
      }
    }

    const planes = g("planes");
    for (const p of s.planes ?? []) {
      const pg = svg("g", { class: p.cls }, planes);
      const half = p.h ?? null;
      if (half === null) line(pg, p.z, this.toY(0), p.z, this.toY(h));
      else line(pg, p.z, -half, p.z, half);
      if (p.label) {
        svg("text", { x: this.sx(p.z) + 4, y: half === null ? h - 8 : this.sy(-half) + 14, text: p.label }, pg);
      }
    }

    if (s.stop) {
      const stop = g("stop");
      const reach = Math.max(6 / this.view.k, s.stop.h * 0.12);
      for (const sign of [1, -1]) line(stop, s.stop.z, sign * s.stop.h, s.stop.z, sign * (s.stop.h + reach));
      svg("text", { x: this.sx(s.stop.z) - 4, y: this.sy(s.stop.h + reach) - 4, "text-anchor": "end", text: "stop" }, stop);
    }

    const ghosts = g("rays ghost");
    for (const r of s.ghostRays ?? []) path(ghosts, r.points, r.cls);
    const rays = g("rays");
    for (const r of s.rays ?? []) path(rays, r.points, r.cls);

    // Ray labels, just before the start of each labelled ray (hidden when that is off screen).
    const labels = g("ray-labels");
    for (const r of s.rays ?? []) {
      if (!r.label) continue;
      const { z, y } = r.points[0];
      if (this.sx(z) < 40 || this.sy(y) < 0 || this.sy(y) > h) continue;
      // Just above the ray's line, so a ray along the axis does not run through the words.
      svg("text", { x: this.sx(z) - 4, y: this.sy(y) - 5, "text-anchor": "end",
        class: r.labelCls ?? null, text: r.label }, labels);
    }

    // Scale bar, bottom left.
    const barMm = niceCeil(90 / this.view.k);
    const bar = g("scale-bar");
    const bx = 14;
    const by = h - 14;
    svg("polyline", { points: pointsAttr([[bx, by - 4], [bx, by], [bx + barMm * this.view.k, by], [bx + barMm * this.view.k, by - 4]]),
      fill: "none" }, bar);
    svg("text", { x: bx + (barMm * this.view.k) / 2, y: by - 6, "text-anchor": "middle",
      text: `${formatNumber(barMm, barMm < 0.01 ? 3 : barMm < 1 ? 2 : 0)} mm` }, bar);

    this.renderPlane();
  }

  renderPlane() {
    const z = this.scene?.imagePlane;
    this.planeGroup.setAttribute("visibility", z === undefined || z === null ? "hidden" : "visible");
    if (z === undefined || z === null) return;
    const x = this.sx(z);
    const { h } = this.size;
    for (const l of [this.planeLine, this.planeHit]) {
      Object.entries({ x1: x, x2: x, y1: 22, y2: h }).forEach(([k, v]) => l.setAttribute(k, v));
    }
    this.planeKnob.setAttribute("cx", x);
    this.planeKnob.setAttribute("cy", 22);
    this.planeLabel.setAttribute("x", x);
    this.planeLabel.setAttribute("y", 11);
    this.planeLabel.textContent = "image plane";
  }

  setUpPlaneDrag() {
    const drag = (event) => {
      const p = eventToViewBox(this.svg, event);
      const z = this.toZ(p.x);
      this.setImagePlane(z);
      this.onImagePlane(z);
    };
    for (const node of [this.planeHit, this.planeKnob]) onDrag(node, { onMove: drag });
    this.planeKnob.addEventListener("keydown", (event) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!d || !this.scene) return;
      event.preventDefault();
      event.stopPropagation();
      const z = this.scene.imagePlane + (d * 5) / this.view.k; // 5 px a press
      this.setImagePlane(z);
      this.onImagePlane(z);
    });
  }

  setUpPanZoom() {
    const el = this.svg;
    el.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      el.setPointerCapture(event.pointerId);
      this.pointers.set(event.pointerId, eventToViewBox(el, event));
      el.classList.add("panning");
    });
    el.addEventListener("pointermove", (event) => {
      if (!this.pointers.has(event.pointerId)) return;
      const p = eventToViewBox(el, event);
      const before = [...this.pointers.values()];
      const old = this.pointers.get(event.pointerId);
      this.pointers.set(event.pointerId, p);
      if (this.pointers.size === 1) {
        this.view.zc -= (p.x - old.x) / this.view.k;
        this.view.yc += (p.y - old.y) / this.view.k;
        this.render();
      } else if (this.pointers.size === 2) {
        // Pinch: zoom by the change in the distance between the two fingers, about their middle.
        const after = [...this.pointers.values()];
        const dist = (a) => Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        const mid = { x: (after[0].x + after[1].x) / 2, y: (after[0].y + after[1].y) / 2 };
        this.zoomBy(dist(after) / Math.max(dist(before), 1), mid.x, mid.y);
      }
    });
    const end = (event) => {
      this.pointers.delete(event.pointerId);
      if (this.pointers.size === 0) el.classList.remove("panning");
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("wheel", (event) => {
      event.preventDefault();
      const p = eventToViewBox(el, event);
      this.zoomBy(Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.05 : 0.0015)), p.x, p.y);
    }, { passive: false });
    el.addEventListener("keydown", (event) => {
      const actions = { "+": () => this.zoomBy(1.25), "=": () => this.zoomBy(1.25), "-": () => this.zoomBy(0.8),
        "0": () => this.fit() };
      if (actions[event.key]) {
        event.preventDefault();
        actions[event.key]();
      }
    });
  }
}

/** The y of a polyline [{z, y}] at z, or null if z is outside it. */
function interpolate(points, z) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if ((z - a.z) * (z - b.z) <= 0 && a.z !== b.z) return a.y + ((b.y - a.y) * (z - a.z)) / (b.z - a.z);
  }
  return null;
}
