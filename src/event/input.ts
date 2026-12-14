import { z } from 'zod'
import { normalizeRecipients, type RecipientInput } from '../input'

const Attendees = z.union([z.string(), z.array(z.string())])

export const EventRecurrenceSchema = z.enum([
  'none',
  'daily',
  'weekly',
  'monthly',
  'yearly',
  'None',
  'Daily',
  'Weekly',
  'Monthly',
  'Yearly',
])
export type EventRecurrence = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'
export type EventRecurrenceInput = z.infer<typeof EventRecurrenceSchema>

export const EventDayOfWeekSchema = z.enum([
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
])
export type EventDayOfWeek =
  | 'sunday'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
export type EventDayOfWeekInput = z.infer<typeof EventDayOfWeekSchema>

export const EventShowAsSchema = z.enum([
  'free',
  'tentative',
  'busy',
  'oof',
  'workingElsewhere',
  'unknown',
])
export type EventShowAs = z.infer<typeof EventShowAsSchema>

export const EventImportanceSchema = z.enum(['low', 'normal', 'high', 'Low', 'Normal', 'High'])
export type EventImportance = 'low' | 'normal' | 'high'
export type EventImportanceInput = z.infer<typeof EventImportanceSchema>

export const EventSensitivitySchema = z.enum([
  'normal',
  'personal',
  'private',
  'confidential',
  'Normal',
  'Personal',
  'Private',
  'Confidential',
])
export type EventSensitivity = 'normal' | 'personal' | 'private' | 'confidential'
export type EventSensitivityInput = z.infer<typeof EventSensitivitySchema>

export const OnlineMeetingProviderSchema = z.enum([
  'teamsForBusiness',
  'skypeForBusiness',
  'skypeForConsumer',
])
export type OnlineMeetingProvider = z.infer<typeof OnlineMeetingProviderSchema>

/**
 * Canonical calendar-event input contract covering every parameter of Power
 * Automate Office 365 Outlook `Create event (V4)` (`V4CalendarPostItem`), plus
 * optional Microsoft Graph `isOnlineMeeting` / `onlineMeetingProvider` fields
 * for Flows that branch to `Send an HTTP request` for Teams meeting links.
 */
export const CreateEventInputSchema = z.object({
  /** Target calendar ID. Overrides `config.calendarId` for this event only. */
  calendarId: z.string().min(1).optional(),
  /** Event subject / title (required). */
  subject: z.string().min(1),
  /** Event start time as ISO 8601 date-time string (e.g. `2026-12-21T14:00:00+08:00`). */
  start: z.string().min(1),
  /** Event end time as ISO 8601 date-time string (e.g. `2026-12-21T15:00:00+08:00`). */
  end: z.string().min(1),
  /** Event time zone (Windows display name or `'UTC'`). Overrides `config.timeZone`. */
  timeZone: z.string().min(1).optional(),
  /** Event description / body (HTML supported by Create Event V4). */
  body: z.string().optional(),
  /** Event location text. */
  location: z.string().optional(),
  /** Required attendee email address(es). */
  requiredAttendees: Attendees.optional(),
  /** Optional attendee email address(es). */
  optionalAttendees: Attendees.optional(),
  /** Resource (room / equipment) attendee email address(es). */
  resourceAttendees: Attendees.optional(),
  /** Whether the organizer requests accept/decline responses. */
  responseRequested: z.boolean().optional(),
  /** Set true for an all-day event (start/end must span at least 24 hours). */
  isAllDay: z.boolean().optional(),
  /** Free/busy status displayed on the calendar. */
  showAs: EventShowAsSchema.optional(),
  /** Event importance (`low` | `normal` | `high`). */
  importance: EventImportanceSchema.optional(),
  /** Event privacy / sensitivity (`normal` | `personal` | `private` | `confidential`). */
  sensitivity: EventSensitivitySchema.optional(),
  /** Outlook color category names. */
  categories: z.array(z.string().min(1)).optional(),
  /** Whether a reminder alert is enabled. */
  isReminderOn: z.boolean().optional(),
  /** Minutes before event start to trigger the reminder. */
  reminderMinutesBeforeStart: z.number().int().min(0).optional(),
  /** Recurrence pattern (`none` | `daily` | `weekly` | `monthly` | `yearly`). */
  recurrence: EventRecurrenceSchema.optional(),
  /** End date of the recurrence series (e.g. `2027-03-31`). Mutually exclusive with `numberOfOccurrences`. */
  recurrenceEnd: z.string().min(1).optional(),
  /** Number of times to repeat the event. Mutually exclusive with `recurrenceEnd`. */
  numberOfOccurrences: z.number().int().min(1).optional(),
  /** Days of week for weekly recurrence (normalized to lowercase in payload). */
  selectedDaysOfWeek: z.array(EventDayOfWeekSchema).optional(),
  /** Optional Graph extension: generate a Teams / online meeting link. */
  isOnlineMeeting: z.boolean().optional(),
  /** Optional Graph extension: online meeting provider (e.g. `teamsForBusiness`). */
  onlineMeetingProvider: OnlineMeetingProviderSchema.optional(),
})

export type CreateEventInput = z.input<typeof CreateEventInputSchema>
export type ParsedCreateEvent = z.output<typeof CreateEventInputSchema>

/** Normalize a list of attendee addresses (split/dedup/trim, matching recipients). */
export function normalizeAttendees(v: RecipientInput | undefined): string[] {
  if (v === undefined) return []
  const rawList = Array.isArray(v) ? v : v.split(/[;,]/).map((s) => s.trim())
  return normalizeRecipients(rawList)
}

/** Normalize days of week to deduplicated lowercase names required by Graph / V4. */
export function normalizeDaysOfWeek(
  days: EventDayOfWeekInput[] | undefined,
): EventDayOfWeek[] | undefined {
  if (!days || days.length === 0) return undefined
  const seen = new Set<EventDayOfWeek>()
  const out: EventDayOfWeek[] = []
  for (const d of days) {
    const lower = d.toLowerCase() as EventDayOfWeek
    if (seen.has(lower)) continue
    seen.add(lower)
    out.push(lower)
  }
  return out
}
