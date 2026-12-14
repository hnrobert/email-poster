import { randomBytes } from 'node:crypto'

/** Locally-synthesized event id when the downstream webhook omits one. */
export function synthEventId(): string {
  return `<event-${randomBytes(8).toString('hex')}@webhook>`
}

export interface ParsedEventResponse {
  eventId: string
  webLink?: string
  iCalUId?: string
  seriesMasterId?: string
  onlineMeetingUrl?: string
  start?: string
  end?: string
}

function asNonEmptyString(v: unknown): string | undefined {
  if (typeof v === 'string' && v.length > 0) return v
  if (typeof v === 'number') return String(v)
  return undefined
}

function pickStartOrEnd(v: unknown): string | undefined {
  if (typeof v === 'string' && v.length > 0) return v
  if (v && typeof v === 'object') {
    const dt = (v as Record<string, unknown>).dateTime
    if (typeof dt === 'string' && dt.length > 0) return dt
  }
  return undefined
}

/**
 * Best-effort extraction of calendar-event metadata from the downstream JSON
 * response (`GraphCalendarEventClientReceive`, Graph `/events`, or custom
 * Power Automate `Response` payloads). Always returns a non-empty `eventId`.
 */
export async function extractEventResponse(
  res: Response,
  enabled: boolean,
): Promise<ParsedEventResponse> {
  if (enabled) {
    const ct = res.headers.get('content-type') ?? ''
    if (ct.toLowerCase().includes('json')) {
      try {
        const raw = await res.clone().json()
        if (raw && typeof raw === 'object') {
          const o = raw as Record<string, unknown>
          const id =
            asNonEmptyString(o.id) ??
            asNonEmptyString(o.eventId) ??
            asNonEmptyString(o.event_id) ??
            asNonEmptyString(o.requestId) ??
            asNonEmptyString(o.request_id)
          const onlineMeeting =
            o.onlineMeeting && typeof o.onlineMeeting === 'object'
              ? (o.onlineMeeting as Record<string, unknown>)
              : undefined
          const onlineMeetingUrl =
            asNonEmptyString(o.onlineMeetingUrl) ?? asNonEmptyString(onlineMeeting?.joinUrl)

          return {
            eventId: id ?? synthEventId(),
            ...(asNonEmptyString(o.webLink) ? { webLink: asNonEmptyString(o.webLink) } : {}),
            ...(asNonEmptyString(o.iCalUId) ? { iCalUId: asNonEmptyString(o.iCalUId) } : {}),
            ...(asNonEmptyString(o.seriesMasterId)
              ? { seriesMasterId: asNonEmptyString(o.seriesMasterId) }
              : {}),
            ...(onlineMeetingUrl ? { onlineMeetingUrl } : {}),
            ...(pickStartOrEnd(o.startWithTimeZone ?? o.start)
              ? { start: pickStartOrEnd(o.startWithTimeZone ?? o.start) }
              : {}),
            ...(pickStartOrEnd(o.endWithTimeZone ?? o.end)
              ? { end: pickStartOrEnd(o.endWithTimeZone ?? o.end) }
              : {}),
          }
        }
      } catch {
        // fall through to synthesis
      }
    }
  }
  return { eventId: synthEventId() }
}
