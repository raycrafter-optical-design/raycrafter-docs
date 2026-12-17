"""Put the top bar and the section's contents list into every page.

The site has five sections (about, install, user guide, teaching, validation), each with its own
contents list in ``nav.html``. A page belongs to the section whose list links to it, and shows that
list, with its own entry marked, beside the text. A section of one page (install) shows no list.

The pages each carry a copy of their list, so that they stay plain HTML with no build step. The top
bar itself is drawn by ``theme/topbar.js``; this script only sets the section it marks. Edit
``nav.html``, then run this from anywhere:

    python3 scripts/set_nav.py

It rewrites the top bar's ``<script>`` and the ``<nav class="side">`` of each ``.html`` page and of
the sources of the generated pages (``scripts/*_source.html``); a source's entry is marked as its
page's. The home page (``index.html``) has no section and no list.
"""

import re
from pathlib import Path

DOCS = Path(__file__).resolve().parent.parent
NAV_FILE = (DOCS / "scripts" / "nav.html").read_text(encoding="utf-8")
SOURCES = {"api_page_source.html": "python-api.html", "seidel_lens_source.html": "seidel-lens.html"}
NAVS = {
    match.group(1): match.group(0).replace(f' data-section="{match.group(1)}"', "")
    for match in re.finditer(r'<nav class="side" data-section="(\w+)">.*?</nav>', NAV_FILE, flags=re.S)
}
TOPBAR = re.compile(r'<script src="theme/topbar\.js"[^>]*></script>')
SIDE = re.compile(r'<nav class="side">.*?</nav>', flags=re.S)


def section_of(page_name: str) -> str | None:
    """The section whose list links to ``page_name`` (or to an anchor in it), or None."""
    for section, nav in NAVS.items():
        if f'href="{page_name}"' in nav or f'href="{page_name}#' in nav:
            return section
    return None


def nav_for(page_name: str, section: str) -> str:
    """The section's list with ``page_name``'s own entry marked as the current page (the tour,
    which has no entry of its own, has its group open instead). Empty for a section of one page."""
    nav = NAVS[section]
    if nav.count("<a ") < 2:
        return '<nav class="side"></nav>'
    if page_name == "tour.html":
        return nav.replace("<details>", "<details open>", 1)
    return nav.replace(f'<a href="{page_name}">', f'<a href="{page_name}" class="here">', 1)


def main() -> None:
    pages = {path: path.name for path in DOCS.glob("*.html")}
    pages |= {DOCS / "scripts" / source: page for source, page in SOURCES.items()}
    for path, page_name in sorted(pages.items()):
        text = path.read_text(encoding="utf-8")
        section = section_of(page_name)
        attribute = f' data-section="{section}"' if section else ""
        new = TOPBAR.sub(lambda _: f'<script src="theme/topbar.js"{attribute}></script>', text, count=1)
        if section:
            new = SIDE.sub(lambda _: nav_for(page_name, section), new, count=1)
        if new != text:
            path.write_text(new, encoding="utf-8")
            print("updated", path.relative_to(DOCS))
        if "theme/topbar.js" not in new:
            print("no top bar in", path.relative_to(DOCS))


if __name__ == "__main__":
    main()
