import type { CreateEventInput } from './input'
import type { CreateEventResult } from './types'
import { isEmailPosterError } from '../errors'

const MAX_SUBJECT_CHARS = 80

function describeEvent(input: CreateEventInput): string {
  const subject = String(input.subject ?? '')
  const shown =
    subject.length > MAX_SUBJECT_CHARS ? `${subject.slice(0, MAX_SUBJECT_CHARS)}…` : subject
  return `subject="${shown}" start=${String(input.start ?? '')} end=${String(input.end ?? '')}`
}

/** `[email-poster] event created → …` — the success line. */
export function formatEventSuccess(
  input: CreateEventInput,
  result: CreateEventResult,
  elapsedMs: number,
): string {
  return (
    `[email-poster] event created → ${describeEvent(input)} status=${result.status}` +
    ` eventId=${result.eventId} (${elapsedMs}ms)`
  )
}

/** `[email-poster] event FAILED → …` — the failure line for any thrown error. */
export function formatEventFailure(
  input: CreateEventInput,
  error: unknown,
  elapsedMs: number,
): string {
  let cause: string
  if (isEmailPosterError(error)) {
    cause = `code=${error.code}`
    if (error.status !== undefined) cause += ` status=${error.status}`
    if (error.detail) cause += ` (${error.detail})`
  } else {
    cause = error instanceof Error ? error.message : String(error)
  }
  return `[email-poster] event FAILED → ${describeEvent(input)} ${cause} (${elapsedMs}ms)`
}
