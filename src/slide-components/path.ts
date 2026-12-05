import { canvasRecorder } from "../../lib/main-control.ts";
import { myRainbow } from "../glib/my-rainbow.ts";
import { PathShape, PathShapeError } from "../glib/path-shape.ts";
import {
  ColorScheduleInfo,
  NumberScheduleInfo,
  RectangleScheduleInfo,
  SelectScheduleInfo,
  StringScheduleInfo,
} from "../schedule-helper.ts";
import {
  ComponentOptions,
  EditorPanel,
  EditorPanelAPI,
  Showable,
  ShowOptions,
} from "../showable.ts";
import { strokeColors } from "../stroke-colors.ts";
import { showError } from "./show-error.ts";

/**
 * A pentagram, from five points on a unit circle, starting at the top.
 * Each point connects to the one two steps on.
 */
const STAR = (() => {
  const point = (k: number) => {
    const angle = -Math.PI / 2 + (k * 4 * Math.PI) / 5;
    return `${Math.cos(angle).toFixed(4)},${Math.sin(angle).toFixed(4)}`;
  };
  return `M ${point(0)} L ${point(1)} L ${point(2)} L ${point(3)} L ${point(4)} Z`;
})();

// MARK: Reading a path

/**
 * A path, or why there isn't one.  What {@link parsePath} returns.
 */
export type ParsedPath =
  | { readonly path: PathShape; readonly error?: undefined }
  | { readonly path?: undefined; readonly error: string };

/**
 * Read a path, in any of the formats the Path component takes:
 * * a name from {@link PathComponent.paths}
 * * an SVG `d` string, like `M1,2 L3,4`.  Every command, arcs included.
 * * CSS's `path('…')`
 * * the JSON that `JSON.stringify()` makes from a {@link PathShape}
 *
 * @returns The path, or a message saying what's wrong.  Never throws.
 */
export function parsePath(text: string): ParsedPath {
  const trimmed = text.trim();
  if (trimmed === "") return { error: "No path.  Type one, or pick a name." };
  const named = PathComponent.paths.get(trimmed);
  if (named !== undefined) {
    return typeof named === "string" ? parsePath(named) : { path: named };
  }
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const path = PathShape.fromJson(trimmed);
    return path
      ? { path }
      : { error: "This looks like JSON, but not a PathShape's." };
  }
  const css = /^path\(\s*(['"])([\s\S]*)\1\s*\)$/.exec(trimmed);
  if (trimmed.startsWith("path(") && !css) {
    return { error: "CSS's path() should look like path('M1,2 L3,4')." };
  }
  try {
    return { path: PathShape.fromRawString(css ? css[2] : trimmed) };
  } catch (reason) {
    if (reason instanceof PathShapeError) {
      return { error: reason.message };
    }
    return { error: String(reason) };
  }
}

/**
 * Split a list of CSS colors:  commas, semicolons or line breaks between them, but not the
 * commas inside `rgb(…)` and its kin.  Empty pieces are left out.
 */
export function splitColors(text: string): string[] {
  const colors: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if (char === "(") depth++;
    else if (char === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && (char === "," || char === ";" || char === "\n")) {
      colors.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  colors.push(current);
  return colors.map((color) => color.trim()).filter((color) => color !== "");
}

// MARK: The component

/** One color, or several along the path.  See {@link PathComponent.colorsSchedule}. */
export const PATH_COLORS_CHOICES = ["one", "many"] as const;
export type PathColors = (typeof PATH_COLORS_CHOICES)[number];

/** Where the path goes.  See {@link PathComponent.fitSchedule}. */
export const PATH_FIT_CHOICES = ["fit", "as typed"] as const;
export type PathFit = (typeof PATH_FIT_CHOICES)[number];

/**
 * Strokes one path:  typed or pasted in the usual formats, or picked by name.
 *
 * By default the path is fitted into Dest Rect, so its own numbers don't matter.
 * With Fit set to "as typed", its numbers are canvas units, for a path inside a Slide's
 * transform, or several paths that line up.
 *
 * A path that doesn't read shows its message on the canvas, in Dest Rect, and in the editor.
 */
export class PathComponent implements Showable {
  /**
   * Named paths, offered as suggestions for Path.  A project adds its own before it builds
   * its components.  Each is a path in any format {@link parsePath} reads, or a PathShape.
   *
   * @example
   * PathComponent.paths.set("Logo", "M0,0 C1,2 3,2 4,0");
   */
  static readonly paths = new Map<string, string | PathShape>([
    ["Star", STAR],
    ["Circle", "M0-1A1 1 0 0 1 0 1A1 1 0 0 1 0-1Z"],
    [
      "Heart",
      "M0,-0.35 C0,-0.8 -0.9,-0.85 -0.9,-0.2 C-0.9,0.25 -0.3,0.55 0,0.9 C0.3,0.55 0.9,0.25 0.9,-0.2 C0.9,-0.85 0,-0.8 0,-0.35 Z",
    ],
    ["Wave", "M0,0 Q1,-1 2,0 T4,0 T6,0 T8,0"],
  ]);

  readonly registryKey: string;
  readonly description: string;
  readonly duration = 0;
  constructor(options: ComponentOptions = {}) {
    this.description = options.description ?? "Path";
    this.registryKey = options.registryKey ?? "Path";
    this.pathSchedule.choices = [...PathComponent.paths.keys()];
  }

  /** The path:  a name, an SVG `d` string, CSS's `path('…')`, or a PathShape's JSON. */
  readonly pathSchedule = new StringScheduleInfo("Path", "Star");
  /**
   * `"fit"` fits the path into Dest Rect, keeping its shape.  `"as typed"` draws the path's
   * own numbers, in canvas units, and ignores Dest Rect.
   */
  readonly fitSchedule = new SelectScheduleInfo<PathFit, PathFit>(
    "Fit",
    "fit",
    PATH_FIT_CHOICES,
  );
  /** Where a fitted path goes.  Fixed, so it fits a 16 × 9 or a 9 × 16 screen. */
  readonly destRectSchedule = new RectangleScheduleInfo("Dest Rect", {
    x: 1,
    y: 1,
    width: 6,
    height: 4,
  });
  /** The stroke's color, when Colors is "one". */
  readonly colorSchedule = new ColorScheduleInfo("Color", "white");
  /**
   * `"one"`:  the whole path in Color.  `"many"`:  the path cycles through Color List, as
   * `strokeColors()` draws it.
   */
  readonly colorsSchedule = new SelectScheduleInfo<PathColors, PathColors>(
    "Colors",
    "one",
    PATH_COLORS_CHOICES,
  );
  /**
   * The colors for "many", in order along the path:  CSS colors, separated by commas,
   * semicolons or line breaks.  Empty means the library's rainbow, `myRainbow`.
   */
  readonly colorListSchedule = new StringScheduleInfo("Color List", "");
  /**
   * How far the colors have moved along the path, for "many".  1 is one trip through Color List.
   * For a loop that repeats without a jump, it has to move a whole number.
   */
  readonly colorOffsetSchedule = new NumberScheduleInfo("Color Offset", 0);
  /** How many times Color List fits along the path, for "many". */
  readonly repeatCountSchedule = new NumberScheduleInfo("Repeat Count", 1);
  /** In canvas units, whatever the fit. */
  readonly lineWidthSchedule = new NumberScheduleInfo("Line Width", 0.08);
  /** The canvas's `lineJoin`. */
  readonly cornerStyleSchedule = new SelectScheduleInfo<
    CanvasLineJoin,
    CanvasLineJoin
  >("Corner Style", "round", ["round", "miter", "bevel"]);
  /** The canvas's `lineCap`. */
  readonly endStyleSchedule = new SelectScheduleInfo<
    CanvasLineCap,
    CanvasLineCap
  >("End Style", "round", ["round", "butt", "square"]);

  readonly schedules = [
    this.pathSchedule,
    this.fitSchedule,
    this.destRectSchedule,
    this.colorSchedule,
    this.colorsSchedule,
    this.colorListSchedule,
    this.colorOffsetSchedule,
    this.repeatCountSchedule,
    this.lineWidthSchedule,
    this.cornerStyleSchedule,
    this.endStyleSchedule,
  ] as const;

  /** The last text read, and what came of it, so a path is read again only when it changes. */
  #parsed: { readonly text: string; readonly result: ParsedPath } | undefined;

  /** The path at this time, or why there isn't one. */
  pathAt(timeInMs: number): ParsedPath {
    const text = this.pathSchedule.at(timeInMs);
    if (this.#parsed?.text !== text) {
      this.#parsed = { text, result: parsePath(text) };
    }
    return this.#parsed.result;
  }

  /** The path's name, if it's one from {@link paths}.  See {@link Showable.madeName}. */
  madeName(): string | undefined {
    const text = this.pathSchedule.at(0).trim();
    return PathComponent.paths.has(text) ? text : undefined;
  }

  show({ context, timeInMs }: ShowOptions): void {
    const parsed = this.pathAt(timeInMs);
    if (parsed.error !== undefined) {
      this.#showError(context, timeInMs, parsed.error);
      return;
    }
    let path = parsed.path;
    if (this.fitSchedule.at(timeInMs) === "fit") {
      const box = path.getBBoxRect();
      // A point, or nothing:  no shape to fit.
      if (!(box.width > 0 || box.height > 0)) return;
      path = path.makeItFit(this.destRectSchedule.at(timeInMs), "meet");
    }
    const lineWidth = this.lineWidthSchedule.at(timeInMs);
    if (!(lineWidth > 0)) return;
    context.lineWidth = lineWidth;
    context.lineJoin = this.cornerStyleSchedule.at(timeInMs);
    context.lineCap = this.endStyleSchedule.at(timeInMs);
    if (this.colorsSchedule.at(timeInMs) === "many") {
      const listed = splitColors(this.colorListSchedule.at(timeInMs));
      const repeatCount = this.repeatCountSchedule.at(timeInMs);
      strokeColors({
        context,
        pathShape: path,
        colors: listed.length > 0 ? listed : myRainbow,
        relativeOffset: this.colorOffsetSchedule.at(timeInMs) || 0,
        // A count that isn't above 0 would make endless sections.
        repeatCount: repeatCount > 0 ? repeatCount : 1,
      });
    } else {
      context.strokeStyle = this.colorSchedule.at(timeInMs);
      context.stroke(path.canvasPath);
    }
  }

  /**
   * A fitted path's message goes where the path would have been, shrunk to Dest Rect's width,
   * so one bad path marks its own spot instead of covering the slide.
   * A path drawn as typed has no rectangle, so its message is full width.
   */
  #showError(
    context: CanvasRenderingContext2D,
    timeInMs: number,
    message: string,
  ): void {
    if (this.fitSchedule.at(timeInMs) !== "fit") {
      showError(context, message);
      return;
    }
    const rect = this.destRectSchedule.at(timeInMs);
    const scale = rect.width / canvasRecorder.width;
    if (!(scale > 0)) return;
    context.save();
    context.translate(rect.x, rect.y);
    context.scale(scale, scale);
    showError(context, message);
    context.restore();
  }

  // MARK: Editor panel

  /** Says whether the path at the playhead reads, and if not, why. */
  readonly editorPanel: EditorPanel = (() => {
    let editor: EditorPanelAPI | undefined;
    let line: HTMLElement | undefined;
    const update = () => {
      if (!editor || !line) return;
      const timeMs = editor.getTimeMs();
      const parsed = this.pathAt(timeMs);
      if (parsed.error === undefined) {
        const count = parsed.path.commands.length;
        line.textContent = `✓ ${count} ${count === 1 ? "segment" : "segments"}.`;
        if (this.colorsSchedule.at(timeMs) === "many") {
          line.textContent +=
            "\nFor a loop that repeats without a jump, Color Offset has to move a whole number.";
        }
        line.style.color = "";
      } else {
        line.textContent = `⚠ ${parsed.error}`;
        line.style.color = "#b00";
      }
    };
    return {
      start(api) {
        editor = api;
        line = document.createElement("div");
        line.style.cssText = "margin-bottom:0.4em;white-space:pre-wrap";
        update();
        return line;
      },
      suspend() {
        editor = undefined;
        line = undefined;
      },
      update,
      timeChanged: update,
    };
  })();
}
