# Reference — config, input, errors, calendar events

## `EmailPosterConfig`

| Key | Type | Default | Notes |
| --- | --- | --- | --- |
| `postUrl` | `string (url)` | **required** | The downstream webhook URL. |
| `preset` | `'none' \| 'smtogo' \| 'generic' \| 'email_poster_send_email_simple' \| 'email_poster_send_email_full'` | `smtogo` | Chooses the base field map. The deprecated ids `custom_send_email_example_simple` / `custom_send_email_example_full` are still accepted and normalized (`PRESET_ALIASES`). |
| `fields` | `FieldMap` | — | Overrides/extends the preset's field map. |
| `fromAddress` | `string` | — | Default From; overridden by `input.from`. |
| `extra` | `Record<string, unknown>` | — | Static keys merged into every payload first. |
| `headers` | `Record<string, string>` | `{}` | HTTP/auth headers. `Content-Type` is forced to `application/json`. |
| `successCodes` | `number[]` | — | Override success (default = any 2xx). |
| `timeoutMs` | `number` | `15000` | Per-attempt timeout. |
| `retry` | `RetryConfig` | see below | Exponential backoff retry. |
| `urlGuard` | `UrlGuardConfig` | — | Opt-in SSRF guard (off by default). |
| `recipients` | `{ serialize: 'comma'\|'semicolon'\|'array', maxLength? }` | `{ comma }` | Multi-recipient serialization. `maxLength` is opt-in — unset (the default) means no cap. |
| `limits` | `{ maxLenRecipientEmail?, maxLenSubject?, maxLenBody? }` | all unset | Opt-in input length caps; **unset = unlimited** (default). HTML emails with inlined images run to hundreds of KB. |
| `hooks` | `{ beforeSend?, afterSend?, onError? }` | — | Instance-only (never loaded from env). |
| `parseMessageId` | `boolean` | `true` | Parse `id`/`messageId` from response JSON. |
| `log` | `boolean` | `true` | One terminal line per send (`[email-poster] sent → …` / `send FAILED → …`; body never printed). `false` or `EMAIL_POSTER_LOG=false` silences. The CLI sets it false itself. |

### `RetryConfig` (default)

`{ codes: [408,425,429,500,502,503,504], maxAttempts: 3, baseDelayMs: 500, maxDelayMs: 8000 }` Backoff = full-jitter exponential: `random(0, min(maxDelayMs, baseDelayMs * 2^(attempt-1)))`.

### `UrlGuardConfig` (all optional; omitted = no guard)

- `httpsOnly: boolean` — block non-`https:` URLs.
- `blockPrivateNetworks: boolean` — block RFC1918/loopback/link-local/CGNAT/ULA IPs (literal IPs via `node:net.BlockList`; `localhost`/`*.local`/`*.internal` for names).
- `blockHosts: string[]` / `allowHosts: string[]` — hostname match, supports `*.suffix` globs.
- `resolver: (host) => Promise<string[]>` — optional DNS resolver (e.g. `dns/promises.lookup`) to catch hostnames resolving to private IPs.

### `FieldMap` (all optional)

`from`, `to`, `cc`, `bcc`, `replyTo`, `subject`, `body`, `bodyHtml`, `bodyText`, `type`, `attachments`, `headers`, `tagName`, `importance`, `sensitivity`. `body` is mutually exclusive with `bodyHtml`/`bodyText`.

## `SendMailInput`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `to` | `string \| string[]` | yes | Recipients (deduped, trimmed). |
| `cc` | `string \| string[]` | no | |
| `bcc` | `string \| string[]` | no | |
| `replyTo` | `string \| string[]` | no | |
| `from` | `string` | no | Overrides `config.fromAddress`. |
| `subject` | `string` | yes | `min(1)`. |
| `body` | `string` | yes | |
| `type` | `'text' \| 'html'` | no (default `html`) | Selects `bodyHtml` vs `bodyText`. |
| `attachments` | `{ filename, content, contentType?, cid? }[]` | no | `content` = base64. |
| `headers` | `Record<string,string>` | no | Emitted only if `fields.headers` maps them. |
| `tagName` | `string` | no | Opaque tag; emitted only if `fields.tagName` maps it. |
| `importance` | `'low'\|'normal'\|'high'\|'Low'\|'Normal'\|'High'` | no | Emitted only if `fields.importance` maps it. |
| `sensitivity` | `string` | no | Sensitivity enum or Purview GUID; emitted only if `fields.sensitivity` maps it. |

## `SendResult`

`{ messageId: string, status: number, response: Response, requestId?: string }`

## `ErrorCode` enum

| Code | When |
| --- | --- |
| `CONFIG_INVALID` | Config failed Zod validation (or no default poster configured). |
| `VALIDATION_FAILED` | Input failed validation, or body key missing for the chosen `type`. |
| `REQUEST_FAILED` | Non-retryable HTTP status, or network error (single attempt). |
| `TIMEOUT` | Per-attempt timeout expired. |
| `ABORTED` | External `AbortSignal` aborted (never retried). |
| `RETRY_EXHAUSTED` | Retry budget spent without success. |
| `URL_BLOCKED` | URL guard rejected the URL. |
| `PARSE_FAILED` | Could not parse the response body for messageId (falls back to synth). |

`EmailPosterError` has `{ code, status?, detail?, requestId?, cause? }`. Guard with `isEmailPosterError(e)`.

## Calendar events: `EventPoster`

`new EventPoster(config).create(input, opts?)` POSTs a calendar event to a webhook through the same pipeline as `EmailPoster.send()` — timeout, retry, abort, SSRF guard, hooks, logging, and the `EmailPosterError` / `ErrorCode` vocabulary above. Exported from `email-poster` and `email-poster/event`; its schemas and payload helpers are in `email-poster/pure` (see below).

### `EventPosterConfig`

| Key | Type | Default | Notes |
| --- | --- | --- | --- |
| `postUrl` | `string (url)` | **required** | The downstream calendar webhook URL. |
| `preset` | `'none' \| 'email_poster_create_event_full'` | `email_poster_create_event_full` | Chooses the base field map. The deprecated id `custom_event_example_full` is still accepted and normalized (`EVENT_PRESET_ALIASES`). |
| `fields` | `EventFieldMap` | — | Overrides/extends the preset's field map (same keys as `CreateEventInput`). |
| `calendarId` | `string` | — | Default calendar; overridden by `input.calendarId`. |
| `timeZone` | `string` | `'UTC'` | Default time zone; overridden by `input.timeZone`. |
| `extra` | `Record<string, unknown>` | — | Static keys merged into every payload first. |
| `headers` | `Record<string, string>` | `{}` | HTTP/auth headers. `Content-Type` is forced to `application/json`. |
| `successCodes` | `number[]` | — | Override success (default = any 2xx). |
| `timeoutMs` | `number` | `15000` | Per-attempt timeout. |
| `retry` | `RetryConfig` | see above | Same shape as `EmailPosterConfig.retry`. |
| `urlGuard` | `UrlGuardConfig` | — | Opt-in SSRF guard (off by default). |
| `attendees` | `{ serialize: 'semicolon'\|'comma'\|'array', maxLength? }` | `{ semicolon }` | Attendee serialization. `maxLength` is opt-in — unset (the default) means no cap. |
| `limits` | `{ maxLenSubject?, maxLenBody?, maxLenLocation? }` | all unset | Opt-in caps; **unset = unlimited**. |
| `hooks` | `{ beforeSend?, afterSend?, onError? }` | — | Same contract as the `EmailPoster` hooks. |
| `parseEventResponse` | `boolean` | `true` | Parse `id` / `webLink` / … from the response JSON. |
| `log` | `boolean` | `true` | One terminal line per `create()`; `false` or `EMAIL_POSTER_EVENT_LOG=false` silences. |

### `CreateEventInput`

Every Power Automate **Create event (V4)** parameter. Only `subject`, `start`, and `end` are required; unset fields are omitted from the payload.

| Field | Type | Notes |
| --- | --- | --- |
| `subject` | `string` | Required, `min(1)`. |
| `start` / `end` | `string` | Required ISO 8601 date-times; `end` must be after `start`. |
| `timeZone` | `string` | Windows display name or `'UTC'` (V4 rejects IANA zone names). |
| `calendarId` | `string` | Target calendar. |
| `body` | `string` | Description (HTML). |
| `location` | `string` | Location text. |
| `requiredAttendees` / `optionalAttendees` / `resourceAttendees` | `string \| string[]` | Attendee addresses. |
| `responseRequested` | `boolean` | Request accept/decline responses. |
| `isAllDay` | `boolean` | All-day event; the span must be ≥ 24h. |
| `showAs` | `'free'\|'tentative'\|'busy'\|'oof'\|'workingElsewhere'\|'unknown'` | Free/busy status. |
| `importance` | `'low'\|'normal'\|'high'` (any case) | Lowercased in the payload. |
| `sensitivity` | `'normal'\|'personal'\|'private'\|'confidential'` (any case) | Lowercased in the payload. |
| `categories` | `string[]` | Outlook category names. |
| `isReminderOn` | `boolean` | Reminder enabled. |
| `reminderMinutesBeforeStart` | `number` | Integer minutes before start (`≥ 0`). |
| `recurrence` | `'none'\|'daily'\|'weekly'\|'monthly'\|'yearly'` (any case) | Lowercased in the payload. |
| `recurrenceEnd` | `string` | ISO date; XOR with `numberOfOccurrences`. |
| `numberOfOccurrences` | `number` | Integer `≥ 1`; XOR with `recurrenceEnd`. |
| `selectedDaysOfWeek` | `string[]` | Weekday names (any case) → lowercased + deduped; only valid with `recurrence: 'weekly'`. |
| `isOnlineMeeting` | `boolean` | Graph extension — needs a Graph branch in the Flow. |
| `onlineMeetingProvider` | `'teamsForBusiness'\|'skypeForBusiness'\|'skypeForConsumer'` | Graph extension. |

`create()` throws `EmailPosterError` with `VALIDATION_FAILED` — before any network call — when `start` / `end` are not ISO 8601 date-times, `end` is not after `start`, an all-day event spans less than 24 hours, an attendee is not a valid email, — only when `attendees.maxLength` is set — the attendee count exceeds it, `recurrenceEnd` and `numberOfOccurrences` are both set (or either is set without a `recurrence`), `selectedDaysOfWeek` is used with a recurrence other than `weekly`, or an optional `limits` cap is exceeded.

### `CreateEventResult`

`{ eventId: string, status: number, response: Response, requestId?: string, webLink?, iCalUId?, seriesMasterId?, onlineMeetingUrl?, start?, end? }`

Parsed from the webhook's JSON response when `parseEventResponse` is true: `eventId` comes from `id` / `eventId` / `requestId` (synthesized as `<event-<hex>@webhook>` when absent); `webLink`, `iCalUId`, and `seriesMasterId` are read as-is; `onlineMeetingUrl` falls back to `onlineMeeting.joinUrl`; `start` / `end` come from `startWithTimeZone` / `endWithTimeZone` or a `{ dateTime }` object.

### `EVENT_PRESETS`

`none` (empty base) and `email_poster_create_event_full` — every key maps to itself (`calendarId` → `calendarId`, …, `onlineMeetingProvider` → `onlineMeetingProvider`). Resolve the effective map with `resolveEventFieldMap(config)`, export/import it with `exportEventInterface` / `importEventInterface`, and derive the trigger's JSON Schema with `exportEventPayloadSchema`.

### Env vars

`EventPoster.fromEnv()` reads `EMAIL_POSTER_EVENT_` + `POST_URL`, `PRESET`, `CALENDAR_ID`, `TIME_ZONE`, `HEADERS` (JSON), `EXTRA` (JSON), `SUCCESS_CODES` (csv), `TIMEOUT_MS`, `PARSE_RESPONSE`, `LOG`, `RETRY_CODES`, `RETRY_MAX_ATTEMPTS`, `RETRY_BASE_DELAY_MS`, `RETRY_MAX_DELAY_MS`. Functions (hooks, `urlGuard.resolver`) are never loaded from env.

### Power Automate webhook contract

What a **When a HTTP request is received** flow must do so `email-poster` callers work unchanged. The click-by-click guide with every action expression is [`docs/power-automate.md`](https://github.com/hnrobert/email-poster/blob/main/docs/power-automate.md).

| Preset | Flow reads | Flow should respond |
| --- | --- | --- |
| `email_poster_send_email_simple` | `email`, `subject`, `content` | `200 { ok, messageId }` |
| `email_poster_send_email_full` | `to` / `cc` / `bcc` / `replyTo` (`replace(…, ',', ';')`), `html` or `text` → Body, `importance`, `sensitivity`, `attachments[]` → `Select` + `base64ToBinary()` → `{ Name, ContentBytes }` | `200 { ok, messageId }` — **Send an email (V2)** returns no id, so echo `workflow()?['run']?['name']` |
| `email_poster_create_event_full` | every `Create event (V4)` field — `toLower` the enums, `equals(…, null)` for booleans and integers | `201 { ok, id, iCalUId, seriesMasterId, webLink, start, end }` from the action output |

- **Auth:** set **Who can trigger the flow** to `Anyone`. The **HTTP POST URL** carries a signature and is the only credential — treat it as a secret, and regenerate it if it leaks. No `Authorization` header is needed unless a flow adds its own token check.
- **Flow-side pitfalls:** never call `empty()` on a boolean or integer (use `equals(x, null)`); switch array inputs (`Attachments`, `Categories`, `Selected days of week`) to entire-array mode (the `T` icon) and `Body` to code view (`</>`) before inserting expressions; send an offset in `start` / `end` with `timeZone: 'UTC'` rather than an IANA zone name.
- **Schemas:** `npx email-poster event --print-schema` prints the Create event trigger schema; `npx email-poster export-interface --config <cfg> --json-schema` prints one for any email config.

## Rate limiting (root export)

Opt-in, framework-free. Two levels:

- **Generic single-bucket limiters** — `slidingWindow({ windowMs, max })` and `tokenBucket({ capacity, refillPerSec })`, both returning `{ check(): void; tryTake(): boolean }`.
- **`createEmailLimiter(opts?)` → `{ checkTarget(flow, email, now?), checkAccount(userId, now?), reset() }`** — the transactional-email throttle: sliding-window counters per recipient address (keyed by flow; default 1/min · `DEFAULT_EMAIL_DAILY_LIMIT`=10/day, warn when daily count >5) and per sender account (aggregated across flows; default `DEFAULT_ACCOUNT_PER_MINUTE`=6/min · `DEFAULT_ACCOUNT_DAILY_LIMIT`=24/day, warn at ≥20). Every cap is overridable via `{ targetPerMinute, targetPerDay, targetWarnAfter, accountPerMinute, accountPerDay, accountWarnAt }`.

```ts
import { createEmailLimiter, emailLimitErrorMessage } from 'email-poster'

const emailLimiter = createEmailLimiter()
const limit = emailLimiter.checkTarget('code', email)
if (!limit.allowed) throw createError({ statusCode: 429, statusMessage: emailLimitErrorMessage(limit) })
if (limit.warning) return { ok: true, warning: limit.warning }
```

`EmailLimitResult` = `{ allowed, reason?: 'minute'|'day', dailyCount, dailyLimit, scope: 'address'|'account', retryInSeconds?, warning? }` — pure data, so the HTTP error shape stays yours. In-memory, single-instance.

## Browser-safe subset: `email-poster/pure`

The entire field-mapping / payload / interface layer for both mail and calendar events, with **zero `node:` imports** — no `fetch`, no transport, no `EmailPoster` / `EventPoster` classes. Safe to import from a browser bundle or edge worker, and the foundation `email-poster/vue` is built on. (`email-poster/event` is the Node-side event entry: `EventPoster` plus everything below.) Use it directly when you only need the schema helpers:

```ts
import {
  PRESETS, EmailPosterConfigSchema, buildPayload,
  detectInterface, exportInterface, importInterface, exportPayloadSchema,
  type FieldMap, type PresetName,
} from 'email-poster/pure'
```

| Export | Purpose |
| --- | --- |
| `PRESETS` | The five built-in email field maps (`none` / `smtogo` / `generic` / `email_poster_send_email_simple` / `email_poster_send_email_full`). |
| `EmailPosterConfigSchema` | Zod schema for a `{ postUrl, preset, fields, … }` mail config. |
| `buildPayload(input, config)` | Resolve a logical mail input + field map into the downstream JSON. |
| `detectInterface(sample, { mode })` | Infer a `FieldMap` from a sample JSON instance or schema. |
| `exportInterface(config)` | Serialize the effective map as an `InterfaceDef`. |
| `importInterface(json)` | Load an `InterfaceDef` **or** a standard JSON Schema → `InterfaceDef`. |
| `exportPayloadSchema(def)` | Derive a draft-07 JSON Schema of the downstream payload. |
| `EVENT_PRESETS` | The built-in calendar-event field maps (`none` / `email_poster_create_event_full`). |
| `EventPosterConfigSchema` / `resolveEventFieldMap(config)` | Event counterparts of `EmailPosterConfigSchema` / `resolveFieldMap`. |
| `CreateEventInputSchema` / `validateEventInput(input, config)` | Parse a `CreateEventInput` and run the semantic checks listed under Calendar events above — no network. |
| `buildEventPayload(input, config)` | Resolve a logical event input + field map into the downstream JSON. |
| `exportEventInterface` / `importEventInterface` / `exportEventPayloadSchema` | Event counterparts of the three interface helpers. |
| `normalizeAttendees` / `normalizeDaysOfWeek` | Split, trim, and dedupe attendee addresses; lowercase weekday names. |

## HTML email templates: `email-poster/template`

Browser-safe rendering (no `node:` imports) for the email **body** — the HTML the recipient sees. These are *email body templates*, entirely separate from the **post-schema presets** (`PRESETS` in `email-poster/pure`), which describe the webhook JSON payload.

### `EmailTheme`

Passed as the 2nd argument to every preset renderer; brands all six presets at once:

```ts
import type { EmailTheme } from 'email-poster/template'

const theme: EmailTheme = {
  brandTitle: 'Acme',                     // header brand name (default 'email-poster')
  brandSubtitle: 'Freshmen 2026',         // muted line under the brand
  logo: 'https://x/logo.png',             // header icon; <img> omitted entirely when unset
  primaryColor: '#2563eb',                // CTA/badge color (see safeColor below)
  footerHtml: 'Acme · no-reply@example.com', // raw HTML (default 'Sent via email-poster · © year')
  extraCss: '.brand-title { letter-spacing: .5px; }', // appended inside <style>
  year: 2026,                             // override the footer year
}
```

- `safeColor(c)` — whitelists `#rgb` / `#rrggbb` / `#rrggbbaa` only; anything else (including injection attempts) falls back to `DEFAULT_PRIMARY_COLOR` (`'#F7D447'`).
- `readableForeground(hex)` — perceived-luminance contrast; returns `'#1c1917'` (dark ink) or `'#fafafa'` (light ink). Used automatically on the CTA and the `welcome` badge.

### Presets

| Name | Renderer | Content (`*` = required) |
| --- | --- | --- |
| `card` | `renderCardEmail` | `title*`, `bodyHtml*`, `actionLabel?`, `actionUrl?`, `preheader?` |
| `code` | `renderCodeEmail` | `code*` (36px letter-spaced mono hero), `title?` (default `'Your verification code'`), `leadHtml?`, `hintHtml?`, `action…`, `preheader?` |
| `welcome` | `renderWelcomeEmail` | `bodyHtml*`, `title?` (default `'Welcome'`), `badgeText?` (primary-color pill), `titleIconUrl?`, `heroImageUrl?`, `action…`, `preheader?` |
| `receipt` | `renderReceiptEmail` | `title*`, `rows*: {label, value}[]`, `bodyHtml?`, `totalLabel?`+`totalValue?` (emphasized total row), `noteHtml?`, `action…`, `preheader?` |
| `alert` | `renderAlertEmail` | `level?` (`'success'\|'warning'\|'error'\|'info'`, default info), `title*`, `bodyHtml*`, `details?: string[]` (bulleted), `action…`, `preheader?` |
| `plain` | `renderPlainEmail` | `bodyHtml*`, `preheader?` — no card/header/footer chrome |

`action…` = `actionLabel?` + `actionUrl?`; the primary-color CTA renders only when **both** are set. `preheader` is the hidden inbox preview text.

```ts
import { renderEmail, renderCodeEmail } from 'email-poster/template'

renderEmail('welcome', { badgeText: "New '26", bodyHtml: '<p>You are in!</p>',
                         actionLabel: 'Get started', actionUrl: 'https://x/start' }, theme)
renderCodeEmail({ code: '123456', hintHtml: '<p>Expires in 10 minutes.</p>' }, theme)
```

`renderEmail(name, content, theme?)` dispatches by name (per-name overloads → typed content; unknown name → `TypeError`). Also exported: each `renderX` directly, and `EMAIL_TEMPLATES` — `Record<'card'|'code'|'welcome'|'receipt'|'alert'|'plain', string>`.

`alert` palettes (`ALERT_PALETTES`): success `#f0fdf4`/`#16a34a`, warning `#fffbeb`/`#d97706`, error `#fef2f2`/`#dc2626`, info `#eff6ff`/`#2563eb` (panel bg / accent border+heading).

### Legacy + custom templates

- `renderEmailCard(c, opts?, template?)` — the original single-template helper, unchanged (byte-identical output). `DEFAULT_TEMPLATE` is frozen for back-compat.
- Every preset renderer takes a trailing `template` string — copy an exported `*_TEMPLATE` (`CARD_TEMPLATE`, `CODE_TEMPLATE`, `WELCOME_TEMPLATE`, `RECEIPT_TEMPLATE`, `ALERT_TEMPLATE`, `PLAIN_TEMPLATE`) and edit it.
- `EMAIL_SHELL` is the shared full-document skeleton; `composeShellTemplate(fragment)` splices a content fragment into its `{{CONTENT}}` slot; `shellVars(resolvedTheme)` returns the theme-derived escaped/raw token maps (incl. `{{PRIMARY_COLOR}}`/`{{PRIMARY_INK}}` for custom shells).
- Shell tokens: `{{PREHEADER}}` `{{TITLE}}` `{{BRAND_TITLE}}` `{{BRAND_SUBTITLE}}` `{{LOGO_BLOCK}}` `{{CONTENT}}` `{{FOOTER_HTML}}` `{{EXTRA_CSS}}`.
- Primitives: `renderTemplate(tpl, escapedVars?, rawVars?)` (token replace; escaped values pass through `escapeHtml`, raw insert verbatim, unmapped tokens stay) and `escapeHtml`.

### Escaping & dark mode

Escaped automatically: `title`, `brandTitle`, `brandSubtitle`, `badgeText`, `code`, `preheader`, receipt labels/values, `details[]`, `actionLabel`, and all URLs. Raw (trusted HTML you supply): `bodyHtml`, `leadHtml`, `hintHtml`, `noteHtml`, `footerHtml`, `extraCss`. Light by default, dark via `prefers-color-scheme` (`!important` class overrides, critical styles inline); clients without media-query support (Outlook desktop) show light.

## Visual editor: `email-poster/vue`

A restyle-able editor for a `FieldMap` — a ready SFC plus a headless composable. Browser-safe (depends only on `vue` + `email-poster/pure`). Requires Vue ≥ 3.4 and `vite.optimizeDeps.exclude: ['email-poster']` (the SFC ships as source).

### `<MailInterfaceEditor>` SFC

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `modelValue` | `FieldMap` | — | **v-model** — the active field map (the selected schema's fields). |
| `disabled` | `boolean` | `false` | Disables every control. |
| `manageSchemas` | `boolean` | `true` | Render the schema manager (switch/add/rename/delete/modify). `false` = legacy fixed-preset buttons. |
| `defaultSchemas` | `PostSchema[]` | `DEFAULT_SCHEMAS` | Seed used when the store's storage is empty. Pass `[]` to start blank. |
| `storageKey` | `string` | `'ep-mail-schemas'` | `localStorage` key for the internal schema store. |
| `schemaStore` | `UseSchemaStoreResult` | *(internal)* | Inject your own `useSchemaStore()` — share across components or swap storage. |

| Emit | Payload | When |
| --- | --- | --- |
| `update:modelValue` | `FieldMap` | The working copy changed (genuine user edit only — never echoes a resync). |
| `detected` | `{ message, count, fields }` | Detect-from-sample succeeded. |
| `imported` | `{ message, count, fields }` | Import succeeded. |
| `success` | `{ message, count? }` | Detect **or** import succeeded (fires alongside `detected`/`imported`). |
| `error` | `{ message }` | Detect / import failed. |
| `schema-active` | `{ id, name }` | The active field map now matches a schema (`id`/`name`), or none (`null`). |
| `schemas-change` | `{ schemas }` | The schema library changed (add/rename/delete/modify). |

> `detected`/`imported` and `success` fire **together** on success — toast on one of them, not both, or you'll get duplicate notifications.

Named slots (each receives scoped props bound to the composable handles): `#header`, `#presets`, `#schemas` (`{ schemas, activeId, editingId, draftName, select, add, startRename, commitRename, remove, disabled }`), `#help`, `#fields`, `#field` (per-row: `{ field, value, setField, disabled, inputId }`), `#group-label` (`{ title }`), `#preview` (`{ payload }`), `#detect` (`{ sampleText, runDetect, detectError, disabled }`), `#actions` (`{ exportDef, exportSchema, triggerImport, disabled }`).

### `useMailInterfaceEditor(modelValue, options?)`

Headless: all state + logic, no markup. `modelValue` is a `MaybeRefOrGetter<FieldMap>` (pass a ref/getter so it resyncs on external changes). Returns:

| Field | Type | Notes |
| --- | --- | --- |
| `fields` | `Ref<FieldMap>` | Working copy. |
| `setField(key, value)` | `(keyof FieldMap, string) => void` | Empty string unsets; enforces body XOR. |
| `applyPreset(name)` | `(PresetName) => void` | Replace the whole map. |
| `activePreset` | `ComputedRef<PresetName \| null>` | Exact-match preset, for highlight. |
| `previewType` | `ComputedRef<'html' \| 'text'>` | Body type inferred from the map. |
| `payloadPreview` | `ComputedRef<string>` | Sample downstream payload as JSON (`// <error>` on failure). |
| `sampleText` / `detectError` | `Ref<string>` | Detect input / last error message. |
| `runDetect()` | `() => DetectOutcome` | Parse + infer; mutates `fields`. |
| `exportDef()` / `exportSchema()` | `() => void` | Download InterfaceDef JSON / draft-07 schema. |
| `fileInput` / `triggerImport()` | `Ref<HTMLInputElement \| null>` / `() => void` | Hidden file input + opener. |
| `onImportFile(e)` | `(Event) => Promise<ImportOutcome>` | Read + apply an imported map. |
| `groups` / `presetButtons` | `GROUPS` / `PRESET_BUTTONS` | Field-group + preset-button taxonomies. |
| `isDisabled` | `ComputedRef<boolean>` | Normalized disabled flag. |

`options`: `{ disabled?: MaybeRefOrGetter<boolean>; dom?: { downloadJson } }` (`dom.downloadJson` overrides the download sink, e.g. for tests). `DetectOutcome` / `ImportOutcome` are `{ ok: true; count; fields } | { ok: false; error }`. Also exported: `GROUPS`, `PRESET_BUTTONS`, and types `FieldDef`, `MailInterfaceEditorOptions`, `MailInterfaceEditorResult`.

### `useSchemaStore(options?)` — post-schemas library

A managed collection of named field maps with CRUD + persistence. The engine behind the SFC's schema manager; usable headless. `PostSchema = { id, name, fields: FieldMap }`. These are **post schemas** (the webhook *payload structure*), not email body templates — the HTML/text rendering lives in `email-poster/template`.

| Option | Default | Notes |
| --- | --- | --- |
| `storage` | localStorage adapter | `false` = in-memory only; or pass a custom `{ load(), save() }` adapter (server API, test spy). |
| `storageKey` | `'ep-mail-schemas'` | Key for the default localStorage adapter. |
| `defaults` | *(none)* | Seed used **only** when storage has never been written. Opt-in — pass `DEFAULT_SCHEMAS` to use the built-ins, or your own. The package never auto-injects. |
| `initialActiveId` | first schema | Resolved against the loaded list (stale ids fall back to the first). |

Returns `{ schemas, activeId, activeSchema, activeFields, hasSchemas, selectSchema, addSchema, renameSchema, deleteSchema, updateSchemaFields, setActiveFields, duplicateSchema, resetToDefaults }`. An explicit empty stored array means "cleared" (not re-seeded); `undefined` means "never stored" (seed from `defaults`). Also exports `DEFAULT_SCHEMAS` (the five built-in schemas: `SMToGo` / `Resend-like` / `Email Poster · Send Email (Simple)` / `Email Poster · Send Email (Full)` / `Blank`) and types `PostSchema`, `SchemaStorage`, `UseSchemaStoreOptions`, `UseSchemaStoreResult`.

### `useSchemaEditorBinding(modelValue, onUpdateModelValue, options?)` — editor ↔ store

Wires `useMailInterfaceEditor` to a `useSchemaStore`: powers switch / add / rename / delete, with edits to the active schema written back automatically (modify), and a load-vs-edit guard so loading a schema never clobbers the one being left. The active-schema highlight is derived from `modelValue`, so it stays correct after an external resync (e.g. discard). `v-model` semantics are unchanged: `onUpdateModelValue(fm)` fires only on genuine user edits. Returns `{ editor, store, schemas, activeSchemaId, editingId, draftName, selectSchema, addSchema, startRename, commitRename, removeSchema }`. `options`: `{ defaultSchemas?, storageKey?, schemaStore?, disabled? }`.

### `--ep-*` theme variables

Defaults are set on `:where(.ep-editor)` (zero specificity) — override on `.ep-editor`.

| Variable | Default | Use |
| --- | --- | --- |
| `--ep-color-bg` | `transparent` | Editor background. |
| `--ep-color-fg` / `--ep-color-muted-fg` / `--ep-color-subtle-fg` | `#0f172a` / `#64748b` / `#94a3b8` | Text tones. |
| `--ep-color-border` / `--ep-color-muted-bg` | `#cbd5e1` / `#f1f5f9` | Borders / `<pre>` background. |
| `--ep-color-primary` / `-fg` / `-border` | `#0f172a` / `#fff` / `#0f172a` | Active preset button. |
| `--ep-color-ring` / `--ep-color-destructive` | `#94a3b8` / `#dc2626` | Focus ring / error text. |
| `--ep-radius` / `--ep-radius-sm` | `0.5rem` / `0.375rem` | Corner radii. |
| `--ep-space-pad` / `-section` / `-group` / `-row` | `1rem` / `1.25rem` / `0.5rem` / `0.375rem` | Layout spacing. |
| `--ep-gap-btn` / `--ep-gap-field` | `0.25rem` / `0.75rem` | Button / field gutters. |
| `--ep-font-size` / `-sm` / `-xs` | `0.875rem` / `0.75rem` / `0.625rem` | Type scale. |
| `--ep-line-height` / `--ep-font-sans` / `--ep-font-mono` | `1.5` / `inherit` / `ui-monospace,…` | Typography. |
