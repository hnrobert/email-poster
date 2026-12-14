/** Shared public types for the calendar-event poster. */

export interface CreateEventResult {
  /** Best-effort event id: parsed from the downstream response, else synthesized. */
  eventId: string
  /** HTTP status returned by the downstream webhook. */
  status: number
  /** The raw fetch Response (body cloned when parsed). */
  response: Response
  /** Request id echoed from response headers (`request-id` / `x-request-id`), if any. */
  requestId?: string
  /** Outlook Web App URL to open the created event, if returned by the webhook. */
  webLink?: string
  /** Cross-calendar iCalendar UID, if returned by the webhook. */
  iCalUId?: string
  /** Series master event ID (for recurring events), if returned by the webhook. */
  seriesMasterId?: string
  /** Teams / online meeting join URL, if returned by the webhook. */
  onlineMeetingUrl?: string
  /** Normalized event start time echoed by the webhook, if present. */
  start?: string
  /** Normalized event end time echoed by the webhook, if present. */
  end?: string
}
