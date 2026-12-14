/**
 * The kerning lab (kerning.html):  the settings, one pair up close, a text tester, and a sheet of
 * pairs.  The algorithm is in auto-kern.ts.  The settings and overrides are saved in this browser,
 * and the video (kerning-video.html) reads the same ones.
 * @module
 */

import {
  AutoKerner,
  DEFAULT_SETTINGS,
  type KerningSettings,
  loadOverrides,
  loadSettings,
  pairKey,
  type PairKern,
  type PairRule,
  saveOverrides,
  saveSettings,
  SETTING_INFO,
} from "./auto-kern.ts";
import {
  DIAGRAM_COLORS,
  drawLine,
  drawPairDiagram,
  formatEm,
  RULE_COLORS,
} from "./draw.ts";
import {
  COMMON_PAIRS,
  inContext,
  MATH_PAIRS,
  SAMPLE_TEXTS,
  SHEET_CHARACTERS,
  TROUBLE_PAIRS,
} from "./pair-lists.ts";

// MARK: State

function byId<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new Error(`#${id} is missing, or isn't a ${type.name}.`);
  }
  return element;
}

let settings = loadSettings();
const overrides = loadOverrides();
let kerner = new AutoKerner(settings, overrides);
/** The pair in the inspector, as two characters. */
let selected = "To";
/** The sheet's pairs, in the order shown. */
let sheetPairs: string[] = [];

/** How far ← and → move a pair, in em.  Shift:  5 times as far. */
const NUDGE = 0.005;
/** The flicker's half period, in ms. */
const FLICKER_MS = 700;
/** The text tester's text, kept across reloads. */
const TEXT_KEY = "kerning-lab-text";

const RULE_ORDER: readonly PairRule[] = [
  "floor",
  "tighten cap",
  "area",
  "loosen cap",
  "ignored",
  "no shared heights",
];

/** Rebuild the kerner on the next frame, after a setting changes. */
let recomputePending = false;
function recompute() {
  if (recomputePending) return;
  recomputePending = true;
  requestAnimationFrame(() => {
    recomputePending = false;
    kerner = new AutoKerner(settings, overrides);
    renderAll();
  });
}

function renderAll() {
  const start = performance.now();
  renderSheet();
  const sheetMs = performance.now() - start;
  renderInspector();
  textDirty = true;
  timing.textContent = `Sheet:  ${sheetPairs.length} pairs drawn in ${Math.round(sheetMs)} ms.`;
}

// MARK: Settings

const sliders = byId("sliders", HTMLDivElement);
const timing = byId("timing", HTMLSpanElement);
const sliderUpdaters: (() => void)[] = [];

for (const key of Object.keys(SETTING_INFO) as (keyof KerningSettings)[]) {
  const info = SETTING_INFO[key];
  const label = document.createElement("label");
  label.textContent = info.label;
  label.title = info.help;
  const range = document.createElement("input");
  range.type = "range";
  range.min = String(info.min);
  range.max = String(info.max);
  range.step = String(info.step);
  range.title = info.help;
  const output = document.createElement("output");
  const update = () => {
    range.value = String(settings[key]);
    const digits = info.step < 0.01 ? 3 : info.step < 1 ? 2 : 0;
    output.textContent = `${settings[key].toFixed(digits)} ${info.unit}`;
  };
  range.addEventListener("input", () => {
    settings = { ...settings, [key]: range.valueAsNumber };
    saveSettings(settings);
    update();
    recompute();
  });
  update();
  sliderUpdaters.push(update);
  sliders.append(label, range, output);
}

byId("defaultsBtn", HTMLButtonElement).addEventListener("click", () => {
  settings = DEFAULT_SETTINGS;
  saveSettings(settings);
  sliderUpdaters.forEach((update) => update());
  recompute();
});

// MARK: Canvases

/**
 * Size a canvas to its CSS width and the given CSS height, at the screen's resolution.
 * @returns The context, in CSS pixels.
 */
function prepareCanvas(
  canvas: HTMLCanvasElement,
  cssHeight: number,
): CanvasRenderingContext2D {
  const ratio = window.devicePixelRatio || 1;
  const cssWidth = canvas.clientWidth || 300;
  canvas.style.height = `${cssHeight}px`;
  const width = Math.round(cssWidth * ratio);
  const height = Math.round(cssHeight * ratio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, cssWidth, cssHeight);
  return context;
}

// MARK: Inspector

const inspectorTitle = byId("inspectorTitle", HTMLHeadingElement);
const pairCanvas = byId("pairCanvas", HTMLCanvasElement);
const pairText = byId("pairText", HTMLDivElement);
const overridesText = byId("overridesText", HTMLPreElement);

function ruleSpan(rule: PairRule): string {
  return `<span class="tag" style="background:${RULE_COLORS[rule]}"></span>${rule}`;
}

/** A pair's two characters, or undefined. */
function split(pair: string): [string, string] | undefined {
  const chars = [...pair];
  return chars.length === 2 ? [chars[0]!, chars[1]!] : undefined;
}

function renderInspector() {
  const chars = split(selected);
  const pair = chars && kerner.pair(...chars);
  inspectorTitle.textContent = `Pair:  ${selected}`;
  const context = prepareCanvas(pairCanvas, 280);
  const width = pairCanvas.clientWidth;
  if (!pair) {
    pairText.textContent = "The font doesn't have both of these.";
    return;
  }
  const A = kerner.profile(pair.a)!;
  const B = kerner.profile(pair.b)!;
  const left = Math.min(A.minLeft, 0) - 0.2;
  const right =
    Math.max(pair.usual, pair.placed) + Math.max(B.maxRight, 0) + 0.2;
  const size = Math.min(280 / 1.95, (width - 16) / (right - left));
  drawPairDiagram(context, kerner, pair, {
    x: (width - (right - left) * size) / 2 - left * size,
    baseline: 1.38 * size,
    size,
    amount: 1,
    hairline: 1,
  });
  const sw = kerner.strokeWidth;
  const { settings } = kerner;
  const closest = kerner.closest(pair.a, pair.b, pair.placed);
  const lines = [
    `<b>Kerning ${formatEm(pair.kern)} em</b> (${formatEm(pair.kern / sw, 2)} stroke widths), from ${ruleSpan(pair.rule)}${pair.override ? ", plus your override" : ""}.`,
    Number.isNaN(pair.model)
      ? "No heights where both have ink, so their boxes stay the usual distance apart."
      : `Area model ${formatEm(pair.model)} em, × strength ${settings.strength} = ${formatEm(pair.model * settings.strength)}.  Caps:  −${settings.maxTighten} to +${settings.maxLoosen}.`,
    pair.floorAt === -Infinity
      ? "Floor:  these two can't meet."
      : `Floor:  ${formatEm(pair.floorAt - pair.usual)} em or more, for ${settings.minClearance} stroke widths of clearance.`,
    closest
      ? `Closest ink:  ${(closest.distance / sw).toFixed(2)} stroke widths (${closest.distance.toFixed(3)} em), the red line.`
      : "",
    pair.override
      ? `Your override:  ${formatEm(pair.override)} em, on top of ${formatEm(pair.auto)}.`
      : "No override.",
    `<span style="color:${DIAGRAM_COLORS.left}">a's edge</span> and <span style="color:${DIAGRAM_COLORS.right}">b's edge</span>, as the area model sees them.  It averages the <span style="color:#ffeb3b">yellow gap</span> across the zone, the light band.  Gray:  b today.`,
  ];
  pairText.innerHTML = lines
    .filter((line) => line)
    .map((line) => `<div>${line}</div>`)
    .join("");
  renderOverrides();
}

function renderOverrides() {
  overridesText.textContent =
    overrides.size === 0
      ? "None yet.  Select a pair and press ← or →."
      : [...overrides]
          .map(([pair, value]) => `${pair}  ${formatEm(value)}`)
          .join("\n");
}

function nudge(delta: number) {
  const key = selected;
  const value = Math.round(((overrides.get(key) ?? 0) + delta) * 1000) / 1000;
  if (value === 0) overrides.delete(key);
  else overrides.set(key, value);
  saveOverrides(overrides);
  renderAll();
}

byId("tighterBtn", HTMLButtonElement).addEventListener("click", (event) =>
  nudge(-NUDGE * (event.shiftKey ? 5 : 1)),
);
byId("looserBtn", HTMLButtonElement).addEventListener("click", (event) =>
  nudge(NUDGE * (event.shiftKey ? 5 : 1)),
);
byId("clearOverrideBtn", HTMLButtonElement).addEventListener("click", () => {
  overrides.delete(selected);
  saveOverrides(overrides);
  renderAll();
});
byId("clearAllBtn", HTMLButtonElement).addEventListener("click", () => {
  if (overrides.size === 0) return;
  overrides.clear();
  saveOverrides(overrides);
  renderAll();
});

const copyStatus = byId("copyStatus", HTMLSpanElement);
byId("copyBtn", HTMLButtonElement).addEventListener("click", async () => {
  const date = new Date().toISOString().slice(0, 10);
  const text = [
    `/** From the kerning lab, ${date}. */`,
    `export const KERNING_SETTINGS = ${JSON.stringify(settings, undefined, 2)};`,
    "",
    "/** Hand corrections, in em, on top of the automatic kerning. */",
    "export const KERNING_OVERRIDES: Readonly<Record<string, number>> = {",
    ...[...overrides].map(
      ([pair, value]) => `  ${JSON.stringify(pair)}: ${value},`,
    ),
    "};",
    "",
  ].join("\n");
  try {
    await navigator.clipboard.writeText(text);
    copyStatus.textContent = "Copied.";
  } catch {
    copyStatus.textContent = "Couldn't reach the clipboard.";
  }
  setTimeout(() => (copyStatus.textContent = ""), 2500);
});

// MARK: Text

const textInput = byId("textInput", HTMLInputElement);
const sampleSelect = byId("sampleSelect", HTMLSelectElement);
const flickerCheckbox = byId("flickerCheckbox", HTMLInputElement);
const marksCheckbox = byId("marksCheckbox", HTMLInputElement);
const textCanvas = byId("textCanvas", HTMLCanvasElement);
const legend = byId("legend", HTMLSpanElement);

legend.innerHTML = RULE_ORDER.map(
  (rule) => `<span>${ruleSpan(rule)}</span>`,
).join("");

try {
  textInput.value = localStorage.getItem(TEXT_KEY) ?? SAMPLE_TEXTS[0]!;
} catch {
  textInput.value = SAMPLE_TEXTS[0]!;
}
{
  const placeholder = document.createElement("option");
  placeholder.textContent = "Samples…";
  placeholder.value = "";
  placeholder.disabled = true;
  sampleSelect.append(placeholder);
}
for (const sample of SAMPLE_TEXTS) {
  const option = document.createElement("option");
  option.textContent = sample;
  sampleSelect.append(option);
}
sampleSelect.value = "";
sampleSelect.addEventListener("input", () => {
  textInput.value = sampleSelect.value;
  sampleSelect.value = "";
  textInput.dispatchEvent(new Event("input"));
});
textInput.addEventListener("input", () => {
  try {
    localStorage.setItem(TEXT_KEY, textInput.value);
  } catch {
    // Not saved, but it still works.
  }
  textDirty = true;
});
marksCheckbox.addEventListener("input", () => (textDirty = true));
flickerCheckbox.addEventListener("input", () => (textDirty = true));

let textDirty = true;
let lastPhase = -1;
/** Where the kerned line's pairs are, for clicks:  each gap's x in CSS pixels, and its pair. */
let clickTargets: { x: number; pair: string }[] = [];
/** The kerned line's top and bottom, in CSS pixels. */
let kernedRow = { top: 0, bottom: 0 };

function renderText() {
  const phase = flickerCheckbox.checked
    ? Math.floor(performance.now() / FLICKER_MS) % 2
    : 1;
  if (!textDirty && phase === lastPhase) return;
  textDirty = false;
  lastPhase = phase;
  const text = textInput.value;
  const width = textCanvas.clientWidth || 600;
  const labelWidth = 64;
  const today = kerner.layout(text, 0);
  const size = Math.max(
    8,
    Math.min(64, (width - labelWidth - 16) / Math.max(today.width, 1)),
  );
  const rowHeight = size * 2;
  const context = prepareCanvas(textCanvas, rowHeight * 3 + 8);
  const rows = [
    { label: "today", amount: 0, color: "#bdbdbd" },
    { label: "kerned", amount: 1, color: "white" },
    {
      label: phase ? "kerned" : "today",
      amount: phase,
      color: phase ? "white" : "#bdbdbd",
    },
  ];
  context.font = "13px system-ui, sans-serif";
  rows.forEach((row, index) => {
    const baseline = index * rowHeight + size * 1.35 + 4;
    context.fillStyle = index === 2 ? (phase ? "#81c784" : "#bdbdbd") : "#888";
    context.fillText(
      index === 2 ? `⇄ ${row.label}` : row.label,
      6,
      baseline - size * 0.25,
    );
    drawLine(context, kerner, text, {
      x: labelWidth,
      baseline,
      size,
      amount: row.amount,
      color: row.color,
    });
    if (index === 1) {
      kernedRow = {
        top: baseline - size * 1.2,
        bottom: baseline + size * 0.6,
      };
      clickTargets = [];
      const { letters } = kerner.layout(text, 1);
      const markY = baseline + size * 0.42;
      if (marksCheckbox.checked) {
        context.fillStyle = "#333";
        context.fillRect(labelWidth, markY - 0.5, today.width * size, 1);
      }
      for (let i = 1; i < letters.length; i++) {
        const letter = letters[i]!;
        const before = letters[i - 1]!;
        const pair = kerner.pair(before.char, letter.char);
        // After a space, a pair isn't kerned.
        if (!pair || letter.kern !== pair.kern) continue;
        const advance = kerner.font.getChar(before.char)?.advance ?? 0;
        const gapX = labelWidth + ((before.x + advance + letter.x) / 2) * size;
        clickTargets.push({ x: gapX, pair: pairKey(pair.a, pair.b) });
        if (marksCheckbox.checked && Math.abs(pair.kern) > 0.0005) {
          const barWidth = Math.max(1, Math.abs(pair.kern) * size);
          context.fillStyle = RULE_COLORS[pair.rule];
          context.fillRect(
            gapX - barWidth / 2,
            pair.kern < 0 ? markY - 5 : markY + 1,
            barWidth,
            4,
          );
        }
      }
    }
  });
}

textCanvas.addEventListener("click", (event) => {
  const rect = textCanvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  if (y < kernedRow.top || y > kernedRow.bottom) return;
  let best: { x: number; pair: string } | undefined;
  for (const target of clickTargets) {
    if (!best || Math.abs(target.x - x) < Math.abs(best.x - x)) best = target;
  }
  if (best) select(best.pair);
});

function animate() {
  renderText();
  requestAnimationFrame(animate);
}

// MARK: Sheet

const listSelect = byId("listSelect", HTMLSelectElement);
const sortSelect = byId("sortSelect", HTMLSelectElement);
const contextCheckbox = byId("contextCheckbox", HTMLInputElement);
const sheetSummary = byId("sheetSummary", HTMLSpanElement);
const tiles = byId("tiles", HTMLDivElement);

for (const control of [listSelect, sortSelect, contextCheckbox]) {
  control.addEventListener("input", () => renderAll());
}

/** How many pairs the generated lists show. */
const SHEET_LIMIT = 150;

function sheetList(): string[] {
  switch (listSelect.value) {
    case "math":
      return MATH_PAIRS;
    case "common":
      return COMMON_PAIRS.slice(0, SHEET_LIMIT);
    case "overrides":
      return [...overrides.keys()];
    case "biggest": {
      const chars = [...SHEET_CHARACTERS];
      const all: PairKern[] = [];
      for (const a of chars) {
        for (const b of chars) {
          const pair = kerner.pair(a, b);
          if (pair) all.push(pair);
        }
      }
      return all
        .sort((x, y) => Math.abs(y.kern) - Math.abs(x.kern))
        .slice(0, SHEET_LIMIT)
        .map((pair) => pairKey(pair.a, pair.b));
    }
    default:
      return TROUBLE_PAIRS;
  }
}

function renderSheet() {
  const kerned = sheetList().flatMap((key) => {
    const chars = split(key);
    const pair = chars && kerner.pair(...chars);
    return pair ? [{ key, pair }] : [];
  });
  switch (sortSelect.value) {
    case "kern":
      kerned.sort((x, y) => x.pair.kern - y.pair.kern);
      break;
    case "loosest":
      kerned.sort((x, y) => y.pair.kern - x.pair.kern);
      break;
    case "rule":
      kerned.sort(
        (x, y) =>
          RULE_ORDER.indexOf(x.pair.rule) - RULE_ORDER.indexOf(y.pair.rule) ||
          x.pair.kern - y.pair.kern,
      );
      break;
  }
  sheetPairs = kerned.map(({ key }) => key);
  const counts = new Map<PairRule, number>();
  for (const { pair } of kerned) {
    counts.set(pair.rule, (counts.get(pair.rule) ?? 0) + 1);
  }
  sheetSummary.innerHTML =
    `${kerned.length} pairs:  ` +
    RULE_ORDER.filter((rule) => counts.has(rule))
      .map((rule) => `${ruleSpan(rule)} ${counts.get(rule)}`)
      .join(", ");

  tiles.replaceChildren();
  const height = 92;
  let tileWidth = 0;
  for (const { key, pair } of kerned) {
    const tile = document.createElement("div");
    tile.className = key === selected ? "tile selected" : "tile";
    tile.dataset.pair = key;
    const canvas = document.createElement("canvas");
    const caption = document.createElement("div");
    caption.className = "caption";
    const name = document.createElement("span");
    name.textContent = key + (pair.override ? " ✎" : "");
    const value = document.createElement("span");
    value.innerHTML = `<span class="tag" style="background:${RULE_COLORS[pair.rule]}" title="${pair.rule}"></span>${formatEm(pair.kern)}`;
    caption.append(name, value);
    tile.append(canvas, caption);
    tile.title = `${key}:  ${pair.rule}, ${formatEm(pair.kern)} em`;
    tile.addEventListener("click", () => select(key));
    tiles.append(tile);
    tileWidth ||= canvas.clientWidth;
    const context = prepareCanvas(canvas, height);
    const text = contextCheckbox.checked ? inContext(key) : key;
    const widthEm = Math.max(
      kerner.layout(text, 0).width,
      kerner.layout(text, 1).width,
    );
    const size = Math.min(height / 2 / 1.6, (tileWidth - 14) / widthEm);
    for (const [row, amount, color] of [
      [0, 0, "#9e9e9e"],
      [1, 1, "white"],
    ] as const) {
      drawLine(context, kerner, text, {
        x: tileWidth / 2,
        baseline: row * (height / 2) + size * 1.2 + 2,
        size,
        amount,
        color,
        align: "center",
      });
    }
  }
}

/** Show `pair` in the inspector, and mark its tile. */
function select(pair: string) {
  selected = pair;
  for (const tile of tiles.children) {
    if (tile instanceof HTMLElement) {
      tile.classList.toggle("selected", tile.dataset.pair === pair);
    }
  }
  renderInspector();
}

// MARK: Keys

document.addEventListener("keydown", (event) => {
  const target = event.target;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLTextAreaElement ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey
  ) {
    return;
  }
  const step = event.shiftKey ? 5 : 1;
  switch (event.key) {
    case "ArrowLeft":
      nudge(-NUDGE * step);
      break;
    case "ArrowRight":
      nudge(NUDGE * step);
      break;
    case "[":
    case "]": {
      if (sheetPairs.length === 0) return;
      const index = sheetPairs.indexOf(selected);
      const next =
        index < 0
          ? 0
          : (index + (event.key === "]" ? 1 : -1) + sheetPairs.length) %
            sheetPairs.length;
      select(sheetPairs[next]!);
      tiles.children[next]?.scrollIntoView({ block: "nearest" });
      break;
    }
    case "f":
    case "F":
      flickerCheckbox.checked = !flickerCheckbox.checked;
      textDirty = true;
      break;
    default:
      return;
  }
  event.preventDefault();
});

window.addEventListener("resize", () => renderAll());

renderAll();
animate();
