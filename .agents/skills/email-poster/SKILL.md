---
name: email-poster
description: Send transactional email or create calendar events by POSTing a small JSON payload to an HTTP webhook (a SMToGo-style gateway, a Power Automate HTTP-request trigger, a custom JSON trigger, or any JSON-accepting endpoint). Use when the user wants to send mail over an HTTP POST webhook, create Outlook calendar events through Power Automate Create event (V4), wire a service to a Power Automate webhook, consolidate duplicated sendViaPost logic across services, or map logical email fields (to/subject/body/type) onto a downstream's custom JSON keys. Not for SMTP-only sending (use nodemailer) or single-vendor SaaS SDKs (Resend/SendGrid).
---

# email-poster

Schema-driven email and calendar events over HTTP POST webhooks. Declare how logical
fields map onto the JSON keys your downstream expects (or pick a preset), then one call
validates → assembles → POSTs → parses the response: `send()` for mail (`EmailPoster`),
`create()` for calendar events (`EventPoster`). Both share timeout, exponential-backoff
retry, abort support, an opt-in SSRF guard, and hooks; `email-poster/template` adds six
themed email body presets (`card` / `code` / `welcome` / `receipt` / `alert` / `plain`) so
you never hand-roll email HTML.

## Install this skill

This skill ships at `.agents/skills/email-poster/` — a directory convention the open
[`npx skills`](https://github.com/vercel-labs/skills) CLI (skills.sh) recognizes and scans.

```bash
# From the GitHub repo (npx skills pulls from git, not node_modules):
npx skills add hnrobert/email-poster
# → finds .agents/skills/email-poster/SKILL.md and installs into your project or local agent

# Or from the npm package already in your project (local path):
npx skills add ./node_modules/email-poster/.agents/skills/email-poster
```

Manual copy: `cp -R node_modules/email-poster/.agents/skills/email-poster ~/.claude/skills/`

## When to use this skill

- The user is POSTing JSON to a SMToGo-style gateway / a custom JSON trigger / any webhook to send mail.
- The user wants to create Outlook calendar events through a webhook — Power Automate **Create event (V4)** or a custom event trigger (`EventPoster`).
- The user is wiring an app to a Power Automate **When a HTTP request is received** flow, or building that flow to receive `email-poster` posts.
- Multiple services copy-paste the same `sendViaPost` `fetch(...)` block — consolidate it.
- The downstream wants non-standard keys (`email` instead of `to`, `content` instead of `body`, …).
- The user wants a visual UI for editing the field map (presets, live payload preview, detect-from-sample, import/export) — `email-poster/vue`.
- The user wants good transactional HTML emails (verification codes, receipts, alerts, welcome mail) without hand-rolling markup — the themed presets in `email-poster/template`.

**Don't use it for:** direct SMTP (nodemailer), or a single managed vendor SDK (Resend/SendGrid/Courier) where you'd rather use their first-party client.

## 1. Pick a preset (decision tree)

| Downstream | Preset | Payload keys |
| --- | --- | --- |
| smtogo gateway / Resend-html shape | `smtogo` (default) | `{ from, to, subject, html }` |
| resend-like dual-body gateway | `generic` | `{ from, to, subject, html, text }` |
| minimal custom trigger (`CustomSendEmailExampleSimple`) | `custom_send_email_example_simple` | `{ email, subject, content }` |
| Power Automate **Send an email (V2)** webhook (`CustomSendEmailExampleFull`) | `custom_send_email_example_full` | `{ from, to, cc, bcc, replyTo, subject, html, text, attachments, importance, sensitivity }` |
| Power Automate **Create event (V4)** webhook (`CustomEventExampleFull`) — use `EventPoster` | `custom_event_example_full` | all 22 `Create event (V4)` fields + `isOnlineMeeting`, `onlineMeetingProvider` |
| Anything else | omit `preset`, declare `fields` | fully custom |

If none fit, declare a custom field map — see `presets.md` for the exact JSON each preset emits.

## 2. Minimal usage

```ts
import { EmailPoster } from 'email-poster'

const mail = new EmailPoster({
  postUrl: process.env.MAIL_WEBHOOK_URL!,     // the webhook
  preset: 'smtogo',                            // or 'generic' | 'custom_send_email_example_simple' | 'custom_send_email_example_full'
  fromAddress: 'noreply@example.com',          // default From
  headers: { Authorization: `Bearer ${process.env.MAIL_TOKEN}` }, // auth
})

const res = await mail.send({ to: 'a@b.c', subject: 'Hi', body: '<b>Hello</b>' })
// res.messageId — parsed from the response if possible, else synthesized
```

## 3. Custom field mapping

```ts
new EmailPoster({
  postUrl,
  fields: {
    to: 'recipient', subject: 'title',
    bodyHtml: 'html_content', bodyText: 'text_content', // picked by input.type
  },
})
// send({ to, subject, body, type: 'text' }) → { recipient, title, text_content }
```

Rules: use `body` (single key) **or** `bodyHtml`+`bodyText` (split by `type`) — never both.
With split keys, sending `type:'html'` when only `bodyText` is mapped throws `VALIDATION_FAILED`.

## 4. Calendar events (`EventPoster`)

```ts
import { EventPoster } from 'email-poster'

const calendar = new EventPoster({
  postUrl: process.env.EVENT_WEBHOOK_URL!,
  preset: 'custom_event_example_full', // default
  timeZone: 'UTC',                      // default; input.timeZone overrides
  headers: { Authorization: `Bearer ${process.env.EVENT_TOKEN}` },
})

const res = await calendar.create({
  subject: 'Weekly Sync',
  start: '2026-12-21T14:00:00+08:00', // ISO 8601 — end must be after start
  end: '2026-12-21T15:00:00+08:00',
  requiredAttendees: ['alice@example.com', 'bob@example.com'], // joined with '; '
  recurrence: 'weekly',
  selectedDaysOfWeek: ['monday', 'thursday'], // lowercased + deduped
  numberOfOccurrences: 6,
})
// res.eventId / webLink / iCalUId / onlineMeetingUrl — parsed from the webhook response
```

`create()` validates before any network call (ISO date-times, `end` after `start`, all-day
events span ≥ 24h, attendee emails, recurrence consistency) and throws `EmailPosterError`
with `VALIDATION_FAILED`. Full field reference: `reference.md`, "Calendar events".

## 5. Power Automate webhooks

To POST into a Power Automate flow, point `postUrl` at the flow's **HTTP POST URL** — the URL
itself is signed and is the only credential needed, so no `Authorization` header is required.
Flow-side rules the caller relies on:

- Recipients and attendees arrive `;`-separated when `recipients.serialize` / `attendees.serialize` is `'semicolon'` (the default for events); a flow that applies `replace(…, ',', ';')` accepts either.
- For `custom_send_email_example_full`, attachments are `{ filename, content }` with base64 `content` — the flow must wrap them with `base64ToBinary()` into `{ Name, ContentBytes }` before **Send an email (V2)**.
- **Send an email (V2)** returns no message id, so have the flow respond `200 { ok, messageId }` (echo `workflow()?['run']?['name']`). **Create event (V4)** returns the event — respond `201 { ok, id, webLink, … }`.
- Generate the trigger's Request Body JSON Schema with the CLI instead of hand-writing it: `npx email-poster event --print-schema`, or `npx email-poster export-interface --config <cfg> --json-schema` for any email config.

The step-by-step Flow guide (trigger setup, every action expression, Teams
online-meeting branch, troubleshooting) and importable packages for both email flows and the
event flow are
[`docs/power-automate.md`](https://github.com/hnrobert/email-poster/blob/main/docs/power-automate.md)
in the repository; the webhook contract is summarized in `reference.md`.

## 6. Wiring into frameworks

- **Nuxt:** `useEmailPoster()` reads `runtimeConfig.emailPoster` (cached by `postUrl`). See `install.md`.
- **NestJS:** `emailPosterProviders(config)` → spread into `@Module({ providers })`, inject `EmailPosterService`. See `install.md`.
- **Hono:** `createMailRoute(poster)` → `app.post('/mail', route)` returns `{ok,messageId,status}`. See `install.md`.
- **Calendar events:** no adapter needed — construct `EventPoster` directly. See `install.md`.

## 7. Reliability defaults (already on)

- Timeout 15s per attempt; external `AbortSignal` via `send(input, { signal })` (or `create(input, { signal })`).
- Retry: exponential backoff (full-jitter) on `{408,425,429,500,502,503,504}`, 3 attempts, 0.5s→8s.
- Errors are `EmailPosterError { code, status?, detail?, requestId? }` — see `reference.md` for the `ErrorCode` enum.

## 8. Visual field-map editor (`email-poster/vue`)

A restyle-able Vue editor for the `fields` map — drop into admin UIs so operators map fields
visually instead of editing JSON: a **post-schemas library** (switch / add / rename /
delete; editing the active schema updates it), 15 grouped field rows with live body-XOR, a
live downstream-payload preview, detect-from-sample, and import/export (InterfaceDef JSON or
JSON Schema). Ships a ready `<MailInterfaceEditor>` SFC and headless composables
(`useMailInterfaceEditor()`, `useSchemaStore()` + `DEFAULT_SCHEMAS`,
`useSchemaEditorBinding()`). Schemas persist to `localStorage` by default and seed, on first
use, from the built-in presets (SMToGo / Resend-like / CustomSendEmailExampleSimple /
CustomSendEmailExampleFull / Blank); importing the seed is opt-in (`defaults: DEFAULT_SCHEMAS`).
Browser-safe (depends only on `vue` + `email-poster/pure`). Requires Vue ≥ 3.4 and
`vite.optimizeDeps.exclude: ['email-poster']` (the SFC ships as `.vue` source). See
`reference.md` for the full props / emits / slots / composable / `--ep-*` CSS-variable API.

## Common pitfalls

- **`Content-Type` is always forced to `application/json`** — even if you set it in `headers`.
- **Auth goes in `config.headers`**, not in a field (e.g. `Authorization: Bearer …`).
- **SSRF guard is OFF by default.** Set `urlGuard: { httpsOnly: true, blockPrivateNetworks: true }` if `postUrl` comes from user input.
- **messageId is best-effort:** parsed from the downstream JSON (`id`/`messageId`) only when `parseMessageId` is true (default); else synthesized as `<post-<hex>@webhook>`. `eventId` works the same way for `EventPoster`.
- **Attachments are opaque:** pass `{ filename, content }` where `content` is already base64; the package never reads files at runtime (only the CLI `--attach` base64-encodes).
- **Outlook separators are semicolons.** Office 365 Outlook actions want `;`-separated addresses: pass `recipients: { serialize: 'semicolon' }` for mail (events already default to it), or let the flow normalize with `replace(…, ',', ';')`.
- **All-day events need ≥ 24h.** `isAllDay: true` with a shorter span fails validation before any request.
- **`recurrenceEnd` XOR `numberOfOccurrences`** — passing both throws; neither applies without a `recurrence`.

## Companion files

- `reference.md` — full config / input / error reference, `EventPoster`, the Power Automate webhook contract, HTML templates, and the Vue editor API.
- `presets.md` — the exact JSON each preset emits.
- `install.md` — framework wiring, env vars, and the CLI.
- `updating.md` — moving npx / dependency / Docker consumers to the newest release, including the npx cache gotcha.
