// Plot: a Figure with axes, ticks, a title, a faint "ghost" layer for an earlier result, and a
// readout of the point under the pointer. Subclasses (plots.js) draw their data in draw().
//
// Use:
//   class MyPlot extends Plot {
//     draw(data) { this.line(data.points, "series"); }
//   }
//   const p = new MyPlot(element, { title: "Error", xLabel: "x", yLabel: "y", x: [0, 1], y: [-1, 1] });
//   p.update({ points: [[0, 0], [1, 1]] });   // redraws axes and data
//
// Lines and points are in data coordinates, as [[x, y], ...]. Points added with hoverable() are
// shown in the readout when the pointer comes near them.

import { svg, eventToViewBox } from "./svg.js";
import { Figure } from "./figure.js";
import { niceTicks, formatTick } from "./scale.js";

export class Plot extends Figure {
  /**
   * As Figure, plus:
   * @param {string} [o.title]   drawn at the top left
   * @param {string} [o.xLabel]  under the x axis
   * @param {string} [o.yLabel]  beside the y axis
   * @param {number} [o.xTicks=5] @param {number} [o.yTicks=5]  about how many ticks
   */
  constructor(container, { title = "", xLabel = "", yLabel = "", xTicks = 5, yTicks = 5, ...options } = {}) {
    super(container, { width: 320, height: 250, margin: { top: 30, right: 14, bottom: 42, left: 54 },
      label: title, ...options, className: `plot ${options.className ?? ""}` });
    Object.assign(this, { title, xLabel, yLabel, xTicks, yTicks });
    this.hoverPoints = [];
    this.data = null;
    this.readout = svg("text", { class: "readout", "text-anchor": "end", x: this.width - this.margin.right,
      y: this.margin.top - 8 }, this.controls);
    this.hoverDot = svg("circle", { r: 4, class: "hover-dot", visibility: "hidden" }, this.controls);
    this.svg.addEventListener("pointermove", (event) => this.hover(event));
    this.svg.addEventListener("pointerleave", () => this.hover(null));
  }

  /** Redraw with new data (or the same data, e.g. after setDomain). */
  update(data = this.data) {
    this.data = data;
    this.clear();
    this.hoverPoints = [];
    this.drawAxes();
    this.plotArea = this.group("data");
    this.clipToArea(this.plotArea);
    if (data) this.draw(data);
  }

  /** Subclasses draw their data here. */
  draw() {}

  /** Clip a group to the data area, so out-of-range data do not spill over the axes. */
  clipToArea(group) {
    if (!this.clipId) {
      this.clipId = `clip-${Math.random().toString(36).slice(2)}`;
      const defs = svg("defs", {}, this.svg);
      const clip = svg("clipPath", { id: this.clipId }, defs);
      this.clipRect = svg("rect", {}, clip);
    }
    const [x0, x1] = this.x.range;
    const [y1, y0] = this.y.range;
    Object.entries({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 }).forEach(([k, v]) => this.clipRect.setAttribute(k, v));
    group.setAttribute("clip-path", `url(#${this.clipId})`);
  }

  /** The frame, grid, zero lines, ticks, labels and title. */
  drawAxes() {
    const g = this.group("axes");
    const [x0, x1] = this.x.domain;
    const [y0, y1] = this.y.domain;
    this.rect(x0, y0, x1, y1, "frame", g);
    // A tick count of 0 leaves that axis without ticks or grid.
    const xt = this.xTicks ? niceTicks(x0, x1, this.xTicks) : { ticks: [] };
    const yt = this.yTicks ? niceTicks(y0, y1, this.yTicks) : { ticks: [] };
    for (const v of xt.ticks) {
      this.line(v, y0, v, y1, v === 0 ? "zero" : "grid", g);
      this.text(v, y0, formatTick(v, xt.step), { anchor: "middle", dy: 15, cls: "tick", parent: g });
    }
    for (const v of yt.ticks) {
      this.line(x0, v, x1, v, v === 0 ? "zero" : "grid", g);
      this.text(x0, v, formatTick(v, yt.step), { anchor: "end", dx: -5, baseline: "middle", cls: "tick", parent: g });
    }
    const { left, right, top, bottom } = this.margin;
    svg("text", { x: left, y: top - 10, class: "title", text: this.title }, g);
    svg("text", { x: (left + this.width - right) / 2, y: this.height - 6, "text-anchor": "middle", class: "label",
      text: this.xLabel }, g);
    const yMid = (top + this.height - bottom) / 2;
    svg("text", { x: 13, y: yMid, "text-anchor": "middle", class: "label", transform: `rotate(-90 13 ${yMid})`,
      text: this.yLabel }, g);
  }

  /** A line through [[x, y], ...] in the data area. `ghost` draws it as an earlier result. */
  series(points, cls = "", { ghost = false } = {}) {
    return this.polyline(points, `${ghost ? "ghost" : ""} ${cls}`.trim(), this.plotArea);
  }

  /** Dots at [[x, y], ...] in the data area. */
  dots(points, cls = "", { r = 1.8, ghost = false } = {}) {
    const g = this.group(`${ghost ? "ghost" : ""} ${cls}`.trim(), this.plotArea);
    for (const [x, y] of points) if (Number.isFinite(x) && Number.isFinite(y)) this.dot(x, y, r, "", g);
    return g;
  }

  /** Make data points show `text(x, y)` in the readout when the pointer is near them. */
  hoverable(points, text) {
    for (const [x, y] of points) this.hoverPoints.push({ x, y, text: text(x, y) });
  }

  hover(event) {
    let best = null;
    if (event) {
      const p = eventToViewBox(this.svg, event);
      let bestD = 20;
      for (const h of this.hoverPoints) {
        const [px, py] = this.px(h.x, h.y);
        const d = Math.hypot(px - p.x, py - p.y);
        if (d < bestD) [best, bestD] = [h, d];
      }
    }
    this.readout.textContent = best ? best.text : "";
    this.hoverDot.setAttribute("visibility", best ? "visible" : "hidden");
    if (best) {
      const [cx, cy] = this.px(best.x, best.y);
      this.hoverDot.setAttribute("cx", cx);
      this.hoverDot.setAttribute("cy", cy);
    }
  }
}
