// MARK: Hold Previous

import { ShowOptions, Showable } from "../showable.ts";
import { Transition, InSeriesComponent } from "./in-series.ts";
import { ComponentWithLiveDuration } from "./live-duration.ts";
import { showError } from "./show-error.ts";
// Only for the links in the documentation comments.
import type { PaddingComponent } from "./in-parallel.ts";

/**
 * Display and hold the opening frame of the next component.
 *
 * This is a {@link Transition} and can only be used in an {@link InSeriesComponent}.
 * In other contexts you might consider a {@link PaddingComponent} as an alternative.
 */
export class HoldPreviousTransition
  extends ComponentWithLiveDuration
  implements Transition
{
  readonly registryKey: string;
  override readonly replaceableComponents = undefined;
  constructor(
    options: {
      description?: string;
      registryKey?: string;
      duration?: number;
    } = {},
  ) {
    super(options.description ?? "Hold Previous", options.duration ?? 1000);
    this.registryKey = options.registryKey ?? "Hold Previous";
  }
  override show(options: ShowOptions): void {
    showError(
      options.context,
      "A HoldPreviousTransition's parent must be an InSeriesComponent.",
    );
  }
  [InSeriesComponent.TRANSITION](
    options: ShowOptions,
    before: Showable | undefined,
    after: Showable | undefined,
  ): void {
    if (before) {
      before.show({ ...options, timeInMs: before.duration });
    }
  }
}

// MARK: Hold Next

/**
 * Display and hold the final frame of the next component.
 *
 * This is a {@link Transition} and can only be used in an {@link InSeriesComponent}.
 * In other contexts you might consider a {@link PaddingComponent} as an alternative.
 */
export class HoldNextTransition
  extends ComponentWithLiveDuration
  implements Transition
{
  readonly registryKey: string;
  override readonly replaceableComponents = undefined;
  constructor(
    options: {
      description?: string;
      registryKey?: string;
      duration?: number;
    } = {},
  ) {
    super(options.description ?? "Hold Next", options.duration ?? 1000);
    this.registryKey = options.registryKey ?? "Hold Next";
  }
  override show(options: ShowOptions): void {
    showError(
      options.context,
      "A HoldNextTransition's parent must be an InSeriesComponent.",
    );
  }
  [InSeriesComponent.TRANSITION](
    options: ShowOptions,
    before: Showable | undefined,
    after: Showable | undefined,
  ): void {
    if (after) {
      after.show({ ...options, timeInMs: 0 });
    }
  }
}
