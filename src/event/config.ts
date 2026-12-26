import { z } from 'zod'
import { RetryConfigSchema, UrlGuardSchema } from '../config'

/**
 * Declarative field map for calendar events: logical Create Event (V4) field →
 * downstream webhook JSON key.
 */
export const EventFieldMapSchema = z.object({
  calendarId: z.string().optional(),
  subject: z.string().optional(),
  start: z.string().optional(),
  end: z.string().optional(),
  timeZone: z.string().optional(),
  body: z.string().optional(),
  location: z.string().optional(),
  requiredAttendees: z.string().optional(),
  optionalAttendees: z.string().optional(),
  resourceAttendees: z.string().optional(),
  responseRequested: z.string().optional(),
  isAllDay: z.string().optional(),
  showAs: z.string().optional(),
  importance: z.string().optional(),
  sensitivity: z.string().optional(),
  categories: z.string().optional(),
  isReminderOn: z.string().optional(),
  reminderMinutesBeforeStart: z.string().optional(),
  recurrence: z.string().optional(),
  recurrenceEnd: z.string().optional(),
  numberOfOccurrences: z.string().optional(),
  selectedDaysOfWeek: z.string().optional(),
  isOnlineMeeting: z.string().optional(),
  onlineMeetingProvider: z.string().optional(),
})
export type EventFieldMap = z.infer<typeof EventFieldMapSchema>

/**
 * Built-in calendar event payload presets.
 * `email_poster_create_event_full` maps every Power Automate `Create event (V4)`
 * field plus optional online-meeting fields.
 */
export const EVENT_PRESETS = {
  /** No preset base — `fields` is the complete, authoritative map. */
  none: {},
  /** Email Poster · Create Event: complete Power Automate Create Event (V4) webhook shape. */
  email_poster_create_event_full: {
    calendarId: 'calendarId',
    subject: 'subject',
    start: 'start',
    end: 'end',
    timeZone: 'timeZone',
    body: 'body',
    location: 'location',
    requiredAttendees: 'requiredAttendees',
    optionalAttendees: 'optionalAttendees',
    resourceAttendees: 'resourceAttendees',
    responseRequested: 'responseRequested',
    isAllDay: 'isAllDay',
    showAs: 'showAs',
    importance: 'importance',
    sensitivity: 'sensitivity',
    categories: 'categories',
    isReminderOn: 'isReminderOn',
    reminderMinutesBeforeStart: 'reminderMinutesBeforeStart',
    recurrence: 'recurrence',
    recurrenceEnd: 'recurrenceEnd',
    numberOfOccurrences: 'numberOfOccurrences',
    selectedDaysOfWeek: 'selectedDaysOfWeek',
    isOnlineMeeting: 'isOnlineMeeting',
    onlineMeetingProvider: 'onlineMeetingProvider',
  },
} as const satisfies Record<string, EventFieldMap>

export type EventPresetName = keyof typeof EVENT_PRESETS

/** Preset ids from before the Email Poster rename. Deprecated, but still accepted. */
export const EVENT_PRESET_ALIASES: Record<string, EventPresetName> = {
  custom_event_example_full: 'email_poster_create_event_full',
}

export const EventPosterConfigSchema = z.object({
  /** Downstream calendar webhook URL. */
  postUrl: z.string().url(),
  /** Select a built-in event field-map preset. Overridden/extended by `fields`. Deprecated alias ids in `EVENT_PRESET_ALIASES` are accepted and normalized. */
  preset: z
    .string()
    .transform((v) => EVENT_PRESET_ALIASES[v] ?? v)
    .pipe(z.enum(['none', 'email_poster_create_event_full']))
    .optional(),
  /** Override or extend the chosen preset's field map. */
  fields: EventFieldMapSchema.optional(),
  /** Default target calendar ID; `input.calendarId` overrides per event. */
  calendarId: z.string().min(1).optional(),
  /** Default event time zone (defaults to `'UTC'`); `input.timeZone` overrides per event. */
  timeZone: z.string().min(1).default('UTC'),
  /** Static fields merged into every payload (mapped fields win on collision). */
  extra: z.record(z.string(), z.unknown()).optional(),
  /** Raw request headers. Auth goes here. Content-Type is always forced to application/json. */
  headers: z.record(z.string(), z.string()).default({}),
  /** Override success status codes. Default: any 2xx. */
  successCodes: z.array(z.number().int()).optional(),
  /** Per-request timeout. */
  timeoutMs: z.number().int().min(0).default(15_000),
  retry: RetryConfigSchema.default({}),
  /** Opt-in URL/SSRF guard. Default undefined = no restriction. */
  urlGuard: UrlGuardSchema,
  attendees: z
    .object({
      /** How multi-attendee fields are serialized (default `'semicolon'` for Outlook/V4). */
      serialize: z.enum(['semicolon', 'comma', 'array']).default('semicolon'),
      /** Max total attendees across required/optional/resource. Opt-in — unset (the default) means unlimited. */
      maxLength: z.number().int().min(1).optional(),
    })
    .default({}),
  limits: z
    .object({
      /** Max subject length in characters. Default: unlimited. */
      maxLenSubject: z.number().int().min(1).optional(),
      /** Max body length in characters. Default: unlimited. */
      maxLenBody: z.number().int().min(1).optional(),
      /** Max location length in characters. Default: unlimited. */
      maxLenLocation: z.number().int().min(1).optional(),
    })
    .default({}),
  /** Instance-only hooks. NOT loaded from env. */
  hooks: z
    .object({
      beforeSend: z.any().optional(),
      afterSend: z.any().optional(),
      onError: z.any().optional(),
    })
    .optional(),
  /** Try to parse id / webLink / iCalUId / seriesMasterId from downstream JSON response. */
  parseEventResponse: z.boolean().default(true),
  /** Print one terminal line per create — success or failure. Default true. */
  log: z.boolean().default(true),
})

export type EventPosterConfig = z.infer<typeof EventPosterConfigSchema>
export type EventPosterConfigInput = z.input<typeof EventPosterConfigSchema>

/** Resolve the effective event field map: preset (default email_poster_create_event_full) merged with `fields`. */
export function resolveEventFieldMap(config: EventPosterConfig): EventFieldMap {
  const base = config.preset ? EVENT_PRESETS[config.preset] : EVENT_PRESETS.email_poster_create_event_full
  return { ...base, ...(config.fields ?? {}) }
}
