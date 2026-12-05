# Release 1.0.0

Make the next release 1.0.0, and put every breaking change we want into it, so the next one is a long way off.

**Status (2026-11-03):** Planning. The old builders are deprecated; nothing else has started. Item 5, the one large item, was added 2026-11-15.

## What 1.0.0 means

Semantic versioning: MAJOR.MINOR.PATCH.

- **Before 1.0**, anything may change. The convention, which npm's `^` follows, is that the _minor_ number is the breaking one: `^0.5.0` accepts 0.5.x but never 0.6.0.
  That's what BREAKING-CHANGES.md and CLAUDE.md's release steps do today.
- **1.0.0 says the API is defined.** Not finished: a breaking change after this means 2.0.0, a new feature 1.1.0, a fix 1.0.1.
  `^1.0.0` accepts every 1.x, so a project gets new features and fixes with `npm update`, and never a breaking change by accident.
- The three video projects depend on `^0.5.0`, so they won't move to 1.0.0 until someone runs `npm install canvas-recorder-lib@1.0.0` in each.

It feels like 1.0 because the library does what the videos need. That's the right reason.

## Before 1.0.0

The breaking changes, all in one release. Each one gets a BREAKING-CHANGES.md entry in the same commit.

### 1. Remove the old builders

`MakeShowableInParallel`, `MakeShowableInSeries`, `makeRepeater()`, `addMargins()` and `reschedule()` in [src/showable.ts](../src/showable.ts).
Deprecated on 2026-11-03; see "Old builders" there.

**Why:** they only pass along `show()`. Not `getFramePromises()`, so recording doesn't wait for an image, a video or a font inside one. Not `getReady()`, so live playback doesn't warn a video clip before it starts. And not anything added to `Showable` later.
They're from canvas-recorder, before components.

**Who uses them (2026-11-03):**

|                                                        | Uses                                                                    |
| ------------------------------------------------------ | ----------------------------------------------------------------------- |
| The library (`lib/`, `src/`, `dev/`)                   | None. Only comments mention them.                                       |
| affine-transforms, riemann-surfaces-3d, 7-pointed-star | None.                                                                   |
| simple-video-editor                                    | None.                                                                   |
| The showcase                                           | 20 slides use `MakeShowableInParallel`, only its `add()` and `build()`. |
| canvas-recorder                                        | Lots. It's historical and has its own copy, so it doesn't matter.       |

**Replacements:**

| Old                      | New                                                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `MakeShowableInParallel` | `InParallelComponent`, or a subclass: `DurationAgnosticComponent`, `ComponentWithFixedDuration`.                                    |
| `MakeShowableInSeries`   | `InSeriesComponent`.                                                                                                                |
| `addMargins()`           | `PaddingComponent`: Initial Time and Extra Time add the time, Show Before and Show After choose hide or freeze.                     |
| `reschedule()`           | `PaddingComponent` with Show Before and Show After set to "live". A negative Initial Time starts the child partway through.         |
| `makeRepeater()`         | Nothing yet. Nothing uses it either. If repeating is needed again, make it a component, so it gets the same forwarding as the rest. |

**Steps:**

1. Convert the 20 showcase slides to `InParallelComponent` (or `DurationAgnosticComponent`). Mechanical: `add()` and `build()` are all they use.
   Check each one still plays the same length: `MakeShowableInParallel`'s duration is the longest child's.
2. Delete the five, and the `// MARK: Old builders` comment.
3. The comments that mention them: [in-series.ts:32 and :159](../src/slide-components/in-series.ts#L32), [in-parallel.ts:75](../src/slide-components/in-parallel.ts#L75), [utility.ts:56](../src/utility.ts#L56).
   And CLAUDE.md's "Composing Showables".
4. BREAKING-CHANGES.md: the table above.

### 2. The save file's format version

`formatVersion` in every save file ([src/snapshot.ts:221-244](../src/snapshot.ts#L221-L244)) is the last of the scaffolding from the move to one tree per video.

- The version 1 reader is already gone ([dev/canvas-recorder.ts:7550-7560](../dev/canvas-recorder.ts#L7550-L7560)).
- Nothing compares the number. `isVideoSnapshot()` only checks that it _is_ a number, as a way of recognizing a save file.
- IndexedDB entries never had one.

**Not the same thing:** the backup in `sessionStorage`.
When the page unloads, `saveOnUnload()` writes the whole tree to `sessionStorage` as well as starting an IndexedDB write, because a write started during unload often doesn't finish.
On the next load, `initFromDB()` uses the backup only if its **timestamp** is newer than the newest IndexedDB entry.
No version number there; it's fine as it is.

**Recommendation: remove `formatVersion`** (and `SNAPSHOT_FORMAT_VERSION`), since version numbers are for big changes that can't be done any other way.

- Recognize a save file by its `videoKey` and `tree` instead.
- Files that have it still load; the field is ignored.
- If a big change ever comes, "no `formatVersion`" can mean this format. So nothing is lost by removing it now.
- It's breaking only because `SNAPSHOT_FORMAT_VERSION` is exported.
- The synced `.json` files change once, losing one line.

The alternative is keeping it and refusing a file from a newer version. That only matters if more than one copy of the library is writing files, and that's never happened.

### 3. Say what's public

`package.json` exports `"./*"`, so every file in `lib/`, `src/` and `dev/` can be imported, and after 1.0 renaming any of them is a breaking change.
That's more than we mean. riemann-surfaces-3d already imports `canvas-recorder-lib/dev/transcripts`.

Options:

- **Declare it in the README:** the package root and `src/…` are public; `dev/…` is the player's insides and can change in any release.
  No code change. Move what consumers really need out of `dev/`, like `makeTranscript()`, or re-export it from the root.
- **Or narrow `exports`** to the root and `src/*`. Enforced, but a project that reaches into `dev/` stops compiling.

Recommendation: the README sentence now, and narrow `exports` later only if it becomes a problem.

### 4. Anything else that's been waiting

Renames, default values, signatures: anything we've wanted to change but didn't want to break.
Collect them here before release. So far:

- **`InParallelComponent` → `ComponentBase`** (proposed 2026-11-03 as `Component`; **name decided 2026-11-11**).
  It's the base of every component, `InSeriesComponent` included, so "in parallel" is just its default, and "In Series extends In Parallel" reads wrong.
  - **Why not `Component`:** "create a component" would sound like `new Component()`, which is almost never what's meant.
    You usually create a particular kind, like a Fourier or an In Series. `ComponentBase` says it's what they're built on.
  - Rename the file too: `src/slide-components/in-parallel.ts` → `component-base.ts`, and move `PaddingComponent` into its own `padding.ts` (the user asked, 2026-11-13).
    That changes the deep-import paths, which is fine in this release.
  - **The import cycle (looked at 2026-11-29):** `addFixed({ padding })` makes a Padding with `new`, and Padding `extends` the base class. Both are values, so `import type` can't break the cycle.
    Whichever file loads first sees the other half loaded. Usually that's the base, and then `extends` runs before the class exists, which is the crash the user hit.
    The way out: the base file never imports `padding.ts`. Padding hands the base a factory when it loads, and the files people import (`lib/index.ts`, and `in-parallel.ts` kept as a hub that re-exports both under the old names) load `padding.ts`.
    `addFixed({ padding })` without it loaded asserts, with a message saying what to import.
  - **Keep the old path working until 1.0:** affine-transforms imports `InParallelComponent` and `PaddingComponent` from `…/in-parallel`. The hub keeps that compiling, with `@deprecated` aliases.
  - `ParallelChildInfo` and `ShowChildInfo` follow: `ChildInfo`, `ShowChildInfo`.
- **Remove the deprecated `Keyframe` alias** (added 2026-11-29). `TimedKeyframe` is the name now; `Keyframe` clashed with the DOM's own `Keyframe` type, so a missing import gave a confusing error and VS Code wouldn't offer the import.
  - Save files don't change: they store `registryKey`, and nothing registers a plain In Parallel.
    The generated TypeScript in the diff files (`properties/*.txt`) uses class names, so it says `ComponentBase` from the next sync on.
  - Users: 18 lines in the library, `affine-transforms.ts`, and the showcase.
  - Docs: `Showable` is the interface; `ComponentBase` is the standard implementation. A plain object can still be a `Showable` in the tree.
- ~~**`samplesFromParametric()` samples at `i / (N - 1)`**~~ Fixed 2026-11-09 as a patch: a bug fix isn't breaking, even when it changes what's drawn. 7-pointed-star's issue 10.

- **The video size moves into the save file** ([configurable-video-size.md](configurable-video-size.md#proposal-the-size-and-the-last-save-range-in-the-json-file-2026-10-24)), added 2026-11-09.
  Wanted for the Simple Video Editor's projects. It isn't an API change.
  But an old save has no size, so once the localStorage key goes away, the old save would open at the program's default size instead of the size it was made at.
  Copy the size from localStorage into the state the first time an old save loads, and it isn't breaking. Without that copy step, it's breaking, and belongs in this release.

- ~~**"Style Name", with a saved name apart from the visible one**~~ ([saturday-afternoon.md](saturday-afternoon.md#style-name-not-name-and-style)), added 2026-11-13. **Done 2026-11-29.**

- ~~**Rename a saved backup in the Load dialog; named entries aren't auto-deleted** ([load-history.md](load-history.md#first-step-name-a-backup-before-10)), added 2026-11-14.~~ Done 2026-12-04.
- **A graphical transform editor** ([transform-editor.md](transform-editor.md)), added 2026-11-15. A first version is about a week. With each step as its own component it's not breaking, so the date is the user's preference, not a requirement.
  Not breaking. Wanted before 1.0 because it protects a good version from the 20-entry limit.

Additions aren't breaking and can come any time. 7-pointed-star's issues 5 and 9 (export `FourierComponent` and `LatticeValue` from the package root) went into 0.6.0.

### 5. Place things in time without wrapper components

Added 2026-11-15. **An absolute requirement for 1.0 (the user):** "Someone should be able to add and move video clips without a masters degree!"
Today, starting a clip later takes a Padding around it, and playing one right after another takes an In Series. A user should be able to drop a clip, or a text, anywhere in its scene.

It isn't small, and it needs a discussion and an agreed design first: [placing-in-time.md](placing-in-time.md). About 3–5 days after that, as a guess.
The first step proposed there is in the editor only, so it isn't breaking. It's here because of who 1.0 is for.
**Raised 2026-12-02:** the next big thing, right after the straightforward items, because the user hit it again cutting a clip in 7-pointed-star ("a big gaping hole in the _design_ of our GUI").

## Order

The sound work in [live-sound-mixing.md](live-sound-mixing.md) changes no public API, so it doesn't have to wait for 1.0.0, or hold it up.

0.6.0 (2026-11-05) came first, so 7-pointed-star could have the fixes since 0.5.0, including the new diff file.

1. Items 1–4 above. Small.
   Item 5 is the big one. Its design discussion comes next, after the straightforward items (2026-12-02).
2. Release 1.0.0.

The sound work didn't wait: it shipped in 0.7.0.

## The release itself

1. BREAKING-CHANGES.md: an "Unreleased" section, with every entry from above, becomes "1.0.0 (date)".
2. README.md's "Quick Instructions for Publishing", with `npm version major` (0.7.x → 1.0.0).
3. `npm publish` (you: login and 2FA).
4. In affine-transforms, riemann-surfaces-3d and 7-pointed-star: `npm install canvas-recorder-lib@1.0.0`, `npx tsc --noEmit`, commit both package files.
5. Update CLAUDE.md's "Releasing a change": from now on, an Unreleased section in BREAKING-CHANGES.md means `npm version major`; new features `minor`; fixes `patch`.

Optional: `npm deprecate canvas-recorder-lib@0.0.0-stage "Not a real release."` It's a leftover on npm.
