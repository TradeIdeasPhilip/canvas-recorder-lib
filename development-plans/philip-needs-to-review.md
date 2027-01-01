A short punch list of things Claude did that I haven't closely reviewed.

## Transcript Editor (2026-11-29)

- ✎ on a sound clip opens it: [transcript-editor.ts](../dev/transcript-editor.ts). Tested in headless Chrome with fake words, never on a real clip.
- Space plays, except while you're typing a word. Space in the word box plays only while the word is still all selected.
- Fixes live in IndexedDB, in the cached transcript (`editTranscript()`, [transcripts.ts](../dev/transcripts.ts)). They're not in the video's save, so Load and History can't undo them. Only the dialog's Revert can.
- A new pipeline version keeps the fixes (`editedBefore()`). Re-recording the file throws them away.
- New word timing `"edited"` ([transcript-align.ts](../dev/transcript-align.ts)): never flagged, always in the subtitles.
- 💾 Files replaced the sync controls on the top row: orange while waiting to save, red when something needs a click. 🔓 Allow local files stayed on the top row.
- Sync transcripts to file suggests `<video>-transcripts.json`. Put it in `properties/`. It's write-only: changes made in the file are overwritten, not read back.
- The Subtitles checkbox is on by default. The MP4 gets a standard WebVTT track. ffprobe sees the track, but ffmpeg 7.1 can't decode this kind. Not yet seen in a real player.
- Save dialog → **Save .vtt…** (next to Subtitles): the same cues as the MP4's track, as a file for YouTube Studio (Upload file → With timing). Same start and end as the video. Dialog stays open, so save the MP4 too. Not tried in a browser.
- Subtitles are pop-on now ([subtitles.ts](../dev/subtitles.ts)): blocks of up to 2 lines, appearing whole, centered. A line breaks at 42 characters, a 1 s pause or a sentence end; a block ends after 2 lines, a pause or a sentence end, and stays 1.5 s after its last word.
- Speech Whisper left out (the red `[bracketed]` words) isn't in the subtitles, unless you fix it or press ✓ OK.

## Small fixes batch (started 2026-11-29, one commit each)

Catching up on the small requests, then release 0.8.4. "7ps #n" is the number in 7-pointed-star's `development-plans/library-issues.md`.

- **Boldness 0 hung the tab** (7ps #38). Boldness is now clamped to `MIN_BOLDNESS` (0.01) in Text Format and Simple Text, like Font Width, with no warning. The ring loop in `blackCircle()` also stops on a stroke width of 0.
- **Fourier Line Width 0 drew a line anyway** (7ps #26). Now it draws none, so 0 turns the line off.
- **Step 0's dot never showed** (7ps #33). It's now a line 1e-4 units long, so its round caps draw the dot: one stroke, as before, rather than a separate filled circle. Star Circuit has its own copy of the old code and still needs the fix.
- **The wheel changed a focused number** (7ps #37). Now a focused number field gives up the focus when the wheel passes over it, and the panel scrolls. It applies on the whole page, not just the properties, so dialogs' number fields too.
- **Names:** the Paste buttons' tooltips used the component's own name, not the one in the tree (7ps #22). `philDebug.VisualEditor.selectedComponent` was null when the tree showed the root selected; now it's the root.
- **Text effect markers inside a Slide** (7ps #36). Multi Text now reports each child's transform to the editor (`registerTransform`), effects included, so a marker like Center sits where the effect draws. `TEXT_EFFECT`, `TextEffect`, `EffectLetter` and `isTextEffect` are exported from the main entry. Your "child that follows the text" idea is in [seamless-transitions.md](seamless-transitions.md#a-child-that-follows-the-text-the-user-2026-11-29).
- **Color picker:** Enter presses OK, unless a button has the focus. The String tab focuses its field with the text selected, so typing replaces the color.
- **✎ Edit Text:** spell check is on. With no formats, the dialog makes one called "default" as it opens, so the menus never start at "(empty)". Revert keeps it.
- **Repeated Fourier terms are one warning,** not one per term: the first six, a count of the rest, and where the first one is. The "Left out" list uses the same wording.
- **`philDebug.VisualEditor.refreshGUI(howMuch = "properties")`** (7ps #28): the Visual Editor's own `refreshGUI()`, for console commands. "properties" and "structure" save; "sound" doesn't, the same as for panels.
- **README, "Starting the editor":** saved state is matched by name from the root, so renaming or wrapping the root loses it (7ps #7). The `properties/` bullet now names the 💾 Files checkboxes, not the old Save As and Save Diffs buttons.
- **Multi Text's unused `showChild()` is gone,** with its stray `console.warn("yes!")`. Its TODO, drawing the text in its children's place so zIndex works, moved into `show()`.
- **sessionStorage per video** (7ps #21). The place, time, zoom, pan, quality and unload backup are now `name|video` keys, so a second video in the same tab opens at its own place. The pane sizes stay shared: they're the window's layout. Startup now removes only this video's keys, not all of sessionStorage. A 0.8.3 backup under the old plain name is still read once.
- **`PathShape.ellipse({ cx, cy, r })` or `({ cx, cy, rx, ry })`** (7ps #34), from 7ps's `makeEllipse()`. It starts at the bottom and goes clockwise on screen. Giving `r` and `rx` throws: it's for code, not user input. 7ps can drop its copy after upgrading.
- **Search in Insert New Child** (and Wrap Component, the same dialog): focused when it opens, matches names and descriptions, and ↑ ↓ Enter work from the box.
- **A text schedule's box takes the spare width** (saturday-afternoon "String Schedule Editor"). Setting the Value column to 100% alone squeezed "Go To" and "Time (ms)" onto two lines, so a container query keeps the headers on one line until the table is narrower than 30em. Only plain text schedules: not menus, the font picker or suggestion lists.
- **The math loads in plain Node** (7ps #24), and so does the main entry. `panAndZoom()`'s self-test no longer runs as `transforms.ts` loads: it's `checkPanAndZoom()` now, and the Visual Editor runs it at startup. The error font, Multi Text's base font and the Fourier "Star" source are made on first use. `npm run build` now ends with `scripts/check-node.mjs`, which imports `path-shape`, `fourier-shared` and the main entry in Node. A rule in CLAUDE.md's gotchas. 7ps can delete `scripts/node-dom.ts` after upgrading.
- **Showcase Freaky Dots works** (7ps #29). The slide now uses a copy of 7ps's `FreakyDots` component, registered in the showcase as "Freaky Dots". Two looks, side by side: the defaults (small white blobs), and Scratch 15's big purple dots with Center drifting. It comes after Rule 30. The copy's Rect default depends on the canvas size, as in 7ps, which the library's own components avoid.
- **Term Groups `8-`** means every term from 8 to the source's last (7ps #32). `parseTermGroups(text, termCount?)` takes the source's term count, which the Fourier component and its panel now pass. Without it, `8-` ends at 1023. 7ps's own components call `parseTermGroups()` without a count, so `8-` works there too, but their "Not in this source" checks will flag 1022 and 1023 for sources with fewer terms until they pass `source.terms.length`.
- **`Keyframe` is now `TimedKeyframe`**, in 33 files. `Keyframe` stays as a `@deprecated` alias until 1.0, so projects still compile and VS Code shows it struck through. The showcase outline's "Keyframe-based animation schedules" is prose, and stays.
- **Consistent constructors** (your #8 question). Every component takes `description` and `registryKey` in its options, the type `ComponentOptions` in showable.ts. The four base classes take `string | ComponentOptions`, so `super("Name")` still works.
  - **Fixed:** Text Span, Function Graph, Static Image and Handwriting Effect hard-coded their names, so Save Diffs wrote code for them that didn't compile (7ps #36's Text Span line).
  - **`registryKey`** is a plain `string` now, set in each constructor. A subclass can pass its own instead of redeclaring the field with a cast.
  - **The base class sets `registryKey` without declaring it.** Declaring it would make every subclass with its own key need `override` under `noImplicitOverride`, which all five projects use. That would have broken 7ps.
  - **Your old `if (false)` check in registry.ts** now passes for all 21 classes Save Diffs constructs, with no `@ts-expect-error`. The comment says to add new classes to it.
  - **Checked:** 7ps and affine-transforms compile against this build, through a scratch tsconfig that pointed them at it. Every registry entry still makes a component with its own key.
- **Changeable names** (saturday-afternoon "Changeable names"). The saved name never changes, and a visible name is optional.
  - **Properties:** `label`, settable on any schedule or scalar class.
  - **Menus:** `choiceLabels`.
  - **Kinds of components:** `label` on a registry entry, shown and searched in Insert and Wrap.
  - **First uses:** "Style Name" on the Text Format's Name and the Text Span's Style, and Rotation's menu shows → ↓ ← ↑. Labels aren't saved: serialization copies only description, type and value.
  - **Not done:** a component's own default name, like "Text". That's for "Smarter default names".
- `getReady()` now reaches a Video Clip inside a Padding, a Slide or any other container ([in-parallel.ts](../src/slide-components/in-parallel.ts)). Watch 7ps's Scratch 8 for red ✕ marks at the start of the third and fourth clips.
- Load dialog: **Revert** (stays open, disabled until you pick another entry) and **Done**. Escape = Done. Done keeps the chosen entry, and saves only if it's a different one. Keep and the two hidden buttons are gone.
- **Slide: Clip and Clip Rect** ([clipping.md](clipping.md)). Clip is "off" by default, so old saves draw the same. Clip Rect is in the parent's coordinates, so the Transform Template zooms what's inside the window and the window stays put. With Alpha below 1, the temporary canvas is only the window's size. The default Clip Rect is 6 × 4 at (1, 1), a fixed size that fits a 16 × 9 or a 9 × 16 screen. Showcase: "Slide: Clip", after the image slide.
- **Bug fix: a chapter's `.vtt` started with the last words of the chapter before** (Scratch 25's "See you tomorrow.", from the end of Scratch 24). That block's 1.5 s hold ran 0.6 s into Scratch 25, and `webVtt()` clamped it to 0:00. Now a saved range only uses the words that start inside it. The MP4's own subtitle track had the same bug, and the same fix.
- **Hyphenated words in the subtitles** (7ps #41). "AI" and "-generated" come out as "AI-generated": a word that starts with a hyphen and a letter joins the word before it, if that ends in a letter or digit. Not "-5", a lone "-", or after "degrees.". Only the subtitles: the Transcript Editor still shows Whisper's two words, so there's no need to join them by hand any more.

## Short-list batch (started 2026-12-04, one commit each)

Items 1–7 of the list from 2026-12-04. #42 was dropped: the user couldn't reproduce it.

- **Playhead button** above the timeline, after 📂 Load. "← Playhead" or "Playhead →" when it's off screen on that side, grayed "Playhead" when it's showing. A click centers it, keeping the zoom, or shows the chapter's end when it's near one. Hidden while 📖 Text is showing.
- **Hyphenated words in the transcripts** (7ps #41, second half). "six" and "-way" are one word, "six-way", everywhere: the Transcript Editor, the timeline, 📖 Text and the synced file. Joined as each transcript loads, so old transcripts get it too, without re-transcribing. The cache keeps the two halves until your next edit of that file. A word Whisper left out (red) is never joined.
- **Speech hidden inside a word** (7ps #40) is flagged orange, "doubtful": the letter model heard more words there than the word has, and at least 3 more letters. Tested on made-up words only ("Again" heard as "again you kin" is flagged; "something" as "some thing", "six-way" as "six way" and "the" as "the a" aren't). 7ps's synced transcripts file had no words to try it on. The threshold is `HIDDEN_SPEECH_LETTERS` in [transcript-align.ts](../dev/transcript-align.ts).
- 7ps says #39 was the `.vtt` bug fixed in 0.8.7, so there was nothing more to do.
- **Glitch-free warnings** ([glitch-free-parametric.md](glitch-free-parametric.md)). The bare `3` and `⚝` are one `console.warn` per path, saying what happened and how to change it: "fixed every glitch … but it took 3 levels of fixes" or "couldn't fix N segments … drew them as straight lines". `philDebug.glitchWarnings`: `"new high"` (the default) warns only when a path is worse than any before it, deeper first and then more given up; `"all"`; `"off"`. Tested in Node with the threshold lowered to 1, since no path I could make went 3 deep. Try Scratch 27 tall: you should see one or two warnings, not a stream.
- **Smarter default names** (saturday-afternoon.md). A component with no name of its own shows one made from what's inside, everywhere the editor shows names: the tree, the timeline, the Edit menu, dialogs' titles and the Name box's placeholder.
  - Text, Traditional Text, Multi Text and Text Span: the first words, up to 30 characters, at the first keyframe. Text Format: its Style Name. Image: the file's name. Video Clip: the file's name and its range, like "verification speech 0.2–1:10.2". Padding: its child's name.
  - Only when `description` is still the type's own name, so "Scratch 27" and other names given in code stay.
  - Only for showing. Chapters are still found again by the raw name, and the TypeScript diff and saves are unchanged.
  - The names follow an edit 300 ms after the last change, and only rebuild when a name changed. Tested in headless Chrome: a new Text showed "Type Here", then "Hello there, friends of the…" after its text changed.
  - Your own components can have one too: `madeName()` on any Showable. Star Circuit could use its source's name.
- **Name a saved backup** ([load-history.md](load-history.md#first-step-name-a-backup-before-10)). Load dialog → **🏷 Name…**, or double-click an entry. Enter or clicking away keeps the name, Escape cancels without closing the dialog, and an empty name makes it unnamed again. A named entry shows "🏷 name" in bold with its date, and the hint line shows the name too.
  - The newest 20 kept are the **unnamed** ones. A named entry stays until you delete it, and saving the same state again never drops it as a duplicate. One `trimHistory()` replaces the three `while (… > 20) shift()` loops.
  - The name goes straight into IndexedDB, like Delete, so Revert doesn't undo it. TypeScript defaults and files can't be named.
  - Not done: a cap on named entries, and asking before deleting a named one (it goes to the recycle bin anyway).
  - Tested in headless Chrome: named one, Escape cancelled, 25 more saves, reloaded: 20 unnamed plus the named one.
- **Path component, version 1** ([path-component.md](path-component.md)). Insert → Path. Path takes a name (Star, Circle, Heart, Wave, or any a project adds to `PathComponent.paths`), an SVG `d` string, CSS's `path('…')`, or a PathShape's JSON. Fit: "fit" into Dest Rect (the default) or "as typed". Color, Line Width, Corner Style, End Style. A mistake shows in Dest Rect and in a line above the properties. Showcase: "Path", after "Slide: Clip", with every format and one mistake.
- **Path component, version 1.1:** Colors "one" or "many". "many" strokes with `strokeColors()`: Color List (empty is the rainbow), Color Offset (1 is one trip through the list; move it a whole number for a seamless loop, which the panel says), Repeat Count. A Repeat Count of 0 or less acts as 1, since it would make endless sections.
- **Next and previous** (saturday-afternoon.md). At the end of each schedule's legend: **← → keyframe**, and on a number schedule that sets `wholeValueSteps`, **← → whole value**. The library's Fourier Step sets it; 7ps's Star Circuit needs `stepSchedule.wholeValueSteps = true`. Each button grays out when there's nowhere to go, updated every frame, and a jump stays inside the section, like Go To. Not on duration or 0–1 progress schedules.
  - Whole values: forward stops where a value arrives (the start of a hold), back where it leaves (the end). A linear Step lands on exactly 2000, not 1999.9997, so Step shows 1, not 0.99999. Between keyframes it's a bisection, so any easing that doesn't overshoot works.
  - For scripts: `nextKeyframeTime()`, `nextWholeValueTime()` and `wholeValueTimes()` from the main entry. `wholeValueTimes(star.stepSchedule.schedule).find((t) => t.value === 2)?.from` is 7ps's wished-for `getStartTime(2)`.
  - Tested in headless Chrome on the showcase's Fourier (Step 1–5 with holds): ▶ went 4000, 8500, 13000, 17500; ◀ went back to 13500.

## Waveforms (2026-12-08)

- **7ps's #44, slow waveforms.** Each audio buffer gets a min / max summary the first time it's drawn: blocks of 64 samples, of 64 of those, and so on up ([dev/waveform-summary.ts](../dev/waveform-summary.ts), kept in a `WeakMap`). A pixel column reads whole blocks from the biggest size that fits, and raw samples only at its two ends, so the picture is exactly what it was, pauses and all, at any zoom.
  - Node, 45 minutes at 48 kHz, 2000 columns: 1.1 ms a frame, down from 202 ms. Building the summary costs about 7 ms per minute of audio, once per clip, as each is first drawn. It's about 3% of the decoded audio's memory.
  - Headless Chrome, 118 clips of 23 s on a timeline: 0.75 ms for the whole redraw. Screenshots zoomed out and in look right, with the gaps between words.
  - Checked against reading every sample: 36,000 random ranges, no differences.
  - Not done: the paused player still redraws the timeline on every tick. Cheap now, so I left it.
- **Split dialogs' Keep samples** (2026-12-09). ■ □ became two square boxes in Noto Sans Symbols 2, a new import in style.css, since none of the fonts already loaded has a check mark (Roboto's symbol subset doesn't either). A kept piece is ✔ on the timeline's sound-clip green; a removed one is a red ✖ with a dashed red border, no fill. 2px apart, the border's width. Both dialogs, video and sound. ✖, not ✕, because the thin ✕ looked weak beside the heavy ✔.
- **Timeline's blank bottom strip** (2026-12-11, from 7ps). Twice as tall: 18 px, was 9. And clicks there now seek, even under a sound clip.
  - The cause: `#timelineCanvas` has `max-height: 168px`, from when every row was 28 px. Sound rows are 58, so two component rows and two sound rows (191 px) were squeezed to 168, while clicks were measured as if they weren't. Near the bottom, that's about 20 px off, which put the strip inside the last sound row. The clicks now go through `_layoutY()`, which follows the squeeze.
  - Tested in headless Chrome with 1, 2 and 3 sound rows: the last row selects its clip, and both the top and bottom of the strip seek.
  - Not changed: the squeeze itself. With three sound rows the timeline draws 249 px into 168, so everything, the strip included, is about a third shorter. Raising or removing the cap is a one-line change in [canvas-recorder.css](../dev/canvas-recorder.css) if you'd rather it grew.
  - **Decided 2026-12-11:** the squeeze stays. The user looked: "It's good the way it is."
- **A new Multi Text fits the canvas** (2026-12-11, from 7ps). Insert sets Position (width / 2, 0.25) and Width 7.5 / 16 of the canvas, like a Video Clip's Dest Rect. On 16 × 9 those are the defaults. Tested at 9 × 16 and 16 × 9 in the Simple Video Editor. Other components still assume 16 × 9: [smarter-initial-position.md](smarter-initial-position.md).
- **Insert's search prefers names** (2026-12-11). Typing "Multi Text" and Enter made a plain Text: its description says "MultiText", so it matched too, and it's first in the list. Now a choice whose name matches every word is picked over one that matches only in its description, and names match without their spaces too ("multitext"). Tested: "Multi Text" and "multitext" give Multi Text, "text" and "simple" give Text.
- **Multi Text's Rotation is shown as "Direction"** (2026-12-12). A `label`, like Style Name, so save files still say "Rotation" and old ones load as before. The Text Frame panel's tooltips and the showcase slide (now "Multi Text: Direction") say Direction too. In code it's still `rotationScalar`, and the saved values are still "none", "90° clockwise"…, shown as → ↓ ← ↑. Checked in headless Chrome: the editor shows Direction and no Rotation, and choosing ↓ writes `rotationScalar.value = "90° clockwise"` to the diff.

## 7ps's sound-script items (2026-12-12, one commit each)

- **#49, a clip a script adds shows on the timeline right away.** `refreshGUI("sound")` redraws the timeline now, as the Sound Clips section's own edits do. `"structure"` does too, and rebuilds the sound, which its doc already promised. Tested in headless Chrome: a script's clip, then `refreshGUI("sound")`, and the green block is there.
- **#50, one unreadable sound stops only the saves that include it.** `soundtrack.failures(fromMs, toMs)` counts only the clips that play in that range, and the video save passes its Save range. A clip with no Length counts from its start to the end, to be safe. Save Just Sound saves the whole video, so it still checks everything. Tested with `failures()` in headless Chrome: a broken clip at 5–6 s stops a save of 4–5.5 s but not 0–2 s or 6–7 s. The save itself wasn't run, since it needs the file picker.
- **#46, a save says so when it can't keep an easing.** One table of named easings now, `NAMED_EASINGS` in [interpolate.ts](../src/interpolate.ts), read by save, load, the easing menu and the TypeScript copy. Before, each had its own list.
  - **easeAndBack saves by name** now, and the menu offers it. A file that uses it opens in an older library as linear.
  - **`hold` is exported**, so a script needn't write `(t) => (t < 1 ? 0 : 1)`. Hand-written holds still save as "hold".
  - **Any other function** is still saved as "hold", as before, but the first save that meets it warns in the console: the schedule, the keyframe's time, and the names to use instead. Once per function, since a save happens on every edit. The editor's menu shows it as a grayed "custom", not "hold".
  - `canSaveEasing(fn)` is new, for scripts. `easeName()` didn't change, and still says "hold" for an unknown function, because 7ps's `easingProblem()` counts on that. 7ps could switch to `canSaveEasing()`, and to the library's `hold`.
  - Tested in Node (save and load for each kind, one warning across two saves) and in headless Chrome (the menu shows "custom", and easeAndBack chosen from the menu stays).
  - Not done: saving a custom easing as linear instead of hold. Linear is closer for most custom easings, like a zoom's exponential. Your call; it's one line in `serializeSchedules()`.

## Jump buttons (2026-12-13)

- **← → whole value stuck on a fractional time.** The playhead box shows seconds to 4 places, so a jump to 717.9487 ms landed on 717.9: Step 0.99993, not 1, and the next → found the same target and grayed out. 7ps's `scratch33()` makes times like that (84000 × n / 117). Now the playhead keeps the exact time behind the rounded text, until the text changes (`exactPlayhead` in [canvas-recorder.ts](../dev/canvas-recorder.ts)). Go To and ← → keyframe get it too.
- **Changing an easing left the whole-value times stale.** The menu doesn't rebuild the panel, and the cache key was `JSON.stringify()`, which leaves out functions. The cache now compares the keyframes themselves, easing included.
- Tested in headless Chrome, in the Simple Video Editor: a Fourier with Step at 84000 × n / 117. Before, → stopped after one jump. Now → lands on Step 1.00000 through 8.00000 and ← back to 0. Then Step 0 to 5 in one segment: switching to "ease" in the menu moves the next whole value from 2000 ms to 1475.84 ms.
- Still on purpose: a jump stays inside the chosen chapter or range, like Go To. A target past its end lands on the end, and the button then grays out.

## Kerning, a first attempt (2026-12-14)

- **The lab:** test-project's `kerning.html` (port 5176). Every setting is a slider, and everything recomputes as you drag. About 60 ms for all 6,400 pairs of 80 characters. Settings and nudges are saved in this browser.
- **The video:** `kerning-video.html`, about 100 s of slides: flicker, what the rules see, trouble pairs, the biggest changes, boldness, math, a paragraph. It reads the lab's settings when it loads.
- **The algorithm:** [auto-kern.ts](../test-project/src/kerning/auto-kern.ts). Its comment lists the rules. [kerning.md](from-previous-project/kerning.md) says how it differs from the plan, and what the first look found (q's tail collides with descenders today).
- Checked in headless Chrome: screenshots of the lab, the inspector for To, AV, LY and ky, and each slide. Nudging, the override list, and clicking a pair in the text work. Copy as TypeScript wasn't tried, since it needs the clipboard.

## The properties keep their place (2026-12-31)

- **Selecting another component no longer scrolls the properties to the top.** [panel-position.ts](../dev/panel-position.ts). If you were in a field, the same property's field gets the focus, at the same height on the screen: in a schedule, the row closest in time and the same column. A textarea keeps its height. Otherwise the property nearest the top of the window stays put. No match: the top, as before.
- **"The same" is by saved name.** Panels go by their legend, ignoring numbers, so "At the playhead: 1.25 s" matches at any time.
- **A click takes the focus away before the rebuild,** so it remembers the field from just before a click outside the properties. A click on a button inside them leaves the focus alone, and only keeps the scroll position. It never takes the focus from a text field elsewhere.
- **Cmd+Z:** with the focus back in a text field, it undoes typing there rather than opening Load, as it always has in a text field.
- **Sound clips:** a clip you pick on the timeline, add, split or move still scrolls to its card, and that wins. A clip that's merely still highlighted no longer pulls the panel to it on every rebuild.
- Tested in headless Chrome on the showcase's Path slide: 17 checks. Not tried with 7ps's own panels.
