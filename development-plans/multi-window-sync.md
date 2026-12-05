# Multi-Window Sync

_Idea and assessment, 10/8/2026. Raised in priority 11/8/2026: see "One slide per window". Lab, agent and script use cases added 11/10/2026: see "A lab window". A real example added 11/11/2026: see "An example: Scratch 5". Several property panels at once added 2026-12-03: see "Several panels, one value each"._

Several windows open on the same video stay in sync with each other's changes, the way
canvas-recorder's [sound-explorer.html](https://github.com/TradeIdeasPhilip/canvas-recorder/blob/master/sound-explorer.html) already does.

## Use cases

- **Two editors, one video.** Edit one scene in one window and another scene in a second
  window, while a third plays a loop through both. The same thing as two views of one image
  in Paint Shop Pro, or one file open in both halves of VS Code.
- **A display that doesn't fit the layout.** A prototype, a one-off, a rarely used panel:
  open another window instead of finding room in the existing HTML.
- **The accidental duplicate tab.** The same video open twice without realizing it. This
  has already happened once, and explained some mysterious behavior just before it. It was
  also the main reason Sound Explorer got this feature.
- **Copying between slides.** _Added 11/8/2026._ One tab on an old slide and one on a new
  slide, copying and comparing back and forth. This is now the case to design for. See the
  next section, and its example, Scratch 5.
- **A lab window.** _Added 11/10/2026, with the next two._ The canvas and basic playback
  controls, and none of the editor's other features. The rest of the screen is for trying
  something new, starting with the editing API in [ai-in-the-editor.md](ai-in-the-editor.md):
  instructions for each feature, and a simple GUI to try it.
- **An agent window.** The lab, grown up. The test controls become a conversation: a
  different GUI on the same video, next to the regular editor. The line between testing a
  feature and using it is just which panel is showing.
- **A script workbench.** Custom code that's too specific for a Visual Editor tool, and a little
  too long for the console. For example, coordinating the schedules of 4 controls, which has to
  be redone after any small change. Each script is kept as a file, to copy from next time, and
  runs only when asked, never automatically.
- **Several property panels at once.** _Added 2026-12-03._ Two or three components' properties
  open side by side, each scrolled to the one value being edited. See "Several panels, one
  value each".

## Several panels, one value each (2026-12-03)

_Not a high priority (the user): "it's big and it has to be done right, but I definitely want to
get back to it."_

### The case, in the user's words

7-pointed-star's Shorts, Scratch 27: a Star Circuit inside a Slide, zoomed far in. The user
fills in values on two or three components, and runs `philDebug.scratch27()`, a quick script
that rewrites two schedules from a third.

- "Currently in 7ps I'm jumping around a lot between two or three controls."
- "Now I have to keep switching which component is visible in the bottom right quadrant, and
  each time I have to scroll back down to the specific property I care about and I often have
  to resize a textarea element, too. I should be able to move back and forth with a single
  click."
- "I am not making a lot of structural changes, just filling in values. I'm also using a quick
  and dirty script to help me, another source of change."
- "Somehow I want the GUI to allow me to edit multiple things at once." Like Word's or Excel's
  split window, where each half has its own scroll bar. More exactly, "multiple windows or
  panels all containing various instances of what's currently in the bottom right quadrant."
- "I like the idea of multiple windows talking to each other because then I can use existing
  features to lay the windows out, rather than recreating a window manager inside the app."
- "Ideally I could make changes in one without affecting another at all."
- It's the same problem as the GUI jumping whenever something other than the user changes the
  data: a script, another window, a Vite reload.

### What the code does today

Read on 2026-12-03.

- The bottom right shows one component's properties, the selected one's. Selecting another
  rebuilds it from scratch (`updateScheduleEditor()` in [canvas-recorder.ts](../dev/canvas-recorder.ts)).
  The rebuild makes new fields, so a resized `<textarea>` comes back at its usual size.
- A script's change reaches the screen the same way. 7ps's `saveOutsideChanges()` calls
  `philDebug.VisualEditor.refreshGUI("properties")`, which rebuilds the whole panel.

### What this adds to the plan (speculation)

- **A new kind of window:** not a whole editor on another slide, but the property panel of one
  component, pinned there. It doesn't follow the selection. Several can be open, each with its
  own scroll position and its own `<textarea>` sizes. The browser and the OS lay them out.
- **"Without affecting another at all"** means that a change from anywhere (another window, a
  script, the canvas) updates the values the other panels show, in place. No rebuild, no
  scrolling, no lost focus.
  That's item 8 in the Assessment below, "Applying a remote state without rebuilding
  everything". This case needs it for the common, easy kind of change: values, not structure.
- **It shares the plumbing** with "One slide per window": one tree, shared through the same
  channel, and each window keeps its own GUI state.
- **A cheaper step in one window,** if that ever helps: remember each component's scroll
  position and `<textarea>` sizes, so switching back lands where you were, and a refresh from a
  script updates values without a rebuild. It wouldn't give side by side, which is what the
  user asked for.

## One slide per window (11/8/2026)

_The first priority. The item numbers refer to the Assessment table below._

### The case

`7-pointed-star-shorts` is one video with a slide per YouTube short. "Scratch 1" was
yesterday's short and "Scratch 2" is today's. Both are TypeScript slides at the top of the tree,
and each holds its own replaceable components. A new short starts as pieces copied from old ones.

- **Copying works between tabs already.** Copying a whole component or a whole schedule goes
  through the system clipboard.
- **What's missing is two tabs at once.** One tab would show the old slide, the other the new
  one. The editor shows one root at a time, so mixing and matching in one tab means switching
  back and forth, and losing your place.
- **Two tabs on one video aren't safe today.**
  - Each tab autosaves its whole tree, so each save undoes the other tab's changes in the newest
    entry. They're still in Load.
  - The synced files report "⚠ changed on disk".
  - A read-only tab would avoid both, but it's a hack.
- **Two different videos in two tabs already work.** Each has its own history.

### An example: Scratch 5 (11/11/2026)

[Scratch 5](https://github.com/TradeIdeasPhilip/7-pointed-star/blob/7c1587788cea48d1fb5e335f389939c1da5071c2/properties/7-pointed-star-shorts.json#L1514)
was built from pieces of three slides at once.

<img src="8%20Fourier.png" width="250" alt="Scratch 4:  eight Fourier animations">
<img src="4%20fourier%20and%204%20reference.png" width="250" alt="Scratch 5:  four Star Circuits, eight circles">
<img src="alpha%2033.png" width="250" alt="The slide with the 33% fill">

Left to right: Scratch 4, Scratch 5, and the slide the fill came from.

- **The layout came from Scratch 4.** Scratch 4 has eight Fourier animations, in two staggered columns.
- **Scratch 5 has four components, not eight.** Each Star Circuit draws two circles: its Fourier
  animation (Fourier Rect) and a finished star to compare it with (Reference Rect). So there are
  still eight circles, in the same eight places.
- **The fill came from a third slide.** Each circuit kept its own color (red, white, blue), and
  took only the alpha, 33%, from the slide on the right.

What it shows:

- **It's a merge, not a copy.** No old component became one new component. Eight rectangles went
  into four components, two each, and part of a color came from somewhere else.
- **Copy and paste was the easy way.** A script, or a prompt describing the changes, was tempting,
  but copying each value by hand was less work.
- **The GUI did the job. The back and forth was the cost.** With one root per window, every value
  meant switching chapters and finding the place again, across three slides. Two or three windows
  side by side, each on its own slide, would have removed that.

### What makes this case easy

- **The two roots are disjoint.** Neither is inside the other. So a change in one window almost
  never touches anything the other window's editors show.
- **What can cross over is small and known:**
  - **Time.** Making Scratch 1 shorter moves Scratch 2's start.
    - The editors measure time from the root's start.
    - So does the play position, now that "local" is checked by default.
    - So if the playhead keeps its place _in the root_, nothing visible moves.
  - **The picture.** Slides that overlap in time draw on each other. A redraw covers that.
  - **Sound.** A sound can run past the end of its slide. You hear it, but it isn't on the
    timeline. `soundtrack.request()` covers that.
- **One person is editing.** Both windows are rarely edited in the same few seconds.

### What this changes

**Item 9 mostly goes away.** Keeping the GUI steady is hard only when the editors have to be
rebuilt. In this case they don't:

- **The test:** serialize this window's root before and after the apply. If the two are the
  same, nothing the editors show has changed, so leave them alone. The selection, ✎,
  Durations, scroll, focus and half-typed text all stay as they are, and no snapshot is needed.
- **What to refresh:** only what depends on the whole tree. That's the chapter list and root
  start (`refreshChapters()`), the play limits, the timeline, the sound, and the canvas.
- **Otherwise:** fall back to what Load does now. Apply the whole tree and rebuild both
  editors, with the selection back on the root. That's the "redraw from scratch" fallback. It's
  correct, just not smooth.
- **A window whose root is the whole video always takes the fallback.** That's fine for a
  window that's just playing.
- **One catch: editors can see a little above their root.** A Multi Text's format menu lists
  the formats of every Multi Text it's inside (`formatNamesInScope()`,
  `src/slide-components/multi-text.ts`). So the full test is that my root's subtree is
  unchanged, and so is its ancestors' own data apart from their children and durations.

**Item 8 shrinks to "skip what's identical."**

- **Identity already survives, mostly.** TypeScript components keep their identity through an
  apply: `applyFixedComponents()` (`src/snapshot.ts`) matches them by description and refills
  them.
- **What breaks it is refilling everything.** Every schedule gets new keyframe objects, and every
  replaceable list is rebuilt, even when nothing in it changed.
- **The fix:** compare each node's serialized form with the incoming one, and skip the node when
  they match. Then the other window's slide is left untouched, object for object. That's one
  small function next to `applyFixedComponents()`, not the full diff-apply described under item 8.
- **A list that differs is still rebuilt as a whole.** That's fine here, because the list is in
  the other slide.
  - It's a problem only when my root is itself a replaceable component, in a list that the other
    window changed. For example, the other window inserts a slide next to it.
  - Matching unchanged siblings by content, instead of by position, would fix that. Leave it
    until it comes up.

**The playhead keeps its place in the root.** This is `keepingScene()` (`dev/canvas-recorder.ts`)
on a bigger scale.

- **What that function does:** it anchors the playhead to the child of an In Series that holds
  it, runs the edit, then finds the same child again by identity, so the preview keeps showing
  the same picture.
- **Here:** the anchor is the root itself, and a TypeScript slide keeps its identity. So it's
  one subtraction: save `playheadInRootMs()` before the apply, and call `seekInRoot()` after. If
  the window was playing, restart the audio at the new position.
- **Not `setRootStartMs()`.** It keeps the playhead's place _in the video_. That's right when you
  pick another root with Keep play limits, and wrong here.

**Conflicts can merge themselves.** The original plan stashes this window's unsaved state and
points to Load. With disjoint roots there's nothing to resolve, so a three-way merge on the
serialized tree, node by node, gets it right.

- **The three trees:**
  - base: the tree this window last saved or received (`_baselineTreeJson`)
  - mine: the live tree
  - theirs: the incoming tree
- **Where only one side changed a node,** take that side.
  - Each of these counts as one value: a replaceable list, the schedules, the scalars, the sound
    clips.
  - Recurse into TypeScript children, matched with `counterparts()`.
- **Where both sides changed the same value,** it's a real conflict. Fall back to the original
  plan: stash, and point to Load.
- **The message carries the sender's base, too,** and the receiver merges against that, not
  against its own base.
  - Otherwise two saves that cross in flight each look like "only they changed", and each window
    drops its own change.
  - The tree is 15 KB here, so sending two costs nothing.

**Save when the window loses focus.**

- **The problem:** the autosave waits 5 s after the last change. So a window you just left
  usually still has unsaved changes.
- **The fix:** save immediately on `blur`, and on `visibilitychange` to hidden.
  - Switching to the other window is exactly when that window needs the change.
  - The message has the tree in it, so it can arrive before the IndexedDB write finishes.
- **The result:** real conflicts become rare enough that the stash-and-Load fallback is fine for
  them.

### Found while checking (11/8/2026)

- **Lost history entries.** `saveVideoStateToDb()` reads the whole history in one transaction and
  writes it back in another.
  - Two windows that save at once can both read the same list. The second write drops the
    first window's entry. With the merge, its changes survive in the next entry, but Load misses
    a step.
  - **Fix:** do the read, the append and the write in one `readwrite` transaction.
- **Vite reloads every tab at once.** Each tab writes its whole tree to its own unload backup. On
  startup, `initFromDB()` makes a newer backup the newest database entry, replacing the content
  that was there.
  - With two tabs, the second tab to start can roll back the first tab's changes. Two windows on
    one video risk this today.
  - **Fix:** merge the backup onto the newest entry, instead of replacing it. The backup
    carries its base, like a message does.
- **Still true:**
  - Item 5: `openScheduleDB()` opens a new connection on every call, and has no
    `onversionchange`.
  - Item 6: `SyncedFile` (`dev/synced-file.ts`) loads its record once and keeps `lastWrittenBody`
    in memory. That's what makes "⚠ changed on disk" appear with two tabs, so it belongs in the
    first stage now.
  - Stage 0's restore bug: the `sessionStorage` block still runs before `initFromDB()` finishes.

### Steps for this case

| #   | Step                                                                                                                                               | Effort       | Certainty   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ----------- |
| 1   | `BroadcastChannel` per video key. The message holds the sender's base and new tree. No echo: applying sets the baseline, and doesn't save or send. | Small        | High        |
| 2   | Save on `blur` and when hidden, as well as the 5 s debounce                                                                                        | Trivial      | High        |
| 3   | Read, append and write the history in one transaction                                                                                              | Small        | High        |
| 4   | Synced files: re-read the record before each sync (item 6)                                                                                         | Small        | High        |
| 5   | Three-way merge by node. A true conflict falls back to stash and Load (item 7).                                                                    | Small–Medium | High        |
| 6   | An apply that skips identical nodes, so unchanged components keep their objects                                                                    | Small        | High        |
| 7   | If my root is unchanged, refresh the chapters, limits, timeline, sound and canvas, and keep the editors. Otherwise, the Load-style rebuild.        | Small        | Medium–High |
| 8   | Keep the playhead's place in the root. Restart the audio if it was playing.                                                                        | Small        | High        |
| 9   | Hold an incoming change while a dialog is open or a voice recording is running. Apply it afterwards.                                               | Small        | High        |
| 10  | The unload backup merges, instead of replacing                                                                                                     | Small        | Medium      |
| 11  | A brief "updated from another window" note in the status area                                                                                      | Trivial      | High        |

- **Size:** maybe 300–400 lines in all, in `dev/canvas-recorder.ts` and `src/snapshot.ts`.
- **Testing:** it can be tested headless. Playwright pages in one browser context share
  `BroadcastChannel` and IndexedDB, so two pages behave like two tabs.
- **Not needed:** the "another window is editing" light from the original plan. Saving on blur
  makes it mostly redundant.

### Difficulty and uncertainty, revised

- **Before:** the general two-editors case was Medium. Item 9 made its certainty Medium:
  there was no known way to keep the GUI steady when the other window might have changed anything.
- **Now:** the disjoint-roots case is Small–Medium, with High certainty.
  - It avoids item 9 instead of solving it.
  - It falls back to something that already works.
  - Each step is plumbing, with a clear test.
- **Still uncertain:**
  - **How often the test in step 7 passes in practice.**
    - The fallback is safe, but if it runs on every change, the result is no better than Load.
    - Renaming the other slide, or changing its duration, should pass.
    - Inserting a slide into a replaceable list next to my root won't.
    - Log which part of the test failed, to see what actually comes up.
  - **Hidden coupling between slides.**
    - Format scope is the one found so far.
    - Others could be a component that caches something about its siblings, or a
      `RootComponentEditor` like `some5`'s.
    - The stars project has neither.
  - **Startup with two tabs** (step 10). The order the tabs start in isn't under our control, so
    this needs a two-tab test.

### Revised order

1. **This case:** steps 1–11 above. It covers the accidental duplicate tab too, which becomes two
   windows that stay in sync.
2. **Stage 0, the GUI state snapshot,** for Vite reloads. It's independent of everything here.
   Once it exists, the fallback in step 7 can use it to put the selection back, instead of
   resetting it.
3. **The general case:** two windows editing overlapping parts of the tree. Do it only if it
   comes up. Most of it is item 8's full diff-apply, plus item 9.

_11/10/2026:_ the lab window, next, is a second reason for stage 0.

## A lab window (11/10/2026)

_Speculation. Nothing here is built yet._

### What it is

- **The canvas and basic playback:** play and pause, the position, the chapter. The rest of the
  editor is hidden.
- **The rest of the screen is a lab panel,** with a section for each feature being tried: a few
  lines of instructions, and a small GUI.
  - The first is the editing API in [ai-in-the-editor.md](ai-in-the-editor.md). Type a path for
    `find()`, see `properties()` as a table, change a value with `set()`, take a `screenshot()`.
  - It's a manual test as well as a playground. test-project's pages, like `sound-test.html`,
    test the library on its own. The lab tests it on a real video, live.
- **The agent window is the same window with a different panel:** a conversation instead of test
  controls. That's ai-in-the-editor.md's option C or D.

### Scripts

The script workbench is one more lab section.

- **A script is a file in the project,** e.g. `editor-scripts/coordinate-circuits.ts`, exporting a
  description and a `run(editor)` function.
  - Written in VS Code, with types and autocompletion.
  - Committed, so it's there to copy next time.
- **The lab lists them,** each with a Run button. Vite's `import.meta.glob()` can find them.
  Nothing runs on load, only on the button.
- **A run goes through the editing API.** So it's one history entry, autosaved, in the diff file,
  and one Cmd+Z undoes it. Or it offers its result in the history without applying it, with the
  script's name on it: see [load-history.md](load-history.md).
- **Why not TypeScript defaults?** A script's output is ordinary saved state.
  - It can still be hand-tuned in the editor afterwards.
  - After a small change somewhere else, run the script again to redo the coordinated work.
- **Open:** saving a script in VS Code makes Vite reload the page, which is the reload annoyance
  again. If the lab accepts hot updates for the script files (`import.meta.hot.accept()`), a save
  only swaps in the new code. Untested.

### What it needs from this plan

- **It can start without sync,** as a "lab" mode in the one window. Hide the right column and
  most of the left, and put the lab panel there. One window, one tree, nothing to sync.
  - Hiding with CSS is much easier than a second, smaller page. The player looks up every
    control by id when it loads, so leaving controls out would break it.
- **Side by side needs sync.** The lab or agent window next to the regular editor is the real
  goal: ask for a change on one side, and watch it land in the editor on the other. That's two
  windows on one video, which isn't safe today. See "The case", above.
- **These windows change what the editor is showing, on purpose.** That's the opposite of "one
  slide per window", where the roots are disjoint.
  - So step 7's test usually fails, and the editor window takes the fallback: apply the whole
    tree and rebuild both editors.
  - Step 6, skipping identical nodes, keeps that small.
  - Stage 0's snapshot puts the selection back, so the component you were looking at stays
    selected, with its new values. Without stage 0, every script run or agent reply sends the
    editor's selection back to the root.
  - Conflicts stay rare. A script run or an agent reply is one change, saved and sent right away,
    not after the 5 s debounce.
- **The lab window has no editor of its own,** so the blunt apply is all it needs for changes
  coming the other way.

### Order

| #   | Step                                                                  | Effort                   | Certainty                       |
| --- | --------------------------------------------------------------------- | ------------------------ | ------------------------------- |
| 1   | The editing API, with lab mode in one window as its playground        | 1–2 days, mostly the API | High                            |
| 2   | Scripts, as a lab section                                             | Small                    | Medium: the hot-update question |
| 3   | Sync (steps 1–11 above) and stage 0, to put the lab beside the editor | See those sections       | High                            |
| 4   | The agent panel                                                       | A few days               | See ai-in-the-editor.md         |

Steps 1 and 2 need nothing from the rest of this plan, so they can come first.

## The design, as proposed

1. **Start of a batch.** When the first change of a batch starts the autosave timer, tell
   every other window. Send one message per batch, not one per change. Other windows show a
   clearly noticeable, non-disruptive status light: "another window is editing".
   - **Advisory only.** There is no lock. A window that dies mid-batch leaves nothing
     to clean up; the light just expires.
2. **End of a batch.** When a window saves to IndexedDB (and, optionally, to its synced files),
   tell every other window, and they bring themselves up to date.
3. **Conflicts.** If this window has unsaved changes when another window's save arrives,
   don't save over it, because that would set off more changes. Instead:
   - Put this window's state into the history as an entry just _older_ than the incoming one,
     without notifying anyone.
   - Suggest the Load window as the way to merge.
   - Nothing is lost: both states are in Load.
4. **No unnecessary changes.** Applying another window's save must not disturb what this
   window is doing. If you're editing component A here and component B changes elsewhere,
   A's editor stays exactly as it was.

## Assessment

How Sound Explorer does it, for comparison: `localStorage` plus the browser's `storage` event
(canvas-recorder's `dev/sound-explorer.ts:988`). That's simple because a `localStorage` write is synchronous,
and the browser itself tells every other same-origin window about it. IndexedDB has no
equivalent, so the messaging has to be added; `BroadcastChannel` is the standard API.

| #   | Item                                                                   | Effort                   | Certainty   |
| --- | ---------------------------------------------------------------------- | ------------------------ | ----------- |
| 1   | Messaging: one `BroadcastChannel` per video key                        | Small                    | High        |
| 2   | "Another window is editing" light that expires on its own              | Small                    | High        |
| 3   | Not echoing: applying a remote change must not re-save or re-broadcast | Small                    | High        |
| 4   | Is a write visible to other windows yet?                               | None: not a real problem | High        |
| 5   | IndexedDB connection hygiene                                           | Small                    | High        |
| 6   | Synced files when several windows sync the same file                   | Small                    | High        |
| 7   | Conflicts: stash local state in history, point to Load                 | Small–Medium             | High        |
| 8   | Applying a remote state without rebuilding everything                  | **Medium**               | Medium–High |
| 9   | Keeping the GUI steady: selection, scroll, focus, open dialogs         | **Medium**               | **Medium**  |

Items 1–7 are plumbing. Items 8 and 9 are where the cost is.

### Details behind the table

**1, 2.** The first change of a batch is easy to detect: it's when `markDirty()`
(`dev/canvas-recorder.ts`) finds no autosave timer running. Note that the timer is a 5 s
_debounce_, so a long editing session is one long batch. The light should be refreshed by a
throttled "still editing" message, and expire a few seconds after the last one. Send a
"closed" message on `pagehide` too, so a clean exit clears it immediately.

**3, echo loops.** Applying the incoming state goes through the normal setters, which call
`scheduleHasChanged()` and `markDirty()`. So set the baseline (`_baselineTreeJson`) to the
incoming state, and suppress the "editing" broadcast, while applying. Otherwise windows bounce
the same change back and forth. Easy, but it has to be designed in from the start.

**4, "we're never sure when a write is visible".** That isn't really the case. Once an
IndexedDB transaction's `complete` event fires, every connection, in every window, sees the
data. `writeVideoHistory()` already resolves on `complete`, so a broadcast sent after awaiting
it is safe. The refresh problem remembered here was different: `beforeunload` can't wait for
async work, so that last write often never committed at all.

Simplest of all: put the whole tree _in the message_. `BroadcastChannel` uses structured
clone, and even `some5` is only about 170 KB. IndexedDB stays the record, but receivers never
need to read it.

**5, connection hygiene — already a latent issue.** `openScheduleDB()` opens a new connection
on every call, never closes one, and has no `onversionchange` handler. Any other open window
therefore blocks the next schema upgrade, which is exactly what the `onblocked` message added
for v3 and v4 warns about. The fix is to cache one connection and close it on
`versionchange`, asking for a reload. This is worth doing on its own.

**6, synced files — probably a bug today, with duplicate tabs.** `SyncedFile`
(`dev/synced-file.ts`) loads its record once and keeps `lastWrittenBody` in memory. Its
"never clobber" rule compares the file on disk with that remembered body. So when window A
writes the synced file, window B's memory goes stale. The next time B syncs, it sees A's write
as an outside edit and reports "⚠ changed on disk". That may be some of the mysterious
behavior seen with the accidental duplicate tab.

The fix is for each sync to re-read its record from IndexedDB, which is where `store()` keeps
it. Possibly also only the window that saved should write the files.

**7, conflicts.** `isVideoDirty()` already answers "does this window have unsaved changes?"
The stash is `saveVideoStateToDb()` with an explicit timestamp and no broadcast. One catch:
startup restores `entries.at(-1)`, the _last array element_, not the newest timestamp. So the
stashed entry has to be inserted _before_ the incoming one in the array, not just given an
older timestamp. The Load dialog sorts by timestamp, so it will show both.

**8, applying without rebuilding.** Today every apply rebuilds:

- `applySnapshot()` (`src/showable.ts`) empties each schedule array and refills it with _new_
  keyframe objects.
- `applyFixedComponents()` (`src/snapshot.ts`) replaces each replaceable child list with new
  components from `buildComponents()`.

So after any apply, `selectedSlideChild`, the ✎ edit-mode keyframe (`editingRectKf` and
friends), and every `*SyncCallbacks` map point at objects that no longer exist.

What's needed is a _diff-apply_ that walks the live tree and the incoming tree together,
the way `findSerializedNode()` does:

- touch only the schedules, scalars, durations and sound clips whose serialized form differs
- for a replaceable child list, keep the existing objects and recurse into them when the
  `registryKey` sequence matches, and rebuild only that one list when it doesn't

This is one new function next to `applyFixedComponents()`. It's feasible because, since the
single-tree refactor, every piece of state goes through one uniform format. Under the old
per-chapter records this would have been much harder.

The residual risk is components with private state that serialization doesn't capture:
caches, and `RootComponentEditor`s like the one in `some5`. They already survive Load,
so probably fine, but unverified.

**9, keeping the GUI steady — the most uncertain item.** There is no existing trick here.
Today `refreshGUI("structure")` sets `selectedSlideChild = null` and rebuilds both editors from
scratch. That's acceptable after your own action, and wrong for a change from somewhere else.
With item 8 keeping objects alive:

- Rebuild an editor only if _its_ component's data changed. The `*SyncCallbacks` maps already
  update inputs in place without a rebuild; that is the nearest thing to a trick, and it
  covers some fields.
- Keep the selection by object identity, falling back to its path in the tree.
- **While a dialog is open** (color picker, font picker, Load, Insert/Wrap), defer the merge
  until it closes, with the status light showing "update waiting". That is far cheaper and
  more predictable than deciding whether a dialog is still relevant, and it costs only a short
  delay.
- Focus inside a rebuilt editor is the hard case. It only arises when the other window
  changed the very component you're editing here, which is a conflict in all but name.

### Item 9 is also wanted for Vite reloads

_Added 10/12/2026._ The same "put the GUI back the way it was" problem comes up without a
second window: **every time Vite forces a full page reload.** That happens on most saves of a
source file, and it's a frequent, long-standing annoyance.

- **What survives a reload today.** `saveState()` (`dev/canvas-recorder.ts`) writes the left
  side and the canvas to `sessionStorage` on the way out:
  - the chapter, playhead, playing or not, and the "on section end" choice
  - zoom and pan, quality, and splitter sizes

  The tree's data survives too, through the unload backup.

- **What's lost.** The whole right side:
  - which component is selected
  - which keyframes are in ✎ or 👁 mode
  - which schedules are in Durations mode
  - scroll positions in the component tree and the schedule editor
  - which field had focus, and where the caret was
- **Harder than sync in one way.** After a reload every object is new, so nothing can be kept
  by identity. Everything has to be found again by **path**:
  - the sibling-by-description walk `findSerializedNode()` already does
  - then a schedule's description, then a keyframe's index

  Durations mode, for example, is a `WeakSet` of `ScheduleInfo` objects today, so it would
  need a path-based key.

- **Easier than sync in another.** There's nothing to merge, because it's this window's own
  state. The one twist is that the reload usually happened _because the TypeScript changed_,
  so some paths may not resolve any more. Fall back quietly:
  - select the nearest ancestor that still exists
  - drop a ✎ whose keyframe is gone

### One mechanism for both

Build a **GUI state snapshot**, captured and applied by path, and use it in both places:

- **Reload:** capture in `saveState()`, apply after `initFromDB()`. This needs none of the
  multi-window work, so it's useful on its own, immediately.
- **Sync:** capture before applying another window's tree, apply afterwards. That turns
  stage 2's blunt full rebuild into something close to stage 3's smooth apply, _without_ item
  8's diff-apply. Item 8 then matters only for keeping focus and half-typed text in an
  editor that is rebuilt.

| Item                                                          | Effort       | Certainty |
| ------------------------------------------------------------- | ------------ | --------- |
| Snapshot and restore selection, ✎ / 👁, Durations mode, scroll | Small–Medium | High      |
| Restore focus and caret position                              | Small        | Medium    |
| Graceful fallback when the TypeScript changed                 | Small        | High      |

This raises its priority. It could be done first, before any of the multi-window plumbing.

### Review: the low-hanging fruit (10/13/2026)

The common case after a reload is a tree identical to the one before it. The next most common
is a small, local change. When something odd happens, landing somewhere reasonable is good
enough. With those expectations, most of this is small.

_Step 1 done 2026-11-10: `restorePlace()` in `dev/canvas-recorder.ts`. 7-pointed-star-shorts hit the bug every reload once its saved state added children to Scratch 1 and 2._

**An existing bug first.** Today's restore runs _before_ the saved tree is restored.

- `initFromDB()` is async, but the block that reads `sessionStorage` runs synchronously at the
  end of module load. So the chapter index and the playhead are applied to the _TypeScript
  default_ tree.
- When the saved tree differs, they land in the wrong place. `galaga` is the clear example:
  its Video Clip only exists in saved state.
  - The saved chapter index points at a different entry, or falls back to 0.
  - The playhead is clamped to the TypeScript tree's limits. Galaga's TypeScript duration is
    0, so it restarts at 0 every time.
- **Fix:** keep reading `sessionStorage` where it is, before `sessionStorage.clear()`, but
  _apply_ it after `initFromDB()` and the JSON fallback have finished. The canvas is hidden
  until then anyway, so nothing visible is lost. Every step below depends on this one.

**A path helper, about 30 lines.** Locate a Showable as a list of child indices from `toShow`,
recording each step's name (`userEditableDescription ?? description`). To find it again, walk
the indices:

- If the child at an index has a different name, look for a sibling with the saved name.
- If there's none, stop. The result is the deepest ancestor that still exists, which is the
  "reasonable state" fallback.

The steps, in order of value for the effort:

| #   | Step                                                                                                                                                                                                                      | Effort       | Notes                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Apply the restore after `initFromDB()`. Root and play limits by **path** instead of list index.                                                                                                                           | Small        | Fixes the bug above. The chapter list changes shape often now.                                                                                                |
| 2   | **Selected component** by path, then `selectInChapter()`                                                                                                                                                                  | Small        | The biggest win.                                                                                                                                              |
| 3   | **Scroll positions** of `#componentsEditor .components-list` and `#bottom-right`                                                                                                                                          | Trivial      | Apply after step 2 rebuilds the editors.                                                                                                                      |
| 4   | **Focus and caret.** Save the focused field's position among the schedule editor's inputs, textareas and selects, plus its value and selection. Restore focus only if the field at that position holds the same value.    | Small        | The value check makes a wrong guess harmless, so certainty goes from Medium to High. The half-typed text is already safe: every keystroke goes into the tree. |
| 5   | **✎ / 👁 and Durations** for the selected component's schedules, saved as (schedule description, keyframe index), then one rebuild of the schedule editor. Same for the Text Frame panel's state on a selected Multi Text. | Small–Medium | Touches several variables (rect, point, arrow, lattice), each simple.                                                                                         |
| 6   | **Selected sound clip:** owner path plus index                                                                                                                                                                            | Small        | Lower value.                                                                                                                                                  |

**Not worth doing yet:**

- state for components that aren't selected
- dialogs that were open during the reload
- the timeline's zoom

Steps 1–3 are a good first commit. They fix the bug and restore the selection. Step 4 then
covers the "I was typing when Vite reloaded" case.

## Suggested order

_Superseded 11/8/2026 by "Revised order" in "One slide per window"._

Each stage is useful on its own:

0. **GUI state snapshot** (small–medium). See "One mechanism for both", and the step-by-step
   list in "Review: the low-hanging fruit". It fixes Vite reloads on its own, and stages 2
   and 3 reuse it.
1. **Plumbing and warning** (small, high certainty). Items 1–7. When another window saves, show
   "newer changes from another window", with a **Load latest** button that uses today's full
   apply. This fixes the accidental-duplicate-tab case, item 6's false conflicts, and the
   blocked upgrades.
2. **Automatic apply, but blunt** (small). Apply automatically when this window has no unsaved
   changes, using the existing full rebuild. That's perfect for the "third window just
   playing" case, and for a separate display window, since neither has an editor in use.
3. **Smooth apply** (medium). Items 8 and 9. This is what the two-editors case needs.
   With stage 0 done, most of item 9 is already there, and what's left is mostly item 8.

## Not a concern

- Different windows on different chapters, zooms or playback positions: only the tree is
  shared.
- `sessionStorage` (the unload backup) is per tab already.
- Different videos in different windows: one channel per video key.
- The shared history: saves from every window interleave in Load. That's arguably a feature:
  Load becomes the merge tool the conflict design relies on.
