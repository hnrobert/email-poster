---
name: email-poster
description: Send transactional email by POSTing a small JSON payload to an HTTP webhook (a SMToGo-style gateway, a custom JSON trigger, or any JSON-accepting endpoint). Use when the user wants to send mail over an HTTP POST webhook, consolidate duplicated sendViaPost logic across services, or map logical email fields (to/subject/body/type) onto a downstream's custom JSON keys. Not for SMTP-only sending (use nodemailer) or single-vendor SaaS SDKs (Resend/SendGrid).
---

# email-poster

Schema-driven email sending over HTTP POST webhooks. Declare how logical fields
`{to, subject, body, type}` map onto the JSON keys your downstream expects (or
pick a preset), then one `send()` call validates → assembles → POSTs → parses
the messageId. Built-in timeout, exponential-backoff retry, abort support, an
opt-in SSRF guard, hooks, and HTML template rendering — six themed email body
presets (`card` / `code` / `welcome` / `receipt` / `alert` / `plain`) where you
supply content + an `EmailTheme` and never hand-roll email HTML again.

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
- Multiple services copy-paste the same `sendViaPost` `fetch(...)` block — consolidate it.
- The downstream wants non-standard keys (`email` instead of `to`, `content` instead of `body`, …).
- The user wants a visual UI for editing the field map (presets, live payload preview, detect-from-sample, import/export) — `email-poster/vue`.
- The user wants good transactional HTML emails (verification codes, receipts, alerts, welcome mail) without hand-rolling markup — the themed presets in `email-poster/template`.

**Don't use it for:** direct SMTP (nodemailer), or a single managed vendor SDK (Resend/SendGrid/Courier) where you'd rather use their first-party client.

## 1. Pick a preset (decision tree)

| Downstream expects… | Preset | Output JSON |
|---|---|---|
| `{ from, to, subject, html }` | `smtogo` | the smtogo / Resend-html shape |
| `{ from, to, subject, html, text }` (html+text split) | `generic` | resend-like dual-body |
| `{ email, subject, content }` | `custom_send_email_example_simple` | `CustomSendEmailExampleSimple` minimal trigger shape |
| `{ from, to, cc, bcc, replyTo, subject, html, text, attachments, importance, sensitivity }` | `custom_send_email_example_full` | `CustomSendEmailExampleFull` full Power Automate Send Email (V2) shape |
| Calendar events (`Create event (V4)`) via `EventPoster` | `custom_event_example_full` | `CustomEventExampleFull` full Power Automate Create Event (V4) shape |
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

## 4. Wiring into frameworks

- **Nuxt:** `useEmailPoster()` reads `runtimeConfig.emailPoster` (cached by `postUrl`). See `install.md`.
- **NestJS:** `emailPosterProviders(config)` → spread into `@Module({ providers })`, inject `EmailPosterService`. See `install.md`.
- **Hono:** `createMailRoute(poster)` → `app.post('/mail', route)` returns `{ok,messageId,status}`. See `install.md`.

## 5. Reliability defaults (already on)

- Timeout 15s per attempt; external `AbortSignal` via `send(input, { signal })`.
- Retry: exponential backoff (full-jitter) on `{408,425,429,500,502,503,504}`, 3 attempts, 0.5s→8s.
- Errors are `EmailPosterError { code, status?, detail?, requestId? }` — see `reference.md` for the `ErrorCode` enum.

## 6. Visual field-map editor (`email-poster/vue`)

A restyle-able Vue editor for the `fields` map — drop into admin UIs so operators map fields
visually instead of editing JSON: a **post-schemas library** (switch / add / rename /
delete; editing the active schema updates it), 13 grouped field rows with live body-XOR, a
live downstream-payload preview, detect-from-sample, and import/export (InterfaceDef JSON or
JSON Schema). Ships a ready `<MailInterfaceEditor>` SFC and headless composables
(`useMailInterfaceEditor()`, `useSchemaStore()` + `DEFAULT_SCHEMAS`,
`useSchemaEditorBinding()`). Schemas persist to `localStorage` by default and seed, on first
use, from the built-in presets (SMToGo / Resend-like / CustomSendEmailExampleSimple / CustomSendEmailExampleFull / Blank); importing the
seed is opt-in (`defaults: DEFAULT_SCHEMAS`). Browser-safe (depends only on `vue` +
`email-poster/pure`). Requires Vue ≥ 3.4 and `vite.optimizeDeps.exclude: ['email-poster']` (the
SFC ships as `.vue` source). See `reference.md` for the full props / emits / slots / composable /
`--ep-*` CSS-variable API.

## Common pitfalls

- **`Content-Type` is always forced to `application/json`** — even if you set it in `headers`.
- **Auth goes in `config.headers`**, not in a field (e.g. `Authorization: Bearer …`).
- **SSRF guard is OFF by default.** Set `urlGuard: { httpsOnly: true, blockPrivateNetworks: true }` if `postUrl` comes from user input.
- **messageId is best-effort:** parsed from the downstream JSON (`id`/`messageId`) only when `parseMessageId` is true (default); else synthesized as `<post-<hex>@webhook>`.
- **Attachments are opaque:** pass `{ filename, content }` where `content` is already base64; the package never reads files at runtime (only the CLI `--attach` base64-encodes).

See `reference.md` (full config/input/error reference), `presets.md` (preset JSON examples), `install.md` (framework wiring), and `updating.md` (how to move npx / dependency / Docker consumers to the newest release — including the npx cache gotcha).
