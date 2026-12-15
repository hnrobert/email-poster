# Install & framework wiring

## Install

```bash
pnpm add email-poster
# or: npm i email-poster / yarn add email-poster
```

Requires Node >= 18 (uses global `fetch`). Peer dependency: none (runtime dep is `zod`).

## CLI (ships with the package)

```bash
# Preview the resolved field map + payload without sending:
npx email-poster send --dry-run --preset custom_send_email_example_simple --url https://x.com \
  --to a@b.c --subject Hi --body Hello --header "Authorization: Bearer tok"

# Full Power Automate Send Email V2 shape:
npx email-poster send --dry-run --preset custom_send_email_example_full --serialize semicolon \
  --url https://x.com --to a@b.c --cc c@b.c --subject Hi --body "<b>Hi</b>"

# Full Power Automate Create Event V4 shape (and Trigger JSON Schema export):
npx email-poster event --dry-run --preset custom_event_example_full --url https://x.com \
  --subject "Sync" --start 2026-12-21T14:00:00+08:00 --end 2026-12-21T15:00:00+08:00
npx email-poster event --print-schema

# Send from stdin:
echo "Hello" | npx email-poster send --preset smtogo --url https://x.com \
  --to a@b.c --subject Hi --body-stdin

# Quick test: one command sends the built-in themed test email (monochrome
# card, light + dark); --dry-run prints its HTML with no webhook needed:
npx email-poster test --to a@b.c --preset custom_send_email_example_simple --url https://x.com
npx email-poster test --dry-run --to a@b.c

# Validate a config file (exit 0 = valid):
npx email-poster validate --config .email-posterrc.json
```

Config precedence — `send` / `test`: `.email-posterrc.json` < `EMAIL_POSTER_*` env < `--config <file>` < CLI flags; `event`: `EMAIL_POSTER_EVENT_*` env < `--config <file>` < CLI flags.

Staying current: bare `npx email-poster` is pinned to the first version its
cache resolved (and to the project's installed version, if any) — see
[`updating.md`](./updating.md) for moving npx / dependency / Docker consumers
to the newest release.

## Env-only (no code config)

```ts
import { send } from 'email-poster' // uses EMAIL_POSTER_* env, lazily
await send({ to: 'a@b.c', subject: 'Hi', body: 'b' })
```

Env vars: `EMAIL_POSTER_POST_URL`, `EMAIL_POSTER_PRESET`, `EMAIL_POSTER_FROM_ADDRESS`,
`EMAIL_POSTER_HEADERS` (JSON), `EMAIL_POSTER_EXTRA` (JSON), `EMAIL_POSTER_TIMEOUT_MS`,
`EMAIL_POSTER_SUCCESS_CODES` (csv), `EMAIL_POSTER_RETRY_CODES`, `EMAIL_POSTER_RETRY_MAX_ATTEMPTS`,
`EMAIL_POSTER_RETRY_BASE_DELAY_MS`, `EMAIL_POSTER_RETRY_MAX_DELAY_MS`,
`EMAIL_POSTER_PARSE_MESSAGE_ID`, `EMAIL_POSTER_LOG`.

Or build explicitly: `import { EmailPoster } from 'email-poster'`; singleton: `import { configure, send } from 'email-poster'`.

`EventPoster.fromEnv()` reads the `EMAIL_POSTER_EVENT_*` set: the same suffixes as the mail
set, minus `_FROM_ADDRESS` / `_PARSE_MESSAGE_ID`, plus `_CALENDAR_ID`, `_TIME_ZONE`,
`_PARSE_RESPONSE`.

## Nuxt 3

`nuxt.config.ts`:

```ts
export default defineNuxtConfig({
  runtimeConfig: {
    emailPoster: {
      postUrl: process.env.MAIL_WEBHOOK_URL,
      preset: 'smtogo',
      fromAddress: 'noreply@example.com',
      headers: { Authorization: `Bearer ${process.env.MAIL_TOKEN}` },
    },
  },
})
```

In a server route / plugin:

```ts
import { useEmailPoster } from 'email-poster/adapters/nuxt'
const mail = await useEmailPoster()      // cached by postUrl
await mail.send({ to: 'a@b.c', subject: 'Hi', body: '<b>x</b>' })
```

## NestJS

```ts
import { Module } from '@nestjs/common'
import { EmailPosterService, emailPosterProviders } from 'email-poster/adapters/nestjs'

const providers = emailPosterProviders({
  postUrl: process.env.MAIL_WEBHOOK_URL!,
  preset: 'custom_send_email_example_simple',
  headers: { Authorization: `Bearer ${process.env.MAIL_TOKEN}` },
})

@Module({ providers: [...providers, MailService], exports: [EmailPosterService] })
export class MailModule {}

@Injectable()
export class MailService {
  constructor(private readonly mailer: EmailPosterService) {}
  send(to: string, subject: string, body: string) {
    return this.mailer.send({ to, subject, body })
  }
}
```

## Hono

```ts
import { Hono } from 'hono'
import { EmailPoster, createMailRoute } from 'email-poster/adapters/hono'

const poster = new EmailPoster({
  postUrl: process.env.MAIL_WEBHOOK_URL!,
  preset: 'smtogo',
  headers: { Authorization: `Bearer ${process.env.MAIL_TOKEN}` },
})
const app = new Hono()
app.post('/mail', createMailRoute(poster))
// POST /mail { "to": "a@b.c", "subject": "Hi", "body": "<b>x</b>" }
// → 200 { "ok": true, "messageId": "...", "status": 200 }
```

## Calendar events (`EventPoster`)

The adapters above wrap `EmailPoster` only. For calendar events, construct `EventPoster`
directly — `create()` validates, POSTs, and returns the parsed event:

```ts
import { EventPoster } from 'email-poster'

const calendar = new EventPoster({
  postUrl: process.env.EVENT_WEBHOOK_URL!,
  preset: 'custom_event_example_full', // default
  timeZone: 'UTC',
  headers: { Authorization: `Bearer ${process.env.EVENT_TOKEN}` },
})

const res = await calendar.create({
  subject: 'Weekly Sync',
  start: '2026-12-21T14:00:00+08:00', // ISO 8601; end must be after start
  end: '2026-12-21T15:00:00+08:00',
  requiredAttendees: ['alice@example.com', 'bob@example.com'],
})
// res.eventId, res.webLink
```

To build the Power Automate flow that receives these posts, follow
[`docs/power-automate.md`](https://github.com/hnrobert/email-poster/blob/main/docs/power-automate.md).

## HTML template (optional subpath)

```ts
import { renderEmail } from 'email-poster/template'
const html = renderEmail('code', { code: '123456', hintHtml: '<p>Expires in 10 minutes.</p>' }, {
  brandTitle: 'Acme', logo: 'https://x/logo.png', primaryColor: '#2563eb',
})
// pass `html` as the `body` with type:'html'
```

Six themed presets — `card`, `code` (verification codes), `welcome`, `receipt` (line-item
table), `alert` (success/warning/error/info), `plain` — take content + one `EmailTheme`
(brand, logo, primaryColor, footer, extraCss); markup, inline styles, CTA contrast, and dark
mode are handled for you. `renderX(...)` exports exist per preset, plus `renderEmailCard`
(legacy single-template helper, unchanged), `EMAIL_TEMPLATES`, and a trailing custom
`template` argument on every renderer. Full API → `reference.md`, "HTML email templates".

## Visual editor (Vue 3) subpath

```ts
import { MailInterfaceEditor, useMailInterfaceEditor } from 'email-poster/vue'
```

A restyle-able `<MailInterfaceEditor>` SFC — field-map editor with live payload preview,
detect-from-sample, import/export, and a saved **post-schemas** library (switch/add/rename/delete)
— plus a headless `useMailInterfaceEditor()` composable for fully custom UI. Browser-safe: it
depends only on `vue` (peer, `^3.4`) and `email-poster/pure`. The SFC ships as source, so add this
one line to your Vite/Nuxt config so Vite's `optimizeDeps` doesn't skip compiling it:

```ts
vite: { optimizeDeps: { exclude: ['email-poster'] } }
```

> A "post schema" here is a saved `FieldMap` (the webhook *payload structure*) — not an email body
> template (the HTML rendering lives in `email-poster/template`). Full props/emits/slots/API →
> `reference.md`, "Visual editor: `email-poster/vue`".
