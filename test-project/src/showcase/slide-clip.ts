import { PathShape } from "canvas-recorder-lib/src/glib/path-shape";
import { ease } from "canvas-recorder-lib/src/interpolate";
import { makePolygon } from "canvas-recorder-lib/src/peano-fourier/fourier-shared";
import { Showable } from "canvas-recorder-lib/src/showable";
import { ComponentWithFixedDuration } from "canvas-recorder-lib/src/slide-components/fixed-duration";
import { SlideComponent } from "canvas-recorder-lib/src/slide-components/slide-component";
import { strokeColors } from "canvas-recorder-lib/src/stroke-colors";
import { ReadOnlyRect } from "phil-lib/misc";

import { bottomNote, title } from "./multi-text-manual.ts";
import { DEFAULT_PRE_ROLL_MS } from "./shared.ts";

/** The "Slide: Clip" slide. */
export function slideClip(): Showable {
  const DURATION = 12_000;
  /** The picture's center. */
  const P = { x: 4.2, y: 4.6 };
  /** The picture's radius. */
  const R = 2.5;
  const MOVE_START = DEFAULT_PRE_ROLL_MS;
  const MOVE_END = DURATION - DEFAULT_PRE_ROLL_MS;

  /**
   * The thing every window looks at:  a 7-pointed star with moving colors.
   * Each Slide gets its own copy, so the Visual Editor's tree stays a tree.
   */
  function picture(): Showable {
    const star = makePolygon(7, 2, "Slide: Clip", 0).transform(
      new DOMMatrix().translateSelf(P.x, P.y).scaleSelf(R),
    );
    const circle = PathShape.ellipse({
      cx: P.x,
      cy: P.y,
      r: R * 1.08,
    }).canvasPath;
    return {
      description: "Star",
      duration: 0,
      show({ context, timeInMs }) {
        context.lineCap = "round";
        context.lineJoin = "round";
        context.lineWidth = 0.06;
        strokeColors({
          context,
          pathShape: star,
          repeatCount: 2,
          relativeOffset: (timeInMs / DURATION) * 2,
        });
        context.lineWidth = 0.025;
        context.strokeStyle = "#808080";
        context.stroke(circle);
      },
    };
  }

  /** An outline around a Slide's window, drawn only while its Clip is on. */
  function frame(slide: SlideComponent): Showable {
    return {
      description: "Frame",
      duration: 0,
      show({ context, timeInMs }) {
        if (slide.clipSchedule.at(timeInMs) !== "rectangle") return;
        const { x, y, width, height } = slide.clipRectSchedule.at(timeInMs);
        context.lineWidth = 0.03;
        context.strokeStyle = "#c8c8c8";
        context.strokeRect(x, y, width, height);
      },
    };
  }

  /** Hides the picture under a window that sits on top of it. */
  const background: Showable = {
    description: "Background",
    duration: 0,
    show({ context }) {
      context.fillStyle = "black";
      context.fillRect(P.x - 2 * R, P.y - 2 * R, 4 * R, 4 * R);
    },
  };

  /**
   * "translate(𝓐px, 𝓑px) scale(𝓒)" draws `spot` at `center`, `zoom` times bigger.
   */
  function zoomInto(
    spot: { x: number; y: number },
    center: { x: number; y: number },
    zoom: number,
  ) {
    return {
      placeA: center.x - zoom * spot.x,
      placeB: center.y - zoom * spot.y,
      placeC: zoom,
    };
  }
  const TEMPLATE = "translate(𝓐px, 𝓑px) scale(𝓒)";

  // MARK: The magnifier
  // A window that moves across the picture, showing what's under it, bigger.
  const MAGNIFIER_SIZE = 2.2;
  const MAGNIFIER_ZOOM = 2.5;
  const magnifierCenters = [
    { x: P.x - 1.7, y: P.y - 1.4 },
    { x: P.x + 1.7, y: P.y + 1.4 },
  ];
  const magnify = (time: number, center: { x: number; y: number }) => {
    const { placeA, placeB } = zoomInto(center, center, MAGNIFIER_ZOOM);
    const rect: ReadOnlyRect = {
      x: center.x - MAGNIFIER_SIZE / 2,
      y: center.y - MAGNIFIER_SIZE / 2,
      width: MAGNIFIER_SIZE,
      height: MAGNIFIER_SIZE,
    };
    return { time, rect, placeA, placeB };
  };
  const magnifierFrom = magnify(MOVE_START, magnifierCenters[0]!);
  const magnifierTo = magnify(MOVE_END, magnifierCenters[1]!);
  const magnifier = new SlideComponent({
    description: "Magnifier",
    transformTemplate: TEMPLATE,
    clip: "rectangle",
    clipRect: [
      { time: magnifierFrom.time, value: magnifierFrom.rect, easeAfter: ease },
      { time: magnifierTo.time, value: magnifierTo.rect },
    ],
    placeA: [
      {
        time: magnifierFrom.time,
        value: magnifierFrom.placeA,
        easeAfter: ease,
      },
      { time: magnifierTo.time, value: magnifierTo.placeA },
    ],
    placeB: [
      {
        time: magnifierFrom.time,
        value: magnifierFrom.placeB,
        easeAfter: ease,
      },
      { time: magnifierTo.time, value: magnifierTo.placeB },
    ],
    placeC: MAGNIFIER_ZOOM,
  });
  magnifier.addFixed({ child: background });
  magnifier.addFixed({ child: picture() });

  // MARK: Top right
  // A still window on one point of the star.  Clip turns off for a moment.
  const RIGHT_X = 9.2;
  const RIGHT_WIDTH = 6;
  const RIGHT_HEIGHT = 2.8;
  const topRect: ReadOnlyRect = {
    x: RIGHT_X,
    y: 1.3,
    width: RIGHT_WIDTH,
    height: RIGHT_HEIGHT,
  };
  const topWindow = new SlideComponent({
    description: "Top Window",
    transformTemplate: TEMPLATE,
    clip: [
      { time: 0, value: "rectangle" },
      { time: 5000, value: "off" },
      { time: 7000, value: "rectangle" },
    ],
    clipRect: topRect,
    ...zoomInto(
      { x: P.x + R, y: P.y },
      { x: RIGHT_X + RIGHT_WIDTH / 2, y: topRect.y + RIGHT_HEIGHT / 2 },
      3,
    ),
  });
  topWindow.addFixed({ child: picture() });

  // MARK: Bottom right
  // A window that opens, at Alpha 0.7.
  const bottomY = 4.5;
  const bottomWindow = new SlideComponent({
    description: "Bottom Window",
    transformTemplate: TEMPLATE,
    alpha: 0.7,
    clip: "rectangle",
    clipRect: [
      {
        time: MOVE_START,
        value: {
          x: RIGHT_X + RIGHT_WIDTH / 2,
          y: bottomY,
          width: 0,
          height: RIGHT_HEIGHT,
        },
        easeAfter: ease,
      },
      {
        time: MOVE_START + 2000,
        value: {
          x: RIGHT_X,
          y: bottomY,
          width: RIGHT_WIDTH,
          height: RIGHT_HEIGHT,
        },
      },
    ],
    ...zoomInto(
      P,
      { x: RIGHT_X + RIGHT_WIDTH / 2, y: bottomY + RIGHT_HEIGHT / 2 },
      2,
    ),
  });
  bottomWindow.addFixed({ child: picture() });

  const result = new ComponentWithFixedDuration("Slide: Clip", DURATION);
  [
    title("Slide: Clip"),
    picture(),
    magnifier,
    frame(magnifier),
    topWindow,
    frame(topWindow),
    bottomWindow,
    frame(bottomWindow),
    bottomNote(
      "Clip Rect is in the parent’s coordinates, so the window stays put while the Transform Template zooms what’s inside it. " +
        "Top right:  Clip is off from 5 s to 7 s.  " +
        "Bottom right:  a window that opens, at Alpha 0.7, drawn through a temporary canvas only the size of the window.",
      { size: 0.24 },
    ),
  ].forEach((child) => result.addFixed({ child }));
  return result;
}
