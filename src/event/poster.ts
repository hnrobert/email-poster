import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { EventPosterConfigSchema, type EventPosterConfig } from './config'
import { CreateEventInputSchema, type CreateEventInput } from './input'
import { validateEventInput } from './validate'
import { buildEventPayload } from './payload'
import { extractEventResponse } from './response'
import { loadEventEnvConfig } from './env'
import { formatEventSuccess, formatEventFailure } from './log'
import {
  type EventHooks,
  type EventHookContext,
  type EventErrorContext,
  runEventBeforeSend,
  runEventAfterSend,
  runEventOnError,
} from './hooks'
import type { CreateEventResult } from './types'
import { doPost } from '../http'
import { checkUrl } from '../url-guard'
import { EmailPosterError, ErrorCode } from '../errors'
import type { SendOptions } from '../types'

interface ZodIssueLike {
  path: (string | number)[]
  message: string
}

function formatZodError(issues: ZodIssueLike[]): string {
  return issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ')
}

/**
 * Schema-driven calendar-event poster over HTTP POST webhooks — designed to
 * cover Power Automate Office 365 Outlook `Create event (V4)` (`V4CalendarPostItem`)
 * or any custom calendar webhook gateway.
 *
 * @example
 *   const cal = new EventPoster({
 *     postUrl: process.env.EVENT_WEBHOOK_URL!,
 *     preset: 'custom_event_example_full',
 *     headers: { Authorization: `Bearer ${process.env.EVENT_TOKEN}` },
 *   })
 *   const res = await cal.create({
 *     subject: 'Architecture review',
 *     start: '2026-12-21T14:00:00+08:00',
 *     end: '2026-12-21T15:00:00+08:00',
 *     requiredAttendees: ['alice@example.com', 'bob@example.com'],
 *   })
 */
export class EventPoster {
  readonly config: EventPosterConfig

  constructor(config: unknown) {
    const parsed = EventPosterConfigSchema.safeParse(config)
    if (!parsed.success) {
      throw new EmailPosterError('Invalid event-poster config', {
        code: ErrorCode.CONFIG_INVALID,
        detail: formatZodError(parsed.error.issues),
      })
    }
    this.config = parsed.data
  }

  /** Apply the opt-in URL guard (no-op unless `config.urlGuard` is set). */
  async ensureUrlSafe(): Promise<void> {
    if (this.config.urlGuard) await checkUrl(this.config.postUrl, this.config.urlGuard)
  }

  /** Validate event input without sending. Throws EmailPosterError(VALIDATION_FAILED). */
  validate(input: CreateEventInput): void {
    const parsed = CreateEventInputSchema.safeParse(input)
    if (!parsed.success) {
      throw new EmailPosterError('Invalid event input', {
        code: ErrorCode.VALIDATION_FAILED,
        detail: formatZodError(parsed.error.issues),
      })
    }
    validateEventInput(parsed.data, this.config)
  }

  /** Validate, assemble payload, POST to the webhook, and parse event metadata. */
  async create(input: CreateEventInput, opts: SendOptions = {}): Promise<CreateEventResult> {
    if (!this.config.log) return this.doCreate(input, opts)
    const t0 = Date.now()
    try {
      const result = await this.doCreate(input, opts)
      console.log(formatEventSuccess(input, result, Date.now() - t0))
      return result
    } catch (e) {
      console.error(formatEventFailure(input, e, Date.now() - t0))
      throw e
    }
  }

  private async doCreate(
    input: CreateEventInput,
    opts: SendOptions = {},
  ): Promise<CreateEventResult> {
    const parsed = CreateEventInputSchema.safeParse(input)
    if (!parsed.success) {
      throw new EmailPosterError('Invalid event input', {
        code: ErrorCode.VALIDATION_FAILED,
        detail: formatZodError(parsed.error.issues),
      })
    }
    const validInput = parsed.data
    validateEventInput(validInput, this.config)

    await this.ensureUrlSafe()

    let payload = buildEventPayload(validInput, this.config)
    let headers: Record<string, string> = {
      ...this.config.headers,
      'Content-Type': 'application/json',
    }

    const hooks = this.config.hooks as EventHooks | undefined
    if (hooks?.beforeSend) {
      const ctx: EventHookContext = { input: validInput, payload, headers, config: this.config }
      const r = await runEventBeforeSend(hooks.beforeSend, ctx)
      payload = r.payload
      headers = { ...r.headers, 'Content-Type': 'application/json' }
    }

    const timeoutMs = opts.timeoutMs ?? this.config.timeoutMs
    let httpResult
    try {
      httpResult = await doPost(this.config.postUrl, payload, headers, {
        timeoutMs,
        signal: opts.signal,
        retry: this.config.retry,
        successCodes: this.config.successCodes,
        onAttempt: opts.onAttempt,
      })
    } catch (e) {
      const err =
        e instanceof EmailPosterError
          ? e
          : new EmailPosterError('Create event failed', { code: ErrorCode.REQUEST_FAILED, cause: e })
      if (hooks?.onError) {
        const ectx: EventErrorContext = { error: err, input: validInput, payload, headers }
        await runEventOnError(hooks.onError, ectx)
      }
      throw err
    }

    const meta = await extractEventResponse(httpResult.response, this.config.parseEventResponse)
    const result: CreateEventResult = {
      ...meta,
      status: httpResult.status,
      response: httpResult.response,
      requestId: httpResult.requestId || undefined,
    }

    if (hooks?.afterSend) await runEventAfterSend(hooks.afterSend, { result })

    return result
  }

  /** Build an instance purely from `EMAIL_POSTER_EVENT_*` environment variables. */
  static fromEnv(): EventPoster {
    return new EventPoster(loadEventEnvConfig())
  }

  /** Load config from a `.json` file or a `.js`/`.mjs` module (default export). */
  static async fromConfigFile(path: string): Promise<EventPoster> {
    let data: unknown
    if (path.endsWith('.json')) {
      data = JSON.parse(await readFile(path, 'utf8'))
    } else {
      const mod = (await import(pathToFileURL(path).href)) as { default?: unknown }
      data = mod.default ?? mod
    }
    return new EventPoster(data)
  }
}
