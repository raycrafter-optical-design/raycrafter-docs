"""Put the contents list (``nav.html``) into every page, with the page's own entry marked.

The pages each carry a copy of the list, so that they stay plain HTML with no build step. Edit
``nav.html``, then run this from anywhere:

    python3 scripts/set_nav.py

It rewrites the ``<nav>`` of each ``.html`` page and of the sources of the generated pages
(``scripts/*_source.html``); a source's entry is marked as its page's.
"""

import re
from pathlib import Path

DOCS = Path(__file__).resolve().parent.parent
NAV = (DOCS / "scripts" / "nav.html").read_text(encoding="utf-8").strip()
SOURCES = {"api_page_source.html": "python-api.html", "seidel_lens_source.html": "seidel-lens.html"}


def nav_for(page_name: str) -> str:
    """The list with ``page_name``'s own top-level entry marked as the current page (the tour,
    which has no entry of its own, has its group open instead)."""
    if page_name == "tour.html":
        return NAV.replace("<details>", "<details open>", 1)
    return NAV.replace(f'<a href="{page_name}">', f'<a href="{page_name}" class="here">', 1)


def main() -> None:
    pages = {path: path.name for path in DOCS.glob("*.html")}
    pages |= {DOCS / "scripts" / source: page for source, page in SOURCES.items()}
    for path, page_name in sorted(pages.items()):
        text = path.read_text(encoding="utf-8")
        new = re.sub(r"<nav>.*?</nav>", lambda _: nav_for(page_name), text, count=1, flags=re.S)
        if new != text:
            path.write_text(new, encoding="utf-8")
            print("updated", path.relative_to(DOCS))


if __name__ == "__main__":
    main()
