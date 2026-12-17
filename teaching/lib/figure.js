// Figure: an SVG drawing in data coordinates, the base of every plot and diagram on the teaching
// pages. Diagram adds the geometry marks that explanations need: angle arcs, right-angle marks,
// dimension lines, arrows and draggable handles.
//
// A figure has a fixed viewBox (width x height, in "pixels") and scales with the page. Data
// coordinates map into the area inside the margins; y points up. With `equalAspect`, one data
// unit is the same length across and up, so circles and angles look right.
//
// Drawing is immediate: call clear(), then the drawing methods, whenever the data change. Handles
// live in their own layer, which clear() leaves alone, so a drag survives a redraw.
//
// Example:
//   const d = new Diagram(element, { width: 360, height: 220, x: [-1, 4], y: [-1, 2], equalAspect: true });
//   d.line(0, 0, 3, 0, "axis");
//   d.angleArc(0, 0, 0, 0.5, 30, "u");
//   d.handle(3, 1, { constrain: (x, y) => [3, Math.max(0, y)], onDrag: (x, y) => redraw(y) });

import { svg, clear, pointsAttr, eventToViewBox, onDrag } from "./svg.js";
import { LinearScale } from "./scale.js";

export class Figure {
  /**
   * @param {HTMLElement} container  the figure's SVG is appended here
   * @param {object} o
   * @param {number} [o.width=360] @param {number} [o.height=240]  viewBox size
   * @param {{top, right, bottom, left}} [o.margin]  space round the data area (viewBox units)
   * @param {number[]} [o.x=[0, 1]] @param {number[]} [o.y=[0, 1]]  data intervals shown
   * @param {boolean} [o.equalAspect=false]  widen one interval so both axes have the same scale
   * @param {string} [o.className]  extra CSS class for the SVG
   * @param {string} [o.label]  accessible description
   */
  constructor(container, { width = 360, height = 240, margin = {}, x = [0, 1], y = [0, 1],
    equalAspect = false, className = "", label = "" } = {}) {
    this.width = width;
    this.height = height;
    this.margin = { top: 8, right: 8, bottom: 8, left: 8, ...margin };
    this.equalAspect = equalAspect;
    this.svg = svg("svg", { viewBox: `0 0 ${width} ${height}`, class: `figure ${className}`.trim(),
      role: "img", "aria-label": label || null }, container);
    this.root = svg("g", {}, this.svg);
    this.controls = svg("g", { class: "controls" }, this.svg);
    this.setDomain(x, y);
  }

  /** Set the data intervals shown. With equalAspect the shorter one is widened about its centre. */
  setDomain(x, y) {
    const { top, right, bottom, left } = this.margin;
    const w = this.width - left - right;
    const h = this.height - top - bottom;
    let [x0, x1] = x;
    let [y0, y1] = y;
    if (this.equalAspect) {
      const k = Math.min(w / (x1 - x0), h / (y1 - y0));
      const xc = (x0 + x1) / 2;
      const yc = (y0 + y1) / 2;
      [x0, x1] = [xc - w / k / 2, xc + w / k / 2];
      [y0, y1] = [yc - h / k / 2, yc + h / k / 2];
    }
    this.x = new LinearScale([x0, x1], [left, left + w]);
    this.y = new LinearScale([y0, y1], [top + h, top]);
  }

  /** Remove everything drawn (not the handles). */
  clear() {
    clear(this.root);
  }

  /** A new group to draw into, e.g. so a set of marks can share a class. */
  group(cls = "", parent = this.root) {
    return svg("g", { class: cls || null }, parent);
  }

  /** Data point -> [px, py]. */
  px(x, y) {
    return [this.x.map(x), this.y.map(y)];
  }

  /** A straight line between two data points. */
  line(x1, y1, x2, y2, cls = "", parent = this.root) {
    const [a, b] = this.px(x1, y1);
    const [c, d] = this.px(x2, y2);
    return svg("line", { x1: a, y1: b, x2: c, y2: d, class: cls || null }, parent);
  }

  /** A polyline through data points [[x, y], ...]. Non-finite points are dropped. */
  polyline(points, cls = "", parent = this.root) {
    const p = points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)).map(([x, y]) => this.px(x, y));
    return svg("polyline", { points: pointsAttr(p), class: cls || null, fill: "none" }, parent);
  }

  /** A closed polygon through data points. */
  polygon(points, cls = "", parent = this.root) {
    return svg("polygon", { points: pointsAttr(points.map(([x, y]) => this.px(x, y))), class: cls || null }, parent);
  }

  /** A curve y = f(x) for x from x0 to x1. */
  curve(f, x0, x1, cls = "", parent = this.root, steps = 120) {
    const points = Array.from({ length: steps + 1 }, (_, k) => {
      const x = x0 + ((x1 - x0) * k) / steps;
      return [x, f(x)];
    });
    return this.polyline(points, cls, parent);
  }

  /** A dot of radius r pixels at a data point. */
  dot(x, y, r = 3, cls = "", parent = this.root) {
    const [cx, cy] = this.px(x, y);
    return svg("circle", { cx, cy, r, class: cls || null }, parent);
  }

  /** A rectangle between two data corners. */
  rect(x0, y0, x1, y1, cls = "", parent = this.root) {
    const [a, b] = this.px(x0, y0);
    const [c, d] = this.px(x1, y1);
    return svg("rect", { x: Math.min(a, c), y: Math.min(b, d), width: Math.abs(c - a), height: Math.abs(d - b),
      class: cls || null }, parent);
  }

  /**
   * Text at a data point, moved by (dx, dy) pixels. anchor: start, middle or end. baseline:
   * "middle" centres it vertically.
   */
  text(x, y, str, { cls = "", anchor = "start", dx = 0, dy = 0, baseline = null, parent = this.root } = {}) {
    const [px, py] = this.px(x, y);
    return svg("text", { x: px + dx, y: py + dy, "text-anchor": anchor, "dominant-baseline": baseline,
      class: cls || null, text: str }, parent);
  }

  /**
   * A draggable handle at a data point. `constrain(x, y)` returns the allowed [x, y] for a pointer
   * position (e.g. stay on a circle); `onDrag(x, y)` is called with it. Returns { moveTo(x, y) }
   * so the owner can move it when it redraws. Arrow keys move it too, by `keyStep` data units.
   */
  handle(x, y, { constrain = (a, b) => [a, b], onDrag: drag = () => {}, label = "Drag", keyStep = null } = {}) {
    const node = svg("circle", { r: 7, class: "handle", tabindex: 0, role: "slider", "aria-label": label },
      this.controls);
    const state = { x, y };
    const moveTo = (a, b) => {
      state.x = a;
      state.y = b;
      const [cx, cy] = this.px(a, b);
      node.setAttribute("cx", cx);
      node.setAttribute("cy", cy);
    };
    const set = (a, b) => {
      const [c, d] = constrain(a, b);
      moveTo(c, d);
      drag(c, d);
    };
    onDrag(node, {
      onStart: () => node.classList.add("dragging"),
      onMove: (event) => {
        const p = eventToViewBox(this.svg, event);
        set(this.x.invert(p.x), this.y.invert(p.y));
      },
      onEnd: () => node.classList.remove("dragging"),
    });
    node.addEventListener("keydown", (event) => {
      const step = keyStep ?? (this.x.domain[1] - this.x.domain[0]) / 100;
      const d = { ArrowRight: [step, 0], ArrowLeft: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[event.key];
      if (!d) return;
      event.preventDefault();
      event.stopPropagation();
      set(state.x + d[0], state.y + d[1]);
    });
    moveTo(x, y);
    return { moveTo, node };
  }
}

/** A Figure with the marks of a geometry diagram. Angles are in radians, counter-clockwise from +x. */
export class Diagram extends Figure {
  constructor(container, options = {}) {
    super(container, { equalAspect: true, ...options, className: `diagram ${options.className ?? ""}` });
  }

  /** The on-screen angle of a data direction at angle a (they differ when y is flipped or scaled). */
  screenAngle(a) {
    return Math.atan2(this.y.k * Math.sin(a), this.x.k * Math.cos(a));
  }

  /** A line from (x1, y1) to (x2, y2) with an arrowhead at the far end. */
  arrow(x1, y1, x2, y2, cls = "", parent = this.root, head = 7) {
    const g = this.group(`arrow ${cls}`.trim(), parent);
    this.line(x1, y1, x2, y2, "", g);
    const [a, b] = this.px(x1, y1);
    const [c, d] = this.px(x2, y2);
    const t = Math.atan2(d - b, c - a);
    const wing = (s) => [c - head * Math.cos(t + s), d - head * Math.sin(t + s)];
    svg("polygon", { points: pointsAttr([[c, d], wing(0.4), wing(-0.4)]), class: "head" }, g);
    return g;
  }

  /** A double-headed dimension line between two points, with a label at its middle. */
  dimension(x1, y1, x2, y2, label, { offset = 0, cls = "", labelDx = 0, labelDy = 0, anchor = "middle",
    parent = this.root } = {}) {
    const g = this.group(`dimension ${cls}`.trim(), parent);
    const [a, b] = this.px(x1, y1);
    const [c, d] = this.px(x2, y2);
    const len = Math.hypot(c - a, d - b) || 1;
    const [nx, ny] = [(-(d - b) / len) * offset, ((c - a) / len) * offset];
    const ends = [[a + nx, b + ny], [c + nx, d + ny]];
    svg("line", { x1: ends[0][0], y1: ends[0][1], x2: ends[1][0], y2: ends[1][1] }, g);
    const t = Math.atan2(d - b, c - a);
    for (const [[ex, ey], s] of [[ends[0], 0], [ends[1], Math.PI]]) {
      const wing = (w) => [ex + 6 * Math.cos(t + s + w), ey + 6 * Math.sin(t + s + w)];
      svg("polyline", { points: pointsAttr([wing(0.45), [ex, ey], wing(-0.45)]), fill: "none" }, g);
    }
    if (label) {
      svg("text", { x: (ends[0][0] + ends[1][0]) / 2 + labelDx, y: (ends[0][1] + ends[1][1]) / 2 + labelDy,
        "text-anchor": anchor, "dominant-baseline": "middle", text: label }, g);
    }
    return g;
  }

  /**
   * An arc marking the angle at (cx, cy) from direction a0 to direction a1, radius r pixels, with
   * an optional label just outside its middle.
   */
  angleArc(cx, cy, a0, a1, r, label = "", { cls = "", labelR = r + 12, parent = this.root } = {}) {
    const g = this.group(`angle ${cls}`.trim(), parent);
    const [X, Y] = this.px(cx, cy);
    const s0 = this.screenAngle(a0);
    let s1 = this.screenAngle(a1);
    // Sweep the short way round.
    while (s1 - s0 > Math.PI) s1 -= 2 * Math.PI;
    while (s0 - s1 > Math.PI) s1 += 2 * Math.PI;
    const points = Array.from({ length: 25 }, (_, k) => {
      const s = s0 + ((s1 - s0) * k) / 24;
      return [X + r * Math.cos(s), Y + r * Math.sin(s)];
    });
    svg("polyline", { points: pointsAttr(points), fill: "none" }, g);
    if (label) {
      const sm = (s0 + s1) / 2;
      svg("text", { x: X + labelR * Math.cos(sm), y: Y + labelR * Math.sin(sm), "text-anchor": "middle",
        "dominant-baseline": "middle", text: label }, g);
    }
    return g;
  }

  /** A small square marking a right angle at (cx, cy) between direction a and a + 90 degrees. */
  rightAngle(cx, cy, a, size = 9, cls = "", parent = this.root) {
    const [X, Y] = this.px(cx, cy);
    const s0 = this.screenAngle(a);
    const s1 = this.screenAngle(a + Math.PI / 2);
    const p = (s) => [X + size * Math.cos(s), Y + size * Math.sin(s)];
    const [ax, ay] = p(s0);
    const [bx, by] = p(s1);
    return svg("polyline", { points: pointsAttr([[ax, ay], [ax + bx - X, ay + by - Y], [bx, by]]), fill: "none",
      class: `right-angle ${cls}`.trim() }, parent);
  }
}
