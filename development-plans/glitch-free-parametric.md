# Glitch-Free Parametric Paths

`PathShape.glitchFreeParametric()` in [path-shape.ts](../src/glib/path-shape.ts), which draws every Fourier animation.

**Status (2026-12-04):** The warnings are built (below). The closer look isn't. Not a high priority.
The user: "I think about improving it from time to time, but it works pretty well and may be good enough."

How it works, and where the glitches come from: [review-2026-11.md](review-2026-11.md#glitch-free-parametric-paths). A related idea: [analytic-derivatives.md](analytic-derivatives.md).

## Too many warnings

**Built 2026-12-04,** as sketched below, with one change: a "level" is how deep the fixes went, then how many segments it gave up on.
The old `3` was a fix three levels deep that worked, and `⚝` was a fourth level, which means giving up. Both are warnings now, ranked that way.
`philDebug.glitchWarnings` is `"new high"` (the default), `"all"` or `"off"`. See `GlitchWarnings` in [path-shape.ts](../src/glib/path-shape.ts).

The user, 2026-12-03, on 7-pointed-star's Scratch 27 tall: zooming way in on the smallest terms "is causing a lot of warnings from the glitch free parametric code."

"We should have a good way to limit those. I don't want to remove them completely. Maybe we have different modes configurable in philDebug.
By default we report each time warning gets to a higher level than we've reported before. And that warning includes instructions for showing more or less."

**What it prints today** (read 2026-12-03, `#glitchFreeParametric()`):

- `console.log(3)` each time a fix goes a third level deep.
- `console.log("⚝")` each time it reaches the fourth level and gives up. At the top level, giving up draws that one segment as a straight line.
- Neither says what printed it or what it means. A Fourier animation builds new paths every frame, so they repeat every frame.

**A sketch** (speculation):

- `philDebug.glitchWarnings`: `"off"`, `"new high"` (the default) or `"all"`. `philDebug` works in Node too ([utility.ts](../src/utility.ts)).
- **What's a "level"?** The depth has only two values worth reporting today, 3 and giving up.
  A better measure might be how many segments one path gave up on, since each one is drawn as a straight line, the part you might see. To decide when it's built.
- **The message says what happened and how to change it,** like:
  "glitchFreeParametric() gave up on 3 segments in one path and drew them as straight lines, the most so far. More segments may help. `philDebug.glitchWarnings = "all"` shows every one, `"off"` none."
- `console.warn`, not `console.log`, so the console can filter it.

About an hour or two.

## A test case: Scratch 27 tall

7-pointed-star's Shorts, Scratch 27 tall (`src/scratch-27.ts` there): a Star Circuit inside a Slide, zoomed far in on the smallest terms, with the line width scaled down to match.
The user: "I'm not 100% sure, but I think a few glitches might have shown through. It might also be the case that I should have allowed more segments."
A good place to start, if and when this gets a closer look.

**Why zooming in might hurt** (speculation, from reading the code):

- **The segment count is capped.** Both the library's `getAnimationRules()` ([fourier-shared.ts](../src/peano-fourier/fourier-shared.ts)) and 7ps's copy in `colored-fourier.ts`, which Star Circuit uses, ask for `8 × min(highest frequency, 110) + 7` segments.
  Past frequency 110, a term gets fewer than 8 segments per cycle, and the smallest terms are the highest frequencies, the ones being zoomed in on.
- **The count doesn't know about the zoom.** The Slide magnifies the path after it's built, so at 𝓐× every error in the curve is 𝓐× bigger on screen.
- **The glitch check is a ratio** (a segment more than 2× longer than the straight line between its ends), so it catches the same glitches at any zoom. A curve that's only slightly wrong passes, and the zoom magnifies it.
- **Giving up draws a straight line,** which a big zoom shows as a corner.

**Update 2027-01-01:** 7ps raised its cap from 110 to 344 for Scratch 62, which helped there and made Scratch 63 slow for nothing. It will probably go back down until it's smarter. See [analytic-derivatives.md](analytic-derivatives.md#scratch-63), which also has the faster glitch check, built the same day. It finds exactly the same glitches.

**Possible fixes** (speculation): raise the cap, or let the caller pass a count. Cubic Béziers from the same samples ([review-2026-11.md](review-2026-11.md#glitch-free-parametric-paths)). Analytic derivatives ([analytic-derivatives.md](analytic-derivatives.md)).
