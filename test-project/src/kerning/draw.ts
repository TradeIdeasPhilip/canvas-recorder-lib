/**
 * Drawing for the kerning lab and video:  lines of text, and one pair with what the rules see.
 * @module
 */

import type { PathShape } from "canvas-recorder-lib/src/glib/path-shape";
import type {
  AutoKerner,
  PairKern,
  PairRule,
  PlacedLetter,
} from "./auto-kern.ts";

/** One color per rule, the same everywhere. */
export const RULE_COLORS: Record<PairRule, string> = {
  area: "#4caf50",
  "tighten cap": "#ff9800",
  "loosen cap": "#ffd54f",
  ignored: "#616161",
  floor: "#f44336",
  "no shared heights": "#9e9e9e",
};

/** Colors for the diagram. */
export const DIAGRAM_COLORS = {
  /** a's edge, as the area model sees it. */
  left: "#ff9800",
  /** b's edge, as the area model sees it. */
  right: "#29b6f6",
  /** The gap the area model averages. */
  gap: "rgba(255, 235, 59, 0.22)",
  /** The heights where both letters have ink. */
  zone: "rgba(255, 255, 255, 0.07)",
  /** b where it is today. */
  ghost: "rgba(255, 255, 255, 0.28)",
  /** Where the ink comes closest. */
  closest: "#f44336",
} as const;

const paths = new WeakMap<PathShape, Path2D>();

/** A letter's `Path2D`, made once. */
export function pathOf(shape: PathShape): Path2D {
  let path = paths.get(shape);
  if (!path) {
    path = shape.canvasPath;
    paths.set(shape, path);
  }
  return path;
}

/** Stroke letters laid out by `AutoKerner.layout()`, in the context's current em units. */
export function strokeLetters(
  context: CanvasRenderingContext2D,
  letters: readonly PlacedLetter[],
  strokeWidth: number,
  color: string,
): void {
  context.lineWidth = strokeWidth;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = color;
  for (const letter of letters) {
    context.translate(letter.x, 0);
    context.stroke(pathOf(letter.shape));
    context.translate(-letter.x, 0);
  }
}

/**
 * One line of text.
 * @param amount 1 kerned, 0 as today.
 * @returns Its width, in the context's units.
 */
export function drawLine(
  context: CanvasRenderingContext2D,
  kerner: AutoKerner,
  text: string,
  options: {
    readonly x: number;
    readonly baseline: number;
    /** 1 em, in the context's units. */
    readonly size: number;
    readonly amount: number;
    readonly color: string;
    readonly align?: "left" | "center" | "right";
  },
): number {
  const { letters, width } = kerner.layout(text, options.amount);
  const left =
    options.align === "center"
      ? options.x - (width * options.size) / 2
      : options.align === "right"
        ? options.x - width * options.size
        : options.x;
  context.save();
  context.translate(left, options.baseline);
  context.scale(options.size, options.size);
  strokeLetters(context, letters, kerner.strokeWidth, options.color);
  context.restore();
  return width * options.size;
}

/**
 * One pair, big, with what the rules see:
 * - the zone, the heights where both letters have ink, as a light band
 * - each letter's edge as the area model sees it, after the closing and the depth limit
 * - the gap between them that the area model averages, in yellow
 * - b where it is today, as a ghost
 * - where the ink comes closest, as a red line, with its length in stroke widths
 *
 * Draws in a's coordinates:  `x` is a's origin, `baseline` the baseline, `size` 1 em.
 * @param amount 1 kerned, 0 as today.  The edges move with b.
 */
export function drawPairDiagram(
  context: CanvasRenderingContext2D,
  kerner: AutoKerner,
  pair: PairKern,
  options: {
    readonly x: number;
    readonly baseline: number;
    readonly size: number;
    readonly amount: number;
    /** A thin line, in the context's units. */
    readonly hairline: number;
    readonly showRules?: boolean;
    readonly color?: string;
  },
): void {
  const A = kerner.profile(pair.a);
  const B = kerner.profile(pair.b);
  const aShape = kerner.font.getChar(pair.a)?.shape;
  const bShape = kerner.font.getChar(pair.b)?.shape;
  if (!A || !B || !aShape || !bShape) return;
  const placed = pair.usual + options.amount * pair.kern;
  const hairline = options.hairline / options.size;
  context.save();
  context.translate(options.x, options.baseline);
  context.scale(options.size, options.size);
  context.lineCap = "round";
  context.lineJoin = "round";

  if (options.showRules !== false && pair.zone) {
    const { first, last } = pair.zone;
    const top = kerner.rowY(first);
    const bottom = kerner.rowY(last);
    const right = Math.max(A.maxRight, placed + B.maxRight) + 0.15;
    context.fillStyle = DIAGRAM_COLORS.zone;
    context.fillRect(
      A.minLeft - 0.15,
      top,
      right - A.minLeft + 0.15,
      bottom - top,
    );

    // The edges the area model averages between, and the gap.
    const { depth } = kerner.settings;
    const aEdge: { x: number; y: number }[] = [];
    const bEdge: { x: number; y: number }[] = [];
    for (let row = first; row <= last; row++) {
      const y = kerner.rowY(row);
      aEdge.push({
        x: Math.max(A.closed.right[row]!, A.maxRight - depth),
        y,
      });
      bEdge.push({
        x: placed + Math.min(B.closed.left[row]!, B.minLeft + depth),
        y,
      });
    }
    context.beginPath();
    aEdge.forEach(({ x, y }, i) =>
      i === 0 ? context.moveTo(x, y) : context.lineTo(x, y),
    );
    for (let i = bEdge.length - 1; i >= 0; i--) {
      context.lineTo(bEdge[i]!.x, bEdge[i]!.y);
    }
    context.closePath();
    context.fillStyle = DIAGRAM_COLORS.gap;
    context.fill();
    context.lineWidth = hairline * 2;
    for (const [edge, color] of [
      [aEdge, DIAGRAM_COLORS.left],
      [bEdge, DIAGRAM_COLORS.right],
    ] as const) {
      context.beginPath();
      edge.forEach(({ x, y }, i) =>
        i === 0 ? context.moveTo(x, y) : context.lineTo(x, y),
      );
      context.strokeStyle = color;
      context.stroke();
    }
  }

  // b where it is today.
  if (Math.abs(placed - pair.usual) > 1e-6) {
    context.lineWidth = kerner.strokeWidth;
    context.strokeStyle = DIAGRAM_COLORS.ghost;
    context.translate(pair.usual, 0);
    context.stroke(pathOf(bShape));
    context.translate(-pair.usual, 0);
  }

  const color = options.color ?? "white";
  context.lineWidth = kerner.strokeWidth;
  context.strokeStyle = color;
  context.stroke(pathOf(aShape));
  context.translate(placed, 0);
  context.stroke(pathOf(bShape));
  context.translate(-placed, 0);

  if (options.showRules !== false) {
    const closest = kerner.closest(pair.a, pair.b, placed);
    if (closest) {
      // From ink edge to ink edge, along the line between the two centerline points.
      const dx = closest.b.x - closest.a.x;
      const dy = closest.b.y - closest.a.y;
      const length = Math.hypot(dx, dy) || 1;
      const r = kerner.strokeWidth / 2;
      const from = {
        x: closest.a.x + (dx / length) * r,
        y: closest.a.y + (dy / length) * r,
      };
      const to = {
        x: closest.b.x - (dx / length) * r,
        y: closest.b.y - (dy / length) * r,
      };
      context.strokeStyle = DIAGRAM_COLORS.closest;
      context.lineWidth = hairline * 2.5;
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.stroke();
      context.beginPath();
      context.arc(from.x, from.y, hairline * 3, 0, 2 * Math.PI);
      context.arc(to.x, to.y, hairline * 3, 0, 2 * Math.PI);
      context.fillStyle = DIAGRAM_COLORS.closest;
      context.fill();
    }
  }
  context.restore();
}

/** "−0.123", with a real minus sign, or "0" when it rounds to 0. */
export function formatEm(value: number, digits = 3): string {
  const text = Math.abs(value).toFixed(digits);
  if (Number(text) === 0) return "0";
  return (value < 0 ? "−" : "+") + text;
}
