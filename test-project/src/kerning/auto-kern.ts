/**
 * Automatic kerning for the line font:  a first attempt, for review in kerning.html and
 * kerning-video.html.  Not part of the library yet.  The plan is
 * development-plans/from-previous-project/kerning.md.
 *
 * The line font has no sidebearings.  Every letter's ink runs from x = 0 to its advance, and the
 * layout puts `font.kerning` (2.5 stroke widths, centerline to centerline) after every letter.
 * So two straight stems, as in HH and nn, are 1.5 stroke widths apart, ink to ink, and that looks
 * right.  But To, AV and L' look loose:  their boxes are the usual distance apart, their ink isn't.
 *
 * **Profiles.**  For each letter, at each height (a row every {@link ROW_HEIGHT} em), the leftmost
 * and rightmost ink:  the centerline, thickened by half the stroke width, with round ends.
 * Exact, up to flattening the curves.  Computed once per letter, per {@link AutoKerner}.
 *
 * **The rules,** for a pair a b:
 * 1. **The zone** is the heights where both letters have ink.  With none, as in `".`, the pair
 *    keeps today's spacing, which keeps their boxes apart.
 * 2. **The area model:**  across the zone, the average gap between a's ink and b's ink is
 *    {@link KerningSettings.targetGap}.  Two straight stems get exactly today's spacing.
 *    Before averaging, each edge is adjusted to look the way the eye sees it:
 *    - **Closing:**  an overhang casts a shadow, at {@link KerningSettings.closingAngle}, so the
 *      gap under it counts as narrower.
 *    - **The depth limit:**  an edge counts as no more than {@link KerningSettings.depth} behind
 *      its letter's outermost ink, at any height.  So in To, the stem under T's bar counts as
 *      `depth` behind the bar's end, and the o slides only partly under the bar.
 * 3. **Strength and caps:**  the change is multiplied by {@link KerningSettings.strength}, and
 *    kept between −{@link KerningSettings.maxTighten} and +{@link KerningSettings.maxLoosen}.
 *    A change smaller than {@link KerningSettings.ignoreBelow} is dropped.
 * 4. **The floor:**  the ink of the two letters never comes closer than
 *    {@link KerningSettings.minClearance}, in true 2-D distance.  This rule always wins.
 * 5. **Overrides** from a person go on top, and aren't checked against anything.
 *
 * Everything is measured with the font at size 1:  1 em is the height of a capital M.
 * @module
 */

import type { Font } from "canvas-recorder-lib/src/glib/letters-base";
import { makeLineFont } from "canvas-recorder-lib/src/glib/line-font";
import type { PathShape } from "canvas-recorder-lib/src/glib/path-shape";

// MARK: Settings

/** The knobs.  All but `boldness` are the algorithm's.  See the top of this file. */
export type KerningSettings = {
  /** The font's boldness.  1 is the line font's normal stroke, a tenth of an em. */
  readonly boldness: number;
  /** The closest two letters' ink may come, in stroke widths.  The floor. */
  readonly minClearance: number;
  /** The average gap the area model aims for, in stroke widths.  1.5 is today's gap between two stems. */
  readonly targetGap: number;
  /** An edge counts as no deeper than this behind its letter's outermost ink, in em. */
  readonly depth: number;
  /** How an overhang's shadow falls, in degrees below horizontal.  0 is off, 90 straight down. */
  readonly closingAngle: number;
  /** How much of the area model's change to use.  1 is all of it, 0 none. */
  readonly strength: number;
  /** The most a pair may tighten, in em, before the floor. */
  readonly maxTighten: number;
  /** The most a pair may loosen, in em, before the floor. */
  readonly maxLoosen: number;
  /**
   * Changes smaller than this, in em, are left out, before the floor.  0 keeps them all, and the
   * area model respaces round letters too.  Larger:  only the trouble pairs move.
   */
  readonly ignoreBelow: number;
};

/**
 * A first guess, tuned a little by looking at the pair sheet.
 * - `targetGap` 1.5 keeps HH and nn as they are today.
 * - `depth` 0.075 em is 15% of the x-height, HT Letterspacer's usual setting.
 *   It puts AV, To and LT at about −0.11 to −0.14 em, close to what type designers use.
 * - `minClearance` 1 lets round pairs, like oo, come to two thirds of the gap between two stems.
 */
export const DEFAULT_SETTINGS: KerningSettings = {
  boldness: 1,
  minClearance: 1,
  targetGap: 1.5,
  depth: 0.075,
  closingAngle: 45,
  strength: 1,
  maxTighten: 0.2,
  maxLoosen: 0.1,
  ignoreBelow: 0,
};

/** For the sliders:  the range of each setting, its step, and what it's for. */
export const SETTING_INFO: Record<
  keyof KerningSettings,
  {
    readonly label: string;
    readonly min: number;
    readonly max: number;
    readonly step: number;
    readonly unit: string;
    readonly help: string;
  }
> = {
  boldness: {
    label: "Boldness",
    min: 0.25,
    max: 3,
    step: 0.05,
    unit: "×",
    help: "The font's stroke width, compared to normal.  Kerning is computed for each boldness:  a bolder letter has less room around it.",
  },
  minClearance: {
    label: "Min clearance",
    min: 0,
    max: 2,
    step: 0.05,
    unit: "sw",
    help: "The floor:  two letters' ink never comes closer than this, measured as a true distance, in stroke widths.  Always wins.",
  },
  targetGap: {
    label: "Target gap",
    min: 0.5,
    max: 3,
    step: 0.05,
    unit: "sw",
    help: "The average gap between two letters, across the heights where both have ink, in stroke widths.  1.5 keeps HH and nn as they are today.",
  },
  depth: {
    label: "Depth limit",
    min: 0,
    max: 0.5,
    step: 0.005,
    unit: "em",
    help: "An opening counts as no deeper than this, measured from the letter's outermost ink.  Smaller:  To, T. and LT stay looser.  Larger:  they tighten more.",
  },
  closingAngle: {
    label: "Closing angle",
    min: 0,
    max: 90,
    step: 5,
    unit: "°",
    help: "An overhang casts a shadow at this angle below horizontal, and the gap under it counts as narrower.  0 is off, 90 a straight-down shadow.",
  },
  strength: {
    label: "Strength",
    min: 0,
    max: 1.5,
    step: 0.05,
    unit: "×",
    help: "How much of the area model's change to use, before the caps and the floor.  0 is today's spacing, except where the floor pushes letters apart.",
  },
  maxTighten: {
    label: "Max tighten",
    min: 0,
    max: 0.5,
    step: 0.01,
    unit: "em",
    help: "The most any pair may move closer, before the floor.",
  },
  maxLoosen: {
    label: "Max loosen",
    min: 0,
    max: 0.5,
    step: 0.01,
    unit: "em",
    help: "The most any pair may move apart, before the floor.  The floor can push past it.",
  },
  ignoreBelow: {
    label: "Ignore below",
    min: 0,
    max: 0.1,
    step: 0.005,
    unit: "em",
    help: "Changes smaller than this are left out.  0 keeps them all, so the model respaces round letters too, like oo and no.  Around 0.05:  only the trouble pairs move.  The floor still applies.",
  },
};

/** Where the lab keeps its settings, so the video uses the same ones. */
const SETTINGS_KEY = "kerning-lab-settings";
/** Where the lab keeps hand overrides, as `{ "To": -0.02 }`, in em. */
const OVERRIDES_KEY = "kerning-lab-overrides";

/** The lab's settings, or the defaults.  Never throws. */
export function loadSettings(): KerningSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    const result: Record<string, number> = { ...DEFAULT_SETTINGS };
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      const value = saved[key];
      if (typeof value === "number" && Number.isFinite(value)) {
        result[key] = value;
      }
    }
    return result as KerningSettings;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: KerningSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // A private window, or storage turned off.  The page still works.
  }
}

/** The lab's hand overrides, by pair, in em.  Never throws. */
export function loadOverrides(): Map<string, number> {
  try {
    const saved = JSON.parse(localStorage.getItem(OVERRIDES_KEY) ?? "{}");
    return new Map(
      Object.entries(saved).filter(
        (entry): entry is [string, number] =>
          typeof entry[1] === "number" && Number.isFinite(entry[1]),
      ),
    );
  } catch {
    return new Map();
  }
}

export function saveOverrides(overrides: ReadonlyMap<string, number>): void {
  try {
    localStorage.setItem(
      OVERRIDES_KEY,
      JSON.stringify(Object.fromEntries(overrides)),
    );
  } catch {
    // As in saveSettings().
  }
}

/** A pair's key in the overrides:  the two characters. */
export function pairKey(a: string, b: string): string {
  return a + b;
}

// MARK: Profiles

/** Rows are this far apart, in em. */
export const ROW_HEIGHT = 0.004;
/** Points along each letter's centerline are at most this far apart, in em. */
const POINT_SPACING = 0.002;
/** Coarser points, for measuring the closest approach of two letters. */
const COARSE_SPACING = 0.006;

/** The leftmost and rightmost ink at each row.  ±Infinity where there's none. */
export type Edges = {
  readonly left: Float64Array;
  readonly right: Float64Array;
};

export type LetterProfile = {
  readonly char: string;
  readonly advance: number;
  /** The first and last rows with ink.  `first > last` for a letter with no ink, like a space. */
  readonly first: number;
  readonly last: number;
  /** The ink's edges. */
  readonly ink: Edges;
  /** The ink's edges after {@link KerningSettings.closingAngle}'s shadows.  The area model reads these. */
  readonly closed: Edges;
  /**
   * The centerline thickened by (stroke width + min clearance) / 2.  Two letters whose `floor`
   * edges don't overlap at any height are at least the min clearance apart.
   */
  readonly floor: Edges;
  /** The outermost ink, at any height.  The depth limit is measured from these. */
  readonly maxRight: number;
  readonly minLeft: number;
  /** The centerline, as x, y, x, y…, every {@link COARSE_SPACING} em or less. */
  readonly coarse: Float64Array;
};

/** Points along every command of `shape`, at most `spacing` apart, as x, y, x, y… */
function samplePoints(shape: PathShape, spacing: number): Float64Array {
  const result: number[] = [];
  for (const command of shape.commands) {
    const steps = Math.max(1, Math.ceil(command.getLength() / spacing));
    const bezier = command.getBezier();
    for (let i = 0; i <= steps; i++) {
      const { x, y } = bezier.compute(i / steps);
      result.push(x, y);
    }
  }
  return new Float64Array(result);
}

/** The rows, shared by every letter of one font. */
type Grid = { readonly y0: number; readonly count: number };

export function rowY(grid: Grid, row: number): number {
  return grid.y0 + row * ROW_HEIGHT;
}

/** Each point as a disc of `radius`:  the edges of all of them together, row by row. */
function thicken(points: Float64Array, radius: number, grid: Grid): Edges {
  const left = new Float64Array(grid.count).fill(Infinity);
  const right = new Float64Array(grid.count).fill(-Infinity);
  const rSquared = radius * radius;
  for (let p = 0; p < points.length; p += 2) {
    const x = points[p]!;
    const y = points[p + 1]!;
    const from = Math.max(0, Math.ceil((y - radius - grid.y0) / ROW_HEIGHT));
    const to = Math.min(
      grid.count - 1,
      Math.floor((y + radius - grid.y0) / ROW_HEIGHT),
    );
    for (let row = from; row <= to; row++) {
      const dy = grid.y0 + row * ROW_HEIGHT - y;
      const halfWidth = Math.sqrt(Math.max(0, rSquared - dy * dy));
      if (x + halfWidth > right[row]!) right[row] = x + halfWidth;
      if (x - halfWidth < left[row]!) left[row] = x - halfWidth;
    }
  }
  return { left, right };
}

/**
 * Shadows:  each edge reaches out at least as far as any other row's, less `dropPerRow` for each
 * row between them.  Only inside the letter's own rows.  Two passes do it exactly.
 */
function close(
  edges: Edges,
  first: number,
  last: number,
  dropPerRow: number,
): Edges {
  const left = edges.left.slice();
  const right = edges.right.slice();
  if (dropPerRow === Infinity) return { left, right };
  for (let row = first + 1; row <= last; row++) {
    right[row] = Math.max(right[row]!, right[row - 1]! - dropPerRow);
    left[row] = Math.min(left[row]!, left[row - 1]! + dropPerRow);
  }
  for (let row = last - 1; row >= first; row--) {
    right[row] = Math.max(right[row]!, right[row + 1]! - dropPerRow);
    left[row] = Math.min(left[row]!, left[row + 1]! + dropPerRow);
  }
  return { left, right };
}

// MARK: Pairs

/** Which rule decided a pair's kerning.  See the top of this file. */
export type PairRule =
  | "area"
  | "tighten cap"
  | "loosen cap"
  | "ignored"
  | "floor"
  | "no shared heights";

export type PairKern = {
  readonly a: string;
  readonly b: string;
  /** Add this to the usual spacing, in em:  {@link auto} plus {@link override}. */
  readonly kern: number;
  /** What the rules say. */
  readonly auto: number;
  /** A person's change, on top of {@link auto}.  0 for none. */
  readonly override: number;
  readonly rule: PairRule;
  /** What the area model alone asks for, before strength, the caps and the floor.  NaN with no zone. */
  readonly model: number;
  /** b's origin, measured from a's origin:  today, and kerned (with the override). */
  readonly usual: number;
  readonly placed: number;
  /** The smallest b's origin may be, for the min clearance.  -Infinity if they can't meet. */
  readonly floorAt: number;
  /** The row where the floor is tightest. */
  readonly floorRow: number;
  /** The zone's rows, if any. */
  readonly zone: { readonly first: number; readonly last: number } | undefined;
};

/** Where two letters' ink comes closest, in em, measured between the edges of the ink. */
export type Closest = {
  readonly distance: number;
  readonly a: { readonly x: number; readonly y: number };
  readonly b: { readonly x: number; readonly y: number };
};

/** One letter, placed on a line by {@link AutoKerner.layout}. */
export type PlacedLetter = {
  readonly char: string;
  readonly x: number;
  readonly shape: PathShape;
  /** The kerning in front of this letter, in em, already in `x`.  0 after a space. */
  readonly kern: number;
};

/**
 * The line font at one boldness, and the kerning for any pair of its letters.
 * Everything is cached, so make a new one when the settings change.
 */
export class AutoKerner {
  readonly font: Font;
  readonly strokeWidth: number;
  readonly #grid: Grid;
  readonly #targetGap: number;
  readonly #floorRadius: number;
  readonly #dropPerRow: number;
  readonly #profiles = new Map<string, LetterProfile | undefined>();
  readonly #pairs = new Map<string, PairKern | undefined>();

  constructor(
    readonly settings: KerningSettings,
    readonly overrides: ReadonlyMap<string, number> = new Map(),
  ) {
    this.font = makeLineFont({ size: 1, boldness: settings.boldness });
    this.strokeWidth = this.font.strokeWidth;
    const margin = this.strokeWidth * (2 + settings.minClearance) + 0.1;
    const y0 = this.font.top - margin;
    this.#grid = {
      y0,
      count: Math.ceil((this.font.bottom + margin - y0) / ROW_HEIGHT) + 1,
    };
    this.#targetGap = settings.targetGap * this.strokeWidth;
    this.#floorRadius = (this.strokeWidth * (1 + settings.minClearance)) / 2;
    const angle = (settings.closingAngle * Math.PI) / 180;
    this.#dropPerRow =
      settings.closingAngle <= 0
        ? Infinity
        : settings.closingAngle >= 90
          ? 0
          : ROW_HEIGHT / Math.tan(angle);
  }

  /** The height of each row, measured from the baseline, in em. */
  rowY(row: number): number {
    return rowY(this.#grid, row);
  }

  /** Undefined if the font doesn't have `char`. */
  profile(char: string): LetterProfile | undefined {
    if (this.#profiles.has(char)) return this.#profiles.get(char);
    const description = this.font.getChar(char);
    let result: LetterProfile | undefined;
    if (description) {
      const points = samplePoints(description.shape, POINT_SPACING);
      const ink = thicken(points, this.strokeWidth / 2, this.#grid);
      let first = 0;
      while (first < this.#grid.count && ink.right[first] === -Infinity) {
        first++;
      }
      let last = this.#grid.count - 1;
      while (last >= 0 && ink.right[last] === -Infinity) last--;
      let maxRight = -Infinity;
      let minLeft = Infinity;
      for (let row = first; row <= last; row++) {
        maxRight = Math.max(maxRight, ink.right[row]!);
        minLeft = Math.min(minLeft, ink.left[row]!);
      }
      result = {
        char,
        advance: description.advance,
        first,
        last,
        ink,
        closed: close(ink, first, last, this.#dropPerRow),
        floor: thicken(points, this.#floorRadius, this.#grid),
        maxRight,
        minLeft,
        coarse: samplePoints(description.shape, COARSE_SPACING),
      };
    }
    this.#profiles.set(char, result);
    return result;
  }

  /**
   * Undefined if the font is missing either letter.
   * The override is read each time, so a change to {@link overrides} shows right away.
   */
  pair(a: string, b: string): PairKern | undefined {
    const key = pairKey(a, b);
    let result = this.#pairs.get(key);
    if (!this.#pairs.has(key)) {
      result = this.#computePair(a, b);
      this.#pairs.set(key, result);
    }
    if (!result) return undefined;
    const override = this.overrides.get(key) ?? 0;
    if (override === result.override) return result;
    return {
      ...result,
      override,
      kern: result.auto + override,
      placed: result.usual + result.auto + override,
    };
  }

  /** {@link pair}, without the override. */
  #computePair(a: string, b: string): PairKern | undefined {
    const A = this.profile(a);
    const B = this.profile(b);
    if (!A || !B) return undefined;
    const { settings } = this;
    const usual = A.advance + this.font.kerning;

    // The floor:  b's origin can't be less than this anywhere.
    let floorAt = -Infinity;
    let floorRow = -1;
    for (let row = 0; row < this.#grid.count; row++) {
      const needed = A.floor.right[row]! - B.floor.left[row]!;
      if (needed > floorAt) {
        floorAt = needed;
        floorRow = row;
      }
    }

    const first = Math.max(A.first, B.first);
    const last = Math.min(A.last, B.last);
    let auto: number;
    let model = NaN;
    let rule: PairRule;
    let zone: PairKern["zone"];
    if (last - first + 1 >= 2) {
      zone = { first, last };
      const rightLimit = A.maxRight - settings.depth;
      const leftLimit = B.minLeft + settings.depth;
      let sum = 0;
      for (let row = first; row <= last; row++) {
        sum +=
          Math.min(B.closed.left[row]!, leftLimit) -
          Math.max(A.closed.right[row]!, rightLimit);
      }
      /** The average gap, if b's origin were at a's origin. */
      const gapAtZero = sum / (last - first + 1);
      model = this.#targetGap - gapAtZero - usual;
      auto = settings.strength * model;
      rule = "area";
      if (auto < -settings.maxTighten) {
        auto = -settings.maxTighten;
        rule = "tighten cap";
      } else if (auto > settings.maxLoosen) {
        auto = settings.maxLoosen;
        rule = "loosen cap";
      }
      if (Math.abs(auto) < settings.ignoreBelow) {
        auto = 0;
        rule = "ignored";
      }
    } else {
      // Today's spacing, which keeps the boxes apart.  Not the ink's extent:  q's tail reaches
      // past its box, on purpose, and that would push a quote after it far to the right.
      auto = 0;
      rule = "no shared heights";
    }
    if (usual + auto < floorAt) {
      auto = floorAt - usual;
      rule = "floor";
    }
    return {
      a,
      b,
      kern: auto,
      auto,
      override: 0,
      rule,
      model,
      usual,
      placed: usual + auto,
      floorAt,
      floorRow,
      zone,
    };
  }

  /** The kerning to add between `a` and `b`, in em.  0 if the font is missing either one. */
  kern(a: string, b: string): number {
    return this.pair(a, b)?.kern ?? 0;
  }

  /**
   * Where two letters' ink comes closest, with b's origin at `placed`, measured from a's.
   * From points every {@link COARSE_SPACING} em, so good to about a hundredth of an em.
   */
  closest(a: string, b: string, placed: number): Closest | undefined {
    const A = this.profile(a);
    const B = this.profile(b);
    if (!A || !B) return undefined;
    let best = Infinity;
    let bestA = 0;
    let bestB = 0;
    for (let i = 0; i < A.coarse.length; i += 2) {
      const ax = A.coarse[i]!;
      const ay = A.coarse[i + 1]!;
      for (let j = 0; j < B.coarse.length; j += 2) {
        const dx = B.coarse[j]! + placed - ax;
        const dy = B.coarse[j + 1]! - ay;
        const d = dx * dx + dy * dy;
        if (d < best) {
          best = d;
          bestA = i;
          bestB = j;
        }
      }
    }
    if (best === Infinity) return undefined;
    return {
      distance: Math.sqrt(best) - this.strokeWidth,
      a: { x: A.coarse[bestA]!, y: A.coarse[bestA + 1]! },
      b: { x: B.coarse[bestB]! + placed, y: B.coarse[bestB + 1]! },
    };
  }

  /**
   * One line of text, laid out the way the library's `ParagraphLayout` does, plus the kerning.
   * Characters the font doesn't have are skipped, as there.
   * @param amount 1 for the kerned layout, 0 for today's, and anything between for an animation.
   */
  layout(
    text: string,
    amount = 1,
  ): { readonly letters: readonly PlacedLetter[]; readonly width: number } {
    const letters: PlacedLetter[] = [];
    let x = 0;
    let previous: { char: string; advance: number } | undefined;
    let spaces = 0;
    for (const char of text) {
      if (char === " ") {
        spaces++;
        continue;
      }
      const description = this.font.getChar(char);
      if (!description) continue;
      let kern = 0;
      if (previous) {
        kern = spaces === 0 ? amount * this.kern(previous.char, char) : 0;
        x +=
          previous.advance +
          this.font.kerning +
          spaces * this.font.spaceWidth +
          kern;
      }
      letters.push({ char, x, shape: description.shape, kern });
      previous = { char, advance: description.advance };
      spaces = 0;
    }
    return { letters, width: previous ? x + previous.advance : 0 };
  }
}
