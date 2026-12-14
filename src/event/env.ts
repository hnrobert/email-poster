/**
 * Load a partial EventPosterConfig from `EMAIL_POSTER_EVENT_*` environment
 * variables. Validated by `EventPosterConfigSchema` when fed to `new EventPoster(...)`.
 */
export function loadEventEnvConfig(
  env: NodeJS.ProcessEnv = process.env,
): Record<string, unknown> {
  const cfg: Record<string, unknown> = {}

  if (env.EMAIL_POSTER_EVENT_POST_URL) cfg.postUrl = env.EMAIL_POSTER_EVENT_POST_URL
  if (env.EMAIL_POSTER_EVENT_PRESET) cfg.preset = env.EMAIL_POSTER_EVENT_PRESET
  if (env.EMAIL_POSTER_EVENT_CALENDAR_ID) cfg.calendarId = env.EMAIL_POSTER_EVENT_CALENDAR_ID
  if (env.EMAIL_POSTER_EVENT_TIME_ZONE) cfg.timeZone = env.EMAIL_POSTER_EVENT_TIME_ZONE

  const headers = parseJson<Record<string, string>>(env.EMAIL_POSTER_EVENT_HEADERS)
  if (headers) cfg.headers = headers
  const extra = parseJson<Record<string, unknown>>(env.EMAIL_POSTER_EVENT_EXTRA)
  if (extra) cfg.extra = extra

  const successCodes = parseCsvNumbers(env.EMAIL_POSTER_EVENT_SUCCESS_CODES)
  if (successCodes) cfg.successCodes = successCodes

  const timeoutMs = parseNumber(env.EMAIL_POSTER_EVENT_TIMEOUT_MS)
  if (timeoutMs !== undefined) cfg.timeoutMs = timeoutMs

  if (env.EMAIL_POSTER_EVENT_PARSE_RESPONSE !== undefined) {
    cfg.parseEventResponse = parseBool(env.EMAIL_POSTER_EVENT_PARSE_RESPONSE) ?? true
  }

  if (env.EMAIL_POSTER_EVENT_LOG !== undefined) {
    cfg.log = parseBool(env.EMAIL_POSTER_EVENT_LOG) ?? true
  }

  const retry: Record<string, unknown> = {}
  const codes = parseCsvNumbers(env.EMAIL_POSTER_EVENT_RETRY_CODES)
  if (codes) retry.codes = codes
  const maxAttempts = parseNumber(env.EMAIL_POSTER_EVENT_RETRY_MAX_ATTEMPTS)
  if (maxAttempts !== undefined) retry.maxAttempts = maxAttempts
  const baseDelayMs = parseNumber(env.EMAIL_POSTER_EVENT_RETRY_BASE_DELAY_MS)
  if (baseDelayMs !== undefined) retry.baseDelayMs = baseDelayMs
  const maxDelayMs = parseNumber(env.EMAIL_POSTER_EVENT_RETRY_MAX_DELAY_MS)
  if (maxDelayMs !== undefined) retry.maxDelayMs = maxDelayMs
  if (Object.keys(retry).length > 0) cfg.retry = retry

  return cfg
}

function parseNumber(v: string | undefined): number | undefined {
  if (v === undefined || v === '') return undefined
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}

function parseJson<T>(v: string | undefined): T | undefined {
  if (v === undefined || v === '') return undefined
  try {
    return JSON.parse(v) as T
  } catch {
    return undefined
  }
}

function parseCsvNumbers(v: string | undefined): number[] | undefined {
  if (!v) return undefined
  const out = v
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n))
  return out.length > 0 ? out : undefined
}

function parseBool(v: string | undefined): boolean | undefined {
  if (v === undefined) return undefined
  const s = v.toLowerCase()
  return s === '1' || s === 'true' || s === 'yes'
}
