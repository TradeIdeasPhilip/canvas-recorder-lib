# Smarter Initial Position

When you insert a new component, call a constructor and keep all of the new component's default properties.

This doesn't work well for "destination rect" and similar properties.
These should be tagged somehow so they can select an appropriate starting place.

This doesn't change the saving routine.
If the value is different from the default, regardless of why, its value will be changed.

Back in the day Windows had a standard way of creating new windows.
You could ask for something specific in the constructor, but the normal option was:

> When you pass CW_USEDEFAULT, Windows uses a diagonal cascade algorithm based on title-bar metrics, combined with monitor-selection rules and screen-edge bounds.

Similar when you paste new items into a vector graphics program.
(Should we be worried about paste, too?)
Items would typically be offset from each other, often making a diagonal line if you made several duplicates of the same object.

It can be confusing when a lot of similar items are on top of each other (same in every way but the z-order).
And it can be annoying when new items are drawn off screen.
The latter happens a lot when components are created and tested in a project with one aspect ratio, then used in a project with a different aspect ratio.

Alternatives include buttons or hotkeys to quickly move the item into view.

## A real case: Multi Text in 9 × 16 (2026-12-11)

The user, working in 7-pointed-star and switching between 16 × 9 and 9 × 16:
"every time I [create a Multi Text] it's half way off the screen and so wide that it's hard to manage with just the mouse."

**Why, from the code:**
Multi Text's defaults are Position (8, 0.25), Anchor X center, Width 7.5 ([multi-text.ts](../src/slide-components/multi-text.ts)).
That's the top middle of a 16 × 9 canvas.
On a 9-wide canvas, x = 8 is near the right edge, so the text is centered there and runs from 4.25 to 11.75: half off the screen, and nearly as wide as the canvas.

**What Insert does today:**
only a Video Clip is placed for the canvas.
Insert sets its Dest Rect to the whole canvas, as a value of its own, because a default must never depend on the canvas size ([canvas-recorder.ts](../dev/canvas-recorder.ts), the Insert button).
Every other component keeps its class defaults, which assume 16 × 9.

**Options** (speculation, nothing decided):

- **Quick:** the same special case for Multi Text. **Built 2026-12-11:** Position (width / 2, 0.25) and Width 7.5 / 16 of the canvas, the same place and proportion as the defaults on 16 × 9 (where they equal the defaults, so saves don't change). On 9 × 16 that's (4.5, 0.25) and 4.2 wide.
  The other components with a position or a rectangle (Simple Text, Traditional Text, Image, Path, Fourier, Function Graph, Slide's Clip Rect…) stay as they are.
- **General:** the "tag" above.
  A component offers `placeFor(canvasWidth, canvasHeight)`, or marks which schedules are positions and rectangles, and Insert (and maybe Paste) calls it.
  The class defaults don't change, so saves don't either.
  A few hours for the hook and the main components.
- **Bring it into view:** a button or hotkey that moves the selected component onto the screen.
  Useful on its own, for things made at the other aspect ratio.
