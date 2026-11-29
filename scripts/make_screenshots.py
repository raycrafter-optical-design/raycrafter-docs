"""Render the screenshots used in the documentation, without needing a visible display.

Run from the RayCrafter repository so that its environment is used:

    cd path/to/raycrafter
    QT_QPA_PLATFORM=offscreen uv run python path/to/raycrafter-docs/scripts/make_screenshots.py \
        path/to/raycrafter-docs/img

The 3D view has no picture: OpenGL cannot be drawn off screen.
"""

import sys
from pathlib import Path

from PyQt6.QtWidgets import QApplication

from raycrafter.gui.main_window import MainWindow
from raycrafter.gui.style import force_light_colour_scheme
from raycrafter.gui.tool_palette import Tool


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
    """A shown window with an empty bench, kept at its usual size."""
    window = MainWindow()
    window.model.delete_element(0)  # start from an empty bench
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


def main(output_dir: Path) -> None:
    app = QApplication(sys.argv)
    force_light_colour_scheme(app)
    main_window_pictures(app, output_dir)
    gap_pictures(app, output_dir)
    focal_point_pictures(app, output_dir)
    stop_pictures(app, output_dir)
    detector_pictures(app, output_dir)
    microscope_pictures(app, output_dir)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
