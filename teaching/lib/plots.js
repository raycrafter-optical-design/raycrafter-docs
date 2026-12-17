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
 * Rows of bars from zero, each made of parts laid end to end, with a key to the parts' colours
 * along the top and one piece of text at each bar's end.
 * update({ rows, key }): rows [{ label, parts: [{ value, cls }], note }], first row at the top;
 * key [{ label, cls }]. The parts of a row should share a sign. Set the scale with x and y in the
 * options: y is [-0.5, rows - 0.5].
 */
export class StackedBars extends Plot {
  constructor(container, options = {}) {
    super(container, { yLabel: "", yTicks: 0, margin: { top: 56, right: 14, bottom: 42, left: 54 }, ...options });
    // The title goes a line higher than Plot puts it, to leave room for the key under it.
    this.heading = this.title;
    this.title = "";
  }

  draw({ rows, key = [] }) {
    rows.forEach((row, k) => {
      const y = rows.length - 1 - k;
      let end = 0;
      for (const part of row.parts) {
        this.rect(end, y - 0.3, end + part.value, y + 0.3, `bar ${part.cls}`, this.plotArea);
        end += part.value;
      }
      this.text(this.x.domain[0], y, row.label, { anchor: "end", dx: -6, baseline: "middle", cls: "row-label" });
      if (row.note) {
        this.text(end, y, row.note, { anchor: end < 0 ? "end" : "start", dx: end < 0 ? -5 : 5, baseline: "middle", cls: "value" });
      }
    });
    // The key: a swatch and a label for each part, in a row under the title.
    const g = this.group("key");
    svg("text", { x: this.margin.left, y: this.margin.top - 36, class: "title", text: this.heading }, g);
    let x = this.margin.left;
    const yKey = this.margin.top - 16;
    for (const item of key) {
      svg("rect", { x, y: yKey - 6, width: 12, height: 12, class: `bar ${item.cls}` }, g);
      svg("text", { x: x + 17, y: yKey, "dominant-baseline": "middle", class: "key-label", text: item.label }, g);
      x += 17 + item.label.length * 7 + 18; // about the label's width, and a gap
    }
  }
}

/**
 * Spot diagram: where rays from across the pupil land on the image plane, seen face on.
 * update({ points, edge, ghost, note }): points [[x, y], ...]; edge, the rays from the rim of the
 * pupil (drawn in the marginal-ray colour); ghost, an earlier spot in grey; note, text under the title.
 * With groups [{ points, cls }], those points are picked out, each group in its own class, and the
 * rest are drawn faint.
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

  draw({ points, edge = [], ghost = null, note = "", groups = null }) {
    if (ghost) this.dots(ghost, "spot", { ghost: true, r: 1.5 });
    if (groups) {
      this.dots([...points, ...edge], "spot dim", { r: 1.2 });
      // The smallest group on top, so that where two rings coincide both show.
      for (const g of [...groups].sort((p, q) => q.points.length - p.points.length)) this.dots(g.points, g.cls, { r: 2.4 });
    } else {
      this.dots(points, "spot");
      this.dots(edge, "spot edge", { r: 2.2 });
    }
    this.hoverable([...points, ...edge], (x, y) => `r = ${formatNumber(Math.hypot(x, y), 1)} µm`);
    if (note) this.text(this.x.domain[0], this.y.domain[1], note, { dx: 6, dy: 14, cls: "note", parent: this.plotArea });
  }
}

/**
 * Ray fan: each ray's height on the image plane against its height in the pupil (-1 to 1).
 * update({ fan, ghost, groups }): fan [[pupil, error], ...]; groups [{ points, cls }], points to mark
 * on the line, each group in its own class.
 */
export class RayFan extends Plot {
  constructor(container, options = {}) {
    super(container, { title: "Ray fan", xLabel: "height in the stop (±1: its edges)", yLabel: "height on image plane (µm)",
      ...options });
  }

  /** Show errors from -limit to +limit. */
  setRange(limit) {
    this.setDomain([-1, 1], [-limit, limit]);
    this.update();
  }

  draw({ fan, ghost = null, groups = [] }) {
    if (ghost) this.series(ghost, "fan", { ghost: true });
    this.series(fan, "fan");
    const ends = [fan[0], fan.at(-1)];
    this.dots(ends, "fan edge", { r: 3 });
    for (const g of groups) this.dots(g.points, g.cls, { r: 4 });
    this.hoverable(fan, (p, e) => `stop ${formatNumber(p, 2)}: lands at ${formatNumber(e, 1)} µm`);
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
      yLabel: "height in the stop", ...options });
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
    this.hoverable(curve, (dz, p) => `stop ${formatNumber(p, 2)}: ${formatNumber(dz, 3)} mm`);
  }
}

/**
 * Signed contributions to a total, one row per term, each bar running from zero.
 * Rows that are "off" are drawn faint.
 * update({ rows: [{ label, value, on }] })
 */
export class ContributionBars extends Plot {
  constructor(container, options = {}) {
    super(container, { title: "Contributions", xLabel: "marginal ray's longitudinal error (mm)", yLabel: "", yTicks: 0,
      margin: { top: 30, right: 14, bottom: 42, left: 44 }, ...options });
  }

  setRange(x0, x1, rowCount) {
    this.setDomain([x0, x1], [-0.5, rowCount - 0.5]);
    this.update();
  }

  draw({ rows }) {
    rows.forEach((row, k) => {
      const y = rows.length - 1 - k; // first row at the top
      const off = row.on ? "" : "off";
      this.rect(0, y - 0.32, row.value, y + 0.32, `bar ${row.value < 0 ? "negative" : "positive"} ${off}`, this.plotArea);
      this.text(this.x.domain[0], y, row.label, { anchor: "end", dx: -6, baseline: "middle",
        cls: `row-label ${off}`, parent: this.root });
      this.text(row.value, y, `${row.value > 0 ? "+" : ""}${formatNumber(row.value, 2)}`,
        { anchor: row.value < 0 ? "end" : "start", dx: row.value < 0 ? -4 : 4, baseline: "middle",
          cls: `value ${off}`, parent: this.plotArea });
    });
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
