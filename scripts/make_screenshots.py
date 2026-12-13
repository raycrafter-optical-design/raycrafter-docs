"""Render the screenshots used in the documentation, without needing a visible display.

Run from the RayCrafter repository so that its environment is used:

    cd path/to/raycrafter
    QT_QPA_PLATFORM=offscreen uv run python path/to/raycrafter-docs/scripts/make_screenshots.py \
        path/to/raycrafter-docs/img [NAME ...]

NAME picks some of the pictures (``PICTURES``, e.g. ``seidel``); with none, all are made.

The 3D view has no picture: OpenGL cannot be drawn off screen. The comparison of named
designs and the report's Seidel card are web pages, so this script only writes them (to
``comparison.html`` and ``seidel_card.html`` in the system's temporary folder); picture them
with a headless browser, for example:

    chrome --headless --window-size=1100,1000 --screenshot=img/comparison.png comparison.html
    chrome --headless --hide-scrollbars --window-size=1000,385 --virtual-time-budget=3000 \
        --screenshot=img/seidel-card.png seidel_card.html
"""

import sys
import tempfile
from pathlib import Path

from PyQt6.QtWidgets import QApplication

from raycrafter import Bench
from raycrafter.gui.main_window import MainWindow
from raycrafter.gui.style import app_palette, force_light_colour_scheme
from raycrafter.gui.tool_palette import Tool
from raycrafter.report.comparison import ComparedDesign, build_comparison_html


def settle(app: QApplication, window: MainWindow) -> None:
    """Let pending timers and redraws finish, including the slow analysis plots."""
    # Twice: the first pass lays out the widgets, the second draws at their final sizes.
    for _ in range(2):
        window.update_timer.stop()
        window.slow_timer.stop()
        window.recompute_and_redraw()
        window.update_slow_plots()
        for _ in range(5):
            app.processEvents()


def save(widget, output_dir: Path, name: str) -> None:
    """Save a screenshot of one widget as a PNG."""
    widget.grab().save(str(output_dir / f"{name}.png"))
    print("wrote", name)


def new_window(app: QApplication) -> MainWindow:
    """A shown window with an empty bench and one 10 mm beam (File > New), kept at its usual
    size."""
    window = MainWindow()
    window.model.new_design()
    window.side_view.rebuild_element_graphics()
    window.show()
    app.processEvents()
    return window


def redraw_design(app: QApplication, window: MainWindow) -> None:
    """Draw a design that was changed through the model, behind the window's back."""
    window.side_view.rebuild_element_graphics()
    window.field_editor.refresh()
    settle(app, window)


def add_paraxial_lens(model, focal_length_mm: float, z: float) -> None:
    """Put an ideal thin lens on the bench at z (mm)."""
    model.insert_element(model.make_paraxial_lens(focal_length_mm, z))


def two_lenses(window: MainWindow) -> None:
    """Two achromats and two beams, at 0 and 3 degrees, coloured by angle."""
    model = window.model
    model.add_lens("AC254-100-A")
    model.add_lens("AC254-050-A")
    model.set_gap(0, 30.0)
    model.add_field()
    model.state.fields[1].angle_deg = 3.0
    model.set_colour_rule("angle")
    model.select_field(0)
    model.autofocus()


def main_window_pictures(app: QApplication, output_dir: Path) -> None:
    """The main window, and the panels its tools and menus show."""
    window = new_window(app)
    two_lenses(window)
    redraw_design(app, window)
    save(window, output_dir, "main-window")

    window.spot_tabs.setCurrentIndex(1)
    settle(app, window)
    save(window, output_dir, "through-focus")
    window.spot_tabs.setCurrentIndex(0)

    window.tools.choose_tool(Tool.ADD_FIELD)
    window.model.select_field(1)
    window.field_editor.refresh()
    settle(app, window)
    save(window.field_editor, output_dir, "field-panel")
    window.tools.choose_tool(Tool.MOVE)

    window.tools.choose_tool(Tool.ADD_CATALOGUE_LENS)
    window.lens_browser.search_box.setText("AC254-1")
    settle(app, window)
    save(window, output_dir, "lens-browser")
    window.tools.choose_tool(Tool.MOVE)

    window.model.add_aperture(diameter_mm=8.0)
    window.model.autofocus()
    redraw_design(app, window)
    window.open_bench_viewer()
    settle(app, window)
    save(window.bench_viewer, output_dir, "bench-viewer")
    window.bench_viewer.close()


def gap_pictures(app: QApplication, output_dir: Path) -> None:
    """The side view with a source plane, a Plossl pair and locked gaps."""
    window = new_window(app)
    model = window.model
    model.add_lens("AC254-200-A")
    model.add_lens("AC254-150-A")
    model.set_gap(0, 90.0)
    model.make_plossl(1)
    model.set_source_gap_locked(False)
    model.set_source_gap(60.0)
    model.autofocus()
    model.set_gap_locked(2, True)  # the gap to the image plane
    redraw_design(app, window)
    save(window.side_view, output_dir, "gaps")


def focal_point_pictures(app: QApplication, output_dir: Path) -> None:
    """A 4f relay with the second lens selected, so that its focal points are marked."""
    window = new_window(app)
    model = window.model
    add_paraxial_lens(model, 100.0, z=80.0)
    add_paraxial_lens(model, 150.0, z=330.0)
    model.state.image_z = 480.0
    redraw_design(app, window)
    window.side_view.set_selected_element(1)
    window.side_view.guide.update()
    app.processEvents()
    save(window.side_view, output_dir, "focal-points")


def stop_pictures(app: QApplication, output_dir: Path) -> None:
    """An aperture as the stop between two lenses, with the beams filling it.

    The stop is kept away from the first lens's focal plane, where a beam shrinks to a
    point and so cannot fill it.
    """
    window = new_window(app)
    model = window.model
    add_paraxial_lens(model, 100.0, z=50.0)
    add_paraxial_lens(model, 100.0, z=250.0)
    model.insert_element(model.make_aperture(100.0, diameter_mm=6.0))
    model.add_field()
    model.state.fields[1].angle_deg = 3.0
    model.set_colour_rule("angle")
    model.select_field(0)
    model.set_stop(1)
    model.set_fields_fill_stop(True)
    model.state.image_z = 350.0
    redraw_design(app, window)
    unfilled = [values for values in model.trace_fast().stop_values if values is None]
    assert not unfilled, "every beam should fill the stop"
    save(window.side_view, output_dir, "aperture-stop")


def detector_pictures(app: QApplication, output_dir: Path) -> None:
    """A defocused image plane with a detector smaller than the spots."""
    window = new_window(app)
    two_lenses(window)
    model = window.model
    model.state.image_z += 12.0
    model.set_detector(shape="rectangle", width_mm=4.0, height_mm=3.0)
    window.show_detector_tab()
    window.mtf_tabs.setCurrentIndex(1)  # the ray fan: the MTF of so blurred a spot is unreadable
    redraw_design(app, window)
    window.side_view.detector.set_selected(True)
    window.tools.on_detector_selected(True)
    app.processEvents()
    save(window, output_dir, "detector")


def microscope_pictures(app: QApplication, output_dir: Path) -> None:
    """The basic microscope example with a real tube lens, showing grid distortion."""
    window = new_window(app)
    model = window.model
    model.new_design_from_example("Basic microscope")
    model.replace_lens(1, model.make_lens("AC254-200-A"))
    model.state.fields[1].height_y_mm = 0.8
    model.autofocus()
    window.field_tabs.setCurrentIndex(1)
    redraw_design(app, window)
    save(window, output_dir, "microscope")


def analysis_tab_pictures(app: QApplication, output_dir: Path) -> None:
    """The newer plot tabs: close-ups of the focus, the wavefront and colour."""
    window = new_window(app)
    model = window.model
    model.add_lens("LA1509-A")
    model.state.fields[0].diameter_mm = 8.0
    model.state.fields[0].wavelength_nm = 486.1
    for wavelength_nm in (587.6, 656.3):
        model.add_field()
        model.state.fields[-1].wavelength_nm = wavelength_nm
    model.select_field(1)
    model.autofocus()

    window.spot_tabs.setCurrentWidget(window.focal_rays_panel)
    window.mtf_tabs.setCurrentWidget(window.footprint_panel)
    window.field_tabs.setCurrentWidget(window.colour_panel)
    redraw_design(app, window)
    save(window, output_dir, "colour-and-focus")

    window.spot_tabs.setCurrentWidget(window.psf_panel)
    window.mtf_tabs.setCurrentWidget(window.rms_vs_field_panel)
    window.field_tabs.setCurrentWidget(window.wavefront_panel)
    redraw_design(app, window)
    save(window, output_dir, "wavefront")


def scan_system_pictures(app: QApplication, output_dir: Path) -> None:
    """The 4f scan system example: collimated output, back aperture and vignetting."""
    window = new_window(app)
    window.model.new_design_from_example("4f scan system")
    window.spot_tabs.setCurrentWidget(window.spot_panel)
    window.mtf_tabs.setCurrentWidget(window.vignetting_panel)
    window.field_tabs.setCurrentWidget(window.back_aperture_panel)
    redraw_design(app, window)
    window.side_view.fit_to_design()
    settle(app, window)
    save(window, output_dir, "scan-system")


def light_guide_pictures(app: QApplication, output_dir: Path) -> None:
    """The "Relay imaging an optical fibre" example, with its field panel and the image of the
    core in the spot diagram."""
    window = new_window(app)
    window.model.new_design_from_example("Relay imaging an optical fibre")
    window.tools.choose_tool(Tool.ADD_FIELD)
    redraw_design(app, window)
    window.side_view.fit_to_design()
    settle(app, window)
    save(window, output_dir, "light-guide")
    save(window.field_editor, output_dir, "light-guide-panel")
    window.tools.choose_tool(Tool.MOVE)


def teaching_pictures(app: QApplication, output_dir: Path) -> None:
    """The teaching overlays on two paraxial lenses with a stop between them."""
    window = new_window(app)
    model = window.model
    add_paraxial_lens(model, 150.0, z=150.0)
    add_paraxial_lens(model, 100.0, z=250.0)
    model.insert_element(model.make_aperture(200.0, diameter_mm=14.0))
    model.add_field()
    model.state.fields[1].angle_deg = 5.0
    model.select_field(1)
    model.set_stop(1)
    model.autofocus()
    window.set_teaching_groups({"rays", "pupils"})
    redraw_design(app, window)
    save(window.side_view, output_dir, "teaching-rays")

    # Lenses closer together keep the focal points and principal planes apart in the picture.
    model.state.elements[0].z, model.state.elements[1].z = 150.0, 190.0
    model.state.elements[2].z = 230.0
    model.autofocus()
    window.set_teaching_groups({"cardinal", "lengths"})
    redraw_design(app, window)
    save(window.side_view, output_dir, "teaching-cardinal")


def vignetting_pictures(app: QApplication, output_dir: Path) -> None:
    """The vignetting plot of a design whose small second lens cuts off tilted beams."""
    window = new_window(app)
    model = window.model
    model.add_lens("AC254-100-A")
    model.add_lens("AC127-050-A")
    model.set_gap(0, 55.0)
    model.state.fields[0].diameter_mm = 12.0
    model.add_field()
    model.state.fields[1].angle_deg = 8.0
    model.select_field(0)
    model.autofocus()
    window.mtf_tabs.setCurrentWidget(window.vignetting_panel)
    redraw_design(app, window)
    save(window.vignetting_panel, output_dir, "vignetting")


def focus_notice_pictures(app: QApplication, output_dir: Path) -> None:
    """The bar that says a lens change took a plane off a focal point."""
    window = new_window(app)
    window.model.new_design_from_example("Basic microscope")
    redraw_design(app, window)
    window.model.replace_lens(0, window.model.make_paraxial_lens(9.0, z=0.0))
    redraw_design(app, window)
    assert window.focus_notice.isVisible(), "the notice should be showing"
    save(window, output_dir, "focus-notice")


def glass_pictures(app: QApplication, output_dir: Path) -> None:
    """The window of transmission and pulse dispersion, at 920 nm."""
    window = new_window(app)
    model = window.model
    model.add_lens("AC254-100-B")
    model.add_lens("AC254-050-B")
    model.state.fields[0].wavelength_nm = 920.0
    model.autofocus()
    redraw_design(app, window)
    window.glass_readout.show_dialog()
    settle(app, window)
    save(window.glass_readout.dialog, output_dir, "glass")
    window.glass_readout.dialog.close()


def image_simulation_pictures(app: QApplication, output_dir: Path) -> None:
    """A chessboard as a single plano-convex lens images it."""
    window = new_window(app)
    model = window.model
    model.add_lens("LA1509-A")
    model.state.fields[0].diameter_mm = 10.0
    model.state.fields[0].wavelength_nm = 587.6
    model.add_field()
    model.state.fields[1].angle_deg = 12.0
    model.select_field(0)
    model.autofocus()
    redraw_design(app, window)
    window.show_image_simulation()
    simulation = window.image_window
    app.processEvents()
    simulation.light_box.setCurrentIndex(simulation.light_box.findData("white"))
    simulation.render_image()
    simulation.wait_until_rendered()
    for _ in range(5):
        app.processEvents()
    save(simulation, output_dir, "image-simulation")
    simulation.close()


def design_pictures(app: QApplication, output_dir: Path) -> None:
    """Two named designs: the context bar that chooses them, and the comparison page."""
    window = new_window(app)
    two_lenses(window)
    model = window.model
    model.add_named_design("Achromat pair", "AC254-100-A then AC254-050-A")
    model.replace_lens(1, model.make_lens("LA1131-A"))
    model.autofocus()
    model.add_named_design("Singlet second", "LA1131-A as the second lens")
    redraw_design(app, window)
    window.design_bar.refresh()
    app.processEvents()
    save(window.context_bar, output_dir, "design-bar")
    designs = [ComparedDesign(d.name, d.note, d.state) for d in model.named_designs]
    page = Path(tempfile.gettempdir()) / "comparison.html"
    page.write_text(build_comparison_html(designs), encoding="utf-8")
    print("wrote", page)


# Isolates the Seidel card of a report, shows it in waves and fits the page to it, for a
# headless browser's screenshot.
CARD_ONLY_SCRIPT = """
<script>
window.addEventListener("load", () => {
  const card = document.getElementById("card-seidel");
  card.querySelector('.seidel-units button[data-units="waves"]').click();
  document.body.replaceChildren(card);
  document.body.style.cssText = "margin: 0; padding: 12px; background: white";
  card.style.margin = "0";
});
</script>
"""


def seidel_lens_pictures(app: QApplication, output_dir: Path) -> None:
    """For seidel-lens.html: the window with the aberrations panel open, on a teaching bench: a
    50.8 mm, f = 100 mm lens with a wave of spherical, half of coma and a quarter of
    astigmatism, filled by beams on the axis and at its 5 degree full field ("Fill this lens"),
    the image plane at the focus, and the spot diagram and ray fan of the field at 5 degrees.
    Also the report's Seidel card of the same bench, in waves, as a page for a headless
    browser: it reads the terms back as they were set."""
    window = new_window(app)
    window.resize(1450, 900)
    terms = dict(w040_waves=1.0, w131_waves=0.5, w222_waves=0.25)
    bench = Bench(empty=True)
    bench.add_field(angle_deg=5.0)
    bench.add_aberrated_lens(100.0, full_field_deg=5.0, **terms, fill=True)
    bench.autofocus()
    page = Path(tempfile.gettempdir()) / "seidel_card.html"
    bench.write_report(page)
    page.write_text(page.read_text(encoding="utf-8") + CARD_ONLY_SCRIPT, encoding="utf-8")
    print("wrote", page)

    window.model.state = bench.state()
    window.model.select_field(1)  # the field at 5 degrees: coma and astigmatism show
    window.spot_tabs.setCurrentWidget(window.spot_panel)
    window.mtf_tabs.setCurrentWidget(window.ray_fan_panel)
    redraw_design(app, window)
    window.side_view.fit_to_design()
    window.side_view.set_selected_element(0)
    window.aberrations.open()  # as the context bar's "Aberrations" button does
    settle(app, window)
    save(window, output_dir, "seidel-panel")


PICTURES = {
    "main-window": main_window_pictures,
    "gaps": gap_pictures,
    "focal-points": focal_point_pictures,
    "stop": stop_pictures,
    "detector": detector_pictures,
    "microscope": microscope_pictures,
    "analysis-tabs": analysis_tab_pictures,
    "scan-system": scan_system_pictures,
    "light-guide": light_guide_pictures,
    "teaching": teaching_pictures,
    "vignetting": vignetting_pictures,
    "focus-notice": focus_notice_pictures,
    "glass": glass_pictures,
    "image-simulation": image_simulation_pictures,
    "designs": design_pictures,
    "seidel": seidel_lens_pictures,
}


def main(output_dir: Path, names: list[str]) -> None:
    app = QApplication(sys.argv)
    force_light_colour_scheme(app)
    app.setPalette(app_palette())
    for name in names or PICTURES:
        PICTURES[name](app, output_dir)


if __name__ == "__main__":
    main(Path(sys.argv[1]), sys.argv[2:])
