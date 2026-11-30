/**
 * Fail the build if the library's math, or its main entry, can't load in plain Node.
 *
 * Projects use PathShape and the Fourier math in Node scripts, where there's no DOMMatrix and
 * no canvas.  A module that touches the browser while it loads, say by building a font or
 * running a self-test, breaks every module that imports it.  Do that work on first use instead.
 *
 * Runs on dist/, so it comes after tsc.
 */

import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const dist = join(
  resolve(dirname(fileURLToPath(import.meta.url)), ".."),
  "dist",
);

const modules = [
  "src/glib/path-shape.js",
  "src/peano-fourier/fourier-shared.js",
  "lib/index.js",
];

const problems = [];
for (const module of modules) {
  try {
    await import(pathToFileURL(join(dist, module)).href);
  } catch (error) {
    const where = String(error?.stack ?? "")
      .split("\n")
      .find((line) => line.includes("/dist/"));
    problems.push(
      `${module}:  ${error?.message ?? error}\n    ${where?.trim() ?? ""}`,
    );
  }
}

if (problems.length) {
  console.error(
    "These modules can't load in Node.  Something touches the browser as it loads:\n",
  );
  for (const problem of problems) console.error("  " + problem);
  process.exit(1);
}
