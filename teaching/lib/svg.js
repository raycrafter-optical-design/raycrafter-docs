// Small helpers for building SVG by hand. Colours and line styles are not set here: elements get
// CSS classes, and teaching.css colours them from the palette variables in style.css.

export const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Make an SVG element. Attributes with value null or undefined are skipped; `text` sets the
 * element's text. Appended to `parent` if one is given.
 */
export function svg(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue;
    if (key === "text") node.textContent = value;
    else node.setAttribute(key, value);
  }
  if (parent) parent.append(node);
  return node;
}

/** Remove all of a node's children. */
export function clear(node) {
  while (node.firstChild) node.firstChild.remove();
}

/** A points attribute ("x,y x,y ...") from [[x, y], ...], rounded to 0.01 px. */
export function pointsAttr(points) {
  return points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
}

/** The position of a pointer event in an SVG's viewBox coordinates. */
export function eventToViewBox(svgElement, event) {
  const point = new DOMPoint(event.clientX, event.clientY);
  return point.matrixTransform(svgElement.getScreenCTM().inverse());
}

/**
 * Make an element draggable with the pointer (mouse, pen or touch). The callbacks get the pointer
 * event; `onMove` is called while the pointer is down.
 */
export function onDrag(element, { onStart = () => {}, onMove = () => {}, onEnd = () => {} }) {
  element.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    element.setPointerCapture(event.pointerId);
    onStart(event);
    const move = (e) => onMove(e);
    const end = (e) => {
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", end);
      element.removeEventListener("pointercancel", end);
      onEnd(e);
    };
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", end);
    element.addEventListener("pointercancel", end);
  });
}
