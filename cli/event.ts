import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  EventPoster,
  resolveEventFieldMap,
  buildEventPayload,
  exportEventPayloadSchema,
  loadEventEnvConfig,
  type CreateEventInput,
  type EventDayOfWeekInput,
  type EventImportanceInput,
  type EventPresetName,
  type EventRecurrenceInput,
  type EventSensitivityInput,
  type EventShowAs,
  type OnlineMeetingProvider,
} from '../src/event'
import { isEmailPosterError } from '../src/errors'
import { deepMerge, readConfigFile } from './config-loader'
import { parseHeaders, formatAttempt } from './send'
import { createDebug, redactHeaders } from './log'

export interface EventFlags {
  subject?: string
  start?: string
  end?: string
  timeZone?: string
  calendarId?: string
  body?: string
  bodyFile?: string
  bodyStdin: boolean
  location?: string
  required: string[]
  optional: string[]
  resource: string[]
  allDay: boolean
  noResponseRequested: boolean
  showAs?: EventShowAs
  importance?: EventImportanceInput
  sensitivity?: EventSensitivityInput
  category: string[]
  reminder?: number
  noReminder: boolean
  recurrence?: EventRecurrenceInput
  recurrenceEnd?: string
  occurrences?: number
  day: string[]
  onlineMeeting: boolean
  onlineMeetingProvider?: OnlineMeetingProvider
  header: string[]
  preset?: string
  config?: string
  url?: string
  timeoutMs?: number
  dryRun: boolean
  printSchema: boolean
  json: boolean
  verbose: boolean
}

/** Build an EventPoster from `EMAIL_POSTER_EVENT_*` env < `--config` file < CLI flags. */
export async function buildEventPoster(flags: {
  preset?: string
  config?: string
  url?: string
  timeoutMs?: number
  timeZone?: string
  calendarId?: string
  headers: Record<string, string>
}): Promise<EventPoster> {
  const envCfg = loadEventEnvConfig()
  const fileCfg = flags.config ? await readConfigFile(resolve(process.cwd(), flags.config)) : {}
  const flagCfg: Record<string, unknown> = {}
  if (flags.preset) flagCfg.preset = flags.preset
  if (flags.url) flagCfg.postUrl = flags.url
  if (flags.timeoutMs !== undefined) flagCfg.timeoutMs = flags.timeoutMs
  if (flags.timeZone) flagCfg.timeZone = flags.timeZone
  if (flags.calendarId) flagCfg.calendarId = flags.calendarId
  if (Object.keys(flags.headers).length) flagCfg.headers = flags.headers
  flagCfg.log = false
  return new EventPoster(deepMerge(envCfg, fileCfg, flagCfg))
}

/** `email-poster event` — validate + assemble + POST a calendar event (Create Event V4). */
export async function runEvent(flags: EventFlags): Promise<number> {
  if (flags.printSchema) {
    const preset = (flags.preset ?? 'email_poster_create_event_full') as EventPresetName
    const schema = exportEventPayloadSchema({ preset })
    console.log(JSON.stringify(schema, null, 2))
    return 0
  }

  if (!flags.subject) return fail('--subject is required')
  if (!flags.start) return fail('--start is required')
  if (!flags.end) return fail('--end is required')

  let body: string | undefined
  try {
    body = await resolveOptionalBody(flags)
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e))
  }

  let headers: Record<string, string>
  try {
    headers = parseHeaders(flags.header)
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e))
  }

  const input: CreateEventInput = {
    subject: flags.subject,
    start: flags.start,
    end: flags.end,
  }
  if (flags.calendarId) input.calendarId = flags.calendarId
  if (flags.timeZone) input.timeZone = flags.timeZone
  if (body !== undefined) input.body = body
  if (flags.location) input.location = flags.location
  if (flags.required.length) input.requiredAttendees = flags.required
  if (flags.optional.length) input.optionalAttendees = flags.optional
  if (flags.resource.length) input.resourceAttendees = flags.resource
  if (flags.noResponseRequested) input.responseRequested = false
  if (flags.allDay) input.isAllDay = true
  if (flags.showAs) input.showAs = flags.showAs
  if (flags.importance) input.importance = flags.importance
  if (flags.sensitivity) input.sensitivity = flags.sensitivity
  if (flags.category.length) input.categories = flags.category
  if (flags.noReminder) input.isReminderOn = false
  if (flags.reminder !== undefined) input.reminderMinutesBeforeStart = flags.reminder
  if (flags.recurrence) input.recurrence = flags.recurrence
  if (flags.recurrenceEnd) input.recurrenceEnd = flags.recurrenceEnd
  if (flags.occurrences !== undefined) input.numberOfOccurrences = flags.occurrences
  if (flags.day.length) input.selectedDaysOfWeek = flags.day as EventDayOfWeekInput[]
  if (flags.onlineMeeting) input.isOnlineMeeting = true
  if (flags.onlineMeetingProvider) input.onlineMeetingProvider = flags.onlineMeetingProvider

  let poster: EventPoster
  try {
    poster = await buildEventPoster({
      preset: flags.preset,
      config: flags.config,
      url: flags.url,
      timeoutMs: flags.timeoutMs,
      timeZone: flags.timeZone,
      calendarId: flags.calendarId,
      headers,
    })
  } catch (e) {
    return fail(isEmailPosterError(e) ? `${e.message} (${e.detail ?? e.code})` : String(e))
  }

  try {
    poster.validate(input)
  } catch (e) {
    return fail(isEmailPosterError(e) ? `${e.message} (${e.detail ?? e.code})` : String(e))
  }

  const debug = createDebug(flags.verbose)
  const fieldMap = resolveEventFieldMap(poster.config)

  if (flags.verbose) {
    const cfg = poster.config
    debug(`target url: ${cfg.postUrl}`)
    debug(`preset: ${cfg.preset ?? 'email_poster_create_event_full'}`)
    debug(`timeout: ${cfg.timeoutMs}ms`)
    debug(`field map: ${JSON.stringify(fieldMap)}`)
    debug(
      `headers: ${JSON.stringify(redactHeaders({ ...cfg.headers, 'Content-Type': 'application/json' }))}`,
    )
    if (!flags.dryRun) debug(`payload: ${JSON.stringify(buildEventPayload(input, poster.config))}`)
  }

  if (flags.dryRun) {
    const payload = buildEventPayload(input, poster.config)
    if (flags.json) {
      console.log(JSON.stringify({ fieldMap, payload }, null, 2))
    } else {
      console.log('Field map:')
      console.log(JSON.stringify(fieldMap, null, 2))
      console.log('\nPayload:')
      console.log(JSON.stringify(payload, null, 2))
    }
    return 0
  }

  const t0 = Date.now()
  try {
    const res = await poster.create(input, {
      onAttempt: (i) => debug(formatAttempt(i)),
    })
    const elapsedMs = Date.now() - t0
    if (flags.json) {
      console.log(
        JSON.stringify({
          ok: true,
          eventId: res.eventId,
          status: res.status,
          elapsedMs,
          ...(res.webLink ? { webLink: res.webLink } : {}),
          ...(res.iCalUId ? { iCalUId: res.iCalUId } : {}),
          ...(res.seriesMasterId ? { seriesMasterId: res.seriesMasterId } : {}),
          ...(res.onlineMeetingUrl ? { onlineMeetingUrl: res.onlineMeetingUrl } : {}),
          ...(res.requestId ? { requestId: res.requestId } : {}),
        }),
      )
    } else {
      let line = `✓ Event created (status ${res.status}) in ${elapsedMs}ms. eventId=${res.eventId}`
      if (res.webLink) line += ` webLink=${res.webLink}`
      if (flags.verbose && res.requestId) line += ` requestId=${res.requestId}`
      console.log(line)
    }
    return 0
  } catch (e) {
    const elapsedMs = Date.now() - t0
    if (isEmailPosterError(e)) {
      if (flags.verbose) {
        debug(`elapsed: ${elapsedMs}ms`)
        debug(`error: ${JSON.stringify(e.toJSON())}`)
      }
      if (flags.json) {
        console.error(JSON.stringify({ ok: false, error: e.toJSON(), elapsedMs }))
        return 1
      }
      let line = `${e.message}${e.status ? ` (status ${e.status})` : ''}${e.detail ? ` — ${e.detail}` : ''}`
      if (e.requestId) line += ` requestId=${e.requestId}`
      if (flags.verbose) line += ` (after ${elapsedMs}ms)`
      return fail(line)
    }
    const msg = e instanceof Error ? e.message : String(e)
    if (flags.json) {
      console.error(JSON.stringify({ ok: false, error: { message: msg }, elapsedMs }))
      return 1
    }
    return fail(msg)
  }
}

async function resolveOptionalBody(flags: EventFlags): Promise<string | undefined> {
  if (flags.body !== undefined) return flags.body
  if (flags.bodyFile) return await readFile(flags.bodyFile, 'utf8')
  if (flags.bodyStdin) return await readStdin()
  return undefined
}

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = ''
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', (chunk) => (data += chunk))
    process.stdin.on('end', () => resolve(data))
    process.stdin.on('error', reject)
  })
}

function fail(message: string): number {
  console.error(`error: ${message}`)
  return 1
}
