# Making interactive teaching pages

Instructions for agents (and people) building pages in `teaching/`, such as
`teaching/spherical-aberration.html`. The regular documentation pages do not need any of this.

## The rules

- Plain HTML, CSS and ES modules, drawn in SVG. No build step, no libraries, no canvas.
- Words go in the HTML, so they can be edited without touching code. The page's own JS holds
  only its stages and the wiring; anything another page could use goes in `teaching/lib/`.
- Colours come from the palette variables in `style.css` (copied from `raycrafter/palette.py`),
  set through CSS classes in `teaching/teaching.css`. Do not write colours into JS.
- Every equation or trig step in the text gets a small diagram: labelled, and draggable where
  that helps. Use the existing diagram helpers before writing new ones.
- Plots keep one scale across a page's stages, so sizes can be compared. Rescale only when the
  user changes something that should change the scale (the aperture, say).
- Prose: plain, short, British English. Each stage: a few short paragraphs, its diagrams, and a
  "Try:" box with one or two things to do.
- Preview with `python3 -m http.server` in the docs folder (ES modules do not load from
  `file://`), then open `http://localhost:8000/teaching/<page>.html`.

## Page layout

Copy `spherical-aberration.html` for the skeleton: header, `#stages` (the StageBar), a caption,
the workspace (bench panel with its toolbar on the left, a 2 x 2 grid of plots on the right), then
`<main class="stage-text">` with one `<section data-stage="N">` per stage (only the current one is
shown) and a `<section class="always">` for what applies to all. The workspace stacks under
1100 px wide; the plots go to one column under 560 px.

The page is not in the docs' contents list layout (it is too wide for it); add a link to it in
`scripts/nav.html` and run `python3 scripts/set_nav.py`.

## The library (`teaching/lib/`)

| File | What |
|---|---|
| `optics.js` | Pure functions, no DOM. Meridional ray trace with switchable approximations, plus spot, fan, longitudinal and best-focus helpers. |
| `scale.js` | Pure: `LinearScale`, `niceCeil`, `niceTicks`, `formatTick`, `formatNumber` (real minus signs). |
| `svg.js` | `svg(tag, attrs, parent)`, `clear`, `pointsAttr`, `eventToViewBox`, `onDrag`. |
| `figure.js` | `Figure` (an SVG in data coordinates: line, polyline, polygon, curve, dot, rect, text, `handle`) and `Diagram` (equal aspect; arrow, dimension, angleArc, rightAngle). |
| `plot.js` | `Plot extends Figure`: axes, ticks, title, ghost layer, hover readout. Subclass and implement `draw(data)`; call `update(data)`. |
| `plots.js` | `SpotDiagram`, `RayFan`, `LongitudinalAberration` (each `setRange(...)` then `update(...)`), `Waterfall` (contributions adding to a total) and `FunctionPlot` (curves with a draggable marker, for "exact against shortcut" diagrams). |
| `bench.js` | `Bench`: side view with lens, rays, stop, planes, draggable image plane; pan, wheel/pinch zoom, `fit()`, `zoomTo()`. |
| `stages.js` | `StageBar`: numbered buttons, previous/next, arrow keys, `#stage=N` in the address. |
| `diagrams.js` | Ready-made explanatory diagrams: `thinLensDiagram`, `refractionDiagram`, `sagDiagram`, `tiltDiagram`, `slopeDiagram`, `bendingDiagram`. Each returns `{ diagram, set(...) }` so two can be linked. |

### optics.js in brief

- A lens is `{ surfaces: [{ z, c, n }, ...] }` (spherical faces) or `{ surfaces: [{ z, f, n }] }`
  (ideal thin lens); see `planoConvex` and `thinLens`.
- `traceRay(h, lens, approximations, { angle })` returns `{ points, z, y, u, slope }` or null.
  `approximations = { sine, sag, tilt, tan }`: each flag is one marked line in the code. `EXACT`
  and `PARAXIAL` are the two ends.
- Signs: z to the right, y up, u positive when the ray climbs, c > 0 when the centre is to the
  right. "Error" is axis crossing minus `paraxialFocus(lens)`.
- Off-axis fields: `traceRay` already takes a starting angle and does a full line-circle
  intersection. The spot, fan and longitudinal helpers assume an on-axis object and use its
  symmetry; off-axis pages need sagittal rays too (a 3D trace), which is not written yet.

### Drawing conventions

- Diagram classes in `teaching.css`: `ray`, `ray marginal`, `paraxial-law` (dashed burnt orange:
  "the shortcut"), `exact` (ink), `glass`, `surface`, `normal`, `triangle`, `dimension`, `angle`,
  `key`, `small`, `value`. Reuse them so every page reads the same way: solid ink or blue is the
  exact thing, dashed orange is the paraxial shortcut.
- `Figure.handle()` puts the handle in a layer that `clear()` leaves alone, so redraw freely
  while dragging. Handles also move with the arrow keys.
- Text that should stand out of a line drawing (ray labels) uses `paint-order: stroke` with a
  paper-coloured stroke.

## Checks before handing over

1. `node --test` in the docs folder (tests in `teaching/test/`). Physics numbers that a page
   quotes belong in a test; check a new lens against an independent tracer (Optiland is in
   `~/uv_venvs/raycrafter_mac`) once, and store the values in the test.
2. Serve the folder and step through every stage in a browser: keyboard (arrow keys), pan, zoom,
   drag the image plane and each diagram's handle, the overlay, a narrow window (about 420 px).
   No console errors. Playwright is installed in `~/uv_venvs/raycrafter_mac` for screenshots.
3. Numbers in the HTML text (which are static) match what the page computes at its default
   settings.
4. Ask before pushing: `main` of this repo is the live site.
