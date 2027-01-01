/**
 * Keeps your place in the properties (the bottom right quadrant) when they're rebuilt.
 *
 * Selecting another component builds the whole panel again from scratch.  Without this, it
 * always went back to the top.  With this:
 *
 * * **If you were in a field,** the same field in the new panel gets the focus, at the same
 *   place on the screen.  "The same" means the same property, and in a schedule, the row
 *   closest in time.  A textarea keeps its height.
 * * **Otherwise,** the property nearest the top of the window stays where it is.
 * * **If nothing matches,** the panel starts at the top.
 *
 * It knows the panel only by its HTML:  each property, and each panel like "Text Frame" or a
 * project's own "Checks", is a `<fieldset>` with a `<legend>`.
 * @module
 */

// MARK: What the builders say

/**
 * The time each row stands for:  a keyframe's row in a schedule, or a sound clip's card.
 * A function, because the user can change the time without rebuilding the row.
 */
const rowTimes = new WeakMap<Element, () => number>();

/**
 * Say which time a row stands for, so a rebuilt panel can find the closest one.
 * @param row A row of a schedule, or anything else that repeats inside a property.
 * @param time The time now.  Only compared with other rows' times in the same property.
 */
export function setRowTime(row: Element, time: () => number): void {
  rowTimes.set(row, time);
}

/**
 * Say which property a section edits.  The legend isn't enough:  it can have a label of its own.
 * @param name The saved name, `info.description`.
 */
export function setSectionProperty(section: HTMLElement, name: string): void {
  section.dataset.property = name;
}

// MARK: Finding things

/** A property, or a panel like "Text Frame". */
type Item = { readonly key: string; readonly element: HTMLElement };

/** The fields that can keep the focus.  A button can't:  pressing it was the whole point. */
const FIELDS = "input, textarea, select";
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function isField(element: Element | null): element is Field {
  return element?.matches(FIELDS) ?? false;
}

/** What to call an item, so the same one can be found in another component's properties. */
function itemKey(element: HTMLElement): string {
  if (element.dataset.property !== undefined) {
    return `property:${element.dataset.property}`;
  }
  const legend = element.querySelector(":scope > legend");
  // Only the legend's own words, not its buttons'.  And not its numbers, which change:
  // "Sound Clips (3)" and "At the playhead:  1.25 s".
  const words = [...(legend?.childNodes ?? [])]
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent)
    .join(" ");
  return `panel:${words.replace(/\d+/g, "#").replace(/\s+/g, " ").trim()}`;
}

/** Every item in the panel, in order.  A project's panel can hold several, inside a `<div>`. */
function itemsIn(panel: HTMLElement): Item[] {
  return [...panel.querySelectorAll("fieldset")]
    .filter((element) => element.parentElement?.closest("fieldset") === panel)
    .map((element) => ({ key: itemKey(element), element }));
}

/** The rows of one item that have a time, in order. */
function rowsIn(item: HTMLElement): Element[] {
  return [...item.querySelectorAll("*")].filter((element) =>
    rowTimes.has(element),
  );
}

function rowOf(field: Element, item: HTMLElement): Element | undefined {
  for (
    let element: Element | null = field;
    element && element !== item;
    element = element.parentElement
  ) {
    if (rowTimes.has(element)) return element;
  }
  return undefined;
}

/** The smallest box that says which field this is:  its cell in a table's row, or the row, or the item. */
function boxOf(field: Element, scope: Element): Element {
  const cell = field.closest("td");
  return cell && scope.contains(cell) ? cell : scope;
}

function sameKind(a: FieldKind, b: Element): b is Field {
  return isField(b) && b.tagName === a.tagName && b.type === a.type;
}
type FieldKind = { readonly tagName: string; readonly type: string };

// MARK: Remembering

/** Everything needed to find a field again, after it's gone. */
type FieldPlace = FieldKind & {
  readonly itemKey: string;
  /** Undefined for a field that isn't in a row. */
  readonly row: { readonly time: number; readonly index: number } | undefined;
  /** Which column of the row, or undefined if the row isn't a table's. */
  readonly cellIndex: number | undefined;
  /** Which field within its cell, row or item. */
  readonly index: number;
  /** From the top of the window. */
  readonly top: number;
  readonly height: number;
  readonly value: string;
  /** The cursor, if this kind of field can say. */
  readonly selection: readonly [number, number] | undefined;
};

/** An item on screen, and how far its top was below the top of the window.  Negative if it started above. */
type ItemPlace = { readonly key: string; readonly top: number };

/** An item that starts above the window has to show at least this much of the window to be "near the top". */
const COVERS_ENOUGH = 0.25;

/** How much of an item to keep in sight, in pixels, when the new one is shorter than the old one. */
const KEEP_IN_SIGHT = 40;

/** Put the panel back where it was.  Call this once, after rebuilding. */
export type RestorePanelPosition = (options: {
  /** False to leave the focus alone and only scroll. */
  focus: boolean;
}) => void;

/** True if the user is typing somewhere, so nothing should take the focus away. */
function isTyping(element: Element | null): boolean {
  return (
    element?.matches(
      "textarea, [contenteditable], " +
        "input:not([type=checkbox], [type=radio], [type=range], [type=button])",
    ) ?? false
  );
}

export class PanelPosition {
  /**
   * The field in the panel that had the focus when the user pressed the mouse outside the panel.
   *
   * By the time a click on a component rebuilds the panel, the click has already taken the
   * focus away.  So look before the click does anything.
   */
  #beforeClick: Field | undefined;

  /**
   * @param scroller What scrolls.
   * @param panel What gets rebuilt, inside `scroller`.  Both stay; only the panel's contents change.
   */
  constructor(
    private readonly scroller: HTMLElement,
    private readonly panel: HTMLElement,
  ) {
    addEventListener(
      "pointerdown",
      ({ target }) => {
        // A press inside the panel, on one of its buttons, moves the focus on purpose.
        const outside = !(target instanceof Node && panel.contains(target));
        this.#beforeClick = outside ? this.#focusedField() : undefined;
      },
      { capture: true },
    );
    addEventListener("keydown", () => (this.#beforeClick = undefined), {
      capture: true,
    });
  }

  #focusedField(): Field | undefined {
    const active = document.activeElement;
    return isField(active) && this.panel.contains(active) ? active : undefined;
  }

  /** How far this element's top is below the top of the window. */
  #topOf(element: Element): number {
    const { scroller } = this;
    return (
      element.getBoundingClientRect().top -
      scroller.getBoundingClientRect().top -
      scroller.clientTop
    );
  }

  /** Scroll until this element's top is this far below the top of the window, or as close as it gets. */
  #scrollTo(element: Element, top: number): void {
    this.scroller.scrollTop += this.#topOf(element) - top;
  }

  /**
   * Call this just before rebuilding the panel.
   * @returns Call this just after.
   */
  remember(): RestorePanelPosition {
    let field = this.#focusedField();
    if (!field && !isTyping(document.activeElement)) {
      const before = this.#beforeClick;
      if (before && this.panel.contains(before)) field = before;
    }
    this.#beforeClick = undefined;
    const fieldPlace = field && this.#describeField(field);
    const itemPlaces = this.#describeItems();
    return ({ focus }) => {
      if (focus && fieldPlace && this.#restoreField(fieldPlace)) return;
      // With no match for the field itself, its property is the next best thing.
      const places = fieldPlace
        ? [
            ...itemPlaces.filter(({ key }) => key === fieldPlace.itemKey),
            ...itemPlaces,
          ]
        : itemPlaces;
      if (!this.#restoreItem(places)) this.scroller.scrollTop = 0;
    };
  }

  // MARK: Fields

  #describeField(field: Field): FieldPlace | undefined {
    const item = itemsIn(this.panel).find(({ element }) =>
      element.contains(field),
    );
    if (!item) return undefined;
    const row = rowOf(field, item.element);
    const box = boxOf(field, row ?? item.element);
    const hasCursor =
      !(field instanceof HTMLSelectElement) &&
      field.selectionStart !== null &&
      field.selectionEnd !== null;
    return {
      tagName: field.tagName,
      type: field.type,
      itemKey: item.key,
      row: row && {
        time: rowTimes.get(row)!(),
        index: rowsIn(item.element).indexOf(row),
      },
      cellIndex:
        box instanceof HTMLTableCellElement ? box.cellIndex : undefined,
      index: [...box.querySelectorAll(FIELDS)].indexOf(field),
      top: this.#topOf(field),
      height: field.offsetHeight,
      value: field.value,
      selection: hasCursor
        ? [field.selectionStart!, field.selectionEnd!]
        : undefined,
    };
  }

  #findField(place: FieldPlace): Field | undefined {
    const item = itemsIn(this.panel).find(({ key }) => key === place.itemKey);
    if (!item) return undefined;
    let scope: Element = item.element;
    if (place.row) {
      const { time, index } = place.row;
      const rows = rowsIn(item.element).map((row, i) => ({
        row,
        timeApart: Math.abs(rowTimes.get(row)!() - time),
        // Two rows can have the same time.
        indexApart: Math.abs(i - index),
      }));
      rows.sort(
        (a, b) => a.timeApart - b.timeApart || a.indexApart - b.indexApart,
      );
      // It might not be a schedule in this component.
      scope = rows[0]?.row ?? item.element;
    }
    const box =
      place.cellIndex === undefined
        ? scope
        : scope instanceof HTMLTableRowElement
          ? scope.cells[place.cellIndex]
          : undefined;
    const exact = box?.querySelectorAll(FIELDS)[place.index];
    if (exact && sameKind(place, exact)) return exact;
    // The property is arranged another way here, like a schedule instead of one value.
    // If there's only one field it could be, that's the one.
    const candidates = [...scope.querySelectorAll(FIELDS)].filter((candidate) =>
      sameKind(place, candidate),
    );
    return candidates.length === 1 ? (candidates[0] as Field) : undefined;
  }

  /** @returns False if there's no such field now. */
  #restoreField(place: FieldPlace): boolean {
    const field = this.#findField(place);
    if (!field || field.disabled) return false;
    if (field instanceof HTMLTextAreaElement) {
      field.style.height = `${place.height}px`;
      // `height` leaves out the padding and border, unless box-sizing says otherwise.
      const extra = field.offsetHeight - place.height;
      if (extra) field.style.height = `${place.height - extra}px`;
    }
    field.focus({ preventScroll: true });
    // The same value means the same component, rebuilt.  The cursor stays where it was.
    if (
      place.selection &&
      !(field instanceof HTMLSelectElement) &&
      field.value === place.value
    ) {
      field.setSelectionRange(...place.selection);
    }
    // Where it was, but all of it in sight.
    const lowest = this.scroller.clientHeight - field.offsetHeight;
    this.#scrollTo(field, Math.max(0, Math.min(place.top, lowest)));
    return true;
  }

  // MARK: Items

  /** The items on screen, starting with the one that's most clearly "near the top". */
  #describeItems(): ItemPlace[] {
    const windowHeight = this.scroller.clientHeight;
    const places: ItemPlace[] = [];
    /** Items with only their last few lines showing, at the top. */
    const leaving: ItemPlace[] = [];
    for (const { key, element } of itemsIn(this.panel)) {
      const top = this.#topOf(element);
      const bottom = top + element.offsetHeight;
      if (bottom <= 0 || top >= windowHeight) continue;
      const list =
        top < 0 && bottom < windowHeight * COVERS_ENOUGH ? leaving : places;
      list.push({ key, top });
    }
    return [...places, ...leaving];
  }

  /** @returns False if none of them are here now. */
  #restoreItem(places: readonly ItemPlace[]): boolean {
    const items = itemsIn(this.panel);
    for (const { key, top } of places) {
      const element = items.find((item) => item.key === key)?.element;
      if (!element) continue;
      // It may be shorter here than it was.  Then its end could be above the window.
      const inSight = top + element.offsetHeight >= KEEP_IN_SIGHT;
      this.#scrollTo(element, inSight ? top : 0);
      return true;
    }
    return false;
  }
}
