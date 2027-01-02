import { Showable } from "../showable.ts";
import { ArrowComponent } from "./arrow.ts";
import { CrossFadeTransition } from "./cross-fade-transition.ts";
import { FourierComponent } from "./fourier.ts";
import { FrameCounter } from "./frame-counter.ts";
import { FunctionGraphComponent } from "./function-graph.ts";
import { PathComponent } from "./path.ts";
import { HalftoneShadowComponent } from "./halftone-shadow.ts";
import { HandwritingEffectComponent } from "./handwriting-effect.ts";
import { HoldPreviousTransition, HoldNextTransition } from "./hold.ts";
import { SingleImageComponent } from "./image.ts";
import { PaddingComponent } from "./in-parallel.ts";
import { InSeriesComponent } from "./in-series.ts";
import {
  MultiTextComponent,
  TextSpanComponent,
  TextFormatComponent,
} from "./multi-text.ts";
import { MultiText2Component } from "./multi-text-2.ts";
import { RectangleComponent } from "./rectangle.ts";
import { TextComponent } from "./simple-text.ts";
import { SlideComponent } from "./slide-component.ts";
import { SlideLeftTransition } from "./slide-left.ts";
import { TraditionalTextComponent } from "./traditional-text.ts";
import { VideoClipComponent } from "./video-clip.ts";
// Only for the links in the documentation comments.
import type { Transition } from "./in-series.ts";

export type ComponentRegistryEntry = {
  /**
   * Create and return a new instance of the given component.
   * This takes no arguments and return an object with all the default properties.
   */
  create(): Showable;
  /**
   * Aimed at the Visual Editor user.
   * English text that can be displayed when the user selects this item.
   */
  description?: string;
  /**
   * The name the Visual Editor shows for this kind of component, if not its key.  The key is
   * what save files store, so it (almost) never changes.  This can.
   */
  label?: string;
  /**
   * Offer this in the Visual Editor's "Wrap Component" dialog.
   *
   * Wrapping replaces the selected component, in the same position in its parent, with a new
   * one of these, then makes the selected component its child.  So `create()` must return a
   * component with `replaceableComponents`, and its duration should follow its children, or
   * wrapping would change the timeline.
   *
   * The default is false.
   */
  isGoodForWrapping?: boolean;
  /**
   * This component is a {@link Transition}: it draws the end of the previous sibling and the
   * start of the next one, so it only works as a direct child of an In Series.
   *
   * In Series uses this to find the transitions to offer.  Transitions should also set
   * {@link hiddenByDefault}, so they aren't offered anywhere else.
   *
   * The default is false.
   */
  isTransition?: boolean;
  /**
   * This component is a text effect (see `TEXT_EFFECT` in text-effect.ts): it changes how a
   * Multi Text strokes its text, so it only works as a direct child of a Multi Text.
   *
   * Multi Text uses this to find the effects to offer.  Text effects should also set
   * {@link hiddenByDefault}, so they aren't offered anywhere else.
   *
   * The default is false.
   */
  isTextEffect?: boolean;
  /**
   * Leave this out of the Visual Editor's "Insert New Child" and "Wrap Component" lists
   * unless the parent puts it back; see `replaceableComponents.customizeComponentChoices`.
   *
   * For components that only work under one kind of parent: the transitions (direct children
   * of an In Series), and Text Format and the text effects (direct children of a Multi Text).
   * Because such a component
   * depends on its parent, the Visual Editor also won't offer to wrap one.
   *
   * Hidden entries are still in the registry, so saved files containing them load normally.
   *
   * The default is false.
   */
  hiddenByDefault?: boolean;
  /**
   * This is aimed at the code generator.
   *
   * The common components are all classes.
   * Their constructors all take similar arguments.
   * The constructors are not identical, but we can work on that.
   *
   * This is optional.
   * Sometimes, especially for quick and/or bespoke work, components are created in a different way.
   * In those cases the code generator will just include a warning that it skipped a component and will continue with the rest of its work.
   * If necessary we can add other "type" values; that's reserved just in case.
   */
  howToGenerate?: {
    type: "class";
    class: new (...args: any[]) => Showable;
  };
};

/** Registry of component factories available in the "Add" dropdown. */
export const componentRegistry = new Map<string, ComponentRegistryEntry>([
  [
    "Padding",
    {
      create() {
        return new PaddingComponent();
      },
      description:
        "What to display before or after displaying another component.  " +
        "This is commonly used inside an In Parallel parent to start displaying the child at a specific time.  " +
        "The timeline recognizes this control and lets you adjust the start time by dragging.",
      isGoodForWrapping: true,
      howToGenerate: { type: "class", class: PaddingComponent },
    },
  ],
  [
    "Frame Counter",
    {
      create() {
        return new FrameCounter();
      },
      description:
        "Aimed at debugging, this control shows how long it has been running in minutes, seconds and frames.",
      isGoodForWrapping: false,
      howToGenerate: { type: "class", class: FrameCounter },
    },
  ],
  [
    "In Series",
    {
      create() {
        return new InSeriesComponent();
      },
      description:
        "This is a container class.  " +
        "Each of its children runs in order.  " +
        "Inserting new children or removing children or changing children's durations will automatically adjust other children's start times.",
      isGoodForWrapping: true,
      howToGenerate: { type: "class", class: InSeriesComponent },
    },
  ],
  [
    "Slide Left Transition",
    {
      create() {
        return new SlideLeftTransition();
      },
      description:
        "The previous component slides left off the screen.  " +
        "At the same time the next component slides left onto the screen.",
      isGoodForWrapping: false,
      isTransition: true,
      hiddenByDefault: true,
      howToGenerate: { type: "class", class: SlideLeftTransition },
    },
  ],
  [
    "Cross Fade Transition",
    {
      create() {
        return new CrossFadeTransition();
      },
      description:
        "The previous component fades away while the next component appears.  ",
      isGoodForWrapping: false,
      isTransition: true,
      hiddenByDefault: true,
      howToGenerate: { type: "class", class: CrossFadeTransition },
    },
  ],
  [
    "Hold Previous",
    {
      create() {
        return new HoldPreviousTransition();
      },
      description: "Show the last frame of the previous component.",
      isGoodForWrapping: false,
      isTransition: true,
      hiddenByDefault: true,
      howToGenerate: { type: "class", class: HoldPreviousTransition },
    },
  ],
  [
    "Hold Next",
    {
      create() {
        return new HoldNextTransition();
      },
      description: "Show the first frame of the next component.",
      isGoodForWrapping: false,
      isTransition: true,
      hiddenByDefault: true,
      howToGenerate: { type: "class", class: HoldNextTransition },
    },
  ],
  [
    "Slide",
    {
      create() {
        return new SlideComponent();
      },
      description:
        "This container offers affine transforms and an alpha channel to its children.",
      isGoodForWrapping: true,
      howToGenerate: { type: "class", class: SlideComponent },
    },
  ],
  [
    "Text",
    {
      create() {
        return new TextComponent();
      },
      description: "A very simple version of the MultiText component.",
      isGoodForWrapping: false,
      howToGenerate: { type: "class", class: TextComponent },
    },
  ],
  [
    "Traditional Text",
    {
      create() {
        return new TraditionalTextComponent();
      },
      description:
        "A way to display text using normal web fonts and fonts installed on your computer.",
      isGoodForWrapping: false,
      howToGenerate: { type: "class", class: TraditionalTextComponent },
    },
  ],
  [
    "Rectangle",
    {
      create() {
        return new RectangleComponent();
      },
      description: "A perfect background, outline, or placeholder.",
      isGoodForWrapping: false,
      howToGenerate: { type: "class", class: RectangleComponent },
    },
  ],
  [
    "Arrow",
    {
      create() {
        return new ArrowComponent();
      },
      isGoodForWrapping: false,
      howToGenerate: { type: "class", class: ArrowComponent },
    },
  ],
  [
    "Path",
    {
      create() {
        return new PathComponent();
      },
      description:
        "Stroke one path:  an SVG d string, CSS's path(), a PathShape's JSON, or a name like Star.  Fitted into a rectangle, or drawn as typed.",
      isGoodForWrapping: false,
      howToGenerate: { type: "class", class: PathComponent },
    },
  ],
  [
    "Function Graph",
    {
      create() {
        return new FunctionGraphComponent();
      },
      isGoodForWrapping: false,
      howToGenerate: { type: "class", class: FunctionGraphComponent },
    },
  ],
  [
    "Static Image",
    {
      create() {
        return new SingleImageComponent();
      },
      isGoodForWrapping: false,
      howToGenerate: { type: "class", class: SingleImageComponent },
    },
  ],
  [
    "Video Clip",
    {
      create() {
        return new VideoClipComponent();
      },
      isGoodForWrapping: false,
      howToGenerate: { type: "class", class: VideoClipComponent },
    },
  ],
  [
    "Multi Text",
    {
      create() {
        return new MultiTextComponent();
      },
      description:
        "A way to draw fancy text.  " +
        "This can contain multiple TextFormat and TextSpan components as children, " +
        "and one text effect, like Handwriting Effect.  " +
        "Its Text Formats also work in every Multi Text inside it, so wrap a group of them in one to share styles.",
      isGoodForWrapping: true,
      howToGenerate: { type: "class", class: MultiTextComponent },
    },
  ],
  [
    "Multi Text 2",
    {
      create() {
        return new MultiText2Component();
      },
      description:
        "Multi Text, but changes are animated.  " +
        "Give a Text Span two keyframes, and the first text morphs into the second while the text around it makes room.  " +
        "An easing of hold jumps instead.  " +
        "New.  Please try to break it.",
      isGoodForWrapping: true,
      howToGenerate: { type: "class", class: MultiText2Component },
    },
  ],
  [
    "Text Span",
    {
      create() {
        return new TextSpanComponent();
      },
      description:
        "Text to display in a MultiText component.  " +
        "This should be a descendant of a MultiText component.",
      isGoodForWrapping: false,
      howToGenerate: { type: "class", class: TextSpanComponent },
    },
  ],
  [
    "Text Format",
    {
      create() {
        return new TextFormatComponent();
      },
      description:
        "How to format text.  " +
        "This should be a child of a MultiText component.",
      isGoodForWrapping: false,
      hiddenByDefault: true,
      howToGenerate: { type: "class", class: TextFormatComponent },
    },
  ],
  [
    "Handwriting Effect",
    {
      create() {
        return new HandwritingEffectComponent();
      },
      description:
        "Writes the text out a little at a time, as if by hand.  " +
        "This must be a direct child of a Multi Text.",
      isGoodForWrapping: false,
      isTextEffect: true,
      hiddenByDefault: true,
      howToGenerate: { type: "class", class: HandwritingEffectComponent },
    },
  ],
  [
    "Fourier",
    {
      create() {
        return new FourierComponent();
      },
      description:
        "A curve built up from its Fourier series, a few terms at a time.  " +
        "Pick the curve by name, say which terms each step adds, and use the Step schedule to animate through them.",
      isGoodForWrapping: false,
      howToGenerate: { type: "class", class: FourierComponent },
    },
  ],
  [
    "Halftone Shadow",
    {
      create() {
        return new HalftoneShadowComponent();
      },
      isGoodForWrapping: true,
      howToGenerate: { type: "class", class: HalftoneShadowComponent },
    },
  ],
]);

/**
 * A check that runs at compile time, never at run time.  The code generator behind Save Diffs
 * writes `new X({ description: … })` for every class with `howToGenerate`, so each one has to
 * take its name, and its registry key, in its options.  A class added to the registry with
 * `howToGenerate` belongs on this list.  See `ComponentOptions` in showable.ts.
 */
if (false) {
  const options = { description: "test", registryKey: "test" };
  new PaddingComponent(options);
  new FrameCounter(options);
  new InSeriesComponent(options);
  new SlideLeftTransition(options);
  new CrossFadeTransition(options);
  new HoldPreviousTransition(options);
  new HoldNextTransition(options);
  new SlideComponent(options);
  new TextComponent(options);
  new TraditionalTextComponent(options);
  new RectangleComponent(options);
  new ArrowComponent(options);
  new FunctionGraphComponent(options);
  new SingleImageComponent(options);
  new VideoClipComponent(options);
  new MultiTextComponent(options);
  new MultiText2Component(options);
  new TextSpanComponent(options);
  new TextFormatComponent(options);
  new HandwritingEffectComponent(options);
  new FourierComponent(options);
  new HalftoneShadowComponent(options);
}

/**
 * The registry keys the Visual Editor should offer, in display order.
 *
 * Starts from every registry entry that isn't {@link ComponentRegistryEntry.hiddenByDefault};
 * for "wrap", only those that are {@link ComponentRegistryEntry.isGoodForWrapping}.  Then the
 * parent adjusts the list through `replaceableComponents.customizeComponentChoices`.
 *
 * Read the registry each time: videos may add entries at runtime.
 *
 * @param parent For "insert", the component that will receive the new child.  For "wrap", the
 * current parent of the component being wrapped.
 */
export function componentChoices(
  parent: Showable,
  purpose: "insert" | "wrap",
): string[] {
  const choices = [...componentRegistry]
    .filter(
      ([, entry]) =>
        !entry.hiddenByDefault &&
        (purpose === "insert" || entry.isGoodForWrapping),
    )
    .map(([key]) => key);
  parent.replaceableComponents?.customizeComponentChoices?.(
    choices,
    purpose,
    componentRegistry,
  );
  return [...new Set(choices)].filter((key) => componentRegistry.has(key));
}
