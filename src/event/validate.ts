import { EMAIL_RE } from '../input'
import { EmailPosterError, ErrorCode } from '../errors'
import type { EventPosterConfig } from './config'
import { normalizeAttendees, type CreateEventInput } from './input'

/** Accept ISO 8601 date-time (`YYYY-MM-DDTHH:mm...`) or ISO date (`YYYY-MM-DD`). */
const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/

const ONE_DAY_MS = 24 * 60 * 60 * 1000

function parseTimestamp(raw: string): number {
  if (!ISO_DATETIME_RE.test(raw.trim())) return Number.NaN
  return Date.parse(raw.trim())
}

/**
 * Semantic validation for calendar events beyond the Zod schema:
 *  - `start` and `end` are valid ISO date/times and `end` is after `start`
 *  - All-day duration >= 24 hours (Power Automate Create Event V4 requirement)
 *  - Attendee email format and total count cap
 *  - Recurrence consistency (`recurrenceEnd` XOR `numberOfOccurrences`,
 *    no recurrence modifiers when `recurrence` is `'none'`/omitted,
 *    `selectedDaysOfWeek` only for `'weekly'`)
 *  - Optional length limits
 */
export function validateEventInput(input: CreateEventInput, config: EventPosterConfig): void {
  const errors: string[] = []

  const startMs = parseTimestamp(input.start)
  const endMs = parseTimestamp(input.end)
  if (Number.isNaN(startMs)) errors.push(`invalid start date-time: ${input.start}`)
  if (Number.isNaN(endMs)) errors.push(`invalid end date-time: ${input.end}`)

  if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
    if (endMs <= startMs) {
      errors.push('end must be strictly after start')
    } else if (input.isAllDay && endMs - startMs < ONE_DAY_MS) {
      errors.push('all-day events must span at least 24 hours (Create Event V4 requirement)')
    }
  }

  const required = normalizeAttendees(input.requiredAttendees)
  const optional = normalizeAttendees(input.optionalAttendees)
  const resource = normalizeAttendees(input.resourceAttendees)
  const allAttendees = [...required, ...optional, ...resource]

  const maxAttendees = config.attendees.maxLength
  if (maxAttendees !== undefined && allAttendees.length > maxAttendees) {
    errors.push(`too many attendees (${allAttendees.length} > max ${maxAttendees})`)
  }
  for (const addr of allAttendees) {
    if (!EMAIL_RE.test(addr)) errors.push(`invalid attendee email: ${addr}`)
  }

  const recurrence = input.recurrence?.toLowerCase() ?? 'none'
  const hasRecurrenceEnd = input.recurrenceEnd !== undefined
  const hasOccurrences = input.numberOfOccurrences !== undefined
  const hasDays = input.selectedDaysOfWeek !== undefined && input.selectedDaysOfWeek.length > 0

  if (hasRecurrenceEnd && hasOccurrences) {
    errors.push('specify either recurrenceEnd or numberOfOccurrences — not both')
  }
  if (recurrence === 'none') {
    if (hasRecurrenceEnd) errors.push('recurrenceEnd requires recurrence other than "none"')
    if (hasOccurrences) errors.push('numberOfOccurrences requires recurrence other than "none"')
    if (hasDays) errors.push('selectedDaysOfWeek requires recurrence "weekly"')
  } else {
    if (hasDays && recurrence !== 'weekly') {
      errors.push('selectedDaysOfWeek is only valid when recurrence is "weekly"')
    }
    if (hasRecurrenceEnd && Number.isNaN(parseTimestamp(input.recurrenceEnd!))) {
      errors.push(`invalid recurrenceEnd date: ${input.recurrenceEnd}`)
    }
  }

  if (config.limits.maxLenSubject !== undefined && input.subject.length > config.limits.maxLenSubject) {
    errors.push(`subject too long (${input.subject.length} > ${config.limits.maxLenSubject})`)
  }
  if (
    config.limits.maxLenBody !== undefined &&
    input.body !== undefined &&
    input.body.length > config.limits.maxLenBody
  ) {
    errors.push(`body too long (${input.body.length} > ${config.limits.maxLenBody})`)
  }
  if (
    config.limits.maxLenLocation !== undefined &&
    input.location !== undefined &&
    input.location.length > config.limits.maxLenLocation
  ) {
    errors.push(`location too long (${input.location.length} > ${config.limits.maxLenLocation})`)
  }

  if (errors.length > 0) {
    throw new EmailPosterError('Event validation failed', {
      code: ErrorCode.VALIDATION_FAILED,
      detail: errors.join('; '),
    })
  }
}
