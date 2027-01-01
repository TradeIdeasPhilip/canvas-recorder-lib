# Transcripts go wrong around 30 seconds in

_Raised 2026-12-31. Priority: reasonably high. Nothing here is built yet._

> It seems like we get a reasonable return for a small amount of effort.

**Test case:** Scratch 62 in 7-pointed-star's Shorts, a 42-second recording.

## What goes wrong

The transcript says the same sentence twice, both times at 26–30 s:

> Yeah, it's just kind of artistic and it was an accident. **Yeah, it's just kind of artistic and it was an accident** and you know happy little accidents…

Whisper hears at most 30 seconds at a time. [transcribe-core.ts](../dev/transcribe-core.ts) cuts a recording into pieces of about a minute (`PIECE_MS`), at quiet moments. Inside each piece, Transformers.js uses 30-second windows that overlap by 10 seconds (0–30, 20–50, 40–70), and matches up the words where they overlap. When two windows hear those words differently, even just the punctuation, the match can fail. Then words are repeated, and presumably sometimes lost.

What it should say, from the subtitles the user fixed by hand:

> Yeah, it's just kind of artistic and it was an accident and you know, “happy little accidents.” [I'm] sharing my Bob Ross moments with you.

So the trouble spots are the overlaps: 20–30 s and 40–50 s into each piece. A recording under 30 seconds has none. 84 of the 127 recordings in the Shorts are longer than that.

## Fix 1: never let the windows overlap

The standard fix, and what [WhisperX](https://arxiv.org/abs/2303.00747) does: cut the recording at pauses, into pieces that each fit in one window. We already cut at quiet moments. The pieces are just too long.

Tried on Scratch 62 (in Node, on this computer, Whisper's words only):

| How                                     | 26–30 s                     | Elsewhere                                     |
| --------------------------------------- | --------------------------- | --------------------------------------------- |
| Today                                   | The sentence is there twice | "Sharing my Bob Ross moments"                 |
| Cut at the quiet moment at 25.7 s       | Right                       | "Share in my Bob Ross moments", a new mistake |
| `chunk_length_s: 29`, still overlapping | Right                       | Right                                         |
| Fix 2: just 24–36 s again               | Right                       | "Share in", the same mistake                  |

"Share in" isn't a fair test: "yes, I was clearly mumbling there" (the user). They added the "[I'm]" to make it clearer.

29 looks best here, but that's one recording, and the windows still overlap, so it's probably luck. Someone else [found that 29 helped](https://github.com/huggingface/transformers.js/issues/1358), without knowing why.

What to change:

- `pieceBoundaries()`: cut in the middle of the longest pause 18 to 28 seconds after the last cut, or at the quietest moment if there's no real pause. Today it's always the quietest moment, which can be a short gap inside a sentence. Just making `PIECE_MS` smaller isn't enough, because a piece can come out longer than its target.
- `PIPELINE_VERSION` goes up, so transcripts are made again. Only recordings over 30 seconds need it. Fixes made by hand are kept (`editedBefore()`).

Try it on several recordings first, comparing the words before and after.

**A pause isn't always the end of a sentence.** In Scratch 62 there was a long one in exactly the right place. But the user also stops in the middle of a sentence to think. Fix 1 only has to cut once every 18 to 28 seconds, so it rarely has to guess, but it will sometimes guess wrong. That's what Fix 2 is for.

## Fix 2: do this part again

The user's proposal:

> I highlight a section of the transcript that I don't like, and our software first clears all the words currently transcribed in that section, then it feeds just that section of the audio back to the model.

It works on Scratch 62 (the last row above). It's still worth having after Fix 1, for whatever else confuses the model.

### What it's for

More cases, from the user (2026-12-31). There are no test recordings for these yet. Save one when it comes up.

1. **A pause to think, in the middle of a sentence.** "If it's short or if it was appropriate for me to pause, I leave it in." The model, or a simple break-at-long-pauses rule, can take it for the end of the sentence.
2. **Two sentences that came out as one.** The opposite mistake.
3. **A sentence put together from pieces.** Its beginning and end are in two recordings, or in one recording with the middle deleted. The model never heard the two pieces together.

What they have in common: the user knows where the sentences begin and end, and the model is guessing.

> I'd like to highlight what should be a whole sentence or a series of whole sentences so the model knows better where one sentence ends and the next begins.

> I feel like the built in stuff is so close, but sometimes I just want to give it a few more hints and ask it to try again.

### How it could work

**The selection is the hint.** It says "this is one or more whole sentences", and the model hears that and nothing else.

| Case             | What to select                          | What the model hears                       |
| ---------------- | --------------------------------------- | ------------------------------------------ |
| A pause to think | The whole sentence, pause included      | The sentence, with nothing around it       |
| Two sentences    | The first, do again. Then the second.   | One sentence each time                     |
| Pieces           | Across the cut, or across the two clips | The sound as the video plays it, joined up |

Case 3 decides where the button goes: **📖 Text** ([transcript-view.ts](../dev/transcript-view.ts)), not ✎ Edit Transcript. ✎ shows one recording, deleted parts and all. 📖 Text shows every clip in order, as the video plays them, and it already lets you select words, to cut them out.

- **🔁 Do again** sends the sound the video plays, from the quiet moment before the first word to the quiet moment after the last. Parts that were cut out aren't sent.
- **The new words go back to the recordings they came from,** each with its time in that file, through `editTranscript()`. So they're kept like any other fix. A word that crosses a join goes with the piece that has most of it.
- **Nothing else changes:** not the words outside the selection, and not the words in deleted parts.
- **At most 30 seconds,** so it can't have a seam of its own.
- The worker already takes any samples ([transcribe-worker.ts](../dev/transcribe-worker.ts)).
- **It needs an undo.** 📖 Text has nothing like ✎'s Revert, and Load doesn't bring back transcripts.

The same sound gives the same words every time. If the result is still wrong, the next try needs a different selection, or a stronger hint.

**Not known until we try it:**

- Whether a selection is a strong enough hint. Whisper could still put a period at a long pause inside it, or none between two sentences. If so, the button could also settle the punctuation itself: selected as one sentence, it gets one period, at the end. Not essential: "If it's not, I can still fix that case by hand" (the user, 2026-12-31).
- Whether shortening a long pause in the sound we send, just for the model, helps with case 1. The times would have to be shifted back afterward.
- Whisper can also take a hint as text, like names to expect or the sentence before. Transformers.js doesn't support that yet: in 4.3.1, `prompt_ids` is commented out.

_Speculation:_ a warning when several words in a row are repeated at nearly the same time. That never happens in real speech, so it would point straight at this problem.

## A newer model?

There isn't a new Whisper that fixes this: every version has the 30-second window. Other models take longer recordings. The likeliest is NVIDIA's Parakeet TDT 0.6B v3, which gives word times and [runs in the browser](https://github.com/ysdede/parakeet.js). The Transformers.js we have (4.3.1) includes Parakeet too. Not tried: it's a bigger download, and we'd have to check its words and times against what we have. Fix 1 is much less work.

## Order

> Just fixing the 30 second issue should cover most of the _pain_ that I've been feeling. Those messed up sentences were very confusing to me!

Fix 1, then Fix 2. Fix 1 is small, and stops the problem we know about. Fix 2 is the tool for the rest. It's small for one recording (cases 1 and 2), and medium with joined pieces (case 3), which could come second.
