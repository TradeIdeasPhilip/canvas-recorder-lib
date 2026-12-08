/**
 * The min and max of any stretch of audio, quickly, at any zoom.
 *
 * The timeline draws each sound clip as one min / max bar per pixel column.
 * Zoomed out, one column can cover minutes of audio, and reading every sample
 * under it, on every frame, was most of the player's CPU (7-pointed-star's
 * issue 44:  118 clips, about 45 minutes of audio, 8 frames a second).
 *
 * The usual fix, as in Audacity:  once per buffer, the min and max of each
 * block of {@link FACTOR} samples, then of each block of those, and so on up.
 * A range reads whole blocks from the highest level that fits, and only its
 * two ragged ends from the levels below.  The answer is still exact, so the
 * pauses between words look the same zoomed in as they always did.
 */

/** How many entries of one level make one entry of the next. */
const FACTOR = 64;

type Level = {
  readonly low: Float32Array;
  readonly high: Float32Array;
  /** Samples per entry. */
  readonly size: number;
};

/** Where {@link MinMaxSummary.range} puts its answer. */
export type MinMax = { low: number; high: number };

/** The min and max of each block of samples, at several sizes.  See the top of this file. */
export class MinMaxSummary {
  /** Level 0 has {@link FACTOR} samples per entry, level 1 FACTOR², …  Ragged ends are left out. */
  readonly #levels: readonly Level[];

  constructor(readonly data: Float32Array) {
    const levels: Level[] = [];
    let low = data;
    let high = data;
    let size = 1;
    while (low.length >= FACTOR * 2) {
      const count = Math.floor(low.length / FACTOR);
      const nextLow = new Float32Array(count);
      const nextHigh = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const start = i * FACTOR;
        let l = low[start]!;
        let h = high[start]!;
        for (let j = start + 1; j < start + FACTOR; j++) {
          if (low[j]! < l) l = low[j]!;
          if (high[j]! > h) h = high[j]!;
        }
        nextLow[i] = l;
        nextHigh[i] = h;
      }
      low = nextLow;
      high = nextHigh;
      size *= FACTOR;
      levels.push({ low, high, size });
    }
    this.#levels = levels;
  }

  static readonly #cache = new WeakMap<AudioBuffer, MinMaxSummary>();

  /** Channel 0 of `buffer`, summarized on first use and kept as long as the buffer is. */
  static of(buffer: AudioBuffer): MinMaxSummary {
    let result = this.#cache.get(buffer);
    if (!result) {
      result = new MinMaxSummary(buffer.getChannelData(0));
      this.#cache.set(buffer, result);
    }
    return result;
  }

  /**
   * The min and max of samples `from` (inclusive) to `to` (exclusive), into `out`.
   * Exact.  Reuses `out` so drawing a column allocates nothing.
   * @returns false, leaving `out` alone, if the range holds no samples.
   */
  range(from: number, to: number, out: MinMax): boolean {
    from = Math.max(0, from);
    to = Math.min(this.data.length, to);
    if (to <= from) return false;
    out.low = Infinity;
    out.high = -Infinity;
    this.#range(this.#levels.length - 1, from, to, out);
    return true;
  }

  #range(level: number, from: number, to: number, out: MinMax): void {
    if (to <= from) return;
    if (level < 0) {
      const data = this.data;
      let { low, high } = out;
      for (let i = from; i < to; i++) {
        const v = data[i]!;
        if (v < low) low = v;
        if (v > high) high = v;
      }
      out.low = low;
      out.high = high;
      return;
    }
    const { low, high, size } = this.#levels[level]!;
    const first = Math.ceil(from / size);
    const last = Math.min(Math.floor(to / size), low.length);
    if (first >= last) {
      this.#range(level - 1, from, to, out);
      return;
    }
    this.#range(level - 1, from, first * size, out);
    let l = out.low;
    let h = out.high;
    for (let i = first; i < last; i++) {
      if (low[i]! < l) l = low[i]!;
      if (high[i]! > h) h = high[i]!;
    }
    out.low = l;
    out.high = h;
    this.#range(level - 1, last * size, to, out);
  }
}
