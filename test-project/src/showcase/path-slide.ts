import { ease } from "canvas-recorder-lib/src/interpolate";
import { Showable } from "canvas-recorder-lib/src/showable";
import { ComponentWithFixedDuration } from "canvas-recorder-lib/src/slide-components/fixed-duration";
import { PathComponent } from "canvas-recorder-lib/src/slide-components/path";
import { ReadOnlyRect } from "phil-lib/misc";

import { bottomNote, title } from "./multi-text-manual.ts";
import { DEFAULT_PRE_ROLL_MS } from "./shared.ts";

/** The "Path" slide:  the Path component, in each of the formats it reads. */
export function pathSlide(): Showable {
  const DURATION = 10_000;
  const result = new ComponentWithFixedDuration("Path", DURATION);

  /** Column `column` of 4, row `row` of 2. */
  const cell = (column: number, row: number): ReadOnlyRect => ({
    x: 0.9 + column * 3.7,
    y: 1.7 + row * 3,
    width: 3.1,
    height: 2.4,
  });

  // MARK: Top row:  names from the table
  const star = new PathComponent();
  star.colorSchedule.set("#ffd700");
  star.destRectSchedule.set(cell(0, 0));
  // The star breathes:  Dest Rect shrinks and grows, and the path follows.
  const small: ReadOnlyRect = {
    x: cell(0, 0).x + 0.8,
    y: cell(0, 0).y + 0.6,
    width: 1.5,
    height: 1.2,
  };
  star.destRectSchedule.set([
    { time: DEFAULT_PRE_ROLL_MS, value: cell(0, 0), easeAfter: ease },
    { time: DURATION / 2, value: small, easeAfter: ease },
    { time: DURATION - DEFAULT_PRE_ROLL_MS, value: cell(0, 0) },
  ]);

  const circle = new PathComponent();
  circle.pathSchedule.set("Circle");
  circle.colorSchedule.set("#4fc3f7");
  circle.destRectSchedule.set(cell(1, 0));

  // Many colors:  the rainbow, twice around, moving two whole trips, so it loops without a jump.
  const heart = new PathComponent();
  heart.pathSchedule.set("Heart");
  heart.colorsSchedule.set("many");
  heart.repeatCountSchedule.set(2);
  heart.colorOffsetSchedule.set([
    { time: 0, value: 0 },
    { time: DURATION, value: 2 },
  ]);
  heart.lineWidthSchedule.set(0.12);
  heart.destRectSchedule.set(cell(2, 0));

  // Many colors from a list, moving backwards.
  const wave = new PathComponent();
  wave.pathSchedule.set("Wave");
  wave.colorsSchedule.set("many");
  wave.colorListSchedule.set("#9ccc65, #4fc3f7, rgb(255, 183, 77)");
  wave.repeatCountSchedule.set(3);
  wave.colorOffsetSchedule.set([
    { time: 0, value: 0 },
    { time: DURATION, value: -3 },
  ]);
  wave.endStyleSchedule.set("butt");
  wave.destRectSchedule.set(cell(3, 0));

  // MARK: Bottom row:  other formats
  // An SVG d string with arcs:  a rounded rectangle, with square corners where the arcs aren't.
  const arcs = new PathComponent();
  arcs.pathSchedule.set(
    "M2,0 H8 A2,2 0 0 1 10,2 V6 A2,2 0 0 1 8,8 H2 A2,2 0 0 1 0,6 V2 A2,2 0 0 1 2,0 Z",
  );
  arcs.colorSchedule.set("#ce93d8");
  arcs.destRectSchedule.set(cell(0, 1));

  // CSS's path(), with sharp miter corners.
  const css = new PathComponent();
  css.pathSchedule.set("path('M0,10 L3,0 L6,10 L9,0 L12,10')");
  css.colorSchedule.set("#ffb74d");
  css.cornerStyleSchedule.set("miter");
  css.endStyleSchedule.set("square");
  css.destRectSchedule.set(cell(1, 1));

  // As typed:  the path's own numbers are canvas units.  A triangle that sits in its cell.
  const asTyped = new PathComponent();
  const c = cell(2, 1);
  asTyped.pathSchedule.set(
    `M${c.x},${c.y + c.height} L${c.x + c.width / 2},${c.y} L${c.x + c.width},${c.y + c.height} Z`,
  );
  asTyped.fitSchedule.set("as typed");
  asTyped.colorSchedule.set("#80cbc4");

  // A mistake is a state:  the message shows on the canvas, and the editor.
  const mistake = new PathComponent();
  mistake.pathSchedule.set("M1,2 L3");
  mistake.destRectSchedule.set(cell(3, 1));

  [
    title("Path"),
    star,
    circle,
    heart,
    wave,
    arcs,
    css,
    asTyped,
    mistake,
    bottomNote(
      "Top:  names from PathComponent.paths, fitted into Dest Rect.  The star’s Dest Rect moves.  Heart and Wave have many colors, moving whole trips, so they loop.  " +
        "Bottom:  an SVG d string with arcs, CSS’s path() with miter corners, a path drawn as typed, and one that doesn’t read.",
      { size: 0.24 },
    ),
  ].forEach((child) => result.addFixed({ child }));
  return result;
}
