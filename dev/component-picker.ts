import { componentRegistry } from "../src/slide-components/registry.ts";

/** Where the last choice for each purpose is remembered, so the next dialog starts there. */
const STORAGE_PREFIX = "componentPicker.last.";

function readLastChoice(purpose: string): string | undefined {
  try {
    return localStorage.getItem(STORAGE_PREFIX + purpose) ?? undefined;
  } catch {
    return undefined;
  }
}

function writeLastChoice(purpose: string, key: string): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + purpose, key);
  } catch {
    // Storage can be unavailable (private windows, blocked site data).  Remembering the
    // last choice is only a convenience.
  }
}

/**
 * Ask the user to choose a component from the registry.
 *
 * Shows a modal list of `choices` with the selected item's description beside it.
 * Typing searches the names and descriptions.  Arrow keys move the selection, Enter or a
 * double-click accepts, Escape cancels.
 *
 * @param options.title The action, e.g. "Insert New Child".
 * @param options.subtitle What it applies to, e.g. `Inside "Scene List"`.
 * @param options.purpose Which remembered choice to start from and update.
 * @param options.choices Registry keys, in display order.
 * @returns The chosen registry key, or undefined if the user cancelled.
 */
export function pickComponent(options: {
  title: string;
  subtitle: string;
  purpose: "insert" | "wrap";
  choices: readonly string[];
}): Promise<string | undefined> {
  const { title, subtitle, purpose, choices } = options;

  const dialog = document.createElement("dialog");
  dialog.className = "component-picker";
  dialog.style.cssText = "min-width:36em;padding:1em";

  const heading = document.createElement("h3");
  heading.style.margin = "0 0 0.2em 0";
  heading.textContent = title;

  const hint = document.createElement("div");
  hint.style.cssText =
    "margin-bottom:0.6em;font-size:0.85em;color:#555;font-style:italic";
  hint.textContent = subtitle;

  const search = document.createElement("input");
  search.type = "text";
  search.placeholder = "Search names and descriptions…";
  search.style.cssText = "width:100%;box-sizing:border-box;margin-bottom:0.6em";

  const body = document.createElement("div");
  body.style.cssText = "display:flex;gap:0.8em;margin-bottom:1em";

  const list = document.createElement("ul");
  list.tabIndex = 0;
  list.style.cssText =
    "list-style:none;padding:0;margin:0;min-width:14em;max-height:22em;overflow-y:auto;border:1px solid #ccc;border-radius:4px";

  const description = document.createElement("div");
  description.style.cssText =
    "flex:1;min-width:14em;max-width:22em;font-size:0.9em;line-height:1.4";

  body.append(list, description);

  const buttons = document.createElement("div");
  buttons.style.cssText = "display:flex;gap:0.5em;justify-content:flex-end";
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.textContent = "Cancel";
  const okBtn = document.createElement("button");
  okBtn.type = "button";
  okBtn.textContent = "OK";
  buttons.append(cancelBtn, okBtn);

  dialog.append(heading, hint, search, body, buttons);

  /** The name shown:  the registry entry's label, or else its key. */
  const labelOf = (key: string) => componentRegistry.get(key)?.label ?? key;
  const items = choices.map((key) => {
    const li = document.createElement("li");
    li.textContent = labelOf(key);
    li.style.cssText =
      "padding:0.35em 0.6em;cursor:pointer;border-bottom:1px solid #eee";
    list.append(li);
    return li;
  });

  /** Names only, also without their spaces, so "multitext" finds Multi Text. */
  const nameText = choices.map((key) => {
    const names = `${labelOf(key)} ${key}`;
    return `${names} ${names.replace(/\s+/g, "")}`.toLowerCase();
  });
  /** What each choice is searched by:  its name and its description. */
  const searchText = choices.map((key, i) =>
    `${nameText[i]} ${componentRegistry.get(key)?.description ?? ""}`.toLowerCase(),
  );
  /** The indices that match the search, in order. */
  let visible = choices.map((_, i) => i);

  let selectedIndex = -1;
  function select(index: number) {
    if (!visible.includes(index)) return;
    selectedIndex = index;
    items.forEach((li, i) => li.classList.toggle("selected", i === index));
    items[index].scrollIntoView({ block: "nearest" });
    const key = choices[index];
    const name = document.createElement("b");
    name.style.cssText = "font-style:italic;font-family:Bevan,Georgia,serif";
    name.textContent = labelOf(key);
    const text = document.createElement("p");
    text.style.margin = "0.4em 0 0 0";
    text.textContent =
      componentRegistry.get(key)?.description ?? "(No description yet.)";
    description.replaceChildren(name, text);
  }

  function accept() {
    if (!visible.includes(selectedIndex)) return;
    dialog.close(choices[selectedIndex]);
  }

  /** Move the selection `delta` places among the visible choices. */
  function move(delta: 1 | -1) {
    const at = visible.indexOf(selectedIndex);
    select(visible[at + delta] ?? visible[at] ?? visible[0]);
  }

  /** Every word typed must appear, as in the font picker. */
  function applySearch() {
    const terms = search.value
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    visible = [];
    items.forEach((li, i) => {
      const match = terms.every((term) => searchText[i].includes(term));
      li.hidden = !match;
      if (match) visible.push(i);
    });
    okBtn.disabled = visible.length === 0;
    if (visible.length === 0) {
      selectedIndex = -1;
      items.forEach((li) => li.classList.remove("selected"));
      description.textContent = "Nothing matches.";
    } else {
      // A name match beats a description match:  "multi text" should pick Multi Text, not Text,
      // whose description mentions MultiText and which comes first.
      const byName = visible.find((i) =>
        terms.every((term) => nameText[i].includes(term)),
      );
      if (byName !== undefined && terms.length > 0) select(byName);
      else if (!visible.includes(selectedIndex)) select(visible[0]);
    }
  }
  search.addEventListener("input", applySearch);

  items.forEach((li, i) => {
    li.addEventListener("click", () => select(i));
    li.addEventListener("dblclick", () => {
      select(i);
      accept();
    });
  });
  // The same keys in the list and in the search box.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      move(1);
      e.preventDefault();
    } else if (e.key === "ArrowUp") {
      move(-1);
      e.preventDefault();
    } else if (e.key === "Enter") {
      accept();
      e.preventDefault();
    }
  };
  list.addEventListener("keydown", onKeyDown);
  search.addEventListener("keydown", onKeyDown);
  okBtn.addEventListener("click", accept);
  cancelBtn.addEventListener("click", () => dialog.close(""));
  okBtn.disabled = choices.length === 0;

  const remembered = readLastChoice(purpose);
  const startAt = remembered === undefined ? -1 : choices.indexOf(remembered);
  select(startAt >= 0 ? startAt : 0);

  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      const key = dialog.returnValue || undefined;
      if (key !== undefined) writeLastChoice(purpose, key);
      dialog.remove();
      resolve(key);
    });
    document.body.append(dialog);
    dialog.showModal();
    // Ready to type.  The arrows and Enter work from here too.
    search.focus();
  });
}
