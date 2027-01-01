# Simple Tasks for a Saturday Afternoon

Small jobs, each one commit, none urgent.
One bigger job is listed at the end, so it isn't lost: "Easing functions with parameters" needs time to brainstorm and maybe prototype.

**Status (2026-11-13):** Not started.

## Dialogs: revert the way ✎ Edit Text… does

A dialog whose changes show live should revert the way ✎ Edit Text… does ([dev/multi-text-dialog.ts](../dev/multi-text-dialog.ts)). CLAUDE.md's "Dialogs with live changes" says what that is. In short: every change is made right away; **Revert** puts back what was there when the dialog opened and leaves it open; **Done** and Escape close it.

### The Load dialog

**Done (2026-11-30):** Revert and Done, as below. Revert puts back the state from before (the snapshot, not the entry reloaded), selects its entry, and stays open; it's disabled until another entry is chosen. Done and Escape both close through the dialog's `close` event, which saves the chosen entry only if it's a different one, so opening and closing adds nothing to the history. Keep, Switch & Abandon and Switch & Save are gone. Tested headless.

`historyDialog` in [dev/player-body.ts](../dev/player-body.ts), and its code in [dev/canvas-recorder.ts](../dev/canvas-recorder.ts) (search for `historyRevertBtn`).

- **Today:**
  - Selecting an entry previews it on the canvas.
  - **Keep** makes it current and closes.
  - **Revert** puts back the state from before the dialog opened, then closes.
  - **Switch & Abandon** and **Switch & Save** are always hidden. Their handlers just close the dialog, "kept for safety".
- **Change to:**
  - Selecting an entry applies it, as now.
  - **Revert** puts back the state from before, selects that entry in the list, and leaves the dialog open. It's disabled until something changes.
  - **Done** closes. Escape does the same.
  - Remove the two hidden buttons.
- **Check first:** Escape today closes the dialog without running either Keep or Revert. If an entry was being previewed, it looks like the preview stays on the canvas without being kept. Whatever Escape does, it should match Done.

### Find the others

Look through every dialog in `dev/` (search for `showModal`). For each one that changes the video while it's open, make it revert the way Edit Text does.

Candidates seen on 2026-11-13, not checked yet:

- **The font picker,** `openFontPickerDialog()` in [dev/font-widgets.ts](../dev/font-widgets.ts). Clicking a row changes the font right away. To revert, you click the original font, which is pinned as the first row; there's no button.
- **Dialogs with a preview:** the color picker ([dev/color-picker.ts](../dev/color-picker.ts)), the Handwriting timing dialog ([dev/handwriting-panel.ts](../dev/handwriting-panel.ts)) and the split dialogs ([dev/split-dialog.ts](../dev/split-dialog.ts)). Each has Cancel, and its preview may be inside the dialog only. If nothing changes until OK, it's fine as it is.

## "Style Name", not "Name" and "Style"

**Done (2026-11-29):** both show "Style Name", and save as "Name" and "Style". See "Changeable names" below.

A Text Format's properties start with two called "Name": the component's own, which every component has, and the Text Format's name, which Text Spans use to pick it. A Text Span's matching property is called "Style". Call them both **Style Name**.

- **Where:** `nameScalar = new StringScalarInfo("Name", "")` on `TextFormatComponent`, and `styleSchedule = new StringScheduleInfo("Style", "")` on `TextSpanComponent`, both in [src/slide-components/multi-text.ts](../src/slide-components/multi-text.ts).
  The property types are in [src/schedule-helper.ts](../src/schedule-helper.ts).
- **The save key:** the name you see is also the key in the save file. `keyOf()` in [src/snapshot.ts](../src/snapshot.ts) pairs saved properties by type and description.
- **The fix (the user's, 2026-11-13):** an optional constructor parameter for the saved name. By default it's the same as the visible name, so nothing else changes. These two properties would show "Style Name" and keep saving as "Name" and "Style". No changes to any saved data.
- **Release:** not breaking, so a patch.
- **When:** before 1.0 (the user, 2026-11-13). It looks odd to anyone new. Listed in [release-1.0.md](release-1.0.md), item 4.

## Smarter default names

**Built 2026-12-04.** `madeName()` on a component, and `displayName()` and `defaultName()` in [showable.ts](../src/showable.ts).
A made name is used only while `description` is still the same as `registryKey`, so a name given in code wins.
Built as guessed below, except: a Video Clip always shows its range, like "talk 12.3–45.6", since a clip doesn't know its file's length without waiting. The names refresh 300 ms after the last edit, and only when one changed.
Matching (chapters, fixed components, the TypeScript diff) still uses the raw names.

A component with no name shows its type, so a scene ends up with four things called "Video Clip" and two called "Padding" (7-pointed-star's Scratch 8).
**Reasonably soon, please (the user, 2026-11-15).** "It's an annoyance. It's probably not that hard."

- **The idea (the user's):** each component can have an optional method that makes a name. A text would use its first few words.
  The editor shows the user's name if there is one, then the made name, then the type.
- **How often does the editor look?** It doesn't. Read on 2026-11-15: a name is read only when something is rebuilt.
  - The component tree: `updateComponentEditor()` in [dev/canvas-recorder.ts](../dev/canvas-recorder.ts).
  - The timeline's blocks: `_buildTimelineBlocks()`, which copies each name once.
  - The chapter list: `dump()`.
  - The Name box rebuilds all three on every keystroke (`syncName()` in `buildNameSection()`).
- **So a made name needs a refresh when a property changes,** not on every frame.
  - `markDirty()` is called after every edit. It could set a flag, and the next frame re-reads the names once.
  - Or a timeline block's label could be read when it's drawn, as a sound clip's already is (`get label()` in `soundClipBlock()`).
  - Either way the method runs after an edit, so it should be quick, but it doesn't have to be free.
- **A name given in code wins.** 7-pointed-star names its new slides "Scratch 2", "Scratch 3" and so on, and the user never changes them: "I love the idea that this is a scratch pad and I have a new box of crayons."
  So a made name only stands in for the type's name ("Video Clip", "Text"). The component knows whether its description was passed in, so its method can decide.
- **One function for the name.** Seventeen places write `userEditableDescription ?? description`, in five files under `dev/`. Replace them with one `displayName()` first.
- **Only for showing.** `description` and the user's name are also used to match things up (fixed components, and the TypeScript diff). A made name must never be saved or matched.
- **What each would say (my guesses):**
  - Simple Text and Traditional Text: the first few words. The text is a schedule, so use its first keyframe, not the playhead, or the name would change while playing.
  - Multi Text: the first few words of its spans. A Text Span: its content. A Text Format: its Style Name.
  - Video Clip and Image: the file's name, without `local:` and the extension. For a piece of a split clip, add its range.
  - Padding: its child's name. The timeline already does this.
  - Sound clips already do it: notes, or else the first six words.
- **The Name box's placeholder** shows the made name.
- **Release:** an optional method, so a patch or a minor. Half a day (a guess).

## Easing functions with parameters

Moved to its own file on 2026-11-15, with a proposal: [easing-functions.md](easing-functions.md).
**Re-examine it next time there's room for something short and worthwhile** (the user, 2026-11-15). It isn't a one-commit job like the others here.

# ✎ Edit Text: Multi Text Dialog

**Done (2026-11-29):** with no formats, the dialog makes one called "default" as it opens, the way New… would. Revert keeps it.

It starts with "empty" for the initial style.
That's a mistake and it's useless.
If you don't change it it leaves the user in a bad state with an error message.

If there are no styles, start with a new one named "default".
It works just like if the user manually created a state in that dialog box.

# Fourier Editor

**Items 1 and 3 were for 7-pointed-star (decided 2026-11-29), and are done there (2026-12-01).** The panel is 7ps's `src/fourier-panel.ts`.
**Item 2 came back to this library (2026-12-01), as a general feature:** see [Next and previous](#next-and-previous), below.

1. ~~A button that calls `console.table()` on the sorted terms (decided below).~~ Done in 7ps: "Terms → console", with `termsTable()`.
2. ← and → buttons to jump to the previous or next step. Now [Next and previous](#next-and-previous).
3. ~~The bug: "Make Step end at 24" does nothing while playing.~~ Fixed in 7ps.
   The cause, worth remembering for this library's own panels: the button was in the part of the panel rebuilt whenever the report changed, so every frame while playing.
   A button replaced between mouse down and mouse up never gets a click. Keep buttons apart from what changes every frame.

Some of these panels are used in multiple places.
The 7 pointed stars project has some fourier related components which use that.
I'd love to see the new changes in that project as soon as I upgrade to use the newest version of this library.

There is a panel called "At the playhead".
This would be a great place to add a little more information.
It includes the line "Adding: 430-1023 (group 21, 100%)".
I would also like to know the frequency of each term.
When we are only adding a small number of terms, this is easy and would fit nicely.
I'm not sure about the big groups.

Related / alternative:
Add a button to dump the underlying data to the console!
Simple: Just dump the array of Fourier terms that have already been computed.
`console.table()` might help.

**Decided (the user, 2026-11-30):** one button that calls `console.table()` on the sorted list of terms. That gives all the information needed, so it replaces showing frequencies in "At the playhead".
One row per term, in rank order (the number Term Groups uses): rank, frequency, amplitude, phase, and maybe its group and share of the total amplitude.
The library's Fourier component has no panel of its own yet (`dev/handwriting-panel.ts` is the only "At the playhead" here).

Also, there should be a way to easily jump to the previous or next term.
When I explicitly set the timing of each term in the step schedule, its easy to jump to a particular step.
But most of the time I just have two entries in that schedule, start and stop.

Of course in the general case that might be difficult, especially when we add more easing functions.
It's okay if it only works with well known easing functions.
Most of the time it would be enough to have to buttons, ← and →, which will jump forward or back to the next integer value of a step.
Disable a button if we are already at or past the first/last step and there is nothing to do, updated each RAF.
I can scrub the timeline to get close.
I just want the button to go to the nearest boundary, or to iterate through the steps one at a time.

## Bug

"Make Step end at 24, not 11" This button is effectively disabled while the animation is running.
It's not grayed out, it just doesn't work.

# Next and previous

**Recorded 2026-12-01, from 7-pointed-star. Not started. Priority not given yet.**
**Built 2026-12-04.** ← → keyframe on every schedule with times, and ← → whole value on a number schedule with `wholeValueSteps` set (the Fourier's Step sets it). At the end of each schedule's legend. Forward stops where a value arrives, back where it leaves. For scripts: `nextKeyframeTime()`, `nextWholeValueTime()` and `wholeValueTimes()` in [schedule-helper.ts](../src/schedule-helper.ts); `wholeValueTimes(schedule).find((t) => t.value === 2)?.from` is 7ps's `getStartTime(2)`. (← → since 2026-12-05: ◀ was taller than ▶.)
It started as item 2 of the Fourier Editor, above: ← and → to the previous or next whole Step.
But integers as the interesting events, with interpolation between, is common to many number schedules, so it belongs here, for every schedule.

**The author also wants next and previous by keyframe** (2026-12-01, not written down before).
The keyframe buttons in each schedule's row already show where the playhead is, and jump to a keyframe, but only a few rows fit on the screen.
7ps's `Rescheduler` (in `src/delayed-start-each.ts`) writes two keyframes per step, a start and a stop, so a schedule can have many.

- **Two pairs of buttons, side by side, at the top of each schedule's editor:** ◀ ▶ by keyframe, and ◀ ▶ by whole value.
  Side by side, so many clicks need no mouse movement, and changing direction needs almost none.
- **By keyframe:** every schedule, any type. Jump to the previous or next keyframe's time.
- **By whole value:** number schedules. Jump to the previous or next time the value is an integer. Disable each button when there's nowhere to go, updated each frame.
  Step is the first use. For most numbers, like a position or a width, integers mean nothing, so probably opt in, with a flag on `ScheduleInfo` like `label`.
- **How much they overlap:**
  - Step 0 → 11 over 22 s, two keyframes, the usual case: 2 keyframe stops, 12 whole-value stops. The new pair is what's missing.
  - A keyframe at each start and end of a step, with holds between (`Rescheduler`): every keyframe is a whole value, and there are about twice as many keyframe stops, the start and end of each hold.
  - One keyframe at each integer, no holds: the same stops. Maybe hide or merge one pair then. The author: build it, and see how it feels.
- **A hold is an interval, not a moment.** Which end does "next whole value" land on? Probably where the value arrives going forward, and where it leaves going back.
- **Finding the time:** between two keyframes, the usual easings only go one way, so a bisection finds when the value crosses an integer, whatever the easing. No formula for each easing.
  The original note allowed leaving out the unusual ones. Easings that overshoot or bounce can wait.
- **The same function as an API, for scripts:** 7ps's `development-plans/type-info-for-javascript.md` wants `star1.stepSchedule.getStartTime(2)`,
  to line a Handwriting Effect up with a Star Circuit's steps without a calculator. It throws when there's no answer, like a schedule with one step.

# Show the playhead on the timeline

**Recorded 2026-12-02. Built 2026-12-04:** a Playhead button above the timeline, centering it, with an arrow toward it, as suggested below. No key and no edge arrow yet.

The author: "I need an easy way to show the current playhead location on the timeline. The problem comes up a lot when [I] zoom and pan a lot.
Sometimes I unpause then repause, which works (more or less) but is far from graceful. The simple answer would be a button on the row above."

Why play-then-pause works: starting playback brings the playhead back into view, at the left edge, keeping the zoom (`_followPlayhead()`'s `justStarted`, in [timeline-display.ts](../dev/timeline-display.ts)).
Otherwise, once you've panned away, the timeline leaves the view alone on purpose.

My suggestions (speculation):

- **The button, in the row above the timeline** (`tr-header` in [player-body.ts](../dev/player-body.ts), next to 🗣 Transcripts). Keep the zoom, and move the view.
- **Center the playhead,** not the left edge. Playback puts it at the left edge to read ahead. When paused, you probably want to see both sides of it.
- **The button says where the playhead is:** "← Playhead" when it's off to the left, "Playhead →" when it's off to the right, and disabled when it's already on screen.
  So a glance tells you whether you've lost it. It's updated whenever the view or the playhead moves.
- After the jump, following works as usual, as if the user had panned there (`_userMovedView()`).
- **Maybe later:** a key, and a small arrow at the timeline's edge pointing toward the playhead when it's off screen.

About an hour.

# Changeable names

**Done (2026-11-29):** saved names stay, and a visible name is optional.

- **Properties:** `label` on any schedule or scalar. The editor shows it; the save file keeps `description`. `propertyLabel()` in showable.ts.
- **Menus:** `choiceLabels` on a select, from saved choice to what the menu shows. `choiceLabel()`.
- **Kinds of components:** `label` on a registry entry, shown in Insert New Child and Wrap Component, and searched with the key.
- **First uses:** "Style Name" on the Text Format's Name and the Text Span's Style, and the Multi Text Direction arrows.
- **Not yet:** a component's own default name, like "Text", still comes from its constructor. "Smarter default names" is the place for that.

Currently we use the same names in the registry and on the screen.
That makes it hard to change the name of a component or property.

The solution, as I've used at work many times, is to have two separate values.
By default they are the same.
The existing properties should always apply to the values that we use when serializing.
The "user visible" / "on screen" versions should be optional.
If undefined these will default to the serialized version.
(That will be the common case by far.)
But they can say something different.

I've mentioned this elsewhere for properties names, but the same thing should apply to component names.

# Multi Text Direction

**Done (2026-11-29):** the Rotation menu shows → ↓ ← ↑, and saves the old names.

Instead of saying "90° counter clockwise" and such, just use four arrows like ←,→,↑, and ↓.

# Multi Text Spell Check

**Done (2026-11-29):** spell check is on. It was turned off when the editor was first written, with no reason given.

The “✎ Edit Text: Multi Text” dialog does not have a spell checker!
Most fields have spellchecking by default.

# Verbose Fourier Checks

**Done (2026-11-29):** repeated terms are now one warning: "Terms 39, 42, 45, 48, 50, 53 and 192 more are each listed twice…", naming where the first one is. "Left out" terms use the same short list.

See [verbose-fourier-checks.txt](./verbose-fourier-checks.txt) for a very long error message.
It's a pain to scroll through all of this.
Some of the other checks are smart enough to say "and 192 more."

I see this huge panel a lot.
This is typically caused by _inserting_ a big block of numbers when I mean to _overwrite_ a big block of numbers.
For example, single, double or triple clicking to select the old items when I meant to hit command-A to select the entire field.

This comes up a lot when I'm dealing with the symmetry examples.
They are long because you can't say "10-1024", but instead "10-12 14-16 18-20 ... 1024".
That exact example came from "scratch 21" in the vertical video in the 7-pointed-stars project.
(That example is slightly contrived, only because I didn't think to copy the exact error messages on the _numerous_ occasions when I saw something very similar for real.)

# Color Picker Dialog

**Done (2026-11-29):** Enter presses OK, unless a button has the focus.

Enter should hit the okay button.
(Escape already hits the cancel button.)

# padding.ts

**Answered (2026-11-29), and moved to the ComponentBase rename in [release-1.0.md](release-1.0.md):**

- **Why it crashed:** `InParallelComponent.addFixed({ padding })` makes a Padding with `new`, and Padding `extends` InParallelComponent. Both are values, so `import type` can't break the cycle. In separate files, whichever loads first sees the other half loaded, and `extends` ran before the class existed.
- **Is it breaking?** Only if the old import stops working. affine-transforms imports `PaddingComponent` from `…/in-parallel`, so that path has to keep re-exporting it. But that re-export is itself an import, and brings the cycle back.
- **The way out** needs the base class in a file that never imports Padding, with `in-parallel.ts` left as a hub that re-exports both. That's the same file move as the planned `ComponentBase` rename, so it's done there, once.

Currently `export class PaddingComponent extends InParallelComponent` is in in-parallel.ts.
I tried to put it into its own file, padding.ts, but I ran into a circular reference.
Each file tried to reference the other and that caused the code to crash at compile time.
Can I solve this by changing one or both to "import type"?

Is this a breaking change?
Another package could have tried to import this from the old location.

# Keyframe

**Done (2026-11-29):** it's `TimedKeyframe` now, your pick, matching `timedKeyframes()`. `Keyframe` stays as a `@deprecated` alias until 1.0 ([release-1.0.md](release-1.0.md)), so nothing breaks yet.

If I import my `Keyframe` type from the appropriate place everything works correctly.
If I forget to import it then the error message is a bit confusing because TypeScript will think that I'm referring the the DOM's Keyframe type.
VS Code will not help me do the import because it gets confusing.

Should I rename this type?
I really like the name Keyframe!

# Add Search to Insert New Child

**Done (2026-11-29):** a search box, focused when the dialog opens. Every word typed must appear in the name or the description, as in the font picker. ↑, ↓ and Enter work from the search box. Wrap Component uses the same dialog, so it has the search too.

The Insert New Child dialog has a lot of items.
It would be nice to type to search.
The search box should get the focus as soon as the box is open.
We've had good luck with search in the font dialog box.
Search the names **and** the descriptions.

# Color Editor

**Done (2026-11-29):** the String tab focuses its field, with the color selected, so typing replaces it.

When you click on "String" to open the string tab
(or you use tab and space to do the same thing)
the one `<input>` field should automatically get the focus.
So you can type immediately.

# String Schedule Editor

**Done (2026-11-29):** a text schedule's table fills the panel, and its text box takes the spare width: 415 px instead of 182 for the showcase's Term Groups. The other columns keep their natural widths. Their headers only wrap when the table is narrower than 30em, through a container query (`.grow-value` in canvas-recorder.css). The box is still only resizable in height, since it already has all the width.

A string schedule in the Visual Editor uses a `<textarea>` instead of an `<input>`.
The user can drag the corner to make the field taller, like normal for a `<textarea>`.
However, the user cannot change the width of the field.
That seems to be disabled by our code.

The problem is that the field is fixed at a narrow size.
Sometimes I have a lot more room but it is all wasted space.

Can we make the width of that field grow to fill the space available?
The minimum width should stay the same.
If there is no wasted space, the width of this field should not change.
But if there is extra space, it should all be allocated to the table column containing the `<textarea>`.

Be careful.
We don't want to force the other fields to shrink.
They will word wrap when they don't have enough space, and that's good when we really are short on space.
But if we have enough space, those should not word wrap.

## Test Case

I've been working with a lot of StarCircuit components (a variation on Fourier decomposition) in th 7-pointed-star project.
These each have a Term Groups schedule property which contains a long string.
I'm mostly working on a portrait oriented 9×16 video.
So I have a lot of room on the right side of the window, but I have tall thin inputs with unused extra space.

Here's an example of a short but real value:

```
0, 1, 2, 3, 4, 5, 6, 7 8, 9 10, 11 12, 13 14, 15-17, 18-21, 22-26, 27-34, 35-49, 50-93, 94-366, 367-1023
```

And here's a more complicated example:

```
2, , 4, , 5, , 9, ,  15, ,
17 22 27 32-33 40 43-44 47 51 63 65-66 69 72 75-76 80 84 93 100-101 109 117-118 121 126 128-130 134-135 143 152-154 158 163 167-168 170 172 185 187 191 195-196 199-200 204 211 222 224 226 228 232 234-235 237 239 243-244 246 249 258 270 276 281 283 285-286 291 298-299 306 309 319 321 323 328 332 340-341 346 349 352 355-356 361 366 368 371 377 381 385 391-392 403 410 412-415 420 426 429 435-437 440-441 443 452 456 465 467 486 491-492 495 500-501 509 513 517 524 530 533 536-537 543 554 564 568 570 575 577-578 580 583-584 586 592 595 599 601 611 613 615 621-622 624 626 628 630 648-649 652 658 665 672-673 685-687 693-694 697 699 708 710 716 725-726 729 732 738 741-742 744 749 751 761 767 774 776 778 781-782 785-786 791 800 804 806 823 826-827 832 835 843 845 849 852-854 857 859 863 871 873 884 886-888 896-897 901 911 919 927 929 933 935 941-942 946 954-955 960-961 967 980 982-985 988 990 992-995 997 999 1003-1004 1012-1013 1020 1023, ,
0-1,
3 6-7,
8 10-12,
13-14, 16 18-19, 20-21 23-26 28, 29-31 34-39 41-42 45-46 48-50 52-54, 55-62 64 67-68 70-71 73-74 77-79 81-83 85-92 94-99 102-108 110-116 119-120 122-125 127 131-133 136-142 144-151 155-157 159-162 164-166 169 171 173-184 186 188-190 192-194 197-198 201-203 205-210 212-221 223 225 227 229-231 233 236 238 240-242 245 247-248 250-257 259-269 271-275 277-280 282 284 287-290 292-297 300-305 307-308 310-318 320 322 324-327 329-331 333-339 342-345 347-348 350-351 353-354 357-360 362-365 367 369-370 372-376 378-380 382-384 386-390 393-402 404-409 411 416-419 421-425 427-428 430-434 438-439 442 444-451 453-455 457-464 466 468-485 487-490 493-494 496-499 502-508 510-512 514-516 518-523 525-529 531-532 534-535 538-542 544-553 555-563 565-567 569 571-574 576 579 581-582 585 587-591 593-594 596-598 600 602-610 612 614 616-620 623 625 627 629 631-647 650-651 653-657 659-664 666-671 674-684 688-692 695-696 698 700-707 709 711-715 717-724 727-728 730-731 733-737 739-740 743 745-748 750 752-760 762-766 768-773 775 777 779-780 783-784 787-790 792-799 801-803 805 807-822 824-825 828-831 833-834 836-842 844 846-848 850-851 855-856 858 860-862 864-870 872 874-883 885 889-895 898-900 902-910 912-918 920-926 928 930-932 934 936-940 943-945 947-953 956-959 962-966 968-979 981 986-987 989 991 996 998 1000-1002 1005-1011 1014-1019 1021-1022
```

The latter is collecting every nth term to make the display show rotational symmetry as long as possible.
That's why you can't compress the list with "n-m" as well as in the previous example.
I added the newlines while I was manually adjusting the terms.
All white space is interpreted the same by the program.

# philDebug.VisualEditor.selectedComponent

**Done (2026-11-29):** it returns the root when nothing else is selected.

Why does `philDebug.VisualEditor.selectedComponent` sometimes return `null`?
On the GUI the root is shown as selected.

This was probably an oversight.
Back when this property was first implemented we did not yet have a row displaying the root element, so nothing appeared selected.
This property was never updated to match the GUI (and the picture in my head).

If the gui is displaying the root as selected, then this property should return the root

# Transcript Editor

**Status (2026-11-29):** Built, all of it, as a first version. Not tried on a real video yet. The request below is unchanged.

- **✎ on a sound clip** opens the editor ([transcript-editor.ts](../dev/transcript-editor.ts)). The fixes are saved with the transcript, in IndexedDB (`editTranscript()` in [transcripts.ts](../dev/transcripts.ts)).
- **💾 Files** replaces everything after "units". Its new **Sync transcripts to file** writes every transcript the video uses, for Claude to check.
- **The Save dialog's Subtitles checkbox** adds a WebVTT track to the MP4 ([subtitles.ts](../dev/subtitles.ts)). Standard pop-on captions since 2026-11-30: a block of up to two lines appears whole. Word by word was tried first, and jumped around on YouTube.
- **YouTube ignores the track inside the file,** and so does QuickTime (the user tested it, 2026-11-30). So the Save dialog's **Save .vtt…** writes the same subtitles as a file of their own, for the dialog's start and end, to upload in YouTube Studio. It works (the user, 2026-11-30).
- **The timing trouble every 30 seconds isn't fixed.** Whisper works in 30-second windows. The editor can fix the words at the seams. The cause and two fixes: [transcript-seams.md](transcript-seams.md) (2026-12-31).

It would be trivial to add a subtitles track to the output.
However, YouTube already does that.
So until I have something better to offer there is no point.

It would be nice to clean up the transcript, fix any errors.
YouTube already gives me that, too.
The only reason to add a transcript editor is if we can make it really easy to use.

I want to publish the word for word timings.
I like it when the subtitles appear as I'm talking, one word at a time.
I like it when the previous line and the current line are both visible on the screen.
YouTube has that initially, but if I edit any part of a transcript, then the whole thing changes for the worse.

I'd probably edit one word at a time.
Usually a mistake is only one or two words.

There are issues of word boundaries.
You might want to replace one word with two.
You might want to replace two words with one.
You might want to add or delete a word.

We might need to clean up the timings.
I'm not clear on that.
We have multiple sources of timing data.
I think we display the original that came out of the model and I think we do additional cleanup ourselves.
Mostly I'm very impressed with the results from the model.
But we seem to have issues every 30 seconds or something like that, Claude said it was a known problem.

The current timeline does a good job showing words and the waveform diagram together.
It is very helpful when I'm using the Visual Editor.
Any time the user adjusts timings, including adding a new word, the GUI should look a lot like the timeline.
The only problem with the current timeline is that some words are elided for space.
Maybe a large dialog box will allow for text on multiple rows or something like that so you don't always have to zoom way in.

Aside from that, I have no strong opinions on the GUI.
Let Claude fill in the details.

Does Claude already have access to the transcripts?
They are stored in IndexedDB.
I don't think they are shared as files.
We should have the option to save and autosave these the same way that we do with the rest of what's in properties/.
This can be useful for a number of reasons.
Mostly it would be nice to have Claude do additional checking, warning me about anything that looks fishy.
The automated stuff doesn't have as much context as Claude and often misses very simple and obvious stuff (even obvious if you have no access to the audio).
Let's make it perfect!

Of course, that top part with the list of files that we are saving is getting too big.
Everything after the word "units" should be replaced by a single button to save space.
Clicking the button will allow the user full access to what he has now.
The button should have a way to show status, like an orange light when changes have not been saved to disk and are awaiting a time, or a red light when the user needs to click for permissions.
Clicking the button will show more details but the button has an abbreviated version of the status.
Something simple.
I like the orange save in progress light for multiple reasons, and anything that requires user action is required.
We could probably accomplish this with a background color change.
K.I.S.S.

## And make it live

Once we have the editor we should go ahead and include the subtitle track in the file.
Add a checkbox to the dialog box that use we for saving that will allow someone to disable that.
It will be checked by default.

# Better Breaks in the Subtitles

_Raised 2026-12-31. Low priority. Not built._

> Sometimes it seems like the last two words from one block are part of a new sentence and there was plenty of room for that in the next block. […] I want complete accuracy and useable formatting.

Scratch 62's subtitles have an example, with "so I":

```
Well, I was working on something bigger,
but this one just looked too cool, so I

had to record what I had right now.
```

**The cause:** `toLines()` in [subtitles.ts](../dev/subtitles.ts) puts as many words as fit on each line, and never looks ahead. A new sentence does start a new block, but only after a `.`, `?` or `!`. Here Whisper wrote a comma. If it writes nothing at all, the start of a real sentence is stranded the same way.

**The fix:** look at everything up to the next sentence end or long pause, and choose all its breaks together:

- Break after a comma when there is one nearby, most of all between blocks. Above, "so I" moves to the next block.
- Keep the two lines of a block about the same length. In the same file, 4 of the 11 blocks end with one word on its own line, like "by / three."

The words and their times don't change, only where the lines and blocks break. Missing punctuation is a transcript problem: [transcript-seams.md](transcript-seams.md).
