# Faster Fourier Animations: Analytic Derivatives, and More

_First assessment 10/8/2026. Updated 2027-01-01 with a new test case, measurements, and the user's design._

**Status (2027-01-01):** The faster glitch check is built. Derivatives aren't started. Priority raised. The user: "I'm running into it more now. … It's not urgent, but the next time I'm looking for a fun project, we should take care of this."

**In short:**

- Derivatives will fix the long pause when a step begins, and help while many terms arrive at once.
- They won't fix the steady slowness at the end of Scratch 63. By then, nearly every Fourier sum comes from the cache. Half of the time went to the glitch check, which had its own, much smaller fix, now built.
- What's left: [Recommended order](#recommended-order).

## Test cases

All in [7-pointed-star](https://github.com/TradeIdeasPhilip/7-pointed-star).

- **Scratch 63 (Shorts), near the end.** The best one. Added 2027-01-01, details below.
- **Scratch 62 (Shorts).** High frequencies, but only a few terms, so the sums are cheap. The user found it faster than 63.
- **The videos with 8 Fourier animations.** The first ones to have trouble keeping up (2026-10): about 2/3 of the requested frame rate, with noticeable pauses when all 8 had a cache miss at the same time.

### Scratch 63

The user profiled the end of it: **70.8% of the total time is inside `glitchFreeParametric()`.** Several things multiply:

- **3 Lazy Star Circuits,** each with nearly 1,020 terms by the end.
- **× 2 for the shadows.** Each star is inside a Halftone Shadow, which draws its children twice: once tiny, to find the dots, and once for real.
- **× 2 for the fill.** With a Fill Color, `drawColoredFrame()` builds the whole curve for the fill, then builds it again in pieces, one for each run of color.
- **× 3 for the segment cap.** 7ps raised it from frequency 110 to 344 (7ps commit a92f54f, in `getFrameRules()`), so 887 segments became 2,759.

That's 12 curves per frame, and 5 calls to the parametric function per segment.

**The cap:** Scratch 63 gets nothing from the higher one. It helps when the high frequencies come first and the view is zoomed in: Scratch 27, 29 and 62. The user will probably undo it for now, and later make it smarter, configurable, or both. That's 7ps's project (its `library-issues.md`, item 56), not part of this one.

### Measured

2027-01-01, by Claude: Scratch 63's curves in Node, with no canvas and no drawing. **One star, drawn once,** fill and pieces. The real slide does 6 of these per frame. This was before the faster glitch check. Expect the browser's times to differ. The counts won't.

| Part of the animation                     | Cap 344 | Cap 110 | New Fourier sums, per frame (cap 344) |
| ----------------------------------------- | ------- | ------- | ------------------------------------- |
| Terms 26-1019 arriving (the step before)  | 26 ms   | 8 ms    | 470, and 42,000 from the cache        |
| The first frame of each of the last steps | 970 ms  | 315 ms  | 28,000                                |
| Every other frame of the last steps       | 11 ms   | 3 ms    | 0 to 640, and up to 47,000 cached     |

- **The steady slowness:** 6 × 11 ms is about 65 ms a frame, or 15 frames a second, before drawing anything. With the old cap it's about 18 ms, still just over the 16.7 ms that 60 frames a second allows.
- **The pause:** each star has its own cache, and all 3 start each step together. That's about 3 s, or 1 s with the old cap.

Where the time goes:

|                                                       | First frame of a step | Every other frame, last step | Terms 26-1019 arriving |
| ----------------------------------------------------- | --------------------- | ---------------------------- | ---------------------- |
| `getDirection()`: what derivatives would replace      | 74%                   | 27%, all cache lookups       | 45%                    |
| `isGood()`: the glitch check, measuring every segment | 1%                    | **52%**                      | 31%                    |

## The cheap fix: a faster glitch check

**Built 2027-01-01,** in `#glitchFreeParametric()` ([path-shape.ts](../src/glib/path-shape.ts)).

`isGood()` asks whether a segment is less than twice as long as a straight line. To find out, it used to build a `Bezier` object and compute the exact arc length, for every segment of every frame.
Now it tries a quick check first.

The curve is never longer than the two straight lines through its control point. If those two lines are already short enough, the segment is good, and there's no need for the exact length.

- In Scratch 63 that settles at least 99.7% of the segments.
- In the last steps, after each one's first frame, building the paths takes **a bit over a third of the time** it did. By the numbers above, one star goes from 11 ms to about 4, or from 3 ms to about 1 with the old cap. While terms 26-1019 arrive, it's about three quarters.
- It doesn't shorten the pause when a step begins. That's all Fourier sums.
- **The paths are identical.** Checked on 4,042 of them, old code against new: random Fourier sums, 1,459 with glitches to fix, and edge cases like a point, a cusp and a jump.

## The user's design (2027-01-01)

- **`glitchFreeParametric()`, and what's under it, take an optional derivative.** Without one, everything works as it does today.
- **For a Fourier series the derivative is easy,** and costs about the same as the value. Today's estimate makes 4 calls for the direction, on top of 1 for the point. With a derivative it's 1 and 1, so about 2/5 of the time.
- **A smart cross fade.** If both inputs come with a derivative, the result has one too, blended the same way as the value. If not, it falls back to the estimate.
- **The Fourier animations do their own cross fading.** They had it first, and `createCrossFadeFunction()` was extracted from them. They have other optimizations too, so they need custom work to make the old and new ones cooperate. They're the main reason for all of this.

### Details to settle

_Claude's suggestions._

**Make the derivative an optional property of the function:**

```ts
type ParametricFunction = {
  (t: number): Point;
  /** dx/dt and dy/dt.  Without it, the direction is estimated. */
  readonly derivative?: (t: number) => Point;
};
```

Every existing function still fits this type, so it isn't a breaking change. Two copies of `ParametricFunction` exist, in `path-shape.ts` and `cross-fade.ts`; merge them first.

**Better than 2/5:** a term's derivative reuses the same `sin` and `cos` as its value. If the Fourier function computes both at once and caches them together, asking for the derivative is only a lookup. That's about 1/5 of the sums, with the same simple interface.

**The cache stays.** Even at 1/5, recomputing every sum on every frame would take about 200 ms for each star. But it would hold about 1/5 as many entries.

**Wrappers drop the property.** `(t) => f(t * end)` is a new function with no derivative, so it would quietly go back to the slow way: correct, but no faster. A small helper that changes the range and keeps the derivative would replace each of these.

**Blending needs the product rule,** including the term for how fast the blend itself is changing. Leaving that out was [last time's bug](#the-previous-attempt-save-4302026). `createCrossFadeFunction()` accepts any easing function, so estimate the easing's own slope. It's one number, and costs almost nothing.

**A derivative of (0, 0) has no direction.** Return `NaN`, as `getDirection()` does today, not `atan2(0, 0)`, which is 0.

### Where the changes go

| Where                                                       | What                                                                                                         |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| [path-shape.ts](../src/glib/path-shape.ts)                  | `addParametricPath()` uses the derivative. `glitchFreeParametric()` keeps it when it redoes part of a curve. |
| [fourier-shared.ts](../src/peano-fourier/fourier-shared.ts) | `termsToParametricFunction()` provides it. `getAnimationRules()` blends it, in two places.                   |
| [cross-fade.ts](../src/cross-fade.ts)                       | The smart cross fade.                                                                                        |
| 7ps, `colored-fourier.ts`                                   | `getFrameRules()` blends it, in one place. Two wrappers in `drawColoredFrame()`.                             |
| 7ps, `tunneled-fourier.ts`                                  | One wrapper in `drawTunneledFrame()`.                                                                        |

**So the blending is in two files, one in each project.** In 7ps, Star Circuit, Lazy Star Circuit, Circuit Grid, Puzzle Pieces, Tunneled Fourier and Tunneled Path all share `getFrameRules()`, a copy of the library's `getAnimationRules()` that returns a function instead of a finished path.
If the library offered that version itself, there'd be one copy to fix. 7ps already asks for it (`library-issues.md`, item 13).

## Not building the same curve over and over

_Claude's suggestions, for 7ps. Not tried._ These multiply with everything above.

- **Remember the last frame's paths** in each star, until Step, Term Groups or Circuit changes. The shadow's second pass would be free, and so would the pauses between steps, which rebuild the same curve every frame today. Half the work at the end of Scratch 63.
- **Build the fill from the pieces,** joined end to end, instead of building the whole curve again. Half of what's left.

Together, Scratch 63 would build 3 curves per frame, not 12.

## Recommended order

1. ~~The faster glitch check.~~ Done 2027-01-01.
2. Derivatives in `path-shape.ts` and the Fourier functions, with the self-check [below](#how-to-measure-in-spite-of-thermal-throttling).
3. The smart cross fade.
4. In 7ps: the same for `getFrameRules()`, or move it into the library. Then remember the last frame's paths.

Measure Scratch 63 after each one.

## The idea

`PathShape.glitchFreeParametric()` (`src/glib/path-shape.ts`) samples a function and fits
quadratic Bézier segments between the samples, using the curve's direction at each sample. Today that
direction is estimated numerically. Let the caller optionally supply the derivative instead.

The automatic estimate stays the common case. Fourier series are the motivation: their
derivative is trivial, and the Fourier animations stutter near the end, when there are many
terms.

## What the automatic derivative costs

`getDirection(f, t, ε)` isn't a plain finite difference. It measures the chord's angle at
`t ± ε` and at `t ± 2ε`, then extrapolates to zero width. That's 4 calls to `f`, on top of
the 1 for the point itself: **5 calls per sample.** A Fourier derivative reuses the `sin` and
`cos` the point already computed, so the analytic version is about **1 call per sample**. That
is better than the hoped-for 2/5, _if_ the calls are actually being made, which depends on the
cache (see "Is this where the time goes?").

## The previous attempt (`save/`, 4/30/2026)

These files are still in the old project, in `../canvas-recorder/save/`.

`save/path-shape.ts` and `save/fourier-shared.ts` are complete copies of the two files from
April. Diffing them against the live files isolates the attempt from unrelated drift.

**`path-shape.ts` part — sound, reusable nearly as is.**

- `PointWithDerivative` and `DifferentiableParametricFunction` types.
- `addParametricPathDifferentiable()`, which takes the direction as `atan2(dy, dx)` instead of
  calling `getDirection()`.
- `glitchFreeParametricDifferentiable()`, which feeds that first try into the existing glitch
  fixer through a new `firstTryOverride` parameter.

**`fourier-shared.ts` part — one real bug.**

- The derivative of the Fourier sum is **correct**: with `angle = 2πft + φ`, the derivative of
  `A·cos(angle)` is `−A·2πf·sin(angle)`.
- The chain-rule factor `safePartEnds` is also right, and it doesn't matter much anyway, since
  only the direction is used and a positive scale doesn't change direction.
- **The two blending functions are wrong.** Both compute
  `base(t) + fraction(t)·adding(t)`, where `fraction = 1 − getFraction(t)` is an easing ramp
  that depends on `t`. The product rule gives

  `base′ + fraction·adding′ + fraction′·adding`

  and the attempt left out the last term. `fraction′` is zero outside the transition window
  and nonzero inside it, so the supplied tangents were wrong in exactly the part of the curve
  that's visibly animating.

**Why it "didn't work".** The glitch fixer's `isGood()` only checks that a segment isn't more
than twice as long as a straight line.

- A _slightly_ wrong tangent passes that check and just draws a slightly wrong curve.
- A _badly_ wrong one makes `QCommand.angles()` give up and draw a straight line: a visible
  corner.

The README's explanation, that exact tangents make `findIntersection` fail more often than
noisy ones, doesn't hold up. The numerical estimate uses `ε = 0.0001 / segments`, so it
agrees with a correct analytic tangent to many decimal places. The two should behave the
same. The second attempt's "fix" sent failed segments back through the numerical derivative.
That hid the corners, but left the subtly wrong curves, and gave back much of the speedup in the
transition window.

**Verdict:** close to "one small bug". Port the `path-shape.ts` part, re-apply the Fourier
part with the product-rule term, and drop the second attempt's fallback. The missing
`fraction′` is cheap: `makeEasing()` is a linear map into `ease()`, so either differentiate it
or take a finite difference of `getFraction` alone. That costs nothing compared with a
Fourier sum.

## Is this where the time goes?

**Answered 2027-01-01, for Scratch 63** ([Measured](#measured)): in the first frame of a step, yes. After that, mostly not. What follows is the reasoning from before, and it held up.

`termsToParametricFunction()` caches results by `t`, in a `Map` that is **never cleared**.

- **The common case** (one shape to another). The sample `t` values are the same every frame,
  and so are the `t ± ε` values, since `ε` depends only on the segment count. So after the
  first frame of a transition, most Fourier sums may already be cache hits, and analytic
  derivatives would save little there.
- **The "growing from a dot" case.** `t` is rescaled by `safePartEnds`, which changes every
  frame. Every key is new: no hits, and the cache **grows without bound**. Memory growth and
  garbage-collection pauses are a credible cause of stutter on their own.
- **The glitch fixer's re-samples.** These use `t` values that move with the transition
  window, so they mostly miss.

Other per-frame costs that might matter as much: `isGood()` computes a Bézier arc length for
every segment of every frame, plus `findIntersection`, `PathShape` and `Path2D` construction,
and the stroke itself.

**So measure before building** (done, above). If hits vastly outnumber misses at the stuttering part,
analytic derivatives won't fix it, and the cache or `isGood()` is the better target.

## How to measure, in spite of thermal throttling

- **Count, don't just time.** `philDebug.cacheHealth` already counts Fourier sums
  (`miss`) and cache hits (`hit`). Calls per frame is deterministic: it doesn't care
  about heat, the profiler, or anything else running. Read it in the console before and after
  a few seconds of the stuttering section. This one check decides whether the project is
  worth doing.
- **Interleave A and B instead of before-then-after.** Make the derivative mode a runtime
  flag (`philDebug`), and have it flip itself every N frames, say 60, keeping separate running
  medians of the time spent in `glitchFreeParametric()`. Heat then affects both modes
  equally, within a second of each other, with no restart. Show the ratio in the Debug Log.
- **Check correctness automatically.** In a debug mode, compare each analytic direction with
  `getDirection()`'s estimate at the same sample, and `console.error` beyond a small angle.
  This would have caught the product-rule bug immediately, and it guards every future caller.

## Effort and certainty

| Item                                                              | Effort | Certainty                                       |
| ----------------------------------------------------------------- | ------ | ----------------------------------------------- |
| ~~Measure first: `cacheHealth` counts at the stuttering section~~ | Done   | 2027-01-01                                      |
| ~~The faster glitch check~~                                       | Done   | 2027-01-01                                      |
| Port the `path-shape.ts` part                                     | Small  | High                                            |
| Fourier derivatives, with the product-rule fix                    | Small  | High                                            |
| The smart cross fade                                              | Small  | High                                            |
| Self-check against `getDirection()`                               | Small  | High                                            |
| Interleaved A/B timing                                            | Small  | High                                            |
| Bound the cache, e.g. per frame, or by key                        | Small  | High                                            |
| 7ps: derivatives in `getFrameRules()`, or move it here            | Medium | Medium                                          |
| 7ps: remember the last frame's paths                              | Small  | Medium: not tried                               |
| **That derivatives shorten the pause when a step begins**         | —      | **High:** to about 1/4                          |
| **That derivatives alone fix the steady slowness in Scratch 63**  | —      | **Low:** at most 27% of the time spent on paths |

Other callers would benefit for free: the showcase's `offset-path.ts` builds a Fourier path with
`glitchFreeParametric()` too. Once this is ported, `save/` can be deleted.
