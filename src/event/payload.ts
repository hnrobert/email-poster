import type { EventFieldMap, EventPosterConfig } from './config'
import { resolveEventFieldMap } from './config'
import {
  normalizeAttendees,
  normalizeDaysOfWeek,
  type CreateEventInput,
} from './input'
import type { RecipientInput } from '../input'

type AttendeeMode = 'semicolon' | 'comma' | 'array'

function serializeAttendees(
  v: RecipientInput | undefined,
  mode: AttendeeMode,
): string | string[] | undefined {
  const arr = normalizeAttendees(v)
  if (arr.length === 0) return undefined
  if (mode === 'array') return arr
  return arr.join(mode === 'semicolon' ? '; ' : ', ')
}

/**
 * Build the downstream calendar-event JSON payload from a logical event input
 * and resolved `EventFieldMap`. Pure and browser-safe (no `node:` imports).
 */
export function buildEventPayload(
  input: CreateEventInput,
  config: EventPosterConfig,
): Record<string, unknown> {
  const fm: EventFieldMap = resolveEventFieldMap(config)
  const mode = config.attendees.serialize

  // Start from static `extra`; mapped fields override on collision.
  const payload: Record<string, unknown> = { ...(config.extra ?? {}) }

  const put = (key: string | undefined, value: unknown): void => {
    if (key && value !== undefined) payload[key] = value
  }

  const calendarId = input.calendarId ?? config.calendarId
  const timeZone = input.timeZone ?? config.timeZone

  put(fm.calendarId, calendarId)
  put(fm.subject, input.subject)
  put(fm.start, input.start)
  put(fm.end, input.end)
  put(fm.timeZone, timeZone)
  put(fm.body, input.body)
  put(fm.location, input.location)

  put(fm.requiredAttendees, serializeAttendees(input.requiredAttendees, mode))
  put(fm.optionalAttendees, serializeAttendees(input.optionalAttendees, mode))
  put(fm.resourceAttendees, serializeAttendees(input.resourceAttendees, mode))
  put(fm.responseRequested, input.responseRequested)

  put(fm.isAllDay, input.isAllDay)
  put(fm.showAs, input.showAs)
  put(fm.importance, input.importance?.toLowerCase())
  put(fm.sensitivity, input.sensitivity?.toLowerCase())
  if (fm.categories && input.categories && input.categories.length > 0) {
    payload[fm.categories] = input.categories
  }

  put(fm.isReminderOn, input.isReminderOn)
  put(fm.reminderMinutesBeforeStart, input.reminderMinutesBeforeStart)

  const recurrence = input.recurrence?.toLowerCase()
  put(fm.recurrence, recurrence)
  put(fm.recurrenceEnd, input.recurrenceEnd)
  put(fm.numberOfOccurrences, input.numberOfOccurrences)
  put(fm.selectedDaysOfWeek, normalizeDaysOfWeek(input.selectedDaysOfWeek))

  put(fm.isOnlineMeeting, input.isOnlineMeeting)
  put(fm.onlineMeetingProvider, input.onlineMeetingProvider)

  return payload
}
