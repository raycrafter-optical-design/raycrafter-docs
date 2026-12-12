// The plots of the teaching pages, each a Plot (plot.js). They take data already worked out (by
// optics.js) and only draw it, so the same plot serves any lens or stage.
//
// Each plot's scale is set separately from its data (setRange), so a page can hold the scale still
// while the data change: then sizes can be compared from stage to stage.
//
// Units are whatever the caller passes; the axis labels say which.

import { Plot } from "./plot.js";
import { svg } from "./svg.js";
import { formatNumber } from "./scale.js";

/**
 * Spot diagram: where rays from across the pupil land on the image plane, seen face on.
 * update({ points, edge, ghost, note }): points [[x, y], ...]; edge, the rays from the rim of the
 * pupil (drawn in the marginal-ray colour); ghost, an earlier spot in grey; note, text under the title.
 */
export class SpotDiagram extends Plot {
  constructor(container, options = {}) {
    super(container, { title: "Spot diagram", xLabel: "x (µm)", yLabel: "y (µm)", equalAspect: true,
      width: 300, height: 290, ...options });
  }

  /** Show from -limit to +limit on both axes. */
  setRange(limit) {
    this.setDomain([-limit, limit], [-limit, limit]);
    this.update();
  }

  draw({ points, edge = [], ghost = null, note = "" }) {
    if (ghost) this.dots(ghost, "spot", { ghost: true, r: 1.5 });
    this.dots(points, "spot");
    this.dots(edge, "spot edge", { r: 2.2 });
    this.hoverable([...points, ...edge], (x, y) => `r = ${formatNumber(Math.hypot(x, y), 1)} µm`);
    if (note) this.text(this.x.domain[0], this.y.domain[1], note, { dx: 6, dy: 14, cls: "note", parent: this.plotArea });
  }
}

/**
 * Ray fan: each ray's height on the image plane against its height in the pupil (-1 to 1).
 * update({ fan, ghost }): fan [[pupil, error], ...].
 */
export class RayFan extends Plot {
  constructor(container, options = {}) {
    super(container, { title: "Ray fan", xLabel: "height in the pupil", yLabel: "height on image plane (µm)",
      ...options });
  }

  /** Show errors from -limit to +limit. */
  setRange(limit) {
    this.setDomain([-1, 1], [-limit, limit]);
    this.update();
  }

  draw({ fan, ghost = null }) {
    if (ghost) this.series(ghost, "fan", { ghost: true });
    this.series(fan, "fan");
    const ends = [fan[0], fan.at(-1)];
    this.dots(ends, "fan edge", { r: 3 });
    this.hoverable(fan, (p, e) => `pupil ${formatNumber(p, 2)}: ${formatNumber(e, 1)} µm`);
  }
}

/**
 * Longitudinal aberration: where each ray crosses the axis, relative to the paraxial focus
 * (across), against its height in the pupil (up, 0 to 1).
 * update({ curve, ghost }): curve [[dz, pupil], ...].
 */
export class LongitudinalAberration extends Plot {
  constructor(container, options = {}) {
    super(container, { title: "Longitudinal aberration", xLabel: "crossing − paraxial focus (mm)",
      yLabel: "height in the pupil", ...options });
  }

  /** Show focus shifts from x0 to x1 (mm). */
  setRange(x0, x1) {
    this.setDomain([x0, x1], [0, 1.05]);
    this.update();
  }

  draw({ curve, ghost = null }) {
    if (ghost) this.series(ghost, "lsa", { ghost: true });
    this.series(curve, "lsa");
    this.dots([curve.at(-1)], "lsa edge", { r: 3 });
    this.hoverable(curve, (dz, p) => `pupil ${formatNumber(p, 2)}: ${formatNumber(dz, 3)} mm`);
  }
}

/**
 * A waterfall of contributions that add up to a total, one row per term, each bar running from
 * the sum so far to the sum after it. Rows that are "off" are drawn faint. A vertical line marks
 * `current`, with its label.
 * update({ rows: [{ label, value, on }], total: { label }, current: { value, label } })
 */
export class Waterfall extends Plot {
  constructor(container, options = {}) {
    super(container, { title: "Contributions", xLabel: "edge-ray focus error (mm)", yLabel: "", yTicks: 0,
      margin: { top: 30, right: 14, bottom: 42, left: 62 }, ...options });
  }

  setRange(x0, x1, rowCount) {
    this.rowCount = rowCount;
    this.setDomain([x0, x1], [-0.5, rowCount - 0.5]);
    this.update();
  }

  draw({ rows, total, current }) {
    const n = rows.length + 1;
    const rowY = (k) => n - 1 - k; // first row at the top
    let sum = 0;
    rows.forEach((row, k) => {
      const y = rowY(k);
      const end = sum + row.value;
      const cls = `bar ${row.value < 0 ? "negative" : "positive"} ${row.on ? "" : "off"}`;
      this.rect(sum, y - 0.32, end, y + 0.32, cls, this.plotArea);
      if (k < rows.length) this.line(end, y - 0.32, end, y - 0.68, "connector", this.plotArea);
      this.text(this.x.domain[0], y, row.label, { anchor: "end", dx: -6, baseline: "middle",
        cls: `row-label ${row.on ? "" : "off"}`, parent: this.root });
      const [x0, x1] = [Math.min(sum, end), Math.max(sum, end)];
      const labelX = x1 + (this.x.domain[1] - this.x.domain[0]) * 0.02;
      const fits = labelX < this.x.domain[1] - (this.x.domain[1] - this.x.domain[0]) * 0.15;
      this.text(fits ? x1 : x0, y, `${row.value > 0 ? "+" : ""}${formatNumber(row.value, 2)}`,
        { anchor: fits ? "start" : "end", dx: fits ? 4 : -4, baseline: "middle", cls: `value ${row.on ? "" : "off"}`,
          parent: this.plotArea });
      sum = end;
    });
    const y = rowY(rows.length);
    this.rect(0, y - 0.32, sum, y + 0.32, "bar total", this.plotArea);
    this.text(this.x.domain[0], y, total.label, { anchor: "end", dx: -6, baseline: "middle", cls: "row-label total",
      parent: this.root });
    this.text(sum / 2, y, formatNumber(sum, 2), { anchor: "middle", baseline: "middle", cls: "value inside",
      parent: this.plotArea });
    if (current) {
      this.line(current.value, this.y.domain[0], current.value, this.y.domain[1], "current", this.plotArea);
      // Inside the top of the plot, on whichever side of the line has room.
      const right = this.x.map(current.value) < (this.x.range[0] + this.x.range[1]) / 2;
      svg("text", { x: this.x.map(current.value) + (right ? 5 : -5), y: this.y.range[1] + 12,
        "text-anchor": right ? "start" : "end", class: "current-label", text: current.label }, this.plotArea);
    }
  }
}

/**
 * Curves of functions, for the diagrams that compare an exact formula with its shortcut, with a
 * draggable marker along x.
 * Options: marker: { value, min, max, onDrag(x), label }.
 * update({ curves: [{ points, cls, label, labelAt }], marks: [{ x, y, cls, label }], gaps: [{ x, y0, y1, label, anchor }] })
 */
export class FunctionPlot extends Plot {
  constructor(container, { marker = null, ...options } = {}) {
    super(container, options);
    if (marker) {
      this.marker = marker;
      this.markerHandle = this.handle(marker.value, 0, {
        label: marker.label ?? "Drag",
        keyStep: (marker.max - marker.min) / 50,
        constrain: (x) => [Math.min(marker.max, Math.max(marker.min, x)), this.y.domain[0]],
        onDrag: (x) => {
          this.marker.value = x;
          marker.onDrag(x);
        },
      });
    }
  }

  update(data = this.data) {
    super.update(data);
    if (this.markerHandle) this.markerHandle.moveTo(this.marker.value, this.y.domain[0]);
  }

  /** Move the marker from outside (e.g. to follow a linked diagram), without calling onDrag. */
  setMarker(x) {
    this.marker.value = x;
    this.update();
  }

  draw({ curves = [], marks = [], gaps = [] }) {
    for (const c of curves) {
      this.series(c.points, `curve ${c.cls ?? ""}`);
      if (c.label) {
        const [x, y] = c.labelAt ?? c.points.at(-1);
        this.text(x, y, c.label, { cls: `curve-label ${c.cls ?? ""}`, dx: c.labelDx ?? -4, dy: c.labelDy ?? -6,
          anchor: c.anchor ?? "end", parent: this.plotArea });
      }
      this.hoverable(c.points, c.hover ?? ((x, y) => `${formatNumber(x, 3)}, ${formatNumber(y, 3)}`));
    }
    for (const g of gaps) {
      this.line(g.x, g.y0, g.x, g.y1, "gap", this.plotArea);
      const left = g.anchor === "end";
      if (g.label) this.text(g.x, (g.y0 + g.y1) / 2, g.label, { cls: "gap-label", dx: left ? -6 : 6, baseline: "middle",
        anchor: g.anchor ?? "start", parent: this.plotArea });
    }
    if (this.marker) this.line(this.marker.value, this.y.domain[0], this.marker.value, this.y.domain[1], "marker", this.plotArea);
    for (const m of marks) {
      this.dot(m.x, m.y, 3.5, `mark ${m.cls ?? ""}`, this.plotArea);
      if (m.label) this.text(m.x, m.y, m.label, { cls: `mark-label ${m.cls ?? ""}`, dx: m.dx ?? 6, dy: m.dy ?? 4,
        anchor: m.anchor ?? "start", parent: this.plotArea });
    }
  }
}
