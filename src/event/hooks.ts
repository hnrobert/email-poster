import type { CreateEventInput } from './input'
import type { EventPosterConfig } from './config'
import type { CreateEventResult } from './types'
import type { BeforeSendResult } from '../hooks'

export interface EventHookContext {
  input: CreateEventInput
  payload: Record<string, unknown>
  headers: Record<string, string>
  config: EventPosterConfig
}

export interface EventAfterSendContext {
  result: CreateEventResult
}

export interface EventErrorContext {
  error: Error
  input: CreateEventInput
  payload: Record<string, unknown>
  headers: Record<string, string>
}

export type EventBeforeSendHook = (
  ctx: EventHookContext,
) => Promise<BeforeSendResult | void> | BeforeSendResult | void
export type EventAfterSendHook = (ctx: EventAfterSendContext) => Promise<void> | void
export type EventErrorHook = (ctx: EventErrorContext) => Promise<void> | void

export interface EventHooks {
  beforeSend?: EventBeforeSendHook
  afterSend?: EventAfterSendHook
  onError?: EventErrorHook
}

/** Run beforeSend; apply returned {payload,headers} or keep originals. Hook errors are swallowed. */
export async function runEventBeforeSend(
  hook: EventBeforeSendHook,
  ctx: EventHookContext,
): Promise<BeforeSendResult> {
  try {
    const r = await hook(ctx)
    if (r && (r.payload !== undefined || r.headers !== undefined)) {
      return { payload: r.payload ?? ctx.payload, headers: r.headers ?? ctx.headers }
    }
    return { payload: ctx.payload, headers: ctx.headers }
  } catch (e) {
    console.warn('[email-poster] event beforeSend hook threw:', e)
    return { payload: ctx.payload, headers: ctx.headers }
  }
}

export async function runEventAfterSend(
  hook: EventAfterSendHook,
  ctx: EventAfterSendContext,
): Promise<void> {
  try {
    await hook(ctx)
  } catch (e) {
    console.warn('[email-poster] event afterSend hook threw:', e)
  }
}

export async function runEventOnError(
  hook: EventErrorHook,
  ctx: EventErrorContext,
): Promise<void> {
  try {
    await hook(ctx)
  } catch (e) {
    console.warn('[email-poster] event onError hook threw:', e)
  }
}
