/**
 * email-poster/event — schema-driven calendar event creation over HTTP POST
 * webhooks (Power Automate Office 365 Outlook Create Event V4 and custom triggers).
 *
 * @license Apache-2.0
 */
export { EventPoster } from './poster'
export * from './pure'
export type { CreateEventResult } from './types'
export { extractEventResponse, synthEventId, type ParsedEventResponse } from './response'
export { loadEventEnvConfig } from './env'
export {
  runEventBeforeSend,
  runEventAfterSend,
  runEventOnError,
  type EventHooks,
  type EventHookContext,
  type EventAfterSendContext,
  type EventErrorContext,
  type EventBeforeSendHook,
  type EventAfterSendHook,
  type EventErrorHook,
} from './hooks'
