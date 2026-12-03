import { z } from "zod";
import { WEEKDAYS } from "./opening-hours";

export const DAY_HOURS_SCHEMA = z.strictObject({
  monday: daySchema(),
  tuesday: daySchema(),
  wednesday: daySchema(),
  thursday: daySchema(),
  friday: daySchema(),
  saturday: daySchema(),
  sunday: daySchema(),
});

export type ParsedOpeningHours = z.infer<typeof DAY_HOURS_SCHEMA>;

function daySchema() {
  return z.strictObject({ closed: z.boolean(), open: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/u), close: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/u) });
}

export const WEEKDAY_KEYS = WEEKDAYS;
