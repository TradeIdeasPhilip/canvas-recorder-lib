/**
 * Which pairs to look at, and some text to look at them in.  For the kerning lab and video.
 * The lists come from development-plans/from-previous-project/kerning.md, "Which pairs matter most".
 * @module
 */

/** Split "AV AW AY" into ["AV", "AW", "AY"]. */
function pairs(text: string): string[] {
  return text.split(/\s+/).filter((pair) => [...pair].length === 2);
}

/** Classic trouble pairs from type design, plus the quotes and the digit 1. */
export const TROUBLE_PAIRS = pairs(`
  AV AW AY AT Av Aw Ay VA WA YA TA LT LV LW LY Ly
  PA P. P, Ta Te To Tr Tu Tw Ty T. T, T- Va Ve Vo V. V,
  Wa We Wo W. Ya Ye Yo Y. F. F, Fa Ko ky
  r. r, y. y, v. w. f' f) ff fo
  L' L" '. ". "A A" 'A "s 's
  11 17 71 7. 1. 14 41
  rn rv ry ov ox xo vo yo oy
  Fo Po Pe Ro Do OV OA AO
`);

/** Pairs from math:  parentheses, operators, digits beside letters. */
export const MATH_PAIRS = pairs(`
  (x x) (y y) (j j) f( (f (1 1) (0 0) [x x] [j j] {x x}
  2x 3x 2y 2π x² y² 2² x+ +1 x= =2 x- -1 x/ /2
  f' y' x, ,y (a a, b) )² )( x∙ ∙y π) (π θ) (θ
`);

/** Real text, to count which pairs are common.  Short, but enough to weight the sheet. */
const CORPUS = `
The square of any odd number is one more than a multiple of eight.
To see why, write the number as two times something, plus one.
There are seven ways to draw a star with seven points, and two of them can be drawn without lifting the pen.
A function takes every input to exactly one output.  The graph of a function never doubles back on itself.
When we add the terms of the series in a different order, the sum can change.  That surprised the mathematicians who first noticed it.
Every polynomial of odd degree has at least one real root, because its graph has to cross the axis somewhere.
This video is about the Fourier series of a path:  the circles that draw it, one frequency at a time.
The proof is short, but the idea behind it took centuries to find.
Try it yourself:  pick any number, double it, and add one.  Then square the result and see what you get.
Notice that the area of the triangle is half the area of the rectangle around it.
Your turn.  What happens if we start with an even number instead?
Typography, kerning and spacing:  the space between the letters is part of the letter.
`;

/** How often each pair occurs inside a word of {@link CORPUS}, by pair. */
export const PAIR_COUNTS: ReadonlyMap<string, number> = (() => {
  const counts = new Map<string, number>();
  for (const word of CORPUS.split(/\s+/)) {
    const chars = [...word];
    for (let i = 0; i + 1 < chars.length; i++) {
      const pair = chars[i]! + chars[i + 1]!;
      counts.set(pair, (counts.get(pair) ?? 0) + 1);
    }
  }
  return counts;
})();

/** The pairs of {@link CORPUS}, most common first. */
export const COMMON_PAIRS: readonly string[] = [...PAIR_COUNTS.entries()]
  .sort((a, b) => b[1] - a[1])
  .map(([pair]) => pair);

/** The characters "Biggest changes" looks at:  every pair of these, about 6,000 pairs. */
export const SHEET_CHARACTERS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,;:!?'\"()[]-+=/²π";

/** Text samples, for the text tester and the video. */
export const SAMPLE_TEXTS: readonly string[] = [
  "To Ty Tr Te Ta AV AW LT LY P. F, y. r,",
  "Typography: Wave, Yoyo, Toast, Avoid, LAVA",
  "f(x) = (x + 1)² and (y, j) = [2x, 3y]",
  "\"Look,\" she said. 'Kerning' isn't easy.",
  "The quick brown fox jumps over the lazy dog.",
  "THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG.",
  "Seven ways to draw a 7 pointed star.",
  "1, 11, 17, 71, 111, 1717 and 7.1",
];

/** The usual context for judging a pair:  `n` beside lowercase, `H` beside everything else. */
export function inContext(pair: string): string {
  const [a = "", b = ""] = [...pair];
  const side = (char: string, other: string) =>
    /\p{Ll}/u.test(char) ||
    (!/\p{L}|\p{N}/u.test(char) && /\p{Ll}/u.test(other))
      ? "n"
      : "H";
  return side(a, b) + a + b + side(b, a);
}
