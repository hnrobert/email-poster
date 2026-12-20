import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { EventPoster } from '../../src/event'
import { ErrorCode } from '../../src/errors'
import type { CreateEventInput } from '../../src/event'

type FetchMock = ReturnType<typeof vi.fn>

function jsonRes(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 201,
    headers: { 'content-type': 'application/json' },
    ...init,
  })
}

describe('EventPoster.create (e2e, mocked fetch)', () => {
  let fetchMock: FetchMock

  beforeEach(() => {
    fetchMock = vi.spyOn(globalThis, 'fetch') as unknown as FetchMock
  })
  afterEach(() => vi.restoreAllMocks())

  function lastBody(): Record<string, unknown> {
    const last = fetchMock.mock.calls.at(-1)
    const init = (last?.[1] as { body?: string } | undefined) ?? undefined
    return init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : {}
  }

  it('posts email_poster_create_event_full payload and extracts event metadata from response', async () => {
    fetchMock.mockResolvedValue(
      jsonRes({
        ok: true,
        id: 'AAMkAGE1',
        iCalUId: '040000008200E000',
        seriesMasterId: 'master-1',
        webLink: 'https://outlook.office365.com/owa/?itemid=AAMkAGE1',
        onlineMeeting: { joinUrl: 'https://teams.microsoft.com/l/meetup-join/xyz' },
        startWithTimeZone: '2026-12-21T06:00:00+00:00',
        endWithTimeZone: '2026-12-21T07:00:00+00:00',
      }),
    )

    const cal = new EventPoster({
      postUrl: 'https://prod-00.westus.logic.azure.com/invoke',
      preset: 'email_poster_create_event_full',
      headers: { Authorization: 'Bearer sec' },
      log: false,
    })

    const res = await cal.create({
      subject: 'Kickoff',
      start: '2026-12-21T14:00:00+08:00',
      end: '2026-12-21T15:00:00+08:00',
      requiredAttendees: ['alice@x.com', 'bob@x.com'],
      isOnlineMeeting: true,
      onlineMeetingProvider: 'teamsForBusiness',
    })

    expect(res.status).toBe(201)
    expect(res.eventId).toBe('AAMkAGE1')
    expect(res.iCalUId).toBe('040000008200E000')
    expect(res.seriesMasterId).toBe('master-1')
    expect(res.webLink).toBe('https://outlook.office365.com/owa/?itemid=AAMkAGE1')
    expect(res.onlineMeetingUrl).toBe('https://teams.microsoft.com/l/meetup-join/xyz')
    expect(res.start).toBe('2026-12-21T06:00:00+00:00')
    expect(res.end).toBe('2026-12-21T07:00:00+00:00')

    expect(lastBody()).toEqual({
      subject: 'Kickoff',
      start: '2026-12-21T14:00:00+08:00',
      end: '2026-12-21T15:00:00+08:00',
      timeZone: 'UTC',
      requiredAttendees: 'alice@x.com; bob@x.com',
      isOnlineMeeting: true,
      onlineMeetingProvider: 'teamsForBusiness',
    })
  })

  it('synthesizes eventId when webhook returns no id', async () => {
    fetchMock.mockResolvedValue(jsonRes({ ok: true }, { status: 200 }))
    const cal = new EventPoster({ postUrl: 'https://x.com/event', log: false })
    const res = await cal.create({
      subject: 'Ping',
      start: '2026-12-21T14:00:00Z',
      end: '2026-12-21T15:00:00Z',
    })
    expect(res.eventId).toMatch(/^<event-[0-9a-f]{16}@webhook>$/)
  })

  it('rejects invalid input before calling fetch', async () => {
    const cal = new EventPoster({ postUrl: 'https://x.com/event', log: false })
    await expect(
      cal.create({ subject: 'Bad', start: '2026-12-21T15:00:00Z', end: '2026-12-21T14:00:00Z' }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED })
    await expect(
      cal.create({ start: '2026-12-21T14:00:00Z', end: '2026-12-21T15:00:00Z' } as unknown as CreateEventInput),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('retries on 503 and runs beforeSend / afterSend hooks', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(jsonRes({ id: 'evt-retry' }))
    const beforeSend = vi.fn(async (ctx: { payload: Record<string, unknown>; headers: Record<string, string> }) => ({
      payload: { ...ctx.payload, traceId: 't-1' },
      headers: ctx.headers,
    }))
    const afterSend = vi.fn()
    const cal = new EventPoster({
      postUrl: 'https://x.com/event',
      retry: { codes: [503], maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0 },
      hooks: { beforeSend, afterSend },
      log: false,
    })
    const res = await cal.create({
      subject: 'Retry test',
      start: '2026-12-21T14:00:00Z',
      end: '2026-12-21T15:00:00Z',
    })
    expect(res.eventId).toBe('evt-retry')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(beforeSend).toHaveBeenCalledTimes(1)
    expect(afterSend).toHaveBeenCalledTimes(1)
    expect(lastBody().traceId).toBe('t-1')
  })

  it('fires onError hook on terminal failure', async () => {
    fetchMock.mockResolvedValue(new Response('bad request', { status: 400 }))
    const onError = vi.fn()
    const cal = new EventPoster({
      postUrl: 'https://x.com/event',
      retry: { codes: [503], maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0 },
      hooks: { onError },
      log: false,
    })
    await expect(
      cal.create({
        subject: 'Fail',
        start: '2026-12-21T14:00:00Z',
        end: '2026-12-21T15:00:00Z',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.REQUEST_FAILED, status: 400 })
    expect(onError).toHaveBeenCalledTimes(1)
  })
})
