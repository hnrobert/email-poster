import { z } from 'zod'
import {
  EVENT_PRESETS,
  EVENT_PRESET_ALIASES,
  EventFieldMapSchema,
  resolveEventFieldMap,
  type EventFieldMap,
  type EventPresetName,
  type EventPosterConfig,
  type EventPosterConfigInput,
} from './config'

export const EVENT_INTERFACE_DEF_VERSION = 1

export const EventInterfaceDefSchema = z.object({
  $schema: z.string().optional(),
  version: z.literal(EVENT_INTERFACE_DEF_VERSION).default(EVENT_INTERFACE_DEF_VERSION),
  name: z.string().optional(),
  preset: z.literal('none').default('none'),
  fields: EventFieldMapSchema,
  calendarId: z.string().optional(),
  timeZone: z.string().optional(),
  extra: z.record(z.string(), z.unknown()).optional(),
  attendees: z.object({ serialize: z.enum(['semicolon', 'comma', 'array']) }).optional(),
})
export type EventInterfaceDef = z.infer<typeof EventInterfaceDefSchema>
export type EventInterfaceDefInput = z.input<typeof EventInterfaceDefSchema>

export type ImportedEventInterface = {
  preset: 'none'
  fields: EventFieldMap
  calendarId?: string
  timeZone?: string
  extra?: Record<string, unknown>
  attendees?: { serialize: 'semicolon' | 'comma' | 'array' }
}

/** Extract the effective event interface (full resolved map with `preset: 'none'`). */
export function exportEventInterface(
  config: Partial<EventPosterConfigInput> = {},
): EventInterfaceDef {
  const preset = config.preset ? EVENT_PRESET_ALIASES[config.preset] ?? config.preset : undefined
  const effective: EventFieldMap = {
    ...(preset ? EVENT_PRESETS[preset as EventPresetName] : EVENT_PRESETS.email_poster_create_event_full),
    ...(config.fields ?? {}),
  }
  return {
    version: EVENT_INTERFACE_DEF_VERSION,
    preset: 'none',
    fields: effective,
    ...(config.calendarId !== undefined ? { calendarId: config.calendarId } : {}),
    ...(config.timeZone !== undefined ? { timeZone: config.timeZone } : {}),
    ...(config.extra !== undefined ? { extra: config.extra } : {}),
    ...(config.attendees?.serialize
      ? { attendees: { serialize: config.attendees.serialize } }
      : {}),
  }
}

/** Reconstruct the event config subset from an EventInterfaceDef JSON. */
export function importEventInterface(json: unknown): ImportedEventInterface {
  const def = EventInterfaceDefSchema.parse(json)
  const out: ImportedEventInterface = { preset: 'none', fields: def.fields }
  if (def.calendarId !== undefined) out.calendarId = def.calendarId
  if (def.timeZone !== undefined) out.timeZone = def.timeZone
  if (def.extra !== undefined) out.extra = def.extra
  if (def.attendees) out.attendees = { serialize: def.attendees.serialize }
  return out
}

/**
 * Derived draft-07 JSON Schema describing the downstream calendar-event payload.
 * Can be pasted directly into a Power Automate `When a HTTP request is received`
 * trigger's Request Body JSON Schema.
 */
export function exportEventPayloadSchema(
  def: EventInterfaceDef | EventPosterConfig | Partial<EventPosterConfigInput> = {},
): Record<string, unknown> {
  let fm: EventFieldMap
  let attendeeMode: 'semicolon' | 'comma' | 'array' = 'semicolon'

  if (def && typeof def === 'object' && 'version' in def && 'fields' in def) {
    const d = def as EventInterfaceDef
    fm = d.fields
    if (d.attendees?.serialize) attendeeMode = d.attendees.serialize
  } else if (def && typeof def === 'object' && 'postUrl' in def) {
    const cfg = def as EventPosterConfig
    fm = resolveEventFieldMap(cfg)
    if (cfg.attendees?.serialize) attendeeMode = cfg.attendees.serialize
  } else {
    const partial = def as Partial<EventPosterConfigInput>
    const preset = partial.preset
      ? (EVENT_PRESET_ALIASES[partial.preset] ?? partial.preset)
      : undefined
    const base = preset
      ? EVENT_PRESETS[preset as EventPresetName]
      : EVENT_PRESETS.email_poster_create_event_full
    fm = { ...base, ...(partial.fields ?? {}) }
    if (partial.attendees?.serialize) attendeeMode = partial.attendees.serialize
  }

  const properties: Record<string, unknown> = {}
  const required: string[] = []
  const add = (key: string | undefined, schema: unknown, req = false): void => {
    if (!key) return
    properties[key] = schema
    if (req) required.push(key)
  }

  const attendeeSchema =
    attendeeMode === 'array'
      ? { type: 'array', items: { type: 'string' } }
      : { type: 'string' }

  add(fm.calendarId, { type: 'string' })
  add(fm.subject, { type: 'string' }, true)
  add(fm.start, { type: 'string' }, true)
  add(fm.end, { type: 'string' }, true)
  add(fm.timeZone, { type: 'string' })
  add(fm.body, { type: 'string' })
  add(fm.location, { type: 'string' })
  add(fm.requiredAttendees, attendeeSchema)
  add(fm.optionalAttendees, attendeeSchema)
  add(fm.resourceAttendees, attendeeSchema)
  add(fm.responseRequested, { type: 'boolean' })
  add(fm.isAllDay, { type: 'boolean' })
  add(fm.showAs, { type: 'string' })
  add(fm.importance, { type: 'string' })
  add(fm.sensitivity, { type: 'string' })
  add(fm.categories, { type: 'array', items: { type: 'string' } })
  add(fm.isReminderOn, { type: 'boolean' })
  add(fm.reminderMinutesBeforeStart, { type: 'integer' })
  add(fm.recurrence, { type: 'string' })
  add(fm.recurrenceEnd, { type: 'string' })
  add(fm.numberOfOccurrences, { type: 'integer' })
  add(fm.selectedDaysOfWeek, { type: 'array', items: { type: 'string' } })
  add(fm.isOnlineMeeting, { type: 'boolean' })
  add(fm.onlineMeetingProvider, { type: 'string' })

  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    properties,
    ...(required.length ? { required } : {}),
    additionalProperties: true,
  }
}
