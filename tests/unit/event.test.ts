import { describe, it, expect } from 'vitest'
import {
  EVENT_PRESETS,
  EVENT_PRESET_ALIASES,
  EventPosterConfigSchema,
  resolveEventFieldMap,
  CreateEventInputSchema,
  buildEventPayload,
  validateEventInput,
  exportEventInterface,
  importEventInterface,
  exportEventPayloadSchema,
  loadEventEnvConfig,
  type EventPosterConfig,
  type CreateEventInput,
} from '../../src/event'
import { ErrorCode } from '../../src/errors'

function makeConfig(p: Partial<EventPosterConfig> = {}): EventPosterConfig {
  return EventPosterConfigSchema.parse({ postUrl: 'https://x.com/event', ...p })
}

function makeInput(p: Partial<CreateEventInput> = {}): CreateEventInput {
  return CreateEventInputSchema.parse({
    subject: 'Standup',
    start: '2026-12-21T09:00:00+08:00',
    end: '2026-12-21T09:30:00+08:00',
    ...p,
  })
}

describe('EventPosterConfigSchema & EVENT_PRESETS', () => {
  it('applies defaults (timeZone UTC, attendees semicolon, preset email_poster_create_event_full)', () => {
    const cfg = makeConfig()
    expect(cfg.timeZone).toBe('UTC')
    expect(cfg.attendees.serialize).toBe('semicolon')
    expect(cfg.attendees.maxLength).toBeUndefined()
    expect(cfg.parseEventResponse).toBe(true)
    expect(resolveEventFieldMap(cfg)).toEqual(EVENT_PRESETS.email_poster_create_event_full)
  })

  it('merges custom fields over preset', () => {
    const cfg = makeConfig({
      preset: 'email_poster_create_event_full',
      fields: { numberOfOccurrences: 'count', subject: 'title' },
    })
    const fm = resolveEventFieldMap(cfg)
    expect(fm.numberOfOccurrences).toBe('count')
    expect(fm.subject).toBe('title')
    expect(fm.start).toBe('start')
  })

  it('accepts any number of attendees unless maxLength is set', () => {
    const many = Array.from({ length: 1000 }, (_, i) => `user${i}@example.com`)
    expect(() => validateEventInput(makeInput({ requiredAttendees: many }), makeConfig())).not.toThrow()
    expect(() =>
      validateEventInput(
        makeInput({ requiredAttendees: many }),
        makeConfig({ attendees: { serialize: 'semicolon', maxLength: 2 } }),
      ),
    ).toThrow(expect.objectContaining({ detail: expect.stringContaining('too many attendees') }))
  })

  it('normalizes the deprecated event preset alias', () => {
    for (const [alias, canonical] of Object.entries(EVENT_PRESET_ALIASES)) {
      const cfg = EventPosterConfigSchema.parse({ postUrl: 'https://x.com/event', preset: alias })
      expect(cfg.preset).toBe(canonical)
      expect(resolveEventFieldMap(cfg)).toEqual(EVENT_PRESETS[canonical as keyof typeof EVENT_PRESETS])
    }
  })
})

describe('buildEventPayload', () => {
  it('emits every Create Event (V4) field + online meeting extensions under email_poster_create_event_full', () => {
    const out = buildEventPayload(
      makeInput({
        calendarId: 'cal-1',
        subject: 'Architecture Review',
        start: '2026-12-21T14:00:00+08:00',
        end: '2026-12-21T15:00:00+08:00',
        timeZone: '(UTC+08:00) Beijing, Chongqing, Hong Kong, Urumqi',
        body: '<p>Agenda</p>',
        location: 'Room 302',
        requiredAttendees: ['alice@x.com', 'bob@x.com'],
        optionalAttendees: ['pm@x.com'],
        resourceAttendees: 'room302@x.com',
        responseRequested: true,
        isAllDay: false,
        showAs: 'workingElsewhere',
        importance: 'High',
        sensitivity: 'Confidential',
        categories: ['Project', 'Urgent'],
        isReminderOn: true,
        reminderMinutesBeforeStart: 15,
        recurrence: 'Weekly',
        numberOfOccurrences: 6,
        selectedDaysOfWeek: ['Monday', 'monday', 'Thursday'],
        isOnlineMeeting: true,
        onlineMeetingProvider: 'teamsForBusiness',
      }),
      makeConfig({ preset: 'email_poster_create_event_full' }),
    )
    expect(out).toEqual({
      calendarId: 'cal-1',
      subject: 'Architecture Review',
      start: '2026-12-21T14:00:00+08:00',
      end: '2026-12-21T15:00:00+08:00',
      timeZone: '(UTC+08:00) Beijing, Chongqing, Hong Kong, Urumqi',
      body: '<p>Agenda</p>',
      location: 'Room 302',
      requiredAttendees: 'alice@x.com; bob@x.com',
      optionalAttendees: 'pm@x.com',
      resourceAttendees: 'room302@x.com',
      responseRequested: true,
      isAllDay: false,
      showAs: 'workingElsewhere',
      importance: 'high',
      sensitivity: 'confidential',
      categories: ['Project', 'Urgent'],
      isReminderOn: true,
      reminderMinutesBeforeStart: 15,
      recurrence: 'weekly',
      numberOfOccurrences: 6,
      selectedDaysOfWeek: ['monday', 'thursday'],
      isOnlineMeeting: true,
      onlineMeetingProvider: 'teamsForBusiness',
    })
  })

  it('supports comma and array attendee serialization', () => {
    const comma = buildEventPayload(
      makeInput({ requiredAttendees: ['a@x.com', 'b@x.com'] }),
      makeConfig({ attendees: { serialize: 'comma', maxLength: 500 } }),
    )
    expect(comma.requiredAttendees).toBe('a@x.com, b@x.com')

    const arr = buildEventPayload(
      makeInput({ requiredAttendees: 'a@x.com; b@x.com' }),
      makeConfig({ attendees: { serialize: 'array', maxLength: 500 } }),
    )
    expect(arr.requiredAttendees).toEqual(['a@x.com', 'b@x.com'])
  })

  it('merges static extra and lets mapped fields win on collision', () => {
    const out = buildEventPayload(
      makeInput({ subject: 'Real' }),
      makeConfig({ extra: { subject: 'fallback', source: 'app' } }),
    )
    expect(out.subject).toBe('Real')
    expect(out.source).toBe('app')
  })
})

function expectValidationDetail(fn: () => void, pattern: RegExp): void {
  try {
    fn()
    expect.unreachable()
  } catch (e: unknown) {
    expect(e).toMatchObject({ code: ErrorCode.VALIDATION_FAILED })
    expect((e as { detail?: string }).detail).toMatch(pattern)
  }
}

describe('validateEventInput', () => {
  it('accepts valid standard & all-day & recurring events', () => {
    const cfg = makeConfig()
    expect(() => validateEventInput(makeInput(), cfg)).not.toThrow()
    expect(() =>
      validateEventInput(
        makeInput({
          isAllDay: true,
          start: '2026-12-21T00:00:00',
          end: '2026-12-22T00:00:00',
        }),
        cfg,
      ),
    ).not.toThrow()
    expect(() =>
      validateEventInput(
        makeInput({
          recurrence: 'weekly',
          selectedDaysOfWeek: ['monday', 'friday'],
          recurrenceEnd: '2027-03-31',
        }),
        cfg,
      ),
    ).not.toThrow()
  })

  it('rejects end <= start and unparseable dates', () => {
    const cfg = makeConfig()
    expectValidationDetail(
      () =>
        validateEventInput(
          makeInput({ start: '2026-12-21T10:00:00Z', end: '2026-12-21T09:00:00Z' }),
          cfg,
        ),
      /strictly after start/,
    )
    expectValidationDetail(
      () => validateEventInput(makeInput({ start: 'not-a-date' }), cfg),
      /invalid start date-time/,
    )
  })

  it('rejects all-day events shorter than 24 hours', () => {
    expectValidationDetail(
      () =>
        validateEventInput(
          makeInput({
            isAllDay: true,
            start: '2026-12-21T09:00:00Z',
            end: '2026-12-21T17:00:00Z',
          }),
          makeConfig(),
        ),
      /at least 24 hours/,
    )
  })

  it('rejects invalid attendee emails and attendee overflow', () => {
    expectValidationDetail(
      () => validateEventInput(makeInput({ requiredAttendees: 'bad-email' }), makeConfig()),
      /invalid attendee email/,
    )
    expectValidationDetail(
      () =>
        validateEventInput(
          makeInput({ requiredAttendees: ['a@x.com', 'b@x.com'], optionalAttendees: ['c@x.com'] }),
          makeConfig({ attendees: { serialize: 'semicolon', maxLength: 2 } }),
        ),
      /too many attendees/,
    )
  })

  it('enforces recurrence consistency rules', () => {
    const cfg = makeConfig()
    expectValidationDetail(
      () =>
        validateEventInput(
          makeInput({ recurrence: 'daily', recurrenceEnd: '2027-01-01', numberOfOccurrences: 5 }),
          cfg,
        ),
      /not both/,
    )
    expectValidationDetail(
      () => validateEventInput(makeInput({ numberOfOccurrences: 3 }), cfg),
      /other than "none"/,
    )
    expectValidationDetail(
      () =>
        validateEventInput(
          makeInput({ recurrence: 'daily', selectedDaysOfWeek: ['monday'] }),
          cfg,
        ),
      /only valid when recurrence is "weekly"/,
    )
  })

  it('enforces optional length limits with VALIDATION_FAILED', () => {
    expectValidationDetail(
      () =>
        validateEventInput(
          makeInput({ subject: 'too long', location: 'far away' }),
          makeConfig({ limits: { maxLenSubject: 3, maxLenLocation: 3 } }),
        ),
      /subject too long/,
    )
  })
})

describe('event interface export / import / JSON Schema', () => {
  it('round-trips email_poster_create_event_full losslessly', () => {
    const cfg = makeConfig({
      preset: 'email_poster_create_event_full',
      calendarId: 'primary',
      timeZone: 'UTC',
      attendees: { serialize: 'semicolon', maxLength: 500 },
    })
    const exported = exportEventInterface(cfg)
    expect(exported.preset).toBe('none')
    const reimported = importEventInterface(exported)
    expect(reimported.fields).toEqual(EVENT_PRESETS.email_poster_create_event_full)
    expect(reimported.calendarId).toBe('primary')
    expect(reimported.attendees?.serialize).toBe('semicolon')
  })

  it('exportEventPayloadSchema generates a Power Automate ready draft-07 schema', () => {
    const schema = exportEventPayloadSchema({ preset: 'email_poster_create_event_full' })
    expect(schema.$schema).toBe('http://json-schema.org/draft-07/schema#')
    expect(schema.required).toEqual(['subject', 'start', 'end'])
    const props = schema.properties as Record<string, unknown>
    expect(props.requiredAttendees).toEqual({ type: 'string' })
    expect(props.isAllDay).toEqual({ type: 'boolean' })
    expect(props.reminderMinutesBeforeStart).toEqual({ type: 'integer' })
    expect(props.numberOfOccurrences).toEqual({ type: 'integer' })
    expect(props.categories).toEqual({ type: 'array', items: { type: 'string' } })
    expect(props.selectedDaysOfWeek).toEqual({ type: 'array', items: { type: 'string' } })
  })
})

describe('loadEventEnvConfig', () => {
  it('parses EMAIL_POSTER_EVENT_* variables', () => {
    const cfg = loadEventEnvConfig({
      EMAIL_POSTER_EVENT_POST_URL: 'https://logic.azure.com/hook',
      EMAIL_POSTER_EVENT_PRESET: 'email_poster_create_event_full',
      EMAIL_POSTER_EVENT_CALENDAR_ID: 'cal-1',
      EMAIL_POSTER_EVENT_TIME_ZONE: 'UTC',
      EMAIL_POSTER_EVENT_HEADERS: '{"Authorization":"Bearer tok"}',
      EMAIL_POSTER_EVENT_TIMEOUT_MS: '8000',
      EMAIL_POSTER_EVENT_LOG: 'false',
      EMAIL_POSTER_EVENT_RETRY_MAX_ATTEMPTS: '4',
    })
    expect(cfg).toEqual({
      postUrl: 'https://logic.azure.com/hook',
      preset: 'email_poster_create_event_full',
      calendarId: 'cal-1',
      timeZone: 'UTC',
      headers: { Authorization: 'Bearer tok' },
      timeoutMs: 8000,
      log: false,
      retry: { maxAttempts: 4 },
    })
  })
})
