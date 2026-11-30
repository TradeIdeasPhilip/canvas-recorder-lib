import { Showable, ShowOptions } from "../showable.ts";
import { TimedKeyframe } from "../interpolate.ts";
import { ReadOnlyRect } from "phil-lib/misc";
import {
  ColorScheduleInfo,
  RectangleScheduleInfo,
} from "../schedule-helper.ts";

/**
 * Standard registry component: a filled rectangle with an editable color and
 * position/size schedule.
 */
export class RectangleComponent implements Showable {
  readonly registryKey: string;
  readonly colorSchedule = new ColorScheduleInfo("Color", "cyan");
  readonly rectSchedule = new RectangleScheduleInfo("Rect", {
    x: 2,
    y: 2,
    width: 6,
    height: 4,
  });
  readonly schedules = [this.colorSchedule, this.rectSchedule] as const;
  readonly description: string;
  readonly duration = 0;
  constructor(
    initialValues: {
      description?: string;
      registryKey?: string;
      color?: string | readonly TimedKeyframe<string>[];
      rect?: ReadOnlyRect | readonly TimedKeyframe<ReadOnlyRect>[];
    } = {},
  ) {
    this.registryKey = initialValues.registryKey ?? "Rectangle";
    this.description = initialValues.description ?? "Rectangle";
    if (initialValues.color !== undefined)
      this.colorSchedule.set(initialValues.color);
    if (initialValues.rect !== undefined)
      this.rectSchedule.set(initialValues.rect);
  }
  show({ context, timeInMs }: ShowOptions) {
    const color = this.colorSchedule.at(timeInMs);
    const rect = this.rectSchedule.at(timeInMs);
    context.fillStyle = color;
    context.fillRect(rect.x, rect.y, rect.width, rect.height);
  }
}
