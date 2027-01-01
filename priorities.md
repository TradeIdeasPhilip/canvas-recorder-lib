# Priorities

The whole list. The recommended order is at the end. Each plan is in [development-plans/](development-plans/).

**Last updated 2027-01-01.**

**Done:** item 30, the bug that lost work, shipped in 0.7.4. `samplesToFourier()` leaving out the center shipped in 0.8.0.

**Next (the user, 2026-12-02): finish the straightforward items under "Look at soon" and "Waiting in 7-pointed-star", then design placing things in time.**
The user hit the same wall again while cutting a clip in 7-pointed-star: ✂ Split stays disabled until the clip is wrapped in an In Series.
"Clearly this makes no sense for a real user and barely makes sense for me." It's "this big gaping hole in the _design_ of our GUI," and "absolutely not ready for 'version 1' or a 'real' user."
The hard part is deciding how it should look, so the first step is the design, not code. See [placing-in-time.md](development-plans/placing-in-time.md), item 5 under "For 1.0" below.

**After that: rename `InParallelComponent` → `ComponentBase`.** _Raised 2026-11-12: get the breaking changes out of the way._ Details in [release-1.0.md](development-plans/release-1.0.md), item 4. It touches affine-transforms and the showcase.

**Look at soon** (the user, 2026-11-15). Each is small:

- ~~**Red ✕ marks in 7-pointed-star's video №8.**~~ Fixed 2026-11-30, if the cause was the one expected: containers and Padding now pass `getReady()` on. Check in 7ps. [get-ready-everywhere.md](development-plans/get-ready-everywhere.md).
- ~~**Smarter default names:** a component with no name makes one, such as a text's first few words, so a scene doesn't have four things called "Video Clip". Reasonably soon. About half a day. [saturday-afternoon.md](development-plans/saturday-afternoon.md#smarter-default-names).~~ Done 2026-12-04.
- ~~**A first Path component, version 1:** stroke one path, typed or pasted in the usual formats, or picked by name, fitted into a rectangle, with color, width, corner style and end style. A small task, sooner rather than later. About half a day. [path-component.md](development-plans/path-component.md).~~ Done 2026-12-04.
- ~~**Show the playhead on the timeline:** after zooming and panning, one click brings the playhead back into view. Today that takes play, then pause. A button above the timeline, probably centering it and showing which side it's on. Raised 2026-12-02. About an hour. [saturday-afternoon.md](development-plans/saturday-afternoon.md#show-the-playhead-on-the-timeline).~~ Done 2026-12-04.
- ~~**Path component, version 1.1:** our first attempt at the `strokeColors()` effect in a component. A small task, right after version 1. About half a day. [path-component.md](development-plans/path-component.md#version-11).~~ Done 2026-12-04.

**For the next round of fixes** (the user, 2026-12-05):

- **Transcripts go wrong around 30 seconds in.** Reasonably high priority (the user, 2026-12-31). Whole sentences come out twice. The cause is known, and there are two fixes. First, a small one: cut the recording into pieces that fit Whisper's window. Then a button to do a selected part again, which also tells the model where the sentences begin and end. Both ideas worked on the test case, Scratch 62. [transcript-seams.md](development-plans/transcript-seams.md). The first fix should cover most of the pain (the user).

- **Better breaks in the subtitles.** Low priority (the user, 2026-12-31). A block can end with the first two words of the next thought, and a line can hold a single word. [saturday-afternoon.md](development-plans/saturday-afternoon.md#better-breaks-in-the-subtitles).

- **Two kinds of "Record" in the bottom-left quadrant.** 🎙 Record mode (`#recordModeBtn`, the voice recorder's button and panel) sits just above Record and Save Video, Stop Recording and Record Just Sound (`#startRecording`, `#cancelRecording`, `#recordJustSound` in [dev/player-body.ts](dev/player-body.ts)), which save the video and have nothing to do with it. Rename one group or the other. The new names aren't decided yet. Small once they are.

- **New components land off screen in 9 × 16.** Multi Text fixed 2026-12-11 (the quick option); the general fix is still open. A new Multi Text was half off the screen and nearly as wide as it, because its defaults assume 16 × 9. Raised 2026-12-11 from 7ps. [smarter-initial-position.md](development-plans/smarter-initial-position.md#a-real-case-multi-text-in-9--16-2026-12-11) has the cause and options.

**The next fun project** (the user, 2027-01-01): **faster Fourier animations.** Priority raised: "I'm running into it more now." Not urgent. 7ps's Scratch 63 is the test case, at an estimated 15 frames a second near the end, just from building the paths. Two parts, both understood: a faster glitch check, which is a few lines and cuts building the paths to about a third, and exact derivatives for the Fourier functions, which shorten the pause when a step begins to about a quarter. [analytic-derivatives.md](development-plans/analytic-derivatives.md).

**Waiting in 7-pointed-star** (its `development-plans/library-issues.md` and `todo.md`, "Waiting on the library", checked 2026-12-02). The numbers are that file's:

- ~~**7ps's #49, #50 and #46:** a script's clip on the timeline right away, one unreadable sound stopping every save, and a save quietly turning an unknown easing into hold.~~ Done 2026-12-12. Next from that list: #48, a typed way for a script to provide a sound, and #45, a promise for when the editor is ready.
- ~~**#44, the timeline reads every audio sample on every frame:** 96% of the CPU at the top level of the Shorts video, about 8 frames a second.~~ Fixed 2026-12-08: a min / max summary per audio buffer ([dev/waveform-summary.ts](dev/waveform-summary.ts)), still exact. Not done: redrawing the timeline only when something changed.
- **Transcripts, from the first real use** (2026-11-30). Each is small:
  - ~~#41: a word that starts with a hyphen joins the one before it, so "AI -generated" becomes "AI-generated".~~ Done 2026-12-02, in the subtitles, and 2026-12-04 in the transcripts themselves, so the Transcript Editor shows "six-way" too.
  - ~~#39: two half sentences joined in the subtitles, like "Just one big pile." followed by "Again Check out…".~~ It was the `.vtt` bug fixed in 0.8.7 (92aedf6), says 7ps.
  - ~~#40: flag a word whose `heard` has more words than its `text`, like speech hidden inside a long "Again".~~ Done 2026-12-04.
- ~~**Name a saved backup,** already under "For 1.0" below. 7ps's console transactions wait on it. About half a day ([load-history.md](development-plans/load-history.md#first-step-name-a-backup-before-10)).~~ Done 2026-12-04.
- ~~**Next and previous buttons on each schedule,** under "Features" below.~~ Done 2026-12-04.
- **Bigger API items:** #8 Fourier into any rectangle, #13 the multi-color Fourier's two copied functions, #20 a menu for a project with several videos. #35, `dump()` for quick scripts, isn't ready to move here yet. #43, easing with parameters, is under "When there's room" below.

**For 1.0** ([release-1.0.md](development-plans/release-1.0.md)). The breaking changes are all small. Item 5 is the large one.

1. Remove the old builders. Convert the 20 showcase slides that use `MakeShowableInParallel`.
2. Remove `formatVersion` from the save file.
3. Say what's public. One README sentence, plus moving what projects need (like `makeTranscript()`) out of `dev/`.
4. Changes that have been waiting:
   - Rename `InParallelComponent` → `ComponentBase`, first (above).
   - Moving the video size into the save file, which the Simple Video Editor's projects need. It breaks old saves only if we skip copying the remembered size over the first time an old save loads, so it can come either before or after 1.0.
   - (The `samplesFromParametric()` fix shipped as a patch on 2026-11-09: a bug fix isn't breaking.)
   - Not breaking, but wanted before 1.0, so a stranger doesn't see the oddities:
     - ~~"Style Name" for a Text Format's name and a Text Span's style, saved under the old names.~~ Done 2026-11-29, with labels apart from saved names (saturday-afternoon.md, "Changeable names").
     - ~~Rename a saved backup in the Load dialog, and never auto-delete a named one. About half a day ([load-history.md](development-plans/load-history.md#first-step-name-a-backup-before-10)).~~ Done 2026-12-04.
     - A graphical transform editor for the Slide: drag to move, scale, rotate and skew, one step at a time, with a Matrix collapse only on request. The first version is about a week ([transform-editor.md](development-plans/transform-editor.md)). Not breaking, if each step is its own component. First, document how a component reports its transform to the editor (the user, 2026-11-15).
5. **Place things in time without wrapper components.** Not breaking, and not small. **An absolute requirement for 1.0 (the user, 2026-11-15):** drop a video clip, or a text, anywhere in its scene, with no Padding or In Series to set up first. Cut a clip wherever it is. **Raised 2026-12-02:** next, after the straightforward items. It needs a discussion and a plan before any code. About 3–5 days after that. [placing-in-time.md](development-plans/placing-in-time.md).
   Three more plans are about time on the timeline, and should be designed with it: [timeline-durations.md](development-plans/timeline-durations.md), [stretch-vs-extend.md](development-plans/stretch-vs-extend.md) and [seamless-transitions.md](development-plans/seamless-transitions.md).

**Groundwork for saving.** Projects and the two-window sync both rework the same saving code. Doing this part once, with tests, guards against losing work:

- Read and write the history in one transaction.
- Reuse one IndexedDB connection instead of opening a new one each time.
- Synced files re-read their saved record before each write.
- ~~Give the `sessionStorage` keys each video's own name.~~ Done 2026-11-29.
- Automated tests of save files. [automated-tests.md](development-plans/automated-tests.md) says to start there.

**Features:**

- **Clipping in the Slide component:** built 2026-12-02, in 0.8.7: Clip and Clip Rect, a rectangle. General clipping and masking later. Reasonably high priority, raised 2026-11-14, for zooming into a spot on a star circuit in 7-pointed-star without taking over the screen. [clipping.md](development-plans/clipping.md).
- **Simple Video Editor projects:** New, Open, Save As, the file name always showing, and a separate history and size for each video. Raised 2026-11-09, as that editor's first priority ([simple-video-editor.md](development-plans/simple-video-editor.md)).
- **One slide per window** ([multi-window-sync.md](development-plans/multi-window-sync.md)). Raised 2026-11-08.
  **Also several property panels at once** (2026-12-03): two or three components' properties open side by side, in separate windows the OS lays out, each scrolled to its own value. A change from anywhere updates the others without a rebuild. From 7ps's Scratch 27, jumping between controls. Not a high priority, but big, to be done right, and wanted. [multi-window-sync.md](development-plans/multi-window-sync.md#several-panels-one-value-each-2026-12-03).
- **Putting the GUI back after a Vite reload**, including fixing the bug where the restore runs before the saved tree loads.
- **Stretch vs extend:** when a component's length changes, do its keyframes move with it? And milliseconds or % for each schedule. Brainstorming, raised 2026-11-15. The user: "a huge issue". [stretch-vs-extend.md](development-plans/stretch-vs-extend.md).
- **Seamless transitions:** animate from one thing to another, like the pieces that slide from row to row in the Peano arithmetic video. Brainstorming, raised 2026-11-15, with a review of that video's code. The Peano video and a successor are the testbed. Not right away. [seamless-transitions.md](development-plans/seamless-transitions.md).
- **Multi Text morph:** replace one piece of a Multi Text with another, with the layout making room (a piece at Font Width 0 is a hole) and a traveler moving between the holes. Not urgent, not before 1.0, but don't lose it. It's for rewriting one line in place. The Peano video turned out not to need it (seamless-transitions.md). [multi-text-morph.md](development-plans/multi-text-morph.md). About 3–5 days, starting with a 2–3 hour prototype.
- **A TeX component:** paste TeX, get typeset math drawn as filled paths. After 1.0, self-contained. Worth having for still equations alone, even with no morphing (the user, 2026-11-15). A real use case: the matrices in the unfinished SoME5 video, which took about 525 lines by hand. That case has live numbers, and may be better served by a small formula layout of our own. [tex-component.md](development-plans/tex-component.md). About 3–5 days, starting with a spike.
- **A simple SVG Path component, with an editor:** after the first Path component above. Show one path from an Inkscape file (a picker for finding it, saved into the project), then small in-place edits: drag the curve, drag a node, add and delete a node. Not a replacement for Inkscape. Priority not given yet. [svg-path-component.md](development-plans/svg-path-component.md). About 3–4 days to show a path from a file, and 3–5 more for the editor. The path parser is the risk: it doesn't read arcs yet.

- ~~**Next and previous buttons on each schedule:** by keyframe, and for numbers like Step, by whole value, side by side at the top of the schedule. Recorded 2026-12-01, from 7-pointed-star. Priority not given yet. [saturday-afternoon.md](development-plans/saturday-afternoon.md#next-and-previous).~~ Done 2026-12-04.

- **Captions for YouTube:** done, as a `.vtt` with standard pop-on captions (2026-11-30). Still wanted: code in a monospace font, which needs a `.ytt`. No rush: good to perfect (the user, 2026-11-30). [closed-captions.md](development-plans/from-previous-project/closed-captions.md#the-key-finding-youtubes-own-format-does-word-by-word).

**When there's room for something short and worthwhile:** re-examine easing functions with parameters. At least three new ones are wanted: exponential, quadratic Bézier and cubic Bézier. It needs a brainstorm and maybe a prototype. Raised 2026-11-15. There's now a proposal to react to: [easing-functions.md](development-plans/easing-functions.md). About 2–3 days.
**A small bump (the user, 2026-12-02):** 7-pointed-star's daily Shorts, which are mostly for testing the library, now have a real use and a test case. Its Scratch 27 zooms out by 2 in each pause while the line width doubles to match, and with straight-line interpolation the line looks about 12% too wide halfway through. An exponential easing fixes that exactly. It's item #43 there. The first pick when there's room.

**Glitch-free parametric paths** ([glitch-free-parametric.md](development-plans/glitch-free-parametric.md)), raised 2026-12-03, neither one urgent:

- ~~**Fewer warnings:** zooming in on a Fourier floods the console. A `philDebug` setting, reporting by default only a new worst case, with a message that says how to see more or less. An hour or two.~~ Done 2026-12-04.
- **A closer look, someday:** 7ps's Scratch 27 tall, zoomed far in, is the test case. A few glitches may have shown through. The segment count is capped at frequency 110, which may be the cause.

**A video about the library:** "canvas-recorder-lib in 100 seconds". A first script exists, and the user wants to do it right. No date. [video-100-seconds.md](development-plans/video-100-seconds.md).

**What's keeping the Simple Video Editor from being a real product**, besides projects:

- Hide the programmer-only controls.
- A help page.
- A shorter Insert list.
- Long screen recordings: a file too big to read for its sound, and memory over a long session. Neither has been tried on a long recording yet.
- My guesses at what people coming from other editors expect:
  - cut out a range in one step, instead of two splits and a delete
  - Space to play (today it's Option-Space)
  - Cmd+Z undoes the last edit (today it opens the Load history)
  - saying up front that it needs desktop Chrome

**Recommended order** (the faster Fourier animations, above, fit in anywhere):

1. The small ones under "Look at soon" and "Waiting in 7-pointed-star". None is breaking.
2. Placing things in time: agree on the design, then build it. It's the one large piece before 1.0, and the biggest hole in the GUI (raised 2026-12-02).
3. The `ComponentBase` rename, then the other breaking changes for 1.0. A few small sessions.
4. Release 1.0.0. After it, nothing in the rest is breaking.
5. The saving groundwork with its tests, then projects, then the two-window sync.
