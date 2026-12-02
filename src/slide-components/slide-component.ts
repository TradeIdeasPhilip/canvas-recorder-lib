import { ReadOnlyRect } from "phil-lib/misc";
import { applyTransform } from "../glib/transforms.ts";
import {
  StringScalarInfo,
  NumberScheduleInfo,
  RectangleScheduleInfo,
  SelectScheduleInfo,
} from "../schedule-helper.ts";
import { ShowOptions } from "../showable.ts";
import { DurationAgnosticComponent } from "./duration-agnostic.ts";
import { ShowChildInfo } from "./in-parallel.ts";
import { showError } from "./show-error.ts";
import { TimedKeyframe } from "../interpolate.ts";

/**
 * Mathematical Bold Script capital letters A–J, used as placeholders in
 * {@link SlideComponent} transform templates.  String values only — ASCII
 * export name to avoid Rollup's non-Latin-1 truncation bug.
 */
export const TRANSFORM_PLACEHOLDERS = [
  "𝓐",
  "𝓑",
  "𝓒",
  "𝓓",
  "𝓔",
  "𝓕",
  "𝓖",
  "𝓗",
  "𝓘",
  "𝓙",
] as const;

/**
 * The choices for a {@link SlideComponent}'s Clip.
 * More shapes, like a path or a mask, would be more entries here.
 */
export const SLIDE_CLIP_CHOICES = ["off", "rectangle"] as const;
export type SlideClip = (typeof SLIDE_CLIP_CHOICES)[number];

/**
 * Restrict all further drawing to `rect`, until the next `restore()`.
 * A rectangle with a NaN in it clips away everything.
 */
function clipToRect(context: CanvasRenderingContext2D, rect: ReadOnlyRect) {
  context.beginPath();
  context.rect(rect.x, rect.y, rect.width, rect.height);
  context.clip();
}

/**
 * The whole device pixels that `rect` can touch, inside the canvas.
 * @param rect In the coordinates `transform` starts from.
 * @param transform From `rect`'s coordinates to the canvas's pixels.
 * @returns Rounded outward, and cut down to the canvas.
 * The width or height is 0 or NaN when nothing would show.
 */
function deviceBounds(
  rect: ReadOnlyRect,
  transform: DOMMatrixReadOnly,
  canvas: { readonly width: number; readonly height: number },
): ReadOnlyRect {
  const corners = [
    [rect.x, rect.y],
    [rect.x + rect.width, rect.y],
    [rect.x, rect.y + rect.height],
    [rect.x + rect.width, rect.y + rect.height],
  ].map(([x, y]) => transform.transformPoint({ x, y }));
  const xs = corners.map((point) => point.x);
  const ys = corners.map((point) => point.y);
  const left = Math.max(0, Math.floor(Math.min(...xs)));
  const top = Math.max(0, Math.floor(Math.min(...ys)));
  const right = Math.min(canvas.width, Math.ceil(Math.max(...xs)));
  const bottom = Math.min(canvas.height, Math.ceil(Math.max(...ys)));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * A slide is a generic container, like `<g>` or `<div>`.
 *
 * The transform is specified as a CSS transform string template.
 * Write placeholders like 𝓐 𝓑 𝓒 … in the template; each maps to an
 * animatable numeric schedule of the same name.  Example:
 *   "scale(𝓐) translate(𝓑px, 𝓒px)"
 *
 * Up to 10 placeholders (𝓐–𝓙) are available.  Unused schedules default
 * to 1 and can be ignored.
 *
 * Clip can hide everything outside a rectangle, like a window.  See {@link SlideComponent.clipRectSchedule}.
 *
 * Exported so dev/canvas-recorder.ts can use instanceof for the custom panel.
 */
export class SlideComponent extends DurationAgnosticComponent {
  readonly registryKey: string;
  readonly transformTemplate = new StringScalarInfo(
    "Transform Template",
    "scale(1)",
  );

  readonly alphaSchedule = new NumberScheduleInfo("Alpha", 1);

  /**
   * "rectangle" hides everything outside {@link clipRectSchedule}.
   * Off by default, so a Slide from before Clip existed draws the same.
   */
  readonly clipSchedule = new SelectScheduleInfo<SlideClip, SlideClip>(
    "Clip",
    "off",
    SLIDE_CLIP_CHOICES,
  );

  /**
   * The window, when {@link clipSchedule} is "rectangle".
   *
   * In the **parent's** coordinates, the same ones the Slide itself is placed in,
   * applied before the Transform Template.
   * So the window stays where you put it while the transform zooms or moves what's inside it.
   *
   * With Alpha below 1, the temporary canvas only covers this rectangle, not the whole screen.
   *
   * The default is a fixed rectangle, not the screen, since a default must never depend on the canvas size.
   */
  readonly clipRectSchedule = new RectangleScheduleInfo("Clip Rect", {
    x: 1,
    y: 1,
    width: 6,
    height: 4,
  });

  readonly placeA = new NumberScheduleInfo("𝓐", 1);
  readonly placeB = new NumberScheduleInfo("𝓑", 1);
  readonly placeC = new NumberScheduleInfo("𝓒", 1);
  readonly placeD = new NumberScheduleInfo("𝓓", 1);
  readonly placeE = new NumberScheduleInfo("𝓔", 1);
  readonly placeF = new NumberScheduleInfo("𝓕", 1);
  readonly placeG = new NumberScheduleInfo("𝓖", 1);
  readonly placeH = new NumberScheduleInfo("𝓗", 1);
  readonly placeI = new NumberScheduleInfo("𝓘", 1);
  readonly placeJ = new NumberScheduleInfo("𝓙", 1);

  // TODO It would not be a bad idea to add registryKey as an optional input to the constructor.
  // As done and documented elsewhere, that goes with the fixed components idea.
  // The typescript code might want to add a few fixed components rather than creating a whole new class.
  // We got the fixed components for free when we inherited from InParallelComponent
  // And if someone uses that feature, then they should at a minimum disable registryKey.
  // Right?  Maybe there's a better way to exclude this from the serialization process.
  // Maybe overkill.  We have an example but it's never been used.

  constructor(
    initialValues: {
      description?: string;
      registryKey?: string;
      transformTemplate?: string;
      alpha?: number | readonly TimedKeyframe<number>[];
      clip?: SlideClip | readonly TimedKeyframe<SlideClip>[];
      clipRect?: ReadOnlyRect | readonly TimedKeyframe<ReadOnlyRect>[];
      placeA?: number | readonly TimedKeyframe<number>[];
      placeB?: number | readonly TimedKeyframe<number>[];
      placeC?: number | readonly TimedKeyframe<number>[];
      placeD?: number | readonly TimedKeyframe<number>[];
      placeE?: number | readonly TimedKeyframe<number>[];
      placeF?: number | readonly TimedKeyframe<number>[];
      placeG?: number | readonly TimedKeyframe<number>[];
      placeH?: number | readonly TimedKeyframe<number>[];
      placeI?: number | readonly TimedKeyframe<number>[];
      placeJ?: number | readonly TimedKeyframe<number>[];
    } = {},
  ) {
    super(initialValues.description ?? "Slide");
    this.registryKey = initialValues.registryKey ?? "Slide";
    this.scalars.push(this.transformTemplate);
    if (initialValues.transformTemplate !== undefined)
      this.transformTemplate.value = initialValues.transformTemplate;
    this.schedules.push(
      this.alphaSchedule,
      this.clipSchedule,
      this.clipRectSchedule,
      this.placeA,
      this.placeB,
      this.placeC,
      this.placeD,
      this.placeE,
      this.placeF,
      this.placeG,
      this.placeH,
      this.placeI,
      this.placeJ,
    );
    if (initialValues.alpha !== undefined)
      this.alphaSchedule.set(initialValues.alpha);
    if (initialValues.clip !== undefined)
      this.clipSchedule.set(initialValues.clip);
    if (initialValues.clipRect !== undefined)
      this.clipRectSchedule.set(initialValues.clipRect);
    if (initialValues.placeA !== undefined)
      this.placeA.set(initialValues.placeA);
    if (initialValues.placeB !== undefined)
      this.placeB.set(initialValues.placeB);
    if (initialValues.placeC !== undefined)
      this.placeC.set(initialValues.placeC);
    if (initialValues.placeD !== undefined)
      this.placeD.set(initialValues.placeD);
    if (initialValues.placeE !== undefined)
      this.placeE.set(initialValues.placeE);
    if (initialValues.placeF !== undefined)
      this.placeF.set(initialValues.placeF);
    if (initialValues.placeG !== undefined)
      this.placeG.set(initialValues.placeG);
    if (initialValues.placeH !== undefined)
      this.placeH.set(initialValues.placeH);
    if (initialValues.placeI !== undefined)
      this.placeI.set(initialValues.placeI);
    if (initialValues.placeJ !== undefined)
      this.placeJ.set(initialValues.placeJ);
  }

  transformStringAt(timeInMs: number): string {
    const values = [
      this.placeA.at(timeInMs),
      this.placeB.at(timeInMs),
      this.placeC.at(timeInMs),
      this.placeD.at(timeInMs),
      this.placeE.at(timeInMs),
      this.placeF.at(timeInMs),
      this.placeG.at(timeInMs),
      this.placeH.at(timeInMs),
      this.placeI.at(timeInMs),
      this.placeJ.at(timeInMs),
    ];
    let result = this.transformTemplate.value;
    TRANSFORM_PLACEHOLDERS.forEach((ph, i) => {
      result = result.replaceAll(ph, String(values[i]));
    });
    return result;
  }
  override show(options: ShowOptions): void {
    const { context, timeInMs } = options;
    const alpha = this.alphaSchedule.at(timeInMs);

    // alpha <= 0 or NaN: skip entirely
    if (!(alpha > 0)) return;

    const transformString = this.transformStringAt(timeInMs);
    let transformMatrix: undefined | DOMMatrixReadOnly;
    try {
      transformMatrix = new DOMMatrixReadOnly(transformString);
    } catch {
      showError(context, "Invalid Transform:\n" + transformString);
      return;
    }

    const clipRect =
      this.clipSchedule.at(timeInMs) === "rectangle"
        ? this.clipRectSchedule.at(timeInMs)
        : undefined;

    if (alpha >= 1 || typeof document === "undefined") {
      // Fully opaque (or CLI fallback): no temp canvas.
      if (clipRect) {
        // A clip can only be undone by restore().
        context.save();
        clipToRect(context, clipRect);
        applyTransform(context, transformMatrix);
        super.show(options);
        context.restore();
      } else {
        const originalTransform = context.getTransform();
        applyTransform(context, transformMatrix);
        super.show(options);
        context.setTransform(originalTransform);
      }
    } else {
      // Semi-transparent: render children into a temp canvas, then composite.
      // With a clip, the temp canvas only covers the clip rectangle's pixels.
      const { canvas } = context;
      const parentTransform = context.getTransform();
      const area = clipRect
        ? deviceBounds(clipRect, parentTransform, canvas)
        : { x: 0, y: 0, width: canvas.width, height: canvas.height };
      if (!(area.width > 0 && area.height > 0)) return;
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = area.width;
      tempCanvas.height = area.height;
      const tempCtx = tempCanvas.getContext("2d")!;
      tempCtx.setTransform(
        new DOMMatrix()
          .translateSelf(-area.x, -area.y)
          .multiplySelf(parentTransform),
      );
      if (clipRect) {
        clipToRect(tempCtx, clipRect);
      }
      applyTransform(tempCtx, transformMatrix);
      super.show({
        ...options,
        context: tempCtx,
        registerTransform: undefined,
      });
      context.save();
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.globalAlpha = alpha;
      context.drawImage(tempCanvas, area.x, area.y);
      context.restore();
    }
  }
  protected override showChild(info: ShowChildInfo): void {
    info.options.registerTransform?.(
      info.child,
      info.options.context.getTransform(),
    );
    super.showChild(info);
  }
}
